import { esc } from "./dom.js";

// 找出 term 在 text 里的所有位置（不分大小写）。lower 是 text 的小写版本。
function findAll(lower, term, sameLength) {
  const out = [];
  if (!term) return out;
  let i = lower.indexOf(term);
  while (i >= 0) {
    if (sameLength) out.push([i, i + term.length]);
    i = lower.indexOf(term, i + term.length);
  }
  return out;
}

// 中文没有词边界，直接按子串匹配。标题命中比简介重要，简介比正文重要。
export function createSearch(index, metaOf) {
  const bodies = new Map();
  const docs = (index ?? []).map((d) => {
    const body = d.b ?? "";
    const bl = body.toLowerCase();
    bodies.set(d.id, body);
    return {
      id: d.id,
      t: d.t ?? "",
      d: d.d ?? "",
      tl: (d.t ?? "").toLowerCase(),
      dl: (d.d ?? "").toLowerCase(),
      kl: (d.k ?? "").toLowerCase(),
      bl,
      bodySame: bl.length === body.length,
    };
  });

  const search = function (query, limit = 30) {
    const terms = String(query ?? "").toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    const out = [];
    for (const doc of docs) {
      let score = 0;
      let ok = true;
      let bodyHit = false;
      for (const term of terms) {
        let s = 0;
        const ti = doc.tl.indexOf(term);
        if (ti >= 0) s += 100 + (ti === 0 ? 20 : 0) + (doc.tl.length === term.length ? 40 : 0);
        if (doc.kl.includes(term)) s += 40;
        if (doc.dl.includes(term)) s += 25;
        if (doc.bl.includes(term)) {
          s += 8;
          bodyHit = true;
        }
        if (!s) {
          ok = false;
          break;
        }
        score += s * (1 + Math.min(term.length, 8) * 0.06);
      }
      if (ok) out.push({ id: doc.id, score, bodyHit });
    }
    const date = (id) => metaOf(id)?.published ?? "";
    out.sort((a, b) => b.score - a.score || date(b.id).localeCompare(date(a.id)));
    return out.slice(0, limit);
  };

  // 搜索摘要要从正文里截，索引加载后把正文留一份在这里
  search.bodyOf = (id) => bodies.get(id) ?? "";
  return search;
}

// 把命中的片段包成 <mark>。text 会先转义，mark 的位置按原文算，不受转义影响。
export function highlight(text, terms) {
  const src = String(text ?? "");
  const lower = src.toLowerCase();
  const same = lower.length === src.length;
  if (!same) return esc(src);
  const marks = [];
  for (const term of terms) {
    for (const [a, b] of findAll(lower, term, true)) marks.push([a, b]);
  }
  if (!marks.length) return esc(src);
  marks.sort((x, y) => x[0] - y[0] || y[1] - x[1]);
  let html = "";
  let pos = 0;
  for (const [a, b] of marks) {
    if (b <= pos) continue;
    html += esc(src.slice(pos, a)) + "<mark>" + esc(src.slice(a, b)) + "</mark>";
    pos = b;
  }
  return html + esc(src.slice(pos));
}

// 正文里第一次命中的前后各几十个字，用在标题和简介都没命中的时候
export function snippet(body, terms, radius = 28) {
  const src = String(body ?? "");
  const lower = src.toLowerCase();
  if (lower.length !== src.length) return src.slice(0, radius * 2);
  let best = -1;
  let len = 0;
  for (const term of terms) {
    const i = lower.indexOf(term);
    if (i >= 0 && (best < 0 || i < best)) {
      best = i;
      len = term.length;
    }
  }
  if (best < 0) return "";
  const start = Math.max(0, best - radius);
  const end = Math.min(src.length, best + len + radius);
  return (start > 0 ? "…" : "") + src.slice(start, end).replace(/\s+/g, " ") + (end < src.length ? "…" : "");
}
