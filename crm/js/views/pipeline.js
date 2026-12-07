import { S, patch, accountName, person } from "../store.js";
import { html, money0, moneyShort, shortDate, matches, sum, by, plural, daysBetween, debounce, download, ukDate } from "../util.js";
import { icon } from "../icons.js";
import { avatar, chip, table, wireTable, toast, errorToast, announce, openForm, empty } from "../ui.js";
import { dealForm } from "../forms.js";
import { getQuery, setQuery } from "../router.js";
import { sound, reducedMotion } from "../prefs.js";
import { lineColour } from "../network.js";

export const title = "Pipeline";

export function render(el) {
  const q = getQuery();
  const view = q.view || "board";
  el.innerHTML = html`
    <div class="page-head">
      <div><h1 class="page-title">Pipeline</h1><p class="page-sub">From first call to signed account. Drag cards between stages, or use each card's “Move to” menu.</p></div>
      <div class="actions">
        <div class="seg" role="group" aria-label="Layout">
          <button type="button" data-view="board" aria-pressed="${view === "board"}">${icon("columns", "sm")}Board</button>
          <button type="button" data-view="list" aria-pressed="${view === "list"}">${icon("list", "sm")}List</button>
        </div>
        <button type="button" class="btn" data-export>${icon("download", "sm")}Export</button>
        <button type="button" class="btn primary" data-new>${icon("plus", "sm")}New deal</button>
      </div>
    </div>
    <div id="forecast"></div>
    <div class="toolbar" role="search" aria-label="Filter deals" style="margin-top:16px">
      <div class="input-icon search">${icon("search", "sm")}<input class="input" type="search" id="q" placeholder="Deal or account" aria-label="Search deals" value="${q.q || ""}"></div>
      <select class="select filter-select" id="owner" aria-label="Filter by owner"><option value="">Everyone's deals</option>${S.team.map((u) => html`<option value="${u.id}" ${q.owner === u.id ? "selected" : ""}>${u.name}</option>`)}</select>
      <select class="select filter-select" id="closed" aria-label="Closed deals shown"><option value="90">Closed in last 90 days</option><option value="365" ${q.closed === "365" ? "selected" : ""}>Closed in last year</option><option value="0" ${q.closed === "0" ? "selected" : ""}>Hide closed</option></select>
    </div>
    <div id="results"></div>`;

  const results = el.querySelector("#results");
  let rows = [];

  function deals() {
    const q = getQuery();
    const closedDays = q.closed === undefined ? 90 : +q.closed;
    return S.deals.filter((d) => {
      if (q.owner && d.ownerId !== q.owner) return false;
      if (["Won", "Lost"].includes(d.stage)) {
        const when = d.closedAt || d.expectedClose;
        if (!closedDays || daysBetween(when, S.today) > closedDays) return false;
      }
      return matches(q.q, d.title, accountName(d.accountId));
    });
  }

  function update() {
    rows = deals();
    const open = rows.filter((d) => !["Won", "Lost"].includes(d.stage));
    const won = rows.filter((d) => d.stage === "Won"), lost = rows.filter((d) => d.stage === "Lost");
    const winRate = won.length + lost.length ? Math.round((won.length / (won.length + lost.length)) * 100) : null;
    const slipping = open.filter((d) => d.expectedClose < S.today);
    el.querySelector("#forecast").innerHTML = html`<section class="ledger" aria-label="Forecast">
      <div><div class="k">Open pipeline</div><div class="v">${money0(sum(open, (d) => d.value))}</div><div class="d">${plural(open.length, "deal")}</div></div>
      <div><div class="k">Weighted forecast</div><div class="v">${money0(sum(open, (d) => (d.value * d.probability) / 100))}</div><div class="d">value × stage probability</div></div>
      <div><div class="k">Won</div><div class="v">${money0(sum(won, (d) => d.value))}</div><div class="d">${winRate == null ? "no closed deals in range" : `${winRate}% win rate in range`}</div></div>
      <div><div class="k">Slipping</div><div class="v ${slipping.length ? "late" : ""}">${slipping.length}</div><div class="d">${slipping.length ? "past expected close date" : "all on schedule"}</div></div>
    </section>`.toString();

    const view = getQuery().view || "board";
    if (view === "list") {
      const q = getQuery();
      const key = q.sort || "close", dir = q.dir === "desc" ? -1 : 1;
      const sorts = { title: (d) => d.title, account: (d) => accountName(d.accountId), stage: (d) => S.enums.dealStages.indexOf(d.stage), value: (d) => d.value, close: (d) => d.expectedClose, owner: (d) => person(d.ownerId).name };
      const sorted = [...rows].sort(by(sorts[key] || sorts.close, dir));
      results.innerHTML = sorted.length ? table([
        { key: "title", label: "Deal", sort: true, render: (d) => html`<button type="button" style="all:unset;cursor:pointer" class="cell-main" data-edit="${d.id}">${d.title}</button>` },
        { key: "account", label: "Account", sort: true, render: (d) => html`<a href="#/accounts/${d.accountId}">${accountName(d.accountId)}</a>` },
        { key: "stage", label: "Stage", sort: true, render: (d) => chip(d.stage) },
        { key: "value", label: "Value", num: true, sort: true, render: (d) => money0(d.value) },
        { key: "prob", label: "Chance", num: true, render: (d) => `${d.probability}%` },
        { key: "close", label: "Close", sort: true, render: (d) => html`<span class="${!["Won", "Lost"].includes(d.stage) && d.expectedClose < S.today ? "late" : ""}">${ukDate(d.expectedClose)}</span>` },
        { key: "owner", label: "Owner", sort: true, render: (d) => avatar(d.ownerId) },
      ], sorted, { sort: { key, dir }, caption: "Deals" }).toString() : html`<div class="panel">${empty("pipeline", "No deals match", "Clear the search or start a new deal.")}</div>`.toString();
      return;
    }

    results.innerHTML = html`<div class="board" role="list" aria-label="Pipeline stages">
      ${S.enums.dealStages.map((stage) => {
        const ds = rows.filter((d) => d.stage === stage).sort(by((d) => d.expectedClose));
        return html`<section class="col" role="listitem" data-stage="${stage}" aria-labelledby="st-${stage.replace(/\s/g, "")}">
          <div class="col-head"><h2 class="col-name" id="st-${stage.replace(/\s/g, "")}">${stage}<span class="n">${ds.length}</span></h2><span class="col-sum">${moneyShort(sum(ds, (d) => d.value))}</span></div>
          <div class="cards">${ds.map((d) => card(d))}</div>
        </section>`;
      })}</div>`.toString();
  }

  function card(d) {
    const late = !["Won", "Lost"].includes(d.stage) && d.expectedClose < S.today;
    return html`<article class="card" draggable="true" data-id="${d.id}" style="--lc:${lineColour(S.byId[d.accountId])}" aria-label="${d.title}, ${accountName(d.accountId)}, ${money0(d.value)}">
      <div class="card-move"><label class="sr-only" for="mv-${d.id}">Move ${d.title} to stage</label>
        <select class="select" id="mv-${d.id}" data-move="${d.id}" title="Move to…">
          ${S.enums.dealStages.map((s) => html`<option ${s === d.stage ? "selected" : ""}>${s}</option>`)}
        </select></div>
      <button type="button" class="card-title" style="all:unset;cursor:pointer;font-weight:600;font-size:13.5px;display:block;padding-right:28px" data-edit="${d.id}">${d.title}</button>
      <a class="card-acc" href="#/accounts/${d.accountId}">${accountName(d.accountId)}</a>
      <div class="card-foot">
        <span class="card-value">${money0(d.value)}</span>
        <span class="card-date ${late ? "late" : ""}">${icon("calendar", "sm")}${shortDate(d.closedAt || d.expectedClose)}</span>
        ${avatar(d.ownerId)}
      </div>
    </article>`;
  }

  async function move(id, stage) {
    const d = S.byId[id];
    if (!d || d.stage === stage) return;
    if (stage === "Lost") return askLost(d);
    const from = d.stage;
    try {
      await patch("deals", id, { stage });
      sound(stage === "Won" ? "won" : "drop");
      toast(stage === "Won" ? `Won: ${d.title}` : `Moved to ${stage}`, { undo: () => patch("deals", id, { stage: from }) });
      announce(`${d.title} moved to ${stage}.`);
      const c = el.querySelector(`.card[data-id="${id}"]`);
      if (c && !reducedMotion()) c.classList.add("landed");
    } catch (err) { errorToast(err); update(); }
  }

  function askLost(d) {
    openForm({
      title: `Mark “${d.title}” as lost`,
      intro: html`<p class="muted">Knowing why helps us win the next one. This shows up in Reports.</p>`,
      fields: [{ name: "lostReason", label: "Why was it lost?", type: "select", required: true, span: 2, placeholder: "Choose a reason",
        options: ["Price", "Stayed with current operator", "Went with another operator", "Business closed or paused", "No response", "Timing: revisit later", "Other"] },
        { name: "note", label: "Anything else?", type: "textarea", span: 2 }],
      submitLabel: "Mark as lost",
      async onSubmit(v) {
        await patch("deals", d.id, { stage: "Lost", lostReason: v.lostReason + (v.note ? `: ${v.note}` : "") });
        toast("Marked as lost");
      },
    });
  }

  update();

  // ---- drag and drop
  let dragId = null;
  results.addEventListener("dragstart", (e) => {
    const c = e.target.closest(".card");
    if (!c) return;
    dragId = c.dataset.id;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", dragId);
    requestAnimationFrame(() => c.classList.add("dragging"));
  });
  results.addEventListener("dragend", (e) => { e.target.closest(".card")?.classList.remove("dragging"); el.querySelectorAll(".col.drop").forEach((c) => c.classList.remove("drop")); });
  results.addEventListener("dragover", (e) => {
    const col = e.target.closest(".col");
    if (!col || !dragId) return;
    e.preventDefault();
    el.querySelectorAll(".col.drop").forEach((c) => c !== col && c.classList.remove("drop"));
    col.classList.add("drop");
  });
  results.addEventListener("dragleave", (e) => { const col = e.target.closest(".col"); if (col && !col.contains(e.relatedTarget)) col.classList.remove("drop"); });
  results.addEventListener("drop", (e) => {
    const col = e.target.closest(".col");
    if (!col || !dragId) return;
    e.preventDefault();
    col.classList.remove("drop");
    const c = el.querySelector(`.card[data-id="${dragId}"]`);
    if (c && S.byId[dragId].stage !== col.dataset.stage && col.dataset.stage !== "Lost") col.querySelector(".cards").prepend(c); // optimistic
    move(dragId, col.dataset.stage);
    dragId = null;
  });

  results.addEventListener("change", (e) => { const id = e.target.dataset.move; if (id) move(id, e.target.value); });
  wireTable(results, { onSort: (k) => { const q = getQuery(); setQuery({ sort: k, dir: q.sort === k && q.dir !== "desc" ? "desc" : "asc" }); update(); } });
  el.querySelector("#q").addEventListener("input", debounce((e) => { setQuery({ q: e.target.value }); update(); }));
  el.querySelector("#owner").addEventListener("change", (e) => { setQuery({ owner: e.target.value }); update(); });
  el.querySelector("#closed").addEventListener("change", (e) => { setQuery({ closed: e.target.value }); update(); });
  el.addEventListener("click", (e) => {
    const v = e.target.closest("[data-view]");
    if (v) { setQuery({ view: v.dataset.view }); el.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b === v)); update(); }
    const ed = e.target.closest("[data-edit]");
    if (ed) dealForm(S.byId[ed.dataset.edit]);
    if (e.target.closest("[data-new]")) dealForm();
    if (e.target.closest("[data-export]")) download(`/api/export/deals.csv?ids=${rows.map((d) => d.id).join(",")}`);
  });
}

export const newAction = () => dealForm();
