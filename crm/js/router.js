// Hash router. Filters live in the hash query so every view is linkable and survives refresh.
let guard = null;
export const setLeaveGuard = (fn) => (guard = fn);

export function parseHash() {
  const h = location.hash.replace(/^#\/?/, "");
  const [path, qs = ""] = h.split("?");
  return { parts: path.split("/").filter(Boolean), query: Object.fromEntries(new URLSearchParams(qs)) };
}
export const getQuery = () => parseHash().query;

/** Merge into the current query without adding a history entry. Empty values are removed. */
export function setQuery(changes) {
  const { parts, query } = parseHash();
  const q = { ...query, ...changes };
  for (const k of Object.keys(q)) if (q[k] === "" || q[k] == null) delete q[k];
  const qs = new URLSearchParams(q).toString();
  history.replaceState(null, "", `#/${parts.join("/")}${qs ? "?" + qs : ""}`);
}

export function navigate(hash, replace = false) {
  guard = null;
  if (replace) { history.replaceState(null, "", hash); window.dispatchEvent(new HashChangeEvent("hashchange")); }
  else location.hash = hash;
}

/** Returns true if navigation may proceed (asks when a view has unsaved changes). */
export function canLeave() {
  const msg = guard?.();
  if (!msg) return true;
  if (confirm(msg)) { guard = null; return true; }
  return false;
}
