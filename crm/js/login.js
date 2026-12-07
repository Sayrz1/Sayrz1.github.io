// Sign-in page: lists demo accounts and signs in (demo: nothing is checked).
import { icon } from "./icons.js";
import { esc, initials } from "./util.js";

const $ = (s) => document.querySelector(s);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduce";

// ---------------------------------------------------------------- notices and errors
function notice(text, tone = "info") {
  const n = $("#notice");
  if (!text) { n.hidden = true; return; }
  n.className = `banner ${tone}`;
  n.innerHTML = `${icon(tone === "bad" ? "alert" : tone === "ok" ? "check" : "info")}<p>${esc(text)}</p>`;
  n.hidden = false;
}

function fieldError(name, msg) {
  const f = $(`#f-${name}`), e = $(`#${name}-err`), input = $(`#${name}`);
  f.classList.toggle("invalid", !!msg);
  input.setAttribute("aria-invalid", msg ? "true" : "false");
  e.hidden = !msg;
  e.innerHTML = msg ? `${icon("alert", "sm")}${esc(msg)}` : "";
}

const params = new URLSearchParams(location.search);
if (params.has("signedout")) notice("You've signed out. See you next shift.", "ok");
if (params.has("expired")) notice("Your session ended, so we signed you out. Sign in again to carry on where you were.", "info");
if (params.has("signedout") || params.has("expired")) history.replaceState(null, "", "login.html");

// ---------------------------------------------------------------- sign in
let busy = false;
async function signIn(email, password, remember, trigger) {
  if (busy) return;
  fieldError("email", ""); fieldError("password", "");

  busy = true;
  const btn = trigger || $("#submit");
  btn.classList.add("loading");
  btn.setAttribute("aria-busy", "true");
  try {
    const res = await fetch("/api/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, remember }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      notice(`Signed in as ${data.name}. Opening the CRM…`, "ok");
      location.replace("./");
      return;
    }
    if (res.status === 429) notice(data.error, "bad");
    else if (data.fields) {
      for (const [k, v] of Object.entries(data.fields)) if (k === "email" || k === "password") fieldError(k, v);
      $("#form").classList.remove("shake"); void $("#form").offsetWidth; if (!reduce) $("#form").classList.add("shake");
      $("#password").select();
    } else notice(data.error || "Sign-in failed. Please try again.", "bad");
  } catch {
    notice("Something went wrong loading the demo. Reload the page and try again.", "bad");
  } finally {
    busy = false;
    btn.classList.remove("loading");
    btn.removeAttribute("aria-busy");
  }
}

$("#form").addEventListener("submit", (e) => {
  e.preventDefault();
  signIn($("#email").value.trim(), $("#password").value, $("#remember").checked);
});

// Show / hide password, and warn about Caps Lock
const pw = $("#password"), tog = $("#pw-toggle");
const paintToggle = () => {
  const shown = pw.type === "text";
  tog.innerHTML = icon(shown ? "eyeoff" : "eye").toString();
  tog.setAttribute("aria-label", shown ? "Hide password" : "Show password");
  tog.setAttribute("aria-pressed", String(shown));
};
tog.addEventListener("click", () => { pw.type = pw.type === "password" ? "text" : "password"; paintToggle(); pw.focus(); });
paintToggle();
for (const ev of ["keydown", "keyup"]) pw.addEventListener(ev, (e) => { $("#caps").hidden = !e.getModifierState?.("CapsLock"); });

// ---------------------------------------------------------------- demo accounts
async function demoUsers() {
  const list = $("#demo-list");
  try {
    const users = await (await fetch("/api/demo-users")).json();
    list.innerHTML = users.map((u) => `<li><button type="button" class="demo-user" data-email="${esc(u.email)}" style="--uc:${esc(u.colour)}">
      <span class="avatar lg" style="background:${esc(u.colour)}" aria-hidden="true">${esc(initials(u.name))}</span>
      <span><span class="nm">${esc(u.name)}${u.access === "admin" ? '<span class="badge">Admin</span>' : ""}</span><span class="rl">${esc(u.role)}</span></span>
      <span class="go" aria-hidden="true">${icon("right")}</span>
      <span class="sr-only">Sign in as ${esc(u.name)}</span>
    </button></li>`).join("");
    list.removeAttribute("aria-busy");
    list.addEventListener("click", (e) => {
      const b = e.target.closest(".demo-user");
      if (!b) return;
      $("#email").value = b.dataset.email;
      signIn(b.dataset.email, "", $("#remember").checked, b);
    });
  } catch {
    list.innerHTML = `<li class="subtle">Demo accounts couldn't load. Press Sign in to carry on as Sama Eldesouki.</li>`;
  }
}

demoUsers();
$("#email").focus({ preventScroll: true });
