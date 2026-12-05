import { esc, qs, qsa } from "../core/dom.js";
import { createSearch, highlight, snippet } from "../core/search.js";
import { dateParts } from "../core/format.js";

// 索引：全屏搜索。输入即出结果，键盘上下选择、回车打开，esc 或返回键关闭。
export function createPalette(root, { repo, onNavigate, onOpenChange }) {
  let open = false;
  let active = 0;
  let results = [];
  let terms = [];
  let search = null;
  let pendingNav = null;
  let loading = null;

  root.innerHTML = `
    <div class="palette-top">
      <span class="palette-title">索引</span>
      <span class="mono" id="palCount"></span>
      <button class="palette-close" type="button">关闭 esc</button>
    </div>
    <div class="palette-body" id="palBody">
      <div class="palette-field">
        <input class="palette-input" id="palInput" type="search" autocomplete="off" autocapitalize="off" autocorrect="off"
          spellcheck="false" enterkeyhint="go" placeholder="搜标题、标签或正文" aria-label="搜索全部内容">
        <div class="palette-hint"><span class="mono" id="palHint"></span></div>
      </div>
      <div class="palette-list" id="palList" role="listbox" aria-label="搜索结果"></div>
    </div>
    <div class="palette-foot">
      <span class="mono"><kbd>↑</kbd><kbd>↓</kbd>选择</span>
      <span class="mono"><kbd>↵</kbd>打开</span>
      <span class="mono"><kbd>esc</kbd>关闭</span>
    </div>`;

  const input = qs("#palInput", root);
  const list = qs("#palList", root);
  const count = qs("#palCount", root);
  const hint = qs("#palHint", root);

  // 触屏没有键盘：按钮只写「关闭」，底部的按键说明整个去掉
  if (window.matchMedia("(hover: none)").matches) {
    qs(".palette-close", root).textContent = "关闭";
    qs(".palette-foot", root).remove();
  }

  const show = (v) => {
    root.hidden = !v;
    for (const id of ["main", "tabbar", "readbar"]) {
      const n = document.getElementById(id);
      if (n) n.inert = v;
    }
    onOpenChange?.(v);
  };

  async function ensureIndex() {
    if (search) return true;
    if (!loading) {
      loading = repo
        .searchIndex()
        .then((idx) => {
          search = createSearch(idx, (id) => repo.meta(id));
          return true;
        })
        .catch((e) => {
          console.warn("[日新] 索引加载失败", e);
          loading = null;
          return false;
        });
    }
    return loading;
  }

  function itemHTML(r, i) {
    const m = repo.meta(r.id);
    if (!m) return "";
    const track = repo.track(m.track)?.name ?? "";
    const low = m.title.toLowerCase();
    const dl = m.deck.toLowerCase();
    let deck;
    if (!terms.length) {
      deck = esc(m.deck);
    } else if (terms.some((t) => low.includes(t) || dl.includes(t))) {
      deck = highlight(m.deck, terms);
    } else {
      const s = snippet(search?.bodyOf(m.id) ?? "", terms);
      deck = s ? highlight(s, terms) : esc(m.deck);
    }
    return `<a class="pi" role="option" href="#/e/${encodeURIComponent(m.id)}" data-id="${esc(m.id)}" data-i="${i}">
        <span class="pi-no">${String(i + 1).padStart(2, "0")}</span>
        <span class="pi-body"><span class="pi-title">${terms.length ? highlight(m.title, terms) : esc(m.title)}</span>
        <span class="pi-deck">${deck}</span>
        <span class="meta"><b>${esc(track)}</b><span>${esc(m.level)}</span><span>${m.minutes} 分钟</span><span>${dateParts(m.published).md}</span></span></span>
      </a>`;
  }

  function markActive() {
    qsa(".pi", list).forEach((n, i) => {
      n.classList.toggle("is-active", i === active);
      n.setAttribute("aria-selected", i === active ? "true" : "false");
    });
    const cur = list.querySelector(".pi.is-active");
    if (cur) {
      const box = qs("#palBody", root).getBoundingClientRect();
      const r = cur.getBoundingClientRect();
      if (r.top < box.top || r.bottom > box.bottom) cur.scrollIntoView({ block: "nearest" });
    }
  }

  function render() {
    const q = input.value.trim();
    if (!search) {
      list.innerHTML = "";
      count.textContent = "";
      hint.textContent = "正在准备索引";
      return;
    }
    terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!q) {
      results = (repo.latest?.entries ?? []).map((id) => ({ id }));
      hint.textContent = repo.latest ? `最新一期 · ${dateParts(repo.latest.date).md}，输入关键字开始搜索` : "输入关键字开始搜索";
    } else {
      results = search(q, 30).filter((r) => repo.meta(r.id)); // 还没到日期的内容不进搜索结果
      hint.textContent = "";
    }
    list.innerHTML = results.length
      ? results.map(itemHTML).join("")
      : q
        ? `<p class="pi-empty">没有找到和「${esc(q)}」相关的内容。换个词试试，只输一两个字也可以。</p>`
        : `<p class="pi-empty">还没有内容，等第一期发布后就能搜了。</p>`;
    count.textContent = q ? `${results.length} 条` : "";
    active = 0;
    markActive();
  }

  function openIt(initial = "") {
    if (open) {
      input.focus();
      return;
    }
    open = true;
    show(true);
    // 压一条历史记录，手机上的返回键就能直接关掉搜索
    history.pushState({ palette: 1 }, "", location.href);
    input.value = initial;
    render();
    input.focus();
    input.select();
    ensureIndex().then((ok) => {
      if (ok && open) render();
      else if (!ok && open) hint.textContent = "索引没加载出来，检查网络后再试";
    });
  }

  function hide() {
    open = false;
    show(false);
  }

  function close() {
    if (!open) return;
    if (pendingNav) return; // 上一次「打开文章」的后退还在路上，别再退一层
    if (history.state?.palette) {
      pendingNav = null;
      history.back(); // 等 popstate 再收起
    } else {
      hide();
    }
  }

  function choose(id) {
    if (pendingNav) return; // 连点两个结果时忽略第二次，免得多退一层
    const path = `/e/${encodeURIComponent(id)}`;
    if (history.state?.palette) {
      pendingNav = path;
      history.back();
    } else {
      hide();
      onNavigate(path);
    }
  }

  window.addEventListener("popstate", () => {
    if (!open) return;
    hide();
    if (pendingNav) {
      const p = pendingNav;
      pendingNav = null;
      onNavigate(p);
    }
  });

  input.addEventListener("input", render);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      if (results[active]) choose(results[active].id);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!results.length) return;
      const n = results.length;
      active = (active + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
      markActive();
    }
  });
  qs(".palette-close", root).addEventListener("click", close);
  list.addEventListener("mousemove", (e) => {
    const item = e.target.closest(".pi");
    if (!item) return;
    const i = Number(item.dataset.i);
    if (i !== active) {
      active = i;
      markActive();
    }
  });
  list.addEventListener("click", (e) => {
    const item = e.target.closest(".pi");
    if (!item) return;
    e.preventDefault();
    choose(item.dataset.id);
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  });

  return {
    open: openIt,
    isOpen: () => open,
    // 空闲时提前把索引拉下来，第一次打开搜索就不用等
    preload() {
      return ensureIndex();
    },
    refresh() {
      search = null;
      loading = null;
      if (open) {
        render();
        ensureIndex().then((ok) => ok && open && render());
      }
    },
  };
}
