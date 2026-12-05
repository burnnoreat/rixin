import { el, esc } from "../core/dom.js";

export function createToasts(root) {
  let timer = 0;
  let node = null;
  return function toast(text, ms = 1500) {
    if (node) node.remove();
    clearTimeout(timer);
    node = el(`<div class="toast">${esc(text)}</div>`);
    root.appendChild(node);
    timer = setTimeout(() => {
      node.classList.add("is-out");
      setTimeout(() => node.remove(), 320);
    }, ms);
  };
}

// 复制到剪贴板。优先用系统接口，老浏览器退回隐藏输入框的办法。
export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 退到下面的老办法 */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:-1000px;left:0;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
