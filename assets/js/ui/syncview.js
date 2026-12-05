import { esc, qs } from "../core/dom.js";
import { ago, clock } from "../core/format.js";
import { sync as cfg } from "../../../config.js";

// 同步状态在首页侧栏、「我的」页和报头小点上各显示一次，文案集中在这里
function label(st) {
  switch (st.status) {
    case "off":
    case "loading":
      return { text: "正在连接 GitHub", dot: "is-busy" };
    case "signed-out":
      return { text: "没开同步，记录只保存在这台设备上", dot: "" };
    case "ready":
      return { text: st.lastSync ? `已同步 · ${clock(st.lastSync)}` : "已连接 GitHub，等待第一次同步", dot: "is-on" };
    case "syncing":
      return { text: "正在同步", dot: "is-busy" };
    case "synced":
      return { text: `已同步 · ${clock(st.lastSync)}（${ago(st.lastSync)}）`, dot: "is-on" };
    case "offline":
      return { text: "离线，改动会在联网后自动上传", dot: "is-on" };
    case "error":
      return { text: st.message || "同步出错", dot: "is-on" };
    default:
      return { text: "", dot: "" };
  }
}

export const syncLabel = label;

export function syncLineHTML() {
  return `<div class="sync-line"><i class="sync-dot" aria-hidden="true"></i><span class="sync-text"></span></div>`;
}

export function paintSyncLine(root, sync) {
  const { text, dot } = label(sync.state);
  const d = qs(".sync-dot", root);
  const t = qs(".sync-text", root);
  if (d) d.className = `sync-dot ${dot}`;
  if (t) t.textContent = text;
}

// 「我的」页里的同步面板。
// 记录存在你自己的 GitHub 私有仓库里：填一个只对那个仓库有读写权限的令牌即可，
// 令牌只存在这台设备的浏览器里。没有账号密码，也没有服务器。
export function createSyncPanel(root, { sync, syncer, progress, toast }) {
  let busy = false;
  let confirmClear = false;
  let tokenOpen = false;

  root.innerHTML = `<div class="sync" id="syncBox"></div>`;
  const box = qs("#syncBox", root);

  const hasLocal = () =>
    !!progress &&
    (progress.noteIds().length ||
      progress.favIds().length ||
      Object.values(progress.state.reads).some((r) => r.on === 1) ||
      Object.values(progress.state.checks).some((c) => Object.values(c).some((r) => r.on === 1)));

  function paint() {
    const st = sync.state;
    if (busy) {
      box.innerHTML = `${syncLineHTML()}<div class="form-msg">请稍等，正在连接 GitHub</div>`;
      paintSyncLine(box, sync);
      return;
    }
    if (st.status === "off" || st.status === "loading") {
      box.innerHTML = syncLineHTML();
      paintSyncLine(box, sync);
      return;
    }
    if (sync.signedIn) {
      const draft = tokenOpen ? { o: qs("#so", box)?.value ?? "", t: qs("#st", box)?.value ?? "" } : null;
      box.innerHTML = `${syncLineHTML()}
        <div class="sync-info">记录存在 <b>${esc(sync.owner)}/${esc(cfg.repo)}</b>（私有仓库）。换一台设备填同一个令牌，记录就会汇到一起。</div>
        <div class="sync-acts">
          <button class="btn" type="button" data-act="sync">立即同步</button>
          <button class="btn" type="button" data-act="token">更换令牌</button>
          <button class="btn btn-ghost" type="button" data-act="out">退出（清除本机令牌）</button>
        </div>
        <form class="sync-form token-form" hidden novalidate>
          <div class="field"><label for="so">GitHub 用户名</label><input id="so" name="owner" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="40"></div>
          <div class="field"><label for="st">新令牌</label><input id="st" name="token" type="password" autocomplete="off" maxlength="200" placeholder="只对 ${esc(cfg.repo)} 有 contents 读写权限"></div>
          <div class="form-msg" id="syncMsg"></div>
          <button class="btn btn-solid" type="submit">保存并同步</button>
          <button class="btn btn-ghost" type="button" data-act="token-cancel">取消</button>
        </form>`;
      paintSyncLine(box, sync);
      if (tokenOpen) {
        qs(".token-form", box).hidden = false;
        qs("#so", box).value = draft?.o || sync.owner;
        if (draft) qs("#st", box).value = draft.t;
      }
      return;
    }
    box.innerHTML = `${syncLineHTML()}
      <form class="sync-form" novalidate>
        <div class="field"><label for="so">GitHub 用户名</label><input id="so" name="owner" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="40" value="${esc(cfg.owner)}"></div>
        <div class="field"><label for="st">令牌</label><input id="st" name="token" type="password" autocomplete="off" maxlength="200" placeholder="github.com → Settings → Developer settings → Fine-grained tokens"></div>
        <div class="form-msg" id="syncMsg">在 GitHub 建一个私有仓库 ${esc(cfg.repo)}，再生成一个只对它开放 contents 读写的令牌填在这里。令牌只存在这台设备上。</div>
        <button class="btn btn-solid" type="submit">保存并同步</button>
      </form>
      ${
        hasLocal()
          ? `<div class="sync-acts"><button class="btn btn-ghost" type="button" data-act="clear">${
              confirmClear ? "再点一次，确认清空这台设备上的记录" : "清空这台设备上的记录"
            }</button></div>`
          : ""
      }`;
    paintSyncLine(box, sync);
  }

  box.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "sync") {
      busy = true;
      paint();
      await syncer.cycle();
      busy = false;
      paint();
      return;
    }
    if (act === "token") {
      tokenOpen = true;
      paint();
      qs("#st", box)?.focus();
      return;
    }
    if (act === "token-cancel") {
      tokenOpen = false;
      paint();
      return;
    }
    if (act === "out") {
      busy = true;
      paint();
      await sync.signOut();
      tokenOpen = false;
      busy = false;
      paint();
      toast("已退出，记录还留在这台设备上");
      return;
    }
    if (act === "clear") {
      if (!confirmClear) {
        confirmClear = true;
        paint();
        return;
      }
      if (progress) progress.clearAll();
      confirmClear = false;
      paint();
      toast("这台设备上的记录已清空");
    }
  });

  box.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    const form = e.target;
    const owner = form.owner.value.trim();
    const token = form.token.value.trim();
    const msg = qs("#syncMsg", box);
    const fail = (text) => {
      msg.textContent = text;
      msg.classList.add("is-err");
    };
    if (!owner || !token) return fail("用户名和令牌都要填。");
    busy = true;
    paint();
    try {
      await sync.signIn({ owner, token });
      busy = false;
      tokenOpen = false;
      paint();
      toast("已连接，正在同步");
      syncer.start();
    } catch (err) {
      console.warn("[日新] 连接失败", err);
      busy = false;
      paint();
      const m = qs("#syncBox .form-msg");
      if (m) {
        m.textContent = sync.describe(err);
        m.classList.add("is-err");
      }
    }
  });

  paint();
  return { paint };
}
