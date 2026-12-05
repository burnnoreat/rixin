import { debounce } from "./dom.js";

// 同步调度：本地一有改动就安排一次「拉取 → 合并 → 上传」，回到前台、网络恢复时也会同步。
// 同一时刻只跑一轮；跑动期间来的新改动攒到下一轮。
const MIN_GAP = 20000; // 自动同步的最小间隔
const PERIOD = 180000; // 页面在前台时每隔三分钟对一次

export function createSyncer({ sync, progress }) {
  let running = false;
  let again = false;
  let lastAuto = 0;
  let lastError = "";

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function cycle() {
    if (!sync.signedIn || sync.state.status === "loading") return false;
    if (running) {
      again = true;
      return false;
    }
    running = true;
    try {
      // 冲突（两台设备同时写）时重新「拉取→合并→上传」，最多三次，带退避
      for (let attempt = 0; attempt < 3; attempt++) {
        sync.setStatus("syncing");
        const remote = await sync.pull();
        if (remote) progress.merge(remote);
        try {
          await sync.push(progress.state);
          lastError = "";
          sync.markSynced();
          return true;
        } catch (e) {
          if ((e.status === 409 || e.message === "conflict") && attempt < 2) {
            await sleep(800 + attempt * 900);
            continue;
          }
          throw e;
        }
      }
      return false;
    } catch (e) {
      console.warn("[日新] 同步失败", e);
      lastError = sync.describe(e);
      sync.setStatus(navigator.onLine ? "error" : "offline", lastError);
      return false;
    } finally {
      running = false;
      if (again) {
        again = false;
        later();
      }
    }
  }

  const later = debounce(() => cycle(), 1200);
  const auto = () => {
    if (Date.now() - lastAuto < MIN_GAP) return;
    lastAuto = Date.now();
    cycle();
  };

  progress.subscribe(() => later());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") auto();
  });
  window.addEventListener("online", () => cycle());
  setInterval(() => {
    if (document.visibilityState === "visible") auto();
  }, PERIOD);

  return {
    cycle,
    // 登录后立刻来一轮
    start() {
      later.cancel();
      return cycle();
    },
    stop() {
      later.cancel();
    },
    get lastError() {
      return lastError;
    },
  };
}
