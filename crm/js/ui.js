// Shared UI: drawer, generic forms, data tables, menus, toasts, tooltips, small atoms.
import { html, raw, esc, $, $$, initials, statusClass, money } from "./util.js";
import { icon } from "./icons.js";
import { ApiError, person } from "./store.js";

// ---------------------------------------------------------------- announcements & toasts
export function announce(msg) {
  const el = $("#announcer");
  el.textContent = "";
  setTimeout(() => (el.textContent = msg), 30);
}

export function toast(msg, { bad = false, undo = null, ms = 4200 } = {}) {
  const box = $("#toasts");
  const t = document.createElement("div");
  t.className = "toast" + (bad ? " bad" : "");
  t.innerHTML = `${icon(bad ? "alert" : "check")}<span class="msg">${esc(msg)}</span>${undo ? '<button type="button">Undo</button>' : ""}`;
  box.appendChild(t);
  const close = () => { t.classList.add("out"); setTimeout(() => t.remove(), 170); };
  let timer = setTimeout(close, undo ? ms + 2500 : ms);
  t.addEventListener("mouseenter", () => clearTimeout(timer));
  t.addEventListener("mouseleave", () => (timer = setTimeout(close, 2000)));
  if (undo) t.querySelector("button").addEventListener("click", async () => { close(); await undo(); });
  return close;
}

export function errorToast(e) {
  toast(e instanceof ApiError ? e.message : "Something went wrong. Please try again.", { bad: true, ms: 6500 });
}

// ---------------------------------------------------------------- atoms
export const chip = (label, cls = statusClass(label)) => html`<span class="chip ${cls}">${label}</span>`;
export const avatar = (userId, size = "") => {
  const p = person(userId);
  return html`<span class="avatar ${size}" style="background:${p.colour || "#8A7B6E"}" title="${p.name}" aria-hidden="true">${initials(p.name)}</span>`;
};
export const who = (userId) => html`<span class="who">${avatar(userId)}<span>${person(userId).name.split(" ")[0]}</span></span>`;
export const empty = (ic, title, text, action = "") => html`
  <div class="empty">${icon(ic)}<h3>${title}</h3><p>${text}</p>${action}</div>`;
export const healthDot = (h) => {
  const map = { ok: ["ok", "Booking regularly"], due: ["warn", "Due to book"], late: ["bad", "Gone quiet: overdue to book"], none: ["none", "No booking pattern yet"] };
  const [c, label] = map[h] || map.none;
  return html`<span class="dot ${c}" role="img" aria-label="${label}" title="${label}"></span>`;
};

// ---------------------------------------------------------------- drawer
const drawer = () => $("#drawer");
let drawerState = null;

export function openDrawer({ title, body, foot = "", wide = false, onMount, onClose, guard }) {
  const d = drawer();
  drawerState = { onClose, guard, opener: document.activeElement };
  d.className = "drawer" + (wide ? " wide" : "");
  d.innerHTML = html`
    <div class="drawer-inner">
      <div class="drawer-head">
        <h2 id="drawer-title">${title}</h2>
        <button type="button" class="btn icon ghost" data-close aria-label="Close panel">${icon("x")}</button>
      </div>
      <div class="drawer-body">${body}</div>
      ${foot ? html`<div class="drawer-foot">${foot}</div>` : ""}
    </div>`.toString();
  if (!d.open) d.showModal();
  d.querySelector("[data-close]").addEventListener("click", () => closeDrawer());
  d.onclick = (e) => { if (e.target === d) closeDrawer(); }; // backdrop click
  d.oncancel = (e) => { e.preventDefault(); closeDrawer(); };
  onMount?.(d);
  const first = d.querySelector(".drawer-body input:not([type=hidden]), .drawer-body select, .drawer-body textarea");
  (first || d.querySelector("[data-close]")).focus({ preventScroll: true });
  return d;
}

export function closeDrawer(force = false) {
  const d = drawer();
  if (!d.open) return;
  if (!force && drawerState?.guard?.()) {
    // Unsaved changes: ask inline instead of a blocking browser dialog
    if (d.querySelector(".guard")) return;
    const body = d.querySelector(".drawer-body");
    body.insertAdjacentHTML("afterbegin", html`<div class="banner guard" role="alert">${icon("alert")}
      <div style="flex:1"><p><strong>You have unsaved changes.</strong></p>
      <div class="actions" style="margin-top:8px"><button type="button" class="btn sm danger" data-discard>Discard changes</button>
      <button type="button" class="btn sm" data-keep>Keep editing</button></div></div></div>`.toString());
    body.scrollTop = 0;
    body.querySelector("[data-discard]").onclick = () => closeDrawer(true);
    body.querySelector("[data-keep]").onclick = () => body.querySelector(".guard").remove();
    body.querySelector("[data-keep]").focus();
    return;
  }
  const st = drawerState;
  drawerState = null;
  d.classList.add("closing");
  setTimeout(() => {
    d.close();
    d.classList.remove("closing");
    d.innerHTML = "";
    st?.onClose?.();
    if (st?.opener?.isConnected) st.opener.focus({ preventScroll: true });
  }, 170);
}

// ---------------------------------------------------------------- forms
function opt(o) { return typeof o === "string" ? { value: o, label: o } : o; }

export function fieldHtml(f, value) {
  const id = "f-" + f.name;
  const v = value ?? f.default ?? "";
  const req = f.required ? raw(' required aria-required="true"') : "";
  const desc = f.hint ? raw(` aria-describedby="${id}-hint"`) : "";
  let control;
  switch (f.type) {
    case "textarea":
      control = html`<textarea class="textarea" id="${id}" name="${f.name}" rows="${f.rows || 3}" placeholder="${f.placeholder || ""}"${req}${desc}>${v}</textarea>`;
      break;
    case "select":
      control = html`<select class="select" id="${id}" name="${f.name}"${req}${desc}>
        ${f.placeholder ? html`<option value="">${f.placeholder}</option>` : ""}
        ${(f.options || []).map(opt).map((o) => html`<option value="${o.value}" ${String(o.value) === String(v) ? "selected" : ""}>${o.label}</option>`)}
      </select>`;
      break;
    case "money":
      control = html`<div class="money-input"><input class="input" id="${id}" name="${f.name}" type="number" inputmode="decimal" step="0.01" min="0" value="${v}"${req}${desc}></div>`;
      break;
    case "checkbox":
      return html`<div class="field ${f.span ? "span-2" : ""}"><label class="check"><input type="checkbox" id="${id}" name="${f.name}" ${v ? "checked" : ""}> <span>${f.label}</span></label>
        ${f.hint ? html`<span class="hint" id="${id}-hint">${f.hint}</span>` : ""}<span class="error" hidden></span></div>`;
    case "tags":
      control = html`<input class="input" id="${id}" name="${f.name}" value="${Array.isArray(v) ? v.join(", ") : v}" placeholder="${f.placeholder || "Comma separated"}"${desc}>`;
      break;
    default:
      control = html`<input class="input" id="${id}" name="${f.name}" type="${f.type || "text"}" value="${v}"
        ${f.placeholder ? raw(`placeholder="${esc(f.placeholder)}"`) : ""} ${f.step ? raw(`step="${f.step}"`) : ""}
        ${f.min != null ? raw(`min="${f.min}"`) : ""} ${f.max != null ? raw(`max="${f.max}"`) : ""}
        ${f.autocomplete ? raw(`autocomplete="${f.autocomplete}"`) : ""}${req}${desc}>`;
  }
  return html`<div class="field ${f.span ? "span-2" : ""}" data-field="${f.name}">
    <label for="${id}">${f.label}${f.required ? raw(' <span aria-hidden="true" style="color:var(--ember)">*</span>') : ""}</label>
    ${control}
    ${f.hint ? html`<span class="hint" id="${id}-hint">${f.hint}</span>` : ""}
    <span class="error" id="${id}-err" hidden></span>
  </div>`;
}

export function readForm(root, fields) {
  const out = {};
  for (const f of fields) {
    const el = root.querySelector(`[name="${f.name}"]`);
    if (!el) continue;
    if (f.type === "checkbox") out[f.name] = el.checked;
    else if (f.type === "number" || f.type === "money") out[f.name] = el.value === "" ? 0 : Number(el.value);
    else if (f.type === "tags") out[f.name] = el.value.split(",").map((s) => s.trim()).filter(Boolean);
    else out[f.name] = el.value.trim();
  }
  return out;
}

export function showErrors(root, err) {
  $$(".field.invalid", root).forEach((f) => { f.classList.remove("invalid"); const e = f.querySelector(".error"); if (e) e.hidden = true; });
  root.querySelector(".form-error")?.remove();
  const fields = err.fields || {};
  let first = null;
  for (const [k, msg] of Object.entries(fields)) {
    const f = root.querySelector(`[data-field="${k}"]`);
    if (!f) continue;
    f.classList.add("invalid");
    const e = f.querySelector(".error");
    e.hidden = false;
    e.innerHTML = `${icon("alert", "sm")}${esc(msg)}`;
    const input = f.querySelector("input,select,textarea");
    input?.setAttribute("aria-invalid", "true");
    input?.setAttribute("aria-describedby", e.id);
    first ||= input;
  }
  const unplaced = Object.keys(fields).filter((k) => !root.querySelector(`[data-field="${k}"]`));
  if (!Object.keys(fields).length || unplaced.length) {
    const msg = unplaced.length ? unplaced.map((k) => fields[k]).join(" ") : err.message;
    root.insertAdjacentHTML("afterbegin", html`<div class="banner bad form-error" role="alert">${icon("alert")}<span>${msg}</span></div>`.toString());
  }
  (first || root.querySelector(".form-error"))?.focus?.();
  announce(err.message + " " + Object.values(fields).join(" "));
}

/**
 * Opens a drawer form. onSubmit(values) may throw ApiError; field errors render inline.
 * Returns nothing; closes itself on success.
 */
export function openForm({ title, fields, values = {}, submitLabel = "Save", onSubmit, onDelete, deleteLabel = "Delete", intro = "", wide = false, layout = "grid-2" }) {
  let dirty = false;
  const body = html`<form class="${layout}" novalidate id="drawer-form">${intro ? html`<div class="span-2">${intro}</div>` : ""}${fields.map((f) => fieldHtml(f, values[f.name]))}<button type="submit" hidden></button></form>`;
  const foot = html`
    ${onDelete ? html`<button type="button" class="btn danger left" data-delete>${icon("trash", "sm")}${deleteLabel}</button>` : ""}
    <button type="button" class="btn ghost" data-cancel>Cancel</button>
    <button type="button" class="btn primary" data-submit>${submitLabel}</button>`;
  openDrawer({
    title, body, foot, wide,
    guard: () => dirty,
    onMount(d) {
      const form = d.querySelector("form");
      form.addEventListener("input", () => (dirty = true));
      const submit = d.querySelector("[data-submit]");
      const go = async (e) => {
        e?.preventDefault();
        const vals = readForm(form, fields);
        // Client-side required check, mirrored by the server
        const missing = {};
        for (const f of fields) if (f.required && (vals[f.name] === "" || vals[f.name] == null)) missing[f.name] = `${f.label} is required.`;
        if (Object.keys(missing).length) return showErrors(form, { message: "Some fields need attention.", fields: missing });
        submit.classList.add("loading");
        try {
          await onSubmit(vals);
          dirty = false;
          closeDrawer(true);
        } catch (err) {
          if (err instanceof ApiError) showErrors(form, err); else { console.error(err); errorToast(err); }
        } finally { submit.classList.remove("loading"); }
      };
      form.addEventListener("submit", go);
      submit.addEventListener("click", go);
      d.querySelector("[data-cancel]").addEventListener("click", () => closeDrawer());
      const del = d.querySelector("[data-delete]");
      if (del) armDelete(del, async () => {
        try { await onDelete(); dirty = false; closeDrawer(true); } catch (err) { showErrors(form, err); }
      });
    },
  });
}

/** Two-step destructive button: first click arms it ("Click again to confirm"), second click runs. */
export function armDelete(btn, run) {
  const original = btn.innerHTML;
  let armed = false, t;
  btn.addEventListener("click", async () => {
    if (!armed) {
      armed = true;
      btn.classList.add("armed");
      btn.innerHTML = `${icon("alert", "sm")}Click again to confirm`;
      announce("Press again to confirm deletion.");
      t = setTimeout(() => { armed = false; btn.classList.remove("armed"); btn.innerHTML = original; }, 3500);
      return;
    }
    clearTimeout(t);
    btn.classList.add("loading");
    await run();
    btn.classList.remove("loading");
  });
}

// ---------------------------------------------------------------- data table
/**
 * columns: [{ key, label, num, sort (fn row→value), render (fn row→html), cls }]
 * opts: { sort: {key, dir}, selectable, selected (Set), href (fn row→hash), caption }
 */
export function table(columns, rows, opts = {}) {
  const { sort = {}, selectable = false, selected = new Set(), href, caption = "" } = opts;
  const allOn = selectable && rows.length && rows.every((r) => selected.has(r.id));
  const someOn = selectable && rows.some((r) => selected.has(r.id));
  return html`<div class="table-wrap"><table class="data">
    ${caption ? html`<caption class="sr-only">${caption}</caption>` : ""}
    <thead><tr>
      ${selectable ? html`<th class="check-cell" scope="col"><label class="check"><input type="checkbox" data-select-all ${allOn ? "checked" : ""} ${!allOn && someOn ? raw("data-indeterminate") : ""} aria-label="Select all ${rows.length} rows on this page"></label></th>` : ""}
      ${columns.map((c) => {
        const active = sort.key === c.key;
        const ariaSort = active ? raw(` aria-sort="${sort.dir === 1 ? "ascending" : "descending"}"`) : "";
        return html`<th scope="col" class="${c.num ? "num" : ""} ${c.cls || ""}"${ariaSort}>
          ${c.sort ? html`<button type="button" data-sort="${c.key}">${c.label}<span class="sort">${icon(active && sort.dir === -1 ? "down" : active ? "up" : "sort", "sm")}</span></button>` : c.label}
        </th>`;
      })}
    </tr></thead>
    <tbody>
      ${rows.map((r) => html`<tr class="${href ? "clickable" : ""} ${selected.has(r.id) ? "selected" : ""}" data-id="${r.id}" ${href ? raw(`data-href="${esc(href(r))}"`) : ""}>
        ${selectable ? html`<td class="check-cell"><label class="check"><input type="checkbox" data-select="${r.id}" ${selected.has(r.id) ? "checked" : ""} aria-label="Select row"></label></td>` : ""}
        ${columns.map((c) => html`<td class="${c.num ? "num" : ""} ${c.cls || ""}">${c.render ? c.render(r) : r[c.key]}</td>`)}
      </tr>`)}
    </tbody></table></div>`;
}

/** Wires sort headers, selection checkboxes and row navigation for a rendered table. */
export function wireTable(root, { onSort, selected, onSelect, rows }) {
  $$("[data-indeterminate]", root).forEach((el) => (el.indeterminate = true));
  root.addEventListener("click", (e) => {
    const s = e.target.closest("[data-sort]");
    if (s) return onSort?.(s.dataset.sort);
    if (e.target.closest("a, button, input, select, label, .row-actions")) return;
    const tr = e.target.closest("tr[data-href]");
    if (tr) location.hash = tr.dataset.href;
  });
  root.addEventListener("change", (e) => {
    if (!selected) return;
    if (e.target.matches("[data-select-all]")) {
      rows().forEach((r) => (e.target.checked ? selected.add(r.id) : selected.delete(r.id)));
      onSelect?.();
    } else if (e.target.matches("[data-select]")) {
      const id = e.target.dataset.select;
      e.target.checked ? selected.add(id) : selected.delete(id);
      onSelect?.();
    }
  });
}

export function pager(page, pages, total, label) {
  if (pages <= 1) return html`<div class="table-foot"><span>${total} ${label}</span></div>`;
  return html`<div class="table-foot"><span>Page ${page} of ${pages} · ${total} ${label}</span>
    <div class="pager">
      <button type="button" class="btn sm" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>${icon("left", "sm")}Previous</button>
      <button type="button" class="btn sm" data-page="${page + 1}" ${page >= pages ? "disabled" : ""}>Next${icon("right", "sm")}</button>
    </div></div>`;
}

// ---------------------------------------------------------------- menu
export function openMenu(anchor, items) {
  closeMenu();
  const m = document.createElement("div");
  m.className = "menu";
  m.setAttribute("role", "menu");
  m.innerHTML = items.map((it, i) => it.sep ? "<hr>" : it.head ? `<div class="menu-head" role="presentation"><b>${esc(it.head)}</b><span>${esc(it.sub || "")}</span></div>` :
    `<button type="button" role="menuitem" data-i="${i}" class="${it.danger ? "danger" : ""}">${it.icon ? icon(it.icon, "sm") : ""}${esc(it.label)}</button>`).join("");
  document.body.appendChild(m);
  const z = zoom();
  const b = anchor.getBoundingClientRect();
  const r = { top: b.top / z, bottom: b.bottom / z, right: b.right / z };
  const vw = innerWidth / z, vh = innerHeight / z;
  const w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(r.right - w, vw - w - 8)) + "px";
  m.style.top = (r.bottom + h + 6 > vh ? r.top - h - 6 : r.bottom + 6) + "px";
  const btns = $$("button", m);
  btns[0]?.focus();
  m.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    closeMenu();
    items[+b.dataset.i].onClick?.();
  });
  m.addEventListener("keydown", (e) => {
    const i = btns.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); btns[(i + 1) % btns.length].focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length].focus(); }
    if (e.key === "Escape" || e.key === "Tab") { closeMenu(); anchor.focus(); }
  });
  setTimeout(() => document.addEventListener("pointerdown", outside), 0);
  function outside(e) { if (!m.contains(e.target)) closeMenu(); }
  m._outside = outside;
}
export function closeMenu() {
  const m = $(".menu");
  if (!m) return;
  document.removeEventListener("pointerdown", m._outside);
  m.remove();
}

// ---------------------------------------------------------------- tooltip (charts)
/** Current interface zoom from the text-size preference (CSS zoom on <body>). */
export const zoom = () => parseFloat(getComputedStyle(document.body).zoom) || 1;
export function tip(e, content) {
  const t = $("#tooltip");
  if (!content) { t.classList.remove("show"); return; }
  t.innerHTML = content;
  t.classList.add("show");
  const pad = 14, w = t.offsetWidth, h = t.offsetHeight;
  const z = zoom();
  let x = e.clientX / z + pad, y = e.clientY / z - h - pad;
  if (x + w > innerWidth / z - 8) x = e.clientX / z - w - pad;
  if (y < 8) y = e.clientY / z + pad;
  t.style.left = x + "px";
  t.style.top = y + "px";
}

export const moneyCell = (n) => html`<span class="num">${money(n)}</span>`;
