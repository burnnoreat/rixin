import { el, idle } from "./core/dom.js";
import { dateParts } from "./core/format.js";
import { createRepo } from "./core/repo.js";
import { createProgress } from "./core/progress.js";
import { createSync } from "./core/sync.js";
import { createSyncer } from "./core/syncer.js";
import { createRouter } from "./core/router.js";
import { createToasts } from "./ui/toast.js";
import { createMasthead } from "./ui/masthead.js";
import { createTabbar } from "./ui/tabbar.js";
import { createPalette } from "./ui/palette.js";
import { createHomePage } from "./pages/home.js";
import { createEntryPage } from "./pages/entry.js";
import { createArchivePage, createTrackPage, createTracksPage } from "./pages/lists.js";
import { createMePage } from "./pages/me.js";

const $ = (id) => document.getElementById(id);
const main = $("main");
const readbar = $("readbar");
const tabbarEl = $("tabbar");

const repo = createRepo();
repo.boot(); // 先用本机缓存，第一屏不等网络
const progress = createProgress();
const sync = createSync();
const syncer = createSyncer({ sync, progress });
const toast = createToasts($("toasts"));

let palette;
let router;
const openPalette = () => palette.open();

const masthead = createMasthead($("masthead"), { onSearch: openPalette });
const tabbar = createTabbar(tabbarEl, { onSearch: openPalette });
palette = createPalette($("palette"), {
  repo,
  onNavigate: (path) => router.navigate(path),
  onOpenChange: (open) => masthead.setSearchOpen(open),
});

// 文章页：隐藏底部标签栏，换成阅读操作条
const setReading = (on) => {
  document.body.classList.toggle("is-reading", on);
  readbar.hidden = !on;
  tabbarEl.hidden = on;
};

const ctx = {
  repo,
  progress,
  sync,
  syncer,
  toast,
  masthead,
  ruler: null,
  setReading,
  navigate: (path, opts) => router.navigate(path, opts),
  back: (path, opts) => router.back(path, opts),
  home: () => router.home,
  notFound: async (text) => ({
    el: el(`<div class="view"><section class="empty"><p class="empty-t">${text}</p><p><a href="#/">回到今日</a></p></section></div>`),
    mount() {
      document.title = "日新";
    },
  }),
};

const routes = [
  { name: "home", pattern: /^\/(?:d\/(\d{4}-\d{2}-\d{2}))?\/?$/, keys: ["date"], view: createHomePage(ctx) },
  { name: "entry", pattern: /^\/e\/([a-z0-9-]+)\/?$/, keys: ["id"], view: createEntryPage(ctx) },
  { name: "track", pattern: /^\/t\/([a-z0-9-]+)\/?$/, keys: ["slug"], view: createTrackPage(ctx) },
  { name: "tracks", pattern: /^\/tracks\/?$/, keys: [], view: createTracksPage(ctx) },
  { name: "archive", pattern: /^\/archive\/?$/, keys: [], view: createArchivePage(ctx) },
  { name: "me", pattern: /^\/me\/?$/, keys: [], view: createMePage(ctx) },
];

router = createRouter({
  routes,
  mount: (node) => main.replaceChildren(node),
  onLeave: () => setReading(false),
  onRoute(name) {
    const tab = name === "home" || name === "archive" ? "home" : name === "track" || name === "tracks" ? "tracks" : name === "me" ? "me" : "";
    tabbar.setActive(tab);
    masthead.setActive(name === "me" ? "me" : "");
    // 非首页的页面，报头显示最新一期；首页自己管报头
    if (name !== "home") {
      const latest = repo.latest;
      if (latest) masthead.setIssue(latest.number, dateParts(latest.date).full);
      else masthead.setIssue(null, "");
    }
  },
});

// 第一次来（本机没有缓存）先等内容到了再画，避免先闪一下空页面；来过则立刻用缓存，后台再更新
let firstVisit = !repo.ready;
(async () => {
  if (firstVisit) await repo.refresh();
  await router.start();
  if (firstVisit) return;
  const changed = await repo.refresh();
  if (changed) {
    palette.refresh();
    router.refresh();
  } else if (router.current?.name !== "home") {
    const latest = repo.latest;
    if (latest) masthead.setIssue(latest.number, dateParts(latest.date).full);
  }
})();

// 空下来再做的事：预取搜索索引、连云端看有没有登录过
idle(() => {
  palette.preload();
  sync.init().then((st) => {
    if (st.status === "ready") syncer.start();
  });
});
sync.subscribe((st) => masthead.setDot(st.status === "error" || st.status === "offline"));

// 快捷键：/ 或 Ctrl(K) 打开索引；首页左右方向键翻期
window.addEventListener("keydown", (e) => {
  const t = e.target;
  const typing = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
  if ((e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey)) || (!typing && e.key === "/" && !palette.isOpen())) {
    e.preventDefault();
    openPalette();
    return;
  }
  if (typing || palette.isOpen() || router.current?.name !== "home" || !ctx.ruler) return;
  if (t?.closest?.(".ruler-in")) return; // 焦点在日期尺上时，方向键由它自己处理
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    ctx.ruler.prev();
  } else if (e.key === "ArrowRight") {
    e.preventDefault();
    ctx.ruler.next();
  }
});
