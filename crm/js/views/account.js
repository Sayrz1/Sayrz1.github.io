import { S, person, save, patch, contactName, accountName } from "../store.js";
import { html, money, money0, ukDate, relDay, timeOf, by, plural, iso, parseDate, monthLabel, daysBetween } from "../util.js";
import { icon, activityIcon } from "../icons.js";
import { chip, who, avatar, empty, toast, errorToast, healthDot, openMenu } from "../ui.js";
import { barChart } from "../charts.js";
import { accountForm, contactForm, dealForm, taskForm, activityForm, newInvoiceFor } from "../forms.js";
import { getQuery, setQuery } from "../router.js";
import { sound } from "../prefs.js";
import { routeLine, serviceChip, lineBadge, SERVICE } from "../network.js";

export const title = "Client";

export function render(el, { id }) {
  const a = S.byId[id];
  if (!a || !S.accounts.includes(a)) {
    el.innerHTML = html`<div class="panel">${empty("accounts", "Client not found", "It may have been deleted.", html`<a class="btn" href="#/accounts">Back to accounts</a>`)}</div>`;
    return;
  }
  const s = S.accStats[id];
  const t = S.today;
  const contacts = S.contacts.filter((c) => c.accountId === id).sort((x, y) => (y.primary ? 1 : 0) - (x.primary ? 1 : 0));
  const invoices = S.invoices.filter((i) => i.accountId === id).sort(by((i) => i.issueDate, -1));
  const deals = S.deals.filter((d) => d.accountId === id).sort(by((d) => d.expectedClose, -1));
  const tasks = S.tasks.filter((k) => k.accountId === id).sort(by((k) => (k.done ? "z" : "a") + k.due));
  const acts = S.activities.filter((x) => x.accountId === id).sort(by((x) => x.date, -1));
  const tab = getQuery().tab || "activity";

  const cadence = a.reorderDays ? Math.max(14, a.reorderDays) : null;
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(parseDate(t).getFullYear(), parseDate(t).getMonth() - i, 1);
    const key = iso(d).slice(0, 7);
    months.push({ label: monthLabel(key + "-01"), value: s.monthly[key] || 0, hl: i === 0 });
  }

  el.innerHTML = html`
    <nav class="crumbs" aria-label="Breadcrumb"><a href="#/accounts">Clients</a>${icon("right", "sm")}<span aria-current="page">${a.name}</span></nav>
    <div class="acc-head">
      <div>
        <h1 class="page-title">${a.name}</h1>
        <div class="acc-meta">
          ${chip(a.status)}
          ${lineBadge(a)}
          <span>${icon("pin", "sm")}${a.city}</span>
          <span>${avatar(a.ownerId)}${person(a.ownerId).name}</span>
          ${(a.tags || []).length ? html`<span class="tags">${a.tags.map((x) => html`<span class="tag">${x}</span>`)}</span>` : ""}
        </div>
      </div>
      <div class="actions">
        <button type="button" class="btn" data-act="log">${icon("note", "sm")}Log activity</button>
        <a class="btn" href="/api/accounts/${a.id}/statement.pdf" target="_blank" rel="noopener">${icon("file", "sm")}Statement</a>
        <button type="button" class="btn primary" data-act="invoice">${icon("invoices", "sm")}New invoice</button>
        <button type="button" class="btn icon" data-act="more" aria-label="More actions for ${a.name}" aria-haspopup="menu">${icon("more")}</button>
      </div>
    </div>

    ${a.status === "At risk" ? html`<div class="banner bad" role="note">${icon("alert")}<p><strong>At risk.</strong> ${s.daysSince != null ? `Last order ${s.daysSince} days ago against a usual ${cadence}-day rhythm.` : ""} ${s.overdue ? `${money(s.overdue)} is overdue.` : ""}</p></div>` : ""}

    <section class="ledger" style="--cols:5" aria-label="Account figures">
      <div><div class="k">Last 12 months</div><div class="v">${money0(s.last365)}</div><div class="d">${plural(s.invoiceCount, "invoice")} all time</div></div>
      <div><div class="k">Last 90 days</div><div class="v">${money0(s.last90)}</div><div class="d">net of VAT</div></div>
      <div><div class="k">Owed</div><div class="v ${s.overdue ? "late" : ""}">${money0(s.outstanding)}</div><div class="d">${s.overdue ? html`<span class="late">${money(s.overdue)} overdue</span>` : "nothing overdue"}</div></div>
      <div><div class="k">Pays in</div><div class="v">${s.avgPay != null ? `${s.avgPay} days` : "–"}</div><div class="d">average, invoice to payment</div></div>
      <div><div class="k">${healthDot(s.health)} Booking rhythm</div>
        <div class="v">${s.daysSince != null ? `${s.daysSince}d` : "–"}</div>
        <div class="d">${cadence ? `since last booking · usually every ${cadence}` : "no rhythm set"}</div></div>
    </section>

    <section class="acc-route" aria-labelledby="route-h">
      <div><h2 class="k" id="route-h">Booking history, last 6 months</h2>
        <div style="margin-top:8px">${serviceChip(s.health)}</div>
        <p class="d">${cadence ? `Usually books every ${cadence} days.` : "No booking rhythm set."}${s.health === "late" || s.health === "due" ? " Worth a call." : ""}</p></div>
      ${routeLine(a, { days: 180, ahead: 30, w: 900, h: 38 })}
    </section>

    <div class="acc-grid">
      <div style="display:flex;flex-direction:column;gap:16px">
        <section class="panel" aria-labelledby="det-h">
          <div class="panel-head"><h2 class="panel-title" id="det-h">Details</h2>
            <button type="button" class="btn sm ghost" data-act="edit">${icon("edit", "sm")}Edit</button></div>
          <div class="panel-body"><dl class="dl">
            <dt>Address</dt><dd>${a.address || "–"}${a.postcode ? html`<br>${a.city} ${a.postcode}` : ""}</dd>
            <dt>Phone</dt><dd>${a.phone ? html`<a href="tel:${a.phone.replace(/\s/g, "")}">${a.phone}</a>` : "–"}</dd>
            <dt>Email</dt><dd>${a.email ? html`<a href="mailto:${a.email}">${a.email}</a>` : "–"}</dd>
            <dt>Website</dt><dd>${a.website ? html`<a href="https://${a.website.replace(/^https?:\/\//, "")}" target="_blank" rel="noopener noreferrer">${a.website}</a>` : "–"}</dd>
            <dt>Preferences</dt><dd>${a.kit || "–"}</dd>
            <dt>Customer since</dt><dd>${ukDate((a.createdAt || "").slice(0, 10))}</dd>
            ${a.notes ? html`<dt>Notes</dt><dd style="white-space:pre-line">${a.notes}</dd>` : ""}
          </dl></div>
        </section>

        <section class="panel" aria-labelledby="con-h">
          <div class="panel-head"><h2 class="panel-title" id="con-h">People <span class="n">${contacts.length}</span></h2>
            <button type="button" class="btn sm ghost" data-act="contact">${icon("plus", "sm")}Add</button></div>
          <div class="panel-body">
            ${contacts.length ? contacts.map((c) => html`<div class="contact">
              <span class="avatar lg" style="background:var(--ink-3)" aria-hidden="true">${(c.firstName[0] || "") + (c.lastName?.[0] || "")}</span>
              <div style="flex:1;min-width:0">
                <div class="name">${contactName(c)} ${c.primary ? html`<span class="star" title="Primary contact">${icon("star", "sm", "Primary contact")}</span>` : ""}</div>
                <div class="subtle" style="font-size:12.5px">${c.role || ""}</div>
                <div class="links">
                  ${c.phone ? html`<a href="tel:${c.phone.replace(/\s/g, "")}">${icon("phone", "sm")}${c.phone}</a>` : ""}
                  ${c.email ? html`<a href="mailto:${c.email}">${icon("mail", "sm")}Email</a>` : ""}
                </div>
              </div>
              <button type="button" class="btn sm icon ghost" data-edit-contact="${c.id}" aria-label="Edit ${contactName(c)}">${icon("edit", "sm")}</button>
            </div>`) : html`<p class="muted">No contacts yet. Add the travel manager or PA so bookings and invoices reach the right person.</p>`}
          </div>
        </section>

        <section class="panel" aria-labelledby="spend-h">
          <div class="panel-head"><h2 class="panel-title" id="spend-h">Monthly spend</h2></div>
          <div class="panel-body">${barChart(months, { height: 150, title: `Monthly spend for ${a.name}`, labelEvery: 2 })}</div>
        </section>
      </div>

      <section class="panel" aria-label="Account history">
        <div class="panel-head" style="padding-bottom:12px">
          <div class="tabs" role="tablist" aria-label="Account sections">
            ${[["activity", "Activity", acts.length], ["invoices", "Invoices", invoices.length], ["deals", "Deals", deals.length], ["tasks", "Tasks", tasks.filter((k) => !k.done).length]]
              .map(([k, label, n]) => html`<button type="button" role="tab" id="tab-${k}" aria-controls="panel-${k}" aria-selected="${tab === k}" data-tab="${k}">${label}<span class="n">${n}</span></button>`)}
          </div>
        </div>
        <div id="panel-${tab}" role="tabpanel" aria-labelledby="tab-${tab}">
          ${tab === "activity" ? activityTab(a, acts, t) : ""}
          ${tab === "invoices" ? invoicesTab(a, invoices, t) : ""}
          ${tab === "deals" ? dealsTab(a, deals, t) : ""}
          ${tab === "tasks" ? tasksTab(a, tasks, t) : ""}
        </div>
      </section>
    </div>`;

  el.addEventListener("click", (e) => {
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "edit") accountForm(a);
    if (act === "log") activityForm(a.id);
    if (act === "invoice") newInvoiceFor(a.id);
    if (act === "contact") contactForm({ accountId: a.id, primary: !contacts.length });
    if (act === "deal") dealForm({ accountId: a.id });
    if (act === "task") taskForm({ accountId: a.id });
    if (act === "more") openMenu(e.target.closest("[data-act]"), [
      { label: "New deal", icon: "pipeline", onClick: () => dealForm({ accountId: a.id }) },
      { label: "New task", icon: "tasks", onClick: () => taskForm({ accountId: a.id }) },
      { label: "Add contact", icon: "contacts", onClick: () => contactForm({ accountId: a.id }) },
      { label: "Download statement PDF", icon: "download", onClick: () => (window.GT_FILE_NOTE()) },
      { sep: true },
      { label: "Edit client", icon: "edit", onClick: () => accountForm(a) },
    ]);
    const tb = e.target.closest("[data-tab]");
    if (tb) { setQuery({ tab: tb.dataset.tab }); render(replace(el), { id }); document.getElementById(`tab-${tb.dataset.tab}`)?.focus(); }
    const ec = e.target.closest("[data-edit-contact]");
    if (ec) contactForm(S.byId[ec.dataset.editContact]);
    const ed = e.target.closest("[data-edit-deal]");
    if (ed) dealForm(S.byId[ed.dataset.editDeal]);
    const et = e.target.closest("[data-edit-task]");
    if (et) taskForm(S.byId[et.dataset.editTask]);
  });
  // Arrow keys move between tabs (WAI-ARIA tabs pattern)
  el.querySelector('[role="tablist"]').addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const tabs = [...el.querySelectorAll('[role="tab"]')];
    const i = tabs.indexOf(document.activeElement);
    tabs[(i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length]?.click();
  });
  el.addEventListener("submit", async (e) => {
    if (!e.target.matches("#composer")) return;
    e.preventDefault();
    const f = e.target;
    const summary = f.summary.value.trim();
    if (!summary) { f.summary.focus(); return; }
    const btn = f.querySelector("button[type=submit]");
    btn.classList.add("loading");
    try {
      await save("activities", { accountId: a.id, type: f.type.value, summary, userId: S.settings.currentUserId });
      toast("Logged");
    } catch (err) { errorToast(err); btn.classList.remove("loading"); }
  });
  el.addEventListener("change", async (e) => {
    const id2 = e.target.dataset?.done;
    if (!id2) return;
    try { sound("tick"); await patch("tasks", id2, { done: e.target.checked }); } catch (err) { errorToast(err); }
  });
}

/** Swap in a fresh container so old listeners don't pile up on re-render. */
function replace(el) {
  const fresh = el.cloneNode(false);
  el.replaceWith(fresh);
  return fresh;
}

function activityTab(a, acts, t) {
  return html`
    <form class="composer" id="composer" aria-label="Log activity">
      <label class="sr-only" for="c-type">Activity type</label>
      <select class="select" id="c-type" name="type">${S.enums.activityTypes.filter((x) => x !== "System" && x !== "Journey").map((x) => html`<option>${x}</option>`)}</select>
      <label class="sr-only" for="c-sum">What happened?</label>
      <textarea class="textarea" id="c-sum" name="summary" placeholder="What happened? e.g. Spoke to the PA, wants V-Class for the Leeds roadshow next week"></textarea>
      <button type="submit" class="btn primary">Log</button>
    </form>
    ${acts.length ? html`<ol class="timeline">${acts.map((x) => html`<li class="tl">
      <span class="tl-icon t-${x.type.toLowerCase()}">${icon(activityIcon(x.type), "sm")}</span>
      <div><div class="tl-sum">${x.summary}</div>
        <div class="tl-meta">${x.type} · ${relDay(x.date.slice(0, 10), t)}${timeOf(x.date) ? ` at ${timeOf(x.date)}` : ""}${x.type !== "System" && x.userId ? ` · ${person(x.userId).name}` : ""}</div></div>
    </li>`)}</ol>` : html`<div style="padding:16px">${empty("note", "No history yet", "Log calls, meetings and bookings here so the whole team knows the story.")}</div>`}`;
}

function invoicesTab(a, invoices, t) {
  if (!invoices.length) return html`<div style="padding:16px">${empty("invoices", "No invoices yet", "Raise the first one when their order goes out.", html`<button type="button" class="btn primary" data-act="invoice">${icon("plus", "sm")}New invoice</button>`)}</div>`;
  return html`<div style="padding:0 16px 16px"><div class="table-wrap"><table class="data"><caption class="sr-only">Invoices for ${a.name}</caption>
    <thead><tr><th scope="col">Invoice</th><th scope="col">Issued</th><th scope="col">Status</th><th scope="col" class="num">Total</th><th scope="col"><span class="sr-only">PDF</span></th></tr></thead>
    <tbody>${invoices.slice(0, 40).map((i) => html`<tr class="clickable" data-href="#/invoices/${i.id}" onclick="if(!event.target.closest('a'))location.hash=this.dataset.href">
      <td><a class="cell-main mono" href="#/invoices/${i.id}">${i.number}</a></td>
      <td>${ukDate(i.issueDate)}${i.displayStatus === "Overdue" ? html`<div class="cell-sub late">${daysBetween(i.dueDate, t)} days late</div>` : ""}</td>
      <td>${chip(i.displayStatus)}</td><td class="num">${money(i.totals.total)}</td>
      <td class="actions-cell"><a class="btn sm icon ghost" href="/api/invoices/${i.id}/pdf?download=1" aria-label="Download ${i.number} as PDF">${icon("download", "sm")}</a></td>
    </tr>`)}</tbody></table></div>
    ${invoices.length > 40 ? html`<p class="subtle" style="margin-top:10px"><a href="#/invoices?account=${a.id}">See all ${invoices.length} invoices</a></p>` : ""}</div>`;
}

function dealsTab(a, deals, t) {
  return html`<div style="padding:0 16px 16px">
    <div style="display:flex;justify-content:flex-end;margin-bottom:10px"><button type="button" class="btn sm" data-act="deal">${icon("plus", "sm")}New deal</button></div>
    ${deals.length ? html`<ul class="list">${deals.map((d) => html`<li class="list-row">
      <div class="grow"><span class="title">${d.title}</span><span class="meta">${["Won", "Lost"].includes(d.stage) ? `Closed ${ukDate(d.closedAt || d.expectedClose)}` : `Expected ${ukDate(d.expectedClose)}`}${d.lostReason ? ` · ${d.lostReason}` : ""}</span></div>
      ${chip(d.stage)}<span class="amount">${money0(d.value)}</span>
      <button type="button" class="btn sm icon ghost" data-edit-deal="${d.id}" aria-label="Edit deal ${d.title}">${icon("edit", "sm")}</button></li>`)}</ul>`
      : empty("pipeline", "No deals", "Track a contract, a proposal or a one-off event as a deal.")}
  </div>`;
}

function tasksTab(a, tasks, t) {
  return html`<div style="padding:0 16px 16px">
    <div style="display:flex;justify-content:flex-end;margin-bottom:10px"><button type="button" class="btn sm" data-act="task">${icon("plus", "sm")}New task</button></div>
    ${tasks.length ? html`<ul class="list">${tasks.map((k) => html`<li class="list-row task-li ${k.done ? "done" : ""}">
      <label class="check"><input type="checkbox" data-done="${k.id}" ${k.done ? "checked" : ""} aria-label="Mark “${k.title}” ${k.done ? "not done" : "done"}"></label>
      <div class="grow"><span class="title" style="${k.done ? "text-decoration:line-through;color:var(--ink-3)" : ""}">${k.title}</span>
        <span class="meta">${k.type} · ${!k.done && k.due < t ? html`<span class="late">due ${relDay(k.due, t)}</span>` : `due ${relDay(k.due, t)}`}</span></div>
      ${who(k.assigneeId)}
      <button type="button" class="btn sm icon ghost" data-edit-task="${k.id}" aria-label="Edit task ${k.title}">${icon("edit", "sm")}</button></li>`)}</ul>`
      : empty("tasks", "No tasks", "Add a follow-up so nothing slips.")}
  </div>`;
}

export const newAction = (params) => newInvoiceFor(params?.id);
export { accountName };
