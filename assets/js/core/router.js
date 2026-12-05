import { el, reducedMotion, safeStorage } from "./dom.js";

// 一个地址对应本站的哪个页面（不含 #），比如 /d/2026-12-02；不是本站的地址返回 null
export function routeOf(url) {
  const u = new URL(url, location.href);
  if (u.origin !== location.origin || u.pathname !== location.pathname || u.search !== location.search) return null;
  return u.hash.slice(1) || "/";
}

// 每个页面离开时停在哪儿。放在会话存储里，刷新过页面也还能回到原来的位置
const SS_SCROLL = "rx:scroll.v1";
const SCROLL_MAX = 80;
function createScrollMemory() {
  const session = safeStorage(() => sessionStorage);
  const map = new Map(Object.entries(session.get(SS_SCROLL) ?? {}));
  return {
    get: (href) => map.get(href),
    set(href, y) {
      // 先删再放，让刚访问的页面排在最后，容量满时淘汰的是最久没动的
      map.delete(href);
      map.set(href, y);
      while (map.size > SCROLL_MAX) map.delete(map.keys().next().value);
      session.set(SS_SCROLL, Object.fromEntries(map));
    },
  };
}

// 哈希路由。每个页面是一个工厂：(params, query, nav) => Promise<{ el, mount?, unmount?, update? }>。
// nav.from 是上一个页面，nav.push 表示是点过来的（浏览器的前进、后退不算）。
// 同一个页面只换参数时（比如换一期）调用 update，返回 false 表示「我要整页重画」。
export function createRouter({ routes, mount, onRoute, onLeave }) {
  const byName = new Map(routes.map((r) => [r.name, r]));
  const scrollMemory = createScrollMemory();
  // 刷新后的滚动位置由我们自己恢复：浏览器原生的恢复发生在页面还是空壳的时候，恢复不到
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  let current = null;
  let firstRun = true;
  let initiated = false; // 接下来这次换页是不是程序发起的（点站内链接、navigate、back 兜底）
  let generation = 0; // 每次导航加一；被更新的导航取代的旧导航要中途退出
  let redo = false; // 内容更新了，当前页要整体重画
  let pendingBack = null; // back() 发起的「后退」应该落到哪个页面
  let afterBack = null; // 后退还没落地时用户又点了别的地方：后退完成后接着去这里
  let home = null; // 这次访问里最近看过的首页：{ path, date }

  // 离开页面（刷新、关标签、跳外站）前把位置记下来，刷新后才能回到原来读到的地方
  window.addEventListener("pagehide", () => {
    if (current) scrollMemory.set(current.href, window.scrollY);
  });

  // 站内链接统一交给 navigate。这样凡是没经过这里的换页，就只可能是浏览器的前进、后退。
  // （新标签打开、长按之类保持浏览器默认行为。）
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
    if (!a || a.target || a.hasAttribute("download")) return;
    const path = routeOf(a.href);
    if (path === null) return;
    e.preventDefault();
    api.navigate(path);
  });

  function parse() {
    const h = location.hash.slice(1);
    const qi = h.indexOf("?");
    const path = (qi >= 0 ? h.slice(0, qi) : h) || "/";
    const query = Object.fromEntries(new URLSearchParams(qi >= 0 ? h.slice(qi + 1) : ""));
    for (const r of routes) {
      const m = r.pattern.exec(path);
      if (m) return { route: r, raw: m, query };
    }
    return { route: null, raw: null, query };
  }

  function remember(name, params, path) {
    if (name === "home") home = { path, date: params.date };
  }

  async function run() {
    const traversal = !initiated;
    initiated = false;
    const repaint = redo;
    redo = false;
    const gen = ++generation;
    const parsed = parse();
    const def = parsed.route ?? byName.get("home");
    const params = {};
    def.keys.forEach((k, i) => {
      params[k] = decodeURIComponent(parsed.raw ? parsed.raw[i + 1] : "");
    });
    const href = location.href;
    const path = routeOf(href) ?? "/";

    // back() 后退到的页面和预期不一致（历史记录被刷新或恢复过），改成直接打开
    if (pendingBack) {
      const want = pendingBack;
      pendingBack = null;
      if (want !== path) {
        api.navigate(want);
        return;
      }
    } else if (afterBack) {
      // 后退正在路上时用户又点了一页：先落回该落的页，再马上转去用户点的那页
      const p = afterBack;
      afterBack = null;
      if (p !== path) {
        api.navigate(p);
        return;
      }
    }

    if (current) scrollMemory.set(current.href, window.scrollY);

    if (!repaint && current && current.name === def.name && current.view.update) {
      const handled = await current.view.update(params, parsed.query);
      if (gen !== generation) return;
      if (handled !== false) {
        current.href = href;
        current.params = params;
        current.path = path;
        remember(def.name, params, path);
        onRoute?.(def.name, params);
        return;
      }
    }

    onLeave?.();
    current?.view.unmount?.();
    const nav = {
      from: current ? { name: current.name, params: current.params, path: current.path } : null,
      push: !traversal && !repaint,
    };
    current = null;

    let view;
    try {
      view = await def.view(params, parsed.query, nav);
    } catch (e) {
      console.error(e);
      view = {
        el: el(
          `<div class="view"><section class="empty"><p class="empty-t">这一页没加载出来。</p><p>可能是网络不稳，<a href="#/">回到今日</a>再试一次。</p></section></div>`,
        ),
      };
    }
    if (gen !== generation) return; // 等数据的时候用户又去了别的页面

    const target = traversal ? (scrollMemory.get(href) ?? 0) : 0;
    let done = false;
    const commit = () => {
      done = true;
      const stay = window.scrollY;
      mount(view.el);
      if (firstRun) {
        // 第一次打开（含刷新）：回到离开时读到的位置
        firstRun = false;
        const saved = scrollMemory.get(href);
        if (saved) requestAnimationFrame(() => window.scrollTo(0, saved));
      } else {
        window.scrollTo(0, repaint ? stay : target);
      }
      current = { name: def.name, params, href, path, view };
      remember(def.name, params, path);
      onRoute?.(def.name, params);
      view.mount?.();
    };

    if (document.startViewTransition && !reducedMotion()) {
      try {
        await document.startViewTransition(commit).finished;
      } catch {
        // 动画被打断：没来得及换页就自己换，换过了就不重复
        if (!done && gen === generation) commit();
      }
    } else {
      commit();
    }
  }

  const api = {
    start() {
      window.addEventListener("hashchange", run);
      initiated = true; // 第一次打开不算前进、后退
      return run();
    },
    navigate(path, { replace = false } = {}) {
      // 上一次「后退」还在路上：真实后退落地会踩掉刚 push 的记录。把这次点击记下来，
      // 等后退落地后马上转过去，用户的意图不丢，历史栈也不会乱
      if (pendingBack) {
        afterBack = path;
        return;
      }
      initiated = true;
      const target = "#" + path;
      if (replace) {
        history.replaceState(null, "", target + location.search);
        return run();
      }
      if (location.hash === target || (!location.hash && path === "/")) return run();
      location.hash = target;
    },
    // 「回到某一页」：pop 为 true 表示刚才是从那一页点进来的，直接后退，滚动位置也跟着回来；否则打开它
    back(path, { pop = false } = {}) {
      if (!pop) return this.navigate(path);
      if (pendingBack) return; // 上一次后退还没落地，这次忽略
      pendingBack = path;
      history.back();
      // 前面没有可退的记录时什么都不会发生，这时改成直接打开
      setTimeout(() => {
        if (pendingBack === path) {
          pendingBack = null;
          const p = afterBack ?? path;
          afterBack = null;
          this.navigate(p);
        }
      }, 400);
    },
    // 当前页面的数据变了，重新跑一遍
    refresh() {
      initiated = true;
      redo = true;
      return run();
    },
    get current() {
      return current ? { name: current.name, params: current.params } : null;
    },
    get home() {
      return home;
    },
  };
  return api;
}
