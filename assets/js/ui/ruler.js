import { qs, qsa, clamp } from "../core/dom.js";
import { addDays, dateParts } from "../core/format.js";

const MAX_DAYS = 400; // 最多画最近 400 天，更早的期数走「往期」页

// 日期尺：一行日期，中间一根游标。拖动时日期从游标下经过，松手吸附到最近的一期。
export function createRuler(container, { issues, selected, today, onSelect, onHover }) {
  const issueMap = new Map(issues.map((i) => [i.date, i]));
  const dates = issues.map((i) => i.date).sort(); // 从早到晚
  const oldest = dates[0] ?? today;
  let start = addDays(today, -(MAX_DAYS - 1));
  if (oldest > start) start = oldest;

  const days = [];
  for (let d = start; d <= today; d = addDays(d, 1)) days.push(d);

  container.innerHTML = `
    <div class="ruler-in" role="slider" tabindex="0" aria-label="翻期：左右拖动，或按左右方向键"
      aria-orientation="horizontal" aria-valuemin="1" aria-valuemax="${issues.length}">
      <div class="ruler-track">
        ${days
          .map((d) => {
            const p = dateParts(d);
            const has = issueMap.has(d);
            return `<span class="tick${has ? " has-issue" : " is-empty"}${d === today ? " is-today" : ""}" data-date="${d}"><span class="tick-wd">${
              d === today ? "今天" : p.wd1
            }</span><span class="tick-d">${p.d}</span></span>`;
          })
          .join("")}
      </div>
      <i class="ruler-cursor" aria-hidden="true"></i>
    </div>`;

  const view = qs(".ruler-in", container);
  const track = qs(".ruler-track", container);
  const ticks = qsa(".tick", container);
  const index = new Map(days.map((d, i) => [d, i]));

  let cur = selected;
  let offset = 0;
  let dragging = false;
  let moved = false;
  let pid = null;
  let sx = 0;
  let so = 0;
  let hoverIdx = -1;
  let downDay = null;

  const tick = () => parseFloat(getComputedStyle(container).getPropertyValue("--tick")) || 46;
  const centerOf = (i) => i * tick() + tick() / 2;
  const cursorX = () => view.clientWidth / 2;
  const minOffset = () => cursorX() - centerOf(days.length - 1);
  const maxOffset = () => cursorX() - centerOf(0);

  function apply(animate) {
    track.style.transition = animate ? `transform var(--t-med) var(--ease)` : "none";
    track.style.transform = `translate3d(${offset}px,0,0)`;
  }

  function mark() {
    ticks.forEach((t, i) => {
      t.classList.toggle("is-selected", days[i] === cur);
      t.classList.toggle("is-hover", i === hoverIdx && days[i] !== cur);
    });
  }

  function announce() {
    const issue = issueMap.get(cur);
    view.setAttribute("aria-valuenow", String(issue?.number ?? 1));
    view.setAttribute("aria-valuetext", issue ? `第 ${issue.number} 期，${dateParts(cur).md}` : "没有内容");
  }

  function goTo(date, animate) {
    const i = index.get(date);
    if (i === undefined) return;
    offset = cursorX() - centerOf(i);
    apply(animate);
  }

  // 游标下现在压着哪一天
  const under = () => clamp(Math.round((cursorX() - offset - tick() / 2) / tick()), 0, days.length - 1);

  function preview() {
    const i = under();
    if (i === hoverIdx) return;
    hoverIdx = i;
    mark();
    onHover?.(issueMap.has(days[i]) ? days[i] : null);
  }

  // 松手：压着有内容的一天就翻到那期，否则吸附到最近的一期
  function settle() {
    const i = under();
    hoverIdx = -1;
    const day = days[i];
    if (issueMap.has(day)) {
      if (day === cur) goTo(cur, true);
      else select(day);
      onHover?.(null);
      return;
    }
    let best = dates[0];
    let bestDist = Infinity;
    for (const d of dates) {
      const dist = Math.abs(index.get(d) - i);
      if (dist < bestDist) {
        best = d;
        bestDist = dist;
      }
    }
    onHover?.(null);
    if (best !== cur) select(best);
    else goTo(cur, true);
  }

  function select(day) {
    cur = day;
    goTo(day, true);
    mark();
    announce();
    onSelect?.(day);
  }

  // 拖过头时有一点阻尼，松手弹回
  const rubber = (o) => {
    const lo = minOffset();
    const hi = maxOffset();
    if (o > hi) return hi + (o - hi) * 0.3;
    if (o < lo) return lo + (o - lo) * 0.3;
    return o;
  };

  view.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    dragging = true;
    moved = false;
    pid = e.pointerId;
    sx = e.clientX;
    so = offset;
    // 抓住指针以后，抬起的事件不再指向原来的日期，所以按下时先记下按的是哪一天
    downDay = e.target.closest(".tick")?.dataset.date ?? null;
    view.setPointerCapture(pid);
    view.classList.add("is-dragging");
    track.style.transition = "none";
  });

  view.addEventListener("pointermove", (e) => {
    if (!dragging || e.pointerId !== pid) return;
    const dx = e.clientX - sx;
    if (Math.abs(dx) > 3) moved = true;
    if (!moved) return;
    offset = rubber(so + dx);
    apply(false);
    preview();
  });

  const finish = (e) => {
    if (!dragging || e.pointerId !== pid) return;
    dragging = false;
    pid = null;
    view.classList.remove("is-dragging");
    if (moved) {
      settle();
      return;
    }
    // 没拖动，算点选
    const day = downDay;
    downDay = null;
    if (!day) return;
    if (issueMap.has(day)) {
      if (day === cur) goTo(cur, true);
      else select(day);
    } else {
      offset = cursorX() - centerOf(index.get(day));
      settle();
    }
  };
  view.addEventListener("pointerup", finish);
  view.addEventListener("pointercancel", (e) => {
    if (!dragging || e.pointerId !== pid) return;
    dragging = false;
    pid = null;
    downDay = null;
    view.classList.remove("is-dragging");
    hoverIdx = -1;
    mark();
    onHover?.(null);
    goTo(cur, true);
  });

  // 触控板左右滑动、Shift + 滚轮
  let wheelTimer = 0;
  view.addEventListener(
    "wheel",
    (e) => {
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!dx) return;
      e.preventDefault();
      offset = clamp(offset - dx, minOffset(), maxOffset());
      apply(false);
      preview();
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(settle, 200);
    },
    { passive: false },
  );

  view.addEventListener("keydown", (e) => {
    const i = dates.indexOf(cur);
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      if (i <= 0) return;
      e.preventDefault();
      select(dates[i - 1]);
    } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      if (i >= dates.length - 1) return;
      e.preventDefault();
      select(dates[i + 1]);
    } else if (e.key === "Home") {
      if (dates.length) select(dates[0]);
    } else if (e.key === "End") {
      if (dates.length) select(dates[dates.length - 1]);
    }
  });

  const ro = new ResizeObserver(() => goTo(cur, false));
  ro.observe(view);
  // 这一条不该出现滚动条，但被脚本或浏览器「滚到可见」时会被悄悄挪动，挪回去
  view.addEventListener("scroll", () => {
    if (view.scrollLeft) view.scrollLeft = 0;
  });

  mark();
  announce();
  requestAnimationFrame(() => goTo(cur, false));

  return {
    // 页面从别处换了期（比如按了左右键），日期尺跟过去
    select(day) {
      if (!index.has(day)) return;
      cur = day;
      hoverIdx = -1;
      goTo(day, true);
      mark();
      announce();
    },
    prev() {
      const i = dates.indexOf(cur);
      if (i > 0) select(dates[i - 1]);
    },
    next() {
      const i = dates.indexOf(cur);
      if (i >= 0 && i < dates.length - 1) select(dates[i + 1]);
    },
    destroy() {
      ro.disconnect();
      clearTimeout(wheelTimer);
      container.innerHTML = "";
    },
  };
}
