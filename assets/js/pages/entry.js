import { el, esc, qs, qsa, on, debounce } from "../core/dom.js";
import { dateParts, todayISO } from "../core/format.js";
import { inline } from "../core/inline.js";
import { blocksHTML, mountBlocks } from "../ui/blocks.js";
import { icon } from "../ui/icons.js";
import { paintRow, rowHTML } from "../ui/row.js";

const plainLink = (s) => String(s ?? "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
const noteHTML = (slot, text) => `<div class="mynote" data-slot="${slot}">
    <div class="mynote-head"><label for="note-${slot}">我的笔记</label><span class="note-state"></span></div>
    <textarea id="note-${slot}" rows="4" placeholder="写下想试的、没懂的、要回头看的">${esc(text)}</textarea></div>`;

// 文章页
export function createEntryPage(ctx) {
  const { repo, progress } = ctx;

  return async (params, _query, nav) => {
    const meta = repo.meta(params.id);
    if (!meta) return ctx.notFound("没有找到这篇内容，可能已经被撤下。");
    const entry = await repo.entry(params.id);
    const today = todayISO();
    const issue = repo.issueOfEntry(entry.id);
    // 「回到第 N 期」回到哪里：刚从首页点进来，就是刚才在看的那一期（直接后退）；
    // 否则是这次访问里最近看过的一期；都没有才是这篇所属的一期
    const fromHome = nav?.push && nav.from?.name === "home" ? nav.from : null;
    const home = fromHome ?? ctx.home();
    const homeDate = home ? home.params?.date || home.date || repo.latest?.date : null;
    const backIssue = (homeDate && repo.issue(homeDate)) || issue;
    const backPath = backIssue ? `/d/${backIssue.date}` : "/";
    const track = repo.track(entry.track);
    const stale = meta.trend && meta.reviewBy < today;
    const p = dateParts(entry.published);
    const list = repo.metas;
    const at = list.findIndex((m) => m.id === entry.id);
    const older = list[at + 1];
    const newer = list[at - 1];
    const minutes = meta.minutes;
    const trackName = track?.name ?? "";

    const view = el(`<article class="view article">
        <div class="a-col">
          <a class="a-back" href="#${backPath}">${icon("back")}回到第 ${backIssue?.number ?? ""} 期</a>
          <header class="a-head">
            <div class="a-kicker"><a href="#/t/${esc(entry.track)}">${esc(trackName)}</a><span>${esc(entry.level)}</span><span>${minutes} 分钟</span><span>第 ${
      issue?.number ?? "—"
    } 期 · ${p.md}</span>${meta.checked ? "<span>已人工核对</span>" : ""}</div>
            <h1 class="a-title">${Array.isArray(entry.titleBreak) && entry.titleBreak.length ? entry.titleBreak.map(esc).join("<wbr>") : esc(entry.title)}</h1>
            <p class="a-deck">${esc(entry.deck)}</p>
            ${
              stale
                ? `<p class="a-stale">这篇讲的是会变化的内容，原定 ${dateParts(meta.reviewBy).md} 前复核，现在已经超期。读的时候留意，工具、价格和政策可能已经不一样了。</p>`
                : ""
            }
          </header>
          <div class="a-body">
            <div class="a-tools margin">
              <a class="a-back" href="#${backPath}">${icon("back")}回到第 ${backIssue?.number ?? ""} 期</a>
              <div class="a-tools-actions">
                <button class="btn" type="button" data-act="read"></button>
                <button class="btn" type="button" data-act="fav"></button>
              </div>
              ${noteHTML("top", progress.note(entry.id))}
            </div>
            ${blocksHTML(entry)}
          </div>
          <div class="a-tail">
            <section class="takeaways" aria-label="划重点"><h2>划重点</h2><ol>${entry.takeaways
              .map((t) => `<li><span>${inline(t)}</span></li>`)
              .join("")}</ol></section>
            <section class="actions" aria-label="今天就能做"><div class="sec-h"><h2>今天就能做</h2><span class="mono act-done"></span></div>
              <ul>${entry.actions
                .map(
                  (a, j) =>
                    `<li><button class="act" type="button" data-key="a${j}"><span class="act-box">${icon("check")}</span><span class="act-text">${inline(
                      plainLink(a),
                    )}</span></button></li>`,
                )
                .join("")}</ul></section>
            ${noteHTML("tail", progress.note(entry.id))}
            <section class="sources" aria-label="来源"><div class="sec-h"><h2>来源</h2><span class="mono">${entry.sources.length} 条</span></div>
              <ol>${entry.sources
                .map(
                  (s, j) =>
                    `<li><span class="src-no">[${j + 1}]</span><div><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(
                      s.title,
                    )}</a><div class="src-meta">${esc(s.publisher)}${s.date ? " · " + esc(s.date) : ""}</div></div></li>`,
                )
                .join("")}</ol></section>
            ${
              entry.related?.length
                ? `<section class="related" aria-label="参见"><div class="sec-h"><h2>参见</h2></div>${entry.related
                    .map((id) => repo.meta(id))
                    .filter(Boolean)
                    .map((m) => rowHTML(m, { no: "", trackName: repo.track(m.track)?.name ?? "", today, date: dateParts(m.published).md }))
                    .join("")}</section>`
                : ""
            }
            <nav class="pager" aria-label="前后篇">
              ${older ? `<a href="#/e/${encodeURIComponent(older.id)}"><span class="mono">上一篇</span><b>${esc(older.title)}</b></a>` : "<span></span>"}
              ${
                newer
                  ? `<a href="#/e/${encodeURIComponent(newer.id)}"><span class="mono">下一篇</span><b>${esc(newer.title)}</b></a>`
                  : `<span class="mono pager-end">已经是最新一篇</span>`
              }
            </nav>
          </div>
        </div>
      </article>`);

    const readbar = document.getElementById("readbar");
    const bar = document.querySelector("#progress");
    let io = null;
    let ticking = false;
    let unsub = null;
    let states = [];

    // 页面里和手机底部操作条上的「已读」「收藏」按钮一起更新
    const paint = () => {
      const read = progress.isRead(entry.id);
      const fav = progress.isFav(entry.id);
      const scope = [view, readbar];
      scope.forEach((root) => {
        const r = root.querySelector('[data-act="read"]');
        const f = root.querySelector('[data-act="fav"]');
        if (r) {
          r.textContent = read ? "已读" : "标为已读";
          r.classList.toggle("is-on", read);
        }
        if (f) {
          f.textContent = fav ? "已收藏" : "收藏";
          f.classList.toggle("is-on", fav);
        }
      });
      let done = 0;
      qsa(".act", view).forEach((b) => {
        const on = progress.isChecked(entry.id, b.dataset.key);
        b.classList.toggle("is-on", on);
        if (on) done += 1;
      });
      const d = qs(".act-done", view);
      if (d) d.textContent = `${done}/${entry.actions.length}`;
    };

    const paintBar = () => {
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      bar.firstElementChild.style.transform = `scaleX(${max > 0 ? Math.min(1, h.scrollTop / max) : 0})`;
      ticking = false;
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(paintBar);
      }
    };

    const save = debounce((id, text) => {
      progress.setNote(id, text);
      states.forEach((s) => (s.textContent = text ? "已保存" : "还没写"));
    }, 600);

    return {
      el: view,
      mount() {
        mountBlocks(view, entry, { toast: ctx.toast });
        document.title = `${entry.title} · 日新`;
        ctx.setReading(true);

        // 手机底部的操作条
        readbar.innerHTML = `<button type="button" data-go="back">${icon("back")}返回</button>
          <button type="button" data-act="read"></button><button type="button" data-act="fav"></button>
          <button type="button" data-go="note">${icon("note")}笔记</button>`;
        readbar.onclick = (e) => {
          const b = e.target.closest("button");
          if (!b) return;
          if (b.dataset.act === "read") progress.toggleRead(entry.id);
          else if (b.dataset.act === "fav") progress.toggleFav(entry.id);
          else if (b.dataset.go === "back") ctx.back(backPath, { pop: !!fromHome });
          else if (b.dataset.go === "note") {
            const ta = qs(".a-tail .mynote textarea", view);
            ta.scrollIntoView({ behavior: "smooth", block: "center" });
            ta.focus({ preventScroll: true });
          }
        };
        // 「回到第 N 期」（手机在页首，电脑在页边）：普通点击走 back()；新标签打开、长按之类保持浏览器默认行为
        on(view, "click", ".a-back", (e) => {
          if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          ctx.back(backPath, { pop: !!fromHome });
        });
        qsa('[data-act="read"], [data-act="fav"]', view).forEach((b) => {
          b.addEventListener("click", () => {
            if (b.dataset.act === "read") progress.toggleRead(entry.id);
            else progress.toggleFav(entry.id);
          });
        });
        on(view, "click", ".act", (e, t) => progress.toggleCheck(entry.id, t.dataset.key));

        // 两处笔记框（电脑页边、手机文末）内容保持一致，停下输入后自动保存
        const areas = qsa(".mynote textarea", view);
        states = qsa(".note-state", view);
        states.forEach((s) => (s.textContent = progress.note(entry.id) ? "已保存" : "还没写"));
        areas.forEach((ta) =>
          ta.addEventListener("input", () => {
            areas.forEach((o) => {
              if (o !== ta) o.value = ta.value;
            });
            states.forEach((s) => (s.textContent = "正在保存"));
            save(entry.id, ta.value);
          }),
        );

        unsub = progress.subscribe((e) => {
          paint();
          if (e.kind === "merge" && !areas.some((a) => a === document.activeElement)) {
            const text = progress.note(entry.id);
            areas.forEach((a) => (a.value = text));
            states.forEach((s) => (s.textContent = text ? "已保存" : "还没写"));
          }
        });

        // 读到「划重点」就算读过
        io = new IntersectionObserver((ents) => {
          if (ents.some((x) => x.isIntersecting)) progress.markRead(entry.id);
        }, { threshold: 0.2 });
        io.observe(qs(".takeaways", view));

        window.addEventListener("scroll", onScroll, { passive: true });
        paint();
        paintBar();
      },
      unmount() {
        save.flush(entry.id, qs(".a-tail .mynote textarea", view)?.value ?? progress.note(entry.id));
        io?.disconnect();
        unsub?.();
        window.removeEventListener("scroll", onScroll);
        readbar.onclick = null;
        readbar.innerHTML = "";
        bar.firstElementChild.style.transform = "scaleX(0)";
        ctx.setReading(false);
      },
    };
  };
}
