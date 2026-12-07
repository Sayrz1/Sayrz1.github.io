// Journeys, chauffeurs and vehicles: shared helpers, checks and forms (used by Dispatch, client pages and the palette).
import { S, save, remove, patch, accountsSorted } from "./store.js";
import { openForm, toast } from "./ui.js";
import { html } from "./util.js";

export const mins = (hhmm) => (hhmm ? +hhmm.slice(0, 2) * 60 + +hhmm.slice(3, 5) : 0);
export const hhmm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const endOf = (j) => mins(j.time) + (+j.durationMins || 60);
export const isLive = (j) => j.status !== "Cancelled" && j.status !== "No show";

/** Minutes past midnight, London time. */
export function nowMins() {
  const [h, m] = new Date().toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hour12: false }).split(":");
  return +h * 60 + +m;
}

/** What the dispatcher needs to read at a glance. */
export function jobState(j) {
  if (j.status === "Booked") return j.chauffeurId ? "Allocated" : "Needs chauffeur";
  return j.status;
}
export const STATE_CLS = {
  "Needs chauffeur": "warn", Allocated: "", "On the way": "info", "On board": "live", Completed: "done", Cancelled: "done", "No show": "bad",
};
export const NEXT_STATUS = { Booked: "On the way", "On the way": "On board", "On board": "Completed" };
export const NEXT_LABEL = { Booked: "Mark on the way", "On the way": "Passenger on board", "On board": "Complete journey" };

export const jobsOn = (date) => S.jobs.filter((j) => j.date === date);

// ---------------------------------------------------------------- rota

export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** ISO weekday, 1 = Monday … 7 = Sunday. */
export const weekday = (iso) => { const d = new Date(iso + "T12:00:00Z").getUTCDay(); return d === 0 ? 7 : d; };
export const mondayOf = (iso) => addDays(iso, 1 - weekday(iso));
export function addDays(iso, n) {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The rota exception covering this chauffeur on this date, if any (the most recently added wins). */
export function rotaEntry(c, date) {
  let hit = null;
  for (const e of S.rota) if (e.chauffeurId === c.id && e.from <= date && (e.to || e.from) >= date) hit = e;
  return hit;
}

/**
 * Whether a chauffeur works on a date and when. Exceptions override the weekly pattern.
 * Returns { working, label, start, end, entry, usual }.
 */
export function availability(c, date) {
  const e = rotaEntry(c, date);
  if (e) {
    if (e.status !== "Working") return { working: false, label: e.status, entry: e };
    return { working: true, label: "Working", start: e.start || c.shiftStart, end: e.end || c.shiftEnd, entry: e };
  }
  const works = (c.workDays || []).map(Number).includes(weekday(date));
  return works
    ? { working: true, label: "Working", start: c.shiftStart || "07:00", end: c.shiftEnd || "19:00", usual: true }
    : { working: false, label: "Rest day", usual: true };
}

const AWAY_TEXT = { "Rest day": "not on the rota", "Day off": "on a day off", Holiday: "on holiday", Sick: "off sick" };
export const patternText = (days = []) => {
  const d = [...days].map(Number).sort((a, b) => a - b);
  if (!d.length) return "No regular days";
  if (d.length === 7) return "Every day";
  const run = d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  if (run && d.length > 2) return `${DAY_NAMES[d[0] - 1]} to ${DAY_NAMES[d.at(-1) - 1]}`;
  return d.map((x) => DAY_NAMES[x - 1]).join(", ");
};

/** Journeys on a date whose chauffeur isn't rostered for them (ids → reason). */
export function offRota(date) {
  const out = new Map();
  for (const j of jobsOn(date)) {
    const c = j.chauffeurId && S.byId[j.chauffeurId];
    if (!c || !isLive(j) || j.status === "Completed") continue;
    const r = rotaProblem(j, c);
    if (r) out.set(j.id, r);
  }
  return out;
}

function rotaProblem(j, c) {
  const av = availability(c, j.date);
  const first = c.name.split(" ")[0];
  if (!av.working) return `${first} is ${AWAY_TEXT[av.label] || av.label.toLowerCase()}`;
  if (mins(j.time) < mins(av.start) || endOf(j) > mins(av.end) + 30) return `outside ${first}'s shift (${av.start} to ${av.end})`;
  return "";
}

/** Journeys that overlap another live journey for the same chauffeur (ids). */
export function clashes(date) {
  const out = new Set();
  const byC = {};
  for (const j of jobsOn(date)) if (j.chauffeurId && isLive(j)) (byC[j.chauffeurId] ||= []).push(j);
  for (const list of Object.values(byC)) {
    list.sort((a, b) => mins(a.time) - mins(b.time));
    for (let i = 1; i < list.length; i++)
      for (let k = 0; k < i; k++) if (mins(list[i].time) < endOf(list[k])) { out.add(list[i].id); out.add(list[k].id); }
  }
  return out;
}

const classFits = (vehClass, jobClass) => vehClass === jobClass || (jobClass === "Executive saloon" && vehClass === "First class");

/** Problems with putting chauffeur `c` on journey `j` (empty array = good to go). */
export function problems(j, c, { ignoreId } = {}) {
  const out = [];
  if (!c) return out;
  const v = S.byId[c.vehicleId];
  const rp = rotaProblem(j, c);
  if (rp) out.push(rp);
  if (!v) out.push("no vehicle set");
  else {
    if (v.status === "Off road") out.push(`${v.reg} is off road`);
    if (!classFits(v.vehicleClass, j.vehicleClass)) out.push(`${v.model} isn't ${articled(j.vehicleClass)}`);
    if ((+j.pax || 1) > (+v.seats || 0)) out.push(`${j.pax} passengers, ${v.seats} seats`);
  }
  const s = mins(j.time), e = endOf(j);
  const busy = S.jobs.find((o) => o.id !== j.id && o.id !== ignoreId && o.date === j.date && o.chauffeurId === c.id && isLive(o) && s < endOf(o) && e > mins(o.time));
  if (busy) out.push(`already on ${busy.ref} at ${busy.time}`);
  return out;
}
const articled = (cls) => (/^[AEIOU]/.test(cls) ? "an " : "a ") + cls.toLowerCase();

/** Chauffeurs ordered best-first for a journey, with their problems. */
export function suggestions(j) {
  return S.chauffeurs
    .map((c) => ({ c, issues: problems(j, c), load: jobsOn(j.date).filter((o) => o.chauffeurId === c.id && isLive(o)).length }))
    .sort((a, b) => a.issues.length - b.issues.length || a.load - b.load || a.c.name.localeCompare(b.c.name));
}

export async function assign(j, chauffeurId, { quiet = false } = {}) {
  const before = { chauffeurId: j.chauffeurId || "", vehicleId: j.vehicleId || "" };
  const c = S.byId[chauffeurId];
  const issues = c ? problems(j, c) : [];
  await patch("jobs", j.id, { chauffeurId: chauffeurId || "", vehicleId: c?.vehicleId || "" });
  if (quiet) return;
  const msg = c ? `${j.ref} given to ${c.name}` : `${j.ref} unassigned`;
  toast(issues.length ? `${msg}. Check: ${issues.join("; ")}` : msg, { bad: issues.length > 0, undo: () => patch("jobs", j.id, before) });
}

export async function advance(j) {
  const to = NEXT_STATUS[j.status];
  if (!to) return;
  if (!j.chauffeurId) return toast("Give this journey a chauffeur first.", { bad: true });
  const from = j.status;
  await patch("jobs", j.id, { status: to });
  toast(`${j.ref}: ${to === "Completed" ? "completed" : to.toLowerCase()}`, { undo: to === "Completed" ? null : () => patch("jobs", j.id, { status: from }) });
}

// ---------------------------------------------------------------- forms

const accountOptions = () => accountsSorted().filter((a) => a.status !== "Churned").map((a) => ({ value: a.id, label: a.name }));
const serviceOptions = () => S.products.filter((p) => p.active !== false && p.category !== "Extras").map((p) => ({ value: p.id, label: `${p.name} (£${p.price} / ${p.unit})` }));
const chauffeurOptions = () => S.chauffeurs.map((c) => ({ value: c.id, label: c.name }));
const vehicleOptions = () => S.vehicles.map((v) => ({ value: v.id, label: `${v.reg} · ${v.model}${v.status === "Off road" ? " (off road)" : ""}` }));

const CLASS_FOR = { prd_hour_s: "First class", prd_wed: "First class", prd_air_v: "Executive MPV", prd_event: "Executive MPV", prd_coach: "Minicoach" };
function classFor(p) {
  if (!p) return "Executive saloon";
  if (CLASS_FOR[p.id]) return CLASS_FOR[p.id];
  if (/minicoach|16 seat/i.test(p.name)) return "Minicoach";
  if (/MPV|V-Class|shuttle/i.test(p.name)) return "Executive MPV";
  if (/S-Class|wedding/i.test(p.name)) return "First class";
  return "Executive saloon";
}
function priceFor(p, durationMins) {
  if (!p) return 0;
  return p.unit === "hour" ? p.price * Math.max(3, Math.ceil(durationMins / 60)) : p.price;
}

export function jobForm(j = {}) {
  const editing = !!j.id;
  const locked = !!j.invoiceId;
  const fields = [
    { name: "accountId", label: "Client", type: "select", options: accountOptions(), placeholder: "Choose a client", required: true, span: 2 },
    { name: "passenger", label: "Passenger", placeholder: "e.g. Ms A. Laurent" },
    { name: "pax", label: "Passengers", type: "number", min: 1 },
    { name: "date", label: "Date", type: "date", required: true },
    { name: "time", label: "Pick-up time", type: "time", required: true, step: 300 },
    { name: "pickup", label: "Pick-up", required: true, span: 2, placeholder: "Address, station or airport terminal" },
    { name: "dropoff", label: "Drop-off", required: true, span: 2, placeholder: "Address, or “As directed”" },
    { name: "flight", label: "Flight or train", placeholder: "e.g. EK017", hint: "We track it and adjust the pick-up." },
    { name: "durationMins", label: "Duration (minutes)", type: "number", min: 15, step: 15 },
    ...(locked ? [] : [
      { name: "productId", label: "Service", type: "select", options: serviceOptions(), span: 2 },
      { name: "price", label: "Price (net of VAT)", type: "money", hint: "Filled from the rate card; change it for a quote." },
    ]),
    { name: "vehicleClass", label: "Vehicle class", type: "select", options: S.enums.vehicleClasses },
    { name: "chauffeurId", label: "Chauffeur", type: "select", options: chauffeurOptions(), placeholder: "Not assigned yet" },
    { name: "vehicleId", label: "Vehicle", type: "select", options: vehicleOptions(), placeholder: "Chauffeur's usual car" },
    { name: "notes", label: "Notes for the chauffeur", type: "textarea", span: 2, placeholder: "Name board, child seat, door code…" },
  ];
  const first = S.products.find((p) => p.id === "prd_air_e") || S.products[0];
  const values = editing ? j : {
    date: S.today, time: "09:00", durationMins: 60, pax: 1, productId: first?.id, price: priceFor(first, 60), vehicleClass: classFor(first), ...j,
  };
  openForm({
    title: editing ? `Edit ${j.ref}` : "New journey",
    values, fields,
    intro: locked ? html`<p class="subtle">This journey is on an invoice, so its price is fixed.</p>` : "",
    submitLabel: editing ? "Save changes" : "Book journey",
    async onSubmit(v) {
      v.pax = Math.max(1, +v.pax || 1);
      if (v.chauffeurId && !v.vehicleId) v.vehicleId = S.byId[v.chauffeurId]?.vehicleId || "";
      if (!v.chauffeurId) v.vehicleId = v.vehicleId || "";
      const saved = await save("jobs", { ...v, id: j.id });
      toast(editing ? `${j.ref} updated` : `Booked ${saved.ref} for ${S.byId[v.accountId]?.name || "the client"}`);
    },
    onDelete: editing && !locked ? async () => { await remove("jobs", j.id); toast(`${j.ref} deleted`); } : null,
  });
  // Keep price and vehicle class in step with the chosen service and duration, until the user types a price
  const form = document.getElementById("drawer-form");
  if (!form || locked) return;
  const $f = (n) => form.elements[n];
  let priceTouched = editing;
  $f("price")?.addEventListener("input", () => (priceTouched = true));
  const sync = (e) => {
    const p = S.byId[$f("productId").value];
    if (e?.target === $f("productId")) $f("vehicleClass").value = classFor(p);
    if (!priceTouched) $f("price").value = priceFor(p, +$f("durationMins").value || 60).toFixed(2);
  };
  $f("productId")?.addEventListener("change", sync);
  $f("durationMins")?.addEventListener("input", sync);
  $f("accountId")?.addEventListener("change", () => {
    const a = S.byId[$f("accountId").value];
    if (a && !$f("pickup").value) $f("pickup").value = [a.address, a.city, a.postcode].filter(Boolean).join(", ");
  });
}

export function chauffeurForm(c = {}) {
  const editing = !!c.id;
  openForm({
    title: editing ? `Edit ${c.name}` : "New chauffeur",
    values: { colour: "#1F4FC4", shiftStart: "07:00", shiftEnd: "19:00", ...c, pattern: (c.workDays || [1, 2, 3, 4, 5]).join(",") },
    intro: html`<p class="subtle">The usual week. Holidays, days off and extra shifts go on the Rota tab.</p>`,
    fields: [
      { name: "name", label: "Name", required: true, span: 2 },
      { name: "phone", label: "Mobile", type: "tel" },
      { name: "pattern", label: "Usually works", type: "select", options: patternOptions(c.workDays) },
      { name: "shiftStart", label: "Shift starts", type: "time", step: 900 },
      { name: "shiftEnd", label: "Shift ends", type: "time", step: 900 },
      { name: "vehicleId", label: "Usual vehicle", type: "select", options: vehicleOptions(), placeholder: "None" },
      { name: "licences", label: "Extra licences", placeholder: "e.g. D1 for minicoach" },
      { name: "notes", label: "Notes", type: "textarea", span: 2 },
    ],
    submitLabel: editing ? "Save changes" : "Add chauffeur",
    async onSubmit(v) {
      v.workDays = v.pattern.split(",").filter(Boolean).map(Number);
      delete v.pattern;
      await save("chauffeurs", { ...v, id: c.id });
      toast(editing ? "Chauffeur updated" : "Chauffeur added");
    },
    onDelete: editing ? async () => { await remove("chauffeurs", c.id); toast(`${c.name} removed. Their journeys are back in Needs a chauffeur.`); } : null,
  });
}

const PATTERNS = [[1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6], [2, 3, 4, 5, 6], [3, 4, 5, 6, 7], [1, 2, 3, 6, 7], [5, 6, 7], [1, 2, 3, 4, 5, 6, 7]];
function patternOptions(current) {
  const list = PATTERNS.map((p) => p.join(","));
  const cur = (current || []).map(Number).sort((a, b) => a - b).join(",");
  if (cur && !list.includes(cur)) list.push(cur);
  return list.map((v) => ({ value: v, label: patternText(v.split(",").map(Number)) }));
}

/** Add or change a rota exception for one chauffeur, starting on `date`. */
export function rotaForm(c, date) {
  const e = rotaEntry(c, date);
  const usual = availability({ ...c }, date);
  const base = e ? { ...e } : { from: date, to: date, status: usual.working ? "Day off" : "Working", start: c.shiftStart, end: c.shiftEnd };
  openForm({
    title: `${c.name}, ${new Date(date + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}`,
    intro: html`<p class="subtle">Usually ${patternText(c.workDays)}, ${c.shiftStart} to ${c.shiftEnd}.${e ? " This day has a change from the usual week." : ""}</p>`,
    values: base,
    fields: [
      { name: "status", label: "On this day", type: "select", options: S.enums.rotaStatuses },
      { name: "to", label: "Until (last day)", type: "date", hint: "For a holiday or several days off." },
      { name: "start", label: "Shift starts", type: "time", step: 900, hint: "Only used when working." },
      { name: "end", label: "Shift ends", type: "time", step: 900 },
      { name: "note", label: "Note", span: 2, placeholder: "e.g. Christmas leave, covering Sean" },
    ],
    submitLabel: e ? "Save change" : "Add to rota",
    deleteLabel: "Back to the usual week",
    async onSubmit(v) {
      const rec = { ...v, chauffeurId: c.id, from: e ? e.from : date, to: v.to || date, id: e?.id };
      if (rec.status !== "Working") { rec.start = ""; rec.end = ""; }
      await save("rota", rec);
      const hit = S.jobs.filter((j) => j.chauffeurId === c.id && isLive(j) && j.status !== "Completed" && j.date >= rec.from && j.date <= rec.to && rotaProblem(j, c));
      toast(hit.length
        ? `Rota saved. ${c.name.split(" ")[0]} has ${hit.length} journey${hit.length === 1 ? "" : "s"} they can't do now: they're flagged on the board.`
        : "Rota saved", { bad: hit.length > 0, ms: hit.length ? 7000 : 4200 });
    },
    onDelete: e ? async () => { await remove("rota", e.id); toast(`${c.name.split(" ")[0]} is back on the usual week`); } : null,
  });
}

export function vehicleForm(v = {}) {
  const editing = !!v.id;
  openForm({
    title: editing ? `Edit ${v.reg}` : "New vehicle",
    values: { status: "In service", vehicleClass: "Executive saloon", seats: 3, ...v },
    fields: [
      { name: "reg", label: "Registration", required: true, placeholder: "e.g. MV24 GTA" },
      { name: "model", label: "Make and model", required: true, placeholder: "e.g. Mercedes E-Class" },
      { name: "vehicleClass", label: "Class", type: "select", options: S.enums.vehicleClasses },
      { name: "seats", label: "Passenger seats", type: "number", min: 1 },
      { name: "colour", label: "Colour" },
      { name: "status", label: "Status", type: "select", options: S.enums.vehicleStatuses },
      { name: "motDue", label: "MOT due", type: "date" },
      { name: "notes", label: "Notes", type: "textarea", span: 2 },
    ],
    submitLabel: editing ? "Save changes" : "Add vehicle",
    async onSubmit(val) { val.reg = val.reg.toUpperCase(); await save("vehicles", { ...val, id: v.id }); toast(editing ? "Vehicle updated" : "Vehicle added"); },
    onDelete: editing ? async () => { await remove("vehicles", v.id); toast(`${v.reg} removed`); } : null,
  });
}
