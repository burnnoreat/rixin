import { el, esc, qs, qsa } from "../core/dom.js";
import { dateParts, pad2, pad3, todayISO } from "../core/format.js";
import { paintRow, rowHTML } from "../ui/row.js";

// 栏目页：一个栏目的全部内容，从早到晚排，顺着读
export function createTrackPage(ctx) {
  const { repo, progress } = ctx;
  return async (params) => {
    const track = repo.track(params.slug);
    if (!track) return ctx.notFound("没有这个栏目。");
    const today = todayISO();
    const list = repo.byTrack(track.slug);
    const s = progress.stats(list);
    const pillar = repo.pillars.find((p) => p.slug === track.pillar);

    const view = el(`<div class="view narrow">
        <header class="page-head">
          <div class="p-kicker"><a href="#/tracks">全部栏目</a><span>${esc(pillar?.name ?? "")}</span></div>
          <h1 class="page-title"><span class="title-no">${track.no}</span>${esc(track.name)}</h1>
          <p class="page-deck">${esc(track.summary)}</p>
          <div class="page-stat"><div class="meter${s.read ? "" : " is-zero"}"><i></i></div><span class="mono">已读 ${s.read} / ${s.total} 篇，从早到晚</span></div>
        </header>
        <div class="list">${
          list.length
            ? list
                .map((m, i) =>
                  rowHTML(m, { no: pad2(i + 1), trackName: track.name, today, date: dateParts(m.published).md }),
                )
                .join("")
            : `<div class="empty"><p class="empty-t">这个栏目还没有内容。</p></div>`
        }</div>
      </div>`);

    qs(".meter i", view).style.transform = `scaleX(${s.total ? s.read / s.total : 0})`;
    const paint = () => qsa(".row", view).forEach((n) => paintRow(n, progress));
    paint();
    const unsub = progress.subscribe(paint);
    return {
      el: view,
      mount() {
        document.title = `${track.name} · 日新`;
      },
      unmount: unsub,
    };
  };
}

// 栏目总表（手机底部「栏目」标签进来这里）
export function createTracksPage(ctx) {
  const { repo, progress } = ctx;
  return async () => {
    const total = repo.metas.length;
    const view = el(`<div class="view narrow">
        <header class="page-head">
          <div class="p-kicker">栏目</div>
          <h1 class="page-title">七个栏目</h1>
          <p class="page-deck">每个栏目是一条线，点进去从早到晚顺着读。现在一共 ${total} 篇。</p>
        </header>
        ${repo.pillars
          .map((p) => {
            const tracks = repo.tracks.filter((t) => t.pillar === p.slug);
            return `<section class="tk-group" aria-label="${esc(p.name)}">
                <div class="rail-h">${esc(p.name)} · ${tracks.reduce((n, t) => n + t.count, 0)} 篇</div>
                ${tracks
                  .map((t) => {
                    const s = progress.stats(repo.byTrack(t.slug));
                    return `<a class="tk" href="#/t/${t.slug}">
                        <span class="tk-no">${t.no}</span><span class="tk-name">${esc(t.name)}</span><span class="tk-n">${
                      s.total ? `${s.read}/${s.total}` : "—"
                    }</span>
                        <span class="tk-sum">${esc(t.summary)}</span><span class="meter${s.read ? "" : " is-zero"}"><i></i></span></a>`;
                  })
                  .join("")}
              </section>`;
          })
          .join("")}
      </div>`);
    const paint = () =>
      qsa(".tk", view).forEach((a) => {
        const slug = a.getAttribute("href").slice(4);
        const s = progress.stats(repo.byTrack(slug));
        qs(".tk-n", a).textContent = `${s.read}/${s.total}`;
        qs(".meter i", a).style.transform = `scaleX(${s.total ? s.read / s.total : 0})`;
      });
    paint();
    const unsub = progress.subscribe(paint);
    return {
      el: view,
      mount() {
        document.title = "栏目 · 日新";
      },
      unmount: unsub,
    };
  };
}

// 往期：按月分组
export function createArchivePage(ctx) {
  const { repo, progress } = ctx;
  return async () => {
    const issues = repo.issues;
    const groups = new Map();
    for (const i of issues) {
      const ym = dateParts(i.date).ym;
      if (!groups.has(ym)) groups.set(ym, []);
      groups.get(ym).push(i);
    }
    const view = el(`<div class="view narrow">
        <header class="page-head">
          <div class="p-kicker"><a href="#/">回到今日</a></div>
          <h1 class="page-title">往期 ${issues.length} 期</h1>
        </header>
        ${
          issues.length
            ? [...groups]
                .map(
                  ([ym, list]) => `<section class="ar-group"><div class="rail-h">${esc(ym)} · ${list.length} 期</div>${list
                    .map((i) => {
                      const s = progress.stats(i.entries.map((id) => repo.meta(id)).filter(Boolean));
                      const p = dateParts(i.date);
                      return `<a class="ar" href="#/d/${i.date}">
                          <span class="ar-no">第 ${pad3(i.number)} 期</span><span>${p.md} ${p.wdf}</span>
                          <span class="ar-n">${s.total} 篇 · 约 ${s.minutes} 分钟</span><span class="ar-read">已读 ${s.read}/${s.total}</span>
                        </a>`;
                    })
                    .join("")}</section>`,
                )
                .join("")
            : `<div class="empty"><p class="empty-t">还没有往期。</p></div>`
        }
      </div>`);
    const paint = () =>
      qsa(".ar", view).forEach((a) => {
        const date = a.getAttribute("href").slice(4);
        const issue = repo.issue(date);
        if (!issue) return;
        const s = progress.stats(issue.entries.map((id) => repo.meta(id)).filter(Boolean));
        qs(".ar-n", a).textContent = `${s.total} 篇 · 约 ${s.minutes} 分钟`;
        qs(".ar-read", a).textContent = `已读 ${s.read}/${s.total}`;
      });
    paint();
    const unsub = progress.subscribe(paint);
    return {
      el: view,
      mount() {
        document.title = "往期 · 日新";
      },
      unmount: unsub,
    };
  };
}
