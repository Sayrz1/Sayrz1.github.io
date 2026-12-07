// Small helpers: safe HTML templating, UK formatting, dates.

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
/** Marks a string as already-safe HTML. */
export const raw = (s) => new Raw(s);

/** Tagged template: interpolations are escaped unless wrapped in raw(); arrays are joined. */
export function html(strings, ...vals) {
  let out = "";
  strings.forEach((s, i) => {
    out += s;
    if (i < vals.length) out += fmtVal(vals[i]);
  });
  return raw(out);
}
function fmtVal(v) {
  if (v == null || v === false) return "";
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(fmtVal).join("");
  return esc(v);
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ---------------------------------------------------------------- numbers & money
const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
const gbp0 = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });
const int = new Intl.NumberFormat("en-GB");
export const money = (n) => gbp.format(n || 0);
export const money0 = (n) => gbp0.format(Math.round(n || 0));
export const moneyShort = (n) => {
  const a = Math.abs(n || 0);
  if (a >= 1e6) return "£" + (n / 1e6).toFixed(1).replace(/\.0$/, "") + "m";
  if (a >= 1e4) return "£" + Math.round(n / 1e3) + "k";
  if (a >= 1e3) return "£" + (n / 1e3).toFixed(1).replace(/\.0$/, "") + "k";
  return gbp0.format(n || 0);
};
export const num = (n) => int.format(n || 0);
export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const pct = (n) => `${Math.round(n)}%`;

// ---------------------------------------------------------------- dates (ISO yyyy-mm-dd strings)
export const parseDate = (s) => (s ? new Date(String(s).slice(0, 10) + "T12:00:00") : null);
export const iso = (d) => {
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
};
export const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);
const dFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const dShort = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const dLong = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
const mFmt = new Intl.DateTimeFormat("en-GB", { month: "short" });
const mYFmt = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });
export const ukDate = (s) => (s ? dFmt.format(parseDate(s)).replace("Sept", "Sep") : "");
export const shortDate = (s) => (s ? dShort.format(parseDate(s)).replace("Sept", "Sep") : "");
export const longDate = (s) => dLong.format(parseDate(s));
export const monthLabel = (s) => mFmt.format(parseDate(s)).replace("Sept", "Sep");
export const monthYear = (s) => mYFmt.format(parseDate(s));
export const timeOf = (s) => (s && s.length > 11 ? s.slice(11, 16) : "");

/** "today", "yesterday", "in 3 days", "12 days ago" relative to the server's today. */
export function relDay(s, today) {
  if (!s) return "";
  const n = daysBetween(today, s);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  if (n > 1 && n < 7) return `in ${n} days`;
  if (n < -1 && n > -45) return `${-n} days ago`;
  return n > 0 ? ukDate(s) : ukDate(s);
}

export const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
export const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const statusClass = (s) => "s-" + slug(s || "");
export const plural = (n, one, many = one + "s") => `${num(n)} ${n === 1 ? one : many}`;
export const sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + (f(x) || 0), 0);
export const groupBy = (arr, f) => arr.reduce((m, x) => { const k = f(x); (m[k] ||= []).push(x); return m; }, {});
export const uniq = (arr) => [...new Set(arr)];
export const debounce = (fn, ms = 160) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

/** Case- and accent-insensitive "contains". */
export const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const matches = (q, ...fields) => { const n = norm(q).trim(); return !n || fields.some((f) => norm(f).includes(n)); };

/** Sort comparator builder: key function, direction 1/-1. */
export const by = (key, dir = 1) => (a, b) => {
  const x = key(a), y = key(b);
  if (x == null && y == null) return 0;
  if (x == null) return 1;
  if (y == null) return -1;
  return (typeof x === "string" ? x.localeCompare(y, "en-GB", { sensitivity: "base" }) : x - y) * dir;
};

/** Trigger a browser download of a URL (server sets Content-Disposition). */
export function download(url) {
  const a = document.createElement("a");
  a.href = url;
  a.download = "";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
