import { esc } from "./dom.js";

// 行内只认两种标记：**加粗** 和 [文字](https://…)，其余一律当纯文本转义
const TOKEN = /(\*\*[^*\n]+?\*\*|\[[^\]\n]+\]\(https?:\/\/[^)\s]+\))/g;

export function inline(text) {
  return String(text ?? "")
    .split(TOKEN)
    .map((part, i) => {
      if (i % 2 === 0) return esc(part);
      if (part.startsWith("**")) return `<b>${esc(part.slice(2, -2))}</b>`;
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
      return `<a href="${esc(m[2])}" target="_blank" rel="noopener noreferrer">${esc(m[1])}</a>`;
    })
    .join("");
}

export function plain(text) {
  return String(text ?? "")
    .replace(/\*\*/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
}
