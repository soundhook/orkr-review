/* ORKr Trips UI: trip setup, trip summary, Price Buster checklist, savings tracker, and trip milestones.
   Loaded after app.js, features.js, and ops-ui.js. Local only. Agents draft; you book and pay. */
(function () {
  "use strict";
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const S = window.OrkrEngine, T = window.OrkrTrips, R = window.OrkrReminders;
  const app = () => window.OrkrApp, feat = () => window.OrkrFeatures;
  const rem = () => feat()._rem;
  const P = () => app().plan;
  const save = () => app().persist(true);
  const rerender = () => { const y = window.scrollY; app().renderPlan(); window.scrollTo(0, y); };
  const m = T.money;
  const download = (name, text) => { const b = new Blob([text], { type: "text/calendar;charset=utf-8" }), u = URL.createObjectURL(b), a = document.createElement("a"); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); };

  // ---------- trip setup ----------
  function setupHtml() {
    const tpls = T.templates();
    const trips = app().savedPlans().filter((p) => p.trip && !p.archived);
    return `
      <div class="intro trip-intro">
        <span class="soon-tag step-tag">Trips</span>
        <h1>Plan a trip with a team of agents</h1>
        <p class="lead">Answer a few questions and get a trip team: a Trip Planner, a Date Scout, a Fare Watcher, and more, each with a starter prompt. Then work through the Price Buster checklist and watch your savings add up. <b class="lead-b">Your agents research and draft. You book and pay.</b></p>
      </div>
      ${trips.length ? `<section class="card"><span class="label">Your trips</span><ul class="trip-list">${trips.map((p) => { const sv = T.savings(p), c = T.checklist(p); return `<li><div><b>${esc(p.goal.statement)}</b><div class="d">${c.level} · ${c.pct}% of the checklist${sv.saved ? ` · ${m(sv.saved)} saved` : ""}</div></div><button type="button" class="ghost small" data-trip-open="${esc(p.id)}">Open</button></li>`; }).join("")}</ul></section>` : ""}
      <form id="trip-form" novalidate>
        <fieldset class="card q">
          <legend><span class="num">1</span> Where to?</legend>
          <p class="tpl-h" style="margin-top:0">Start from a trip template</p>
          <div class="chips examples" id="trip-templates">${tpls.filter((t) => !t.hidden).map((t) => `<button type="button" class="chip" data-trip-tpl="${t.id}">${esc(t.label)}</button>`).join("")}</div>
          <label class="mini" style="margin-top:14px">Destination<input type="text" id="tr-dest" maxlength="80" placeholder="Example: Maui, or Lisbon"></label>
          <label class="check"><input type="checkbox" id="tr-notsure"> Not sure yet. Help me pick.</label>
          <input type="hidden" id="tr-goal">
          <p class="err hidden" id="tr-dest-err">Add a destination, or tick "Not sure yet".</p>
        </fieldset>
        <fieldset class="card q">
          <legend><span class="num">2</span> Who is going?</legend>
          <div class="grid3">
            <label class="mini">Adults<input type="number" id="tr-adults" min="1" max="12" value="2" inputmode="numeric"></label>
            <label class="mini">Kids<input type="number" id="tr-kids" min="0" max="10" value="0" inputmode="numeric"></label>
            <label class="mini">Kids' ages<input type="text" id="tr-ages" maxlength="40" placeholder="6 and 9"></label>
          </div>
        </fieldset>
        <fieldset class="card q">
          <legend><span class="num">3</span> When could you go? <span class="sub">A flexible window saves the most</span></legend>
          <div class="grid3">
            <label class="mini">Earliest<input type="date" id="tr-from"></label>
            <label class="mini">Latest<input type="date" id="tr-to"></label>
            <label class="mini">Nights<input type="number" id="tr-nights" min="1" max="60" value="5" inputmode="numeric"></label>
          </div>
        </fieldset>
        <fieldset class="card q">
          <legend><span class="num">4</span> Budget and home airports</legend>
          <div class="grid2">
            <label class="mini">Total budget (USD)<input type="number" id="tr-budget" min="0" step="50" placeholder="3000" inputmode="numeric"></label>
            <label class="mini">Home airports<input type="text" id="tr-airports" maxlength="40" placeholder="LAX, BUR"></label>
          </div>
        </fieldset>
        <fieldset class="card q">
          <legend><span class="num">5</span> What matters most? <span class="sub">Pick any</span></legend>
          <div class="chips toggle" id="tr-prio">${Object.entries(T.PRIORITIES).map(([k, v]) => `<button type="button" class="chip" data-k="${k}" aria-pressed="false">${esc(v)}</button>`).join("")}</div>
          <label class="check"><input type="checkbox" id="tr-packing"> Add a Packing &amp; Docs helper</label>
          <label class="check"><input type="checkbox" id="tr-stay"> We already have a place to stay (family or friends)</label>
        </fieldset>
        <fieldset class="card q">
          <legend><span class="num">6</span> Where will you run your agents? <span class="sub">Pick all you use</span></legend>
          <div class="seg plat5 multi" role="group" aria-label="AI tools you use">${S.PLATFORM_ORDER.map((k, i) => `<label><input type="checkbox" name="tr-platform" value="${k}" ${i === 0 ? "checked" : ""}><span>${esc(S.PLATFORMS[k].label)}</span></label>`).join("")}</div>
          <div class="seg" role="radiogroup" style="margin-top:10px;grid-template-columns:repeat(3,1fr)">${["low", "medium", "high"].map((k) => `<label><input type="radio" name="tr-cap" value="${k}" ${k === "medium" ? "checked" : ""}><span>${k === "low" ? "Little time" : k === "medium" ? "Some time" : "Lots of time"}</span></label>`).join("")}</div>
        </fieldset>
        <div class="card soft trip-promise">
          <b>How this works</b>
          <p>Your agents search, compare, and draft. You book and pay yourself, on sites you trust. ORKr never buys, books, or holds anything.</p>
        </div>
        <button type="submit" class="primary big" id="trip-generate">Build my trip team</button>
        <p class="fine">Runs in your browser. Nothing you type leaves this page.</p>
      </form>`;
  }
  function showSetup() {
    const el = $("#trip-setup");
    el.innerHTML = setupHtml(); el.classList.remove("hidden");
    ["#intake", "#intro", "#output", "#saved"].forEach((s) => $(s).classList.add("hidden"));
    $$(".tab").forEach((t) => t.classList.toggle("on", t.hasAttribute("data-trips")));
    window.scrollTo(0, 0);
  }
  function hideSetup() { const el = $("#trip-setup"); if (el) { el.classList.add("hidden"); el.innerHTML = ""; } $$(".tab[data-trips]").forEach((t) => t.classList.remove("on")); }
  function fillTemplate(id) {
    const t = T.templates().find((x) => x.id === id); if (!t) return;
    $("#tr-goal").value = t.goal; $("#tr-dest").value = t.destination || ""; $("#tr-notsure").checked = !!t.notSure;
    $("#tr-adults").value = t.who.adults; $("#tr-kids").value = t.who.kids || 0; $("#tr-ages").value = t.who.ages || "";
    $("#tr-from").value = t.window.from; $("#tr-to").value = t.window.to; $("#tr-nights").value = t.window.nights;
    $("#tr-budget").value = t.budget || ""; $("#tr-airports").value = t.airports || "";
    $$("#tr-prio .chip").forEach((b) => b.setAttribute("aria-pressed", t.priorities.includes(b.dataset.k) ? "true" : "false"));
    $("#tr-packing").checked = !!t.packing; $("#tr-stay").checked = !!t.staySorted;
    $$("#trip-templates .chip").forEach((c) => c.classList.toggle("picked", c.dataset.tripTpl === id));
    $("#tr-dest-err").classList.add("hidden");
  }
  function readTripForm() {
    return {
      goal: $("#tr-goal").value, destination: $("#tr-dest").value, notSure: $("#tr-notsure").checked,
      who: { adults: $("#tr-adults").value, kids: $("#tr-kids").value, ages: $("#tr-ages").value },
      window: { from: $("#tr-from").value, to: $("#tr-to").value, nights: $("#tr-nights").value },
      budget: $("#tr-budget").value, airports: $("#tr-airports").value,
      priorities: $$("#tr-prio .chip[aria-pressed=true]").map((b) => b.dataset.k), autoKids: true,
      packing: $("#tr-packing").checked, staySorted: $("#tr-stay").checked,
      platforms: $$("input[name=tr-platform]:checked").map((x) => x.value), platform: ($("input[name=tr-platform]:checked") || {}).value, capacity: ($("input[name=tr-cap]:checked") || {}).value
    };
  }
  function onSetupClick(e) {
    const tpl = e.target.closest("[data-trip-tpl]"); if (tpl) return fillTemplate(tpl.dataset.tripTpl);
    const pr = e.target.closest("#tr-prio .chip"); if (pr) return pr.setAttribute("aria-pressed", pr.getAttribute("aria-pressed") === "true" ? "false" : "true");
    const op = e.target.closest("[data-trip-open]");
    if (op) { const p = app().savedPlans().find((x) => x.id === op.dataset.tripOpen); if (p) { hideSetup(); app().openPlan(p); } }
  }
  function onSetupSubmit(e) {
    e.preventDefault();
    const input = readTripForm();
    if (!input.notSure && !input.destination.trim()) { $("#tr-dest-err").classList.remove("hidden"); $("#tr-dest").focus(); return; }
    if (!input.goal) input.goal = "";
    const tplPicked = $("#trip-templates .chip.picked");
    if (tplPicked && input.goal) {
      const t = T.templates().find((x) => x.id === tplPicked.dataset.tripTpl);
      if (t && (t.destination || "") !== input.destination.trim() && !input.notSure) input.goal = ""; // destination changed: use a fresh goal line
    }
    const plan = S.assignPlatforms(T.generateTripPlan(input), input.platforms); plan.saved = false;
    hideSetup(); app().openPlan(plan);
    app().toast(`Your trip team is ready: ${plan.agents.length} agents`);
  }

  // ---------- plan page: trip summary ----------
  function summaryHtml(plan) {
    const t = plan.trip, x = T.txt(t), P = S.platformOf(plan);
    return `
      <section class="card summary trip-sum" id="trip-summary">
        <h2 class="sec-h">Trip</h2>
        <div class="chips toggle plat-toggles" role="group" aria-label="Platforms for this trip">${S.PLATFORM_ORDER.map((k) => `<button type="button" class="chip" data-plat-toggle="${k}" aria-pressed="${(plan.goal.platforms || [P]).includes(k)}">${esc(S.PLATFORMS[k].label)}</button>`).join("")}</div>
        <dl>
          <dt>Where</dt><dd>${esc(x.dest)}</dd>
          <dt>Who</dt><dd>${esc(x.who)}</dd>
          <dt>When</dt><dd>${esc(x.when)}, ${esc(x.nights)}</dd>
          <dt>Budget</dt><dd>${esc(x.budget)}</dd>
          <dt>From</dt><dd>${esc(x.airports)}</dd>
          <dt>Priorities</dt><dd>${esc(x.prio)}</dd>
        </dl>
        <p class="trip-note"><b>Agents draft, you book and pay.</b> Your agents search, compare, and draft. Nothing is bought or booked for you, and ORKr never auto-purchases.</p>
      </section>`;
  }

  // ---------- Price Buster checklist ----------
  function checklistHtml(plan) {
    const c = T.checklist(plan);
    return `
      <section class="card buster" id="buster">
        <div class="row-between"><span class="label">Price Buster checklist</span><span class="lvl">${esc(c.level)}</span></div>
        <h2 style="margin:6px 0 4px">${c.points} <span class="sub">of ${c.max} points</span></h2>
        <div class="bar" role="progressbar" aria-label="Checklist progress" aria-valuenow="${c.pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${c.pct}%"></i></div>
        <p class="d" style="margin:4px 0 0">Money-saving moves are worth 15 points. Finish a phase to stamp your trip passport.</p>
        <ol class="stamps" aria-label="Trip phases">${c.phases.map((p) => `<li class="${p.complete ? "stamped" : c.current && c.current.id === p.id ? "now" : ""}" title="${esc(p.blurb)}"><span>${esc(p.name)}</span><i>${p.complete ? "Stamped" : `${p.done}/${p.total}`}</i></li>`).join("")}</ol>
        ${c.phases.map((p) => `
        <details class="phase-d" data-phase="${p.id}" ${c.current && c.current.id === p.id ? "open" : ""}>
          <summary><span><b>${esc(p.name)}</b> <span class="d">${esc(p.blurb)}</span></span><span class="d">${p.complete ? "Stamped" : `${p.done} of ${p.total}`}</span></summary>
          <ul class="pb-list">${p.items.map((i) => `
            <li class="${i.done ? "done" : ""}">
              <label class="check pb-check"><input type="checkbox" data-t="pb" data-id="${i.id}" ${i.done ? "checked" : ""}><span><b>${esc(i.title)}</b>${i.tactic ? ` <span class="saver">Money saver</span>` : ""}<span class="pb-act">${esc(i.action)}</span></span></label>
              <div class="pb-meta"><span class="d">Helper: ${esc(i.helper.name)} · +${i.points}</span><button type="button" class="copy" data-t="ask" data-id="${i.id}">Ask ${esc(i.helper.name)}</button></div>
            </li>`).join("")}</ul>
        </details>`).join("")}
        <p class="d small" style="margin-top:12px">Only legit moves are listed. Prices change, so no tactic guarantees a drop.</p>
      </section>`;
  }

  // ---------- savings tracker ----------
  function savingsHtml(plan) {
    const sv = T.savings(plan), its = plan.trip.items || [];
    const spentW = sv.budget ? Math.min(100, (sv.spent / sv.budget) * 100) : 0, projW = sv.budget ? Math.min(100, (sv.projected / sv.budget) * 100) : 0;
    return `
      <section class="card savings" id="savings">
        <span class="label">Savings tracker</span>
        <div class="sv-top">
          <div><span class="sv-big ${sv.saved < 0 ? "neg" : ""}">${sv.saved < 0 ? `${m(-sv.saved)} over` : m(sv.saved)}</span><span class="d">${sv.saved < 0 ? "more than the first prices you saw" : "saved versus the first prices you saw"}</span></div>
          <div class="sv-side"><b>${sv.booked}</b> of ${sv.count} booked</div>
        </div>
        ${sv.budget ? `
        <div class="budget-bar ${sv.over ? "over" : ""}" role="img" aria-label="Booked ${m(sv.spent)} of a ${m(sv.budget)} budget. Projected total ${m(sv.projected)}.">
          <i class="proj" style="width:${projW}%"></i><i class="spent" style="width:${spentW}%"></i>
        </div>
        <div class="row-between d"><span>Booked ${m(sv.spent)} of ${m(sv.budget)}</span><span>${sv.over ? `<span class="warn-t">Projected ${m(sv.over)} over</span>` : `${m(sv.left)} left`}</span></div>
        <p class="d small" style="margin:4px 0 0">Light bar: booked plus the first prices of what is not booked yet (${m(sv.projected)}).</p>` : `<p class="hint-muted">Add a budget to see a progress meter.</p>`}
        <ul class="sv-list">${its.map((i) => `
          <li class="${i.booked != null ? "booked" : ""}" data-item="${esc(i.id)}">
            <div class="row-between"><b>${esc(i.label)}</b>${i.booked != null ? `<span class="stamp">Booked${i.first != null && i.first - i.booked > 0 ? ` · saved ${m(i.first - i.booked)}` : ""}</span>` : `<button type="button" class="link-btn" data-t="sv-del" data-id="${esc(i.id)}" aria-label="Remove ${esc(i.label)}">Remove</button>`}</div>
            <div class="grid2">
              <label class="mini">First price seen<input type="number" min="0" step="1" inputmode="decimal" data-t="sv-first" data-id="${esc(i.id)}" value="${i.first != null ? i.first : ""}" placeholder="$"></label>
              ${i.booked != null ? `<div class="mini">Booked price<div class="sv-paid">${m(i.booked)} <button type="button" class="link-btn" data-t="sv-unbook" data-id="${esc(i.id)}">Undo</button></div></div>`
                : `<label class="mini">Booked price<input type="number" min="0" step="1" inputmode="decimal" data-sv-book="${esc(i.id)}" placeholder="$"></label>`}
            </div>
            ${i.booked == null ? `<button type="button" class="ghost small" data-t="sv-book" data-id="${esc(i.id)}" style="margin-top:8px">I booked it</button>` : ""}
          </li>`).join("")}</ul>
        <div class="add-row" style="margin-top:12px"><input type="text" id="sv-new" maxlength="40" placeholder="Add an item, like Tours or Parking" aria-label="New item"><button type="button" class="ghost" data-t="sv-add">Add</button></div>
        <p class="trip-note" style="margin-top:14px"><b>You book and pay.</b> Log prices here after you book on the airline's, hotel's, or a booking site you trust. ORKr never buys anything.</p>
        <p class="d small" style="margin:6px 0 0"><b>Fake deal sites:</b> be wary of prices far below everyone else, countdown pressure, unfamiliar web addresses, or requests to pay by wire, gift card, or crypto.</p>
      </section>`;
  }

  // ---------- trip milestones into Reminders ----------
  function milestonesHtml(plan) {
    const ms = T.milestones(plan), added = ms.filter((x) => rem().hasSource(x.sourceKey)).length;
    const any = rem().list().some((r) => r.sourceKey && r.sourceKey.startsWith(`${plan.id}:trip:`));
    return `
      <section class="card" id="trip-dates">
        <span class="label">Trip dates and reminders</span>
        <h2 style="margin:6px 0 0">Never miss a deadline</h2>
        <label class="mini" style="max-width:220px">Departure date<input type="date" data-t="depart" value="${esc(plan.trip.depart || "")}"></label>
        <ul class="ms-dates">${ms.length ? ms.map((x) => `<li><div><b>${esc(x.title)}</b><div class="d">${esc(R.parseLocal(x.when).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}${x.repeat !== "none" ? ` · ${esc(x.repeat)}` : ""}</div></div>${rem().hasSource(x.sourceKey) ? `<span class="st active">Added</span>` : ""}</li>`).join("") : `<li class="d">Set a departure date to get check-in and trip-day reminders.</li>`}</ul>
        <p class="d small">When you log a booked flight, a "cancellation window closes" reminder is added here, 23 hours after you booked.</p>
        <div class="row" style="margin-top:10px">
          ${ms.length && added < ms.length ? `<button type="button" class="primary" data-t="ms-add" style="flex:1">Add ${ms.length - added === ms.length ? "all" : "new"} to reminders</button>` : ""}
          ${any ? `<button type="button" class="ghost" data-t="ms-ics" style="flex:1">Download trip .ics</button>` : ""}
        </div>
      </section>`;
  }

  // ---------- celebration ----------
  function celebrate(title, sub, palette) {
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = document.createElement("div"); el.className = "celebrate"; el.setAttribute("role", "status");
    const colors = palette || ["#2563eb", "#60a5fa", "#f59e0b", "#10b981", "#ec4899", "#a78bfa"];
    el.innerHTML = `${reduce ? "" : Array.from({ length: 28 }, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${colors[i % colors.length]};animation-delay:${(i % 7) * 60}ms;transform:rotate(${i * 29}deg)"></i>`).join("")}
      <div class="cele-card"><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</div>`;
    document.body.appendChild(el);
    setTimeout(() => el.classList.add("out"), 1900); setTimeout(() => el.remove(), 2400);
  }

  // ---------- actions ----------
  function addMs(plan, list) { list.forEach((x) => { if (!rem().hasSource(x.sourceKey)) rem().add(Object.assign({ link: { type: "plan", id: plan.id, label: plan.goal.statement } }, x)); }); feat().refreshBadges(); }
  function onClick(e) {
    const el = e.target.closest("[data-t]"); if (!el || el.tagName === "INPUT") return;
    const plan = P(); if (!plan || !plan.trip) return;
    const o = el.dataset.t, id = el.dataset.id;
    if (o === "ask") {
      const it = T.checklist(plan).items.find((x) => x.id === id);
      return app().copy(`For my trip (${plan.trip_line}): ${it.action} Research and draft only. I will book and pay myself.`, el);
    }
    if (o === "sv-add") { const v = $("#sv-new").value; if (!T.addItem(plan, v)) return; save(); return rerender(); }
    if (o === "sv-del") { T.removeItem(plan, id); save(); return rerender(); }
    if (o === "sv-unbook") { T.unbook(plan, id); save(); return rerender(); }
    if (o === "sv-book") {
      const inp = $(`[data-sv-book="${id}"]`); const r = T.book(plan, id, inp ? inp.value : "");
      if (!r) { app().toast("Enter the price you booked first"); if (inp) inp.focus(); return; }
      // A booked flight adds its "cancellation window closes" reminder.
      if (r.item.kind === "flight") addMs(plan, T.milestones(plan).filter((x) => x.sourceKey.includes(":cancel:")));
      save(); rerender();
      celebrate(`${r.item.label} booked!`, r.saved > 0 ? `You saved ${m(r.saved)}. Total saved: ${m(T.savings(plan).saved)}` : "Nice work. One less thing to do.");
      return;
    }
    if (o === "ms-add") { addMs(plan, T.milestones(plan)); save(); app().toast("Trip dates added to reminders"); return rerender(); }
    if (o === "ms-ics") { const r = rem().list().filter((x) => x.sourceKey && x.sourceKey.startsWith(`${plan.id}:trip:`)); download("ORKr-trip.ics", R.toICS(r)); return; }
  }
  function onChange(e) {
    const el = e.target; if (!el.dataset || !el.dataset.t) return;
    const plan = P(); if (!plan || !plan.trip) return;
    if (el.dataset.t === "pb") {
      const r = T.toggleItem(plan, el.dataset.id, el.checked); save(); rerender();
      if (r && r.stamped) celebrate(`${r.phase.name} stamped!`, r.levelUp ? `You are now a ${r.levelUp}.` : `+${r.points} points`);
      else if (r && r.points > 0) app().toast(`+${r.points} points${r.levelUp ? `. Level up: ${r.levelUp}` : ""}`);
      return;
    }
    if (el.dataset.t === "sv-first") { T.setFirst(plan, el.dataset.id, el.value); save(); return rerender(); }
    if (el.dataset.t === "depart") { plan.trip.depart = /^\d{4}-\d{2}-\d{2}$/.test(el.value) ? el.value : null; save(); return rerender(); }
  }

  function init() {
    const host = document.createElement("section"); host.id = "trip-setup"; host.className = "hidden"; host.setAttribute("aria-label", "Trip setup");
    $("main.wrap").insertBefore(host, $("#intro"));
    host.addEventListener("click", onSetupClick);
    host.addEventListener("submit", onSetupSubmit);
    $$("[data-trips]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); showSetup(); }));
    // Trip templates also show on the main goal question.
    const tp = $("#templates");
    if (tp) {
      tp.insertAdjacentHTML("beforeend", T.templates().filter((t) => !t.hidden).map((t) => `<button type="button" class="chip trip-chip" data-main-trip="${t.id}"><span aria-hidden="true">✈</span> ${esc(t.label)}</button>`).join(""));
      tp.addEventListener("click", (e) => { const b = e.target.closest("[data-main-trip]"); if (b) { showSetup(); fillTemplate(b.dataset.mainTrip); } });
    }
    $("#output").addEventListener("click", onClick);
    $("#output").addEventListener("change", onChange);
    $("#home-link").addEventListener("click", () => {
      if ($("#trip-setup").classList.contains("hidden")) return;
      hideSetup();
      if (P()) $("#output").classList.remove("hidden"); else { $("#intake").classList.remove("hidden"); $("#intro").classList.remove("hidden"); }
    });
    if (/[?&]view=trips\b/.test(location.search)) showSetup();
  }
  window.OrkrTripsUI = { fillTemplate, summaryHtml, checklistHtml, savingsHtml, milestonesHtml, showSetup, hideSetup, celebrate };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
