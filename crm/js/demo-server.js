/*
 * Greythorn CRM, browser-only build.
 *
 * Stands in for the Java server on static hosting (GitHub Pages): it answers the app's /api/* fetch calls
 * from demo data kept in this browser's localStorage, and applies the same business rules as crm/App.java
 * (invoice numbering, status changes, journey references, invoicing completed journeys, cascades).
 *
 * Sign-in here is a visibility gate for a portfolio demo, not security: the data is invented and the
 * code is public. PDFs and CSV exports are made by the Java server, so this build explains that instead.
 */
(() => {
  "use strict";
  const DB_KEY = "gt.demo.db.v1";
  const SESSION_KEY = "gt.demo.session";
  const USERNAME = "sama";
  const PASS_SHA256 = "a9c3c1f7674502331a5ad3e54592d3eb2fc39cf78bb908004777ff4ac89119e4";
  const COLLECTIONS = ["accounts", "contacts", "products", "deals", "invoices", "tasks", "activities", "team", "jobs", "chauffeurs", "vehicles", "rota"];
  const PREFIX = { accounts: "acc", contacts: "con", products: "prd", deals: "dl", invoices: "inv", tasks: "tsk", activities: "act", team: "usr", jobs: "job", chauffeurs: "chf", vehicles: "veh", rota: "rot" };
  const PROBABILITY = { New: 10, "Discovery call": 30, "Proposal sent": 55, Negotiation: 75, Won: 100, Lost: 0 };
  const realFetch = window.fetch.bind(window);
  window.GT_STATIC = true;

  // ---------------------------------------------------------------- dates (Europe/London)
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
  const nowIso = () => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
      .formatToParts(new Date()).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}T${p.hour === "24" ? "00" : p.hour}:${p.minute}:${p.second}`;
  };
  const dayMs = 864e5;
  const addDays = (iso, n) => new Date(Date.parse(iso.slice(0, 10) + "T12:00:00Z") + n * dayMs).toISOString().slice(0, 10);
  const daysBetween = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / dayMs);
  const DATE_RE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/;

  /** Move every date in the data by `n` days, so the demo always looks current. */
  function shiftDates(node, n) {
    if (!n) return node;
    if (Array.isArray(node)) return node.map((x) => shiftDates(x, n));
    if (node && typeof node === "object") {
      for (const k of Object.keys(node)) node[k] = shiftDates(node[k], n);
      return node;
    }
    if (typeof node === "string" && DATE_RE.test(node)) {
      const moved = addDays(node, n);
      return moved + node.slice(10);
    }
    return node;
  }

  // ---------------------------------------------------------------- storage
  let db = null;
  async function seed() {
    const data = await (await realFetch("demo-data.json", { cache: "no-cache" })).json();
    const t = today();
    shiftDates(data, daysBetween(data.generatedOn, t));
    data.today = t;
    return data;
  }
  async function load() {
    if (db) return db;
    try { db = JSON.parse(localStorage.getItem(DB_KEY) || "null"); } catch { db = null; }
    if (!db) db = await seed();
    const t = today();
    if (db.today !== t) { shiftDates(db, daysBetween(db.today, t)); db.today = t; }
    save();
    return db;
  }
  function save() {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch { /* storage full: keep working in memory */ }
  }

  // ---------------------------------------------------------------- helpers
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  class HttpError extends Error { constructor(status, msg, fields) { super(msg); this.status = status; this.fields = fields; } }
  const newId = (col) => `${PREFIX[col] || "rec"}_${crypto.getRandomValues(new Uint32Array(2)).reduce((s, x) => s + x.toString(16).padStart(8, "0"), "").slice(0, 10)}`;
  const get = (col, id) => (db[col] || []).find((r) => r.id === id);
  const where = (col, k, v) => (db[col] || []).filter((r) => r[k] === v);
  const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  const money = (n) => "£" + n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function totals(inv) {
    const pct = Math.max(0, Math.min(100, +inv.discountPct || 0));
    let subtotal = 0;
    const byRate = new Map();
    for (const l of inv.lines || []) {
      const net = round2((+l.qty || 0) * (+l.unitPrice || 0));
      subtotal += net;
      const rate = +l.vatRate || 0;
      byRate.set(rate, (byRate.get(rate) || 0) + net * (1 - pct / 100));
    }
    subtotal = round2(subtotal);
    let net = 0, vat = 0;
    const vatBreakdown = [...byRate.entries()].sort((a, b) => b[0] - a[0]).map(([rate, n]) => {
      const rn = round2(n), rv = round2((rn * rate) / 100);
      net += rn; vat += rv;
      return { rate, net: rn, vat: rv };
    });
    net = round2(net); vat = round2(vat);
    return { subtotal, discount: round2(subtotal - net), net, vat, total: round2(net + vat), vatBreakdown };
  }
  function displayStatus(inv) {
    if (inv.status === "Sent" && inv.dueDate && inv.dueDate < db.today) return "Overdue";
    return inv.status || "Draft";
  }
  const enrich = (col, r) => (col === "invoices" ? { ...r, totals: totals(r), displayStatus: displayStatus(r) } : r);

  function log(accountId, type, summary) {
    if (!accountId) return;
    db.activities.unshift({ id: newId("activities"), accountId, type, summary, date: nowIso(), userId: "usr_sama" });
  }
  function normaliseLines(lines) {
    return (Array.isArray(lines) ? lines : []).map((l) => ({
      productId: l.productId || "", sku: l.sku || "", description: String(l.description || "").trim(),
      qty: +l.qty || 0, unit: l.unit || "", unitPrice: round2(+l.unitPrice || 0), vatRate: +l.vatRate || 0,
    }));
  }
  function required(rec, fields) {
    const missing = {};
    for (const [k, msg] of fields) if (rec[k] == null || String(rec[k]).trim() === "") missing[k] = msg;
    if (Object.keys(missing).length) throw new HttpError(400, "Some fields need attention.", missing);
  }
  const RULES = {
    accounts: [["name", "Add the business name."]],
    contacts: [["firstName", "Add a first name."]],
    products: [["name", "Name the service."]],
    deals: [["title", "Name the deal."]],
    invoices: [["accountId", "Pick a client."]],
    tasks: [["title", "Say what needs doing."]],
    activities: [["accountId", "Pick a client."], ["summary", "Write a short summary."]],
    jobs: [["accountId", "Pick the client."], ["date", "Pick a date."], ["time", "Add a pick-up time."], ["pickup", "Where are we picking up?"], ["dropoff", "Where are we going?"]],
    chauffeurs: [["name", "Add a name."]],
    vehicles: [["reg", "Add the registration."], ["model", "Add the make and model."]],
    rota: [["chauffeurId", "Pick a chauffeur."], ["from", "Pick the first day."]],
  };

  // ---------------------------------------------------------------- writes
  function create(col, rec) {
    delete rec.totals; delete rec.displayStatus; delete rec.id;
    const s = db.settings;
    if (col === "invoices") {
      const issue = rec.issueDate || db.today;
      const seq = Math.max(1, +s.nextInvoiceNumber || 1);
      rec.number = `${s.invoicePrefix || "INV"}-${issue.slice(0, 4)}-${String(seq).padStart(4, "0")}`;
      rec.issueDate = issue;
      rec.dueDate = rec.dueDate || addDays(issue, +s.paymentTermsDays || 0);
      rec.status = "Draft"; rec.paidDate = "";
      rec.discountPct = rec.discountPct ?? 0;
      rec.lines = normaliseLines(rec.lines);
    }
    if (col === "deals") { rec.stage ||= "New"; rec.probability ??= PROBABILITY[rec.stage] ?? 10; }
    if (col === "tasks") { rec.done ??= false; rec.priority ||= "Normal"; }
    if (col === "accounts") { rec.status ||= "Lead"; rec.tags ||= []; }
    if (col === "activities") rec.date ||= nowIso();
    if (col === "products") rec.active ??= true;
    if (col === "jobs") {
      rec.status ||= "Booked"; rec.durationMins ||= 60;
      for (const k of ["chauffeurId", "vehicleId", "invoiceId", "notes", "flight"]) rec[k] ??= "";
      const seq = Math.max(1001, +s.nextJobNumber || 1001);
      rec.ref = `J-${seq}`; s.nextJobNumber = seq + 1;
    }
    if (col === "chauffeurs") { rec.workDays ||= [1, 2, 3, 4, 5]; rec.shiftStart ||= "07:00"; rec.shiftEnd ||= "19:00"; }
    if (col === "rota") { rec.status ||= "Working"; rec.to ||= rec.from; for (const k of ["start", "end", "note"]) rec[k] ??= ""; }
    if (col === "team") throw new HttpError(403, "Adding people is switched off in this online demo.");
    required(rec, RULES[col] || []);
    if (col === "contacts" && rec.primary) where("contacts", "accountId", rec.accountId).forEach((c) => (c.primary = false));
    rec.id = newId(col);
    rec.createdAt = new Date().toISOString();
    db[col].push(rec);
    if (col === "invoices") s.nextInvoiceNumber = (+s.nextInvoiceNumber || 1) + 1;
    if (col === "deals") log(rec.accountId, "System", `Deal opened: ${rec.title} (${money(+rec.value || 0)})`);
    return rec;
  }

  function update(col, id, patch) {
    const cur = get(col, id);
    if (!cur) throw new HttpError(404, "That record doesn't exist any more. It may have been deleted.");
    delete patch.totals; delete patch.displayStatus; delete patch.number; delete patch.id;
    if (col === "invoices") invoiceRules(cur, patch);
    if (col === "deals" && patch.stage && patch.stage !== cur.stage) {
      patch.probability ??= PROBABILITY[patch.stage];
      log(cur.accountId, "System", `Deal "${cur.title}" moved to ${patch.stage}`);
      if (patch.stage === "Won" || patch.stage === "Lost") patch.closedAt = db.today;
      const a = get("accounts", cur.accountId);
      if (patch.stage === "Won" && a && (a.status === "Lead" || a.status === "Trial")) {
        log(a.id, "System", `Status changed from ${a.status} to Active (deal won)`);
        a.status = "Active";
      }
    }
    if (col === "tasks" && "done" in patch) patch.completedAt = patch.done ? new Date().toISOString() : "";
    if (col === "contacts" && patch.primary) where("contacts", "accountId", patch.accountId || cur.accountId).forEach((c) => c.id !== id && (c.primary = false));
    if (col === "accounts" && patch.status && patch.status !== cur.status) log(id, "System", `Status changed from ${cur.status} to ${patch.status}`);
    if (col === "jobs") {
      delete patch.ref;
      if (cur.invoiceId && ("price" in patch || "productId" in patch) && (patch.price != cur.price || (patch.productId ?? cur.productId) !== cur.productId))
        throw new HttpError(409, "This journey is already on an invoice, so its price can't change. Edit the invoice instead.");
      if (patch.status === "Completed" && cur.status !== "Completed") {
        const c = get("chauffeurs", patch.chauffeurId || cur.chauffeurId);
        log(cur.accountId, "Journey", `Journey completed: ${cur.ref}, ${cur.pickup} to ${cur.dropoff}${c ? ` (${c.name})` : ""}`);
      }
    }
    if (col === "team" && patch.access && patch.access !== cur.access) throw new HttpError(403, "Access levels can't be changed in this online demo.");
    delete patch.password;
    Object.assign(cur, patch);
    return cur;
  }

  function invoiceRules(cur, patch) {
    const from = cur.status;
    if (from !== "Draft")
      for (const k of ["lines", "discountPct", "accountId", "issueDate"])
        if (k in patch && JSON.stringify(patch[k]) !== JSON.stringify(cur[k]))
          throw new HttpError(409, "This invoice has been issued, so its lines and amounts are locked. Duplicate it to make changes, or void it and raise a new one.");
    if ("lines" in patch) patch.lines = normaliseLines(patch.lines);
    const to = patch.status;
    if (!to || to === from) return;
    if (from === "Void") throw new HttpError(409, "Voided invoices can't be reopened. Duplicate it instead.");
    const lines = patch.lines || cur.lines || [];
    if (to === "Sent" && !lines.length) throw new HttpError(409, "Add at least one line before sending this invoice.");
    const total = money(totals({ ...cur, ...patch }).total);
    if (to === "Paid") { patch.paidDate ||= db.today; log(cur.accountId, "System", `Payment received for ${cur.number} (${total})`); }
    if (to === "Sent") { patch.paidDate = ""; log(cur.accountId, "System", from === "Paid" ? `${cur.number} marked unpaid again` : `Invoice ${cur.number} sent (${total})`); }
    if (to === "Void") log(cur.accountId, "System", `Invoice ${cur.number} voided`);
    if (to === "Draft") {
      if (from !== "Sent") throw new HttpError(409, "Only sent invoices can go back to draft.");
      log(cur.accountId, "System", `Invoice ${cur.number} moved back to draft`);
    }
  }

  function remove(col, id) {
    const cur = get(col, id);
    if (!cur) throw new HttpError(404, "That record doesn't exist any more.");
    const drop = (c, pred) => (db[c] = db[c].filter((r) => !pred(r)));
    if (col === "accounts") {
      const issued = where("invoices", "accountId", id).filter((i) => i.status !== "Draft").length;
      if (issued) throw new HttpError(409, `${cur.name} has ${issued} issued invoice${issued === 1 ? "" : "s"}, which must be kept for your VAT records. Set the client to Churned instead.`);
      for (const c of ["contacts", "deals", "tasks", "activities", "invoices", "jobs"]) drop(c, (r) => r.accountId === id);
    }
    if (col === "invoices" && cur.status !== "Draft") throw new HttpError(409, "Issued invoices can't be deleted (HMRC asks you to keep them for 6 years). Void it instead.");
    if (col === "contacts") where("deals", "contactId", id).forEach((d) => (d.contactId = ""));
    if (col === "chauffeurs") { drop("rota", (r) => r.chauffeurId === id); where("jobs", "chauffeurId", id).forEach((j) => (j.chauffeurId = "")); }
    if (col === "vehicles") { where("jobs", "vehicleId", id).forEach((j) => (j.vehicleId = "")); where("chauffeurs", "vehicleId", id).forEach((c) => (c.vehicleId = "")); }
    if (col === "jobs" && cur.invoiceId) throw new HttpError(409, "This journey is on an invoice, so it's kept for your records. Cancel it instead.");
    if (col === "team") throw new HttpError(403, "Removing people is switched off in this online demo.");
    drop(col, (r) => r.id === id);
  }

  function invoiceJobs(accountId) {
    const a = get("accounts", accountId);
    if (!a) throw new HttpError(404, "That client no longer exists.");
    const jobs = where("jobs", "accountId", accountId).filter((j) => j.status === "Completed" && !j.invoiceId)
      .sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time));
    if (!jobs.length) throw new HttpError(409, "There are no completed journeys to invoice for this client.");
    const fmt = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
    const lines = jobs.map((j) => {
      const p = get("products", j.productId);
      const unit = p ? p.unit : "trip";
      const qty = unit === "hour" ? Math.max(3, Math.ceil((+j.durationMins || 60) / 60)) : 1;
      return {
        productId: p?.id || "", sku: p?.sku || "",
        description: `${p ? p.name : "Journey"}: ${j.ref}, ${fmt(j.date)} ${j.time}, ${j.pickup} to ${j.dropoff}${j.passenger ? ` (${j.passenger})` : ""}`,
        qty, unit: unit || "trip", unitPrice: round2((+j.price || 0) / qty), vatRate: p ? +p.vatRate : 20,
      };
    });
    const inv = create("invoices", { accountId, issueDate: db.today, lines, notes: `${jobs.length} journey${jobs.length === 1 ? "" : "s"} completed by Greythorn chauffeurs.` });
    jobs.forEach((j) => (j.invoiceId = inv.id));
    return inv;
  }

  // ---------------------------------------------------------------- session
  const session = () => sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
  async function sha256(text) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  const publicUser = (u) => { const { passwordHash, ...rest } = u || {}; return rest; };
  const sama = () => get("team", "usr_sama") || db.team[0];

  // ---------------------------------------------------------------- router
  async function handle(method, url, body) {
    const path = url.pathname.replace(/^.*?\/api\//, "");
    const p = path.split("/").filter(Boolean);
    await load();

    if (p[0] === "login") {
      const user = String(body.email || "").trim().toLowerCase();
      const ok = (user === USERNAME || user === (sama().email || "").toLowerCase()) && (await sha256(String(body.password || ""))) === PASS_SHA256;
      if (!ok) throw new HttpError(401, "That username and password don't match.", { password: "That username and password don't match. Check them and try again." });
      (body.remember ? localStorage : sessionStorage).setItem(SESSION_KEY, "usr_sama");
      return json(200, publicUser(sama()));
    }
    if (p[0] === "demo-users") return json(200, []);
    if (!session()) return json(401, { error: "Please sign in." });
    if (p[0] === "logout") { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); return json(200, { ok: true }); }

    if (p[0] === "bootstrap") {
      const out = { today: db.today, settings: { ...db.settings, currentUserId: "usr_sama" }, me: publicUser(sama()), enums: db.enums };
      for (const c of COLLECTIONS) out[c] = (db[c] || []).map((r) => (c === "team" ? publicUser(r) : enrich(c, r)));
      return json(200, out);
    }
    if (p[0] === "reset") { db = await seed(); save(); return handle("GET", new URL("api/bootstrap", location.href), {}); }
    if (p[0] === "settings") {
      if (method === "PUT") { const { nextInvoiceNumber, currentUserId, ...rest } = body; Object.assign(db.settings, rest); save(); }
      return json(200, { ...db.settings, currentUserId: "usr_sama" });
    }
    if (p[0] === "jobs" && p[1] === "invoice") { const inv = invoiceJobs(body.accountId); save(); return json(201, enrich("invoices", inv)); }
    if (p[0] === "invoices" && p[2] === "duplicate") {
      const src = get("invoices", p[1]);
      if (!src) throw new HttpError(404, "That invoice doesn't exist any more.");
      const inv = create("invoices", { accountId: src.accountId, lines: JSON.parse(JSON.stringify(src.lines)), discountPct: src.discountPct, poNumber: "", notes: "" });
      save();
      return json(201, enrich("invoices", inv));
    }

    const col = p[0];
    if (!COLLECTIONS.includes(col)) throw new HttpError(404, `Unknown resource: ${col}`);
    if (p.length === 1) {
      if (method === "GET") return json(200, db[col].map((r) => enrich(col, r)));
      if (method === "POST") { const r = create(col, body); save(); return json(201, enrich(col, r)); }
    } else {
      if (method === "GET") { const r = get(col, p[1]); return r ? json(200, enrich(col, r)) : json(404, { error: "Not found" }); }
      if (method === "PUT" || method === "PATCH") { const r = update(col, p[1], body); save(); return json(200, enrich(col, r)); }
      if (method === "DELETE") { remove(col, p[1]); save(); return json(200, { deleted: p[1] }); }
    }
    throw new HttpError(405, "Method not allowed");
  }

  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    if (!/\/api\//.test(url.pathname)) return realFetch(input, init);
    const method = (init.method || "GET").toUpperCase();
    let body = {};
    try { body = init.body ? JSON.parse(init.body) : {}; } catch { body = {}; }
    try {
      return await handle(method, url, body);
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { error: e.message, ...(e.fields ? { fields: e.fields } : {}) });
      console.error(e);
      return json(500, { error: "Something went wrong in the demo. Try again, or reset the demo data in Settings." });
    }
  };

  // ---------------------------------------------------------------- files the Java server makes
  const FILE_NOTE = "PDF invoices, statements and CSV exports are made by the Java server in the full version. This online demo runs in your browser, so it can't create files.";
  function note() {
    const box = document.getElementById("toasts");
    if (!box) return alert(FILE_NOTE);
    const t = document.createElement("div");
    t.className = "toast";
    t.setAttribute("role", "status");
    t.innerHTML = '<span class="msg"></span>';
    t.querySelector(".msg").textContent = FILE_NOTE;
    box.appendChild(t);
    setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 200); }, 6500);
  }
  window.GT_FILE_NOTE = note;
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href*="/api/"], a[href^="api/"]');
    if (a) { e.preventDefault(); e.stopPropagation(); note(); }
  }, true);
  // Swap the in-app PDF preview frame for an explanation
  new MutationObserver(() => {
    for (const f of document.querySelectorAll('iframe[src*="/api/"]')) {
      const div = document.createElement("div");
      div.className = "empty";
      div.innerHTML = "<h3>PDF preview</h3><p></p>";
      div.querySelector("p").textContent = FILE_NOTE;
      f.replaceWith(div);
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
