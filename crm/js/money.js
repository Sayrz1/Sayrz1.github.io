// Mirrors crm/Invoices.java exactly so on-screen totals match the PDF and CSV.
import { round2 } from "./util.js";

export function invoiceTotals(inv) {
  const discountPct = Math.max(0, Math.min(100, Number(inv.discountPct) || 0));
  let subtotal = 0;
  const byRate = new Map();
  for (const l of inv.lines || []) {
    const net = round2((Number(l.qty) || 0) * (Number(l.unitPrice) || 0));
    subtotal += net;
    const rate = Number(l.vatRate) || 0;
    byRate.set(rate, (byRate.get(rate) || 0) + net * (1 - discountPct / 100));
  }
  subtotal = round2(subtotal);
  let net = 0, vat = 0;
  const vatBreakdown = [...byRate.entries()].sort((a, b) => b[0] - a[0]).map(([rate, n]) => {
    const rn = round2(n), rv = round2((rn * rate) / 100);
    net += rn; vat += rv;
    return { rate, net: rn, vat: rv };
  });
  net = round2(net); vat = round2(vat);
  return { subtotal, discount: round2(subtotal - net), net, vat, total: round2(net + vat), vatBreakdown };
}

export const lineNet = (l) => round2((Number(l.qty) || 0) * (Number(l.unitPrice) || 0));
