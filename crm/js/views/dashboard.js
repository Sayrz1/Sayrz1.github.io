import { S, me, accountName, patch } from "../store.js";
import { html, money, money0, moneyShort, longDate, monthLabel, daysBetween, plural, sum, relDay, shortDate, timeOf, iso, parseDate, addDays, initials } from "../util.js";
import { icon, activityIcon } from "../icons.js";
import { chip, who, empty, toast, errorToast, announce } from "../ui.js";
import { barChart, ageingBar } from "../charts.js";
import { activityForm, taskForm, newInvoiceFor } from "../forms.js";
import { getPrefs, setPref, sound } from "../prefs.js";
import { routeLine, serviceChip, lineBadge, networkStatus, SERVICE } from "../network.js";

export const title = "Today";

export function render(el) {
  const t = S.today;
  const issued = S.invoices.filter((i) => i.status !== "Void" && i.status !== "Draft");
  const overdue = S.invoices.filter((i) => i.displayStatus === "Overdue").sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const outstanding = sum(S.invoices.filter((i) => ["Sent", "Overdue"].includes(i.displayStatus)), (i) => i.totals.total);
  const overdueTotal = sum(overdue, (i) => i.totals.total);
  const overdueAccounts = new Set(overdue.map((i) => i.accountId)).size;

  const month = t.slice(0, 7);
  const prev = iso(new Date(parseDate(t).getFullYear(), parseDate(t).getMonth() - 1, 1)).slice(0, 7);
  const dayOfMonth = +t.slice(8, 10);
  const mtd = sum(issued.filter((i) => i.issueDate.startsWith(month)), (i) => i.totals.net);
  const prevSame = sum(issued.filter((i) => i.issueDate.startsWith(prev) && +i.issueDate.slice(8, 10) <= dayOfMonth), (i) => i.totals.net);
  const delta = prevSame ? Math.round(((mtd - prevSame) / prevSame) * 100) : null;

  const open = S.deals.filter((d) => !["Won", "Lost"].includes(d.stage));
  const weighted = sum(open, (d) => (d.value * d.probability) / 100);
  const active = S.accounts.filter((a) => a.status === "Active" || a.status === "At risk");

  const radar = active
    .map((a) => ({ a, s: S.accStats[a.id] }))
    .filter(({ s }) => s.health === "due" || s.health === "late")
    .sort((x, y) => y.s.daysSince / Math.max(14, y.a.reorderDays) - x.s.daysSince / Math.max(14, x.a.reorderDays));

  // Clients sorted by how overdue their next booking is
  const order = { late: 0, due: 1, ok: 2, none: 3 };
  const board = active
    .map((a) => ({ a, s: S.accStats[a.id] }))
    .sort((x, y) => order[x.s.health] - order[y.s.health]
      || (y.s.daysSince / Math.max(14, y.a.reorderDays || 14)) - (x.s.daysSince / Math.max(14, x.a.reorderDays || 14)));
  const net = networkStatus();

  const myId = S.settings.currentUserId;
  const dueTasks = S.tasks.filter((k) => !k.done && k.due && k.due <= t).sort((a, b) => a.due.localeCompare(b.due));
  const myDue = dueTasks.filter((k) => k.assigneeId === myId);

  // Coming up: expected bookings, payments and tasks in the next 7 days, overdue first. Each row is something to act on.
  const soon = addDays(t, 7);
  const deps = [];
  for (const a of active) {
    const st = S.accStats[a.id];
    if (!st?.lastOrder || !a.reorderDays) continue;
    const next = addDays(st.lastOrder, Math.max(14, a.reorderDays));
    const late = st.health === "due" || st.health === "late";
    if (late || next <= soon) deps.push({ date: late && next > t ? t : next, dest: a.name, via: "Booking", href: `#/accounts/${a.id}`,
      late: late ? daysBetween(next, t) : 0, tone: st.health === "late" ? "bad" : late ? "warn" : "ok" });
  }
  for (const i of S.invoices) {
    if (i.displayStatus !== "Sent" || i.dueDate > soon) continue;
    deps.push({ date: i.dueDate, dest: accountName(i.accountId), via: `Payment ${i.number}`, href: `#/invoices/${i.id}`, late: 0, tone: "ok" });
  }
  for (const k of S.tasks) {
    if (k.done || !k.due || k.due > addDays(t, 3)) continue;
    deps.push({ date: k.due, dest: k.accountId ? accountName(k.accountId) : "Office", via: k.title, href: k.accountId ? `#/accounts/${k.accountId}` : "#/tasks",
      late: k.due < t ? daysBetween(k.due, t) : 0, tone: k.due < t ? "warn" : "ok" });
  }
  deps.sort((x, y) => (y.late > 0) - (x.late > 0) || x.date.localeCompare(y.date) || y.late - x.late);
  const depDay = (d, late) => late ? `${late}d late` : d === t ? "Today" : d === addDays(t, 1) ? "Tomorrow" : new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric" }).format(parseDate(d));
  const depChip = (d) => html`<span class="chip" style="font-size:12px">${d.via === "Booking" ? "Follow-up" : d.via.startsWith("Payment") ? "Payment" : "Task"}</span>`;

  // Task panel: mine or the whole team's (remembered per device)
  const scope = getPrefs().ticketScope || "mine";
  const ticketTasks = scope === "mine" ? myDue : dueTasks;
  const myDeals = open.filter((d) => d.ownerId === myId && d.expectedClose <= addDays(t, 14)).sort((a, b) => a.expectedClose.localeCompare(b.expectedClose));

  // 12-month revenue (net, by issue month)
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(parseDate(t).getFullYear(), parseDate(t).getMonth() - i, 1);
    const key = iso(d).slice(0, 7);
    const v = sum(issued.filter((x) => x.issueDate.startsWith(key)), (x) => x.totals.net);
    months.push({ key, label: monthLabel(key + "-01"), value: v, hl: key === month,
      tip: `${monthLabel(key + "-01")} ${key.slice(0, 4)}: <b>${money0(v)}</b> net${key === month ? " (so far)" : ""}` });
  }

  const buckets = [0, 0, 0, 0, 0];
  for (const i of S.invoices) {
    if (!["Sent", "Overdue"].includes(i.displayStatus)) continue;
    const late = daysBetween(i.dueDate, t);
    buckets[late <= 0 ? 0 : late <= 30 ? 1 : late <= 60 ? 2 : late <= 90 ? 3 : 4] += i.totals.total;
  }
  const bucketLabels = ["Not yet due", "1–30 days late", "31–60", "61–90", "90+"];

  const hour = new Date().getHours();
  const greet = hour < 5 || hour >= 18 ? "Good evening" : hour < 12 ? "Good morning" : "Good afternoon";
  const firstName = me().name.split(" ")[0];

  // The brief: one sentence that says what matters today, each clause a link to act on it
  const clauses = [];
  const tomorrowIso = addDays(S.today, 1);
  const needDriver = S.jobs.filter((j) => j.status === "Booked" && !j.chauffeurId && (j.date === S.today || j.date === tomorrowIso));
  if (needDriver.length) clauses.push(html`<a class="hot" href="#/dispatch${needDriver.some((j) => j.date === S.today) ? "" : `?date=${tomorrowIso}`}">${plural(needDriver.length, "journey")}</a> today or tomorrow ${needDriver.length === 1 ? "needs" : "need"} a chauffeur`);
  if (overdue.length) clauses.push(html`<a class="hot" href="#/invoices?status=Overdue">${money0(overdueTotal)} is overdue</a> across ${plural(overdueAccounts, "client")}`);
  if (radar.length) clauses.push(html`<a href="#/accounts?health=due">${plural(radar.length, "client")}</a> ${radar.length === 1 ? "has" : "have"} gone quiet`);
  if (myDue.length) clauses.push(html`<a href="#/tasks?who=me">${plural(myDue.length, "task")}</a> ${myDue.length === 1 ? "needs" : "need"} you today`);
  const brief = clauses.length
    ? html`${clauses.map((c, i) => html`${i === 0 ? "" : i === clauses.length - 1 ? ", and " : ", "}${c}`)}.`
    : html`Every journey has a chauffeur, nothing is overdue and every client is booking as usual.`;

  const welcome = !getPrefs().welcomed ? html`
    <section class="welcome" aria-labelledby="welcome-title">
      <div>
        <h2 id="welcome-title">Welcome to Greythorn CRM, ${firstName}.</h2>
        <p style="color:var(--side-ink-2);font-size:13.5px">It's loaded with demo data for our clients. Three things to try first:</p>
        <ol>
          <li><b>Press Ctrl K</b> (⌘K on Mac) to jump to any client, invoice or action.</li>
          <li><b>Open an overdue invoice</b> and download it as a PDF, or send the customer a statement.</li>
          <li><b>Drag a deal</b> across the Pipeline, or use its “Move to” menu with the keyboard.</li>
        </ol>
        <p style="color:var(--side-ink-2);font-size:13px;margin-top:10px">Bigger text, high contrast and a dyslexia-friendly font are under the ${icon("access", "sm")} button at the foot of the menu, or press Alt A.</p>
      </div>
      <button type="button" class="btn sm" data-dismiss-welcome>Got it</button>
    </section>` : "";

  // Needs attention: one list, three tabs, so the page never shows everything at once
  const tab = getPrefs().attnTab || "week";
  const lateAccounts = radar;
  const tabs = [
    { id: "week", label: "This week", short: "Week", n: deps.length },
    { id: "invoices", label: "Overdue invoices", short: "Overdue", n: overdue.length },
    { id: "reorders", label: "Gone quiet", short: "Quiet", n: lateAccounts.length },
  ];
  const attn = tab === "invoices"
    ? (overdue.length ? html`<ul class="list">${overdue.slice(0, 6).map((i) => html`
        <li class="list-row">
          <div class="grow"><a class="title" href="#/invoices/${i.id}">${accountName(i.accountId)}</a>
            <span class="meta"><span class="mono">${i.number}</span> · <span class="late">${daysBetween(i.dueDate, t)} days late</span></span></div>
          <span class="amount">${money(i.totals.total)}</span>
          <a class="btn sm icon ghost" href="/api/accounts/${i.accountId}/statement.pdf?download=1" aria-label="Download statement for ${accountName(i.accountId)}" title="Statement PDF">${icon("file", "sm")}</a>
          <button type="button" class="btn sm" data-paid="${i.id}">${icon("paid", "sm")}Paid</button>
        </li>`)}</ul>
        ${overdue.length > 6 ? html`<a class="panel-link more" href="#/invoices?status=Overdue">All ${overdue.length} overdue invoices ${icon("right", "sm")}</a>` : ""}`
      : empty("paid", "Nothing overdue", "Every invoice is paid or not yet due."))
    : tab === "reorders"
    ? (lateAccounts.length ? html`<ul class="list">${lateAccounts.slice(0, 6).map(({ a, s: st }) => html`
        <li class="list-row">
          <div class="grow"><a class="title" href="#/accounts/${a.id}">${a.name}</a>
            <span class="meta">${a.type} · last booking ${st.daysSince} days ago, usually every ${Math.max(14, a.reorderDays)}</span></div>
          ${serviceChip(st.health)}
          <button type="button" class="btn sm" data-log="${a.id}">${icon("phone", "sm")}Log call</button>
        </li>`)}</ul>
        <a class="panel-link more" href="#/accounts?health=due">Open in Clients ${icon("right", "sm")}</a>`
      : empty("accounts", "Everyone's booking", "No client has gone quiet."))
    : (deps.length ? html`<ul class="agenda-list">${deps.slice(0, 6).map((d) => html`
        <li><a href="${d.href}">
          <span class="ag-when ${d.late ? "late" : ""}">${depDay(d.date, d.late)}</span>
          <span class="ag-who">${d.dest}</span>
          <span class="ag-what">${d.via === "Booking" ? (d.late ? "Gone quiet: give them a call" : "Usually books around now") : d.via}</span>
          <span class="ag-st">${depChip(d)}</span></a></li>`)}</ul>
        ${deps.length > 6 ? html`<p class="subtle more">+${deps.length - 6} more this week</p>` : ""}`
      : empty("tasks", "Nothing due this week", "Expected bookings, payments and tasks for the next 7 days appear here."));

  el.innerHTML = html`
    ${welcome}
    <header class="dash-head">
      <h1 class="page-title" id="brief">${greet}, ${firstName}</h1>
      <p class="dash-sum">${brief}</p>
    </header>

    <section class="ledger" aria-label="Key figures">
      <a class="ledger-link" href="#/reports"><div class="k">Invoiced this month</div><div class="v">${money0(mtd)}</div>
        <div class="d">${delta == null ? "net of VAT" : html`<span class="${delta >= 0 ? "delta-up" : "delta-down"}">${delta >= 0 ? "▲" : "▼"} ${Math.abs(delta)}%</span> vs same point last month`}</div></a>
      <a class="ledger-link" href="#/invoices?status=open"><div class="k">Owed to us</div><div class="v">${money0(outstanding)}</div>
        <div class="d">${overdue.length ? html`<span class="late">${money0(overdueTotal)} overdue</span>` : "nothing overdue"}</div></a>
      <a class="ledger-link" href="#/pipeline"><div class="k">Weighted pipeline</div><div class="v">${money0(weighted)}</div>
        <div class="d">${plural(open.length, "open deal")}</div></a>
      <a class="ledger-link" href="#/accounts?status=Active"><div class="k">Active clients</div><div class="v">${active.length}</div>
        <div class="d">${net.late + net.due ? html`<span class="late">${net.late + net.due} gone quiet or due</span>` : "all on schedule"}</div></a>
    </section>

    <div class="dash-grid">
      <section class="panel c-7" aria-labelledby="attn-h">
        <div class="panel-head"><h2 class="panel-title" id="attn-h">Needs attention</h2></div>
        <div class="panel-tabs"><div class="tabs" role="tablist" aria-label="Needs attention">
          ${tabs.map((x) => html`<button type="button" role="tab" data-tab="${x.id}" aria-selected="${tab === x.id}" aria-label="${x.label}, ${x.n}"><span class="t-long">${x.label}</span><span class="t-short" aria-hidden="true">${x.short}</span> <span class="n">${x.n}</span></button>`)}
        </div></div>
        <div class="panel-body" role="tabpanel" aria-labelledby="attn-h">${attn}</div>
      </section>

      <section class="panel c-5" aria-labelledby="tasks-h">
        <div class="panel-head"><h2 class="panel-title" id="tasks-h">${scope === "mine" ? "My tasks" : "Team tasks"} <span class="n">${ticketTasks.length}</span></h2>
          <div class="head-tools">
            <div class="seg" role="group" aria-label="Whose tasks">
              <button type="button" data-scope="mine" aria-pressed="${scope === "mine"}">Mine</button>
              <button type="button" data-scope="team" aria-pressed="${scope === "team"}">Team</button>
            </div>
            <button type="button" class="btn sm icon" data-new-task aria-label="New task" title="New task">${icon("plus", "sm")}</button>
          </div>
        </div>
        <div class="panel-body">
          ${ticketTasks.length ? html`<ul class="list">${ticketTasks.slice(0, 6).map((k) => html`
            <li class="list-row">
              <label class="check"><input type="checkbox" data-done="${k.id}" aria-label="Mark “${k.title}” done"></label>
              <div class="grow"><span class="title">${k.title}</span>
                <span class="meta">${k.due < t ? html`<span class="late">${relDay(k.due, t)}</span>` : "Today"}${k.accountId ? html` · <a href="#/accounts/${k.accountId}">${accountName(k.accountId)}</a>` : ""}</span></div>
              ${scope === "team" ? who(k.assigneeId) : ""}
            </li>`)}</ul>
            ${ticketTasks.length > 6 ? html`<a class="panel-link more" href="#/tasks${scope === "mine" ? "?who=me" : ""}">See all ${ticketTasks.length} ${icon("right", "sm")}</a>` : ""}`
          : empty("tasks", "All clear", scope === "mine" ? "Nothing of yours is due today." : "No tasks due today across the team.")}
        </div>
      </section>

      <section class="panel c-7" aria-labelledby="rev-h">
        <div class="panel-head"><h2 class="panel-title" id="rev-h">Invoiced per month <span class="n">net, 12 months</span></h2>
          <a class="panel-link" href="#/reports">Reports ${icon("right", "sm")}</a></div>
        <div class="panel-body">${barChart(months, { title: "Net invoiced per month, last 12 months" })}</div>
      </section>

      <section class="panel c-5" aria-labelledby="pipe-h">
        <div class="panel-head"><h2 class="panel-title" id="pipe-h">Deals closing soon</h2><a class="panel-link" href="#/pipeline">Pipeline ${icon("right", "sm")}</a></div>
        <div class="panel-body">
          ${open.length ? html`<ul class="list">${[...open].sort((a, b) => a.expectedClose.localeCompare(b.expectedClose)).slice(0, 5).map((d) => html`
            <li class="list-row"><div class="grow"><span class="title">${d.title}</span>
              <span class="meta"><a href="#/accounts/${d.accountId}">${accountName(d.accountId)}</a> · ${d.expectedClose < t ? html`<span class="late">was due ${relDay(d.expectedClose, t)}</span>` : `closes ${shortDate(d.expectedClose)}`}</span></div>
              <span class="amount">${moneyShort(d.value)}</span></li>`)}</ul>`
          : empty("pipeline", "No open deals", "Start one from any client page.")}
        </div>
      </section>
    </div>`;

  el.querySelector("[data-dismiss-welcome]")?.addEventListener("click", (e) => {
    setPref("welcomed", true);
    e.target.closest(".welcome").remove();
    el.querySelector("#brief").focus?.();
  });
  el.querySelector("[data-new-task]").addEventListener("click", () => taskForm());
  el.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => {
    setPref("attnTab", b.dataset.tab);
    render(el);
    el.querySelector(`[data-tab="${b.dataset.tab}"]`)?.focus();
  }));
  el.querySelectorAll("[data-scope]").forEach((b) => b.addEventListener("click", () => {
    if (b.getAttribute("aria-pressed") === "true") return;
    setPref("ticketScope", b.dataset.scope);
    render(el);
    el.querySelector(`[data-scope="${b.dataset.scope}"]`)?.focus();
  }));

  el.addEventListener("change", async (e) => {
    const id = e.target.dataset?.done;
    if (!id) return;
    try {
      sound("tick");
      await patch("tasks", id, { done: true });
      toast("Task done", { undo: () => patch("tasks", id, { done: false }) });
    } catch (err) { errorToast(err); }
  });
  el.addEventListener("click", async (e) => {
    const paid = e.target.closest("[data-paid]");
    if (paid) {
      paid.classList.add("loading");
      try {
        const inv = S.byId[paid.dataset.paid];
        await patch("invoices", inv.id, { status: "Paid" });
        sound("paid");
        toast(`${inv.number} marked paid`, { undo: () => patch("invoices", inv.id, { status: "Sent" }) });
        announce(`${inv.number} marked as paid.`);
      } catch (err) { errorToast(err); paid.classList.remove("loading"); }
    }
    const log = e.target.closest("[data-log]");
    if (log) activityForm(log.dataset.log);
  });
}

export const newAction = () => newInvoiceFor();
