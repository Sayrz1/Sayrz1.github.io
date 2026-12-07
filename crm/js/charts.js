// Inline SVG charts (dataviz rules: one hue for single series, 4px rounded data-ends on the baseline,
// recessive grid, hover tooltip on every mark, and a table view for screen readers and keyboard users).
import { html, raw, esc, moneyShort } from "./util.js";
import { tip } from "./ui.js";

function niceMax(v) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

/** Top-rounded bar path anchored to the baseline. */
function barPath(x, y, w, h, r = 4) {
  if (h <= 0) return "";
  r = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/**
 * Vertical bars. data: [{ label, value, hl, tip }]. fmt formats axis/labels.
 */
export function barChart(data, { height = 220, fmt = moneyShort, title = "Chart", labelEvery = 1, showValues = false } = {}) {
  const W = 720, H = height, padL = 46, padR = 8, padT = 14, padB = 26;
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const iw = W - padL - padR, ih = H - padT - padB;
  const step = iw / Math.max(1, data.length);
  const bw = Math.max(4, Math.min(38, step - 4)); // ≥2px surface gap between bars
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const y = (v) => padT + ih - (v / max) * ih;
  return html`<figure class="chart" style="margin:0">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}">
      <g class="grid">${ticks.map((t) => html`<line x1="${padL}" x2="${W - padR}" y1="${y(t)}" y2="${y(t)}"/>`)}</g>
      <g class="axis">${ticks.map((t) => html`<text x="${padL - 8}" y="${y(t) + 4}" text-anchor="end">${fmt(t)}</text>`)}</g>
      <g class="axis">${data.map((d, i) => (i % labelEvery === 0 || d.hl)
        ? html`<text x="${padL + step * i + step / 2}" y="${H - 6}" text-anchor="middle">${d.label}</text>` : "")}</g>
      ${data.map((d, i) => {
        const x = padL + step * i + (step - bw) / 2, top = y(d.value);
        return html`<g>
          <rect class="hit" x="${padL + step * i}" y="${padT}" width="${step}" height="${ih}" data-tip="${d.tip || `${esc(d.label)}: <b>${esc(fmt(d.value))}</b>`}" tabindex="0" aria-label="${d.label}: ${fmt(d.value)}"></rect>
          <path class="bar ${d.hl ? "hl" : ""}" d="${barPath(x, top, bw, padT + ih - top)}" pointer-events="none"></path>
          ${showValues && d.value > 0 ? html`<text class="val" x="${x + bw / 2}" y="${top - 5}" text-anchor="middle">${fmt(d.value)}</text>` : ""}
        </g>`;
      })}
    </svg>
    ${tableView(data, fmt, title)}
  </figure>`;
}

/** Horizontal ranked bars (magnitude, single hue) with direct value labels. */
export function hbarChart(data, { fmt = moneyShort, title = "Chart", href } = {}) {
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  return html`<figure class="chart" style="margin:0">
    <div role="list" aria-label="${title}" style="display:flex;flex-direction:column;gap:9px">
      ${data.map((d) => html`<div role="listitem" style="display:grid;grid-template-columns:minmax(110px,38%) 1fr auto;gap:10px;align-items:center"
            data-tip="${d.tip || `${esc(d.label)}: <b>${esc(fmt(d.value))}</b>`}">
        ${href ? html`<a href="${href(d)}" class="cell-main" style="font-weight:550;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${d.label}</a>`
               : html`<span style="font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${d.label}</span>`}
        <svg viewBox="0 0 100 10" preserveAspectRatio="none" style="height:12px;width:100%" aria-hidden="true">
          <rect x="0" y="0" width="100" height="10" rx="2" fill="var(--sunken)"></rect>
          <rect class="bar hl" x="0" y="0" width="${Math.max(0.8, (d.value / max) * 100)}" height="10" rx="2" style="fill:var(--chart-1)"></rect>
        </svg>
        <span class="num" style="font-size:12.5px;font-weight:600;min-width:58px;text-align:right">${fmt(d.value)}</span>
      </div>`)}
    </div>
  </figure>`;
}

/** Stacked ageing bar: ordered buckets use a sequential ember ramp, plus legend with values (never colour alone). */
export function ageingBar(buckets, fmt = moneyShort) {
  const total = buckets.reduce((a, b) => a + b.value, 0);
  if (total <= 0) return html`<p class="muted">Nothing outstanding. Every issued invoice is paid.</p>`;
  return html`<div class="ageing" role="img" aria-label="${buckets.map((b) => `${b.label} ${fmt(b.value)}`).join(", ")}">
      ${buckets.filter((b) => b.value > 0).map((b) => html`<span style="flex:${b.value};background:var(--age-${b.i})" data-tip="${`${esc(b.label)}: <b>${esc(fmt(b.value))}</b>`}"></span>`)}
    </div>
    <div class="legend">${buckets.map((b) => html`<span><i style="background:var(--age-${b.i})"></i>${b.label}<b>${fmt(b.value)}</b></span>`)}</div>`;
}

function tableView(data, fmt, title) {
  return html`<details class="table-view"><summary>View as table</summary>
    <table><caption class="sr-only">${title}</caption><thead><tr><th scope="col">Period</th><th scope="col">Value</th></tr></thead>
    <tbody>${data.map((d) => html`<tr><td>${d.label}</td><td>${fmt(d.value)}</td></tr>`)}</tbody></table></details>`;
}

/** One global listener renders tooltips for any [data-tip] element (mouse and keyboard focus). */
export function wireTooltips() {
  const show = (e) => {
    const el = e.target.closest?.("[data-tip]");
    if (!el) return tip(e, null);
    el.closest("g")?.querySelector(".bar")?.classList.add("hover");
    if (e.type === "focusin") {
      const r = el.getBoundingClientRect();
      tip({ clientX: r.left + r.width / 2, clientY: r.top }, el.dataset.tip);
    } else tip(e, el.dataset.tip);
  };
  const hide = (e) => {
    const el = e.target.closest?.("[data-tip]");
    el?.closest("g")?.querySelector(".bar")?.classList.remove("hover");
    tip(e, null);
  };
  document.addEventListener("pointermove", show);
  document.addEventListener("pointerout", hide);
  document.addEventListener("focusin", show);
  document.addEventListener("focusout", hide);
}
export { raw };
