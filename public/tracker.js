/* ORKr money tracker, shared by team packs. Three modes:
   - savings  (Trips): first price seen versus the price booked, against a budget.
   - earnings (garage selling): estimated value versus the sold price, toward an earnings target.
   - monthly  (streaming): each service's monthly price and status (keep, rotate, cancel), with monthly and yearly savings.
   Pure math and data. Local only. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api; else root.OrkrTracker = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const r2 = (n) => Math.round(n * 100) / 100;
  const num = (v) => { if (v === "" || v == null) return null; const n = Number(String(v).replace(/[$,\s]/g, "")); return isFinite(n) && n >= 0 ? r2(n) : null; };
  const money = (n, cents) => (n == null || isNaN(n) ? "" : (n < 0 ? "-" : "") + "$" + Math.abs(cents ? r2(n) : Math.round(n)).toLocaleString("en-US", cents ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {}));
  const STATUS = { keep: "Keep", rotate: "Rotate", cancel: "Cancel" };
  const MODES = {
    savings: { label: "Savings tracker", a: "First price seen", b: "Booked price", done: "Booked" },
    earnings: { label: "Earnings tracker", a: "Estimated value", b: "Sold for", done: "Sold" },
    monthly: { label: "Monthly savings tracker", a: "Monthly price", b: null, done: null }
  };
  function create(mode, opts) { opts = opts || {}; return { mode, target: num(opts.target), items: (opts.items || []).map((x) => item(x)) }; }
  function item(x) {
    return { id: x.id || "i" + Math.random().toString(36).slice(2, 8), label: String(x.label || "").trim().slice(0, 40), kind: x.kind || "other",
      first: num(x.first), booked: num(x.booked), booked_at: x.booked_at || null, status: STATUS[x.status] ? x.status : "keep" };
  }
  function add(tr, label, extra) { const l = String(label || "").trim(); if (!l) return null; const it = item(Object.assign({ label: l }, extra || {})); tr.items.push(it); return it; }
  function remove(tr, id) { tr.items = tr.items.filter((x) => x.id !== id); }
  function find(tr, id) { return tr.items.find((x) => x.id === id) || null; }
  function setA(tr, id, v) { const it = find(tr, id); if (it) it.first = num(v); return it; }
  // Booked (savings) or sold (earnings). Returns the gain: saved for savings, above estimate for earnings.
  function complete(tr, id, v, now) {
    const it = find(tr, id), p = num(v); if (!it || p == null) return null;
    it.booked = p; it.booked_at = (now ? new Date(now) : new Date()).toISOString();
    if (it.first == null) it.first = p;
    return { item: it, gain: tr.mode === "earnings" ? it.booked - it.first : it.first - it.booked };
  }
  function undo(tr, id) { const it = find(tr, id); if (it) { it.booked = null; it.booked_at = null; } return it; }
  function setStatus(tr, id, st) { const it = find(tr, id); if (it && STATUS[st]) it.status = st; return it; }
  function summarize(tr) {
    const its = tr.items || [], target = tr.target != null ? tr.target : null;
    if (tr.mode === "monthly") {
      const all = its.reduce((s, x) => s + (x.first || 0), 0);
      const keep = its.filter((x) => x.status === "keep").reduce((s, x) => s + (x.first || 0), 0);
      // A rotated service is paid about half the months, so it counts as half saved. Canceled counts in full.
      const rot = its.filter((x) => x.status === "rotate").reduce((s, x) => s + (x.first || 0), 0);
      const cut = its.filter((x) => x.status === "cancel").reduce((s, x) => s + (x.first || 0), 0);
      const saved = r2(cut + rot / 2), now = r2(all - saved);
      return { mode: "monthly", before: r2(all), now, saved, yearly: r2(saved * 12), count: its.length, kept: its.filter((x) => x.status === "keep").length,
        target, pct: target ? Math.min(100, Math.round((saved / target) * 100)) : null };
    }
    let gain = 0, done = 0, total = 0, pending = 0;
    its.forEach((x) => {
      if (x.booked != null) { done++; total += x.booked; if (x.first != null) gain += tr.mode === "earnings" ? x.booked - x.first : x.first - x.booked; }
      else if (x.first != null) pending += x.first;
    });
    if (tr.mode === "earnings") {
      return { mode: "earnings", earned: r2(total), aboveEstimate: r2(gain), pending: r2(pending), sold: done, count: its.length, target,
        pct: target ? Math.min(100, Math.round((total / target) * 100)) : null, left: target != null ? r2(Math.max(0, target - total)) : null };
    }
    const projected = total + pending;
    return { mode: "savings", saved: r2(gain), spent: r2(total), pending: r2(pending), projected: r2(projected), budget: target, booked: done, count: its.length,
      left: target != null ? r2(target - total) : null,
      pctSpent: target ? Math.min(100, Math.round((total / target) * 100)) : null,
      pctProjected: target ? Math.min(100, Math.round((projected / target) * 100)) : null,
      over: target != null && projected > target ? r2(projected - target) : 0 };
  }
  function markdown(tr) {
    const M = MODES[tr.mode], s = summarize(tr), L = [`## ${M.label}`, ""];
    if (tr.mode === "monthly") {
      L.push("| Service | Monthly price | Plan |", "| --- | --- | --- |");
      tr.items.forEach((x) => L.push(`| ${x.label} | ${x.first != null ? money(x.first, true) : "-"} | ${STATUS[x.status]} |`));
      L.push("", `**Before:** ${money(s.before, true)} a month. **After:** ${money(s.now, true)} a month. **Saving:** ${money(s.saved, true)} a month (${money(s.yearly)} a year).`);
      return L;
    }
    L.push(`| Item | ${M.a} | ${M.b} |`, "| --- | --- | --- |");
    tr.items.forEach((x) => L.push(`| ${x.label} | ${x.first != null ? money(x.first) : "-"} | ${x.booked != null ? money(x.booked) : "not yet"} |`));
    L.push("", tr.mode === "earnings" ? `**Earned:** ${money(s.earned)}${s.target ? ` of ${money(s.target)}` : ""}.` : `**Total saved:** ${money(s.saved)}. **Booked so far:** ${money(s.spent)}${s.budget ? ` of ${money(s.budget)} budget` : ""}.`);
    return L;
  }
  return { MODES, STATUS, num, money, create, item, add, remove, find, setA, complete, undo, setStatus, summarize, markdown };
});
