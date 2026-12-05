const ENT = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ENT[c]);

export function el(html) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export const qs = (sel, root = document) => root.querySelector(sel);
export const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// 事件委托：root 上监听 type，命中 sel 的最近祖先时调用 fn
export function on(root, type, sel, fn, opts) {
  root.addEventListener(
    type,
    (e) => {
      const t = e.target.closest(sel);
      if (t && root.contains(t)) fn(e, t);
    },
    opts,
  );
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function debounce(fn, ms) {
  let t = 0;
  const d = (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
  d.cancel = () => clearTimeout(t);
  d.flush = (...args) => {
    clearTimeout(t);
    fn(...args);
  };
  return d;
}

export const reducedMotion = () =>
  window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function idle(fn, timeout = 3000) {
  if ("requestIdleCallback" in window) return window.requestIdleCallback(() => fn(), { timeout });
  return setTimeout(fn, 200);
}

// 包装一层存储：全局对象访问即抛（旧浏览器的隐私模式）、写满、被禁用，都不影响页面运行，
// 退回内存版（页面刷新后就没了，但功能都在）。传入 getter 而不是全局对象本身，
// 这样「访问即抛」的浏览器也只在包装时抛一次，模块加载不会崩。
export function safeStorage(getArea) {
  let area = null;
  try {
    area = getArea();
    const t = "__rx_probe__";
    area.setItem(t, "1");
    area.removeItem(t);
  } catch {
    area = null;
  }
  const mem = new Map();
  const src = area ?? {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
    key: (i) => [...mem.keys()][i] ?? null,
    get length() {
      return mem.size;
    },
  };
  return {
    get(key) {
      try {
        const s = src.getItem(key);
        return s ? JSON.parse(s) : null;
      } catch {
        return null;
      }
    },
    set(key, val) {
      try {
        src.setItem(key, JSON.stringify(val));
        return true;
      } catch {
        return false;
      }
    },
    del(key) {
      try {
        src.removeItem(key);
      } catch {
        /* 同上 */
      }
    },
    keys(prefix) {
      const out = [];
      try {
        for (let i = 0; i < src.length; i++) {
          const k = src.key(i);
          if (k && k.startsWith(prefix)) out.push(k);
        }
      } catch {
        /* 同上 */
      }
      return out;
    },
  };
}
