import { sync as cfg } from "../../../config.js";
import { safeStorage } from "./dom.js";

// 同步适配层：学习记录存在你自己的一个 GitHub 私有仓库里的一个 JSON 文件。
// 不需要任何服务器：浏览器直接调 GitHub 的内容接口，凭你填的令牌读写。
// 令牌只存在本机浏览器（localStorage），不写进代码、不上传到别处。
// 状态：off（未启动）loading（连接中）signed-out（没填令牌）ready（已填）
//       syncing（同步中）synced（已同步）offline（离线）error（出错）
const LS_TOKEN = "rx:gh.token";
const LS_OWNER = "rx:gh.owner";
const ls = safeStorage(() => localStorage);

const b64encode = (str) => {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const b64decode = (b64) => {
  const bin = atob(b64.replace(/\s/g, ""));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
};

// 把 GitHub 的报错翻译成能看懂的话
function friendly(e) {
  const s = e?.status ?? 0;
  if (s === 401) return "令牌不对或已过期，去 GitHub 重新生成一个再填。";
  if (s === 403) return "GitHub 拒绝了这次读写（令牌权限不够，或触发了限流）。";
  if (s === 404) return "找不到那个私有仓库或文件，检查用户名和仓库名。";
  if (s === 409) return "两台设备同时改了记录，正在重新合并。";
  if (e?.message === "NETWORK") return "连不上 GitHub，检查一下网络。";
  return e?.message ? `GitHub 返回：${String(e.message).slice(0, 80)}` : "同步出了点问题。";
}

export function createSync() {
  let token = ls.get(LS_TOKEN) || "";
  let owner = ls.get(LS_OWNER) || cfg.owner || "";
  let sha = null; // 远端文件当前的 sha，写回时要带上
  const listeners = new Set();
  const st = { status: "off", message: "", lastSync: 0, user: owner };

  const set = (status, message = "") => {
    st.status = status;
    st.message = message;
    for (const fn of listeners) fn(st);
  };

  // 读的时候带一个一次性参数穿透 CDN 缓存：刚写完立刻读否则可能读到旧版本
  const url = (read = false) =>
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(cfg.repo)}/contents/${encodeURIComponent(cfg.file)}` +
    (read ? `?ref=${cfg.branch}&_=${Date.now()}` : "");

  async function api(method, body) {
    let res;
    try {
      res = await fetch(url(method === "GET"), {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      const e = new Error("NETWORK");
      e.status = 0;
      throw e;
    }
    if (res.status === 404 && method === "GET") return null; // 文件还没建
    if (!res.ok) {
      const e = new Error(`${res.status}`);
      e.status = res.status;
      throw e;
    }
    return res.json();
  }

  return {
    get state() {
      return st;
    },
    get signedIn() {
      return !!token && !!owner;
    },
    get owner() {
      return owner;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    // 启动：本机存过令牌就直接进已连接状态，第一次同步时才真正验证
    async init() {
      if (st.status === "loading") return st;
      set("loading");
      set(this.signedIn ? "ready" : "signed-out");
      return st;
    },

    async signIn({ owner: o, token: t }) {
      owner = (o || "").trim();
      token = (t || "").trim();
      if (!owner || !token) throw new Error("用户名和令牌都要填。");
      ls.set(LS_OWNER, owner);
      ls.set(LS_TOKEN, token);
      st.user = owner;
      sha = null;
      set("ready");
    },

    async signOut() {
      token = "";
      sha = null;
      ls.del(LS_TOKEN);
      set("signed-out");
    },

    setStatus(status, message = "") {
      set(status, message);
    },
    markSynced() {
      st.lastSync = Date.now();
      set("synced");
    },

    // 读云端那一份记录；文件还不存在就返回 null
    async pull() {
      if (!this.signedIn) return null;
      const data = await api("GET");
      if (!data) {
        sha = null;
        return null;
      }
      sha = data.sha;
      try {
        return JSON.parse(b64decode(data.content));
      } catch {
        return null;
      }
    },

    async push(state) {
      if (!this.signedIn) return;
      const body = {
        message: "sync: 学习记录",
        content: b64encode(JSON.stringify(state)),
        branch: cfg.branch,
      };
      if (sha) body.sha = sha;
      try {
        const data = await api("PUT", body);
        sha = data?.content?.sha ?? sha;
      } catch (e) {
        if (e.status === 409) {
          // 远端被别人改过：丢掉旧 sha，让调度层重新「拉取→合并→上传」
          sha = null;
          const c = new Error("conflict");
          c.status = 409;
          throw c;
        }
        throw e;
      }
    },

    describe(e) {
      return friendly(e);
    },
  };
}
