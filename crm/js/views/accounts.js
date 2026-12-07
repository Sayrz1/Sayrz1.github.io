import { S, person, api, mutate } from "../store.js";
import { html, raw, money, money0, uniq, matches, by, relDay, plural, debounce, download, sum } from "../util.js";
import { icon } from "../icons.js";
import { routeMini } from "../network.js";
import { chip, who, table, wireTable, pager, empty, healthDot, toast, errorToast, openDrawer, closeDrawer, announce } from "../ui.js";
import { accountForm } from "../forms.js";
import { getQuery, setQuery } from "../router.js";

export const title = "Clients";
const PAGE = 25;
const selected = new Set();

const VIEWS = [
  { id: "all", label: "All", q: {} },
  { id: "active", label: "Buying", q: { status: "Active" } },
  { id: "risk", label: "At risk", q: { status: "At risk" } },
  { id: "due", label: "Due to book", q: { health: "due" } },
  { id: "leads", label: "Leads & trials", q: { status: "Lead,Trial" } },
  { id: "owing", label: "Owing money", q: { owing: "1" } },
];

function filtered(q) {
  const statuses = q.status ? q.status.split(",") : null;
  return S.accounts.filter((a) => {
    const s = S.accStats[a.id];
    if (statuses && !statuses.includes(a.status)) return false;
    if (q.type && a.type !== q.type) return false;
    if (q.city && a.city !== q.city) return false;
    if (q.owner && a.ownerId !== q.owner) return false;
    if (q.tag && !(a.tags || []).includes(q.tag)) return false;
    if (q.health === "due" && !["due", "late"].includes(s.health)) return false;
    if ((q.health === "ok" || q.health === "late") && s.health !== q.health) return false;
    if (q.owing && !(s.outstanding > 0)) return false;
    return matches(q.q, a.name, a.city, a.postcode, a.email, (a.tags || []).join(" "));
  });
}

const SORTS = {
  name: (a) => a.name,
  status: (a) => S.enums.accountStatuses.indexOf(a.status),
  owner: (a) => person(a.ownerId).name,
  last: (a) => S.accStats[a.id].daysSince ?? 99999,
  lifetime: (a) => S.accStats[a.id].last365,
  owed: (a) => S.accStats[a.id].outstanding,
};

export function render(el) {
  el.innerHTML = html`
    <div class="page-head">
      <div><h1 class="page-title">Clients</h1><p class="page-sub">Companies, hotels, planners and private clients we drive for, or want to.</p></div>
      <div class="actions">
        <button type="button" class="btn" data-import>${icon("upload", "sm")}Import CSV</button>
        <button type="button" class="btn" data-export>${icon("download", "sm")}Export</button>
        <button type="button" class="btn primary" data-new>${icon("plus", "sm")}New client</button>
      </div>
    </div>
    <div class="toolbar" role="group" aria-label="Saved views"><div class="tabs" id="views"></div></div>
    <div class="toolbar" role="search" aria-label="Filter accounts">
      <div class="input-icon search">${icon("search", "sm")}<input class="input" type="search" id="q" placeholder="Name, town, postcode, tag…" aria-label="Search accounts"></div>
      <select class="select filter-select" data-f="type" aria-label="Filter by type"><option value="">All types</option>${S.enums.accountTypes.map((t) => html`<option>${t}</option>`)}</select>
      <select class="select filter-select" data-f="city" aria-label="Filter by town"><option value="">All towns</option>${uniq(S.accounts.map((a) => a.city)).sort().map((c) => html`<option>${c}</option>`)}</select>
      <select class="select filter-select" data-f="owner" aria-label="Filter by owner"><option value="">Any owner</option>${S.team.map((u) => html`<option value="${u.id}">${u.name}</option>`)}</select>
      <select class="select filter-select" data-f="tag" aria-label="Filter by tag"><option value="">Any tag</option>${uniq(S.accounts.flatMap((a) => a.tags || [])).sort().map((t) => html`<option>${t}</option>`)}</select>
      <button type="button" class="clear-filters" data-clear hidden>Clear filters</button>
    </div>
    <div id="bulk"></div>
    <div id="results" aria-live="polite"></div>`;

  const q0 = getQuery();
  el.querySelector("#q").value = q0.q || "";
  el.querySelectorAll("[data-f]").forEach((s) => (s.value = q0[s.dataset.f] || ""));

  const results = el.querySelector("#results");

  function update() {
    const q = getQuery();
    const sortKey = q.sort || "name", dir = q.dir === "desc" ? -1 : 1;
    const rows = filtered(q).sort(by(SORTS[sortKey] || SORTS.name, dir));
    const pages = Math.max(1, Math.ceil(rows.length / PAGE));
    const page = Math.min(pages, Math.max(1, +q.page || 1));
    const shown = rows.slice((page - 1) * PAGE, page * PAGE);

    // Saved-view tabs with live counts
    const activeView = VIEWS.find((v) => JSON.stringify(v.q) === JSON.stringify(pick(q, ["status", "health", "owing"])));
    el.querySelector("#views").innerHTML = VIEWS.map((v) => html`<button type="button" role="tab" data-view="${v.id}" aria-selected="${activeView?.id === v.id}">${v.label}<span class="n">${filtered({ ...v.q }).length}</span></button>`).join("");
    el.querySelectorAll("[data-f]").forEach((s) => s.classList.toggle("active", !!s.value));
    el.querySelector("[data-clear]").hidden = !Object.keys(pick(q, ["q", "type", "city", "owner", "tag", "status", "health", "owing"])).length;

    const t = S.today;
    const cols = [
      { key: "name", label: "Account", sort: true, render: (a) => html`<a class="cell-main" href="#/accounts/${a.id}">${a.name}</a><div class="cell-sub">${a.type} · ${a.city}</div>` },
      { key: "status", label: "Status", sort: true, render: (a) => chip(a.status) },
      { key: "owner", label: "Owner", sort: true, render: (a) => who(a.ownerId) },
      { key: "last", label: "Last booking", sort: true, render: (a) => {
        const s = S.accStats[a.id];
        return s.lastOrder ? html`<span class="who">${healthDot(s.health)}<span>${relDay(s.lastOrder, t)}</span></span>` : html`<span class="subtle">No orders yet</span>`;
      } },
      { key: "line", label: "Bookings, 90 days", cls: "cell-route", render: (a) => (S.accStats[a.id].health === "none" && !S.accStats[a.id].lastOrder ? html`<span class="subtle">–</span>` : routeMini(a)) },
      { key: "lifetime", label: "Last 12 months", num: true, sort: true, render: (a) => money0(S.accStats[a.id].last365) },
      { key: "owed", label: "Owed", num: true, sort: true, render: (a) => {
        const s = S.accStats[a.id];
        return s.outstanding ? html`<span class="${s.overdue ? "late" : ""}">${money(s.outstanding)}</span>` : html`<span class="subtle">–</span>`;
      } },
    ];
    results.innerHTML = rows.length
      ? html`${table(cols, shown, { sort: { key: sortKey, dir }, selectable: true, selected, href: (a) => `#/accounts/${a.id}`, caption: "Clients" })}
         ${pager(page, pages, rows.length, rows.length === 1 ? "client" : "clients")}`
      : html`<div class="panel">${empty("accounts", "No clients match", "Try a different search, or clear the filters to see everyone.",
          raw('<button type="button" class="btn" data-clear-2>Clear filters</button>'))}</div>`;
    results.querySelectorAll("[data-indeterminate]").forEach((x) => (x.indeterminate = true));
    renderBulk();
    return rows;
  }

  function renderBulk() {
    const box = el.querySelector("#bulk");
    if (!selected.size) { box.innerHTML = ""; return; }
    box.innerHTML = html`<div class="bulkbar" role="region" aria-label="Bulk actions">
      <strong>${plural(selected.size, "client")} selected</strong>
      <select class="select" data-bulk-owner aria-label="Reassign owner"><option value="">Reassign to…</option>${S.team.map((u) => html`<option value="${u.id}">${u.name}</option>`)}</select>
      <select class="select" data-bulk-status aria-label="Change status"><option value="">Set status…</option>${S.enums.accountStatuses.map((s) => html`<option>${s}</option>`)}</select>
      <button type="button" class="btn sm" data-bulk-export>${icon("download", "sm")}Export selected</button>
      <button type="button" class="btn sm" data-bulk-clear>${icon("x", "sm")}Clear</button>
    </div>`;
  }

  let current = update();

  wireTable(results, {
    selected, rows: () => current.slice(0, 1e9).filter((r) => results.querySelector(`[data-select="${r.id}"]`)),
    onSelect: () => update(),
    onSort: (key) => {
      const q = getQuery();
      const dir = q.sort === key && q.dir !== "desc" ? "desc" : "asc";
      setQuery({ sort: key, dir, page: "" });
      current = update();
    },
  });

  el.querySelector("#q").addEventListener("input", debounce((e) => { setQuery({ q: e.target.value, page: "" }); current = update(); }));
  el.addEventListener("change", async (e) => {
    const f = e.target.dataset.f;
    if (f) { setQuery({ [f]: e.target.value, page: "" }); current = update(); return; }
    if (e.target.matches("[data-bulk-owner]") && e.target.value) await bulk({ ownerId: e.target.value }, `Reassigned to ${person(e.target.value).name}`);
    if (e.target.matches("[data-bulk-status]") && e.target.value) await bulk({ status: e.target.value }, `Status set to ${e.target.value}`);
  });
  el.addEventListener("click", (e) => {
    const v = e.target.closest("[data-view]");
    if (v) {
      const view = VIEWS.find((x) => x.id === v.dataset.view);
      setQuery({ status: "", health: "", owing: "", page: "", ...view.q });
      current = update();
      announce(`${view.label}: ${current.length} accounts`);
    }
    if (e.target.closest("[data-clear], [data-clear-2]")) {
      setQuery({ q: "", type: "", city: "", owner: "", tag: "", status: "", health: "", owing: "", page: "" });
      el.querySelector("#q").value = "";
      el.querySelectorAll("[data-f]").forEach((s) => (s.value = ""));
      current = update();
    }
    const p = e.target.closest("[data-page]");
    if (p) { setQuery({ page: p.dataset.page }); current = update(); el.querySelector("#results").scrollIntoView({ block: "start" }); }
    if (e.target.closest("[data-new]")) accountForm();
    if (e.target.closest("[data-export]")) download(`/api/export/accounts.csv${current.length !== S.accounts.length ? `?ids=${current.map((a) => a.id).join(",")}` : ""}`);
    if (e.target.closest("[data-bulk-export]")) download(`/api/export/accounts.csv?ids=${[...selected].join(",")}`);
    if (e.target.closest("[data-bulk-clear]")) { selected.clear(); current = update(); }
    if (e.target.closest("[data-import]")) importDialog();
  });

  async function bulk(changes, msg) {
    try {
      const ids = [...selected];
      await mutate(Promise.all(ids.map((id) => api.put(`/api/accounts/${id}`, { ...changes }))));
      toast(`${msg} (${plural(ids.length, "client")})`);
    } catch (err) { errorToast(err); }
  }
}

function pick(q, keys) {
  const o = {};
  for (const k of keys) if (q[k]) o[k] = q[k];
  return o;
}

// ---------------------------------------------------------------- CSV import with preview
function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const COLUMN_GUESS = {
  name: ["name", "business", "company", "account"], type: ["type"], status: ["status"], city: ["city", "town"],
  address: ["address", "street"], postcode: ["postcode", "post code", "zip"], phone: ["phone", "telephone", "tel"],
  email: ["email", "e-mail"], website: ["website", "url", "web"], tags: ["tags"], reorderDays: ["books every", "cadence", "frequency"],
};

function importDialog() {
  openDrawer({
    title: "Import accounts from CSV",
    wide: true,
    body: html`<div class="form-stack">
      <p class="muted">Upload a spreadsheet saved as CSV. The first row should hold column names. We'll match <strong>Name, Type, Status, Town, Address, Postcode, Phone, Email, Website, Tags</strong> automatically and show a preview before anything is saved.</p>
      <div class="field"><label for="csv-file">CSV file</label><input class="input" type="file" id="csv-file" accept=".csv,text/csv" style="padding-top:6px"></div>
      <div id="csv-preview"></div></div>`,
    foot: html`<button type="button" class="btn ghost" data-close-x>Cancel</button><button type="button" class="btn primary" data-go disabled>Import</button>`,
    onMount(d) {
      let records = [];
      d.querySelector("[data-close-x]").onclick = () => closeDrawer();
      d.querySelector("#csv-file").addEventListener("change", async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const rows = parseCsv(await file.text());
        const head = rows.shift()?.map((h) => h.trim().toLowerCase()) || [];
        const map = {};
        for (const [field, names] of Object.entries(COLUMN_GUESS)) {
          const i = head.findIndex((h) => names.some((n) => h.startsWith(n)));
          if (i >= 0) map[field] = i;
        }
        const prev = d.querySelector("#csv-preview");
        if (map.name == null) {
          prev.innerHTML = html`<div class="banner bad" role="alert">${icon("alert")}<span>We couldn't find a <strong>Name</strong> column. Rename the column with business names to “Name” and try again.</span></div>`.toString();
          d.querySelector("[data-go]").disabled = true;
          return;
        }
        const existing = new Set(S.accounts.map((a) => a.name.toLowerCase()));
        records = rows.map((r) => {
          const o = {};
          for (const [f, i] of Object.entries(map)) o[f] = (r[i] || "").trim();
          if (o.tags) o.tags = o.tags.split(/[;,]/).map((s) => s.trim()).filter(Boolean);
          if (o.reorderDays) o.reorderDays = Number(o.reorderDays) || 14;
          if (!S.enums.accountTypes.includes(o.type)) o.type = "Corporate";
          if (!S.enums.accountStatuses.includes(o.status)) o.status = "Lead";
          o.ownerId = S.settings.currentUserId;
          o._dupe = existing.has((o.name || "").toLowerCase());
          return o;
        }).filter((o) => o.name);
        const dupes = records.filter((r) => r._dupe).length;
        prev.innerHTML = html`
          <div class="banner ${dupes ? "" : "info"}">${icon(dupes ? "alert" : "info")}<span>${plural(records.length, "row")} ready.
            ${dupes ? html`<strong>${plural(dupes, "name")} already exist${dupes === 1 ? "s" : ""}</strong> and will be skipped.` : "No duplicates found."}
            Matched columns: ${Object.keys(map).join(", ")}.</span></div>
          <div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Type</th><th>Status</th><th>Town</th><th>Email</th><th></th></tr></thead>
          <tbody>${records.slice(0, 8).map((r) => html`<tr><td>${r.name}</td><td>${r.type}</td><td>${r.status}</td><td>${r.city || ""}</td><td>${r.email || ""}</td><td>${r._dupe ? chip("Skip", "s-void") : chip("New", "s-new")}</td></tr>`)}</tbody></table></div>
          ${records.length > 8 ? html`<p class="subtle" style="margin-top:8px">…and ${records.length - 8} more.</p>` : ""}`.toString();
        d.querySelector("[data-go]").disabled = records.length - dupes === 0;
      });
      d.querySelector("[data-go]").addEventListener("click", async (e) => {
        const btn = e.currentTarget;
        btn.classList.add("loading");
        const todo = records.filter((r) => !r._dupe).map(({ _dupe, ...r }) => r);
        const results = await Promise.allSettled(todo.map((r) => api.post("/api/accounts", r)));
        const ok = results.filter((r) => r.status === "fulfilled").length;
        const failed = results.length - ok;
        await mutate(Promise.resolve());
        closeDrawer(true);
        toast(`Imported ${plural(ok, "client")}${failed ? `. ${failed} had problems and were skipped` : ""}`, { bad: failed > 0 });
      });
    },
  });
}

export const newAction = () => accountForm();
export { sum };
