import { esc, qs, qsa, on, safeStorage } from "../core/dom.js";
import { inline } from "../core/inline.js";
import { pad2 } from "../core/format.js";
import { icon } from "./icons.js";
import { copyText } from "./toast.js";

const SLOT = /\{\{\s*([^{}]+?)\s*\}\}/g;
const ls = safeStorage(() => localStorage);

// 正文内容块：先拼出 HTML，再由 mountBlocks 接上交互
export function blocksHTML(entry) {
  return entry.blocks.map((b, i) => blockHTML(b, i, entry)).join("");
}

function blockHTML(b, i, entry) {
  switch (b.type) {
    case "brief":
      return `<section class="blk brief" aria-label="三句话读懂"><div class="brief-h">三句话读懂</div><dl>
          <div><dt>是什么</dt><dd>${inline(b.what)}</dd></div>
          <div><dt>为什么</dt><dd>${inline(b.why)}</dd></div>
          <div><dt>怎么做</dt><dd>${inline(b.how)}</dd></div>
        </dl></section>`;
    case "h":
      return `<h2 class="blk blk-h">${inline(b.text)}</h2>`;
    case "p":
      return `<p class="blk blk-p">${inline(b.text)}</p>`;
    case "steps":
      return `<ol class="blk steps" data-steps="${i}">${b.items
        .map((it, j) => {
          const no = `<span class="step-no">${pad2(j + 1)}</span>`;
          const text = `<span class="step-text">${inline(it.text)}</span>`;
          // 默认全部展开，想收起再点
          return it.detail
            ? `<li class="step is-open"><button class="step-head" type="button" aria-expanded="true">${no}${text}${icon("chevron", "step-x")}</button><div class="step-detail">${inline(it.detail)}</div></li>`
            : `<li class="step static"><div class="step-head">${no}${text}</div></li>`;
        })
        .join("")}</ol>`;
    case "template":
      return `<section class="blk tpl" data-tpl="${i}">
          <div class="tpl-head"><span>${esc(b.title)}</span><span>可填写模板</span></div>
          <div class="tpl-grid">
            <div class="tpl-out" aria-live="off"></div>
            <div class="tpl-vars">${b.vars
              .map(
                (v, k) => `<div class="var"><label for="v-${i}-${k}">${esc(v.name)}<span class="var-hint">${esc(v.hint)}</span></label>
                  <input id="v-${i}-${k}" data-k="${k}" placeholder="${esc(v.sample)}" title="${esc(v.sample)}" autocomplete="off" autocapitalize="off" spellcheck="false"></div>`,
              )
              .join("")}</div>
          </div>
          <div class="tpl-foot">
            <button class="btn btn-solid" type="button" data-copy="filled">复制填好的</button>
            <button class="btn" type="button" data-copy="raw">复制原模板</button>
            <button class="btn btn-ghost" type="button" data-reset>清空</button>
            ${b.note ? `<span class="tpl-note">${esc(b.note)}</span>` : ""}
          </div>
        </section>`;
    case "compare":
      return `<section class="blk cmp">${b.title ? `<div class="cmp-title">${inline(b.title)}</div>` : ""}
          <div class="cmp-side is-before"><div class="cmp-label">${esc(b.before.label)}</div><ul class="cmp-list">${b.before.items
            .map((t) => `<li>${inline(t)}</li>`)
            .join("")}</ul></div>
          <div class="cmp-side is-after"><div class="cmp-label">${esc(b.after.label)}</div><ul class="cmp-list">${b.after.items
            .map((t) => `<li>${inline(t)}</li>`)
            .join("")}</ul></div>
        </section>`;
    case "note":
      return `<aside class="blk noteblk margin"><span class="note-label">${esc(b.label)}</span><p class="note-text">${inline(b.text)}</p></aside>`;
    case "table":
      // 每个格子记下自己的列名，窄屏上表格改成一行一张卡片时靠它标出这一格是什么
      return `<div class="blk tbl-wrap"><table class="tbl">${b.title ? `<caption class="tbl-title">${inline(b.title)}</caption>` : ""}<thead><tr>${b.head
          .map((h) => `<th scope="col">${inline(h)}</th>`)
          .join("")}</tr></thead>
          <tbody>${b.rows
            .map((r) => `<tr>${r.map((c, j) => `<td${j ? ` data-label="${esc(b.head[j])}"` : ""}>${inline(c)}</td>`).join("")}</tr>`)
            .join("")}</tbody></table></div>`;
    case "quote":
      return `<blockquote class="blk quoteblk"><p>${inline(b.text)}</p>${b.by ? `<cite>${inline(b.by)}</cite>` : ""}</blockquote>`;
    case "code":
      return `<pre class="blk codeblk">${b.title ? `<span class="code-title">${esc(b.title)}</span>` : ""}<button class="copy" type="button" data-copy="code">复制</button>${esc(b.text)}</pre>`;
    case "image":
      return `<figure class="blk imgblk"><img src="${esc(b.src)}" alt="${esc(b.alt)}" loading="lazy" decoding="async">${
        b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ""
      }</figure>`;
    default:
      return "";
  }
}

function mountTemplate(section, b, entry, i, toast) {
  const out = qs(".tpl-out", section);
  const inputs = qsa("input", section);

  // 把模板正文切成「固定文字」和「空位」两种片段
  const segs = [];
  let last = 0;
  for (const m of b.body.matchAll(SLOT)) {
    if (m.index > last) segs.push({ text: b.body.slice(last, m.index) });
    segs.push({ slot: m[1] });
    last = m.index + m[0].length;
  }
  if (last < b.body.length) segs.push({ text: b.body.slice(last) });
  out.innerHTML = segs
    .map((s, n) => (s.slot ? `<span class="slot" data-slot="${esc(s.slot)}"></span>` : `<span data-seg="${n}">${esc(s.text)}</span>`))
    .join("");

  // 同一个空位可能出现多次，都要一起更新
  const slotEls = new Map();
  for (const s of qsa(".slot", out)) {
    if (!slotEls.has(s.dataset.slot)) slotEls.set(s.dataset.slot, []);
    slotEls.get(s.dataset.slot).push(s);
  }

  const key = `rx:tpl:${entry.id}:${i}`;
  const saved = ls.get(key) ?? {};
  const values = Object.fromEntries(b.vars.map((v) => [v.name, typeof saved[v.name] === "string" ? saved[v.name] : ""]));

  const paint = () => {
    for (const v of b.vars) {
      const val = values[v.name];
      for (const s of slotEls.get(v.name) ?? []) {
        s.textContent = val || `〔${v.name}〕`;
        s.classList.toggle("is-filled", !!val);
      }
    }
  };

  const text = (mode) =>
    mode === "raw"
      ? b.body
      : segs.map((s) => (s.slot ? values[s.slot] || `{{${s.slot}}}` : s.text)).join("");

  inputs.forEach((inp) => {
    const name = b.vars[Number(inp.dataset.k)].name;
    inp.value = values[name];
    inp.closest(".var").classList.toggle("is-filled", !!inp.value);
    inp.addEventListener("input", () => {
      values[name] = inp.value;
      inp.closest(".var").classList.toggle("is-filled", !!inp.value);
      paint();
      ls.set(key, values);
    });
    inp.addEventListener("focus", () => slotEls.get(name)?.forEach((s) => s.classList.add("is-focus")));
    inp.addEventListener("blur", () => slotEls.get(name)?.forEach((s) => s.classList.remove("is-focus")));
  });
  paint();

  on(section, "click", "[data-copy]", async (e, t) => {
    const ok = await copyText(text(t.dataset.copy));
    toast(ok ? "已复制" : "复制没成功，请手动选择文字");
  });
  on(section, "click", "[data-reset]", () => {
    inputs.forEach((inp) => {
      values[b.vars[Number(inp.dataset.k)].name] = "";
      inp.value = "";
      inp.closest(".var").classList.remove("is-filled");
    });
    paint();
    ls.del(key);
  });
}

// 接上交互：步骤展开、模板填空与复制、代码复制
export function mountBlocks(root, entry, { toast }) {
  entry.blocks.forEach((b, i) => {
    if (b.type === "template") {
      mountTemplate(qs(`[data-tpl="${i}"]`, root), b, entry, i, toast);
    }
  });

  // 只接带说明的步骤；静态步骤没有可展开的内容
  on(root, "click", ".step:not(.static) .step-head", (e, t) => {
    const step = t.closest(".step");
    const open = step.classList.toggle("is-open");
    t.setAttribute("aria-expanded", open ? "true" : "false");
  });

  on(root, "click", ".codeblk [data-copy]", async (e, t) => {
    const ok = await copyText(t.closest(".codeblk").lastChild.textContent);
    toast(ok ? "已复制" : "复制没成功，请手动选择文字");
  });
}
