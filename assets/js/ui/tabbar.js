import { qsa } from "../core/dom.js";

const TABS = [
  { id: "home", label: "今日", href: "#/" },
  { id: "tracks", label: "栏目", href: "#/tracks" },
  { id: "search", label: "索引" },
  { id: "me", label: "我的", href: "#/me" },
];

// 手机底部的四个标签：文字标签，选中项顶部一道信号色短线
export function createTabbar(root, { onSearch }) {
  root.innerHTML = TABS.map((t) =>
    t.href
      ? `<a class="tab" data-tab="${t.id}" href="${t.href}">${t.label}</a>`
      : `<button class="tab" type="button" data-tab="${t.id}">${t.label}</button>`,
  ).join("");
  const search = root.querySelector('[data-tab="search"]');
  search.addEventListener("click", onSearch);

  return {
    setActive(name) {
      for (const node of qsa(".tab", root)) {
        const on = node.dataset.tab === name;
        node.classList.toggle("is-active", on);
        if (node.tagName === "A") node.setAttribute("aria-current", on ? "page" : "false");
        else node.setAttribute("aria-pressed", on ? "true" : "false");
      }
    },
  };
}
