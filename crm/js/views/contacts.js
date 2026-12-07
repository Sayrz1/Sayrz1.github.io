import { S, contactName, accountName } from "../store.js";
import { html, raw, matches, by, uniq, debounce, download } from "../util.js";
import { icon } from "../icons.js";
import { table, wireTable, pager, empty } from "../ui.js";
import { contactForm } from "../forms.js";
import { getQuery, setQuery } from "../router.js";

export const title = "Contacts";
const PAGE = 30;

export function render(el) {
  const roles = uniq(S.contacts.map((c) => c.role).filter(Boolean)).sort();
  el.innerHTML = html`
    <div class="page-head">
      <div><h1 class="page-title">Contacts</h1><p class="page-sub">Travel managers, PAs, concierges and planners at every client.</p></div>
      <div class="actions">
        <button type="button" class="btn" data-export>${icon("download", "sm")}Export</button>
        <button type="button" class="btn primary" data-new>${icon("plus", "sm")}New contact</button>
      </div>
    </div>
    <div class="toolbar" role="search" aria-label="Filter contacts">
      <div class="input-icon search">${icon("search", "sm")}<input class="input" type="search" id="q" placeholder="Name, email, phone, account…" aria-label="Search contacts"></div>
      <select class="select filter-select" data-f="role" aria-label="Filter by role"><option value="">Any role</option>${roles.map((r) => html`<option>${r}</option>`)}</select>
      <select class="select filter-select" data-f="type" aria-label="Filter by account type"><option value="">Any account type</option>${S.enums.accountTypes.map((t) => html`<option>${t}</option>`)}</select>
      <label class="check" style="margin-left:4px"><input type="checkbox" data-f="primary"> Primary contacts only</label>
    </div>
    <div id="results"></div>`;

  const q0 = getQuery();
  el.querySelector("#q").value = q0.q || "";
  el.querySelector('[data-f="role"]').value = q0.role || "";
  el.querySelector('[data-f="type"]').value = q0.type || "";
  el.querySelector('[data-f="primary"]').checked = !!q0.primary;
  const results = el.querySelector("#results");
  let rows = [];

  function update() {
    const q = getQuery();
    const key = q.sort || "name", dir = q.dir === "desc" ? -1 : 1;
    const sorts = { name: (c) => c.lastName + c.firstName, account: (c) => accountName(c.accountId), role: (c) => c.role || "" };
    rows = S.contacts.filter((c) =>
      (!q.role || c.role === q.role) && (!q.type || S.byId[c.accountId]?.type === q.type) && (!q.primary || c.primary) &&
      matches(q.q, contactName(c), c.email, c.phone, accountName(c.accountId), c.role)).sort(by(sorts[key] || sorts.name, dir));
    el.querySelectorAll("select[data-f]").forEach((s) => s.classList.toggle("active", !!s.value));
    const pages = Math.max(1, Math.ceil(rows.length / PAGE)), page = Math.min(pages, Math.max(1, +q.page || 1));
    const cols = [
      { key: "name", label: "Name", sort: true, render: (c) => html`<button type="button" class="cell-main" style="all:unset;cursor:pointer;font-weight:600" data-edit="${c.id}">${contactName(c)}</button>${c.primary ? html` <span class="star">${icon("star", "sm", "Primary contact")}</span>` : ""}` },
      { key: "role", label: "Role", sort: true, render: (c) => c.role || html`<span class="subtle">–</span>` },
      { key: "account", label: "Account", sort: true, render: (c) => html`<a href="#/accounts/${c.accountId}">${accountName(c.accountId)}</a>` },
      { key: "email", label: "Email", render: (c) => c.email ? html`<a href="mailto:${c.email}">${c.email}</a>` : "" },
      { key: "phone", label: "Phone", render: (c) => c.phone ? html`<a class="num" href="tel:${c.phone.replace(/\s/g, "")}">${c.phone}</a>` : "" },
      { key: "x", label: raw('<span class="sr-only">Actions</span>'), cls: "actions-cell", render: (c) => html`<span class="row-actions"><button type="button" class="btn sm icon ghost" data-edit="${c.id}" aria-label="Edit ${contactName(c)}">${icon("edit", "sm")}</button></span>` },
    ];
    results.innerHTML = rows.length
      ? html`${table(cols, rows.slice((page - 1) * PAGE, page * PAGE), { sort: { key, dir }, caption: "Contacts" })}${pager(page, pages, rows.length, "contacts")}`
      : html`<div class="panel">${empty("contacts", "No contacts match", "Try another search or clear the filters.")}</div>`;
  }
  update();

  wireTable(results, { onSort: (k) => { const q = getQuery(); setQuery({ sort: k, dir: q.sort === k && q.dir !== "desc" ? "desc" : "asc" }); update(); } });
  el.querySelector("#q").addEventListener("input", debounce((e) => { setQuery({ q: e.target.value, page: "" }); update(); }));
  el.addEventListener("change", (e) => {
    const f = e.target.dataset.f;
    if (f) { setQuery({ [f]: e.target.type === "checkbox" ? (e.target.checked ? "1" : "") : e.target.value, page: "" }); update(); }
  });
  el.addEventListener("click", (e) => {
    const ed = e.target.closest("[data-edit]");
    if (ed) contactForm(S.byId[ed.dataset.edit]);
    if (e.target.closest("[data-new]")) contactForm();
    if (e.target.closest("[data-export]")) download(`/api/export/contacts.csv?ids=${rows.map((r) => r.id).join(",")}`);
    const p = e.target.closest("[data-page]");
    if (p) { setQuery({ page: p.dataset.page }); update(); }
  });
}

export const newAction = () => contactForm();
