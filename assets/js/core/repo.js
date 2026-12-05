import { safeStorage } from "./dom.js";
import { todayISO } from "./format.js";

// 内容仓库：页面只跟它打交道，不直接 fetch。
// 先用上次缓存的索引立刻渲染，再后台拉最新；有更新就通知页面重绘。以后换成云端接口，只改这一个文件。
const LS_MANIFEST = "rx:manifest.v1";
const LS_SEARCH = "rx:search.v1";
const LS_ENTRY = "rx:e:";
const ls = safeStorage(() => localStorage);

async function fetchJson(url) {
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

// 静态托管有 CDN 缓存，给索引和搜索文件带上「小时」参数，每小时最多穿透一次
const hourStamp = () => new Date().toISOString().slice(0, 13).replace(/\D/g, "");

export function createRepo() {
  const entries = new Map(); // id → 完整内容
  let search = null;
  const api = {
    manifest: null,
    offline: false,
    error: null,

    // 同步读取本地缓存，让页面第一屏不用等网络
    boot() {
      const cached = ls.get(LS_MANIFEST);
      if (cached && cached.schemaVersion === 1 && Array.isArray(cached.entries) && Array.isArray(cached.issues)) {
        api.manifest = cached;
      }
      return api.manifest;
    },

    // 拉最新索引；返回「内容是否有变化」
    async refresh() {
      try {
        const next = await fetchJson(`data/manifest.json?h=${hourStamp()}`);
        const changed = !api.manifest || next.builtAt !== api.manifest.builtAt;
        if (changed) {
          entries.clear();
          search = null;
          ls.del(LS_SEARCH);
        }
        api.manifest = next;
        api.offline = false;
        api.error = null;
        ls.set(LS_MANIFEST, next);
        return changed;
      } catch (e) {
        api.offline = true;
        api.error = e;
        return false;
      }
    },

    get ready() {
      return !!api.manifest;
    },
    get site() {
      return api.manifest?.site ?? null;
    },
    // 只露出「日期已经到了」的内容：夜里提前写好的明天那一期，当天看不到，
    // 到它自己的日期才自动出现（首页、搜索、栏目、往期都走这里）
    get issues() {
      // 按期号从新到旧
      return api.manifest ? api.manifest.issues.filter((i) => i.date <= todayISO()).reverse() : [];
    },
    get latest() {
      return api.manifest?.issues.filter((i) => i.date <= todayISO()).at(-1) ?? null;
    },
    get metas() {
      return (api.manifest?.entries ?? []).filter((e) => e.published <= todayISO());
    },
    meta(id) {
      return api.metas.find((e) => e.id === id) ?? null;
    },
    issue(date) {
      return api.issues.find((i) => i.date === date) ?? null;
    },
    issueOfEntry(id) {
      return api.issues.find((i) => i.entries.includes(id)) ?? null;
    },
    track(slug) {
      return api.manifest?.tracks.find((t) => t.slug === slug) ?? null;
    },
    get pillars() {
      return api.manifest?.pillars ?? [];
    },
    get tracks() {
      return (api.manifest?.tracks ?? []).map((t) => ({ ...t, count: api.metas.filter((e) => e.track === t.slug).length }));
    },
    byTrack(slug) {
      return api.metas.filter((e) => e.track === slug).reverse(); // 从早到晚，顺着读
    },
    favsOf(ids) {
      return api.metas.filter((e) => ids.includes(e.id));
    },

    async entry(id) {
      if (entries.has(id)) return entries.get(id);
      const builtAt = api.manifest?.builtAt ?? "";
      const cached = ls.get(LS_ENTRY + id);
      if (cached && cached.builtAt === builtAt && cached.data?.id === id) {
        entries.set(id, cached.data);
        return cached.data;
      }
      const data = await fetchJson(`data/entries/${encodeURIComponent(id)}.json?b=${encodeURIComponent(builtAt)}`);
      entries.set(id, data);
      if (!ls.set(LS_ENTRY + id, { builtAt, data })) {
        // 存储满了：清掉旧文章缓存再试一次，失败也不影响阅读
        for (const k of ls.keys(LS_ENTRY)) ls.del(k);
        ls.set(LS_ENTRY + id, { builtAt, data });
      }
      return data;
    },

    async searchIndex() {
      if (search) return search;
      const builtAt = api.manifest?.builtAt ?? "";
      const cached = ls.get(LS_SEARCH);
      if (cached && cached.builtAt === builtAt && Array.isArray(cached.data)) {
        search = cached.data;
        return search;
      }
      search = await fetchJson(`data/search-index.json?h=${hourStamp()}`);
      ls.set(LS_SEARCH, { builtAt, data: search });
      return search;
    },
  };
  return api;
}
