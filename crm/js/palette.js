// Ctrl/⌘K command palette: search everything, run actions. Full keyboard support, ARIA combobox pattern.
import { S, accountName, contactName } from "./store.js";
import { html, esc, norm, money } from "./util.js";
import { icon } from "./icons.js";
import { accountForm, contactForm, dealForm, taskForm, productForm, activityForm } from "./forms.js";
import { setPref, getPrefs } from "./prefs.js";
import { jobForm } from "./jobs.js";
import { openJob } from "./views/dispatch.js";

const dlg = () => document.getElementById("palette");

function actions() {
  return [
    { group: "Create", icon: "car", t: "New journey", run: () => jobForm() },
    { group: "Create", icon: "invoices", t: "New invoice", run: () => (location.hash = "#/invoices/new") },
    { group: "Create", icon: "accounts", t: "New client", run: () => accountForm() },
    { group: "Create", icon: "pipeline", t: "New deal", run: () => dealForm() },
    { group: "Create", icon: "tasks", t: "New task", run: () => taskForm() },
    { group: "Create", icon: "contacts", t: "New contact", run: () => contactForm() },
    { group: "Create", icon: "note", t: "Log activity", run: () => activityForm("") },
    { group: "Create", icon: "products", t: "New service", run: () => productForm() },
    { group: "Go to", icon: "today", t: "Today", run: () => (location.hash = "#/") },
    { group: "Go to", icon: "car", t: "Dispatch board", run: () => (location.hash = "#/dispatch") },
    { group: "Go to", icon: "car", t: "Journeys to invoice", run: () => (location.hash = "#/dispatch?view=invoice") },
    { group: "Go to", icon: "car", t: "Fleet: chauffeurs and vehicles", run: () => (location.hash = "#/dispatch?view=fleet") },
    { group: "Go to", icon: "invoices", t: "Overdue invoices", run: () => (location.hash = "#/invoices?status=Overdue") },
    { group: "Go to", icon: "accounts", t: "Clients due to book", run: () => (location.hash = "#/accounts?health=due") },
    { group: "Go to", icon: "reports", t: "Reports", run: () => (location.hash = "#/reports") },
    { group: "Go to", icon: "settings", t: "Settings", run: () => (location.hash = "#/settings") },
    { group: "Display", icon: "moon", t: "Switch light / dark theme", run: () => setPref("theme", document.documentElement.dataset.theme === "dark" ? "light" : "dark") },
    { group: "Display", icon: "contrast", t: "Toggle high contrast", run: () => setPref("contrast", document.documentElement.dataset.contrast === "high" ? "normal" : "high") },
    { group: "Display", icon: "type", t: "Cycle text size", run: () => setPref("text", { md: "lg", lg: "xl", xl: "md" }[getPrefs().text] || "lg") },
    { group: "Display", icon: "access", t: "Display & accessibility settings", run: () => (location.hash = "#/settings") },
  ];
}

function records(q) {
  const n = norm(q).trim();
  if (!n) return [];
  const out = [];
  const hit = (...f) => f.some((x) => norm(x).includes(n));
  for (const a of S.accounts) if (hit(a.name, a.city, a.postcode)) out.push({ group: "Clients", icon: "accounts", t: a.name, s: `${a.type} · ${a.city}`, run: () => (location.hash = `#/accounts/${a.id}`) });
  for (const c of S.contacts) if (hit(contactName(c), c.email, c.phone)) out.push({ group: "People", icon: "user", t: contactName(c), s: `${c.role || ""} · ${accountName(c.accountId)}`, run: () => contactForm(c) });
  for (const i of S.invoices) if (hit(i.number, i.poNumber)) out.push({ group: "Invoices", icon: "invoices", t: i.number, s: `${accountName(i.accountId)} · ${money(i.totals.total)} · ${i.displayStatus}`, run: () => (location.hash = `#/invoices/${i.id}`) });
  for (const d of S.deals) if (hit(d.title)) out.push({ group: "Deals", icon: "pipeline", t: d.title, s: `${accountName(d.accountId)} · ${d.stage}`, run: () => dealForm(d) });
  for (const j of S.jobs) if (hit(j.ref, j.passenger, j.flight)) out.push({ group: "Journeys", icon: "car", t: `${j.ref} · ${j.passenger || accountName(j.accountId)}`, s: `${j.date} ${j.time} · ${accountName(j.accountId)} · ${j.status}`, run: () => { location.hash = `#/dispatch?date=${j.date}`; setTimeout(() => openJob(j.id), 60); } });
  for (const p of S.products) if (hit(p.name, p.sku)) out.push({ group: "Services", icon: "products", t: p.name, s: `${p.sku} · ${money(p.price)}/${p.unit}`, run: () => productForm(p) });
  return out.slice(0, 40);
}

function mark(text, q) {
  const n = norm(q).trim();
  const i = norm(text).indexOf(n);
  if (!n || i < 0) return esc(text);
  return esc(text.slice(0, i)) + "<mark>" + esc(text.slice(i, i + n.length)) + "</mark>" + esc(text.slice(i + n.length));
}

export function openPalette(initial = "") {
  const d = dlg();
  if (d.open) return;
  d.innerHTML = html`<div class="palette-inner">
    <div class="palette-input">${icon("search")}
      <input type="text" role="combobox" aria-expanded="true" aria-controls="pal-list" aria-autocomplete="list" aria-label="Search or type a command" placeholder="Search clients, invoices, people… or type a command" autocomplete="off" spellcheck="false">
      <kbd>Esc</kbd></div>
    <ul class="palette-list" id="pal-list" role="listbox" aria-label="Results"></ul>
    <div class="palette-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span></div>
  </div>`.toString();
  d.showModal();
  const input = d.querySelector("input"), list = d.querySelector("ul");
  let items = [], sel = 0;

  const paint = () => {
    const q = input.value;
    const acts = actions().filter((a) => !q || norm(a.t).includes(norm(q)));
    items = [...records(q), ...acts];
    sel = Math.min(sel, Math.max(0, items.length - 1));
    let last = "";
    list.innerHTML = items.length ? items.map((it, i) => {
      const head = it.group !== last ? `<li class="palette-group" role="presentation">${esc(it.group)}</li>` : "";
      last = it.group;
      return head + `<li class="palette-item" role="option" id="pal-${i}" data-i="${i}" aria-selected="${i === sel}">${icon(it.icon)}<span class="t">${mark(it.t, q)}</span>${it.s ? `<span class="s">${esc(it.s)}</span>` : ""}</li>`;
    }).join("") : `<li class="palette-group" role="presentation">No matches for “${esc(q)}”</li>`;
    input.setAttribute("aria-activedescendant", items.length ? `pal-${sel}` : "");
    list.querySelector(`[aria-selected="true"]`)?.scrollIntoView({ block: "nearest" });
  };
  const run = (i) => { const it = items[i]; if (!it) return; close(); setTimeout(() => it.run(), 10); };
  const close = () => { d.close(); d.innerHTML = ""; };

  input.value = initial;
  input.addEventListener("input", () => { sel = 0; paint(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); sel = (sel + 1) % Math.max(1, items.length); paint(); }
    if (e.key === "ArrowUp") { e.preventDefault(); sel = (sel - 1 + items.length) % Math.max(1, items.length); paint(); }
    if (e.key === "Enter") { e.preventDefault(); run(sel); }
  });
  list.addEventListener("click", (e) => { const li = e.target.closest("[data-i]"); if (li) run(+li.dataset.i); });
  list.addEventListener("mousemove", (e) => { const li = e.target.closest("[data-i]"); if (li && +li.dataset.i !== sel) { sel = +li.dataset.i; paint(); } });
  d.onclick = (e) => { if (e.target === d) close(); };
  d.oncancel = (e) => { e.preventDefault(); close(); };
  paint();
  input.focus();
}
