// Per-device display and accessibility preferences, plus the opt-in UI sounds.
// Stored in localStorage: accessibility needs belong to the person and their screen, not the shared data.

const KEY = "kw.prefs";
export const DEFAULTS = {
  theme: "system",      // system | light | dark
  contrast: "system",   // system | normal | high
  text: "md",           // md | lg | xl
  font: "brand",        // brand | readable
  density: "compact",   // compact | comfortable
  links: "auto",        // auto | underline
  motion: "system",     // system | reduce | full
  sounds: false,
  welcomed: false,
};

let prefs = { ...DEFAULTS, ...read() };
function read() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } }

export const getPrefs = () => ({ ...prefs });
export function setPref(k, v) {
  prefs[k] = v;
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* private mode */ }
  apply();
}
export function resetPrefs() {
  const welcomed = prefs.welcomed;
  prefs = { ...DEFAULTS, welcomed };
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {}
  apply();
}

const mqDark = matchMedia("(prefers-color-scheme: dark)");
const mqContrast = matchMedia("(prefers-contrast: more)");
const mqMotion = matchMedia("(prefers-reduced-motion: reduce)");
[mqDark, mqContrast, mqMotion].forEach((m) => m.addEventListener?.("change", apply));

export function apply() {
  const d = document.documentElement.dataset;
  d.theme = prefs.theme === "system" ? (mqDark.matches ? "dark" : "light") : prefs.theme;
  d.contrast = prefs.contrast === "system" ? (mqContrast.matches ? "high" : "normal") : prefs.contrast;
  d.text = prefs.text;
  d.font = prefs.font;
  d.density = prefs.density;
  d.links = prefs.links;
  d.motion = prefs.motion === "system" ? (mqMotion.matches ? "reduce" : "full") : prefs.motion;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", d.theme === "dark" ? "#0E0A07" : "#1E1611");
  window.dispatchEvent(new CustomEvent("prefs-change"));
}

export const reducedMotion = () => document.documentElement.dataset.motion === "reduce";

// ---------------------------------------------------------------- sound (WebAudio, synthesised: nothing to license)
let ctx;
function tone(freq, start, dur, gain = 0.06, type = "sine") {
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  const t0 = ctx.currentTime + start;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);          // soft attack
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);     // natural decay
  o.connect(g).connect(ctx.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}
/** Named cues from SPEC.md's exposure sheet. Silent unless the user switched sounds on. */
export function sound(name) {
  if (!prefs.sounds) return;
  try {
    if (name === "paid") { tone(659.25, 0, 0.22); tone(987.77, 0.07, 0.32); }
    else if (name === "won") { tone(523.25, 0, 0.2); tone(659.25, 0.06, 0.22); tone(783.99, 0.12, 0.36); }
    else if (name === "tick") tone(1800, 0, 0.05, 0.035, "triangle");
    else if (name === "drop") tone(220, 0, 0.09, 0.05, "triangle");
  } catch { /* audio blocked */ }
}
