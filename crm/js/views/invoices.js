import { S, accountName, api, mutate, accountsSorted } from "../store.js";
import { html, raw, money, money0, ukDate, matches, by, sum, plural, daysBetween, debounce, download, iso, parseDate } from "../util.js";
import { icon } from "../icons.js";
import { chip, table, wireTable, pager, empty, toast, errorToast } from "../ui.js";
import { ageingBar } from "../charts.js";
import { getQuery, setQuery } from "../router.js";
import { sound } from "../prefs.js";

export const title = "Invoices";
const PAGE = 25;
const selected = new Set();
const STATUSES = ["all", "open", "Draft", "Sent", "Overdue", "Paid", "Void"];
const STATUS_LABEL = { all: "All", open: "Unpaid" };

function presetRange(id, today) {
  const d = parseDate(today), y = d.getFullYear(), m = d.getMonth();
  const r = (a, b) => [iso(a), iso(b)];
  switch (id) {
    case "month": return r(new Date(y, m, 1), d);
    case "last-month": return r(new Date(y, m - 1, 1), new Date(y, m, 0));
    case "quarter": return r(new Date(y, Math.floor(m / 3) * 3, 1), d);
    case "ytd": return r(new Date(y, 0, 1), d);
    case "12m": return r(new Date(y, m - 11, 1), d);
    // UK tax year runs 6 April to 5 April
    case "tax-year": { const start = d >= new Date(y, 3, 6) ? new Date(y, 3, 6) : new Date(y - 1, 3, 6); return r(start, d); }
    default: return ["", ""];
  }
}

function filtered(q, { ignoreStatus = false } = {}) {
  const min = q.min ? +q.min : null, max = q.max ? +q.max : null;
  return S.invoices.filter((i) => {
    if (!ignoreStatus && q.status && q.status !== "all") {
      if (q.status === "open" ? !["Sent", "Overdue"].includes(i.displayStatus) : i.displayStatus !== q.status) return false;
    }
    if (q.account && i.accountId !== q.account) return false;
    if (q.from && i.issueDate < q.from) return false;
    if (q.to && i.issueDate > q.to) return false;
    if (min != null && i.totals.total < min) return false;
    if (max != null && i.totals.total > max) return false;
    return matches(q.q, i.number, accountName(i.accountId), i.poNumber);
  });
}

export function render(el) {
  const q0 = getQuery();
  el.innerHTML = html`
    <div class="page-head">
      <div><h1 class="page-title">Invoices</h1><p class="page-sub">Raise, send and chase. Every invoice downloads as a VAT-compliant PDF.</p></div>
      <div class="actions">
        <button type="button" class="btn" data-export>${icon("download", "sm")}Export CSV</button>
        <a class="btn primary" href="#/invoices/new">${icon("plus", "sm")}New invoice</a>
      </div>
    </div>
    <div class="toolbar"><div class="tabs" role="tablist" aria-label="Invoice status" id="status-tabs"></div></div>
    <div class="toolbar" role="search" aria-label="Filter invoices">
      <div class="input-icon search">${icon("search", "sm")}<input class="input" type="search" id="q" placeholder="Number, account or PO" aria-label="Search invoices" value="${q0.q || ""}"></div>
      <select class="select filter-select" data-f="account" aria-label="Filter by account"><option value="">All accounts</option>${accountsSorted().map((a) => html`<option value="${a.id}" ${q0.account === a.id ? "selected" : ""}>${a.name}</option>`)}</select>
      <select class="select filter-select" id="preset" aria-label="Issue date range">
        ${[["", "Any date"], ["month", "This month"], ["last-month", "Last month"], ["quarter", "This quarter"], ["ytd", "This calendar year"], ["tax-year", "This tax year (from 6 Apr)"], ["12m", "Last 12 months"], ["custom", "Custom range…"]]
          .map(([v, l]) => html`<option value="${v}" ${(q0.preset || (q0.from ? "custom" : "")) === v ? "selected" : ""}>${l}</option>`)}
      </select>
      <span id="custom-range" style="display:${q0.preset === "custom" || (q0.from && !q0.preset) ? "inline-flex" : "none"};gap:6px;align-items:center">
        <label class="sr-only" for="from">From</label><input class="input sm" type="date" id="from" value="${q0.from || ""}" style="width:150px">
        <span class="subtle">to</span>
        <label class="sr-only" for="to">To</label><input class="input sm" type="date" id="to" value="${q0.to || ""}" style="width:150px">
      </span>
      <span style="display:inline-flex;gap:6px;align-items:center">
        <label class="sr-only" for="min">Minimum total</label><div class="money-input"><input class="input sm" id="min" type="number" min="0" placeholder="Min" value="${q0.min || ""}" style="width:96px"></div>
        <span class="subtle">–</span>
        <label class="sr-only" for="max">Maximum total</label><div class="money-input"><input class="input sm" id="max" type="number" min="0" placeholder="Max" value="${q0.max || ""}" style="width:96px"></div>
      </span>
      <button type="button" class="clear-filters" data-clear hidden>Clear filters</button>
    </div>
    <div id="summary"></div>
    <div id="bulk"></div>
    <div id="results"></div>`;

  const results = el.querySelector("#results");
  let rows = [];

  function update() {
    const q = getQuery();
    const status = q.status || "all";
    const base = filtered(q, { ignoreStatus: true });
    el.querySelector("#status-tabs").innerHTML = STATUSES.map((s) => {
      const n = s === "all" ? base.length : s === "open" ? base.filter((i) => ["Sent", "Overdue"].includes(i.displayStatus)).length : base.filter((i) => i.displayStatus === s).length;
      return html`<button type="button" role="tab" data-status="${s}" aria-selected="${s === status}">${STATUS_LABEL[s] || s}<span class="n">${n}</span></button>`;
    }).join("");
    el.querySelector("[data-f=account]").classList.toggle("active", !!q.account);
    el.querySelector("#preset").classList.toggle("active", !!(q.preset || q.from));
    el.querySelector("[data-clear]").hidden = !(q.q || q.account || q.from || q.to || q.min || q.max || q.preset);

    const key = q.sort || "issued", dir = q.dir === "asc" ? 1 : -1;
    const sorts = { number: (i) => i.number, account: (i) => accountName(i.accountId), issued: (i) => i.issueDate + i.number, due: (i) => i.dueDate, total: (i) => i.totals.total, status: (i) => i.displayStatus };
    rows = filtered(q).sort(by(sorts[key] || sorts.issued, dir));

    // Summary of exactly what's filtered
    const live = rows.filter((i) => i.status !== "Void");
    const owed = rows.filter((i) => ["Sent", "Overdue"].includes(i.displayStatus));
    const buckets = [0, 0, 0, 0, 0];
    for (const i of owed) { const late = daysBetween(i.dueDate, S.today); buckets[late <= 0 ? 0 : late <= 30 ? 1 : late <= 60 ? 2 : late <= 90 ? 3 : 4] += i.totals.total; }
    el.querySelector("#summary").innerHTML = html`<div class="ledger" style="--cols:5;margin-bottom:14px" aria-label="Totals for the filtered invoices">
      <div><div class="k">Invoices</div><div class="v">${rows.length}</div><div class="d">matching filters</div></div>
      <div><div class="k">Net</div><div class="v">${money0(sum(live, (i) => i.totals.net))}</div><div class="d">excluding void</div></div>
      <div><div class="k">VAT</div><div class="v">${money0(sum(live, (i) => i.totals.vat))}</div><div class="d">for your VAT return</div></div>
      <div><div class="k">Gross</div><div class="v">${money0(sum(live, (i) => i.totals.total))}</div><div class="d">net + VAT</div></div>
      <div><div class="k">Unpaid</div><div class="v">${money0(sum(owed, (i) => i.totals.total))}</div>
        <div class="d" style="margin-top:8px">${owed.length ? ageingBar(buckets.map((v, i) => ({ i, value: v, label: ["Not due", "1–30", "31–60", "61–90", "90+"][i] })), money0) : "all paid"}</div></div>
    </div>`.toString();

    const pages = Math.max(1, Math.ceil(rows.length / PAGE)), page = Math.min(pages, Math.max(1, +q.page || 1));
    const t = S.today;
    const cols = [
      { key: "number", label: "Invoice", sort: true, render: (i) => html`<a class="cell-main mono" href="#/invoices/${i.id}">${i.number}</a>${i.poNumber ? html`<div class="cell-sub">PO ${i.poNumber}</div>` : ""}` },
      { key: "account", label: "Account", sort: true, render: (i) => html`<a href="#/accounts/${i.accountId}" style="text-decoration:none">${accountName(i.accountId)}</a>` },
      { key: "issued", label: "Issued", sort: true, render: (i) => ukDate(i.issueDate) },
      { key: "due", label: "Due", sort: true, render: (i) => {
        if (["Sent", "Overdue"].includes(i.displayStatus)) {
          const n = daysBetween(t, i.dueDate);
          return html`${ukDate(i.dueDate)}<div class="cell-sub ${n < 0 ? "late" : n <= 7 ? "soon" : ""}">${n < 0 ? `${-n} days late` : n === 0 ? "due today" : `in ${n} days`}</div>`;
        }
        return i.displayStatus === "Paid" ? html`<span class="subtle">Paid ${ukDate(i.paidDate)}</span>` : ukDate(i.dueDate);
      } },
      { key: "status", label: "Status", sort: true, render: (i) => chip(i.displayStatus) },
      { key: "total", label: "Total", num: true, sort: true, render: (i) => money(i.totals.total) },
      { key: "x", label: raw('<span class="sr-only">Actions</span>'), cls: "actions-cell", render: (i) => html`<span class="row-actions">
          <a class="btn sm icon ghost" href="/api/invoices/${i.id}/pdf" target="_blank" rel="noopener" aria-label="Open ${i.number} PDF" title="Preview PDF">${icon("eye", "sm")}</a>
          <a class="btn sm icon ghost" href="/api/invoices/${i.id}/pdf?download=1" aria-label="Download ${i.number} PDF" title="Download PDF">${icon("download", "sm")}</a></span>` },
    ];
    results.innerHTML = rows.length
      ? html`${table(cols, rows.slice((page - 1) * PAGE, page * PAGE), { sort: { key, dir }, selectable: true, selected, href: (i) => `#/invoices/${i.id}`, caption: "Invoices" })}${pager(page, pages, rows.length, "invoices")}`.toString()
      : html`<div class="panel">${empty("invoices", "No invoices match", "Widen the date range or clear the filters.", raw('<button type="button" class="btn" data-clear>Clear filters</button>'))}</div>`.toString();
    results.querySelectorAll("[data-indeterminate]").forEach((x) => (x.indeterminate = true));
    renderBulk();
  }

  function renderBulk() {
    const box = el.querySelector("#bulk");
    const chosen = [...selected].map((id) => S.byId[id]).filter(Boolean);
    if (!chosen.length) { box.innerHTML = ""; return; }
    const payable = chosen.filter((i) => ["Sent", "Overdue"].includes(i.displayStatus));
    const sendable = chosen.filter((i) => i.status === "Draft" && i.lines.length);
    box.innerHTML = html`<div class="bulkbar" role="region" aria-label="Bulk actions">
      <strong>${plural(chosen.length, "invoice")} selected · ${money(sum(chosen, (i) => i.totals.total))}</strong>
      ${payable.length ? html`<button type="button" class="btn sm" data-bulk="paid">${icon("paid", "sm")}Mark ${payable.length} paid</button>` : ""}
      ${sendable.length ? html`<button type="button" class="btn sm" data-bulk="sent">${icon("send", "sm")}Mark ${sendable.length} sent</button>` : ""}
      <button type="button" class="btn sm" data-bulk="pdf">${icon("download", "sm")}Download PDFs</button>
      <button type="button" class="btn sm" data-bulk="csv">${icon("file", "sm")}Export CSV</button>
      <button type="button" class="btn sm" data-bulk="clear">${icon("x", "sm")}Clear</button>
    </div>`.toString();
  }

  update();
  wireTable(results, {
    selected, onSelect: renderBulkAndRows,
    rows: () => rows.filter((r) => results.querySelector(`[data-select="${r.id}"]`)),
    onSort: (k) => { const q = getQuery(); setQuery({ sort: k, dir: q.sort === k && q.dir === "asc" ? "desc" : "asc", page: "" }); update(); },
  });
  function renderBulkAndRows() { update(); }

  el.querySelector("#q").addEventListener("input", debounce((e) => { setQuery({ q: e.target.value, page: "" }); update(); }));
  for (const id of ["min", "max"]) el.querySelector("#" + id).addEventListener("input", debounce((e) => { setQuery({ [id]: e.target.value, page: "" }); update(); }, 300));
  for (const id of ["from", "to"]) el.querySelector("#" + id).addEventListener("change", (e) => { setQuery({ [id]: e.target.value, preset: "custom", page: "" }); update(); });
  el.querySelector("#preset").addEventListener("change", (e) => {
    const v = e.target.value;
    el.querySelector("#custom-range").style.display = v === "custom" ? "inline-flex" : "none";
    if (v === "custom") { el.querySelector("#from").focus(); setQuery({ preset: "custom" }); return; }
    const [from, to] = presetRange(v, S.today);
    el.querySelector("#from").value = from; el.querySelector("#to").value = to;
    setQuery({ preset: v, from, to, page: "" });
    update();
  });
  el.querySelector("[data-f=account]").addEventListener("change", (e) => { setQuery({ account: e.target.value, page: "" }); update(); });

  el.addEventListener("click", async (e) => {
    const st = e.target.closest("[data-status]");
    if (st) { setQuery({ status: st.dataset.status === "all" ? "" : st.dataset.status, page: "" }); update(); }
    if (e.target.closest("[data-clear]")) {
      setQuery({ q: "", account: "", from: "", to: "", min: "", max: "", preset: "", page: "" });
      for (const id of ["q", "from", "to", "min", "max"]) el.querySelector("#" + id).value = "";
      el.querySelector("[data-f=account]").value = ""; el.querySelector("#preset").value = "";
      el.querySelector("#custom-range").style.display = "none";
      update();
    }
    const p = e.target.closest("[data-page]");
    if (p) { setQuery({ page: p.dataset.page }); update(); }
    if (e.target.closest("[data-export]")) download(`/api/export/invoices.csv?ids=${rows.map((i) => i.id).join(",")}`);
    const b = e.target.closest("[data-bulk]")?.dataset.bulk;
    if (!b) return;
    const chosen = [...selected].map((id) => S.byId[id]).filter(Boolean);
    if (b === "clear") { selected.clear(); update(); }
    if (b === "csv") download(`/api/export/invoices.csv?ids=${chosen.map((i) => i.id).join(",")}`);
    if (b === "pdf") {
      // Staggered so browsers treat them as separate downloads
      chosen.slice(0, 20).forEach((inv, n) => setTimeout(() => download(`/api/invoices/${inv.id}/pdf?download=1`), n * 350));
      toast(chosen.length > 20 ? "Downloading the first 20 PDFs. Your browser may ask to allow multiple downloads." : `Downloading ${plural(chosen.length, "PDF")}. Your browser may ask to allow multiple downloads.`);
    }
    if (b === "paid" || b === "sent") {
      const todo = b === "paid" ? chosen.filter((i) => ["Sent", "Overdue"].includes(i.displayStatus)) : chosen.filter((i) => i.status === "Draft");
      try {
        await mutate(Promise.all(todo.map((i) => api.put(`/api/invoices/${i.id}`, { status: b === "paid" ? "Paid" : "Sent" }))));
        if (b === "paid") sound("paid");
        selected.clear();
        toast(`${plural(todo.length, "invoice")} marked ${b}`);
      } catch (err) { errorToast(err); }
    }
  });
}

export const newAction = () => (location.hash = "#/invoices/new");
