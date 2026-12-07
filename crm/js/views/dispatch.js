// Dispatch: the day's journeys on a chauffeur timeline, a "needs a chauffeur" tray, a list view,
// completed journeys waiting to be invoiced, and the fleet (chauffeurs and vehicles).
import { S, api, mutate, patch } from "../store.js";
import { html, raw, addDays, longDate, shortDate, money, money0, plural, sum, initials, $$ } from "../util.js";
import { icon } from "../icons.js";
import { openDrawer, closeDrawer, openMenu, toast, errorToast, empty, chip } from "../ui.js";
import { getQuery, setQuery } from "../router.js";
import {
  mins, endOf, isLive, nowMins, jobState, STATE_CLS, NEXT_STATUS, NEXT_LABEL, jobsOn, clashes, problems, suggestions,
  assign, advance, jobForm, chauffeurForm, vehicleForm,
  availability, offRota, rotaForm, mondayOf, weekday, patternText, DAY_NAMES,
} from "../jobs.js";

export const title = "Dispatch";

const START = 5 * 60, END = 24 * 60, SPAN = END - START;
const pos = (m) => ((Math.max(START, Math.min(END, m)) - START) / SPAN) * 100;
const short = (place) => place.replace(/^Manchester Airport /, "MAN ").replace(/, Manchester.*$/, "").replace(/, [A-Z]{1,2}\d[\dA-Z]? ?\d[A-Z]{2}$/, "").split(",")[0];
const chauffeurBadge = (c) => html`<span class="avatar" style="background:${c.colour || "#59665F"}" aria-hidden="true">${initials(c.name)}</span>`;
const stateChip = (j) => html`<span class="jstate s-${STATE_CLS[jobState(j)] || "plain"}">${jobState(j)}</span>`;

export function render(el) {
  const q = getQuery();
  const date = q.date || S.today;
  const narrow = innerWidth < 760;
  const tab = q.view || (narrow ? "list" : "board");
  const isToday = date === S.today;
  const day = jobsOn(date).sort((a, b) => mins(a.time) - mins(b.time));
  const live = day.filter(isLive);
  const open = live.filter((j) => j.status === "Booked" && !j.chauffeurId);
  const onRoad = live.filter((j) => j.status === "On the way" || j.status === "On board");
  const done = live.filter((j) => j.status === "Completed");
  const clash = clashes(date);
  const off = offRota(date);
  const toInvoice = S.jobs.filter((j) => j.status === "Completed" && !j.invoiceId);
  const nowM = nowMins();
  const nextOpen = open.find((j) => !isToday || mins(j.time) >= nowM) || open[0];

  const dayName = isToday ? "Today" : date === addDays(S.today, 1) ? "Tomorrow" : date === addDays(S.today, -1) ? "Yesterday" : "";
  const sub = live.length
    ? html`${plural(live.length, "journey")}${open.length ? html`, <strong class="warn-t">${open.length} still need${open.length === 1 ? "s" : ""} a chauffeur</strong>` : ", all allocated"}.`
    : "No journeys booked.";

  const tabs = [
    { id: "board", label: "Board", icon: "columns" },
    { id: "list", label: "List", icon: "list" },
    { id: "invoice", label: "To invoice", n: toInvoice.length, icon: "invoices" },
    { id: "rota", label: "Rota", icon: "calendar" },
    { id: "fleet", label: "Fleet", icon: "car" },
  ];

  el.innerHTML = html`
    <div class="page-head">
      <div><h1 class="page-title">Dispatch</h1><p class="page-sub">${dayName ? html`<b>${dayName}</b>, ` : ""}${longDate(date)}. ${sub}</p></div>
      <div class="actions">
        <div class="day-nav" role="group" aria-label="Choose day">
          <button type="button" class="btn icon" data-day="-1" aria-label="Previous day">${icon("left", "sm")}</button>
          <button type="button" class="btn" data-day="0" ${isToday ? raw("disabled") : ""}>Today</button>
          <button type="button" class="btn icon" data-day="1" aria-label="Next day">${icon("right", "sm")}</button>
          <input type="date" class="input" id="d-date" value="${date}" aria-label="Go to date">
        </div>
        <button type="button" class="btn primary" data-new>${icon("plus", "sm")}New journey</button>
      </div>
    </div>

    <section class="ledger" aria-label="Day summary">
      <div><div class="k">Journeys</div><div class="v">${live.length}</div><div class="d">${done.length} completed${day.length - live.length ? `, ${day.length - live.length} cancelled` : ""}</div></div>
      <div><div class="k">Need a chauffeur</div><div class="v ${open.length ? "warn-t" : ""}">${open.length}</div><div class="d">${nextOpen ? `next at ${nextOpen.time}` : "everything is allocated"}</div></div>
      <div><div class="k">On the road${isToday ? " now" : ""}</div><div class="v">${onRoad.length}</div><div class="d">${onRoad.filter((j) => j.status === "On board").length} with passengers on board</div></div>
      <div><div class="k">To invoice</div><div class="v">${money0(sum(toInvoice, (j) => +j.price || 0))}</div><div class="d">${plural(toInvoice.length, "completed journey")}</div></div>
    </section>

    ${off.size ? html`<div class="banner" role="alert" style="margin-top:16px">${icon("alert")}<p><strong>Not on the rota.</strong> ${[...off].map(([id, why]) => `${S.byId[id].ref} at ${S.byId[id].time}: ${why}.`).join(" ")} Give ${off.size === 1 ? "it" : "them"} to someone on shift.</p></div>` : ""}
    ${clash.size ? html`<div class="banner bad" role="alert" style="margin-top:16px">${icon("alert")}<p><strong>Double-booked.</strong> ${clashText(date, clash)} Drag one of them to another chauffeur, or open it to change the time.</p></div>` : ""}

    <div class="toolbar" style="margin-top:20px">
      <div class="tabs" role="tablist" aria-label="Dispatch view">
        ${tabs.map((t) => html`<button type="button" role="tab" data-tab="${t.id}" aria-selected="${tab === t.id}">${icon(t.icon, "sm")}${t.label}${t.n ? html` <span class="n">${t.n}</span>` : ""}</button>`)}
      </div>
    </div>
    <div id="dsp-body">${
      tab === "board" ? board(date, day, open, clash, isToday, nowM, off)
      : tab === "rota" ? rotaTab(date)
      : tab === "list" ? list(day, clash)
      : tab === "invoice" ? invoiceTab(toInvoice)
      : fleet(date)}</div>`;

  wire(el, date);
}

function clashText(date, ids) {
  const byC = {};
  for (const j of jobsOn(date)) if (ids.has(j.id)) (byC[j.chauffeurId] ||= []).push(j);
  return Object.entries(byC).map(([cid, js]) => `${S.byId[cid]?.name || "A chauffeur"} has ${js.map((j) => `${j.ref} at ${j.time}`).join(" and ")} overlapping.`).join(" ");
}

// ---------------------------------------------------------------- board

function board(date, day, open, clash, isToday, nowM, off = new Map()) {
  const avail = Object.fromEntries(S.chauffeurs.map((c) => [c.id, availability(c, date)]));
  const isTodayRow = (c) => !avail[c.id].working;
  const rows = [...S.chauffeurs].sort((a, b) => (isTodayRow(a) - isTodayRow(b)) || (avail[a.id].start || "").localeCompare(avail[b.id].start || "") || a.name.localeCompare(b.name));
  const hours = [];
  for (let h = START / 60; h <= END / 60; h++) hours.push(h);
  const nowLine = isToday && nowM >= START && nowM <= END ? raw(`<span class="tl-now" style="left:${pos(nowM)}%" aria-hidden="true"></span>`) : "";

  return html`
    <section class="panel tray" aria-labelledby="tray-h" data-drop="">
      <div class="panel-head"><h2 class="panel-title" id="tray-h">Needs a chauffeur <span class="n">${open.length}</span></h2>
        <p class="subtle tray-hint">Drag a journey onto a chauffeur, or press Assign.</p></div>
      <div class="panel-body">${open.length ? html`<ul class="tray-list">${open.map(trayCard)}</ul>`
        : html`<p class="tray-empty">${icon("check", "sm")} Every journey on this day has a chauffeur.</p>`}</div>
    </section>

    <section class="panel dsp-tl" aria-label="Chauffeur timeline">
      <div class="tl-scroll">
        <div class="tl-grid">
          <div class="tl-head" aria-hidden="true">
            <div class="tl-who">Chauffeur</div>
            <div class="tl-track tl-hours">${hours.map((h) => raw(`<span style="left:${pos(h * 60)}%">${String(h % 24).padStart(2, "0")}</span>`))}</div>
          </div>
          ${rows.map((c) => {
            const v = S.byId[c.vehicleId];
            const js = day.filter((j) => j.chauffeurId === c.id && isLive(j));
            const away = isTodayRow(c);
            const booked = sum(js, (j) => +j.durationMins || 0);
            const lanes = [];
            const laneOf = {};
            for (const j of [...js].sort((a, b) => mins(a.time) - mins(b.time))) {
              let l = lanes.findIndex((end) => end <= mins(j.time));
              if (l < 0) { l = lanes.length; lanes.push(0); }
              lanes[l] = endOf(j);
              laneOf[j.id] = l;
            }
            return html`<div class="tl-row ${away ? "away" : ""}" data-drop="${c.id}" style="--lanes:${Math.max(1, lanes.length)}">
              <div class="tl-who">
                ${chauffeurBadge(c)}
                <div><b>${c.name}</b><span>${away ? `${avail[c.id].label}${avail[c.id].entry?.note ? ` · ${avail[c.id].entry.note}` : ""}` : `${avail[c.id].start}–${avail[c.id].end} · ${v ? v.reg : "no vehicle"}`}${!away && v?.status === "Off road" ? " · off road" : ""}</span></div>
                <span class="tl-load" title="${plural(js.length, "journey")}, ${Math.round(booked / 6) / 10} hours booked">${js.length || ""}</span>
              </div>
              <div class="tl-track">${nowLine}${hours.map((h) => raw(`<i style="left:${pos(h * 60)}%"></i>`))}${away ? "" : raw(`<span class="tl-off" style="left:0;width:${pos(mins(avail[c.id].start))}%"></span><span class="tl-off" style="left:${pos(mins(avail[c.id].end))}%;right:0"></span>`)}${js.map((j) => block(j, clash.has(j.id), laneOf[j.id], off.get(j.id)))}</div>
            </div>`;
          })}
        </div>
      </div>
      <p class="tl-key" aria-hidden="true">
        <span class="jstate s-plain">Allocated</span><span class="jstate s-info">On the way</span><span class="jstate s-live">On board</span><span class="jstate s-done">Completed</span><span class="jstate s-clash">Clash</span>
      </p>
    </section>`;
}

function block(j, clash, lane = 0, offWhy = "") {
  const s = mins(j.time), e = endOf(j);
  const client = S.byId[j.accountId]?.name || "Client";
  const label = `${j.ref}, ${j.time} to ${String(Math.floor(e / 60) % 24).padStart(2, "0")}:${String(e % 60).padStart(2, "0")}, ${client}, ${j.pickup} to ${j.dropoff}. ${jobState(j)}${clash ? ". Clashes with another journey" : ""}${offWhy ? `. Rota: ${offWhy}` : ""}`;
  return html`<button type="button" class="jb s-${STATE_CLS[jobState(j)] || "plain"} ${clash ? "clash" : offWhy ? "offrota" : ""}" style="left:${pos(s)}%;width:${Math.max(0.6, pos(e) - pos(s))}%;--lane:${lane}"
    data-job="${j.id}" draggable="${j.status === "Completed" ? "false" : "true"}" aria-label="${label}" title="${label}">
    ${clash || offWhy ? icon("alert", "sm") : ""}<b>${j.time}</b> <span>${client}</span><small>${short(j.pickup)} → ${short(j.dropoff)}</small>
  </button>`;
}

function trayCard(j) {
  const client = S.byId[j.accountId]?.name || "Client";
  return html`<li class="tray-card" draggable="true" data-job="${j.id}">
    <div class="tc-time"><b>${j.time}</b><span>${j.durationMins} min</span></div>
    <div class="tc-main">
      <button type="button" class="tc-open" data-open="${j.id}">${client}</button>
      <span>${short(j.pickup)} → ${short(j.dropoff)}</span>
      <span class="tc-meta">${j.vehicleClass} · ${plural(+j.pax || 1, "passenger")}${j.flight ? ` · ${j.flight}` : ""}</span>
    </div>
    <button type="button" class="btn sm" data-assign="${j.id}" aria-haspopup="menu">Assign ${icon("down", "sm")}</button>
  </li>`;
}

// ---------------------------------------------------------------- list

function list(day, clash) {
  if (!day.length) return html`<div class="panel">${empty("calendar", "No journeys on this day", "Book one with New journey, or pick another day.")}</div>`;
  return html`<div class="table-wrap"><table class="data jobs-table">
    <caption class="sr-only">Journeys on this day</caption>
    <thead><tr><th scope="col">Time</th><th scope="col">Client and passenger</th><th scope="col">Route</th><th scope="col">Chauffeur</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Next step</span></th></tr></thead>
    <tbody>${day.map((j) => {
      const c = S.byId[j.chauffeurId];
      return html`<tr class="clickable ${isLive(j) ? "" : "muted"}" data-open="${j.id}">
        <td class="nowrap"><b class="mono">${j.time}</b><div class="subtle">${j.ref}</div></td>
        <td><b>${S.byId[j.accountId]?.name || ""}</b><div class="subtle">${j.passenger || ""}${j.pax > 1 ? ` · ${j.pax} passengers` : ""}</div></td>
        <td>${short(j.pickup)} → ${short(j.dropoff)}<div class="subtle">${j.vehicleClass}${j.flight ? ` · ${j.flight}` : ""}</div></td>
        <td>${c ? html`<span class="who">${chauffeurBadge(c)}<span>${c.name}</span></span>` : isLive(j) ? html`<button type="button" class="btn sm" data-assign="${j.id}" aria-haspopup="menu">Assign ${icon("down", "sm")}</button>` : "–"}
          ${clash.has(j.id) ? html`<div class="bad-t" style="font-size:12.5px;font-weight:700">${icon("alert", "sm")} Clash</div>` : ""}</td>
        <td>${stateChip(j)}</td>
        <td class="num">${NEXT_STATUS[j.status] && j.chauffeurId ? html`<button type="button" class="btn sm" data-advance="${j.id}">${NEXT_LABEL[j.status]}</button>` : ""}</td>
      </tr>`;
    })}</tbody></table></div>`;
}

// ---------------------------------------------------------------- to invoice

function invoiceTab(jobs) {
  if (!jobs.length) return html`<div class="panel">${empty("invoices", "Nothing waiting to be invoiced", "Completed journeys appear here until they're on an invoice.")}</div>`;
  const groups = {};
  for (const j of jobs) (groups[j.accountId] ||= []).push(j);
  const rows = Object.entries(groups).map(([aid, js]) => ({ aid, js: js.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)), total: sum(js, (j) => +j.price || 0) }))
    .sort((a, b) => b.total - a.total);
  return html`<div class="panel"><div class="panel-head"><h2 class="panel-title">Completed, not yet invoiced</h2>
      <p class="subtle">One draft invoice per client, with a line for each journey. You can check it before sending.</p></div>
    <div class="panel-body"><ul class="inv-groups">${rows.map((r) => html`<li>
      <div><a href="#/accounts/${r.aid}"><b>${S.byId[r.aid]?.name || "Client"}</b></a>
        <div class="subtle">${plural(r.js.length, "journey")}, ${shortDate(r.js[0].date)}${r.js.length > 1 && r.js.at(-1).date !== r.js[0].date ? ` to ${shortDate(r.js.at(-1).date)}` : ""}</div></div>
      <div class="num"><b>${money(r.total)}</b><div class="subtle">net of VAT</div></div>
      <button type="button" class="btn" data-invoice="${r.aid}">${icon("file", "sm")}Create draft invoice</button>
    </li>`)}</ul></div></div>`;
}

// ---------------------------------------------------------------- rota

function rotaTab(date) {
  const mon = mondayOf(date);
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const dayHead = (d) => {
    const dt = new Date(d + "T12:00:00Z");
    return `${DAY_NAMES[weekday(d) - 1]} ${dt.getUTCDate()}`;
  };
  const cover = days.map((d) => {
    const js = jobsOn(d).filter(isLive);
    return { on: S.chauffeurs.filter((c) => availability(c, d).working).length, jobs: js.length, open: js.filter((j) => j.status === "Booked" && !j.chauffeurId).length };
  });
  return html`<div class="panel">
    <div class="panel-head">
      <h2 class="panel-title">Week of ${shortDate(mon)}</h2>
      <div class="head-tools">
        <button type="button" class="btn sm icon" data-week="-1" aria-label="Previous week">${icon("left", "sm")}</button>
        <button type="button" class="btn sm icon" data-week="1" aria-label="Next week">${icon("right", "sm")}</button>
      </div>
    </div>
    <p class="subtle rota-help">Click a day to book a holiday, a day off, sickness or an extra shift. Usual weeks are set per chauffeur on the Fleet tab.</p>
    <div class="table-wrap flush"><table class="data rota">
      <caption class="sr-only">Chauffeur rota for the week of ${shortDate(mon)}</caption>
      <thead><tr><th scope="col">Chauffeur</th>${days.map((d) => html`<th scope="col" class="${d === S.today ? "is-today" : ""}">${dayHead(d)}</th>`)}</tr></thead>
      <tbody>${S.chauffeurs.map((c) => html`<tr>
        <th scope="row"><span class="who">${chauffeurBadge(c)}<span><b>${c.name}</b><div class="subtle">${patternText(c.workDays)}</div></span></span></th>
        ${days.map((d) => {
          const av = availability(c, d);
          const n = jobsOn(d).filter((j) => j.chauffeurId === c.id && isLive(j)).length;
          const cls = av.working ? (av.usual ? "work" : "extra") : av.label === "Rest day" ? "rest" : av.label === "Sick" ? "sick" : "away";
          const text = av.working ? `${av.start}–${av.end}` : av.label;
          const label = `${c.name}, ${dayHead(d)}: ${av.working ? `working ${av.start} to ${av.end}` : av.label.toLowerCase()}${av.entry?.note ? `, ${av.entry.note}` : ""}${n ? `, ${plural(n, "journey")}` : ""}. Change`;
          return html`<td class="${d === S.today ? "is-today" : ""}"><button type="button" class="rota-cell r-${cls} ${!av.working && n ? "r-conflict" : ""}" data-rota="${c.id}|${d}" aria-label="${label}" title="${av.entry?.note || ""}">
            <span>${text}</span>${n ? html`<small>${!av.working ? html`${icon("alert", "sm")}` : ""}${plural(n, "journey")}</small>` : av.entry?.note ? html`<small>${av.entry.note}</small>` : ""}
          </button></td>`;
        })}
      </tr>`)}</tbody>
      <tfoot><tr><th scope="row">Cover</th>${cover.map((x) => html`<td class="rota-cover"><b>${x.on} on</b><span>${plural(x.jobs, "journey")}</span>${x.open ? html`<span class="warn-t">${x.open} need a chauffeur</span>` : ""}</td>`)}</tr></tfoot>
    </table></div>
    <p class="tl-key" aria-hidden="true"><span class="rota-cell r-work"><span>Usual shift</span></span><span class="rota-cell r-extra"><span>Changed shift</span></span><span class="rota-cell r-rest"><span>Rest day</span></span><span class="rota-cell r-away"><span>Holiday or day off</span></span><span class="rota-cell r-sick"><span>Sick</span></span></p>
  </div>`;
}

// ---------------------------------------------------------------- fleet

function fleet(date) {
  const t = S.today;
  return html`<div class="dash-grid" style="margin-top:0">
    <section class="panel c-7" aria-labelledby="ch-h">
      <div class="panel-head"><h2 class="panel-title" id="ch-h">Chauffeurs <span class="n">${S.chauffeurs.length}</span></h2>
        <button type="button" class="btn sm" data-new-chauffeur>${icon("plus", "sm")}Add chauffeur</button></div>
      <div class="table-wrap flush"><table class="data"><thead><tr><th scope="col">Name</th><th scope="col">Today</th><th scope="col">Usual week</th><th scope="col">Usual vehicle</th><th scope="col" class="num">Journeys</th></tr></thead>
        <tbody>${S.chauffeurs.map((c) => {
          const v = S.byId[c.vehicleId];
          const n = jobsOn(date).filter((j) => j.chauffeurId === c.id && isLive(j)).length;
          return html`<tr class="clickable" data-chauffeur="${c.id}"><td><span class="who">${chauffeurBadge(c)}<span><b>${c.name}</b><div class="subtle">${c.phone || ""}${c.licences ? ` · ${c.licences}` : ""}</div></span></span></td>
            <td>${(() => { const av = availability(c, S.today); return av.working ? html`<span class="mono">${av.start}–${av.end}</span>` : chip(av.label); })()}</td>
            <td class="subtle">${patternText(c.workDays)}<div>${c.shiftStart}–${c.shiftEnd}</div></td>
            <td>${v ? html`<span class="mono">${v.reg}</span> <span class="subtle">${v.model}</span>` : "–"}</td>
            <td class="num">${n}</td></tr>`;
        })}</tbody></table></div>
    </section>
    <section class="panel c-5" aria-labelledby="vh-h">
      <div class="panel-head"><h2 class="panel-title" id="vh-h">Vehicles <span class="n">${S.vehicles.length}</span></h2>
        <button type="button" class="btn sm" data-new-vehicle>${icon("plus", "sm")}Add vehicle</button></div>
      <div class="table-wrap flush"><table class="data"><thead><tr><th scope="col">Vehicle</th><th scope="col">Status</th><th scope="col">MOT</th></tr></thead>
        <tbody>${S.vehicles.map((v) => {
          const days = v.motDue ? Math.round((new Date(v.motDue) - new Date(t)) / 864e5) : null;
          return html`<tr class="clickable" data-vehicle="${v.id}"><td><b class="mono">${v.reg}</b><div class="subtle">${v.model} · ${v.vehicleClass} · ${v.seats} seats</div></td>
            <td>${chip(v.status)}${v.notes ? html`<div class="subtle" style="margin-top:4px">${v.notes}</div>` : ""}</td>
            <td class="nowrap ${days != null && days <= 30 ? "warn-t" : ""}">${v.motDue ? shortDate(v.motDue) : "–"}${days != null && days <= 30 ? html`<div style="font-size:12.5px;font-weight:700">in ${plural(days, "day")}</div>` : ""}</td></tr>`;
        })}</tbody></table></div>
    </section>
  </div>`;
}

// ---------------------------------------------------------------- journey panel

export function openJob(id) {
  const j = S.byId[id];
  if (!j) return;
  const c = S.byId[j.chauffeurId], v = S.byId[j.vehicleId], a = S.byId[j.accountId], p = S.byId[j.productId];
  const issues = c ? problems(j, c) : [];
  const editable = isLive(j) && j.status !== "Completed";
  const body = html`
    <div class="job-head">${stateChip(j)}<span class="mono subtle">${j.ref}</span>${j.invoiceId ? html`<a href="#/invoices/${j.invoiceId}" class="tag">${icon("invoices", "sm")}&nbsp;${S.byId[j.invoiceId]?.number || "Invoiced"}</a>` : ""}</div>
    <ol class="route-steps">
      <li><span class="rs-dot" aria-hidden="true"></span><div><b>${j.time}</b> pick up<div>${j.pickup}</div>${j.flight ? html`<div class="subtle">Flight or train ${j.flight}</div>` : ""}</div></li>
      <li><span class="rs-dot end" aria-hidden="true"></span><div><b>${String(Math.floor(endOf(j) / 60) % 24).padStart(2, "0")}:${String(endOf(j) % 60).padStart(2, "0")}</b> drop off (about)<div>${j.dropoff}</div></div></li>
    </ol>
    <dl class="dl">
      <dt>Client</dt><dd>${a ? html`<a href="#/accounts/${a.id}">${a.name}</a>` : "–"}</dd>
      <dt>Passenger</dt><dd>${j.passenger || "–"}${+j.pax > 1 ? ` (${j.pax} people)` : ""}</dd>
      <dt>Service</dt><dd>${p?.name || "–"}<div class="subtle">${money(+j.price || 0)} net · ${j.vehicleClass}</div></dd>
      <dt>Vehicle</dt><dd>${v ? html`<span class="mono">${v.reg}</span> ${v.model}` : "Chauffeur's usual car"}</dd>
      ${j.notes ? html`<dt>Notes</dt><dd>${j.notes}</dd>` : ""}
    </dl>
    ${editable ? html`<div class="field"><label for="job-ch">Chauffeur</label>
      <select class="select" id="job-ch"><option value="">Not assigned</option>${suggestions(j).map(({ c: o, issues: is }) =>
        html`<option value="${o.id}" ${o.id === j.chauffeurId ? "selected" : ""}>${o.name}${is.length ? ` (${is[0]})` : " (free)"}</option>`)}</select></div>`
      : html`<dl class="dl"><dt>Chauffeur</dt><dd>${c?.name || "–"}</dd></dl>`}
    ${issues.length ? html`<div class="banner warn" role="note">${icon("alert")}<p>${issues.join(". ")}.</p></div>` : ""}`;
  const foot = html`
    ${editable ? html`<button type="button" class="btn danger left" data-cancel-job>Cancel journey</button>` : ""}
    <button type="button" class="btn" data-edit-job>${icon("edit", "sm")}Edit</button>
    ${NEXT_STATUS[j.status] ? html`<button type="button" class="btn primary" data-next ${j.chauffeurId ? "" : raw("disabled")}>${NEXT_LABEL[j.status]}</button>` : ""}`;
  openDrawer({
    title: `${S.byId[j.accountId]?.name || "Journey"}, ${shortDate(j.date)} ${j.time}`, body, foot,
    onMount(d) {
      d.querySelector("#job-ch")?.addEventListener("change", async (e) => { try { await assign(j, e.target.value); openJob(id); } catch (err) { errorToast(err); } });
      d.querySelector("[data-edit-job]").addEventListener("click", () => { closeDrawer(true); jobForm(S.byId[id]); });
      d.querySelector("[data-next]")?.addEventListener("click", async () => { try { await advance(S.byId[id]); closeDrawer(true); } catch (err) { errorToast(err); } });
      const cancel = d.querySelector("[data-cancel-job]");
      if (cancel) cancel.addEventListener("click", async () => {
        if (!cancel.dataset.armed) { cancel.dataset.armed = "1"; cancel.textContent = "Click again to cancel"; return; }
        try {
          await patch("jobs", id, { status: "Cancelled" });
          closeDrawer(true);
          toast(`${j.ref} cancelled`, { undo: () => patch("jobs", id, { status: j.status }) });
        } catch (err) { errorToast(err); }
      });
    },
  });
}

// ---------------------------------------------------------------- events

function assignMenu(anchor, j) {
  const items = suggestions(j).slice(0, 8).map(({ c, issues }) => ({
    label: `${c.name}: ${issues.length ? issues[0] : "free"}`,
    onClick: () => assign(j, c.id).catch(errorToast),
  }));
  openMenu(anchor, [{ head: `${j.ref} at ${j.time}`, sub: `${j.vehicleClass}, best match first` }, { sep: true }, ...items]);
}

function wire(el, date) {
  const go = (changes) => { setQuery(changes); const box = document.createElement("div"); el.replaceWith(box); render(box); return box; };
  el.querySelector("[data-new]").addEventListener("click", () => jobForm({ date }));
  $$("[data-day]", el).forEach((b) => b.addEventListener("click", () => {
    const n = +b.dataset.day;
    go({ date: n === 0 ? "" : addDays(date, n) === S.today ? "" : addDays(date, n) });
  }));
  el.querySelector("#d-date").addEventListener("change", (e) => e.target.value && go({ date: e.target.value === S.today ? "" : e.target.value }));
  $$("[data-tab]", el).forEach((b) => b.addEventListener("click", () => go({ view: b.dataset.tab }).querySelector(`[data-tab="${b.dataset.tab}"]`)?.focus()));

  el.addEventListener("click", async (e) => {
    const t = e.target;
    const asg = t.closest("[data-assign]");
    if (asg) { e.stopPropagation(); return assignMenu(asg, S.byId[asg.dataset.assign]); }
    const adv = t.closest("[data-advance]");
    if (adv) { e.stopPropagation(); return advance(S.byId[adv.dataset.advance]).catch(errorToast); }
    const inv = t.closest("[data-invoice]");
    if (inv) {
      inv.classList.add("loading");
      try {
        const saved = await mutate(api.post("/api/jobs/invoice", { accountId: inv.dataset.invoice }));
        toast(`Draft ${saved.number} created. Check it, then send.`);
        location.hash = `#/invoices/${saved.id}`;
      } catch (err) { errorToast(err); inv.classList.remove("loading"); }
      return;
    }
    const cell = t.closest("[data-rota]");
    if (cell) { const [cid, d] = cell.dataset.rota.split("|"); return rotaForm(S.byId[cid], d); }
    const wk = t.closest("[data-week]");
    if (wk) { setQuery({ date: addDays(date, 7 * +wk.dataset.week) === S.today ? "" : addDays(date, 7 * +wk.dataset.week) }); const box = document.createElement("div"); el.replaceWith(box); render(box); return; }
    if (t.closest("[data-new-chauffeur]")) return chauffeurForm();
    if (t.closest("[data-new-vehicle]")) return vehicleForm();
    const ch = t.closest("[data-chauffeur]");
    if (ch) return chauffeurForm(S.byId[ch.dataset.chauffeur]);
    const vh = t.closest("[data-vehicle]");
    if (vh) return vehicleForm(S.byId[vh.dataset.vehicle]);
    const job = t.closest(".jb[data-job], [data-open]");
    if (job && !t.closest("a")) openJob(job.dataset.job || job.dataset.open);
  });

  // Drag a journey onto a chauffeur row (or back to the tray to unassign). Rows show whether they'd fit.
  let dragId = null;
  el.addEventListener("dragstart", (e) => {
    const card = e.target.closest("[data-job][draggable=true]");
    if (!card) return;
    dragId = card.dataset.job;
    e.dataTransfer.setData("text/plain", dragId);
    e.dataTransfer.effectAllowed = "move";
    const j = S.byId[dragId];
    el.classList.add("dragging");
    $$(".tl-row[data-drop]", el).forEach((r) => {
      const c = S.byId[r.dataset.drop];
      const is = problems(j, c);
      r.classList.toggle("fit", !is.length);
      r.classList.toggle("unfit", is.length > 0);
      r.title = is.length ? is.join("; ") : `${c.name} is free`;
    });
  });
  el.addEventListener("dragend", () => {
    dragId = null;
    el.classList.remove("dragging");
    $$("[data-drop]", el).forEach((r) => { r.classList.remove("fit", "unfit", "over"); r.removeAttribute("title"); });
  });
  el.addEventListener("dragover", (e) => {
    const zone = e.target.closest("[data-drop]");
    if (!zone || !dragId) return;
    e.preventDefault();
    $$("[data-drop].over", el).forEach((z) => z !== zone && z.classList.remove("over"));
    zone.classList.add("over");
  });
  el.addEventListener("drop", (e) => {
    const zone = e.target.closest("[data-drop]");
    const id = e.dataTransfer.getData("text/plain") || dragId;
    if (!zone || !id) return;
    e.preventDefault();
    const j = S.byId[id];
    if ((j.chauffeurId || "") === zone.dataset.drop) return;
    assign(j, zone.dataset.drop).catch(errorToast);
  });
}
