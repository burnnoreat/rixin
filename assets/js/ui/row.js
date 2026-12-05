import { esc } from "../core/dom.js";
import { icon } from "./icons.js";

// 标题里可以在指定的地方换行（tb 是 build 从 titleBreak 拼出来的数组），没有就用浏览器的默认断行
const titleText = (m) => (Array.isArray(m.tb) && m.tb.length ? m.tb.map(esc).join("<wbr>") : esc(m.title));

// 易过时的内容过了复核期，列表里标出来，提醒读者留意
function metaHTML(m, trackName, today, showDate) {
  const stale = m.trend && m.reviewBy < today;
  return `<div class="meta"><b>${esc(trackName)}</b><span>${esc(m.level)}</span><span>${m.minutes} 分钟</span>${
    showDate ? `<span>${esc(showDate)}</span>` : ""
  }${stale ? `<span class="stale" title="原定 ${esc(m.reviewBy)} 前复核，内容可能已有变化">待复核</span>` : ""}${
    m.checked ? "<span>已核对</span>" : ""
  }</div>`;
}

export function rowHTML(m, { no, trackName, today, date }) {
  return `<a class="row" href="#/e/${encodeURIComponent(m.id)}" data-id="${esc(m.id)}">
      <div class="row-body">
        <h2 class="row-title"><span class="row-no">${no}</span>${titleText(m)}</h2>
        <p class="row-deck">${esc(m.deck)}</p>
        ${metaHTML(m, trackName, today, date)}
      </div>
      <div class="row-state">${icon("bookmark", "favmark")}<i class="dot" aria-hidden="true"></i><span class="sr-only"></span></div>
    </a>`;
}

export function leadHTML(m, { trackName, today }) {
  return `<a class="lead" href="#/e/${encodeURIComponent(m.id)}" data-id="${esc(m.id)}">
      <div class="lead-kicker"><span>本期头条</span><span>${esc(m.level)} · ${m.minutes} 分钟</span></div>
      <h1 class="lead-title">${titleText(m)}</h1>
      <p class="lead-deck">${esc(m.deck)}</p>
      <div class="meta"><b>${esc(trackName)}</b>${
        m.trend && m.reviewBy < today
          ? `<span class="stale" title="原定 ${esc(m.reviewBy)} 前复核，内容可能已有变化">待复核</span>`
          : ""
      }${m.checked ? "<span>已核对</span>" : ""}<i class="dot lead-dot" aria-hidden="true"></i><span class="sr-only"></span></div>
    </a>`;
}

// 把已读、收藏的状态画到一条上（头条和普通行通用）
export function paintRow(row, progress) {
  const id = row.dataset.id;
  const read = progress.isRead(id);
  row.classList.toggle("is-read", read);
  row.classList.toggle("is-fav", progress.isFav(id));
  const sr = row.querySelector(".sr-only");
  if (sr) sr.textContent = read ? "已读" : "未读";
}
