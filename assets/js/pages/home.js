import { el, esc, qs, qsa } from "../core/dom.js";
import { dateParts, todayISO } from "../core/format.js";
import { createRuler } from "../ui/ruler.js";
import { leadHTML, paintRow, rowHTML } from "../ui/row.js";
import { paintSyncLine, syncLineHTML } from "../ui/syncview.js";

// 今日（某一期）：头条加列表，顶上一条日期尺，电脑两侧是栏目和进度
export function createHomePage(ctx) {
  const { repo, progress, sync } = ctx;

  return async (params) => {
    const today = todayISO();
    let date = params.date && repo.issue(params.date) ? params.date : (repo.latest?.date ?? null);
    let ruler = null;

    const view = el(`<div class="view home">
        <nav class="home-rail" aria-label="栏目"></nav>
        <div class="home-main">
          <div class="ruler"></div>
          <div class="issue"></div>
        </div>
        <aside class="home-side" aria-label="进度与同步"></aside>
      </div>`);
    const rail = qs(".home-rail", view);
    const issueEl = qs(".issue", view);
    const side = qs(".home-side", view);

    const issueOf = () => (date ? repo.issue(date) : null);
    const metasOf = (issue) => (issue ? issue.entries.map((id) => repo.meta(id)).filter(Boolean) : []);
    const nOf = (s) => (s.total ? `${s.read}/${s.total}` : "—");

    function paintMasthead() {
      const issue = issueOf();
      if (issue) ctx.masthead.setIssue(issue.number, dateParts(issue.date).full);
      else ctx.masthead.setIssue(null, "");
    }

    function paintRail() {
      rail.innerHTML =
        repo.pillars
          .map((p) => {
            const tracks = repo.tracks.filter((t) => t.pillar === p.slug);
            const n = tracks.reduce((s, t) => s + t.count, 0);
            return `<div class="rail-group"><span>${esc(p.name)}</span><span>${n} 篇</span></div>${tracks
                .map((t) => {
                  const s = progress.stats(repo.byTrack(t.slug));
                  return `<a class="rail-link" href="#/t/${t.slug}"><span class="rail-no">${t.no}</span><span class="rail-name">${esc(
                    t.name,
                  )}</span><span class="rail-n">${nOf(s)}</span></a>`;
                })
              .join("")}`;
          })
          .join("") +
        `<div class="rail-group"><span>往期</span><span>${repo.issues.length} 期</span></div>
         <a class="rail-link" href="#/archive"><span class="rail-no">—</span><span class="rail-name">全部往期</span><span class="rail-n">»</span></a>`;
    }

    function paintIssue() {
      const issue = issueOf();
      if (!issue) {
        issueEl.innerHTML = `<div class="empty"><p class="empty-t">第一期还在准备中。</p><p>稍后再来看。</p></div>`;
        return;
      }
      const list = metasOf(issue);
      const s = progress.stats(list);
      const latest = repo.latest;
      let right = "";
      if (latest && issue.date !== latest.date) {
        right = `<a class="issue-back" href="#/">回到最新一期 · 第 ${latest.number} 期</a>`;
      } else if (issue.date !== today) {
        right = `<span class="meta"><span>新一期还没出</span></span>`;
      }
      const p = dateParts(issue.date);
      issueEl.innerHTML = `<div class="issue-bar">
          <span class="meta"><b>${p.md} ${p.wdf}</b><span>${list.length} 篇</span><span>约 ${s.minutes} 分钟</span><span>已读 ${s.read} 篇</span></span>
          ${right}
        </div>
        ${list.length ? leadHTML(list[0], { trackName: repo.track(list[0].track)?.name ?? "", today }) : ""}
        ${list
          .slice(1)
          .map((m, i) =>
            rowHTML(m, { no: String(i + 2).padStart(2, "0"), trackName: repo.track(m.track)?.name ?? "", today }),
          )
          .join("")}`;
      repaint();
    }

    function paintSide() {
      const issue = issueOf();
      const list = metasOf(issue);
      const s = progress.stats(list);
      const favs = progress
        .favIds()
        .map((id) => repo.meta(id))
        .filter(Boolean)
        .slice(-3)
        .reverse();
      side.innerHTML = `<div class="side-block">
          <div class="rail-h">本期进度</div>
          <div class="side-big"><span class="sb-read">${s.read}</span><span>/${s.total} 篇</span></div>
          <div class="meter${s.read ? "" : " is-zero"}"><i></i></div>
          <div class="side-row mono"><span>约 ${s.minutes} 分钟</span><span>已读 ${s.readMinutes} 分钟</span></div>
        </div>
        <div class="side-block"><div class="rail-h">同步</div>${syncLineHTML()}<a class="side-more" href="#/me">管理同步</a></div>
        <div class="side-block"><div class="rail-h">收藏</div>${
          favs.length
            ? favs.map((m) => `<a class="side-link" href="#/e/${encodeURIComponent(m.id)}">${esc(m.title)}</a>`).join("")
            : `<div class="side-row mono"><span>在文章里点「收藏」，就会出现在这里。</span></div>`
        }</div>`;
      qs(".meter i", side).style.transform = `scaleX(${s.total ? s.read / s.total : 0})`;
      paintSyncLine(side, sync);
    }

    function repaint() {
      qsa(".row, .lead", issueEl).forEach((n) => paintRow(n, progress));
      paintRail();
      if (side.offsetParent !== null || window.innerWidth >= 1180) paintSide();
    }

    function paintAll(animate) {
      paintRail(); // 即使一期都还没有，左边的栏目导航也要画出来
      paintMasthead();
      paintIssue();
      if (animate) {
        issueEl.classList.remove("is-in");
        void issueEl.offsetWidth;
        issueEl.classList.add("is-in");
      }
    }

    paintAll(false);
    ctx.ruler = ruler = createRuler(qs(".ruler", view), {
      issues: repo.issues,
      selected: date,
      today,
      onSelect(day) {
        // 这里不改 date：交给路由触发 update，由它统一换列表、改报头
        ctx.navigate("/d/" + day, { replace: true });
      },
      onHover(day) {
        const issue = day ? repo.issue(day) : null;
        if (issue) ctx.masthead.setIssue(issue.number, dateParts(issue.date).full);
        else paintMasthead();
      },
    });

    const unsub = progress.subscribe(() => {
      qsa(".row, .lead", issueEl).forEach((n) => paintRow(n, progress));
      paintRail();
      paintSide();
    });
    const unsubSync = sync.subscribe(() => paintSide());

    return {
      el: view,
      // 换一期：只换中间的列表，两侧不动；日期尺的游标也要跟过去
      async update(next) {
        const day = next.date && repo.issue(next.date) ? next.date : (repo.latest?.date ?? null);
        if (day === date) return;
        date = day;
        ruler?.select(day); // select 只挪游标，不会再触发 onSelect，不会循环
        paintAll(true);
      },
      unmount() {
        unsub();
        unsubSync();
        ruler?.destroy();
        ctx.ruler = null;
      },
    };
  };
}
