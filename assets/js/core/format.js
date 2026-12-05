const WD = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const WD1 = ["日", "一", "二", "三", "四", "五", "六"];

export const pad2 = (n) => String(n).padStart(2, "0");
export const pad3 = (n) => String(n).padStart(3, "0");

export function parseDate(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export const isoDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export function dateParts(s) {
  const d = parseDate(s);
  const wd = d.getDay();
  return {
    y: d.getFullYear(),
    m: pad2(d.getMonth() + 1),
    d: pad2(d.getDate()),
    wd,
    md: `${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`,
    wd1: WD1[wd],
    wdf: WD[wd],
    long: `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 ${WD[wd]}`,
    full: `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())} ${WD[wd]}`,
    ym: `${d.getFullYear()} 年 ${d.getMonth() + 1} 月`,
  };
}

export const dayDiff = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);

export function addDays(s, n) {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

export function todayISO() {
  const n = new Date();
  return `${n.getFullYear()}-${pad2(n.getMonth() + 1)}-${pad2(n.getDate())}`;
}

export function clock(ts) {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function ago(ts, now = Date.now()) {
  const m = Math.round((now - ts) / 60000);
  if (m < 1) return "刚刚";
  if (m < 60) return `${m} 分钟前`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} 小时前`;
  return `${Math.floor(m / 1440)} 天前`;
}
