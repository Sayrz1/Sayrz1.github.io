// Client booking helpers: type colours, booking-health labels and the booking-history timeline.
import { S } from "./store.js";
import { html, raw, daysBetween, addDays, shortDate, esc } from "./util.js";

/** Colour per account type. Marks only (dots, timeline), always beside a text label. */
export const TYPE_LINE = {
  "Corporate": "#1F4FC4",
  "Hotel": "#6A3DAF",
  "Legal & finance": "#00897B",
  "Events & weddings": "#C2185B",
  "Travel agent": "#E8710A",
  "Private client": "#8B5A2B",
};
export const lineColour = (a) => TYPE_LINE[a?.type] || "#5F7385";


/** Booking health. `tone` maps to status tokens; the label always carries the meaning. */
export const SERVICE = {
  ok: { label: "Booking regularly", short: "Regular", tone: "good" },
  due: { label: "Due to book", short: "Due", tone: "warn" },
  late: { label: "Gone quiet", short: "Quiet", tone: "bad" },
  none: { label: "No pattern yet", short: "–", tone: "none" },
};

export const serviceChip = (h) => {
  const s = SERVICE[h] || SERVICE.none;
  return html`<span class="svc svc-${s.tone}"><i aria-hidden="true"></i>${s.label}</span>`;
};

/** Account type with its colour dot. */
export const lineBadge = (a) => html`<span class="line-badge" style="--lc:${lineColour(a)}"><i aria-hidden="true"></i>${a.type}</span>`;

function stopsFor(a, fromIso) {
  return S.invoices
    .filter((i) => i.accountId === a.id && i.status !== "Void" && i.status !== "Draft" && i.issueDate >= fromIso)
    .map((i) => i.issueDate)
    .sort();
}

/**
 * Order-history timeline: each order in the last `days` as a dot, today as a tick, and the next expected
 * order as a hollow dot. When a client has gone quiet the gap since the last order is dashed in the status colour.
 */
export function routeLine(a, { days = 120, ahead = 28, w = 380, h = 32, labels = true } = {}) {
  const t = S.today;
  const st = S.accStats[a.id] || {};
  const from = addDays(t, -days);
  const stops = stopsFor(a, from);
  const cadence = a.reorderDays ? Math.max(14, a.reorderDays) : null;
  const next = st.lastOrder && cadence ? addDays(st.lastOrder, cadence) : null;
  const span = days + ahead;
  const pad = 10;
  const x = (iso) => pad + (Math.max(0, Math.min(span, daysBetween(from, iso))) / span) * (w - pad * 2);
  const y = labels ? 13 : h / 2;
  const c = lineColour(a);
  const tx = x(t);
  const health = st.health || "none";
  // Only call it a delay when the account's own health says so (a day or two past due is still good service)
  const late = next && next < t && (health === "due" || health === "late");
  const lateBy = late ? daysBetween(next, t) : 0;
  const firstX = stops.length ? x(stops[0]) : tx;
  const lastX = stops.length ? x(stops[stops.length - 1]) : tx;
  const tone = SERVICE[health].tone;

  const label = `${a.name}: ${stops.length} invoice${stops.length === 1 ? "" : "s"} in the last ${days} days` +
    (st.daysSince != null ? `, last ${st.daysSince} days ago` : ", no bookings yet") +
    (cadence ? `, usually every ${cadence} days` : "") +
    (late ? `. Next booking ${lateBy} days overdue.` : next ? `. Next booking expected ${shortDate(next)}.` : ".") +
    ` ${SERVICE[health].label}.`;

  const parts = [];
  // faint baseline for the whole window
  parts.push(`<line class="rl-track" x1="${pad}" y1="${y}" x2="${w - pad}" y2="${y}"/>`);
  // span covered by orders
  if (stops.length) parts.push(`<line class="rl-run" x1="${firstX}" y1="${y}" x2="${lastX}" y2="${y}" style="stroke:${c}"/>`);
  // gap since last order: dashed if late, solid-to-next if on time
  if (stops.length && late) parts.push(`<line class="rl-gap rl-${tone}" x1="${lastX}" y1="${y}" x2="${tx}" y2="${y}"/>`);
  else if (stops.length && next) parts.push(`<line class="rl-ahead" x1="${lastX}" y1="${y}" x2="${Math.max(x(next), tx)}" y2="${y}" style="stroke:${c}"/>`);
  // orders
  for (const s of stops) parts.push(`<circle class="rl-stop" cx="${x(s)}" cy="${y}" r="3.6" style="fill:${c}"><title>Booked ${esc(shortDate(s))}</title></circle>`);
  // next expected order
  if (next && !late) parts.push(`<circle class="rl-next" cx="${Math.max(x(next), tx + 7)}" cy="${y}" r="5" style="stroke:${c}"><title>Next booking expected ${esc(shortDate(next))}</title></circle>`);
  // today marker
  parts.push(`<line class="rl-today" x1="${tx}" y1="${y - 9}" x2="${tx}" y2="${y + 9}"/>`);
  if (late) parts.push(`<circle class="rl-delay rl-${tone}" cx="${tx}" cy="${y}" r="5.5"/>`);
  if (labels) {
    parts.push(`<text class="rl-lbl" x="${pad}" y="${h - 1}">${esc(shortDate(from))}</text>`);
    parts.push(`<text class="rl-lbl rl-lbl-today" x="${tx}" y="${h - 1}" text-anchor="middle">Today</text>`);
    if (late) parts.push(`<text class="rl-lbl rl-${tone}-t" x="${Math.min(tx + 10, w - pad)}" y="${y + 4}">+${lateBy}d</text>`);
  }
  return raw(`<svg class="route" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">${parts.join("")}</svg>`);
}

/** Compact strip for tables: 90 days, no labels. */
export const routeMini = (a) => routeLine(a, { days: 90, ahead: 21, w: 168, h: 18, labels: false });

/** Count clients by booking health (only those with an ordering pattern). */
export function networkStatus() {
  const counts = { ok: 0, due: 0, late: 0 };
  for (const a of S.accounts) {
    const h = S.accStats[a.id]?.health;
    if (h in counts) counts[h]++;
  }
  return counts;
}
