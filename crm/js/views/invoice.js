import { S, api, mutate, patch, remove, accountName, primaryContact, contactName, accountsSorted } from "../store.js";
import { html, raw, money, ukDate, addDays, daysBetween, by, esc, plural } from "../util.js";
import { icon } from "../icons.js";
import { chip, toast, errorToast, announce, openDrawer, armDelete, showErrors, empty } from "../ui.js";
import { invoiceTotals, lineNet } from "../money.js";
import { getQuery, setLeaveGuard, navigate } from "../router.js";
import { sound } from "../prefs.js";
import { ApiError } from "../store.js";

export const title = "Invoice";

let draft = null;      // working copy
let original = "";     // JSON snapshot for dirty check

const blankLine = () => ({ productId: "", sku: "", description: "", qty: 1, unit: "", unitPrice: 0, vatRate: 0 });

export function render(el, { id }) {
  const isNew = id === "new";
  const existing = isNew ? null : S.byId[id];
  if (!isNew && !existing) {
    el.innerHTML = html`<div class="panel">${empty("invoices", "Invoice not found", "It may have been deleted.", html`<a class="btn" href="#/invoices">All invoices</a>`)}</div>`.toString();
    return;
  }
  // Keep unsaved edits across store refreshes of the same invoice; otherwise start fresh
  if (!draft || draft._key !== id || !isDirty()) {
    draft = isNew
      ? { _key: "new", accountId: getQuery().account || "", issueDate: S.today, dueDate: addDays(S.today, +S.settings.paymentTermsDays || 30), poNumber: "", discountPct: 0, notes: "", lines: [blankLine()], status: "Draft" }
      : { ...structuredClone(existing), _key: id };
    original = snapshot();
  }
  setLeaveGuard(() => isDirty() ? "This invoice has unsaved changes. Leave without saving?" : null);
  paint(el, isNew, existing);
}

const snapshot = () => JSON.stringify({ ...draft, _key: undefined, totals: undefined, displayStatus: undefined });
const isDirty = () => draft && snapshot() !== original;

function paint(el, isNew, existing) {
  const locked = !isNew && existing.status !== "Draft";
  const status = isNew ? "Draft" : existing.displayStatus;
  const acc = S.byId[draft.accountId];
  const contact = acc ? primaryContact(acc.id) : null;
  const t = invoiceTotals(draft);
  const lastOrder = acc ? S.invoices.filter((i) => i.accountId === acc.id && i.status !== "Void" && i.id !== existing?.id && i.lines.length).sort(by((i) => i.issueDate, -1))[0] : null;
  const products = S.products.filter((p) => p.active !== false);
  const cats = S.enums.productCategories.filter((c) => products.some((p) => p.category === c));

  el.innerHTML = html`
    <nav class="crumbs" aria-label="Breadcrumb"><a href="#/invoices">Invoices</a>${icon("right", "sm")}<span aria-current="page">${isNew ? "New invoice" : existing.number}</span></nav>
    <div class="page-head">
      <div>
        <h1 class="page-title">${isNew ? "New invoice" : html`<span class="mono" style="font-family:var(--font-display);font-size:inherit">${existing.number}</span>`}</h1>
        <p class="page-sub">${acc ? html`For <a href="#/accounts/${acc.id}">${acc.name}</a>${contact ? `, FAO ${contactName(contact)}` : ""}` : "Choose who it's for, add lines, then send."}</p>
      </div>
      <div class="actions">${chip(status)}</div>
    </div>

    ${locked ? html`<div class="banner info" role="note">${icon("info")}<p>${status === "Void" ? "This invoice is void and kept for your records." : "This invoice has been issued, so its lines and amounts are locked (HMRC expects issued invoices to stay unchanged). Duplicate it to make a corrected copy, or void it."}</p></div>` : ""}
    ${status === "Overdue" ? html`<div class="banner bad" role="note">${icon("alert")}<p><strong>${daysBetween(existing.dueDate, S.today)} days overdue.</strong> Send ${acc?.name || "them"} a <a href="/api/accounts/${existing.accountId}/statement.pdf" target="_blank" rel="noopener">statement</a> with a reminder.</p></div>` : ""}

    <div class="inv-grid">
      <div style="display:flex;flex-direction:column;gap:16px;min-width:0">
        <section class="panel" aria-labelledby="inv-det"><div class="panel-head"><h2 class="panel-title" id="inv-det">Details</h2></div>
          <div class="panel-body"><form id="inv-form" class="grid-3" novalidate onsubmit="return false">
            <div class="field span-2" data-field="accountId"><label for="i-acc">Bill to <span aria-hidden="true" style="color:var(--ember)">*</span></label>
              <select class="select" id="i-acc" name="accountId" ${locked ? "disabled" : ""} required>
                <option value="">Choose a client</option>
                ${accountsSorted().map((a) => html`<option value="${a.id}" ${a.id === draft.accountId ? "selected" : ""}>${a.name}${a.status === "Churned" ? " (churned)" : ""}</option>`)}
              </select><span class="error" hidden></span></div>
            <div class="field" data-field="poNumber"><label for="i-po">Customer PO</label><input class="input" id="i-po" name="poNumber" value="${draft.poNumber || ""}" placeholder="Optional"></div>
            <div class="field" data-field="issueDate"><label for="i-issue">Issue date</label><input class="input" type="date" id="i-issue" name="issueDate" value="${draft.issueDate}" ${locked ? "disabled" : ""}></div>
            <div class="field" data-field="dueDate"><label for="i-due">Due date</label><input class="input" type="date" id="i-due" name="dueDate" value="${draft.dueDate}" ${status === "Void" || status === "Paid" ? "disabled" : ""}>
              <span class="hint">${[7, 14, 30].map((n) => html`<button type="button" class="clear-filters" style="padding:0 4px" data-terms="${n}">${n} days</button>`)}</span></div>
            <div class="field" data-field="discountPct"><label for="i-disc">Discount</label>
              <div style="position:relative"><input class="input" type="number" id="i-disc" name="discountPct" min="0" max="100" step="0.5" value="${draft.discountPct || 0}" ${locked ? "disabled" : ""} style="padding-right:28px;text-align:right"><span style="position:absolute;right:11px;top:50%;transform:translateY(-50%);color:var(--ink-3)">%</span></div>
              <span class="error" hidden></span></div>
          </form></div>
        </section>

        <section class="panel" aria-labelledby="inv-lines">
          <div class="panel-head"><h2 class="panel-title" id="inv-lines">Lines <span class="n">${draft.lines.length}</span></h2>
            ${!locked && lastOrder ? html`<button type="button" class="btn sm" data-repeat title="Copy lines from ${lastOrder.number}">${icon("refresh", "sm")}Repeat last order (${ukDate(lastOrder.issueDate)})</button>` : ""}</div>
          <div class="panel-body" style="overflow-x:auto">
            <table class="lines"><caption class="sr-only">Invoice lines</caption>
              <thead><tr><th scope="col">Item</th><th scope="col" class="num">Qty</th><th scope="col" class="num">Unit price</th><th scope="col">VAT</th><th scope="col" class="num">Amount</th>${locked ? "" : raw('<th scope="col"><span class="sr-only">Remove</span></th>')}</tr></thead>
              <tbody>${draft.lines.map((l, i) => locked ? html`
                <tr class="line-row"><td><div style="font-weight:550">${l.description}</div>${l.sku ? html`<div class="mono subtle" style="font-size:11.5px">${l.sku}</div>` : ""}</td>
                  <td class="num" style="padding-top:12px">${l.qty} ${l.unit}</td><td class="num" style="padding-top:12px">${money(l.unitPrice)}</td><td style="padding-top:12px">${l.vatRate}%</td>
                  <td class="line-total" style="padding-top:12px">${money(lineNet(l))}</td></tr>` : html`
                <tr class="line-row" data-line="${i}">
                  <td><div class="line-desc">
                    <label class="sr-only" for="l-p-${i}">Service for line ${i + 1}</label>
                    <select class="select" id="l-p-${i}" data-l="productId">
                      <option value="">Custom item…</option>
                      ${cats.map((c) => html`<optgroup label="${c}">${products.filter((p) => p.category === c).map((p) => html`<option value="${p.id}" ${p.id === l.productId ? "selected" : ""}>${p.name} · ${money(p.price)}/${p.unit}</option>`)}</optgroup>`)}
                    </select>
                    <div data-field="lines.${i}.description"><label class="sr-only" for="l-d-${i}">Description for line ${i + 1}</label>
                      <input class="input" id="l-d-${i}" data-l="description" value="${l.description}" placeholder="Description shown on the invoice"><span class="error" hidden></span></div>
                  </div></td>
                  <td data-field="lines.${i}.qty"><label class="sr-only" for="l-q-${i}">Quantity</label><input class="input qty" id="l-q-${i}" type="number" inputmode="decimal" min="0" step="0.5" data-l="qty" value="${l.qty}">
                    ${l.unit ? html`<div class="subtle" style="font-size:11.5px;text-align:right;margin-top:3px">${l.unit}</div>` : ""}<span class="error" hidden></span></td>
                  <td><label class="sr-only" for="l-u-${i}">Unit price</label><div class="money-input price"><input class="input" id="l-u-${i}" type="number" inputmode="decimal" min="0" step="0.01" data-l="unitPrice" value="${l.unitPrice}"></div></td>
                  <td><label class="sr-only" for="l-v-${i}">VAT rate</label><select class="select vat" id="l-v-${i}" data-l="vatRate">${[0, 5, 20].map((r) => html`<option value="${r}" ${+l.vatRate === r ? "selected" : ""}>${r}%</option>`)}</select></td>
                  <td class="line-total" data-total="${i}">${money(lineNet(l))}</td>
                  <td style="padding-top:12px"><button type="button" class="btn sm icon ghost" data-remove="${i}" aria-label="Remove line ${i + 1}" ${draft.lines.length === 1 ? "disabled" : ""}>${icon("trash", "sm")}</button></td>
                </tr>`)}
              </tbody>
            </table>
            ${locked ? "" : html`<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
              <button type="button" class="btn sm" data-add>${icon("plus", "sm")}Add line</button>
              ${quickAdds(acc).map((p) => html`<button type="button" class="btn sm ghost" data-quick="${p.id}">${icon("plus", "sm")}${p.name}</button>`)}
            </div>`}
          </div>
        </section>

        <section class="panel" aria-labelledby="inv-notes"><div class="panel-head"><h2 class="panel-title" id="inv-notes">Notes</h2></div>
          <div class="panel-body"><label class="sr-only" for="i-notes">Notes on the invoice</label>
            <textarea class="textarea" id="i-notes" data-notes placeholder="Shown on the PDF above your standard footer, e.g. journey dates and passenger names" ${status === "Void" ? "disabled" : ""}>${draft.notes || ""}</textarea>
            <p class="hint subtle" style="margin-top:6px;font-size:12px">Standard footer: “${S.settings.invoiceNote}”</p></div>
        </section>
      </div>

      <aside class="inv-side" aria-label="Totals and actions">
        <section class="panel"><div class="panel-body" style="padding-top:16px">
          <div class="status-steps" aria-label="Progress">${["Draft", "Sent", "Paid"].map((s, i) => html`${i ? icon("right") : ""}<span class="${stepOn(status, s) ? "on" : ""}">${s}</span>`)}</div>
          <div class="totals" id="totals" aria-live="polite" style="margin-top:12px">${totalsHtml(t, status)}</div>
        </div></section>
        <section class="panel"><div class="panel-body" style="padding-top:16px;display:flex;flex-direction:column;gap:8px" id="inv-actions">
          ${actionsHtml(isNew, existing, status)}
        </div></section>
        ${!isNew ? html`<p class="subtle" style="font-size:12px;padding:0 4px">${existing.updatedAt ? `Last changed ${ukDate(existing.updatedAt.slice(0, 10))}. ` : ""}Tip: press <kbd>Ctrl</kbd> <kbd>S</kbd> to save.</p>` : html`<p class="subtle" style="font-size:12px;padding:0 4px">The invoice number is assigned when you first save.</p>`}
      </aside>
    </div>`.toString();

  wire(el, isNew, existing, locked);
}

const stepOn = (status, s) => ({ Draft: ["Draft"], Sent: ["Draft", "Sent"], Overdue: ["Draft", "Sent"], Paid: ["Draft", "Sent", "Paid"], Void: [] }[status] || []).includes(s);

function totalsHtml(t, status) {
  return html`
    <div class="row"><span>Subtotal</span><span>${money(t.subtotal)}</span></div>
    ${t.discount > 0 ? html`<div class="row"><span>Discount (${draft.discountPct}%)</span><span>−${money(t.discount)}</span></div>` : ""}
    <div class="row"><span>Net</span><span>${money(t.net)}</span></div>
    ${t.vatBreakdown.map((b) => html`<div class="row"><span>VAT ${b.rate}% on ${money(b.net)}</span><span>${money(b.vat)}</span></div>`)}
    <div class="grand ${status === "Paid" ? "paid" : ""}"><span>${status === "Paid" ? "Paid" : "Total due"}</span><strong>${money(t.total)}</strong></div>`;
}

function actionsHtml(isNew, inv, status) {
  if (isNew) return html`<button type="button" class="btn primary" data-a="save">${icon("check", "sm")}Save draft</button>
    <button type="button" class="btn" data-a="save-send">${icon("send", "sm")}Save and mark as sent</button>`;
  const pdf = html`<div style="display:flex;gap:8px"><button type="button" class="btn" style="flex:1" data-a="preview">${icon("eye", "sm")}Preview PDF</button>
    <a class="btn" style="flex:1" href="/api/invoices/${inv.id}/pdf?download=1">${icon("download", "sm")}Download</a></div>`;
  const dup = html`<button type="button" class="btn ghost" data-a="duplicate">${icon("copy", "sm")}Duplicate</button>`;
  switch (status) {
    case "Draft": return html`<button type="button" class="btn primary" data-a="send">${icon("send", "sm")}Mark as sent</button>
      <button type="button" class="btn" data-a="save">${icon("check", "sm")}Save changes</button>${pdf}${dup}
      <button type="button" class="btn danger" data-a="delete">${icon("trash", "sm")}Delete draft</button>`;
    case "Sent": case "Overdue": return html`
      <div class="field"><label for="paid-on">Payment received on</label><input class="input" type="date" id="paid-on" value="${S.today}" max="${S.today}"></div>
      <button type="button" class="btn primary" data-a="paid">${icon("paid", "sm")}Mark as paid</button>
      <button type="button" class="btn" data-a="save">${icon("check", "sm")}Save notes & due date</button>${pdf}${dup}
      <div style="display:flex;gap:8px"><button type="button" class="btn ghost" style="flex:1" data-a="draft">Back to draft</button>
      <button type="button" class="btn danger" style="flex:1" data-a="void">Void</button></div>`;
    case "Paid": return html`${pdf}<button type="button" class="btn" data-a="unpaid">Mark as unpaid</button>${dup}`;
    default: return html`${pdf}${dup}`;
  }
}

/** Services this client books most, for one-click adding. */
function quickAdds(acc) {
  if (!acc) return [];
  const count = {};
  for (const inv of S.invoices) if (inv.accountId === acc.id) for (const l of inv.lines) if (l.productId) count[l.productId] = (count[l.productId] || 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => S.byId[id]).filter((p) => p && p.active !== false && !draft.lines.some((l) => l.productId === p.id));
}

function wire(el, isNew, existing, locked) {
  const refreshTotals = () => {
    const status = isNew ? "Draft" : existing.displayStatus;
    el.querySelector("#totals").innerHTML = totalsHtml(invoiceTotals(draft), status).toString();
  };
  // Fresh container per repaint so listeners never stack up
  const repaint = () => { const f = el.cloneNode(false); el.replaceWith(f); paint(f, isNew, existing); };
  const $id = (x) => document.getElementById(x);

  el.querySelector("#inv-form").addEventListener("input", (e) => {
    const n = e.target.name;
    if (!n) return;
    draft[n] = n === "discountPct" ? Number(e.target.value) || 0 : e.target.value;
    if (n === "issueDate" && e.target.value) draft.dueDate = addDays(e.target.value, +S.settings.paymentTermsDays || 30), (el.querySelector("#i-due").value = draft.dueDate);
    if (n === "discountPct") refreshTotals();
  });
  el.querySelector("#i-acc")?.addEventListener("change", repaint);
  el.querySelector("[data-notes]").addEventListener("input", (e) => (draft.notes = e.target.value));

  el.addEventListener("input", (e) => {
    const row = e.target.closest("[data-line]");
    const k = e.target.dataset.l;
    if (!row || !k || k === "productId") return;
    const l = draft.lines[+row.dataset.line];
    l[k] = ["qty", "unitPrice", "vatRate"].includes(k) ? Number(e.target.value) || 0 : e.target.value;
    el.querySelector(`[data-total="${row.dataset.line}"]`).textContent = money(lineNet(l));
    refreshTotals();
  });
  el.addEventListener("change", (e) => {
    const row = e.target.closest("[data-line]");
    if (!row) return;
    const k = e.target.dataset.l;
    if (k === "vatRate") { draft.lines[+row.dataset.line].vatRate = Number(e.target.value); refreshTotals(); }
    if (k === "productId") {
      const p = S.byId[e.target.value];
      const l = draft.lines[+row.dataset.line];
      if (p) Object.assign(l, { productId: p.id, sku: p.sku, description: p.name, unit: p.unit, unitPrice: p.price, vatRate: p.vatRate });
      else Object.assign(l, { productId: "", sku: "", unit: "" });
      repaint();
      $id(`l-q-${row.dataset.line}`)?.focus();
      $id(`l-q-${row.dataset.line}`)?.select();
    }
  });

  el.addEventListener("click", async (e) => {
    const terms = e.target.closest("[data-terms]");
    if (terms) { draft.dueDate = addDays(draft.issueDate || S.today, +terms.dataset.terms); el.querySelector("#i-due").value = draft.dueDate; announce(`Due ${ukDate(draft.dueDate)}`); }
    if (e.target.closest("[data-add]")) { draft.lines.push(blankLine()); repaint(); $id(`l-p-${draft.lines.length - 1}`)?.focus(); }
    const q = e.target.closest("[data-quick]");
    if (q) {
      const p = S.byId[q.dataset.quick];
      const emptyIdx = draft.lines.findIndex((l) => !l.description && !l.productId);
      const line = { productId: p.id, sku: p.sku, description: p.name, qty: 1, unit: p.unit, unitPrice: p.price, vatRate: p.vatRate };
      if (emptyIdx >= 0) draft.lines[emptyIdx] = line; else draft.lines.push(line);
      repaint();
    }
    const rm = e.target.closest("[data-remove]");
    if (rm) { draft.lines.splice(+rm.dataset.remove, 1); repaint(); announce("Line removed"); }
    if (e.target.closest("[data-repeat]")) {
      const last = S.invoices.filter((i) => i.accountId === draft.accountId && i.status !== "Void" && i.id !== existing?.id && i.lines.length).sort(by((i) => i.issueDate, -1))[0];
      if (last) {
        draft.lines = structuredClone(last.lines);
        draft.discountPct = last.discountPct || 0;
        repaint();
        toast(`Copied ${plural(last.lines.length, "line")} from ${last.number}`);
      }
    }
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a) action(a, e.target.closest("[data-a]"));
  });

  const del = el.querySelector('[data-a="delete"]');
  if (del) {
    del.removeAttribute("data-a");
    armDelete(del, async () => {
      try { await remove("invoices", existing.id); original = snapshot(); draft = null; toast("Draft deleted"); navigate("#/invoices"); }
      catch (err) { errorToast(err); }
    });
  }

  async function action(a, btn) {
    btn?.classList.add("loading");
    try {
      if (a === "save" || a === "save-send") {
        const saved = await persist();
        if (a === "save-send") await patch("invoices", saved.id, { status: "Sent" });
        toast(isNew ? `Draft ${saved.number} created` : "Saved");
        if (isNew) { draft = null; navigate(`#/invoices/${saved.id}`, true); }
      }
      if (a === "send") { await persist(); await patch("invoices", existing.id, { status: "Sent" }); toast(`${existing.number} marked as sent`); flip(); }
      if (a === "paid") {
        const on = el.querySelector("#paid-on").value || S.today;
        await patch("invoices", existing.id, { status: "Paid", paidDate: on });
        sound("paid");
        toast(`${existing.number} paid. Nice.`, { undo: () => patch("invoices", existing.id, { status: "Sent" }) });
        flip();
      }
      if (a === "unpaid") { await patch("invoices", existing.id, { status: "Sent" }); toast("Marked as unpaid"); }
      if (a === "draft") { await patch("invoices", existing.id, { status: "Draft" }); toast("Back to draft. You can edit it again."); }
      if (a === "void") { await patch("invoices", existing.id, { status: "Void" }); toast(`${existing.number} voided`); }
      if (a === "duplicate") {
        if (isDirty()) await persist();
        const copy = await mutate(api.post(`/api/invoices/${existing.id}/duplicate`));
        draft = null;
        toast(`Copied to new draft ${copy.number}`);
        navigate(`#/invoices/${copy.id}`);
      }
      if (a === "preview") {
        if (isDirty() && existing.status === "Draft") await persist();
        openDrawer({ title: `${existing.number} preview`, wide: true,
          body: html`<iframe class="pdf-frame" style="height:calc(100dvh - 180px)" src="/api/invoices/${existing.id}/pdf#view=FitH" title="PDF preview of ${existing.number}"></iframe>`,
          foot: html`<a class="btn primary" href="/api/invoices/${existing.id}/pdf?download=1">${icon("download", "sm")}Download PDF</a>` });
      }
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) showErrors(el.querySelector(".inv-grid"), err);
      else errorToast(err);
    } finally { btn?.classList.remove("loading"); }
  }

  async function persist() {
    const clean = draft.lines.filter((l) => l.description || l.productId || l.unitPrice);
    if (!draft.accountId) throw new ApiError(400, { error: "Choose who the invoice is for.", fields: { accountId: "Choose who the invoice is for." } });
    if (!clean.length && !locked) throw new ApiError(400, { error: "Add at least one line." });
    const body = locked
      ? { poNumber: draft.poNumber, notes: draft.notes, dueDate: draft.dueDate }
      : { accountId: draft.accountId, issueDate: draft.issueDate, dueDate: draft.dueDate, poNumber: draft.poNumber, discountPct: draft.discountPct, notes: draft.notes, lines: clean };
    const saved = await mutate(isNew ? api.post("/api/invoices", body) : api.put(`/api/invoices/${existing.id}`, body));
    draft = { ...structuredClone(saved), _key: saved.id };
    original = snapshot();
    return saved;
  }

  function flip() {
    requestAnimationFrame(() => document.querySelector(".page-head .chip")?.classList.add("flip"));
  }

  el.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      if (!existing || existing.status !== "Void") action("save", el.querySelector('[data-a="save"]'));
    }
  });
}

export function leave() { setLeaveGuard(null); }
export const isDirtyExport = () => isDirty();
export const newAction = () => navigate("#/invoices/new");
export { esc, accountName };
