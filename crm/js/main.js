// App shell: navigation, routing, global shortcuts, accessibility pop-over.
import { S, load, onChange, me, signOut, isAdmin } from "./store.js";
import { html, $, $$ } from "./util.js";
import { icon } from "./icons.js";
import { avatar, toast, openDrawer, closeDrawer, announce, openMenu } from "./ui.js";
import { longDate } from "./util.js";
import { wireTooltips } from "./charts.js";
import { parseHash, canLeave } from "./router.js";
import { openPalette } from "./palette.js";
import { apply as applyPrefs, setPref } from "./prefs.js";
import { a11yControls, wireA11y } from "./a11y.js";

import * as dashboard from "./views/dashboard.js";
import * as accounts from "./views/accounts.js";
import * as account from "./views/account.js";
import * as contacts from "./views/contacts.js";
import * as pipeline from "./views/pipeline.js";
import * as invoices from "./views/invoices.js";
import * as invoice from "./views/invoice.js";
import * as products from "./views/products.js";
import * as tasks from "./views/tasks.js";
import * as reports from "./views/reports.js";
import * as settings from "./views/settings.js";
import * as dispatch from "./views/dispatch.js";

const NAV = [
  { id: "", label: "Today", icon: "today", key: "t" },
  { id: "dispatch", label: "Dispatch", icon: "car", key: "d" },
  { id: "accounts", label: "Clients", icon: "accounts", key: "a" },
  { id: "contacts", label: "Contacts", icon: "contacts", key: "c" },
  { id: "pipeline", label: "Pipeline", icon: "pipeline", key: "p" },
  { id: "invoices", label: "Invoices", icon: "invoices", key: "i" },
  { id: "tasks", label: "Tasks", icon: "tasks", key: "k" },
  { sep: true },
  { id: "products", label: "Services", icon: "products", key: "o" },
  { id: "reports", label: "Reports", icon: "reports", key: "r" },
  { id: "settings", label: "Settings", icon: "settings", key: "s" },
];

function resolve() {
  const { parts } = parseHash();
  const [a, b] = parts;
  if (!a) return { mod: dashboard, section: "" };
  if (a === "accounts" && b) return { mod: account, section: "accounts", params: { id: b } };
  if (a === "invoices" && b) return { mod: invoice, section: "invoices", params: { id: b } };
  const map = { accounts, contacts, pipeline, invoices, products, tasks, reports, settings, dispatch };
  return map[a] ? { mod: map[a], section: a } : { mod: dashboard, section: "" };
}

let current = null;
let lastHash = location.hash;

function renderView({ keepScroll = false } = {}) {
  const r = resolve();
  const view = $("#view");
  const scroll = scrollY;
  const focusId = document.activeElement?.id;
  if (current?.mod !== r.mod) current?.mod.leave?.();
  const box = document.createElement("div");
  view.replaceChildren(box);
  if (!keepScroll) view.classList.remove("enter"), void view.offsetWidth, view.classList.add("enter");
  try {
    r.mod.render(box, r.params || {});
  } catch (err) {
    console.error(err);
    box.innerHTML = html`<div class="banner bad" role="alert">${icon("alert")}<p>This page hit a problem: ${err.message}. Try reloading.</p></div>`.toString();
  }
  current = r;
  const t = r.mod === account ? S.byId[r.params.id]?.name : r.mod === invoice ? (S.byId[r.params.id]?.number || "New invoice") : r.mod.title;
  document.title = `${t || "Greythorn"} · Greythorn CRM`;
  paintNav(r.section);
  if (keepScroll) {
    scrollTo(0, scroll);
    if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
  } else {
    scrollTo(0, 0);
    // Move focus to the new page heading so screen readers announce the change
    const h = box.querySelector("h1");
    if (h && lastHash !== location.hash) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
}

function paintNav(section) {
  const overdue = S.invoices.filter((i) => i.displayStatus === "Overdue").length;
  const tomorrow = new Date(Date.parse(S.today) + 864e5).toISOString().slice(0, 10);
  const unassigned = S.jobs.filter((j) => j.status === "Booked" && !j.chauffeurId && (j.date === S.today || j.date === tomorrow)).length;
  const dueTasks = S.tasks.filter((k) => !k.done && k.due <= S.today && k.assigneeId === S.settings.currentUserId).length;
  // Grouped nav: daily work first, then reference and settings
  const groups = [[]];
  for (const n of NAV) n.sep ? groups.push([]) : groups.at(-1).push(n);
  $("#nav").innerHTML = groups.map((g) => `<div class="nav-group">${g.map((n) => html`
    <a href="#/${n.id}" aria-current="${section === n.id ? "page" : "false"}">${icon(n.icon)}<span>${n.label}</span>
      ${n.id === "invoices" && overdue ? html`<span class="count hot" aria-label="${overdue} overdue">${overdue}</span>` : ""}
      ${n.id === "dispatch" && unassigned ? html`<span class="count warn" aria-label="${unassigned} journeys need a chauffeur">${unassigned}</span>` : ""}
      ${n.id === "tasks" && dueTasks ? html`<span class="count" aria-label="${dueTasks} due">${dueTasks}</span>` : ""}
    </a>`.toString()).join("")}</div>`).join("");
  const u = me();
  $("#me").innerHTML = html`${avatar(u.id, "lg")}<div><div class="me-name">${u.name}</div><div class="me-role">${u.role || ""}</div></div>${icon("up", "sm")}`.toString();
  $("#me").setAttribute("aria-label", `Signed in as ${u.name}. Account menu`);
  $("#top-date").textContent = longDate(S.today);
}

function accountMenu() {
  const u = me();
  openMenu($("#me"), [
    { head: u.name, sub: `${u.email} · ${isAdmin() ? "Admin" : "Member"}` },
    { sep: true },
    { label: "Profile and password", icon: "user", onClick: () => (location.hash = "#/settings?section=team") },
    { label: "Display & accessibility", icon: "access", onClick: toggleA11y },
    { label: "Keyboard shortcuts", icon: "keyboard", onClick: shortcuts },
    { sep: true },
    { label: "Sign out", icon: "logout", danger: true, onClick: () => signOut() },
  ]);
}

function paintTools() {
  const dark = document.documentElement.dataset.theme === "dark";
  $("#theme-btn").innerHTML = icon(dark ? "sun" : "moon").toString();
  $("#theme-btn").setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
  $("#a11y-btn").innerHTML = icon("access").toString();
  $("#keys-btn").innerHTML = icon("keyboard").toString();
  $("#menu-btn").innerHTML = icon("menu").toString();
  $("#search-btn kbd").textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K";
}

// ---------------------------------------------------------------- accessibility pop-over
function toggleA11y() {
  const open = $(".a11y-pop");
  if (open) { open.remove(); $("#a11y-btn").setAttribute("aria-expanded", "false"); $("#a11y-btn").focus(); return; }
  const pop = document.createElement("div");
  pop.className = "a11y-pop";
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "Display and accessibility");
  pop.innerHTML = html`<h2>Display & accessibility <button type="button" class="btn sm icon ghost" data-x aria-label="Close">${icon("x", "sm")}</button></h2>
    ${a11yControls({ compact: true })}
    <a class="panel-link" href="#/settings">More options and explanations ${icon("right", "sm")}</a>`.toString();
  document.body.appendChild(pop);
  $("#a11y-btn").setAttribute("aria-expanded", "true");
  wireA11y(pop);
  pop.querySelector("[data-x]").onclick = toggleA11y;
  pop.querySelector("a").onclick = () => pop.remove();
  pop.addEventListener("keydown", (e) => { if (e.key === "Escape") toggleA11y(); });
  pop.querySelector("button[data-pref]").focus();
  setTimeout(() => document.addEventListener("pointerdown", function out(e) {
    if (!pop.isConnected) return document.removeEventListener("pointerdown", out);
    if (!pop.contains(e.target) && !$("#a11y-btn").contains(e.target)) { pop.remove(); document.removeEventListener("pointerdown", out); }
  }), 0);
}

function shortcuts() {
  const rows = [
    ["Search and commands", "Ctrl K  or  /"],
    ["Create something on this page", "N"],
    ["Go to Today, Accounts, Contacts", "G then T, A, C"],
    ["Go to Pipeline, Invoices, Tasks", "G then P, I, K"],
    ["Go to Products, Reports, Settings", "G then O, R, S"],
    ["Save the invoice you're editing", "Ctrl S"],
    ["Close a panel or menu", "Esc"],
    ["Display & accessibility", "Alt A"],
    ["Sign out", "Alt Shift Q"],
    ["Show this list", "?"],
  ];
  openDrawer({
    title: "Keyboard shortcuts",
    body: html`<p class="muted" style="margin-bottom:12px">Everything in Greythorn CRM works without a mouse. Tab moves between controls; on the Pipeline, every card has a “Move to” menu.</p>
      <table class="kbd-table"><tbody>${rows.map(([a, k]) => html`<tr><td>${a}</td><td>${k.split("  or  ").map((part, i) => html`${i ? " or " : ""}${part.split(" ").map((x) => (x === "then" ? " then " : html`<kbd>${x}</kbd> `))}`)}</td></tr>`)}</tbody></table>`,
  });
}

// ---------------------------------------------------------------- global keys
let gPending = false, gTimer;
function onKey(e) {
  const typing = e.target.closest("input, textarea, select, [contenteditable]") || document.querySelector("dialog[open]");
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); return; }
  if (e.altKey && e.key.toLowerCase() === "a") { e.preventDefault(); toggleA11y(); return; }
  if (e.altKey && e.shiftKey && e.key.toLowerCase() === "q") { e.preventDefault(); signOut(); return; }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "/") { e.preventDefault(); openPalette(); return; }
  if (e.key === "?") { e.preventDefault(); shortcuts(); return; }
  if (gPending) {
    gPending = false;
    const n = NAV.find((x) => x.key === e.key.toLowerCase());
    if (n) { e.preventDefault(); location.hash = `#/${n.id}`; }
    return;
  }
  if (e.key.toLowerCase() === "g") { gPending = true; clearTimeout(gTimer); gTimer = setTimeout(() => (gPending = false), 1200); return; }
  if (e.key.toLowerCase() === "n" && current?.mod.newAction) { e.preventDefault(); current.mod.newAction(current.params); }
}

// ---------------------------------------------------------------- boot
async function boot() {
  applyPrefs();
  paintTools();
  window.addEventListener("prefs-change", paintTools);
  wireTooltips();

  $("#search-btn").addEventListener("click", () => openPalette());
  $("#theme-btn").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    setPref("theme", next);
    announce(`${next === "dark" ? "Dark" : "Light"} theme`);
  });
  $("#a11y-btn").addEventListener("click", toggleA11y);
  $("#keys-btn").addEventListener("click", shortcuts);
  $("#me").addEventListener("click", accountMenu);
  const app = $("#app");
  $("#menu-btn").addEventListener("click", () => {
    const open = app.classList.toggle("nav-open");
    $("#menu-btn").setAttribute("aria-expanded", open);
    if (open) $("#nav a")?.focus();
  });
  app.addEventListener("click", (e) => {
    if (app.classList.contains("nav-open") && (e.target.closest("#nav a") || !e.target.closest("#side, #menu-btn"))) {
      app.classList.remove("nav-open");
      $("#menu-btn").setAttribute("aria-expanded", "false");
    }
  });
  document.addEventListener("keydown", onKey);

  window.addEventListener("hashchange", (e) => {
    if (!canLeave()) { history.replaceState(null, "", e.oldURL.slice(e.oldURL.indexOf("#"))); return; }
    closeDrawer(true);
    // Query-only changes made by setQuery use replaceState and never reach here
    renderView();
    lastHash = location.hash;
  });
  window.addEventListener("beforeunload", (e) => { if (current?.mod === invoice && !canLeaveSilently()) { e.preventDefault(); e.returnValue = ""; } });

  try {
    await load();
  } catch (err) {
    $("#view").innerHTML = html`<div class="panel" style="max-width:560px;margin:10vh auto;padding:28px">
      <h1 class="page-title" style="font-size:24px;margin-bottom:8px">Can't reach the server</h1>
      <p class="muted" style="margin-bottom:16px">${err.message} Start it with <span class="mono">java -cp out Main</span> from the project folder.</p>
      <button type="button" class="btn primary" onclick="location.reload()">Try again</button></div>`.toString();
    return;
  }
  const ret = sessionStorage.getItem("kw.return");
  if (ret) { sessionStorage.removeItem("kw.return"); if (ret !== location.hash) history.replaceState(null, "", ret); }
  renderView();
  lastHash = location.hash;
  // After any write the store reloads; re-render in place, keeping scroll and focus
  onChange(() => { if (S.loaded) renderView({ keepScroll: true }); });
}

function canLeaveSilently() {
  try { return !document.querySelector(".inv-grid") || !invoice.isDirtyExport?.(); } catch { return true; }
}

boot();
export { toast };
