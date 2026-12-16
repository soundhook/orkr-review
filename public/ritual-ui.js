/* ORKodoro by ORKr: Today's Work UI (goals, the work table, assign). Home card (#ritual) plus a project-scoped view inside the Project card
   (#rt-scope). Local only. Suggestions come from your saved projects and past check-offs; nothing syncs live. */
(function () {
  "use strict";
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const RT = window.OrkrRitual, S = window.OrkrEngine, O = window.OrkrOps, P = window.OrkrProjects;
  const A = () => window.OrkrApp, PUI = () => window.OrkrProjectsUI;
  const icon = (id, z, cls) => (PUI() ? PUI().orkIcon(id, z, cls) : "");
  const MOON = `<svg class="moon" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="currentColor"/></svg>`;
  let st = RT.load(localStorage.getItem(RT.KEY));
  const ui = { view: "today", gOpen: null, open: {}, sub: null, fix: null, morning: null, tile: null, assign: null, pop: null, goalPop: null };
  function save() { try { localStorage.setItem(RT.KEY, JSON.stringify(st)); } catch (e) { /* storage full or blocked */ } }
  function reload() { st = RT.load(localStorage.getItem(RT.KEY)); }
  function plans() { const a = A(); if (!a) return []; const cur = a.plan, list = a.savedPlans(); return cur && cur.agents ? list.filter((p) => p.id !== cur.id).concat(cur.saved || cur.example ? [cur] : []) : list; }
  const fleet = () => RT.fleet(plans(), S);
  function withPlan(pid, fn) {
    const a = A(); if (!a || !pid) return;
    if (a.plan && a.plan.id === pid) { fn(a.plan); a.persist(true); return; }
    const list = a.savedPlans(), p = list.find((x) => x.id === pid); if (!p) return; fn(p); a.saveAll(list);
  }
  const planName = (pid) => { const p = plans().find((x) => x.id === pid); return p ? RT.projectName(p) : ""; };
  const today = () => new Date().toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });

  // ---------- migration: open per-project rounds become goals ----------
  function migrate() {
    const a = A(); if (!a) return 0;
    const list = a.savedPlans(); let n = RT.migratePlans(st, list.filter((p) => p.orkodoro && p.orkodoro.tasks));
    if (n) a.saveAll(list);
    if (a.plan && a.plan.orkodoro && a.plan.orkodoro.tasks) { n += RT.migratePlans(st, [a.plan]); a.persist(); }
    if (n) save();
    return n;
  }

  // ---------- pieces ----------
  const ST_CLS = { assigned: "st-assigned", working: "st-working", check: "st-check", redo: "st-redo", done: "st-done" };
  const ST_LABEL = { assigned: "To do", working: "Working", check: "Your OK", redo: "Redo", done: "Done" };
  // Rounds as a quiet dot track: green came back right, red redo or wrong, blue overnight, ring = working now.
  function rounds(t) {
    const k = (r) => (r.kind === "ok" ? "ok" : r.kind === "night" ? "night" : r.kind === "wrong" ? "wrong" : "redo");
    let out = t.rounds.slice(-4).map((r) => `<span class="rd rd-${k(r)}" role="img" aria-label="${esc(RT.ROUND_KINDS[r.kind] || r.kind)}"></span>`).join("");
    if (!t.done && (t.status === "working" || (t.status === "assigned" && t.who === "agent" && !t.rounds.length))) out += `<span class="rd rd-work" role="img" aria-label="Working"></span>`;
    return out;
  }
  function owner(t, fl) {
    if (t.who === "me") return "You";
    const a = fl.find((x) => x.id === t.agent_id);
    return a ? a.role : `Any ${RT.TYPES[t.type] ? RT.TYPES[t.type].label : ""} helper`.replace(/\s+/g, " ");
  }
  const ownerOpts = (t, fl) => `<option value="" ${t.who === "me" ? "selected" : ""}>Me</option>` + fl.map((a) => `<option value="${esc(a.id)}" ${a.id === t.agent_id ? "selected" : ""}>${esc(a.role)}${a.platform ? ` (${esc(a.platform)})` : ""}</option>`).join("");
  const I = (n, z, l) => (window.OrkrIcons ? window.OrkrIcons.svg(n, z, l) : "");
  const AV = (name, z, me) => (window.OrkrIcons ? window.OrkrIcons.avatar(name, z, me) : "");
  const avWork = (name, z, me, on) => {
    const av = AV(name, z, me);
    return on ? `<span class="o-av-wrap is-working">${av}<span class="o-av-ring" aria-hidden="true"></span></span>` : av;
  };
  const fmtStarted = (isoStr) => {
    if (!isoStr) return "";
    const d = new Date(isoStr); if (isNaN(d)) return "";
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  };
  const fmtElapsed = (isoStr) => {
    if (!isoStr) return "";
    const m = Math.max(0, Math.floor((Date.now() - new Date(isoStr).getTime()) / 60000));
    if (m < 1) return "just started";
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60), mm = m % 60;
    return mm ? `${h}h ${mm}m` : `${h}h`;
  };
  const workLine = (t) => {
    if (t.done || t.status !== "working") return "";
    const start = fmtStarted(t.started_at), el = fmtElapsed(t.started_at);
    const bits = ["Working"];
    if (start) bits.push(`started ${start}`);
    if (el) bits.push(`<span data-started="${esc(t.started_at)}">${esc(el)}</span>`);
    return `<span class="w-work">${bits.join(" · ")}</span>`;
  };
  const WU = () => window.OrkrWeekUI;
  const emojiFor = (g) => (WU() ? WU().goalBadge(g, []).area : (RT.areaByKey(g.area) || RT.areaFor(g.text))).e;
  // One row of the Today's Work table: task + helper, rounds, status, and the box you tap when it's finished.
  function resultCard(g, t, fl) {
    const ids = `data-g="${g.id}" data-s="${t.id}"`, a = fl.find((x) => x.id === t.agent_id);
    return `<div class="o-result" data-key="${g.id}:${t.id}">
      <p class="o-result-who"><b>${esc(a ? a.role : owner(t, fl))}</b><span>${esc(t.text)}</span></p>
      <label class="o-field-l" for="rs-${g.id}-${t.id}">Result</label>
      <textarea class="o-input o-result-in" id="rs-${g.id}-${t.id}" rows="3" maxlength="4000" data-rt-result ${ids} placeholder="Paste what your agent sent back" aria-label="Paste what your agent sent back">${esc(t.result || "")}</textarea>
      <div class="o-row-btns">
        <button type="button" class="o-btn o-btn-sm o-btn-quiet" data-rt="copy-result-prompt" ${ids}>${I("copy", 16)}Copy prompt</button>
        <button type="button" class="o-btn o-btn-sm o-btn-tint" data-rt="sub-done" ${ids}>${I("check", 16)}Approve</button>
        <button type="button" class="o-btn o-btn-sm o-btn-danger" data-rt="fix-open" ${ids}>${I("pencil", 16)}Redo</button>
        <button type="button" class="o-btn o-btn-sm o-btn-quiet" data-rt="follow" ${ids}>${I("redo", 16)}Follow up</button>
      </div>
      ${ui.fix === `${g.id}:${t.id}` ? fixBox(ids) : ""}
    </div>`;
  }
  function workRow(g, t, fl) {
    const key = `${g.id}:${t.id}`, open = ui.sub === key, ids = `data-g="${g.id}" data-s="${t.id}"`, redo = t.status === "redo" && !t.done, a = fl.find((x) => x.id === t.agent_id);
    const working = !t.done && t.status === "working";
    const whoName = t.who === "me" ? "You" : (a ? a.role : owner(t, fl));
    return `<li class="w-row${t.done ? " done" : ""}${redo ? " redo" : ""}${working ? " is-working" : ""}${open ? " open" : ""}${ui.pop === key ? " just" : ""}" data-key="${key}">
      ${t.who === "me" ? AV("You", 40, true) : avWork(whoName, 40, false, working)}
      <button type="button" class="w-task" data-rt="sub-open" ${ids} aria-expanded="${open}">
        <span class="w-title">${esc(t.text)}${t.night ? `<span class="moon-e" role="img" aria-label="overnight">${I("moon", 14)}</span>` : ""}${t.bottleneck && !t.done ? `<span class="bn-dot">First</span>` : ""}</span>
        <span class="w-meta"><span class="w-sub">${esc(owner(t, fl))}</span><span class="w-goal">${esc(RT.projectName({ goal: { statement: g.text } }) || g.text)}</span>${workLine(t)}</span></button>
      <span class="w-right"><span class="w-st ${ST_CLS[t.status]}">${ST_LABEL[t.status]}</span><span class="w-rounds">${rounds(t)}</span></span>
      <button type="button" class="w-box o-check${t.done ? " on" : ""}" data-rt="sub-done" ${ids} aria-pressed="${t.done}" aria-label="${t.done ? "Finished. Tap to reopen" : "Mark finished"}: ${esc(t.text)}"><span class="o-check-c">${I("check", 16)}</span></button>
      ${working ? `<p class="w-hint o-caption">Tracking what you assigned. Nothing watches the agent live.</p>` : ""}
      ${!t.done && t.status === "check" ? resultCard(g, t, fl) : ""}
      ${redo ? `<div class="w-fix"><div class="o-row-btns"><button type="button" class="o-btn o-btn-sm o-btn-danger fix-btn" data-rt="fix-open" ${ids}>${I("pencil", 16)}Fix prompt</button><button type="button" class="o-btn o-btn-sm o-btn-quiet fu-btn" data-rt="follow" ${ids}>${I("redo", 16)}Follow up</button></div>
        <p class="w-hint">Fix it and send round ${t.rounds.length + 1}.</p>${ui.fix === key ? fixBox(ids) : ""}</div>` : ""}
      ${open && !t.done && t.status !== "check" ? subActs(g, t, fl) : ""}
    </li>`;
  }
  const fixBox = (ids) => `<div class="fix-box"><input type="text" id="rf-what" maxlength="300" placeholder="What went wrong?" aria-label="What went wrong">
    <input type="text" id="rf-dir" maxlength="400" placeholder="What good looks like" aria-label="What good looks like">
    <button type="button" class="o-btn o-btn-sm o-btn-primary" data-rt="fix-copy" ${ids}>${I("copy", 16)}Copy fix</button></div>`;
  function subActs(g, t, fl) {
    const ids = `data-g="${g.id}" data-s="${t.id}"`, agent = t.who === "agent";
    return `<div class="w-acts">
      <div class="row act-row">
        ${agent ? `<button type="button" class="act" data-rt="prompt" ${ids}>${I("copy", 16)}Copy task</button>` : ""}
        ${agent && t.status !== "redo" ? `<button type="button" class="act" data-rt="follow" ${ids}>${I("redo", 16)}Follow up</button>` : ""}
        ${t.status !== "redo" ? `<button type="button" class="act ok" data-rt="round" data-k="ok" ${ids}>${I("check", 16)}Looks right</button>` : ""}
        <button type="button" class="act redo" data-rt="round" data-k="redo" ${ids}>${I("redo", 16)}Redo</button>
        ${t.status === "redo" ? "" : `<button type="button" class="act fix" data-rt="fix-open" ${ids}>${I("pencil", 16)}Fix prompt</button>`}
      </div>
      ${ui.fix === `${g.id}:${t.id}` && t.status !== "redo" ? fixBox(ids) : ""}
      <div class="row own-row"><label class="mini">Who<select class="plat-mini" data-rt-own ${ids}>${ownerOpts(t, fl)}</select></label>
        <label class="mini">Status<select class="plat-mini" data-rt-st ${ids}>${Object.entries(ST_LABEL).map(([k, v]) => `<option value="${k}" ${k === t.status ? "selected" : ""}>${v}</option>`).join("")}</select></label>
        <button type="button" class="pill-tog ${t.bottleneck ? "on" : ""}" data-rt="bottleneck" ${ids} aria-pressed="${!!t.bottleneck}">${I("flag", 16)}First</button>
        ${agent ? `<button type="button" class="pill-tog ${t.night ? "on" : ""}" data-rt="night" ${ids} aria-pressed="${!!t.night}">${I("moon", 16)}Overnight</button>` : ""}
        <button type="button" class="linkish small" data-rt="sub-remove" ${ids}>Remove</button></div>
      <details class="mini-d"><summary>Notes</summary><textarea data-rt-ctx ${ids} rows="2" maxlength="1000" placeholder="Links, decisions">${esc(t.context)}</textarea></details>
    </div>`;
  }
  // Streak + today's check-offs: small, friendly.
  function gameHtml() {
    const n = RT.streak(st), c = RT.checksToday(st);
    return `<p class="rt-game o-meta" id="rt-game"><span class="rt-streak${n ? " on" : ""}${ui.bump ? " bump" : ""}">${I("flame", 16)}<span>${n ? `<b>${n}</b>-day streak` : "Start a streak"}</span></span> <span class="rt-today">${I("check", 16)}<span><b>${c}</b> ${c === 1 ? "check-off" : "check-offs"} today</span></span></p>`;
  }
  // Hero on Today: how much of your team is working. Idle helpers get a one-tap "Assign next" linked to a goal.
  function teamRing(fl, goals) {
    const W = WU(), md = W ? W.moreDoneN(RT.active(st).concat(st.goals.filter((g) => g.status === "done"))) : 0;
    if (!fl.length) return `<section class="o-card o-hero" id="team-ring" aria-labelledby="ring-h">
      <h2 class="o-label" id="ring-h">Agents working</h2><p class="ring o-num" role="img" aria-label="No agents yet"><b>0</b></p>
      <p class="o-caption">Most agents sit idle. ORKestrate yours.</p></section>`;
    const fs = RT.fleetStatus(st, fl), sugs = RT.idleSuggestions(st, fl), working = fs.filter((a) => a.state !== "idle").length, idle = fs.filter((a) => a.state === "idle");
    const LBL = { busy: "Working", review: "Your OK", idle: "Idle" };
    return `<section class="o-card o-hero" id="team-ring" aria-labelledby="ring-h">
      <div class="o-hero-head"><h2 class="o-label" id="ring-h">Agents working</h2>
        <ul class="o-stack" aria-label="Your team">${fs.map((a, i) => `<li class="ra ${a.state}" title="${esc(a.role)}: ${LBL[a.state]}">${avWork(a.role, 28, false, a.state === "busy")}<b class="sr">${esc(a.role)}, ${LBL[a.state]}</b></li>`).join("")}${fs.length > 5 ? `<li class="o-more" aria-hidden="true">+${fs.length - 5}</li>` : ""}</ul></div>
      <p class="ring o-num" role="img" aria-label="${working} of ${fs.length} agents working"><b>${working}</b><span>/${fs.length}</span></p>
      <div class="o-meter" aria-hidden="true"><i style="width:${Math.round((working / fs.length) * 100)}%"></i></div>
      <p class="o-delta"><span class="o-up" id="more-done">${I("up", 14)}<b>${md}</b> done by your team this week</span>${idle.length ? `<span class="o-sep">${idle.length} idle</span>` : ""}</p>
      ${gameHtml()}
      ${(() => { const jobs = goals.flatMap((g) => g.subtasks.filter((t) => !t.done && t.status === "working" && t.who === "agent").map((t) => ({ g, t, a: fl.find((x) => x.id === t.agent_id) })));
        return jobs.length ? `<ul class="o-work-live" aria-label="Assigned work">${jobs.slice(0, 4).map((j) => `<li>${avWork(j.a ? j.a.role : "Agent", 28, false, true)}<span class="o-row-main"><b>${esc(j.a ? j.a.role : "Agent")}</b>${workLine(j.t)}</span></li>`).join("")}</ul><p class="o-caption">Tracking what you assigned. Nothing watches the agent live.</p>` : ""; })()}
      ${idle.length ? `<ul class="o-list o-idle">${idle.map((a) => { const sg = sugs.find((x) => x.agent.id === a.id); return `<li class="ra-row">${AV(a.role, 40)}<span class="o-row-main"><b>${esc(a.role)}</b><span>${sg && sg.goal ? `Idle · ${esc(RT.projectName({ goal: { statement: sg.goal.text } }))}` : "Idle"}</span></span>
        ${sg && sg.goal ? `<button type="button" class="o-btn o-btn-sm o-btn-tint" data-rt="idle-assign" data-a="${esc(a.id)}" data-g="${sg.goal.id}" aria-label="Assign next task to ${esc(a.role)}">Assign</button>` : `<button type="button" class="o-btn o-btn-sm o-btn-tint" data-rt="next-goal">Add goal</button>`}</li>`; }).join("")}</ul>` : ""}
      ${(() => { const hr = new Date().getHours(); const night = hr >= 20 || hr < 6; return night && idle.length ? `<p class="o-nudge"><button type="button" class="o-link" data-rt="assign-night">${I("moon", 16)}Give an idle agent an overnight task</button></p>` : `<p class="o-caption">Most agents sit idle. ORKestrate yours.</p>`; })()}
    </section>`;
  }
  // Three simple tabs: Goals, This Week, Today (default). Plus the "more done" counter.
  function tabs() {
    const waiting = RT.active(st).reduce((n, g) => n + g.subtasks.filter((t) => !t.done && t.status === "check").length, 0);
    const T = [["goals", "target", "Goals"], ["week", "layers", "This Week"], ["today", "sun", "Today"]];
    return `<nav class="views o-seg o-glass o-dock" aria-label="Planner">${T.map(([k, e, l]) => `<button type="button" class="v-tab${ui.view === k ? " on" : ""}" data-rt="view" data-v="${k}" aria-pressed="${ui.view === k}"${k === "today" && waiting ? ` aria-label="Today, ${waiting} results to review"` : ""}>${I(e, 16)}<span>${l}</span>${k === "today" && waiting ? `<span class="o-badge" aria-hidden="true">${waiting}</span>` : ""}</button>`).join("")}</nav>`;
  }
  function resultsHtml(rows, fl) {
    const waiting = rows.filter((x) => !x.t.done && x.t.status === "check");
    const n = waiting.length;
    return `<section class="o-card o-results" id="results">
      <details class="o-disclosure"${ui.resultsOpen ? " open" : ""}>
        <summary data-rt="results-tog"><span class="o-title3">Results</span><span class="o-count">${n ? `${n} to review` : "None waiting"}</span>${I("chevron", 16)}</summary>
        <div class="o-disc-body">
          ${n ? `<ul class="o-list o-results-list">${waiting.map((x) => `<li><button type="button" class="o-result-jump" data-rt="sub-open" data-g="${x.g.id}" data-s="${x.t.id}"><b>${esc(owner(x.t, fl))}</b><span>${esc(x.t.text)}</span></button></li>`).join("")}</ul>` : `<p class="o-caption">Nothing to review.</p>`}
          <details class="o-how"><summary>How results arrive</summary><p class="o-caption">With MCP (coming soon), agents will post results here automatically. Today, you paste them. Nothing syncs live.</p></details>
        </div>
      </details>
    </section>`;
  }
  // (a) Plans & goals: tap a tile, tweak the words, add.
  function goalsHtml(goals, fl) {
    const full = RT.active(st).length >= RT.MAX_GOALS, sug = full ? [] : RT.suggestions(st, plans(), fl).slice(0, 3), doneT = RT.doneToday(st);
    const tile = ui.tile;
    return `<section class="o-card goals-card" id="goals" aria-labelledby="goals-h">
      <div class="o-sec-head"><h2 id="goals-h" class="o-title2">Goals</h2><span class="o-count">${goals.length ? `${goals.length} of ${RT.MAX_GOALS}` : ""}</span></div>
      ${goals.length ? `<ul class="g-list o-list">${goals.map((g) => { const bd = WU() ? WU().goalBadge(g, fl) : { avatars: "", pct: 0, habit: false, streak: 0 }, hasTeam = !!bd.avatars || g.subtasks.some((t) => t.who === "agent"), op = ui.gOpen === g.id, ar = emojiFor(g); return `<li class="g-item${ui.goalPop === g.id ? " just" : ""}${op ? " open" : ""}" data-gid="${g.id}">
          <span class="g-emo" aria-hidden="true">${ar}</span>
          <button type="button" class="g-main" data-rt="g-open" data-g="${g.id}" aria-expanded="${op}"><b class="g-name">${esc(g.text)}</b><span class="g-prog">${g.subtasks.some((t) => !t.done && t.status === "working") ? `<span class="o-av-wrap is-working g-work" title="Working">${I("bolt", 14)} Working</span>` : ""}${bd.habit ? `${I("flame", 14)} ${bd.streak}` : `<span class="g-bar"><i style="width:${bd.pct}%"></i></span>${bd.pct}%`}${bd.avatars}</span></button>
          ${hasTeam ? "" : `<button type="button" class="g-team need o-btn o-btn-sm o-btn-tint" data-bd-open data-g="${g.id}" aria-label="Build a team for ${esc(g.text)}">${I("users", 16)}Team</button>`}
          <button type="button" class="g-check o-check" data-rt="goal-check" data-g="${g.id}" aria-label="Check off goal: ${esc(g.text)}">${icon("todo", 26)}</button>
          ${op && WU() ? WU().goalDetail(g, fl) : ""}</li>`; }).join("")}</ul>` : ""}
      ${full ? `<p class="sec-note">5 goals. Check one off to add more.</p>` : `
      <div class="tiles-g" role="group" aria-label="Add a goal">${RT.AREAS.map((a) => `<button type="button" class="tile-g${tile && tile.k === a.k ? " on" : ""}" data-rt="tile" data-k="${a.k}" aria-pressed="${!!(tile && tile.k === a.k)}"><span class="t-e">${a.e}</span><span class="t-l">${a.l}</span></button>`).join("")}</div>
      ${tile ? `<div class="g-add"><input type="text" class="o-input" id="rg-new" maxlength="140" value="${esc(tile.t)}" placeholder="Your goal" aria-label="Your goal"><button type="button" class="primary" data-rt="goal-quick">Add</button></div>` : ""}
      ${sug.length ? `<div class="g-sug" aria-label="Suggested">${sug.map((x) => `<span class="sug-chip" data-key="${esc(x.key)}"><button type="button" data-rt="sug-accept" data-key="${esc(x.key)}" title="${esc(x.why)}">＋ <b>${esc(x.text)}</b></button><button type="button" class="x" data-rt="sug-dismiss" data-key="${esc(x.key)}" aria-label="Dismiss">×</button></span>`).join("")}</div>` : ""}`}
      ${doneT.length ? `<details class="g-done o-disclosure"><summary>${I("check", 16)} ${doneT.length} checked off today</summary><ul>${doneT.map((g) => `<li>${esc(g.text)} <button type="button" class="o-link" data-rt="goal-uncheck" data-g="${g.id}">Undo</button></li>`).join("")}</ul></details>` : ""}
    </section>`;
  }
  // (b) Today's Work: the table.
  function assignHtml(goals, fl) {
    if (!ui.assign) return "";
    const gid = ui.assign.g || (goals[0] && goals[0].id), who = ui.assign.who || "";
    const shell = (inner) => `<div class="o-sheet-wrap"><button type="button" class="o-scrim" data-rt="assign-open" aria-label="Close"></button>
      <div class="assign-box o-sheet" id="assign-box" role="dialog" aria-modal="true" aria-labelledby="as-h"><span class="o-grab" aria-hidden="true"></span>
        <div class="o-sheet-head"><h2 id="as-h" class="o-title3" tabindex="-1">Assign next task</h2><button type="button" class="o-icon-btn" data-rt="assign-open" aria-label="Close">${I("x", 20)}</button></div>${inner}</div></div>`;
    if (!goals.length) return shell(`<p class="o-caption">Add a goal first.</p><button type="button" class="o-btn o-btn-primary o-block" data-rt="next-goal">Add a goal</button>`);
    return shell(`
      <p class="o-label">Goal</p><div class="chip-row o-chips" role="group" aria-label="Goal">${goals.map((g) => `<button type="button" class="chip-btn${g.id === gid ? " on" : ""}" data-rt="as-goal" data-g="${g.id}" aria-pressed="${g.id === gid}">${esc(RT.projectName({ goal: { statement: g.text } }))}</button>`).join("")}</div>
      <p class="o-label">Who</p><div class="chip-row o-chips" role="group" aria-label="Who">${[{ id: "", role: "Me", me: true }].concat(fl.map((a) => ({ id: a.id, role: a.role }))).map((a) => `<button type="button" class="chip-btn${a.id === who ? " on" : ""}" data-rt="as-who" data-a="${esc(a.id)}" aria-pressed="${a.id === who}">${AV(a.role, 22, a.me)}${esc(a.role)}</button>`).join("")}</div>
      <div class="o-field-row"><input type="text" class="o-input" id="as-text" maxlength="160" placeholder="Task (optional)" aria-label="Task" value="${esc(ui.assign.text || "")}">
        ${who ? `<span class="sg2 dn" role="group" aria-label="When"><button type="button" class="${ui.assign.night ? "" : "on"}" data-rt="as-night" data-n="0" aria-pressed="${!ui.assign.night}" aria-label="Today">${I("sun", 18)}</button><button type="button" class="${ui.assign.night ? "on" : ""}" data-rt="as-night" data-n="1" aria-pressed="${!!ui.assign.night}" aria-label="Overnight">${I("moon", 18)}</button></span>` : ""}</div>
      <button type="button" class="o-btn o-btn-primary o-block" data-rt="as-go">Assign</button>`);
  }
  function workHtml(scope, goals, rows, fl) {
    const fs = RT.fleetStatus(st, fl), busy = fs.filter((a) => a.state !== "idle").length, idleA = fs.filter((a) => a.state === "idle");
    const done = rows.filter((x) => x.t.done).length, redos = rows.reduce((n, x) => n + x.t.rounds.filter((r) => r.kind === "redo" || r.kind === "wrong").length, 0);
    const cnt = (f) => rows.filter((x) => f(x.t)).length;
    const STAGES = [["Assign", cnt((t) => !t.done && t.status === "assigned")], ["Follow up", cnt((t) => !t.done && t.status === "working")], ["Check", cnt((t) => !t.done && (t.status === "check" || t.status === "redo"))], ["Done", done]];
    return `<section class="o-card work-card" id="work" aria-labelledby="work-h">
      <div class="o-sec-head"><h2 id="work-h" class="o-title2">${esc(RT.HEADING)}${scope ? ` <span class="o-muted">· this project</span>` : ""}</h2><span class="o-count">${done} of ${rows.length}</span></div>
      ${scope ? gameHtml() : ""}
      <ol class="w-steps o-stats" aria-label="Stages">${STAGES.map(([l, n], i) => `<li class="s${i + 1}"><b>${n}</b><span>${l}</span></li>`).join("")}</ol>
      ${rows.length ? `<ul class="w-list o-list" aria-label="Tasks">${rows.map((x) => workRow(x.g, x.t, fl)).join("")}</ul>` : `<p class="w-empty o-empty">${goals.length ? "No tasks yet." : "Add a goal to start."}</p>`}
      <p class="w-sum o-caption" id="rt-strip" role="status">${done} done · ${busy} ${busy === 1 ? "agent" : "agents"} busy · ${idleA.length} idle · ${redos} ${redos === 1 ? "redo" : "redos"}</p>
      ${scope ? `<button type="button" class="o-btn o-btn-tint o-block" data-rt="assign-open" aria-expanded="${!!ui.assign}">${I("plus", 18)}Assign next task</button>${assignHtml(goals, fl)}` : ""}
      ${overnightHtml(fl)}
      ${scope ? `<button type="button" class="o-link" data-rt="open-home">Open Today ${I("chevron", 16)}</button>` : ""}
    </section>`;
  }
  function overnightHtml(fl) {
    const on = RT.overnight(st), mp = ui.morning;
    if (!on.all.length) return "";
    return `<details class="rt-night o-disclosure" id="rt-night" ${mp ? "open" : ""}><summary>${I("moon", 18)}<span>Overnight · ${on.back.length} back · ${on.open.length} out</span>${I("chevron", 16)}</summary>
      <div class="o-disc-body">
      ${on.open.length ? `<button type="button" class="o-btn o-btn-sm o-btn-quiet night-cta" data-rt="copy-night">${I("copy", 16)}Copy tonight's tasks (${on.open.length})</button>` : ""}
      <textarea class="o-input" id="rt-mc" rows="3" placeholder="Paste the morning reply" aria-label="Morning reply"></textarea>
      <button type="button" class="o-btn o-btn-sm o-btn-quiet" data-rt="read-morning">Read it</button>
      ${mp ? mp.matched.length ? `<div class="preview" id="rt-mc-preview"><ul>${mp.matched.map((m) => `<li>${esc(m.text)}</li>`).join("")}</ul>
        <div class="o-row-btns"><button type="button" class="o-btn o-btn-sm o-btn-primary" data-rt="apply-morning">Move to Your OK</button><button type="button" class="o-btn o-btn-sm o-btn-quiet" data-rt="clear-morning">Cancel</button></div></div>`
        : `<p class="warn-line" id="rt-mc-preview">${mp.found ? "No match." : "Couldn't read that."}</p>` : ""}
      </div>
    </details>`;
  }
  // One primary action, trailing next to the tab bar (HIG: tab accessory / trailing control, not a mid-content FAB).
  function fab() {
    if (ui.assign) return "";
    if (!fleet().length) return `<button type="button" class="o-fab o-btn o-btn-primary o-glass" data-rt="next-goal">${I("plus", 20)}<span>Build your team</span></button>`;
    return `<button type="button" class="o-fab o-btn o-btn-primary o-glass" data-rt="assign-open" aria-expanded="false" aria-haspopup="dialog" aria-label="Assign next task">${I("plus", 18)}<span>Assign</span></button>`;
  }
  function dockRow(extra) { return `<div class="o-dock-row">${tabs()}${extra || ""}</div>`; }
  function isPhone() { return window.matchMedia("(max-width: 1023px)").matches; }
  function isPlanner() { return ["view-today", "view-week", "view-goals"].some((c) => document.body.classList.contains(c)); }
  function chromeTitle() {
    const b = document.body;
    if (b.classList.contains("view-today")) return "Today";
    if (b.classList.contains("view-week")) return "This Week";
    if (b.classList.contains("view-goals")) return "Goals";
    const saved = document.querySelector("#saved");
    if (saved && !saved.classList.contains("hidden")) return "My plans";
    const output = document.querySelector("#output");
    if (output && !output.classList.contains("hidden")) {
      const lab = output.querySelector(".plan-head .label, #plan-title");
      return (lab && lab.textContent.trim()) || "Your plan";
    }
    if (b.classList.contains("full-setup")) {
      const intake = document.querySelector("#intake");
      if (intake && !intake.classList.contains("hidden") && !b.classList.contains("first-run")) return "Full setup";
    }
    if (b.classList.contains("learn")) return "Learn";
    return "";
  }
  function closeMore() { document.body.classList.remove("o-more-open"); const b = document.querySelector(".o-more-btn"); if (b) b.setAttribute("aria-expanded", "false"); }
  function restoreTools() {
    const top = document.querySelector(".top"), tabs = document.querySelector(".tabs"), topR = document.querySelector(".top-r"), panel = document.querySelector("#o-more-panel");
    if (top && topR && topR.parentElement !== top) top.appendChild(topR);
    if (top && tabs && tabs.parentElement && tabs.parentElement.id === "o-more-panel") top.after(tabs);
    if (panel) panel.remove();
    const more = document.querySelector(".o-more-btn"); if (more) more.remove();
    closeMore();
  }
  let chromeLock = false;
  function syncChrome() {
    if (chromeLock) return;
    const top = document.querySelector(".top"); if (!top) return;
    chromeLock = true;
    try { syncChromeBody(top); } finally { chromeLock = false; }
  }
  function syncChromeBody(top) {
    let t = top.querySelector(".o-bar-title");
    if (!t) {
      t = document.createElement("span");
      t.className = "o-bar-title";
      t.setAttribute("aria-hidden", "true");
      const brand = top.querySelector(".brand");
      if (brand && brand.nextSibling) top.insertBefore(t, brand.nextSibling);
      else top.appendChild(t);
    }
    const title = chromeTitle();
    t.textContent = title;
    t.hidden = !title;
    const compact = isPhone();
    document.body.classList.toggle("o-compact-chrome", compact);
    if (!compact) { restoreTools(); onScroll(); return; }
    let more = top.querySelector(".o-more-btn");
    if (!more) {
      more = document.createElement("button");
      more.type = "button";
      more.className = "o-icon-btn o-more-btn";
      more.setAttribute("aria-label", "Menu");
      more.setAttribute("aria-haspopup", "true");
      more.setAttribute("data-o", "more");
      more.innerHTML = I("dots", 20);
      top.appendChild(more);
    }
    more.setAttribute("aria-expanded", document.body.classList.contains("o-more-open") ? "true" : "false");
    let panel = document.querySelector("#o-more-panel");
    const tabs = document.querySelector(".tabs"), topR = document.querySelector(".top-r");
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "o-more-panel";
      panel.className = "o-more-panel o-glass";
      panel.setAttribute("role", "menu");
      panel.setAttribute("aria-label", "Menu");
      document.body.appendChild(panel);
    }
    if (topR && topR.parentElement !== panel) panel.appendChild(topR);
    if (tabs && tabs.parentElement !== panel) panel.appendChild(tabs);
    onScroll();
  }
    // Title collapse is distance-from-top (HIG Toolbars: large title shrinks as you scroll, returns at the top).
  // Tab bar minimize is direction-based and iPhone-only (TabBarMinimizeBehavior.onScrollDown).
  let lastY = 0;
  function onScroll() {
    const planner = isPlanner();
    const title = (document.querySelector(".o-bar-title") || {}).textContent || "";
    const y = window.scrollY || 0;
    const phone = isPhone();
    document.body.classList.toggle("o-scrolled", !!title && y > 40);
    if (!planner || !phone) { document.body.classList.remove("o-minimized"); lastY = y; return; }
    if (y <= 8) document.body.classList.remove("o-minimized");
    else if (y > lastY + 8) document.body.classList.add("o-minimized");
    else if (y < lastY - 8) document.body.classList.remove("o-minimized");
    lastY = y;
  }
  // Check-it items (agents waiting on you) float to the top, then redo, bottlenecks, the rest, done last.
  const ORDER = { check: 0, redo: 1, working: 2, assigned: 3, done: 5 };
  function workRows(goals) {
    const today = RT.dayKey();
    const wait = (t) => !t.done && t.status === "check";
    return goals.flatMap((g) => g.subtasks.filter((t) => !t.done || (t.done_at && RT.dayKey(t.done_at) === today)).map((t) => ({ g, t })))
      .sort((a, b) => (a.t.done - b.t.done) || (wait(b.t) - wait(a.t)) || ((b.t.bottleneck && !b.t.done) - (a.t.bottleneck && !a.t.done)) || (ORDER[a.t.status] - ORDER[b.t.status]));
  }
  function body(scope) {
    const flAll = fleet(), fl = scope ? flAll.filter((a) => a.plan_id === scope) : flAll;
    const inScope = (g) => !scope || g.plan_id === scope || g.subtasks.some((t) => t.plan_id === scope);
    const goals = RT.sortedGoals(st).filter(inScope), rows = workRows(goals);
    if (scope) return workHtml(scope, goals, rows, fl);
    const W = WU();
    if (ui.view === "goals") return `${dockRow()}${goalsHtml(goals, flAll)}`;
    if (ui.view === "week") return `${dockRow()}${W ? W.weekHtml(goals, flAll) : ""}`;
    const d = new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
    return `${dockRow(fab())}<header class="o-pagehead"><p class="o-eyebrow">${esc(d)}</p><h1 class="o-large" id="today-title">Today</h1></header>
      <div class="o-cols"><div class="o-col">${teamRing(flAll, goals)}${W ? W.sleptHtml(st, flAll) + W.big3Html("day", goals) : ""}</div>
      <div class="o-col">${resultsHtml(rows, flAll)}${workHtml(null, goals, rows, flAll)}${W ? W.otherHtml() + W.winHtml() : ""}</div></div>
      <p class="o-trust">${I("shield", 16)}You approve everything. Nothing syncs or runs live.</p>${assignHtml(goals, flAll)}`;
  }
  // Home: Goals + Today's Work (the team builder sits right under it).
  function renderHome() {
    const host = $("#ritual"); if (!host) return;
    const show = $("#output").classList.contains("hidden") && !document.body.classList.contains("first-run");
    host.classList.toggle("hidden", !show);
    host.innerHTML = show ? body(null) : "";
    ["goals", "week", "today"].forEach((v) => document.body.classList.toggle(`view-${v}`, show && ui.view === v));
    syncChrome();
  }
  function scopedHtml(p) { return `<div id="rt-scope" data-plan="${esc(p.id)}">${body(p.id)}</div>`; }
  // Only one live copy at a time (home or project), so element ids stay unique.
  function setView(v) { ui.view = ["goals", "week", "today"].includes(v) ? v : "today"; renderAll(); }
  function openAssign(text) { setView("today"); ui.assign = { g: null, who: "", night: false, text: text || "" }; renderAll(); focusSheet(); }
  function renderScope() { const el = $("#rt-scope"); if (el) el.innerHTML = $("#output").classList.contains("hidden") ? "" : body(el.dataset.plan); }
  // Sheet focus: move in on open, back to the button that opened it on close, keep place on re-render.
  const visible = (sel) => Array.from(document.querySelectorAll(sel)).find((e) => e.offsetParent);
  function focusSheet() { const h = visible("#assign-box #as-h"); if (h) h.focus({ preventScroll: true }); }
  function returnFocus() { const b = visible("#ritual .o-fab") || visible("[data-rt=assign-open]"); if (b) b.focus({ preventScroll: true }); }
  function refocus(sel) { const e = visible(`#assign-box ${sel}`); if (e) e.focus({ preventScroll: true }); }
  function onKey(e) { if (e.key !== "Escape") return; if (document.body.classList.contains("o-more-open")) { closeMore(); return; } if (ui.assign) { ui.assign = null; renderAll(); returnFocus(); } }
  function renderAll() { const y = window.scrollY; renderHome(); renderScope(); if (window.OrkrBuilderUI) window.OrkrBuilderUI.refresh(); window.scrollTo(0, y); }
  document.addEventListener("orkr:open-goal", () => { reload(); renderAll(); });


  // ---------- actions ----------
  function recordOnPlan(g) {
    if (g.recorded) return;
    const pids = [...new Set([g.plan_id].concat(g.subtasks.map((t) => t.plan_id)).filter(Boolean))];
    pids.forEach((pid) => withPlan(pid, (p) => {
      P.ensure(p); const rec = RT.planRecord(g, pid); if (!rec.tasks.length) return;
      p.orkodoro = Object.assign(rec, { round: p.orkodoros.length + 1 });
      P.finishOrkodoro(p, { result: RT.progress(g).allDone ? "done" : "not" }, O);
    }));
    g.recorded = true;
  }
  function copy(text, btn) { A().copy(text, btn); }
  function onClick(e) {
    const el = e.target.closest && e.target.closest("[data-rt]"); if (!el || !el.closest("#ritual, #rt-scope")) return;
    const k = el.dataset.rt, gid = el.dataset.g, sid = el.dataset.s, fl = fleet(), g = gid && RT.findGoal(st, gid), t = g && sid && g.subtasks.find((x) => x.id === sid);
    const done = (msg) => { save(); renderAll(); if (msg) A().toast(msg); };
    // Goals: tap a tile, add, then straight to building its team.
    if (k === "tile") { const a = RT.AREAS.find((x) => x.k === el.dataset.k); ui.tile = ui.tile && ui.tile.k === a.k ? null : { k: a.k, t: a.t }; renderAll(); const i = $("#rg-new"); if (i) { i.focus(); i.select(); } return; }
    if (k === "goal-quick") {
      const text = ($("#rg-new") || {}).value || "";
      try { const ng = RT.addGoal(st, { text, area: ui.tile && RT.areaByKey(ui.tile.k) ? ui.tile.k : null, source: "tile" }, fl); ui.tile = null; ui.goalPop = ng.id; ui.gOpen = ng.id; save(); renderAll(); A().toast("Goal added"); const d = $(`#gd-${ng.id}`); if (d) d.scrollIntoView({ block: "center" }); return; }
      catch (err) { return A().toast(err.message === "MAX_GOALS" ? "5 goals is plenty" : "Type your goal"); }
    }
    if (k === "next-goal") { if (ui.view !== "goals") setView("goals"); const t0 = $("#goals"); if (t0) t0.scrollIntoView({ block: "start", behavior: "smooth" }); if (!ui.tile) { ui.tile = { k: "other", t: "" }; renderAll(); } const i = $("#rg-new"); if (i) i.focus({ preventScroll: true }); return; }
    if (k === "next-team") { if (window.OrkrBuilderUI) window.OrkrBuilderUI.openFor(gid); return; }
    if (k === "next-work") { const w = $("section#work"); if (w) w.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
    // Today's Work: + Assign next task (pick a goal, pick who, optional words).
    if (k === "assign-open") { const opening = !ui.assign; ui.assign = opening ? { g: null, who: "", night: false, text: "" } : null; renderAll(); return opening ? focusSheet() : returnFocus(); }
    if (k === "assign-night") { setView("today"); ui.assign = { g: null, who: "", night: true, text: "" }; renderAll(); return focusSheet(); }
    if (k === "as-goal") { ui.assign.g = gid; renderAll(); return refocus(`[data-rt=as-goal][data-g="${gid}"]`); }
    if (k === "as-who") { ui.assign.text = ($("#as-text") || {}).value || ui.assign.text; ui.assign.who = el.dataset.a; renderAll(); return refocus(`[data-rt=as-who][data-a="${el.dataset.a}"]`); }
    if (k === "as-night") { ui.assign.text = ($("#as-text") || {}).value || ui.assign.text; ui.assign.night = el.dataset.n === "1"; renderAll(); return refocus(`[data-rt=as-night][data-n="${el.dataset.n}"]`); }
    if (k === "view") { document.body.classList.remove("o-minimized"); closeMore(); setView(el.dataset.v); window.scrollTo(0, 0); return; }
    if (k === "g-open") { ui.gOpen = ui.gOpen === gid ? null : gid; return renderAll(); }
    if (k === "as-go") {
      const goals = RT.sortedGoals(st), gg = RT.findGoal(st, ui.assign.g) || goals[0]; if (!gg) return;
      const a = fl.find((x) => x.id === ui.assign.who), tx = ($("#as-text") || {}).value || "";
      try { const nt = RT.addSub(gg, a ? { agent_id: a.id, type: a.type, who: "agent", text: tx, night: !!ui.assign.night } : { type: "me", who: "me", text: tx }, fl); ui.assign = null; ui.pop = `${gg.id}:${nt.id}`; return done(a ? `Assigned to ${a.role}` : "Added for you"); }
      catch (err) { return A().toast("4 tasks max per goal"); }
    }

    if (k === "goal-check") { const before = RT.streak(st); const r = RT.checkOff(st, gid); if (!r) return; recordOnPlan(r); const p = RT.progress(r); ui.pop = RT.streak(st) > before ? "streak" : null;
      const li = el.closest(".g-item"); if (li) li.classList.add("leaving");
      if (window.OrkrTripsUI && window.OrkrTripsUI.celebrate) window.OrkrTripsUI.celebrate("Goal checked off!", `${RT.streak(st)}-day streak · ${RT.checksToday(st)} check-offs today`, ["#1f2a44", "#0f766e", "#15803d", "#1d4ed8", "#93c5fd", "#5eead4"]);
      return setTimeout(() => done(p.allDone ? "Goal done 🎉" : `Checked off · ${p.done} of ${p.total} tasks done`), li ? 260 : 0); }
    if (k === "goal-uncheck") { RT.uncheck(st, gid); return done("Back on today's list"); }
    if (k === "goal-edit") { ui.editGoal = gid; return renderAll(); }
    if (k === "goal-edit-cancel") { ui.editGoal = null; return renderAll(); }
    if (k === "goal-save") { RT.editGoal(st, gid, { text: $("#rg-text").value, done_when: $("#rg-dw").value }); ui.editGoal = null; return done("Goal saved"); }
    if (k === "goal-remove") { if (!window.confirm("Remove this goal and its sub-tasks?")) return; RT.removeGoal(st, gid); return done("Goal removed"); }
    if (k === "add-open") { ui.add = true; ui.sugEdit = null; renderAll(); const i = $("#rg-new"); if (i) i.focus(); return; }
    if (k === "add-cancel") { ui.add = false; ui.sugEdit = null; return renderAll(); }
    if (k === "first-goal") {
      e.preventDefault(); const inp = $("#rt-first-goal"), text = inp ? inp.value.trim() : "";
      if (!text) { if (inp) inp.focus(); return A().toast("Write your goal first"); }
      const ng = RT.addGoal(st, { text, source: "first" }, fl); ui.open[ng.id] = true; ui.filter = "today"; save(); renderAll();
      if (window.OrkrBuilderUI) window.OrkrBuilderUI.openFor(ng.id);
      return;
    }
    if (k === "goal-add") {
      try {
        const pe = ui.sugEdit, edits = { text: $("#rg-new").value, done_when: $("#rg-new-dw").value }, pl = $("#rg-new-plan");
        const ng = pe ? RT.accept(st, Object.assign({}, pe, { plan_id: pl ? pl.value || null : pe.plan_id }), fl, null, edits) : RT.addGoal(st, Object.assign(edits, { plan_id: pl ? pl.value || null : null }), fl);
        ui.add = false; ui.sugEdit = null; ui.open[ng.id] = true; return done("Goal added. Next: build the agents it needs.");
      } catch (err) { return A().toast(err.message === "MAX_GOALS" ? "5 goals is plenty. Check one off first." : "Write the goal first"); }
    }
    if (k === "tpl") { try { const ng = RT.fromTemplate(st, el.dataset.id, fl, null, $("#rt-scope") && el.closest("#rt-scope") ? $("#rt-scope").dataset.plan : null); ui.add = false; ui.open[ng.id] = true; ui.filter = "today"; return done(`Added: ${ng.text}`); } catch (err) { return A().toast("5 goals is plenty. Check one off first."); } }
    if (k === "tips-hide") { st.tips_hidden = true; return done(); }
    if (k.startsWith("sug-")) {
      const sug = RT.suggestions(st, plans(), fl, null, 10).find((x) => x.key === el.dataset.key); if (!sug) return renderAll();
      if (k === "sug-dismiss") { RT.dismiss(st, sug.key); return done("Dismissed for today"); }
      if (k === "sug-edit") { ui.add = true; ui.sugEdit = sug; renderAll(); const i = $("#rg-new"); if (i) i.focus(); return; }
      try { const ng = RT.accept(st, sug, fl); ui.open[ng.id] = true; return done(`Added: ${ng.text}`); } catch (err) { return A().toast("5 goals is plenty. Check one off first."); }
    }
    if (k === "addsub-open") { ui.addSub = gid; return renderAll(); }
    if (k === "addsub-cancel") { ui.addSub = null; return renderAll(); }
    if (k === "sub-add") {
      try { const tx = $("#rs-text") ? $("#rs-text").value : ""; const nt = RT.addSub(g, { type: el.dataset.type, text: tx }, fl); ui.addSub = null; ui.sub = `${g.id}:${nt.id}`; return done(nt.who === "me" ? "Added for you" : `Assigned to ${owner(nt, fl).split(" · ")[0]}. Copy the task prompt.`); }
      catch (err) { return A().toast("4 sub-tasks max per goal"); }
    }
    if (k === "idle-assign") { let nt = null; try { nt = RT.assignIdle(st, el.dataset.a, gid, fl); } catch (err) { nt = null; } if (!nt) return A().toast("4 sub-tasks max on that goal"); ui.pop = `${gid}:${nt.id}`; return done(`Assigned to ${owner(nt, fl).split(" · ")[0]}`); }
    if (k === "copy-night") { copy(RT.overnightPrompt(st, fl), el); return; }
    if (k === "read-morning") { ui.morning = RT.parseMorning(st, $("#rt-mc").value); return renderAll(); }
    if (k === "clear-morning") { ui.morning = null; return renderAll(); }
    if (k === "apply-morning") {
      const r = RT.applyMorning(st, ui.morning);
      Object.entries(r.byPlan).forEach(([pid, items]) => withPlan(pid, (p) => P.addUpdate(p, { source: "overnight", done: items, notes: `Morning check-in: ${items.length} ${items.length === 1 ? "task" : "tasks"} came back overnight${ui.morning.notes ? `. ${ui.morning.notes}` : ""}` }, O)));
      ui.morning = null; return done(`${r.count} overnight ${r.count === 1 ? "result" : "results"} ready to review`);
    }
    if (k === "open-home") { A().goHome(); setView("today"); window.scrollTo(0, 0); return; }
    if (!t) return;
    if (k === "sub-open") { const key = `${gid}:${sid}`; ui.sub = ui.sub === key ? null : key; return renderAll(); }
    if (k === "sub-done") { const before = RT.streak(st); RT.markDone(st, gid, sid); ui.pop = t.done ? `${gid}:${sid}` : null; ui.bump = t.done && RT.streak(st) > before; const p = RT.progress(g); return done(t.done ? (p.allDone ? "All done. Check off the goal" : `Nice · ${p.done} of ${p.total}`) : "Reopened"); }
    if (k === "sub-remove") { RT.removeSub(st, gid, sid); return done("Sub-task removed"); }
    if (k === "prompt") { copy(RT.taskPrompt(g, t, fl), el); if (t.status === "assigned") { RT.setStatus(st, gid, sid, "working"); done(); } return; }
    if (k === "copy-result-prompt") { copy(RT.resultPrompt(g, t, fl), el); return; }
    if (k === "results-tog") { ui.resultsOpen = !ui.resultsOpen; return; }
    if (k === "follow") { copy(RT.followUpPrompt(g, t, fl), el); return; }
    if (k === "round") { RT.logRound(st, gid, sid, el.dataset.k); ui.sub = null; return done(el.dataset.k === "ok" ? "Looks right 🙂 Tap ✓ to check it off" : "Redo. Fix it and send again."); }
    if (k === "fix-open") { ui.fix = ui.fix === `${gid}:${sid}` ? null : `${gid}:${sid}`; return renderAll(); }
    if (k === "fix-copy") {
      const fix = { what: $("#rf-what").value, direction: $("#rf-dir").value };
      copy(RT.fixPrompt(g, t, fl, fix), el);
      const last = t.rounds.slice().reverse().find((r) => r.kind !== "ok" && r.kind !== "night");
      const line = [fix.what && `went wrong: ${fix.what}`, fix.direction && `direction: ${fix.direction}`].filter(Boolean).join("; ");
      if (last && !last.note && line) last.note = line; else if (line) t.context = `${t.context ? `${t.context} ` : ""}Fix: ${line}.`.slice(0, 1000);
      RT.setStatus(st, gid, sid, "working"); ui.fix = null; return done(`Copied. Round ${t.rounds.length + 1} is on its way`);
    }
    if (k === "bottleneck") { RT.setBottleneck(st, gid, sid); return done(); }
    if (k === "night") { RT.setNight(st, gid, sid); return done(t.night ? "Overnight: it's in tonight's prompt" : "Not overnight"); }
  }
  function onChange(e) {
    const el = e.target; if (!el.closest || !el.closest("#ritual, #rt-scope")) return;
    const d = el.dataset, fl = fleet();
    if ("rtSt" in d) { RT.setStatus(st, d.g, d.s, el.value); save(); return renderAll(); }
    if ("rtPri" in d) { RT.setPriority(st, d.g, d.s, el.value); save(); return renderAll(); }
    if ("rtOwn" in d) { RT.setOwner(st, d.g, d.s, el.value || null, fl); save(); return renderAll(); }
    if ("rtCtx" in d) { RT.setContext(st, d.g, d.s, el.value); save(); A().toast("Context saved"); }
    if ("rtResult" in d) { const t = RT.setResult(st, d.g, d.s, el.value); save(); A().toast(t && t.status === "check" ? "Saved to Results" : "Result saved"); return renderAll(); }
  }
  document.addEventListener("DOMContentLoaded", () => {
    const main = $("main.wrap"); if (!main) return;
    if (!$("#ritual")) $("#saved").insertAdjacentHTML("afterend", `<div id="ritual" class="work-home hidden"></div>`);
    document.addEventListener("click", onClick); document.addEventListener("change", onChange); document.addEventListener("keydown", onKey);
    const hb = $("[data-rt-home]"); if (hb) hb.addEventListener("click", () => { A().goHome(); reload(); ui.view = "today"; renderAll(); window.scrollTo(0, 0); });
    setTimeout(() => { migrate(); renderHome(); }, 0);
    new MutationObserver(() => { migrate(); renderHome(); renderScope(); }).observe($("#output"), { attributes: true, attributeFilter: ["class"] });
    // First run ending (body class) also reveals Today's Work.
    let wasFirst = document.body.classList.contains("first-run");
    new MutationObserver(() => { const f = document.body.classList.contains("first-run"); if (f !== wasFirst) { wasFirst = f; renderHome(); } }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    const saved = $("#saved"); if (saved) new MutationObserver(() => syncChrome()).observe(saved, { attributes: true, attributeFilter: ["class"] });
    window.addEventListener("storage", (ev) => { if (ev.key === RT.KEY) { reload(); renderAll(); } });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", () => syncChrome());
    setInterval(() => {
      document.querySelectorAll("[data-started]").forEach((el) => { el.textContent = fmtElapsed(el.dataset.started); });
    }, 30000);
    document.addEventListener("click", (e) => {
      const more = e.target.closest && e.target.closest("[data-o=more]");
      if (more) { document.body.classList.toggle("o-more-open"); more.setAttribute("aria-expanded", document.body.classList.contains("o-more-open") ? "true" : "false"); return; }
      if (document.body.classList.contains("o-more-open")) setTimeout(closeMore, 0);
    }, true);
  });
  window.OrkrRitualUI = { setView, openAssign, syncChrome, view: () => ui.view, scopedHtml, renderAll, renderHome, migrate, reload: () => { reload(); renderAll(); }, state: () => st, liveEvents: (pid) => RT.liveEvents(st, pid),
    seed(goals) { reload(); goals.forEach((g) => { if (!st.goals.some((x) => x.id === g.id)) st.goals.push(g); }); save(); },
    makeMine(pid) { reload(); st.goals.forEach((g) => { if (g.plan_id === pid) delete g.example; }); save(); } };
})();
