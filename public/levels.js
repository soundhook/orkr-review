/* ORKr levels: start simple, unlock more as the person needs it. Local only.
   State lives in localStorage "orkr.ui.v1". Pure logic (compute) works in Node for tests; the UI part runs in the browser. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api; else root.OrkrLevels = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  const OI = (n) => (typeof window !== "undefined" && window.OrkrIcons ? window.OrkrIcons.svg(n, 18) : "");
  const KEY = "orkr.ui.v1", DAY = 86400000;
  const DATA_KEYS = ["orkr.plans.v1", "orkr.notes.v1", "orkr.reminders.v1", "orkr.vault.v1", "orcha.plans.v1", "spinup.plans.v1"];
  // Order matters: each one builds on the last.
  const STAGES = [
    { k: "team", name: "Your full team", short: "Full team",
      why: "You saved your first goal, so the rest of your team is ready when you are.",
      adds: "All your agents, My plans, notes, reminders, and more setup options.",
      hint: "Save your first goal or set up your first agent.", test: (d) => d.plans >= 1 },
    { k: "goals", name: "Templates, Trips, and Learn", short: "Templates & Trips",
      why: "You have a second goal. Templates, trip planning, and guides help you start the next one fast.",
      adds: "Starter goals, the Trips planner, timelines, trackers, and Learn guides.",
      hint: "Add a second goal.", test: (d) => d.plans >= 2 },
    { k: "orkestra", name: "Flow, While You Sleep, and Vault", short: "Orkestration",
      why: "You have 3 agents set up. Now see how they hand off work, give them overnight jobs, and keep logins safe.",
      adds: "The flow diagram, While You Sleep routines, and the private Vault.",
      hint: "Set up 3 agents.", test: (d) => d.created >= 3 },
    { k: "weekly", name: "Weekly pulse and check-in", short: "Weekly check-in",
      why: "Your first week is done. A 2-minute weekly check keeps every agent on track.",
      adds: "Weekly pulse, the Where am I? check-in, and progress tracking.",
      hint: "Use ORKr for a week.", test: (d) => d.days >= 7 || d.pulses >= 1 }
  ];
  const LEVELS = [{ name: "Starter", min: 0 }, { name: "Builder", min: 2 }, { name: "Orkestrator", min: 4 }];
  // The roadmap: stop i is reached when i stages are unlocked. Jumping to stop i unlocks the first i stages.
  const STOPS = [
    { k: "curious", name: "Curious", d: "You've tried AI chat, but not agents yet.", next: "See how an agent works, then set your first goal." },
    { k: "first", name: "First agent", d: "One agent with saved instructions.", next: "Add a second goal." },
    { k: "few", name: "A few agents", d: "A few agents across your goals.", next: "Set up 3 agents and give them routines." },
    { k: "routines", name: "Team with routines", d: "Agents that run on a schedule and hand off work.", next: "Run your team for a week, then check in." },
    { k: "orkestrator", name: "Orkestrator", d: "You run a team of helpers across your AI tools: assign, follow up, check, done.", next: "Keep every agent busy and give them more of the 5 tasks." }
  ];
  const stopIndex = (state) => Math.min(STOPS.length - 1, count(state));
  const levelForStop = (i) => LEVELS.filter((l) => i >= l.min).pop();
  // Self-check: three quick answers place someone on the roadmap.
  const QUIZ = [
    { k: "used", q: "Have you used Grok, InstaClaw, Claude, Muse, Gemini, or similar?", a: [["no", "Not yet"], ["some", "A few times"], ["often", "Often"]] },
    { k: "agents", q: "Have you set up an agent with saved instructions?", a: [["no", "No"], ["one", "One"], ["few", "A few"]] },
    { k: "routines", q: "Do any of them run on a schedule or hand off work?", a: [["no", "No"], ["some", "Some"], ["weekly", "Yes, with weekly check-ins"]] }
  ];
  function placeFromQuiz(ans) {
    ans = ans || {};
    if (ans.agents === "few" && ans.routines === "weekly") return 4;
    if ((ans.agents === "few" || ans.agents === "one") && (ans.routines === "some" || ans.routines === "weekly")) return 3;
    if (ans.agents === "few") return 2;
    if (ans.agents === "one") return 1;
    return 0;
  }
  // Jump ahead: unlocks the first i stages without "New" cards (they already know these).
  function jumpTo(state, i, now) {
    const t = new Date(now || Date.now()).toISOString();
    STAGES.slice(0, i).forEach((x) => { if (!state.unlocked[x.k]) { state.unlocked[x.k] = t; state.announced[x.k] = true; } });
    state.placed = Math.max(state.placed || 0, i); state.walk = "done";
    return stopIndex(state);
  }

  // Facts from saved data. plans: saved, not archived.
  function facts(plans, now) {
    now = now || Date.now();
    const live = (plans || []).filter((p) => p && p.agents && !p.archived && !p.example);   // the example project doesn't count
    let created = 0, pulses = 0, oldest = now;
    live.forEach((p) => {
      created += p.agents.filter((a) => a.setup && a.setup.created).length;
      pulses += (p.pulses || []).length;
      const t = Date.parse(p.created_at || (p.goal && p.goal.created_at) || "");
      if (!isNaN(t)) oldest = Math.min(oldest, t);
    });
    return { plans: live.length, created, pulses, days: Math.floor((now - oldest) / DAY) };
  }
  function fresh() { return { v: 1, walk: null, unlocked: {}, announced: {}, showAll: false }; }
  // Existing users (any saved data, no level state yet) start with everything unlocked and nothing to announce.
  function migrate(state, hasData, now) {
    if (state && state.v) return state;
    const s = fresh();
    if (hasData) { s.walk = "done"; s.migrated = true; STAGES.forEach((x) => { s.unlocked[x.k] = new Date(now || Date.now()).toISOString(); s.announced[x.k] = true; }); }
    return s;
  }
  // Unlocks are sticky. Returns the stages that just unlocked.
  function compute(state, f, now) {
    const added = [];
    STAGES.forEach((x) => { if (!state.unlocked[x.k] && x.test(f)) { state.unlocked[x.k] = new Date(now || Date.now()).toISOString(); added.push(x.k); } });
    return added;
  }
  const count = (state) => STAGES.filter((x) => state.showAll || state.unlocked[x.k]).length;
  function level(state) { const n = count(state); return LEVELS.filter((l) => n >= l.min).pop(); }
  function nextStage(state) { return STAGES.find((x) => !state.unlocked[x.k]) || null; }
  const has = (state, k) => !!(state.showAll || state.unlocked[k]);

  const api = { KEY, STAGES, LEVELS, STOPS, QUIZ, facts, fresh, migrate, compute, count, level, nextStage, has, stopIndex, levelForStop, placeFromQuiz, jumpTo };
  if (typeof document === "undefined") return api;

  // ---------------- browser UI ----------------
  const $ = (s, el) => (el || document).querySelector(s), $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const hasData = () => DATA_KEYS.some((k) => { const v = read(k); return v && (Array.isArray(v) ? v.length : Object.keys(v).length); });
  let state = null, walkStep = 0, timer = null, lastLevel = null, quiz = null, pendingJump = null;
  function load() { state = migrate(read(KEY), hasData()); save(); return state; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage blocked: still works for this visit */ } }
  const plans = () => (window.OrkrApp ? window.OrkrApp.savedPlans() : (read("orkr.plans.v1") || []));
  const firstRun = () => !state.showAll && state.walk !== "done" && !Object.keys(state.unlocked).length && !/[?&](start|view)=/.test(location.search);

  function apply() {
    const b = document.body;
    STAGES.forEach((x) => b.classList.toggle("u-" + x.k, has(state, x.k)));
    b.classList.toggle("show-all", !!state.showAll);
    b.classList.toggle("starter", !has(state, "team"));
    b.classList.toggle("first-run", firstRun());
    b.classList.add("lv-ready");
    const L = level(state), n = count(state);
    const btn = $("#level-btn");
    if (btn) { btn.innerHTML = `<span class="lv-ring" style="--p:${Math.round((n / STAGES.length) * 100)}" aria-hidden="true"></span><span class="lv-name">${esc(L.name)}</span>`; btn.setAttribute("aria-label", `Level ${L.name}, ${n} of ${STAGES.length} unlocked. Open progress and settings.`); }
    // New-dot on nav items unlocked but not yet seen
    STAGES.forEach((x) => $$(`[data-lock="${x.k}"]`).forEach((el) => el.classList.toggle("is-new", has(state, x.k) && !state.announced[x.k] && !state.showAll)));
    b.classList.toggle("quiz-open", !!quiz);
    renderWelcome(); renderCards(); renderRoadmap();
    if (lastLevel && lastLevel !== L.name && window.OrkrApp) window.OrkrApp.toast(`Level up: you are now ${L.name === "Orkestrator" ? "an" : "a"} ${L.name}`);
    lastLevel = L.name;
  }
  function evaluate() {
    const added = compute(state, facts(plans()));
    if (added.length) { save(); apply(); if (window.OrkrApp && window.OrkrApp.plan) window.OrkrApp.renderPlan(); }
    else apply();
    return added;
  }
  const soon = () => { clearTimeout(timer); timer = setTimeout(evaluate, 60); };

  // ----- unlock cards -----
  function cardsHtml() {
    if (!state || state.showAll) return "";
    return STAGES.filter((x) => state.unlocked[x.k] && !state.announced[x.k]).map((x) => `
      <section class="card unlock-card" data-unlock="${x.k}" role="status">
        <span class="new-tag">New</span>
        <h2>${esc(x.name)} unlocked</h2>
        <p>${esc(x.why)}</p>
        <details class="more"><summary>What's new</summary><p>${esc(x.adds)}</p></details>
        <div class="row"><button type="button" class="primary small" data-lv="seen" data-k="${x.k}">Got it</button><span class="d">Level: ${esc(level(state).name)}</span></div>
      </section>`).join("");
  }
  function renderCards() {
    const host = $("#unlocks"); if (!host) return;
    const html = cardsHtml();
    if (host.dataset.html !== html) { host.innerHTML = html; host.dataset.html = html; }
  }

  // ----- roadmap ("Where you are") -----
  function trackHtml(cur, pick) {
    return `<ol class="rm-track" aria-label="Your ORKr roadmap">${STOPS.map((x, i) => `
      <li class="${i < cur ? "done" : i === cur ? "now" : i === cur + 1 ? "next" : ""}${pick === i ? " pick" : ""}">
        <button type="button" data-lv="stop" data-i="${i}" aria-label="${esc(x.name)}${i === cur ? ", you are here" : i < cur ? ", done" : ""}" ${i === cur ? 'aria-current="step"' : ""}><span class="rm-dot">${i < cur ? "✓" : i + 1}</span><span class="rm-name">${esc(x.name)}</span></button></li>`).join("")}</ol>`;
  }
  function listHtml(cur, sugg) {
    return `<ol class="rm-list">${STOPS.map((x, i) => `
      <li class="${i < cur ? "done" : i === cur ? "now" : ""}${sugg === i ? " sugg" : ""}"><span class="rm-dot">${i < cur ? "✓" : i + 1}</span>
        <div><b>${esc(x.name)}</b> <span class="lv-tag">${esc(levelForStop(i).name)}</span>${i === cur ? ` <span class="here">You are here</span>` : ""}${sugg === i && sugg !== cur ? ` <span class="here sugg-t">Your spot</span>` : ""}
        <span class="d">${esc(x.d)}${i > 0 ? ` Unlocks ${esc(STAGES[i - 1].short)}.` : ""}</span></div></li>`).join("")}</ol>`;
  }
  function renderRoadmap() {
    const form = $("#intake"); if (!form) return;
    let host = $("#roadmap-home");
    if (!host) { form.insertAdjacentHTML("afterbegin", `<section class="card roadmap-card" id="roadmap-home" aria-label="Where you are"></section>`); host = $("#roadmap-home"); }
    const cur = stopIndex(state), S0 = STOPS[cur], pj = pendingJump != null && pendingJump > cur ? pendingJump : null;
    host.innerHTML = `
      <div class="row-between"><h2 class="sec-h" style="margin:0">Where you are</h2><button type="button" class="level-pill sm" data-lv="sheet">${esc(level(state).name)}</button></div>
      ${trackHtml(cur, pj)}
      ${pj != null ? `<div class="rm-confirm"><b>Jump ahead to ${esc(STOPS[pj].name)}?</b><span class="d">Shows ${esc(STAGES.slice(cur, pj).map((x) => x.short).join(", "))} now.</span>
        <div class="row"><button type="button" class="primary small" data-lv="jump" data-i="${pj}">Jump ahead</button><button type="button" class="ghost small" data-lv="nojump">Not now</button></div></div>`
      : `<p class="rm-next"><b>${esc(S0.name)}.</b> Next: ${esc(S0.next)}</p>
         ${cur < STOPS.length - 1 ? `<button type="button" class="linkish" data-lv="quiz">Further along? Find your spot</button>` : ""}`}`;
  }
  function quizHtml() {
    if (quiz && quiz.done) {
      const sugg = placeFromQuiz(quiz.ans), cur = stopIndex(state);
      return `<section class="card quiz-card" id="quiz">
        <span class="label">Your spot</span><h2>${esc(STOPS[Math.max(sugg, cur)].name)}</h2>
        <p class="d">${sugg > cur ? `You can skip the basics. Jumping ahead shows ${esc(STAGES.slice(cur, sugg).map((x) => x.short).join(", "))} now.` : sugg < cur ? "You're already further along in ORKr. Keep going." : sugg === 0 ? "Great place to start. Here's how an agent works." : "That matches where you are."}</p>
        ${listHtml(cur, sugg)}
        ${sugg > cur ? `<button type="button" class="primary big" data-lv="jump" data-i="${sugg}">Start at ${esc(STOPS[sugg].name)}</button><button type="button" class="linkish" data-lv="quiz-close">Start from the beginning</button>`
          : sugg === 0 && firstRun() ? `<button type="button" class="primary big" data-lv="walk">See how an agent works</button>` : `<button type="button" class="primary big" data-lv="quiz-close">Done</button>`}
      </section>`;
    }
    return `<section class="card quiz-card" id="quiz">
      <div class="row-between"><span class="label">Find your spot</span><span class="sub">3 questions</span></div>
      ${QUIZ.map((x) => `<fieldset class="qz"><legend>${esc(x.q)}</legend><div class="seg qz-seg">${x.a.map(([v, t]) => `<label><input type="radio" name="qz-${x.k}" value="${v}" ${quiz.ans[x.k] === v ? "checked" : ""}><span>${esc(t)}</span></label>`).join("")}</div></fieldset>`).join("")}
      <button type="button" class="primary big" data-lv="quiz-see" ${QUIZ.every((x) => quiz.ans[x.k]) ? "" : "disabled"}>See my spot</button>
      <button type="button" class="linkish" data-lv="quiz-close">Cancel</button>
    </section>`;
  }

  // ----- welcome + "how an agent works" walkthrough -----
  const WALK = [
    { t: "You ask", d: "Tell your agent what you want, in plain words.", you: "Find 3 flights to Maui in May under $500 each." },
    { t: "It drafts", d: "It does the research and writes a first version.", bot: "Here are 3 options, cheapest first. The Tuesday flight saves $120." },
    { t: "You approve", d: "You check it. You book, send, post, or pay. Never the agent.", ok: "You pick one and book it yourself." }
  ];
  function renderWelcome() {
    const host = $("#welcome"); if (!host) return;
    if (quiz) { const h = quizHtml(); if (host.dataset.q !== h) { host.innerHTML = h; host.dataset.q = h; } return; }
    host.dataset.q = "";
    if (!firstRun()) { if (host.innerHTML) host.innerHTML = ""; return; }
    if (state.walk === null) {
      host.innerHTML = `
        <section class="card welcome-card work-open">
          <div class="wl-mark" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="88" height="88" class="wl-logo" role="img" aria-label="ORKr">
  <style>
    .orkr-mark-stroke {
      fill: none;
      stroke: #FFFFFF;
      stroke-width: 81.92;
      stroke-linecap: butt;
      stroke-dasharray: 836.42 1672.84;
      stroke-dashoffset: 0;
      animation: orkr-o 1.2s cubic-bezier(.22, 1.18, .36, 1) both;
    }
    @keyframes orkr-o {
      /* Close the ring into the O (ends overlap so there is no seam), hold, then open into the smile. */
      0%   { stroke-dasharray: 1204.44 467.40; stroke-dashoffset: 0; }
      32%  { stroke-dasharray: 1684.84 0;      stroke-dashoffset: 0; }
      46%  { stroke-dasharray: 1684.84 0;      stroke-dashoffset: 0; }
      82%  { stroke-dasharray: 744.41 1672.84; stroke-dashoffset: 0; }
      100% { stroke-dasharray: 836.42 1672.84; stroke-dashoffset: 0; }
    }
    @media (prefers-reduced-motion: reduce) {
      .orkr-mark-stroke { animation: none; }
    }
  </style>
  <circle cx="512" cy="512" r="512" fill="#1A6BFF"/>
  <path class="orkr-mark-stroke" d="M778.24,512.00 A266.24,266.24 0 0 1 245.76,512.00 A266.24,266.24 0 0 1 778.24,512.00"/>
</svg>
</div>
          <div class="rt-top"><div class="rt-title"><span class="rt-brand">ORKodoro by ORKr</span></div></div>
          <h1 class="wl-h">The daily planner with agents that make things happen faster.</h1>
          <p class="lead1 subline-w"><span>Agents handle the work.</span> <span>You're only limited by how big your plans are.</span></p>
          <ol class="w-journey" aria-label="How it works"><li><span>${OI("target")}</span>Goals</li><li><span>${OI("layers")}</span>This Week</li><li><span>${OI("sun")}</span>Today</li></ol>
          <div class="tiles-g wl-tiles" role="group" aria-label="Pick a goal">${(window.OrkrRitual ? window.OrkrRitual.AREAS : []).map((t) => `<button type="button" class="tile-g" data-lv="tile" data-k="${t.k}"><span class="t-e" aria-hidden="true">${t.e}</span>${esc(t.l)}</button>`).join("")}</div>
          <form class="wl-build" data-lv-form="build" novalidate>
            <input type="text" id="wl-goal" maxlength="140" placeholder="Your goal" aria-label="Your goal" autocomplete="off">
            <button type="submit" class="primary big" data-lv="build">Build my team →</button>
          </form>
          <div class="wl-links">
            <button type="button" class="linkish" data-demo="soundhook">Try an example</button>
            <button type="button" class="linkish" data-lv="walk">How a helper works</button>
            <button type="button" class="linkish" data-lv="quiz">I already use AI</button>
            <button type="button" class="linkish" data-lv="skip">Skip for now</button>
          </div>
          <p class="calm">🔒 You approve everything · Nothing syncs</p>
          <p class="welcome-indep">ORKr is an independent app, not affiliated with any AI platform.</p>
        </section>`;
      return;
    }
    const s = WALK[walkStep], last = walkStep === WALK.length - 1;
    host.innerHTML = `
      <section class="card walk-card" id="walk" aria-live="polite">
        <div class="row-between"><span class="label">How an agent works</span><span class="sub">${walkStep + 1} of ${WALK.length}</span></div>
        <ol class="walk-steps" aria-hidden="true">${WALK.map((w, i) => `<li class="${i < walkStep ? "done" : i === walkStep ? "now" : ""}"><span>${i + 1}</span>${esc(w.t)}</li>`).join("")}</ol>
        <h2><span class="walk-n">${walkStep + 1}</span>${esc(s.t)}</h2>
        <p>${esc(s.d)}</p>
        <div class="chat-demo">
          ${s.you ? `<p class="bubble you">${esc(s.you)}</p>` : ""}
          ${s.bot ? `<p class="bubble you faded">${esc(WALK[0].you)}</p><p class="bubble bot">${esc(s.bot)}</p>` : ""}
          ${s.ok ? `<p class="bubble bot faded">${esc(WALK[1].bot)}</p><p class="bubble ok"><b>✓</b> ${esc(s.ok)}</p>` : ""}
        </div>
        ${last ? `<p class="d small">Tip: keep passwords and card numbers out of every chat.</p>` : ""}
        <div class="walk-nav">
          <button type="button" class="ghost" data-lv="back" ${walkStep === 0 ? "disabled" : ""}>Back</button>
          <button type="button" class="primary" data-lv="${last ? "walk-done" : "next"}">${last ? "Set my first goal" : "Next"}</button>
        </div>
      </section>`;
  }

  // ----- progress + settings sheet -----
  function openSheet() {
    const sh = $("#level-sheet"), L = level(state), n = count(state), nx = state.showAll ? null : nextStage(state);
    sh.innerHTML = `
      <div class="sheet-box card" role="document">
        <div class="row-between"><h2 id="lv-title">Your progress</h2><button type="button" class="ghost small" data-lv="close">Close</button></div>
        <div class="lv-ladder">${LEVELS.map((l) => `<span class="${l.name === L.name ? "on" : n >= l.min ? "past" : ""}">${esc(l.name)}</span>`).join("")}</div>
        <div class="lv-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${STAGES.length}" aria-valuenow="${n}"><i style="width:${(n / STAGES.length) * 100}%"></i></div>
        <p class="d">${n} of ${STAGES.length} unlocked${nx ? `. Next: ${esc(nx.hint)}` : ""}</p>
        <h3>Your roadmap</h3>
        ${listHtml(stopIndex(state))}
        <button type="button" class="ghost" data-lv="quiz" style="width:100%">Find my spot (3 questions)</button>
        <h3>Settings</h3>
        <label class="switch"><input type="checkbox" id="show-all" ${state.showAll ? "checked" : ""}><span class="sw" aria-hidden="true"></span><span><b>Show everything</b><span class="d">For power users. Every section, right away.</span></span></label>
        <button type="button" class="linkish" data-lv="replay">Replay the agent walkthrough</button>
      </div>`;
    sh.classList.remove("hidden"); document.body.style.overflow = "hidden";
    const c = $("[data-lv=close]", sh); if (c) c.focus();
  }
  function closeSheet() { const sh = $("#level-sheet"); sh.classList.add("hidden"); sh.innerHTML = ""; document.body.style.overflow = ""; }

  function onClick(e) {
    const b = e.target.closest("[data-lv]"); if (!b) return;
    const a = b.dataset.lv;
    if (a === "walk") { quiz = null; state.walk = "walk"; walkStep = 0; }
    else if (a === "quiz") { closeSheet(); quiz = { ans: {}, done: false }; pendingJump = null; apply(); window.scrollTo(0, 0); return; }
    else if (a === "quiz-see") { quiz.done = true; apply(); window.scrollTo(0, 0); return; }
    else if (a === "quiz-close") { quiz = null; if (state.walk === null) state.walk = "done"; save(); apply(); return; }
    else if (a === "stop") { const i = +b.dataset.i, cur = stopIndex(state); pendingJump = i > cur ? i : null; if (i <= cur && window.OrkrApp) window.OrkrApp.toast(`${STOPS[i].name}: ${STOPS[i].d}`); return renderRoadmap(); }
    else if (a === "nojump") { pendingJump = null; return renderRoadmap(); }
    else if (a === "jump") {
      const i = +b.dataset.i; jumpTo(state, i); quiz = null; pendingJump = null; save(); apply();
      if (window.OrkrApp) { window.OrkrApp.toast(`You're at ${STOPS[stopIndex(state)].name}. Level: ${level(state).name}`); if (window.OrkrApp.plan) window.OrkrApp.renderPlan(); }
      window.scrollTo(0, 0); return;
    }
    else if (a === "sheet") return openSheet();
    else if (a === "next") walkStep = Math.min(WALK.length - 1, walkStep + 1);
    else if (a === "back") walkStep = Math.max(0, walkStep - 1);
    else if (a === "tile") {
      const t = window.OrkrRitual && window.OrkrRitual.AREAS.find((x) => x.k === b.dataset.k), inp = $("#wl-goal");
      document.querySelectorAll(".wl-tiles .tile-g").forEach((x) => x.classList.toggle("on", x === b));
      if (inp && t) { inp.value = t.t; inp.focus(); inp.select(); } return;
    }
    else if (a === "build") {
      // First run: the goal goes into Today's Work goals, then straight into the agent builder for it.
      e.preventDefault(); const inp = $("#wl-goal"), t = inp ? inp.value.trim() : "";
      if (!t) { if (inp) inp.focus(); if (window.OrkrApp) window.OrkrApp.toast("Pick or type a goal"); return; }
      let gid = null;
      if (window.OrkrRitual) { const R = window.OrkrRitual, rs = R.load(localStorage.getItem(R.KEY)); try { gid = R.addGoal(rs, { text: t, source: "first" }, []).id; localStorage.setItem(R.KEY, JSON.stringify(rs)); } catch (err) { gid = null; } }
      state.walk = "done"; save(); apply();
      if (window.OrkrRitualUI) window.OrkrRitualUI.reload();
      if (window.OrkrBuilderUI) { if (gid) window.OrkrBuilderUI.openFor(gid); else window.OrkrBuilderUI.openWith(t); }
      return;
    }
    else if (a === "skip" || a === "walk-done") {
      state.walk = "done"; save(); apply();
      // Goals + Today's Work are the opening screen; the full-plan form only shows in full setup (My plans).
      const g = document.body.classList.contains("full-setup") ? $("#goal") : $("#goals .tile-g") || $("#ritual");
      if (g) { if (g.focus) g.focus({ preventScroll: true }); window.scrollTo(0, 0); } return;
    }
    else if (a === "seen") { state.announced[b.dataset.k] = true; save(); apply(); return; }
    else if (a === "close") return closeSheet();
    else if (a === "replay") { closeSheet(); state.walk = "walk"; walkStep = 0; save(); document.body.classList.add("first-run"); renderWalkOnly(); window.scrollTo(0, 0); return; }
    save(); renderWelcome();
  }
  // Replay shows the walkthrough even for people who already have plans.
  function renderWalkOnly() { const prev = state.unlocked; state.unlocked = {}; const sa = state.showAll; state.showAll = false; renderWelcome(); state.unlocked = prev; state.showAll = sa; document.body.classList.add("first-run"); }

  function init() {
    load();
    const top = $(".top-r");
    if (top && !$("#level-btn")) top.insertAdjacentHTML("afterbegin", `<button type="button" class="level-pill" id="level-btn"></button>`);
    const main = $("main.wrap");
    if (main && !$("#welcome")) main.insertAdjacentHTML("afterbegin", `<div id="welcome"></div><div id="unlocks"></div>`);
    if (!$("#level-sheet")) document.body.insertAdjacentHTML("beforeend", `<div id="level-sheet" class="modal hidden" role="dialog" aria-modal="true" aria-labelledby="lv-title"></div>`);
    document.addEventListener("click", onClick);
    document.addEventListener("change", (e) => { const m = /^qz-(\w+)$/.exec(e.target.name || ""); if (m && quiz) { quiz.ans[m[1]] = e.target.value; renderWelcome(); } });
    $("#level-btn").addEventListener("click", openSheet);
    $("#level-sheet").addEventListener("click", (e) => { if (e.target.id === "level-sheet") closeSheet(); });
    $("#level-sheet").addEventListener("change", (e) => { if (e.target.id === "show-all") { state.showAll = e.target.checked; if (state.showAll) state.walk = "done"; save(); apply(); if (window.OrkrApp && window.OrkrApp.plan) window.OrkrApp.renderPlan(); } });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#level-sheet").classList.contains("hidden")) closeSheet(); });
    // Re-check after anything that can save: plan renders, the saved list, other tabs.
    const out = $("#output"); if (out) new MutationObserver(soon).observe(out, { childList: true });
    window.addEventListener("storage", soon);
    evaluate();
  }
  document.addEventListener("DOMContentLoaded", init);
  return Object.assign(api, {
    has: (k) => (state ? has(state, k) : true), // browser form: OrkrLevels.has("team")
    hasIn: has, state: () => state, evaluate, cardsHtml, openSheet,
    // Unlock up to stage i (used by the example project, which shows the whole app).
    jump: (i) => { if (stopIndex(state) < i) { jumpTo(state, i); save(); apply(); } }
  });
});
