// 内联图标：统一 1.6 描边、圆头，跟随文字颜色
const P = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M15.8 15.8 21 21"/>',
  bookmark: '<path d="M7 3.5h10v17l-5-4.2-5 4.2z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  note: '<path d="M16.5 4.5l3 3L8.5 18.5 4 20l1.5-4.5z"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
};

export const icon = (name, cls = "") =>
  `<svg class="${cls}" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${
    P[name] ?? ""
  }</svg>`;
