/* ORKr paywall. Two calm steps: 1) the outcome, 2) the plan you pick: Monthly (free trial) or Yearly.
   Buy opens the payment page for this browser's plan (same-origin /api/plan/billing/checkout). If payments are not set
   up, it says so and nothing is charged. Close (X) opens a gentle "Not ready yet?" sheet. No countdowns, no fake urgency.
   Open with ?paywall=1 (step 1) or ?paywall=2 (step 2), the Menu entry "Upgrade", or OrkrPaywall.open().
   Prices and trial length live in ONE place: CONFIG below (or window.ORKR_PAYWALL before this script). */
(function (root) {
  "use strict";
  const DEFAULTS = {
    trialDays: 7,            // Headspace found 14 beat 7 and 30 in their test; change here only.
    reminderDaysBefore: 2,   // reminder lands on day (trialDays - reminderDaysBefore)
    monthly: 9.99,           // $9.99 a month, shown as Monthly (no "Pro" on the label)
    yearly: 99.99,           // $99.99 a year. Shown as $1.92 / week ($8.33/mo). Best value when cheaper than 12x monthly (saves about 17%).
    currency: "USD",
  };
  const CONFIG = Object.assign({}, DEFAULTS, (root && root.ORKR_PAYWALL) || {});

  const money = (n) => "$" + (Math.round(n * 100) / 100).toFixed(Number.isInteger(n) ? 0 : 2);
  const money2 = (n) => "$" + (Math.round(n * 100) / 100).toFixed(2);
  const weekly = (yearly) => (typeof yearly === "number" && yearly > 0 ? Math.round((yearly / 52) * 100) / 100 : null);
  const yearlyIsBetter = (cfg) => typeof cfg.yearly === "number" && cfg.yearly > 0 && cfg.yearly < cfg.monthly * 12;
  function addDays(d, n) { const x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  const fmtDay = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  function timeline(now, cfg) {
    cfg = cfg || CONFIG; now = now || new Date();
    const remindDay = Math.max(1, cfg.trialDays - cfg.reminderDaysBefore);
    return [
      { k: "today", label: "Today", date: "", title: "Add tasks. Your agents go to work.", sub: "No payment today." },
      { k: "remind", label: "Day " + remindDay, date: fmtDay(addDays(now, remindDay)), title: "Your trial is almost over", sub: "Cancel anytime before day " + cfg.trialDays + "." },
      { k: "start", label: "Day " + cfg.trialDays, date: fmtDay(addDays(now, cfg.trialDays)), title: "Your plan starts", sub: "Cancel anytime before and pay nothing." },
    ];
  }
  function billingLine(plan, cfg, trial) {
    cfg = cfg || CONFIG;
    const free = trial === false ? "" : cfg.trialDays + " days free, then ";
    if (plan === "yearly") return typeof cfg.yearly === "number" ? money2(cfg.yearly) + " today, then every year. Auto-renews yearly until cancelled." : "The yearly price (to be set). Auto-renews yearly until cancelled.";
    return (free ? free + money(cfg.monthly) : money(cfg.monthly)) + " a month. Auto-renews monthly until cancelled.";
  }
  const API = { CONFIG, DEFAULTS, weekly, yearlyIsBetter, timeline, billingLine };
  if (typeof module !== "undefined" && module.exports) { module.exports = API; return; }

  // ---------- DOM ----------
  const doc = root.document;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const svg = (p, s) => `<svg viewBox="0 0 24 24" width="${s || 20}" height="${s || 20}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const IC = {
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>', 18),
    back: svg('<path d="M15 5l-7 7 7 7"/>', 20),
    chev: svg('<path d="M9 6l6 6-6 6"/>', 18),
    lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>', 18),
    bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>', 18),
    star: svg('<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>', 18),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 14),
    goals: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".5"/>', 18),
    week: svg('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>', 18),
    board: svg('<path d="M5 19V11M12 19V5M19 19v-6"/>', 18),
    moon: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z"/>', 18),
  };
  const LOGO = '<svg class="pw-logo" viewBox="0 0 1024 1024" width="64" height="64" role="img" aria-label="ORKr"><circle cx="512" cy="512" r="512" fill="#1A6BFF"/><path d="M778.24,512 A266.24,266.24 0 0 1 245.76,512" fill="none" stroke="#fff" stroke-width="81.92"/></svg>';

  let el = null, step = 1, entry = 1, dismiss = false, plan = null, lastFocus = null;
  let busy = false, note = "", ent = null; // ent: this plan's billing status (null until known, or when billing is off)
  // Monthly first: it carries the free trial. Yearly is marked Best value when it costs less than 12 months.
  const defaultPlan = () => "monthly";
  const trialOn = () => !(ent && ent.trial_available === false);
  const API_PLAN = { monthly: "monthly", yearly: "yearly" };

  function step1() {
    const row = (m, tint, name, sub, pill, pillCls) => `<li class="pw-row"><span class="pw-av ${tint}" aria-hidden="true">${m}</span><span class="pw-rt"><b>${name}</b><small>${sub}</small></span><span class="pw-pill ${pillCls}">${pill}</span></li>`;
    return `<div class="pw-hero">${LOGO}
      <h1 id="pw-h" class="pw-h">You make the plans.</h1>
      <p class="pw-sub">ORKr helps you get more done with your agents. You get time back.</p></div>
      <figure class="pw-demo" aria-label="Example of agents working in Today's Work">
        <figcaption><span>Today's Work</span><span class="pw-ex">Example</span></figcaption>
        <ul>${row("R", "t1", "Research agent", "Compares 3 options", '<i class="pw-dot"></i>Working', "work")}
        ${row("D", "t3", "Draft agent", "Writes the follow-up", "Your OK", "check")}
        ${row("Y", "t0", "You", "Approve, then it's done", IC.check + "Done", "done")}</ul>
      </figure>
      <ul class="pw-perks">
        <li>${IC.week}<span>Plan your day, week, month, and goals</span></li>
        <li>${IC.goals}<span>Keep your agents from sitting idle</span></li>
        <li>${IC.moon}<span>They work while you sleep</span></li>
      </ul>`;
  }
  function planRow(k, title, sub, right, rightSub, tag) {
    const on = plan === k;
    return `<button type="button" class="pw-plan${on ? " on" : ""}" role="radio" aria-checked="${on}" data-pw-plan="${k}">
      ${tag ? `<span class="pw-tag">${tag}</span>` : ""}
      <span class="pw-radio" aria-hidden="true">${on ? IC.check : ""}</span>
      <span class="pw-pt"><b>${title}</b><small>${sub}</small></span>
      <span class="pw-pr"><b>${right}</b>${rightSub ? `<small>${rightSub}</small>` : ""}</span></button>`;
  }
  function rows(list) {
    return `<ol class="pw-tl">${list.map((t) => `<li class="pw-tl-${t.k}"><span class="pw-tl-ic" aria-hidden="true">${t.ic}</span>
        <span class="pw-tl-t"><span class="pw-tl-l">${t.label}${t.date ? ` <em>· ${t.date}</em>` : ""}</span><b>${t.title}</b>${t.sub ? `<small>${t.sub}</small>` : ""}</span></li>`).join("")}</ol>`;
  }
  // What happens with the picked plan, in three short rows, so the screen keeps one shape for every plan.
  function story() {
    if (plan === "yearly") {
      const w = weekly(CONFIG.yearly), y = typeof CONFIG.yearly === "number" ? money2(CONFIG.yearly) : "the yearly price";
      return { h: "A full year", list: [
        { k: "today", ic: IC.lock, label: "Today", title: "Pay " + y + " for the year", sub: "Secure checkout." },
        { k: "remind", ic: IC.week, label: "Every week", title: w != null ? "About " + money2(w) + " a week" : "Shown as a weekly amount", sub: "Plan your day, week, month, and goals." },
        { k: "start", ic: IC.star, label: "In 1 year", title: "Renews for another year", sub: "Cancel anytime before and it will not renew." }] };
    }
    if (!trialOn()) return { h: "Month to month", list: [
      { k: "today", ic: IC.lock, label: "Today", title: "Pay " + money(CONFIG.monthly) + " for the first month", sub: "Your free trial was already used." },
      { k: "remind", ic: IC.week, label: "Every month", title: "Plan your day, week, month, and goals", sub: "Keep your agents from sitting idle." },
      { k: "start", ic: IC.star, label: "Anytime", title: "Cancel anytime", sub: "It stops at the end of the month you paid for." }] };
    const ic = { today: IC.lock, remind: IC.bell, start: IC.star };
    return { h: "How your free trial works", list: timeline(new Date(), CONFIG).map((t) => Object.assign({ ic: ic[t.k] }, t)) };
  }
  function step2() {
    const w = weekly(CONFIG.yearly), yb = yearlyIsBetter(CONFIG), st = story();
    const yearly = typeof CONFIG.yearly === "number" && w != null
      ? planRow("yearly", "Yearly", money2(CONFIG.yearly) + "/year", money2(w) + " / week", "", yb ? "Best value" : "")
      : planRow("yearly", "Yearly", "Shown as a weekly amount", "Price", "to be set", "");
    return `<h1 id="pw-h" class="pw-h pw-h2">${st.h}</h1>
      ${rows(st.list)}
      <div class="pw-plans" role="radiogroup" aria-label="Choose a plan">
        ${planRow("monthly", "Monthly", trialOn() ? CONFIG.trialDays + " days free" : "Cancel anytime", money(CONFIG.monthly), "a month", "")}
        ${yearly}
      </div>`;
  }
  function ctaText() {
    if (busy) return "Opening checkout";
    if (plan === "yearly") return "Get Yearly";
    return trialOn() ? "Start " + CONFIG.trialDays + " days free" : "Get Monthly";
  }
  function assure() {
    if (plan === "monthly" && trialOn()) return `<span>${IC.check}No payment today</span><span>${IC.check}Cancel anytime</span>`;
    return `<span>${IC.check}Cancel anytime</span><span>${IC.lock}Secure checkout</span>`;
  }
  function foot() {
    if (step === 1) return `<button type="button" class="o-btn o-btn-primary pw-cta" data-pw="next">Continue ${IC.chev}</button><p class="pw-fine">ORKestrate your goals and agents.</p>`;
    const test = ent && ent.mode === "test" ? `<p class="pw-fine pw-test" data-pw-test>Test mode. No real charge. Test card 4242 4242 4242 4242, any future date, any CVC.</p>` : "";
    return `<button type="button" class="o-btn o-btn-primary pw-cta" data-pw="buy"${busy ? " disabled" : ""}>${ctaText()} ${IC.chev}</button>
      <p class="pw-assure">${assure()}</p>
      <p class="pw-fine" id="pw-bill">${esc(billingLine(plan, CONFIG, trialOn()))} Plus any tax.</p>
      <p class="pw-note" role="status" aria-live="polite">${esc(note)}</p>${test}`;
  }
  function render() {
    if (!el) return;
    el.dataset.step = String(step);
    el.innerHTML = `<div class="pw-card">
      <div class="pw-bar">
        <button type="button" class="o-icon-btn pw-back" data-pw="back" aria-label="Back"${step === 1 ? " hidden" : ""}>${IC.back}</button>
        <span class="pw-dots" aria-label="Step ${step} of 2"><i class="${step === 1 ? "on" : ""}"></i><i class="${step === 2 ? "on" : ""}"></i></span>
        <button type="button" class="o-icon-btn pw-x" data-pw="close" aria-label="Close">${IC.x}</button>
      </div>
      <div class="pw-body" key="${step}">${step === 1 ? step1() : step2()}</div>
      <div class="pw-foot">${foot()}</div>
    </div>`;
  }
  function exitSheet() {
    if (!el || el.querySelector(".pw-exit")) return;
    const w = doc.createElement("div");
    w.className = "o-sheet-wrap pw-exit";
    w.innerHTML = `<button type="button" class="o-scrim" data-pw="stay" aria-label="Back to plans"></button>
      <div class="o-sheet pw-sheet" role="dialog" aria-modal="true" aria-labelledby="pw-exit-h">
        <span class="pw-grab" aria-hidden="true"></span>
        <h2 id="pw-exit-h">Not ready yet?</h2>
        <p>That's okay. Keep planning on the free plan${trialOn() ? `, or start with Monthly: ${CONFIG.trialDays} days free, then ${money(CONFIG.monthly)} a month. Cancel anytime.` : `, or pick a plan later from the Menu.`}</p>
        <button type="button" class="o-btn o-btn-primary" data-pw="monthly">${trialOn() ? "Try Monthly free" : "See Monthly"} ${IC.chev}</button>
        <button type="button" class="o-btn o-btn-quiet" data-pw="free">Keep the free plan</button>
      </div>`;
    el.appendChild(w);
    const b = w.querySelector("[data-pw=monthly]"); if (b) b.focus();
  }
  const closeExit = () => { const x = el && el.querySelector(".pw-exit"); if (x) x.remove(); };
  // First-party signup tracking (orkr-track.js). Never blocks the paywall.
  const T = (name, props) => { try { if (root.OrkrTrack) root.OrkrTrack.ev(name, props); } catch (e) { /* no tracking */ } };
  const tPlan = (k) => API_PLAN[k] || k || null;
  function onClick(e) {
    const p = e.target.closest("[data-pw-plan]");
    if (p) { if (busy) return; plan = p.dataset.pwPlan; note = ""; T("paywall_plan_select", { plan: tPlan(plan) }); render(); const f = el.querySelector(`[data-pw-plan="${plan}"]`); if (f) f.focus(); return; }
    const a = e.target.closest("[data-pw]"); if (!a) return;
    const k = a.dataset.pw;
    if (k === "next") { step = 2; T("paywall_step_2", { step: 2 }); render(); focusTop(); }
    else if (k === "back") {
      // Opened already on the Upgrade (trial) step: Back returns to where they came from, not the welcome.
      if (step === 2 && (entry === 2 || dismiss)) { close(); return; }
      step = 1; render(); focusTop();
    }
    else if (k === "close") { if (dismiss) close(); else { T("paywall_close_attempt", { step }); exitSheet(); } }
    else if (k === "stay") { T("paywall_exit_stay", { step }); closeExit(); focusTop(); }
    else if (k === "monthly") { T("paywall_exit_try_monthly", { plan: "monthly" }); closeExit(); plan = "monthly"; step = 2; render(); focusTop(); }
    else if (k === "free") { T("paywall_keep_free", { step }); close(); }
    else if (k === "buy") { T("paywall_buy_click", { plan: tPlan(plan || defaultPlan()) }); buy(); }
  }
  // A build that may not call its own server (the offline demo sets connect-src 'none') has no payments.
  function apiOk() { const m = doc.querySelector('meta[http-equiv="Content-Security-Policy"]'); return !(m && /connect-src 'none'/.test(m.getAttribute("content") || "")); }
  async function post(path, body) {
    const r = await fetch(path, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body || {}) });
    let j = {}; try { j = await r.json(); } catch (e) { /* empty */ }
    return { status: r.status, json: j || {} };
  }
  // This browser's plan billing status. Quiet: if billing is off or there is no plan yet, the paywall still shows the prices.
  async function loadStatus() {
    if (!apiOk()) { ent = null; return null; }
    try {
      const r = await post("/api/plan/billing/status", {});
      ent = r.status === 200 ? r.json : r.status === 503 ? { mode: "off" } : null;
    } catch (e) { ent = null; }
    // Refresh only the plan body and footer in place: an open "Not ready yet?" sheet and the focused control stay put.
    if (el && step === 2 && !busy) {
      const body = el.querySelector(".pw-body"), ft = el.querySelector(".pw-foot"), a = doc.activeElement;
      const f = a && body && body.contains(a) ? a.getAttribute("data-pw-plan") : null;
      if (body) body.innerHTML = step2(); if (ft) ft.innerHTML = foot();
      if (f) { const b = el.querySelector(`[data-pw-plan="${f}"]`); if (b) b.focus(); }
    }
    return ent;
  }
  function say(msg) { note = msg; busy = false; render(); const n = el && el.querySelector(".pw-note"); if (n) n.textContent = msg; }
  async function buy() {
    if (busy || !el) return;
    const want = plan || defaultPlan();
    if (ent && ent.pro) { close(); if (root.OrkrBilling) root.OrkrBilling.open(); return; }
    if (!apiOk()) return say("Payments are not set up in this preview. Nothing was charged.");
    busy = true; note = ""; render();
    try {
      const s = await post("/api/plan/start", {}); // makes this browser's plan if it has none; a plan is what the subscription is billed to
      if (s.status !== 200) { T("checkout_failed", { plan: tPlan(want) }); return say(s.status === 429 ? "Too many tries from here. Wait a bit and try again. Nothing was charged." : "Could not open checkout. Nothing was charged."); }
      const r = await post("/api/plan/billing/checkout", { plan: API_PLAN[want] || "monthly" });
      if (r.status === 200 && r.json.url) {
        try { localStorage.setItem("orkr.billing.seen", "1"); } catch (e) { /* private mode */ }
        let u = null; try { u = new URL(r.json.url); } catch (e) { u = null; }
        if (u && u.protocol === "https:" && u.hostname === "checkout.stripe.com") { root.location.assign(u.href); return; }
        T("checkout_failed", { plan: tPlan(want) });
        return say("Checkout is not available right now. Nothing was charged.");
      }
      if (r.status !== 409) T("checkout_failed", { plan: tPlan(want) });
      if (r.status === 409) { close(); if (root.OrkrBilling) root.OrkrBilling.open(); return; }
      if (r.status === 503) { ent = Object.assign({}, ent || {}, { mode: "off" }); return say("Payments are not set up yet. Nothing was charged."); }
      return say((r.json && r.json.error) || "Checkout is not available right now. Nothing was charged.");
    } catch (e) { T("checkout_failed", { plan: tPlan(want) }); return say("Could not reach checkout. Nothing was charged."); }
  }
  function focusTop() { const h = el && el.querySelector("#pw-h"); if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); } if (el) { const b = el.querySelector(".pw-body"); if (b) b.scrollTop = 0; } }
  function onKey(e) {
    if (!el || e.key !== "Escape") return;
    e.preventDefault();
    if (el.querySelector(".pw-exit")) { closeExit(); focusTop(); }
    else if (dismiss) close();
    else exitSheet();
  }
  function open(s, opts) {
    lastFocus = doc.activeElement;
    step = s === 2 ? 2 : 1; entry = step; dismiss = !!(opts && (opts.from === "upgrade" || opts.dismiss));
    plan = (opts && opts.plan) || plan || defaultPlan(); note = (opts && opts.note) || ""; busy = false;
    if (!el) {
      el = doc.createElement("div");
      el.id = "o-paywall"; el.className = "pw";
      el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "pw-h");
      el.addEventListener("click", onClick);
      doc.body.appendChild(el);
      doc.addEventListener("keydown", onKey);
    }
    doc.body.classList.add("pw-open");
    doc.body.classList.remove("o-more-open");
    T("paywall_open", { step, entry: dismiss ? "upgrade" : /[?&]paywall=/.test(location.search) ? "url" : "other" });
    render();
    focusTop();
    loadStatus();
  }
  function close() {
    if (!el) return;
    T("paywall_close", { step });
    el.remove(); el = null; plan = null; busy = false; note = "";
    doc.removeEventListener("keydown", onKey);
    doc.body.classList.remove("pw-open");
    try { const u = new URL(location.href); if (u.searchParams.has("paywall")) { u.searchParams.delete("paywall"); history.replaceState(null, "", u.pathname + (u.search || "") + u.hash); } } catch (e) {}
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) {}
  }
  root.OrkrPaywall = Object.assign({ open, close, isOpen: () => !!el, logo: LOGO }, API);

  doc.addEventListener("click", (e) => {
    const t = e.target.closest("[data-paywall]"); if (!t) return;
    e.preventDefault(); open(1);
  });
  function boot() {
    const m = /[?&]paywall=(\d)/.exec(location.search);
    if (m) open(m[1] === "2" ? 2 : 1);
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", () => setTimeout(boot, 0)); else setTimeout(boot, 0);
})(typeof window !== "undefined" ? window : globalThis);
