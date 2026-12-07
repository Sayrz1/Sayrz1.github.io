// Client state: one bootstrap fetch, derived indexes, and write helpers that re-sync.
import { daysBetween, round2, sum } from "./util.js";

export const S = {
  today: "", settings: {}, enums: {},
  accounts: [], contacts: [], products: [], deals: [], invoices: [], tasks: [], activities: [], team: [],
  jobs: [], chauffeurs: [], vehicles: [], rota: [],
  byId: {}, accStats: {}, me: null,
  loaded: false,
};

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || `Request failed (${status})`);
    this.status = status;
    this.fields = body?.fields || {};
  }
}

async function request(method, url, body) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, { error: "Can't reach the CRM server. Check it's still running, then try again." });
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.startsWith("/api/login")) {
    // Session ended (signed out elsewhere, server restarted, or expired): go back to sign-in, then return here
    sessionStorage.setItem("kw.return", location.hash || "#/");
    location.replace("login.html?expired=1");
    return new Promise(() => {});
  }
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const api = {
  get: (u) => request("GET", u),
  post: (u, b) => request("POST", u, b || {}),
  put: (u, b) => request("PUT", u, b),
  del: (u) => request("DELETE", u),
};

const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);

export async function load() {
  const d = await api.get("/api/bootstrap");
  Object.assign(S, d);
  index();
  S.loaded = true;
  listeners.forEach((fn) => fn());
  return S;
}

/** Run a write, then re-sync everything (server applies side effects like activity logs). */
export async function mutate(promise) {
  const result = await promise;
  await load();
  return result;
}

export const save = (col, rec) => mutate(rec.id ? api.put(`/api/${col}/${rec.id}`, rec) : api.post(`/api/${col}`, rec));
export const patch = (col, id, changes) => mutate(api.put(`/api/${col}/${id}`, changes));
export const remove = (col, id) => mutate(api.del(`/api/${col}/${id}`));

function index() {
  S.byId = {};
  for (const col of ["accounts", "contacts", "products", "deals", "invoices", "tasks", "team", "jobs", "chauffeurs", "vehicles"])
    for (const r of S[col]) S.byId[r.id] = r;

  const stats = {};
  for (const a of S.accounts)
    stats[a.id] = { lifetime: 0, last90: 0, last365: 0, outstanding: 0, overdue: 0, lastOrder: null, invoiceCount: 0, payDays: [], monthly: {} };
  for (const inv of S.invoices) {
    const s = stats[inv.accountId];
    if (!s || inv.status === "Void" || inv.status === "Draft") continue;
    const net = inv.totals.net;
    const age = daysBetween(inv.issueDate, S.today);
    s.lifetime += net;
    if (age <= 90) s.last90 += net;
    if (age <= 365) s.last365 += net;
    s.invoiceCount++;
    if (!s.lastOrder || inv.issueDate > s.lastOrder) s.lastOrder = inv.issueDate;
    if (inv.displayStatus === "Sent" || inv.displayStatus === "Overdue") s.outstanding += inv.totals.total;
    if (inv.displayStatus === "Overdue") s.overdue += inv.totals.total;
    if (inv.status === "Paid" && inv.paidDate) s.payDays.push(daysBetween(inv.issueDate, inv.paidDate));
    const m = inv.issueDate.slice(0, 7);
    s.monthly[m] = (s.monthly[m] || 0) + net;
  }
  for (const a of S.accounts) {
    const s = stats[a.id];
    s.lifetime = round2(s.lifetime);
    s.outstanding = round2(s.outstanding);
    s.overdue = round2(s.overdue);
    s.daysSince = s.lastOrder ? daysBetween(s.lastOrder, S.today) : null;
    s.avgPay = s.payDays.length ? Math.round(sum(s.payDays) / s.payDays.length) : null;
    s.health = health(a, s);
  }
  S.accStats = stats;
}

/**
 * Booking health: compares days since the last booking with the account's usual cadence.
 * ok = on rhythm, due = 1.25× cadence, late = 2× cadence, none = no rhythm to judge.
 */
function health(a, s) {
  if (!["Active", "At risk"].includes(a.status) || s.daysSince == null || !a.reorderDays) return "none";
  const cadence = Math.max(a.reorderDays, 14); // weekly bookers are invoiced fortnightly
  const r = s.daysSince / cadence;
  return r >= 2 ? "late" : r >= 1.25 ? "due" : "ok";
}

// ---------------------------------------------------------------- lookups
export const accountName = (id) => S.byId[id]?.name || "Unknown account";
export const person = (id) => S.byId[id] || { name: "Unassigned", colour: "#8A7B6E" };
export const me = () => person(S.settings.currentUserId);
export const isAdmin = () => S.me?.access === "admin";
export async function signOut() {
  try { await fetch("/api/logout", { method: "POST" }); } catch {}
  location.replace("login.html?signedout=1");
}
export const contactName = (c) => (c ? `${c.firstName} ${c.lastName || ""}`.trim() : "");
export const primaryContact = (accountId) =>
  S.contacts.find((c) => c.accountId === accountId && c.primary) || S.contacts.find((c) => c.accountId === accountId);
export const accountsSorted = () => [...S.accounts].sort((a, b) => a.name.localeCompare(b.name, "en-GB"));
