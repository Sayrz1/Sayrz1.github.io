import { S, patch } from "../store.js";
import { html, raw, money, matches, by, debounce, download, sum, num } from "../util.js";
import { icon } from "../icons.js";
import { table, wireTable, empty, chip, errorToast, toast } from "../ui.js";
import { productForm } from "../forms.js";
import { getQuery, setQuery } from "../router.js";

export const title = "Services";

export function render(el) {
  // Units sold in the last 12 months, per product
  const sold = {};
  for (const inv of S.invoices) {
    if (inv.status === "Void" || inv.status === "Draft") continue;
    for (const l of inv.lines) if (l.productId) {
      const s = (sold[l.productId] ||= { qty: 0, net: 0 });
      s.qty += l.qty;
      s.net += l.qty * l.unitPrice;
    }
  }
  el.innerHTML = html`
    <div class="page-head">
      <div><h1 class="page-title">Services & rates</h1><p class="page-sub">Your rate card. Chauffeur hire carries 20% VAT; minicoach hire (10 or more seats) is zero-rated.</p></div>
      <div class="actions">
        <button type="button" class="btn" data-export>${icon("download", "sm")}Export rate card</button>
        <button type="button" class="btn primary" data-new>${icon("plus", "sm")}New service</button>
      </div>
    </div>
    <div class="toolbar">
      <div class="tabs" role="tablist" aria-label="Service category" id="cats"></div>
      <div class="spacer"></div>
      <div class="input-icon search">${icon("search", "sm")}<input class="input" type="search" id="q" placeholder="Name or SKU" aria-label="Search services"></div>
      <label class="check"><input type="checkbox" id="inactive"> Show unavailable</label>
    </div>
    <div id="results"></div>`;
  const q0 = getQuery();
  el.querySelector("#q").value = q0.q || "";
  el.querySelector("#inactive").checked = !!q0.inactive;
  const results = el.querySelector("#results");
  let rows = [];

  function update() {
    const q = getQuery();
    const cat = q.cat || "";
    const key = q.sort || "category", dir = q.dir === "desc" ? -1 : 1;
    const sorts = { category: (p) => S.enums.productCategories.indexOf(p.category) * 1000 + p.price / 10000, name: (p) => p.name, price: (p) => p.price, sold: (p) => sold[p.id]?.net || 0 };
    const base = S.products.filter((p) => (q.inactive || p.active !== false) && matches(q.q, p.name, p.sku, p.description));
    rows = base.filter((p) => !cat || p.category === cat).sort(by(sorts[key] || sorts.category, dir));
    el.querySelector("#cats").innerHTML = ["", ...S.enums.productCategories].map((c) =>
      html`<button type="button" role="tab" data-cat="${c}" aria-selected="${c === cat}">${c || "All"}<span class="n">${c ? base.filter((p) => p.category === c).length : base.length}</span></button>`).join("");
    const cols = [
      { key: "name", label: "Service", sort: true, render: (p) => html`<button type="button" style="all:unset;cursor:pointer" class="cell-main" data-edit="${p.id}">${p.name}</button><div class="cell-sub">${p.description || ""}</div>` },
      { key: "sku", label: "SKU", render: (p) => html`<span class="mono subtle">${p.sku}</span>` },
      { key: "category", label: "Category", sort: true, render: (p) => html`<span class="tag">${p.category}</span>` },
      { key: "price", label: "Price", num: true, sort: true, render: (p) => html`${money(p.price)} <span class="subtle">/ ${p.unit}</span>` },
      { key: "vat", label: "VAT", num: true, render: (p) => `${p.vatRate}%` },
      { key: "sold", label: "Booked (all time)", num: true, sort: true, render: (p) => sold[p.id] ? html`${num(Math.round(sold[p.id].qty))} ${p.unit}<div class="cell-sub">${money(sold[p.id].net)}</div>` : html`<span class="subtle">–</span>` },
      { key: "active", label: "Available", render: (p) => html`<label class="switch"><input type="checkbox" data-active="${p.id}" ${p.active !== false ? "checked" : ""} aria-label="${p.name} available"></label>` },
    ];
    results.innerHTML = rows.length ? table(cols, rows, { sort: { key, dir }, caption: "Services" }).toString()
      : html`<div class="panel">${empty("products", "No products here", "Try another category or search.")}</div>`.toString();
  }
  update();
  wireTable(results, { onSort: (k) => { const q = getQuery(); setQuery({ sort: k, dir: q.sort === k && q.dir !== "desc" ? "desc" : "asc" }); update(); } });
  el.querySelector("#q").addEventListener("input", debounce((e) => { setQuery({ q: e.target.value }); update(); }));
  el.querySelector("#inactive").addEventListener("change", (e) => { setQuery({ inactive: e.target.checked ? "1" : "" }); update(); });
  el.addEventListener("change", async (e) => {
    const id = e.target.dataset.active;
    if (!id) return;
    try { await patch("products", id, { active: e.target.checked }); toast(e.target.checked ? "Service available" : "Hidden from new invoices"); }
    catch (err) { errorToast(err); }
  });
  el.addEventListener("click", (e) => {
    const c = e.target.closest("[data-cat]");
    if (c) { setQuery({ cat: c.dataset.cat }); update(); }
    const ed = e.target.closest("[data-edit]");
    if (ed) productForm(S.byId[ed.dataset.edit]);
    if (e.target.closest("[data-new]")) productForm();
    if (e.target.closest("[data-export]")) download("/api/export/products.csv");
  });
}

export const newAction = () => productForm();
export { sum, chip, raw };
