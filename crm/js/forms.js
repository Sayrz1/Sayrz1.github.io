// Entity forms shared by every view and the command palette.
import { S, save, remove, accountsSorted, contactName } from "./store.js";
import { openForm, toast } from "./ui.js";
import { addDays, html } from "./util.js";
import { sound } from "./prefs.js";

const teamOptions = () => S.team.map((u) => ({ value: u.id, label: u.name }));
const accountOptions = () => accountsSorted().map((a) => ({ value: a.id, label: a.name }));

export function accountForm(acc = {}) {
  const editing = !!acc.id;
  openForm({
    title: editing ? `Edit ${acc.name}` : "New client",
    values: { status: "Lead", type: "Corporate", ownerId: S.settings.currentUserId, reorderDays: 14, ...acc },
    fields: [
      { name: "name", label: "Business name", required: true, span: 2, autocomplete: "organization" },
      { name: "type", label: "Type", type: "select", options: S.enums.accountTypes },
      { name: "status", label: "Status", type: "select", options: S.enums.accountStatuses },
      { name: "ownerId", label: "Client owner", type: "select", options: teamOptions() },
      { name: "reorderDays", label: "Usually books every (days)", type: "number", min: 0, hint: "Flags the client on Today when they go quiet." },
      { name: "address", label: "Street address", span: 2, autocomplete: "street-address" },
      { name: "city", label: "Town or city", autocomplete: "address-level2" },
      { name: "postcode", label: "Postcode", autocomplete: "postal-code" },
      { name: "phone", label: "Phone", type: "tel", autocomplete: "tel" },
      { name: "email", label: "Email", type: "email", autocomplete: "email" },
      { name: "website", label: "Website", span: 2 },
      { name: "kit", label: "Travel preferences", span: 2, placeholder: "e.g. E-Class, chauffeur in a suit, still water" },
      { name: "tags", label: "Tags", type: "tags", span: 2, hint: "Separate with commas, e.g. Account, Airport" },
      { name: "notes", label: "Notes", type: "textarea", span: 2, placeholder: "Pick-up instructions, billing notes, history…" },
    ],
    submitLabel: editing ? "Save changes" : "Create account",
    async onSubmit(v) {
      const saved = await save("accounts", { ...v, id: acc.id });
      toast(editing ? "Account updated" : `${saved.name} added`);
      if (!editing) location.hash = `#/accounts/${saved.id}`;
    },
    onDelete: editing ? async () => {
      await remove("accounts", acc.id);
      toast(`${acc.name} deleted`);
      location.hash = "#/accounts";
    } : null,
    deleteLabel: "Delete account",
  });
}

export function contactForm(c = {}) {
  const editing = !!c.id;
  openForm({
    title: editing ? `Edit ${contactName(c)}` : "New contact",
    values: c,
    fields: [
      { name: "firstName", label: "First name", required: true, autocomplete: "given-name" },
      { name: "lastName", label: "Last name", autocomplete: "family-name" },
      { name: "accountId", label: "Account", type: "select", options: accountOptions(), required: true, placeholder: "Choose an account", span: 2 },
      { name: "role", label: "Role", placeholder: "e.g. Travel manager" },
      { name: "phone", label: "Phone", type: "tel", autocomplete: "tel" },
      { name: "email", label: "Email", type: "email", span: 2, autocomplete: "email" },
      { name: "primary", label: "Primary contact (invoices are addressed to them)", type: "checkbox", span: 2 },
    ],
    submitLabel: editing ? "Save changes" : "Add contact",
    async onSubmit(v) { await save("contacts", { ...v, id: c.id }); toast(editing ? "Contact updated" : "Contact added"); },
    onDelete: editing ? async () => { await remove("contacts", c.id); toast("Contact removed"); } : null,
  });
}

export function dealForm(d = {}) {
  const editing = !!d.id;
  const contacts = S.contacts.filter((c) => !d.accountId || c.accountId === d.accountId);
  openForm({
    title: editing ? "Edit deal" : "New deal",
    values: { stage: "New", ownerId: S.settings.currentUserId, expectedClose: addDays(S.today, 30), ...d },
    fields: [
      { name: "title", label: "What's the deal?", required: true, span: 2, placeholder: "e.g. 12-month airport transfer account" },
      { name: "accountId", label: "Account", type: "select", options: accountOptions(), required: true, placeholder: "Choose an account", span: 2 },
      { name: "value", label: "Annual value", type: "money", hint: "Expected 12-month revenue, ex VAT." },
      { name: "stage", label: "Stage", type: "select", options: S.enums.dealStages },
      { name: "expectedClose", label: "Expected close", type: "date" },
      { name: "ownerId", label: "Owner", type: "select", options: teamOptions() },
      { name: "contactId", label: "Main contact", type: "select", options: contacts.map((c) => ({ value: c.id, label: contactName(c) })), placeholder: "None", span: 2 },
      { name: "lostReason", label: "If lost, why?", span: 2, placeholder: "Helps spot patterns in Reports" },
    ],
    submitLabel: editing ? "Save changes" : "Create deal",
    async onSubmit(v) {
      const wasWon = d.stage === "Won";
      await save("deals", { ...v, id: d.id });
      if (v.stage === "Won" && !wasWon) sound("won");
      toast(editing ? "Deal updated" : "Deal created");
    },
    onDelete: editing ? async () => { await remove("deals", d.id); toast("Deal deleted"); } : null,
  });
}

export function taskForm(t = {}) {
  const editing = !!t.id;
  openForm({
    title: editing ? "Edit task" : "New task",
    values: { priority: "Normal", type: "Call", due: S.today, assigneeId: S.settings.currentUserId, ...t },
    fields: [
      { name: "title", label: "Task", required: true, span: 2 },
      { name: "accountId", label: "Client", type: "select", options: accountOptions(), placeholder: "No client", span: 2 },
      { name: "due", label: "Due", type: "date" },
      { name: "assigneeId", label: "Assigned to", type: "select", options: teamOptions() },
      { name: "type", label: "Type", type: "select", options: S.enums.taskTypes },
      { name: "priority", label: "Priority", type: "select", options: S.enums.taskPriorities },
    ],
    submitLabel: editing ? "Save changes" : "Add task",
    async onSubmit(v) { await save("tasks", { ...v, id: t.id }); toast(editing ? "Task updated" : "Task added"); },
    onDelete: editing ? async () => { await remove("tasks", t.id); toast("Task deleted"); } : null,
  });
}

export function productForm(p = {}) {
  const editing = !!p.id;
  openForm({
    title: editing ? `Edit ${p.name}` : "New service",
    values: { category: "Airport transfers", unit: "trip", vatRate: 20, active: true, ...p },
    fields: [
      { name: "name", label: "Service name", required: true, span: 2 },
      { name: "sku", label: "SKU", required: true, placeholder: "GT-…" },
      { name: "category", label: "Category", type: "select", options: S.enums.productCategories },
      { name: "price", label: "Price", type: "money" },
      { name: "unit", label: "Sold per", placeholder: "trip, hour, day…" },
      { name: "vatRate", label: "VAT rate", type: "select", options: [{ value: 0, label: "0% (zero-rated, e.g. vehicles with 10+ seats)" }, { value: 5, label: "5% (reduced)" }, { value: 20, label: "20% (standard: chauffeur hire, extras)" }], span: 2 },
      { name: "description", label: "Description", type: "textarea", span: 2 },
      { name: "active", label: "Available to add to invoices", type: "checkbox", span: 2 },
    ],
    submitLabel: editing ? "Save changes" : "Add service",
    async onSubmit(v) { v.vatRate = Number(v.vatRate); await save("products", { ...v, id: p.id }); toast(editing ? "Service updated" : "Service added"); },
    onDelete: editing ? async () => { await remove("products", p.id); toast("Service deleted"); } : null,
  });
}

export function activityForm(accountId) {
  openForm({
    title: "Log activity",
    values: { accountId, type: "Call" },
    fields: [
      { name: "accountId", label: "Account", type: "select", options: accountOptions(), required: true, span: 2 },
      { name: "type", label: "Type", type: "select", options: S.enums.activityTypes.filter((t) => t !== "System") },
      { name: "date", label: "When", type: "datetime-local", default: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) },
      { name: "summary", label: "What happened?", type: "textarea", required: true, span: 2 },
    ],
    submitLabel: "Log it",
    async onSubmit(v) { await save("activities", { ...v, userId: S.settings.currentUserId }); toast("Activity logged"); },
  });
}

export const newInvoiceFor = (accountId) => (location.hash = `#/invoices/new${accountId ? `?account=${accountId}` : ""}`);
export { html };
