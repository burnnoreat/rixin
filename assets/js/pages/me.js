import { el, esc, qs, qsa } from "../core/dom.js";
import { dateParts, todayISO } from "../core/format.js";
import { createSyncPanel } from "../ui/syncview.js";
import { paintRow, rowHTML } from "../ui/row.js";

// 构建时间是 UTC，这里换算成北京时间再显示（先加 8 小时再取各段，日期才会跟着翻）
const beijing = (iso) => {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return "";
  const d = new Date(t.getTime() + 8 * 3600000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}.${p(d.getUTCMonth() + 1)}.${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
};

// 我的：同步、进度、收藏、笔记、快捷键、版本
export function createMePage(ctx) {
  const { repo, progress, sync } = ctx;
  return async () => {
    const today = todayISO();
    const site = repo.site;
    const view = el(`<div class="view narrow me">
        <header class="page-head">
          <div class="p-kicker">我的</div>
          <h1 class="page-title">学习记录</h1>
          <div class="me-stats"></div>
        </header>
        <section class="me-sec"><h2>同步</h2><div id="syncRoot"></div></section>
        <section class="me-sec"><h2>各栏目进度</h2><div class="me-tracks"></div></section>
        <section class="me-sec"><h2>收藏</h2><div class="me-list me-favs"></div></section>
        <section class="me-sec"><h2>笔记</h2><div class="me-list me-notes"></div></section>
        <section class="me-sec kbd-only"><h2>快捷键</h2><div class="kbd-list">
            <div><span><kbd>/</kbd> 或 <kbd>Ctrl</kbd> + <kbd>K</kbd></span><span>打开索引搜索</span></div>
            <div><span><kbd>←</kbd><kbd>→</kbd></span><span>在首页翻到前后一期</span></div>
            <div><span><kbd>↑</kbd><kbd>↓</kbd><kbd>↵</kbd></span><span>在索引里选择和打开</span></div>
            <div><span><kbd>esc</kbd></span><span>关闭索引</span></div>
          </div></section>
        <section class="me-sec"><h2>关于</h2>
          <p class="about">${esc(site?.motto ?? "")} 每天一期，AI 与生活两个板块。每篇末尾都列了来源，涉及工具和价格的内容带复核期，过了期会标「待复核」。</p>
          <div class="ver"></div></section>
      </div>`);

    const stats = qs(".me-stats", view);
    const tracks = qs(".me-tracks", view);
    const favs = qs(".me-favs", view);
    const notes = qs(".me-notes", view);
    const ver = qs(".ver", view);

    const row = (m) =>
      rowHTML(m, { no: "", trackName: repo.track(m.track)?.name ?? "", today, date: dateParts(m.published).md });

    function paint() {
      const s = progress.stats(repo.metas);
      const favIds = progress.favIds();
      const noteIds = progress.noteIds();
      stats.innerHTML = s.total
        ? `<div class="me-stat"><b>${s.read}</b><span>/ ${s.total} 篇已读</span></div>
        <div class="me-stat"><b>${favIds.length}</b><span>收藏</span></div>
        <div class="me-stat"><b>${noteIds.length}</b><span>笔记</span></div>`
        : `<div class="me-stat"><span>还没有内容，等第一期发布。</span></div>`;

      tracks.innerHTML = repo.pillars
        .map((p) => {
          const list = repo.tracks.filter((t) => t.pillar === p.slug);
          return `<div class="rail-group"><span>${esc(p.name)}</span></div>${list
            .map((t) => {
              const ts = progress.stats(repo.byTrack(t.slug));
              return `<a class="tk" href="#/t/${t.slug}"><span class="tk-no">${t.no}</span><span class="tk-name">${esc(t.name)}</span><span class="tk-n">${
                ts.total ? `${ts.read}/${ts.total}` : "—"
              }</span><span class="meter${ts.read ? "" : " is-zero"}"><i></i></span></a>`;
            })
            .join("")}`;
        })
        .join("");
      qsa(".tk", tracks).forEach((a) => {
        const ts = progress.stats(repo.byTrack(a.getAttribute("href").slice(4)));
        qs(".meter i", a).style.transform = `scaleX(${ts.total ? ts.read / ts.total : 0})`;
      });

      favs.innerHTML = favIds.length
        ? favIds
            .map((id) => repo.meta(id))
            .filter(Boolean)
            .map(row)
            .join("")
        : `<div class="me-empty">还没有收藏。在文章里点「收藏」，以后好找。</div>`;
      notes.innerHTML = noteIds.length
        ? noteIds
            .map((id) => ({ m: repo.meta(id), text: progress.note(id) }))
            .filter((x) => x.m)
            .map((x) => row(x.m) + `<div class="me-note">${esc(x.text)}</div>`)
            .join("")
        : `<div class="me-empty">还没有笔记。读的时候随手记一句，会跟着账号同步。</div>`;
      qsa(".row", view).forEach((n) => paintRow(n, progress));

      ver.textContent = repo.manifest
        ? `内容版本 ${beijing(repo.manifest.builtAt)} · 共 ${repo.issues.length} 期 ${repo.metas.length} 篇${repo.offline ? " · 当前离线，显示的是本机缓存" : ""}`
        : "内容还没加载出来";
    }

    paint();
    const panel = createSyncPanel(qs("#syncRoot", view), {
      sync,
      syncer: ctx.syncer,
      progress,
      toast: ctx.toast,
    });
    const unsub = progress.subscribe(() => {
      paint();
      panel.paint();
    });
    const unsubSync = sync.subscribe(() => panel.paint());

    return {
      el: view,
      mount() {
        document.title = "我的 · 日新";
      },
      unmount() {
        unsub();
        unsubSync();
      },
    };
  };
}
