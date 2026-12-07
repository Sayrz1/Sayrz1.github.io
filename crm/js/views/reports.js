import { S, accountName, person } from "../store.js";
import { html, money0, moneyShort, monthLabel, sum, iso, parseDate, daysBetween, num, groupBy, by } from "../util.js";
import { icon } from "../icons.js";
import { barChart, hbarChart } from "../charts.js";
import { getQuery, setQuery } from "../router.js";
import { avatar, empty } from "../ui.js";

export const title = "Reports";

export function render(el) {
  const months = +(getQuery().months || 12);
  const t = S.today;
  const start = iso(new Date(parseDate(t).getFullYear(), parseDate(t).getMonth() - (months - 1), 1));
  const inRange = S.invoices.filter((i) => i.status !== "Void" && i.status !== "Draft" && i.issueDate >= start);
  const net = sum(inRange, (i) => i.totals.net);

  // Monthly series
  const keys = [];
  for (let k = months - 1; k >= 0; k--) keys.push(iso(new Date(parseDate(t).getFullYear(), parseDate(t).getMonth() - k, 1)).slice(0, 7));
  const byMonth = groupBy(inRange, (i) => i.issueDate.slice(0, 7));
  const revenue = keys.map((k) => ({ label: monthLabel(k + "-01"), value: sum(byMonth[k] || [], (i) => i.totals.net), hl: k === t.slice(0, 7) }));
  const trips = keys.map((k) => ({ label: monthLabel(k + "-01"), value: sum((byMonth[k] || []).flatMap((i) => i.lines.filter((l) => l.unit === "trip")), (l) => l.qty), hl: k === t.slice(0, 7) }));
  const totalTrips = sum(trips, (d) => d.value);

  // By category (line net after invoice discount)
  const cat = {};
  for (const i of inRange) for (const l of i.lines) {
    const c = S.byId[l.productId]?.category || "Other";
    cat[c] = (cat[c] || 0) + l.qty * l.unitPrice * (1 - (i.discountPct || 0) / 100);
  }
  const catData = Object.entries(cat).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);

  // Top accounts
  const accNet = {};
  for (const i of inRange) accNet[i.accountId] = (accNet[i.accountId] || 0) + i.totals.net;
  const top = Object.entries(accNet).map(([id, value]) => ({ id, label: accountName(id), value })).sort((a, b) => b.value - a.value).slice(0, 10);

  // Payment behaviour
  const paid = inRange.filter((i) => i.status === "Paid" && i.paidDate);
  const avgPay = paid.length ? Math.round(sum(paid, (i) => daysBetween(i.issueDate, i.paidDate)) / paid.length) : null;
  const onTime = paid.length ? Math.round((paid.filter((i) => i.paidDate <= i.dueDate).length / paid.length) * 100) : null;
  const slow = Object.entries(groupBy(paid, (i) => i.accountId))
    .map(([id, list]) => ({ id, days: Math.round(sum(list, (i) => daysBetween(i.issueDate, i.paidDate)) / list.length), n: list.length }))
    .filter((x) => x.n >= 2).sort((a, b) => b.days - a.days).slice(0, 6);

  // Deals
  const closed = S.deals.filter((d) => ["Won", "Lost"].includes(d.stage) && (d.closedAt || d.expectedClose) >= start);
  const won = closed.filter((d) => d.stage === "Won");
  const winRate = closed.length ? Math.round((won.length / closed.length) * 100) : null;
  const reasons = Object.entries(groupBy(closed.filter((d) => d.stage === "Lost"), (d) => (d.lostReason || "No reason given").split(":")[0].replace(/\.$/, "")))
    .map(([label, l]) => ({ label, value: l.length })).sort((a, b) => b.value - a.value);
  const byOwner = S.team.map((u) => ({ u, net: sum(inRange.filter((i) => S.byId[i.accountId]?.ownerId === u.id), (i) => i.totals.net), won: sum(won.filter((d) => d.ownerId === u.id), (d) => d.value) }));

  el.innerHTML = html`
    <div class="page-head">
      <div><h1 class="page-title">Reports</h1><p class="page-sub">All figures are net of VAT and exclude drafts and voided invoices.</p></div>
      <div class="actions">
        <div class="seg" role="group" aria-label="Period">${[3, 6, 12].map((m) => html`<button type="button" data-months="${m}" aria-pressed="${m === months}">${m} months</button>`)}</div>
        <a class="btn" href="/api/export/invoices.csv">${icon("download", "sm")}Invoices CSV</a>
      </div>
    </div>
    <section class="ledger" style="--cols:5" aria-label="Period summary">
      <div><div class="k">Net invoiced</div><div class="v">${money0(net)}</div><div class="d">${inRange.length} invoices</div></div>
      <div><div class="k">Transfers driven</div><div class="v">${num(Math.round(totalTrips))}</div><div class="d">airport and station trips</div></div>
      <div><div class="k">Average invoice</div><div class="v">${money0(inRange.length ? net / inRange.length : 0)}</div><div class="d">net per invoice</div></div>
      <div><div class="k">Paid in</div><div class="v">${avgPay ?? "–"} days</div><div class="d">${onTime != null ? `${onTime}% paid on time` : ""}</div></div>
      <div><div class="k">Win rate</div><div class="v">${winRate != null ? winRate + "%" : "–"}</div><div class="d">${won.length} won of ${closed.length} closed</div></div>
    </section>

    <div class="dash-grid">
      <section class="panel c-8" aria-labelledby="r1"><div class="panel-head"><h2 class="panel-title" id="r1">Net invoiced by month</h2></div>
        <div class="panel-body">${barChart(revenue, { title: "Net invoiced by month", labelEvery: months > 6 ? 1 : 1 })}</div></section>
      <section class="panel c-4" aria-labelledby="r2"><div class="panel-head"><h2 class="panel-title" id="r2">By service category</h2></div>
        <div class="panel-body">${catData.length ? hbarChart(catData, { title: "Net by service category" }) : empty("products", "No sales in range", "")}</div></section>

      <section class="panel c-6" aria-labelledby="r3"><div class="panel-head"><h2 class="panel-title" id="r3">Transfers <span class="n">per month</span></h2></div>
        <div class="panel-body">${barChart(trips, { title: "Transfers driven per month", fmt: (v) => `${num(Math.round(v))} trips`, height: 190 })}</div></section>
      <section class="panel c-6" aria-labelledby="r4"><div class="panel-head"><h2 class="panel-title" id="r4">Top 10 clients</h2></div>
        <div class="panel-body">${hbarChart(top, { title: "Top accounts by net invoiced", href: (d) => `#/accounts/${d.id}` })}</div></section>

      <section class="panel c-4" aria-labelledby="r5"><div class="panel-head"><h2 class="panel-title" id="r5">Slowest payers</h2></div>
        <div class="panel-body">${slow.length ? html`<ul class="list">${slow.map((x) => html`<li class="list-row"><div class="grow"><a class="title" href="#/accounts/${x.id}">${accountName(x.id)}</a><span class="meta">${x.n} paid invoices</span></div>
          <span class="amount ${x.days > 30 ? "late" : ""}">${x.days} days</span></li>`)}</ul>` : html`<p class="muted">Not enough paid invoices yet.</p>`}</div></section>
      <section class="panel c-4" aria-labelledby="r6"><div class="panel-head"><h2 class="panel-title" id="r6">Why deals were lost</h2></div>
        <div class="panel-body">${reasons.length ? hbarChart(reasons, { title: "Lost deal reasons", fmt: (v) => `${v} deal${v === 1 ? "" : "s"}` }) : html`<p class="muted">No lost deals in this period.</p>`}</div></section>
      <section class="panel c-4" aria-labelledby="r7"><div class="panel-head"><h2 class="panel-title" id="r7">By client owner</h2></div>
        <div class="panel-body"><ul class="list">${byOwner.map(({ u, net: n, won: w }) => html`<li class="list-row">${avatar(u.id)}<div class="grow"><span class="title">${u.name}</span><span class="meta">${u.role}</span></div>
          <div style="text-align:right"><div class="amount">${moneyShort(n)}</div><div class="meta">${moneyShort(w)} won</div></div></li>`)}</ul></div></section>
    </div>`.toString();

  el.addEventListener("click", (e) => {
    const m = e.target.closest("[data-months]");
    if (m) { setQuery({ months: m.dataset.months }); const f = el.cloneNode(false); el.replaceWith(f); render(f); }
  });
}
export { person, by };
