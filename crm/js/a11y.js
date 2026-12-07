// Display & accessibility controls, rendered both in Settings and in the quick pop-over.
import { html } from "./util.js";
import { icon } from "./icons.js";
import { getPrefs, setPref, resetPrefs, sound } from "./prefs.js";
import { announce } from "./ui.js";

const GROUPS = [
  { key: "theme", label: "Theme", options: [["system", "Auto", "monitor"], ["light", "Light", "sun"], ["dark", "Dark", "moon"]],
    hint: "Auto follows your device." },
  { key: "contrast", label: "Contrast", options: [["system", "Auto"], ["normal", "Standard"], ["high", "High"]],
    hint: "High contrast uses black and white with bolder borders and focus rings." },
  { key: "text", label: "Text size", options: [["md", "Default"], ["lg", "Large"], ["xl", "Largest"]],
    hint: "Scales the whole interface so nothing gets cramped." },
  { key: "font", label: "Typeface", options: [["brand", "Standard"], ["readable", "Easy-read"]],
    hint: "Easy-read uses Atkinson Hyperlegible with wider spacing, designed for low vision and dyslexia." },
  { key: "density", label: "Spacing", options: [["compact", "Compact"], ["comfortable", "Roomy"]],
    hint: "Roomy makes every button and row at least 44px tall: easier on touchscreens and for tremors." },
  { key: "motion", label: "Motion", options: [["system", "Auto"], ["reduce", "Reduced"], ["full", "Full"]],
    hint: "Reduced turns off slides and animations. Auto follows your device setting." },
  { key: "links", label: "Links", options: [["auto", "Subtle"], ["underline", "Underlined"]],
    hint: "Always underline links so they don't rely on colour." },
];

export function a11yControls({ compact = false } = {}) {
  const p = getPrefs();
  return html`${GROUPS.map((g) => html`
    <div class="field" role="group" aria-labelledby="a11y-${g.key}${compact ? "-c" : ""}">
      <span class="label" id="a11y-${g.key}${compact ? "-c" : ""}">${g.label}</span>
      <div class="seg">${g.options.map(([v, label, ic]) => html`<button type="button" data-pref="${g.key}" data-value="${v}" aria-pressed="${p[g.key] === v}">${ic ? icon(ic, "sm") : ""}${label}</button>`)}</div>
      ${compact ? "" : html`<span class="hint">${g.hint}</span>`}
    </div>`)}
    <div class="field">
      <label class="switch"><input type="checkbox" data-pref-bool="sounds" ${p.sounds ? "checked" : ""}> <span>UI sounds (a soft chime when an invoice is paid or a deal is won)</span></label>
    </div>
    <div><button type="button" class="btn sm ghost" data-pref-reset>${icon("refresh", "sm")}Reset display settings</button></div>`;
}

/** Delegated handler: call with the container that holds a11yControls(). */
export function wireA11y(root) {
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pref]");
    if (b) {
      setPref(b.dataset.pref, b.dataset.value);
      root.querySelectorAll(`[data-pref="${b.dataset.pref}"]`).forEach((x) => x.setAttribute("aria-pressed", x.dataset.value === b.dataset.value));
      announce(`${b.closest("[role=group]").querySelector(".label").textContent}: ${b.textContent.trim()}`);
    }
    if (e.target.closest("[data-pref-reset]")) {
      resetPrefs();
      const p = getPrefs();
      root.querySelectorAll("[data-pref]").forEach((x) => x.setAttribute("aria-pressed", p[x.dataset.pref] === x.dataset.value));
      root.querySelectorAll("[data-pref-bool]").forEach((x) => (x.checked = !!p[x.dataset.prefBool]));
      announce("Display settings reset");
    }
  });
  root.addEventListener("change", (e) => {
    const k = e.target.dataset.prefBool;
    if (!k) return;
    setPref(k, e.target.checked);
    if (k === "sounds" && e.target.checked) sound("paid");
  });
}
