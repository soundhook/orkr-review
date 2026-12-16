/* ORKr billing sheet (Stripe TEST mode, every user). Talks to this browser's plan through same-origin
   /api/plan/billing/* (the plan cookie). No key, no sign-in. Opens from the Menu entry once a plan is on, from ?billing=1,
   or from OrkrBilling.open(). Return trips from Checkout use ?billing=success|cancel|portal.
   Someone without a plan or a past purchase is sent to the plans (OrkrPaywall) instead. */
(function (root) {
  "use strict";
  const doc = root.document;
  const bp = (/[?&]billing=([a-z0-9]+)/.exec(location.search) || [])[1] || "";


  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const svg = (p, s) => `<svg viewBox="0 0 24 24" width="${s || 20}" height="${s || 20}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const IC = {
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>', 18),
    chev: svg('<path d="M9 6l6 6-6 6"/>', 18),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 14),
    big: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 30),
    lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>', 16),
    week: svg('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>', 18),
    goals: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".5"/>', 18),
    moon: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z"/>', 18)
  };
  let el = null, ent = null, view = "load", note = "", busy = false, lastFocus = null, finishing = false;
  const day = (sec) => { try { return new Date(sec * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); } catch (e) { return ""; } };

  async function api(path, body) {
    const r = await fetch(path, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body || {}) });
    let j = {}; try { j = await r.json(); } catch (e) { /* empty */ }
    return { status: r.status, json: j };
  }
  async function refresh(sessionId) {
    const r = await api("/api/plan/billing/status", sessionId ? { session_id: sessionId } : {});
    if (r.status === 401) { ent = null; view = "free"; return null; } // no plan in this browser yet
    if (r.status !== 200) { view = "down"; return null; }
    ent = r.json; view = "ready"; markUpgrade(); if (ent.pro) watchUpgrade(); return ent;
  }
  // Once this browser has a plan, every Upgrade entry reads "Your plan" and opens this sheet instead of the paywall.
  function markUpgrade() {
    if (!ent || !ent.pro) return;
    doc.querySelectorAll("[data-paywall]").forEach((b) => {
      b.removeAttribute("data-paywall"); b.setAttribute("data-billing-open", ""); b.classList.add("is-pro");
      const w = doc.createTreeWalker(b, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) if (/Upgrade/.test(n.nodeValue)) { n.nodeValue = n.nodeValue.replace("Upgrade", "Your plan"); break; }
    });
  }
  let mo = null;
  function watchUpgrade() {
    if (mo || !root.MutationObserver) return;
    let t = null; mo = new MutationObserver(() => { clearTimeout(t); t = setTimeout(markUpgrade, 60); });
    mo.observe(doc.body, { childList: true, subtree: true });
  }
  function go(url, host) {
    try { const u = new URL(url); if (u.protocol === "https:" && u.hostname === host) { location.assign(u.href); return true; } } catch (e) { /* bad url */ }
    return false;
  }
  function plans(note) { close(); if (root.OrkrPaywall && root.OrkrPaywall.open) root.OrkrPaywall.open(2, { from: "upgrade", note: note || "" }); }
  async function portal() {
    if (busy) return; busy = true; note = ""; render();
    try {
      const r = await api("/api/plan/billing/portal", {});
      if (r.status === 200 && go(r.json.url, "billing.stripe.com")) return;
      note = r.json.error || "Billing is not available right now.";
    } catch (e) { note = "Could not reach billing. Try again."; }
    busy = false; render();
  }
  async function finish(sessionId) {
    finishing = true; view = "finishing"; render();
    const goalsBefore = ent ? ent.goals || 0 : 0;
    for (let i = 0; i < 12; i++) {
      await refresh(sessionId);
      if (ent && (ent.pro || ent.goals > (goalsBefore || 0))) break;
      if (view !== "ready") break;
      await new Promise((r) => setTimeout(r, 1500));
    }
    finishing = false;
    if (view === "ready" && ent && !ent.pro && !(ent.goals > goalsBefore)) note = "Payment is still being confirmed. Check back in a minute.";
    render();
  }

  const PRICE = { monthly: "$9.99 a month", yearly: "$99.99 a year" };
  const NAME = { monthly: "Monthly", yearly: "Yearly" };
  // An already-recorded one-time purchase still shows; that plan is no longer for sale.
  function goalRow() { const g = ent && ent.goals; return g ? `<div class="bl-row"><span>One-time purchase</span><b>${g === 1 ? "1 on this account" : esc(g) + " on this account"}</b></div>` : ""; }
  function proCard() {
    const status = ent.status, ends = ent.cancel_at_period_end, sub = ent.pro || status === "past_due" || status === "canceled";
    const pill = status === "trialing" ? ["work", "Trial"] : status === "past_due" ? ["check", "Payment failed"] : ent.pro ? ["done", "Active"] : ["check", status === "canceled" ? "Ended" : "Not active"];
    const when = ent.pro && ent.current_period_end ? `<div class="bl-row"><span>${ends ? "Ends" : status === "trialing" ? "Trial ends" : "Renews"}</span><b>${esc(day(ent.current_period_end))}</b></div>` : "";
    const subRows = sub ? `<div class="bl-row"><span>Plan</span><b>${esc(NAME[ent.plan] || "Your plan")}</b></div>
      ${PRICE[ent.plan] ? `<div class="bl-row"><span>Price</span><b>${PRICE[ent.plan]}</b></div>` : ""}
      <div class="bl-row"><span>Status</span><span class="pw-pill ${pill[0]}">${pill[1]}</span></div>${when}` : "";
    return `<div class="bl-card">${subRows}${goalRow()}</div>`;
  }
  function body() {
    const logo = (root.OrkrPaywall && root.OrkrPaywall.logo) || "";
    if (view === "load") return `<div class="pw-hero">${logo}<h1 id="bl-h" class="pw-h">Your plan</h1><p class="pw-sub" role="status">Checking your plan.</p></div>`;
    if (view === "finishing") return `<div class="pw-hero"><span class="bl-badge bl-wait" aria-hidden="true"><i class="pw-dot"></i></span><h1 id="bl-h" class="pw-h">Payment received</h1><p class="pw-sub" role="status">Turning on your plan. This takes a few seconds.</p></div>`;
    if (view === "down") return `<div class="pw-hero">${logo}<h1 id="bl-h" class="pw-h">Your plan</h1><p class="pw-sub">Billing is not available right now. Nothing was charged.</p></div>`;
    if (view === "free") return `<div class="pw-hero">${logo}<h1 id="bl-h" class="pw-h">Your plan</h1><p class="pw-sub">No plan is active in this browser yet.</p></div>`;
    if (ent && ent.pro) return `<div class="pw-hero"><span class="bl-badge" aria-hidden="true">${IC.big}</span><h1 id="bl-h" class="pw-h">${ent.plan === "yearly" ? "You're on Yearly" : "You're on Monthly"}</h1><p class="pw-sub">Your plan is active. Manage it any time.</p></div>${proCard()}
      <p class="bl-help">Manage billing opens a secure billing page where you can update your card, see receipts, or cancel.</p>`;
    if (ent && ent.status === "past_due") return `<div class="pw-hero"><span class="bl-badge bl-warn" aria-hidden="true">!</span><h1 id="bl-h" class="pw-h">Payment did not go through</h1><p class="pw-sub">Update your card to keep your plan.</p></div>${proCard()}`;
    if (ent && ent.goals) return `<div class="pw-hero"><span class="bl-badge" aria-hidden="true">${IC.big}</span><h1 id="bl-h" class="pw-h">A one-time purchase is on this account</h1><p class="pw-sub">Paid once. Nothing renews.</p></div>${proCard()}`;
    if (ent && ent.status === "canceled") return `<div class="pw-hero">${logo}<h1 id="bl-h" class="pw-h">Your subscription has ended</h1><p class="pw-sub">Your tasks and agents stay. Start again any time.</p></div>${proCard()}`;
    return `<div class="pw-hero">${logo}<h1 id="bl-h" class="pw-h">Your plan</h1><p class="pw-sub">No plan is active in this browser yet.</p></div>`;
  }
  function foot() {
    const test = ent && ent.mode === "test" ? `<p class="bl-test" data-bl-test>Test mode. No real charge. Test card 4242 4242 4242 4242, any future date, any CVC.</p>` : "";
    const msg = `<p class="pw-note" role="status" aria-live="polite">${esc(note)}</p>`;
    const dis = busy ? " disabled" : "";
    const manage = `<button type="button" class="o-btn o-btn-primary pw-cta" data-bl="portal"${dis}>${busy ? "Opening" : "Manage billing"} ${IC.chev}</button>`;
    if (view === "ready" && ent && ent.has_customer && (ent.pro || ent.status === "past_due")) {
      return `${manage}<button type="button" class="o-btn o-btn-quiet bl-quiet" data-bl="close">Done</button>${msg}${test}`;
    }
    if (view === "ready" || view === "free") {
      const receipts = view === "ready" && ent && ent.has_customer ? `<button type="button" class="o-btn o-btn-quiet bl-quiet" data-bl="portal"${dis}>${busy ? "Opening" : "Receipts and billing"}</button>` : "";
      return `<button type="button" class="o-btn o-btn-primary pw-cta" data-bl="plans">See plans ${IC.chev}</button>${receipts}${msg}${test}`;
    }
    if (view === "finishing") return `<p class="pw-fine">You can close this. It will show here once it is confirmed.</p>${test}`;
    return `<button type="button" class="o-btn o-btn-quiet bl-quiet" data-bl="${view === "down" ? "retry" : "close"}">${view === "down" ? "Try again" : "Close"}</button>${msg}`;
  }
  function render() {
    if (!el) return;
    el.innerHTML = `<div class="pw-card"><div class="pw-bar"><span></span><span class="bl-title">Billing</span>
      <button type="button" class="o-icon-btn pw-x" data-bl="close" aria-label="Close">${IC.x}</button></div>
      <div class="pw-body" data-state="${esc(view)}">${body()}</div><div class="pw-foot">${foot()}</div></div>`;
  }
  function onClick(e) {
    const a = e.target.closest("[data-bl]"); if (!a) return;
    const k = a.dataset.bl;
    if (k === "close") close(); else if (k === "plans") plans(); else if (k === "portal") portal();
    else if (k === "retry") { view = "load"; render(); refresh().then(render); }
  }
  function onKey(e) { if (e.key === "Escape") { e.preventDefault(); close(); } }
  function mount() {
    if (el) return;
    lastFocus = doc.activeElement;
    el = doc.createElement("div"); el.id = "o-billing"; el.className = "pw bl";
    el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "bl-h");
    el.addEventListener("click", onClick); doc.body.appendChild(el); doc.addEventListener("keydown", onKey);
    doc.body.classList.add("pw-open");
  }
  function focusTop() { const h = el && el.querySelector("#bl-h"); if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); } }
  async function open(opts) {
    opts = opts || {};
    mount(); view = "load"; note = opts.note || ""; render(); focusTop();
    if (opts.session_id) { await finish(opts.session_id); } else { await refresh(); render(); }
    // Nothing bought yet: the plans are the useful screen, not an empty billing card.
    if (el && !opts.stay && (view === "free" || (view === "ready" && ent && !ent.pro && !ent.goals && ent.status !== "past_due" && ent.status !== "canceled"))) { plans(opts.note); return; }
    focusTop();
  }
  function close() {
    if (!el) return;
    el.remove(); el = null; busy = false;
    doc.removeEventListener("keydown", onKey); doc.body.classList.remove("pw-open");
    try { const u = new URL(location.href); if (u.searchParams.has("billing") || u.searchParams.has("session_id")) { u.searchParams.delete("billing"); u.searchParams.delete("session_id"); history.replaceState(null, "", u.pathname + (u.search || "") + u.hash); } } catch (e) { /* ignore */ }
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) { /* gone */ }
  }
  root.OrkrBilling = { open, close, refresh, isOpen: () => !!el };

  doc.addEventListener("click", (e) => {
    const t = e.target.closest("[data-billing-open]"); if (!t) return;
    e.preventDefault(); open();
  });
  // Only ask the server when this browser has opened checkout before (no billing request for everyone else).
  function hasPlanHint() { try { return localStorage.getItem("orkr.billing.seen") === "1"; } catch (e) { return false; } }
  function apiOk() { const m = doc.querySelector('meta[http-equiv="Content-Security-Policy"]'); return !(m && /connect-src 'none'/.test(m.getAttribute("content") || "")); }
  function cleanUrl() {
    try { const u = new URL(location.href); u.searchParams.delete("billing"); u.searchParams.delete("session_id"); history.replaceState(null, "", u.pathname + (u.search || "") + u.hash); } catch (e) { /* ignore */ }
  }
  function boot() {
    const sid = (/[?&]session_id=([^&]+)/.exec(location.search) || [])[1];
    if (bp) cleanUrl(); // a refresh must not replay the return trip
    const T = (name) => { try { if (root.OrkrTrack) root.OrkrTrack.ev(name); } catch (e) { /* no tracking */ } };
    if (bp === "success") T("checkout_returned_success"); else if (bp === "cancel") T("checkout_cancelled");
    if (bp === "success") { open({ session_id: sid ? decodeURIComponent(sid) : "" }); }
    else if (bp === "cancel") plans("Checkout was cancelled. Nothing was charged.");
    else if (bp) open();
    else if (hasPlanHint() && apiOk()) refresh().catch(() => {});
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", () => setTimeout(boot, 0)); else setTimeout(boot, 0);
})(typeof window !== "undefined" ? window : globalThis);
