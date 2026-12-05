import { qs } from "../core/dom.js";
import { icon } from "./icons.js";

const COL = Array.from({ length: 10 }, (_, d) => `<span>${d}</span>`).join("");

// 报头：刊名、期号（翻期时数字上下滚动）、日期、索引入口、我的
export function createMasthead(root, { onSearch }) {
  root.innerHTML = `
    <div class="masthead-in">
      <a class="brand" href="#/" aria-label="日新，回到首页">
        <span class="brand-name">日新</span>
        <span class="brand-latin">RIXIN</span>
      </a>
      <div class="issue-line" aria-live="off">
        <span class="issue-no">第<span class="issue-digits" id="issueDigits" aria-hidden="true"></span><span class="sr-only" id="issueSr"></span>期</span>
        <span class="issue-date" id="issueDate"></span>
      </div>
      <div class="mast-actions">
        <button class="mast-btn" type="button" data-act="search" aria-label="打开索引搜索">${icon("search")}<span class="mast-label">索引</span><kbd>/</kbd></button>
        <a class="mast-btn" href="#/me" data-nav="me"><span class="mast-label">我的</span><i class="mast-dot" aria-hidden="true"></i></a>
      </div>
    </div>`;
  const digits = qs("#issueDigits", root);
  const sr = qs("#issueSr", root);
  const line = qs(".issue-line", root);
  const date = qs("#issueDate", root);
  const me = qs('[data-nav="me"]', root);
  const dot = qs(".mast-dot", root);
  const search = qs('[data-act="search"]', root);
  search.addEventListener("click", onSearch);
  let shown = null;

  function drawDigits(no) {
    const want = String(Math.max(0, no)).padStart(3, "0").split("");
    let cols = digits.querySelectorAll(".dg");
    if (cols.length !== 3) {
      digits.innerHTML = want.map(() => `<span class="dg"><span class="dg-in">${COL}</span></span>`).join("");
      cols = digits.querySelectorAll(".dg");
    }
    cols.forEach((c, i) => {
      c.firstElementChild.style.transform = `translateY(-${want[i]}em)`;
    });
  }

  return {
    // number 为 null 表示还没有任何一期：整段「第 N 期 · 日期」都藏起来
    setIssue(number, dateText) {
      line.hidden = number == null;
      if (number == null) {
        digits.innerHTML = "";
        sr.textContent = "";
        date.textContent = "";
        shown = null;
        return;
      }
      if (number !== shown) {
        drawDigits(number);
        sr.textContent = String(number);
        shown = number;
      }
      date.textContent = dateText ?? "";
    },
    setActive(name) {
      me.setAttribute("aria-current", name === "me" ? "page" : "false");
    },
    setDot(on) {
      dot.classList.toggle("is-on", !!on);
    },
    setSearchOpen(open) {
      search.setAttribute("aria-pressed", open ? "true" : "false");
      search.closest(".masthead").style.visibility = open ? "hidden" : "";
    },
  };
}
