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

  async function cycle(retry = 0) {
    if (!sync.signedIn || sync.state.status === "loading") return false;
    if (running) {
      again = true;
      return false;
    }
    running = true;
    sync.setStatus("syncing");
    try {
      const remote = await sync.pull();
      if (remote) progress.merge(remote);
      await sync.push(progress.state);
      lastError = "";
      sync.markSynced();
      return true;
    } catch (e) {
      // 两台设备同时写：远端变了，重新拉一遍合并再传，最多重试两次
      if ((e.status === 409 || e.message === "conflict") && retry < 2) {
        running = false;
        return cycle(retry + 1);
      }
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
