import { S, api, mutate, load, save, remove, person, isAdmin, signOut, me } from "../store.js";
import { html, download } from "../util.js";
import { icon } from "../icons.js";
import { fieldHtml, readForm, showErrors, toast, errorToast, openForm, armDelete, avatar } from "../ui.js";
import { a11yControls, wireA11y } from "../a11y.js";
import { ApiError } from "../store.js";

export const title = "Settings";

const COMPANY = [
  { name: "companyName", label: "Registered company name", span: 2 },
  { name: "tradingName", label: "Trading name (shown large on invoices)" },
  { name: "website", label: "Website" },
  { name: "addressLine1", label: "Address line 1", span: 2 },
  { name: "addressLine2", label: "Address line 2" },
  { name: "postcode", label: "Postcode" },
  { name: "email", label: "Accounts email", type: "email" },
  { name: "phone", label: "Phone", type: "tel" },
  { name: "companyNumber", label: "Companies House number" },
  { name: "vatNumber", label: "VAT registration number", placeholder: "GB 123 4567 89" },
];
const INVOICING = [
  { name: "invoicePrefix", label: "Invoice number prefix", hint: "Numbers look like KW-2026-0412." },
  { name: "paymentTermsDays", label: "Default payment terms (days)", type: "number", min: 0 },
  { name: "bankName", label: "Bank", span: 2 },
  { name: "sortCode", label: "Sort code", placeholder: "00-00-00" },
  { name: "accountNumber", label: "Account number" },
  { name: "invoiceNote", label: "Footer note on every invoice", type: "textarea", span: 2 },
];

export function render(el) {
  const s = S.settings;
  const admin = isAdmin();
  const lock = admin ? "" : "disabled";
  const adminNote = admin ? "" : html`<p class="banner info" style="margin-bottom:14px">${icon("shield")}<span>Only an admin can change these. Ask Sama Eldesouki.</span></p>`;
  el.innerHTML = html`
    <div class="page-head"><div><h1 class="page-title">Settings</h1><p class="page-sub">Company details, invoicing, your team, and how the app looks for you.</p></div></div>
    <div class="settings-grid">
      <nav class="settings-nav" aria-label="Settings sections">
        <a href="#display" data-jump>Display & accessibility</a><a href="#company" data-jump>Company</a><a href="#invoicing" data-jump>Invoicing & payment</a>
        <a href="#team" data-jump>Team</a><a href="#data" data-jump>Data & backup</a>
      </nav>
      <div>
        <section class="panel settings-section" id="display" aria-labelledby="h-display">
          <div class="panel-head"><h2 class="panel-title" id="h-display">${icon("access")}Display & accessibility</h2></div>
          <div class="panel-body"><p class="muted" style="margin-bottom:14px">Saved on this device only, so each person can set the app up the way they need it.</p>
            <div class="form-stack" id="a11y">${a11yControls()}</div></div>
        </section>

        <section class="panel settings-section" id="company" aria-labelledby="h-company">
          <div class="panel-head"><h2 class="panel-title" id="h-company">Company</h2></div>
          <div class="panel-body">${adminNote}<form class="grid-2" data-settings-form="company" novalidate><fieldset ${lock} style="display:contents;border:0">${COMPANY.map((f) => fieldHtml(f, s[f.name]))}
            ${admin ? html`<div class="span-2"><button type="submit" class="btn primary">Save company details</button></div>` : ""}</fieldset></form></div>
        </section>

        <section class="panel settings-section" id="invoicing" aria-labelledby="h-inv">
          <div class="panel-head"><h2 class="panel-title" id="h-inv">Invoicing & payment</h2></div>
          <div class="panel-body">${adminNote}<form class="grid-2" data-settings-form="invoicing" novalidate><fieldset ${lock} style="display:contents;border:0">${INVOICING.map((f) => fieldHtml(f, s[f.name]))}</fieldset>
            <div class="span-2" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${admin ? html`<button type="submit" class="btn primary">Save invoicing</button>` : ""}
            <span class="subtle" style="font-size:12.5px">Next invoice number: <span class="mono">${s.invoicePrefix}-${S.today.slice(0, 4)}-${String(s.nextInvoiceNumber).padStart(4, "0")}</span></span></div></form></div>
        </section>

        <section class="panel settings-section" id="team" aria-labelledby="h-team">
          <div class="panel-head"><h2 class="panel-title" id="h-team">Team <span class="n">${S.team.length}</span></h2>
            ${admin ? html`<button type="button" class="btn sm" data-add-user>${icon("plus", "sm")}Add person</button>` : ""}</div>
          <div class="panel-body">
            <div class="banner ok" style="margin-bottom:14px">${icon("user")}<div style="flex:1;display:flex;gap:12px;align-items:center;flex-wrap:wrap;justify-content:space-between">
              <p>Signed in as <strong>${me().name}</strong> (${me().email}) · ${admin ? "Admin" : "Member"}</p>
              <span class="actions"><button type="button" class="btn sm" data-edit-user="${me().id}">${icon("edit", "sm")}Profile & password</button>
              <button type="button" class="btn sm" data-signout>${icon("logout", "sm")}Sign out</button></span></div></div>
            ${S.team.map((u) => html`<div class="team-row">${avatar(u.id, "lg")}
              <div style="flex:1;min-width:0"><div style="font-weight:700;display:flex;gap:8px;align-items:center;flex-wrap:wrap">${u.name}${u.access === "admin" ? html`<span class="chip plain s-new">Admin</span>` : ""}${u.id === s.currentUserId ? html`<span class="chip plain s-active">You</span>` : ""}</div><div class="subtle" style="font-size:13px">${u.role} · ${u.email}</div></div>
              <span class="subtle" style="font-size:13px">${S.accounts.filter((a) => a.ownerId === u.id).length} accounts</span>
              ${admin || u.id === s.currentUserId ? html`<button type="button" class="btn sm icon ghost" data-edit-user="${u.id}" aria-label="Edit ${u.name}">${icon("edit", "sm")}</button>` : ""}</div>`)}
          </div>
        </section>

        <section class="panel settings-section" id="data" aria-labelledby="h-data">
          <div class="panel-head"><h2 class="panel-title" id="h-data">Data & backup</h2></div>
          <div class="panel-body form-stack">
            <p class="muted">Everything lives in <span class="mono">data/crm.json</span> next to the app. Download a backup before big changes.</p>
            <div class="actions">
              <button type="button" class="btn" data-backup>${icon("download", "sm")}Download full backup (JSON)</button>
              ${["accounts", "contacts", "deals", "invoices", "products", "tasks", "activities"].map((c) => html`<a class="btn sm ghost" href="/api/export/${c}.csv">${c[0].toUpperCase() + c.slice(1)} CSV</a>`)}
            </div>
            ${admin ? html`<div class="banner bad" style="margin:6px 0 0">${icon("alert")}<div style="flex:1"><p><strong>Reset demo data.</strong> Replaces everything with fresh sample data dated around today. This can't be undone.</p>
              <button type="button" class="btn sm danger" style="margin-top:8px" data-reset>${icon("refresh", "sm")}Reset demo data</button></div></div>` : ""}
          </div>
        </section>
      </div>
    </div>`.toString();

  wireA11y(el.querySelector("#a11y"));

  el.querySelectorAll("[data-settings-form]").forEach((form) => {
    const fields = form.dataset.settingsForm === "company" ? COMPANY : INVOICING;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = form.querySelector("[type=submit]");
      btn.classList.add("loading");
      try {
        const v = readForm(form, fields);
        if (v.paymentTermsDays < 0) throw new ApiError(400, { error: "Check the form.", fields: { paymentTermsDays: "Terms can't be negative." } });
        await mutate(api.put("/api/settings", v));
        toast("Settings saved");
      } catch (err) { err instanceof ApiError ? showErrors(form, err) : errorToast(err); }
      finally { btn.classList.remove("loading"); }
    });
  });

  const reset = el.querySelector("[data-reset]");
  if (reset) armDelete(reset, async () => {
    try { await mutate(api.post("/api/reset")); toast("Demo data reset"); } catch (err) { errorToast(err); }
  });
  el.querySelector("[data-signout]").addEventListener("click", () => signOut());
  if (new URLSearchParams(location.hash.split("?")[1] || "").get("section") === "team")
    requestAnimationFrame(() => el.querySelector("#team").scrollIntoView({ block: "start" }));

  el.addEventListener("click", (e) => {
    const j = e.target.closest("[data-jump]");
    if (j) { e.preventDefault(); const t = el.querySelector(j.getAttribute("href")); t.scrollIntoView({ behavior: "smooth" }); t.querySelector("h2")?.setAttribute("tabindex", "-1"); t.querySelector("h2")?.focus({ preventScroll: true }); }
    if (e.target.closest("[data-backup]")) download("/api/backup");
    if (e.target.closest("[data-add-user]")) userForm();
    const u = e.target.closest("[data-edit-user]");
    if (u) userForm(S.byId[u.dataset.editUser]);
  });
}

// Avatar colours: all carry white initials at 4.5:1 or better
const COLOURS = ["#1F4FC4", "#AE1857", "#00756A", "#6A3DAF", "#B3500A", "#7A4A22", "#3D5470"];
const COLOUR_NAMES = ["Cobalt", "Magenta", "Teal", "Purple", "Orange", "Brown", "Slate"];
function userForm(u = {}) {
  const admin = isAdmin();
  const self = u.id && u.id === S.settings.currentUserId;
  openForm({
    title: u.id ? (self ? "Your profile" : `Edit ${u.name}`) : "Add a team member",
    values: { colour: COLOURS[S.team.length % COLOURS.length], access: "member", ...u, password: "" },
    fields: [
      { name: "name", label: "Full name", required: true, span: 2 },
      { name: "role", label: "Job title" },
      { name: "email", label: "Sign-in email", type: "email", required: true },
      { name: "colour", label: "Avatar colour", type: "select", options: COLOURS.map((c, i) => ({ value: c, label: COLOUR_NAMES[i] })) },
      ...(admin && !self ? [{ name: "access", label: "Access", type: "select", options: [{ value: "member", label: "Member: everyday CRM work" }, { value: "admin", label: "Admin: also settings, team and data" }] }] : []),
      { name: "password", label: u.id ? "New password" : "Password", type: "password", span: 2, autocomplete: "new-password",
        hint: u.id ? "Leave blank to keep the current one. At least 8 characters." : "Leave blank to use the demo password, greythorn." },
    ],
    async onSubmit(v) {
      if (!v.password) delete v.password;
      await save("team", { ...v, id: u.id });
      toast(u.id ? (v.password ? "Saved. Their other sessions were signed out." : "Saved") : `${v.name} added. They can sign in now.`);
    },
    onDelete: u.id && admin && !self ? async () => { await remove("team", u.id); toast(`${u.name} removed and signed out`); } : null,
    deleteLabel: "Remove",
  });
}
export { load };
