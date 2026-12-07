import { S, save, patch, accountName, person, accountsSorted } from "../store.js";
import { html, addDays, daysBetween, relDay, ukDate, norm, by, plural, parseDate, iso, debounce } from "../util.js";
import { icon } from "../icons.js";
import { who, chip, toast, errorToast, announce, empty } from "../ui.js";
import { taskForm } from "../forms.js";
import { getQuery, setQuery } from "../router.js";
import { sound } from "../prefs.js";

export const title = "Tasks";

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/**
 * Quick-add parser. "Call Halcyon tomorrow !high #meeting" →
 * { title: "Call Halcyon", due: tomorrow, priority: High, type: Meeting, accountId: Halcyon }.
 * Understands: today, tomorrow, mon…sun / monday…, "next week", "in 3 days", 12/12, !high/!low/!, #call/#visit/…
 */
export function parseQuick(text, today) {
  let t = " " + text + " ";
  const out = { title: "", due: today, priority: "Normal", type: "Call", accountId: "" };
  const take = (re, fn) => { const m = t.match(re); if (m) { fn(m); t = t.replace(m[0], " "); } };

  take(/\s!(high|urgent|!)?(?=\s)/i, (m) => (out.priority = "High"));
  take(/\s!low(?=\s)/i, () => (out.priority = "Low"));
  take(/\s#(call|email|meeting|booking|dispatch|admin)(?=\s)/i, (m) => (out.type = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()));
  take(/\s(?:due\s+)?today(?=\s)/i, () => (out.due = today));
  take(/\s(?:due\s+)?(tomorrow|tmrw)(?=\s)/i, () => (out.due = addDays(today, 1)));
  take(/\snext week(?=\s)/i, () => (out.due = addDays(today, 7)));
  take(/\sin (\d{1,2}) days?(?=\s)/i, (m) => (out.due = addDays(today, +m[1])));
  take(/\s(?:on\s+|by\s+)?(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)[a-z]*(?=\s)/i, (m) => {
    const target = DAYS.indexOf(m[1].slice(0, 3).toLowerCase());
    const now = parseDate(today).getDay();
    out.due = addDays(today, ((target - now + 7) % 7) || 7);
  });
  take(/\s(\d{1,2})\/(\d{1,2})(?=\s)/, (m) => { // UK day/month
    const d = parseDate(today);
    let c = new Date(d.getFullYear(), +m[2] - 1, +m[1], 12);
    if (iso(c) < today) c = new Date(d.getFullYear() + 1, +m[2] - 1, +m[1], 12);
    if (!isNaN(c)) out.due = iso(c);
  });
  // Account: longest account name (or first word of it) that appears in the text
  const lower = norm(t);
  let best = null;
  for (const a of S.accounts) {
    const full = norm(a.name).replace(/^the /, "");
    const first = full.split(/[\s&]+/)[0];
    const hit = lower.includes(full) ? full.length : (first.length >= 5 && lower.includes(" " + first)) ? first.length : 0;
    if (hit && (!best || hit > best.hit)) best = { a, hit };
  }
  if (best) out.accountId = best.a.id;
  // Infer type from the verb when no #tag
  if (!/#/.test(text)) {
    const v = norm(text);
    if (/^(email|send|reply)/.test(v)) out.type = "Email";
    else if (/^(meet|visit|review|show[- ]round)/.test(v)) out.type = "Meeting";
    else if (/(book|confirm|reserve)/.test(v)) out.type = "Booking";
    else if (/(dispatch|assign|rota|chauffeur)/.test(v)) out.type = "Dispatch";
    else if (/^(book|invoice|order|update)/.test(v)) out.type = "Admin";
  }
  out.title = t.replace(/\s+/g, " ").trim();
  out.title = out.title.charAt(0).toUpperCase() + out.title.slice(1);
  return out;
}

export function render(el) {
  const q0 = getQuery();
  el.innerHTML = html`
    <div class="page-head">
      <div><h1 class="page-title">Tasks</h1><p class="page-sub">Follow-ups, meetings and bookings across the team.</p></div>
      <div class="actions"><button type="button" class="btn primary" data-new>${icon("plus", "sm")}New task</button></div>
    </div>
    <form class="quick-add" id="quick" autocomplete="off">
      <label class="sr-only" for="quick-input">Quick add a task</label>
      <input class="input" id="quick-input" placeholder="Type a task, e.g. “Call Halcyon tomorrow about the roadshow !high”" aria-describedby="quick-help">
      <button type="submit" class="btn primary" style="height:42px">Add</button>
    </form>
    <div class="parse-preview" id="preview" aria-live="polite"></div>
    <p class="quick-hint" id="quick-help">Understands <code>today</code> <code>tomorrow</code> <code>fri</code> <code>next week</code> <code>in 3 days</code> <code>24/12</code>, priority <code>!high</code> <code>!low</code>, type <code>#visit</code> <code>#email</code>, and account names.</p>
    <div class="toolbar">
      <div class="tabs" role="tablist" aria-label="Whose tasks">
        <button type="button" role="tab" data-who="" aria-selected="${!q0.who}">Everyone</button>
        <button type="button" role="tab" data-who="me" aria-selected="${q0.who === "me"}">Mine</button>
        ${S.team.filter((u) => u.id !== S.settings.currentUserId).map((u) => html`<button type="button" role="tab" data-who="${u.id}" aria-selected="${q0.who === u.id}">${u.name.split(" ")[0]}</button>`)}
      </div>
      <select class="select filter-select" id="type" aria-label="Filter by type"><option value="">All types</option>${S.enums.taskTypes.map((t) => html`<option ${q0.type === t ? "selected" : ""}>${t}</option>`)}</select>
      <select class="select filter-select" id="prio" aria-label="Filter by priority"><option value="">Any priority</option>${S.enums.taskPriorities.map((t) => html`<option ${q0.prio === t ? "selected" : ""}>${t}</option>`)}</select>
      <div class="spacer"></div>
      <label class="check"><input type="checkbox" id="showdone" ${q0.done ? "checked" : ""}> Show completed</label>
    </div>
    <div id="results"></div>`;

  const results = el.querySelector("#results");
  const t = S.today;

  function update() {
    const q = getQuery();
    const whoId = q.who === "me" ? S.settings.currentUserId : q.who;
    const list = S.tasks.filter((k) => (!whoId || k.assigneeId === whoId) && (!q.type || k.type === q.type) && (!q.prio || k.priority === q.prio));
    const open = list.filter((k) => !k.done).sort(by((k) => k.due + (k.priority === "High" ? "0" : k.priority === "Normal" ? "1" : "2")));
    const groups = [
      ["Overdue", open.filter((k) => k.due && k.due < t), true],
      ["Today", open.filter((k) => k.due === t)],
      ["Tomorrow", open.filter((k) => k.due === addDays(t, 1))],
      ["Next 7 days", open.filter((k) => k.due > addDays(t, 1) && k.due <= addDays(t, 7))],
      ["Later", open.filter((k) => !k.due || k.due > addDays(t, 7))],
    ];
    if (q.done) groups.push(["Completed", list.filter((k) => k.done).sort(by((k) => k.completedAt || k.due, -1)).slice(0, 30)]);
    const any = groups.some(([, g]) => g.length);
    results.innerHTML = any ? groups.filter(([, g]) => g.length).map(([name, g, late]) => html`
      <section class="task-group" aria-labelledby="g-${name.replace(/\s/g, "")}">
        <h2 class="${late ? "late" : ""}" id="g-${name.replace(/\s/g, "")}" style="font-size:13px;font-weight:650;margin:0 0 6px 2px;display:flex;gap:8px">${late ? icon("alert", "sm") : ""}${name} <span class="subtle" style="font-weight:500">${g.length}</span></h2>
        <div>${g.map((k) => html`<div class="task ${k.done ? "done" : ""}" data-id="${k.id}">
          <label class="check"><input type="checkbox" data-done="${k.id}" ${k.done ? "checked" : ""} aria-label="Mark “${k.title}” ${k.done ? "not done" : "done"}"></label>
          <div class="grow"><span class="task-title">${k.title}</span>
            <div class="task-meta">
              <span>${icon(typeIcon(k.type), "sm")} ${k.type}</span>
              ${k.accountId ? html`<a href="#/accounts/${k.accountId}">${accountName(k.accountId)}</a>` : ""}
              <span class="${!k.done && k.due < t ? "late" : ""}">${k.due ? (Math.abs(daysBetween(t, k.due)) > 6 ? ukDate(k.due) : relDay(k.due, t)) : "No date"}</span>
              ${k.dealId && S.byId[k.dealId] ? html`<span>Deal: ${S.byId[k.dealId].title}</span>` : ""}
            </div></div>
          ${k.priority !== "Normal" ? chip(k.priority) : ""}
          ${who(k.assigneeId)}
          <button type="button" class="btn sm icon ghost" data-edit="${k.id}" aria-label="Edit ${k.title}">${icon("edit", "sm")}</button>
        </div>`)}</div>
      </section>`).join("")
      : html`<div class="panel">${empty("tasks", "Nothing to do", "You're all caught up. Add a task above, in plain English.")}</div>`.toString();
  }
  update();

  const input = el.querySelector("#quick-input");
  const preview = el.querySelector("#preview");
  input.addEventListener("input", debounce(() => {
    if (!input.value.trim()) { preview.innerHTML = ""; return; }
    const p = parseQuick(input.value, t);
    preview.innerHTML = html`
      <span class="tag">${icon("calendar", "sm")}&nbsp;${relDay(p.due, t)}</span>
      <span class="tag">${p.type}</span>
      ${p.priority !== "Normal" ? chip(p.priority) : ""}
      ${p.accountId ? html`<span class="tag">${icon("accounts", "sm")}&nbsp;${accountName(p.accountId)}</span>` : ""}`.toString();
  }, 90));
  el.querySelector("#quick").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!input.value.trim()) return input.focus();
    const p = parseQuick(input.value, t);
    try {
      await save("tasks", { ...p, assigneeId: getQuery().who && getQuery().who !== "me" ? getQuery().who : S.settings.currentUserId });
      toast(`Added: ${p.title} (${relDay(p.due, t)})`);
      document.getElementById("quick-input")?.focus();
    } catch (err) { errorToast(err); }
  });

  el.addEventListener("change", async (e) => {
    if (e.target.id === "type") { setQuery({ type: e.target.value }); return update(); }
    if (e.target.id === "prio") { setQuery({ prio: e.target.value }); return update(); }
    if (e.target.id === "showdone") { setQuery({ done: e.target.checked ? "1" : "" }); return update(); }
    const id = e.target.dataset.done;
    if (!id) return;
    const done = e.target.checked;
    e.target.closest(".task")?.classList.toggle("done", done);
    if (done) sound("tick");
    try {
      await new Promise((r) => setTimeout(r, 220)); // let the strike-through draw before the list reflows
      await patch("tasks", id, { done });
      const k = S.byId[id];
      if (done) toast(`Done: ${k.title}`, { undo: () => patch("tasks", id, { done: false }) });
      announce(done ? `${k.title} completed` : `${k.title} reopened`);
    } catch (err) { errorToast(err); }
  });
  el.addEventListener("click", (e) => {
    const w = e.target.closest("[data-who]");
    if (w) { setQuery({ who: w.dataset.who }); el.querySelectorAll("[data-who]").forEach((b) => b.setAttribute("aria-selected", b === w)); update(); }
    const ed = e.target.closest("[data-edit]");
    if (ed) taskForm(S.byId[ed.dataset.edit]);
    if (e.target.closest("[data-new]")) taskForm();
  });
}

const typeIcon = (t) => ({ Call: "phone", Email: "mail", Meeting: "visit", Booking: "calendar", Dispatch: "car", Admin: "file" }[t] || "tasks");

export const newAction = () => document.getElementById("quick-input")?.focus();
export { person, plural, accountsSorted };
