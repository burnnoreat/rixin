import { safeStorage } from "./dom.js";

// 学习记录：已读、收藏、笔记、行动清单的勾选。
// 每条记录都带时间戳（t），两台设备合并时同一条以时间新的为准；
// 取消的操作也留一条 on: 0 的记录，这样「在手机上取消收藏」能同步到电脑。
const KEY = "rx:progress.v1";
const BAGS = ["reads", "favs", "notes", "checks"];
const TOMB_AGE = 30 * 86400000; // 取消记录保留 30 天后清掉
const ls = safeStorage(() => localStorage);

const blank = () => ({ v: 1, reads: {}, favs: {}, notes: {}, checks: {} });

function valid(s) {
  return !!s && s.v === 1 && BAGS.every((b) => s[b] && typeof s[b] === "object");
}

function isRec(r) {
  return !!r && (r.on === 1 || r.on === 0) && Number.isFinite(r.t);
}

// 清掉过期的取消记录和空笔记，保持体积小
function prune(state, now) {
  for (const bag of ["reads", "favs"]) {
    for (const [k, r] of Object.entries(state[bag])) {
      if (!isRec(r) || (r.on === 0 && now - r.t > TOMB_AGE)) delete state[bag][k];
    }
  }
  for (const [k, n] of Object.entries(state.notes)) {
    if (!n || typeof n.text !== "string" || !Number.isFinite(n.t)) delete state.notes[k];
    else if (n.text === "" && now - n.t > TOMB_AGE) delete state.notes[k];
  }
  for (const [id, c] of Object.entries(state.checks)) {
    if (!c || typeof c !== "object") {
      delete state.checks[id];
      continue;
    }
    for (const [k, r] of Object.entries(c)) {
      if (!isRec(r) || (r.on === 0 && now - r.t > TOMB_AGE)) delete c[k];
    }
    if (!Object.keys(c).length) delete state.checks[id];
  }
  return state;
}

export function createProgress(now = () => Date.now()) {
  let state = blank();
  const stored = ls.get(KEY);
  if (valid(stored)) state = prune(stored, now());
  const subs = new Set();

  function commit(kind, id) {
    ls.set(KEY, state);
    for (const fn of subs) fn({ kind, id, state });
  }

  function setFlag(bag, id, on) {
    const r = state[bag][id];
    if (r && r.on === on) return false;
    state[bag][id] = { on, t: now() };
    return true;
  }

  // 两条记录取新的；完全一样就不算变化
  function pick(a, b) {
    if (!isRec(a)) return isRec(b) ? b : null;
    if (!isRec(b)) return a;
    if (b.t > a.t) return b;
    if (b.t < a.t) return a;
    return a.on === b.on ? a : { on: b.on, t: b.t };
  }

  const api = {
    get state() {
      return state;
    },

    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },

    isRead: (id) => state.reads[id]?.on === 1,
    isFav: (id) => state.favs[id]?.on === 1,
    note: (id) => state.notes[id]?.text ?? "",
    isChecked: (id, key) => state.checks[id]?.[key]?.on === 1,

    markRead(id, on = true) {
      if (setFlag("reads", id, on ? 1 : 0)) commit(on ? "read" : "unread", id);
    },
    toggleRead(id) {
      api.markRead(id, !api.isRead(id));
    },
    toggleFav(id) {
      const on = api.isFav(id) ? 0 : 1;
      if (setFlag("favs", id, on)) commit("fav", id);
    },
    setNote(id, text) {
      const cur = state.notes[id];
      if (cur && cur.text === text) return;
      state.notes[id] = { text, t: now() };
      commit("note", id);
    },
    toggleCheck(id, key) {
      const c = state.checks[id] || (state.checks[id] = {});
      c[key] = { on: c[key]?.on === 1 ? 0 : 1, t: now() };
      commit("check", id);
    },

    // 清空这台设备上的全部记录（只在用户明确要求时调用）
    clearAll() {
      state = blank();
      commit("clear", null);
    },

    // 用另一份记录（云端拉下来的）合并进来，返回有变化的条目 id
    merge(incoming) {
      if (!valid(incoming)) return { changed: false, ids: [] };
      const remote = prune(structuredClone(incoming), now());
      const ids = new Set();
      let changed = false;

      for (const bag of ["reads", "favs"]) {
        for (const k of new Set([...Object.keys(state[bag]), ...Object.keys(remote[bag])])) {
          const win = pick(state[bag][k], remote[bag][k]);
          const cur = state[bag][k];
          if (!win) {
            if (cur) {
              delete state[bag][k];
              changed = true;
              ids.add(k);
            }
          } else if (!cur || cur.on !== win.on) {
            state[bag][k] = win;
            changed = true;
            ids.add(k);
          } else if (cur.t !== win.t) {
            cur.t = win.t;
          }
        }
      }

      for (const k of new Set([...Object.keys(state.notes), ...Object.keys(remote.notes)])) {
        const a = state.notes[k];
        const b = remote.notes[k];
        if (!b) continue;
        if (!a || a.text !== b.text) {
          if (!a || b.t >= a.t) {
            state.notes[k] = b;
            changed = true;
            ids.add(k);
          }
        } else if (a.t !== b.t) a.t = b.t;
      }

      for (const id of new Set([...Object.keys(state.checks), ...Object.keys(remote.checks)])) {
        const c = state.checks[id] || (state.checks[id] = {});
        const rc = remote.checks[id];
        if (!rc) continue;
        for (const k of new Set([...Object.keys(c), ...Object.keys(rc)])) {
          const win = pick(c[k], rc[k]);
          const cur = c[k];
          if (!win) {
            if (cur) {
              delete c[k];
              changed = true;
              ids.add(id);
            }
          } else if (!cur || cur.on !== win.on) {
            c[k] = win;
            changed = true;
            ids.add(id);
          } else if (cur.t !== win.t) cur.t = win.t;
        }
      }

      if (changed) commit("merge", null);
      return { changed, ids: [...ids] };
    },

    // 某一批文章里已读的数量
    stats(metas) {
      let read = 0;
      let readMinutes = 0;
      for (const m of metas) {
        if (api.isRead(m.id)) {
          read += 1;
          readMinutes += m.minutes;
        }
      }
      return { total: metas.length, read, readMinutes, minutes: metas.reduce((s, m) => s + m.minutes, 0) };
    },

    favIds() {
      return Object.keys(state.favs).filter((id) => state.favs[id].on === 1);
    },
    noteIds() {
      return Object.keys(state.notes).filter((id) => state.notes[id].text !== "");
    },
  };
  return api;
}
