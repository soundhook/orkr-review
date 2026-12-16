/* ORKr ops UI: guided setup, immediate win, flow diagram, My agents roster, weekly pulse, progress, While You Sleep,
   first-week calendar, examples and tips, prompt refinement, "My goal changed", and richer My plans.
   Loaded after app.js and features.js. Local only. Suggestions are rule-based, not AI-generated. */
(function () {
  "use strict";
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const S = window.OrkrEngine, O = window.OrkrOps, R = window.OrkrReminders;
  const app = () => window.OrkrApp, feat = () => window.OrkrFeatures;
  const rem = () => feat()._rem;
  const P = () => app().plan;
  const find = (id) => P().agents.find((a) => a.id === id);
  const save = () => { app().persist(true); };
  const rerender = () => { const y = window.scrollY; app().renderPlan(); window.scrollTo(0, y); };
  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString([], { month: "short", day: "numeric" }) : "");
  const fmtLocal = (s) => { const d = R.parseLocal(s); return d ? d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }) : ""; };
  const download = (name, text) => { const b = new Blob([text], { type: "text/calendar;charset=utf-8" }), u = URL.createObjectURL(b), a = document.createElement("a"); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); };

  // ---------- flow diagram (Style 1: vertical setup flow) ----------
  function flowHtml(plan) {
    const f = S.flowFor(plan), total = f.nodes.length;
    return `
      <details class="flow-wrap" id="flow">
        <summary><span>See how they work together</span><span class="sub">${total} agents</span></summary>
        <ol class="flow" aria-label="How your agents work together, in setup order">
          <li class="flow-goal" aria-label="Your goal: ${esc(f.goal)}"><span class="label">Your goal</span><b>${esc(f.goal)}</b></li>
          ${f.nodes.map((n) => `
          <li class="flow-node${n.later ? " later" : ""}" aria-label="Agent ${n.n} of ${total}: ${esc(n.name)}, on ${esc(n.platformLabel)}. ${esc(n.line)} Hands off: ${esc(n.handoff)}.${n.later ? " Add when ready." : ""}">
            <button type="button" class="flow-card" data-agent="${esc(n.id)}" aria-label="Open ${esc(n.name)}"><span class="num">${n.n}</span><div><b>${esc(n.name)}</b>${plan.agents[n.n - 1] && O.hasDraft(plan.agents[n.n - 1]) ? ` <span class="pending-tag">Pending</span>` : ""} <span class="plat-tag p-${n.platform}">${esc(n.platformLabel)}</span>${n.later ? ` <span class="later-tag">Add when ready</span>` : ""}<p>${esc(n.line)}</p></div></button>
            <div class="flow-arrow" aria-hidden="true"><i></i><span>${esc(n.handoff)}</span></div>
          </li>`).join("")}
          <li class="flow-end" aria-label="Last step: you review and adjust"><b>${esc(f.end)}</b><span>Read, approve, and tweak. You stay in charge.</span></li>
        </ol>
      </details>`;
  }

  // ---------- guided setup + immediate win ----------
  function guidedHtml(plan) {
    const G = O.guide(plan), pid = S.platformOf(plan, G.current), PL = S.PLATFORMS[pid], url = O.PLATFORM_URL[pid];
    let html = "";
    if (G.winFor) {
      const w = O.immediateWin(G.winFor);
      html += `
      <section class="card win" id="win">
        <div class="row-between"><span class="soon-tag" style="margin:0">Immediate win</span><span class="mins">5 min</span></div>
        <h2>${esc(w.title)}</h2>
        <div class="block"><div class="block-h"><span class="label">First task</span><button type="button" class="copy" data-o="copy-win" data-id="${esc(G.winFor.id)}">Copy</button></div><pre class="short">${esc(w.text)}</pre></div>
        <p class="hint-muted">${esc(w.after)}</p>
        <button type="button" class="primary" data-o="win-done" data-id="${esc(G.winFor.id)}" style="width:100%;margin-top:6px">Done, I sent it</button>
      </section>`;
    }
    if (G.current) {
      const a = G.current, st = a.setup;
      const label = (s) => s.label.replace("{platform}", url ? PL.label : "your AI tool");
      html += `
      <section class="card guide" id="guide">
        <div class="row-between"><span class="label">${window.OrkrLevels && !window.OrkrLevels.has("team") ? "Set up your first agent" : "Spin up your first agents"}</span><span class="sub">${G.doneCount} of ${G.core.length} set up</span></div>
        <div class="dots" aria-hidden="true">${G.core.map((x, i) => `<i class="${O.isCreated(x) ? "on" : i === G.index ? "now" : ""}"></i>`).join("")}</div>
        <h2>Agent ${G.index + 1}: ${esc(a.role)} <span class="plat-tag p-${pid}">${esc(PL.label)}</span></h2>
        <p class="hint-muted" style="margin-top:0">${esc(a.purpose)}</p>
        <ol class="setup-steps">
          ${O.SETUP_STEPS.map((s, i) => `
          <li class="${st[s.k] ? "done" : ""}">
            <label class="check"><input type="checkbox" data-o="step" data-id="${esc(a.id)}" data-k="${s.k}" ${st[s.k] ? "checked" : ""}><span><b>${i + 1}.</b> ${esc(label(s))}</span></label>
            ${s.k === "copied" ? `<button type="button" class="ghost small" data-o="copy-starter" data-id="${esc(a.id)}">Copy prompt</button>` : ""}
            ${s.k === "opened" ? (url ? `<a class="ghost small btnlink" href="${url}" target="_blank" rel="noopener noreferrer" data-o="open-platform" data-id="${esc(a.id)}">Open ${esc(PL.label)} ↗</a>` : `<span class="d">Open the AI tool you use</span>`) : ""}
            ${s.k === "pasted" ? `<p class="d">${esc(PL.steps(a, a.suggested_routines[0])[1] || "")}</p>` : ""}
          </li>`).join("")}
        </ol>
        <button type="button" class="primary big" data-o="created" data-id="${esc(a.id)}">I created it</button>
        <p class="fine">Checking a step saves this plan on your device.</p>
      </section>`;
    } else if (G.coreDone && !G.winFor) {
      html += `
      <section class="card guide done-card" id="guide">
        <span class="label">Setup done</span>
        <h2>Your ${G.core.length} core agents are set up</h2>
        <p class="hint-muted" style="margin-top:0">Next: let them run for a week, then do your weekly pulse. ${G.later.length ? `When you are ready, add ${G.later.length === 1 ? "the next agent" : `the other ${G.later.length}`} below.` : ""}</p>
      </section>`;
    }
    return html;
  }

  // ---------- My agents roster ----------
  const STATUS_CLS = { not_setup: "none", setup: "setup", active: "active", attention: "attention" };
  // Scales to 10+ agents: search and filters appear at 7+, and the list folds after 8.
  const rosterUI = { q: "", f: "all", all: false };
  const ROSTER_FILTERS = { all: "All", attention: "Needs attention", pending: "Pending", not_setup: "Not set up" };
  function rosterHtml(plan) {
    const r = O.roster(plan), nc = O.nextCheckin(plan), big = r.length >= 7;
    const q = rosterUI.q.toLowerCase(), f = rosterUI.f;
    const shown = r.filter((x) => (!q || x.role.toLowerCase().includes(q)) && (f === "all" || (f === "pending" ? x.pending : x.status === f)));
    const cut = big && !rosterUI.all && !q && f === "all" ? 8 : Infinity, list = shown.slice(0, cut);
    const pend = r.filter((x) => x.pending).length;
    return `
      <section class="card roster" id="roster">
        <h2 class="sec-h" style="margin:0">My agents <span class="sub">${r.length}</span></h2>
        <p class="d small" style="margin:4px 0 8px">Tap an agent to edit it.${pend ? ` <b class="warn-t">${pend} pending</b>` : ""} Next check-in: ${esc(nc.label)}</p>
        ${window.OrkrHub ? window.OrkrHub.html(plan, { ops: O, engine: S }) : ""}
        <h3 class="list-h3">All agents</h3>
        ${big ? `<div class="roster-tools"><input type="search" id="roster-q" placeholder="Find an agent" aria-label="Find an agent" value="${esc(rosterUI.q)}">
          <div class="chips toggle small-chips">${Object.entries(ROSTER_FILTERS).map(([k, v]) => `<button type="button" class="chip" data-o="roster-f" data-k="${k}" aria-pressed="${k === f}">${esc(v)}</button>`).join("")}</div></div>` : ""}
        <ul class="roster-list${big ? " dense" : ""}">${list.map((x) => `
          <li class="${x.later ? "later" : ""}${x.pending ? " pending" : ""}">
            <button type="button" class="rl-open" data-agent="${esc(x.id)}" aria-label="Open ${esc(x.role)}"><span class="order">${x.n}</span><div><b>${esc(x.role)}</b>${x.pending ? ` <span class="pending-tag">Pending</span>` : ""}
              <div class="rl-meta"><span class="plat-tag p-${x.platform}">${esc((S.PLATFORMS[x.platform] || S.PLATFORMS.grok).label)}</span><span class="st ${STATUS_CLS[x.status]}">${esc(x.statusLabel)}</span>${x.health.level !== "none" ? `<span class="hl ${x.health.level}">Health: ${esc(x.health.label)}</span>` : ""}</div>
              <div class="d">Last run: ${x.lastRun ? esc(fmtDate(x.lastRun)) : "none"} · Next: ${esc(x.next)}${x.notes ? ` · ${x.notes} ${x.notes === 1 ? "note" : "notes"}` : ""}</div></div><span class="chev" aria-hidden="true">›</span></button>
            <div class="row">${x.status === "not_setup" ? `<button type="button" class="ghost small" data-o="mark-setup" data-id="${esc(x.id)}">Mark set up</button>` : `<button type="button" class="ghost small" data-o="log-run" data-id="${esc(x.id)}">Log a run</button>`}</div>
          </li>`).join("")}</ul>
        ${!list.length ? `<p class="d">No agents match.</p>` : ""}
        ${shown.length > list.length ? `<button type="button" class="ghost" data-o="roster-all" style="width:100%">Show all ${shown.length}</button>` : ""}
        <details class="more"><summary>About status</summary><p>Status and health come from what you report. ORKr cannot see your agents.</p></details>
      </section>`;
  }

  // ---------- weekly pulse ----------
  function pulseCardHtml(plan) {
    O.ensurePlan(plan);
    const done = O.pulseDoneThisWeek(plan), n = O.pulseQuestions(plan).length, last = plan.pulses[plan.pulses.length - 1];
    return `
      <section class="card pulse-card" id="pulse-card">
        <div class="row-between"><h2 style="margin:0">Weekly pulse</h2>${done ? `<span class="st active">Done this week</span>` : ""}</div>
        <p class="hint-muted">${n} quick questions, about a minute. Your answers update each agent's status and your progress.${last ? ` Last pulse: ${esc(fmtDate(last.date))}.` : ""}</p>
        <button type="button" class="${done ? "ghost" : "primary"}" data-o="open-pulse" style="width:100%">${done ? "Update this week's pulse" : "Start this week's pulse"}</button>
        ${checkinHtml(plan)}
      </section>`;
  }
  // "Where am I?": a prompt to paste into your agent, then paste its answer back for a confirmed update.
  let pending = null;
  function checkinHtml(plan) {
    const last = (plan.checkins || [])[plan.checkins ? plan.checkins.length - 1 : 0];
    let preview = "";
    if (pending && pending.planId !== plan.id) pending = null;
    if (pending) {
      const ch = O.checkinChanges(plan, pending.parsed);
      preview = pending.parsed.found ? `
        <div class="ci-preview" id="ci-preview" role="region" aria-label="Changes to confirm">
          <b>Here is what ORKr found. Apply these changes?</b>
          <ul>${ch.map((c) => `<li class="${c.k}">${esc(c.text)}</li>`).join("")}</ul>
          ${pending.parsed.ran.length + pending.parsed.notRan.length + pending.parsed.stuck.length === 0 ? `<p class="d small">No agent names found. Agents keep their current status.</p>` : ""}
          <div class="row"><button type="button" class="primary" data-o="checkin-apply">Apply changes</button><button type="button" class="ghost" data-o="checkin-cancel">Cancel</button></div>
          <p class="d small">Read by simple rules, not AI. Check it before you apply.</p>
        </div>` : `
        <div class="ci-preview none" id="ci-preview" role="region" aria-label="Nothing found">
          <b>ORKr could not find anything to update.</b>
          <p class="d small" style="margin:6px 0 0">Paste your agent's full answer, with the numbered lines 1 to 5. Nothing was changed.</p>
          <div class="row" style="margin-top:8px"><button type="button" class="ghost small" data-o="checkin-cancel">OK</button></div>
        </div>`;
    }
    return `
        <div class="block checkin" id="checkin-box">
          <span class="label">Where am I? check-in</span>
          <p class="hint-muted" style="margin-top:4px">Paste this into your main agent once a week. It reports where you are, which agents ran, and the next step.</p>
          <div class="block-h" style="margin-top:8px"><span class="d">Filled in for this plan</span><button type="button" class="copy" data-o="copy-checkin">Copy</button></div>
          <pre>${esc(S.checkinPrompt(plan))}</pre>
          <label class="mini" style="margin-top:12px">Paste your agent's answer<textarea id="ci-answer" rows="5" maxlength="4000" placeholder="1. Where I am now: ...">${pending ? esc(pending.text) : ""}</textarea></label>
          <button type="button" class="ghost" data-o="checkin-read" style="width:100%;margin-top:8px">Read the answer</button>
          ${preview}
          ${last && last.next && !pending ? `<p class="d small" style="margin-top:10px">Last check-in (${esc(fmtDate(last.date))}): next step "${esc(last.next)}"</p>` : ""}
        </div>`;
  }
  function pulseView(plan) {
    const qs = O.pulseQuestions(plan), p = plan.progress;
    return `
      <h1 class="sheet-h">Weekly pulse</h1>
      <p class="lead">${esc(plan.goal.statement)}. Answer what you can, skip the rest.</p>
      <form id="pulse-form" class="card">
        ${qs.length ? qs.map((q) => `
        <fieldset class="pq">
          <legend>${esc(q.text)}</legend>
          ${q.type === "yesno" ? `<div class="seg three">${["yes", "no", "skip"].map((v) => `<label><input type="radio" name="${esc(q.id)}" value="${v}" ${v === "skip" ? "checked" : ""}><span>${v === "yes" ? "Yes" : v === "no" ? "No" : "Skip"}</span></label>`).join("")}</div>`
          : q.type === "rate" ? `<div class="seg five">${[1, 2, 3, 4, 5].map((v) => `<label><input type="radio" name="${esc(q.id)}" value="${v}"><span>${v}</span></label>`).join("")}</div><p class="d small">1 = not helpful, 5 = very helpful</p>`
          : `<input type="number" inputmode="decimal" name="${esc(q.id)}" placeholder="${p && p.log.length ? "Last: " + esc(O.fmt(p.log[p.log.length - 1].value, "")) : "Your number"}">`}
        </fieldset>`).join("") : `<p class="hint-muted">Set up an agent first, then your pulse will ask about it.</p>`}
        <button type="submit" class="primary big">Save pulse</button>
      </form>
      <p class="fine left">Answers stay on this device. Missed runs and low ratings lower an agent's health. Two missed weeks, or a rating of 1, mark it as needing attention.</p>`;
  }

  // ---------- progress ----------
  function progressHtml(plan) {
    const p = O.initProgress(plan), pct = O.percent(plan), focus = O.focusNext(plan, S);
    const last = p.log.slice(-4).reverse();
    return `
      <section class="card progress-card" id="progress">
        <div class="row-between"><h2 style="margin:0">Progress</h2>${pct != null ? `<span class="pct">${pct}%</span>` : ""}</div>
        <p class="hint-muted" style="margin-top:6px">${p.target != null ? `Target: <b>${esc(O.fmt(p.target, p.unit))}</b>${p.direction === "down" ? " (lower is better)" : ""}` : "No number in your success criteria. Set a target, or track milestones below."}</p>
        ${pct != null ? `<div class="bar big" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progress toward your goal"><i style="width:${pct}%"></i></div><p class="pct-line">${pct}% of the way${p.log.length ? `, latest ${esc(O.fmt(p.log[p.log.length - 1].value, p.unit))}` : ""}</p>` : ""}
        <div class="log-row">
          <input type="number" inputmode="decimal" id="pg-val" placeholder="${p.target != null ? `Where are you now? (${esc(p.unit || "number")})` : "A number to track"}" aria-label="Progress value">
          <input type="text" id="pg-note" maxlength="200" placeholder="Note (optional)" aria-label="Progress note">
          <button type="button" class="primary" data-o="log-progress">Log update</button>
        </div>
        ${last.length ? `<ul class="pg-hist">${last.map((x) => `<li><span>${esc(fmtDate(x.date))}</span><b>${esc(O.fmt(x.value, p.unit))}</b>${x.note ? `<span class="d">${esc(x.note)}</span>` : ""}</li>`).join("")}</ul>` : ""}
        <details class="mini-d"><summary>Change target</summary>
          <div class="form-row"><label class="mini grow">Target<input type="number" id="pg-target" value="${p.target != null ? esc(p.target) : ""}"></label><label class="mini grow">Unit<input type="text" id="pg-unit" maxlength="40" value="${esc(p.unit)}"></label>
          <label class="mini">Better when<select class="plat" id="pg-dir"><option value="up" ${p.direction === "up" ? "selected" : ""}>Higher</option><option value="down" ${p.direction === "down" ? "selected" : ""}>Lower</option></select></label></div>
          <button type="button" class="ghost small" data-o="set-target" style="margin-top:10px">Save target</button></details>
        <div class="block"><span class="label">Milestones</span>
          <ul class="ms-list">${p.milestones.map((m, i) => `<li><label class="check"><input type="checkbox" data-o="ms-toggle" data-i="${i}" ${m.done ? "checked" : ""}><span>${esc(m.text)}</span></label></li>`).join("")}</ul>
          <div class="add-row"><input type="text" id="ms-text" maxlength="120" placeholder="Add a milestone, like Monetization approved" aria-label="New milestone"><button type="button" class="ghost" data-o="ms-add">Add</button></div></div>
        <div class="block focus"><span class="label">What your agents should focus on next</span>
          <ul class="tips">${focus.map((f) => `<li>${esc(f.text)}</li>`).join("")}</ul>
          <p class="d small">Rule-based suggestions from your plan and your updates. Not AI-generated.</p></div>
      </section>`;
  }

  // ---------- While You Sleep: pick routines, copy each, or copy the checked ones as one prompt ----------
  function sleepHtml(plan) {
    const w = S.sleepFor(plan), key = `${plan.id}:sleep:morning`, added = rem().hasSource(key);
    const sel = S.sleepSelected(plan), cb = S.combineSleep(plan), all = sel.length === plan.agents.length;
    const order = w.routines.slice().sort((a, b) => (b.entry ? 1 : 0) - (a.entry ? 1 : 0));
    return `
      <section class="card sleep" id="sleep">
        <span class="label">While You Sleep</span>
        <h2>Wake up to a brief</h2>
        <p class="hint-muted" style="margin-top:0">Give each agent an overnight routine, or tick the ones you want and copy them as one prompt for a single agent. In the morning, one brief tells you what moved and what to do first.</p>
        <p class="honest">${esc(w.note)}</p>
        ${w.hasBrief ? "" : `<p class="hint">This plan has no Coordinator. The combined prompt still ends with one morning brief.</p>`}
        <div class="row-between sel-bar"><span class="d">${sel.length} of ${plan.agents.length} selected</span><button type="button" class="ghost small" data-o="sleep-all">${all ? "Select none" : "Select all"}</button></div>
        ${order.map((r) => { const on = sel.includes(r.agentId); return `
        <div class="sleep-item${r.entry ? " entry" : ""}${on ? "" : " off"}">
          ${r.entry ? `<span class="soon-tag" style="margin:0 0 8px">Daily entry point</span>` : ""}
          <div class="row-between"><label class="check sleep-pick"><input type="checkbox" data-o="sleep-pick" data-id="${esc(r.agentId)}" ${on ? "checked" : ""} aria-label="Include ${esc(r.role)} ${esc(r.name)} in the combined prompt"><span><b>${esc(r.role)}: ${esc(r.name)}</b><span class="meta">${esc(r.cadence)}</span></span></label><button type="button" class="copy" data-o="copy-sleep" data-id="${esc(r.agentId)}">Copy</button></div>
          <pre>${esc(r.prompt)}</pre>
        </div>`; }).join("")}
        <div class="combined" id="combined">
          <div class="row-between"><span class="label">One agent runs the night shift</span><span class="d" id="cb-words">${cb.count ? `${cb.count} ${cb.count === 1 ? "routine" : "routines"} · ${cb.words} words` : ""}</span></div>
          <p class="hint-muted" style="margin-top:4px">Copy the checked routines as one overnight direction. Give it to a single agent, and it runs each part and writes one morning brief.</p>
          ${cb.count ? `<pre class="cb-preview" aria-label="Combined prompt preview">${esc(cb.prompt)}</pre>` : `<p class="err">Tick at least one routine to build the combined prompt.</p>`}
          <button type="button" class="primary big" data-o="copy-combined" ${cb.count ? "" : "disabled"}>Copy selected as one prompt</button>
        </div>
        <div class="row" style="margin-top:14px">
          ${added ? `<span class="st active">Morning review in your reminders</span><button type="button" class="ghost small" data-o="sleep-ics">Download .ics</button>` : `<button type="button" class="ghost" data-o="sleep-remind" style="flex:1">Add morning review to reminders</button>`}
        </div>
      </section>`;
  }

  // ---------- first week ----------
  function weekHtml(plan) {
    const days = O.firstWeek(plan, plan.created_at ? new Date(plan.created_at) : new Date());
    const has = days.map((d) => rem().hasSource(d.sourceKey)), all = has.every(Boolean);
    return `
      <section class="card week" id="week">
        <div class="row-between"><h2 style="margin:0">Your first week</h2><span class="sub">${has.filter(Boolean).length} of 7 in reminders</span></div>
        <ol class="week-list">${days.map((d, i) => `
          <li><span class="day">Day ${d.day}<small>${esc(fmtLocal(d.when))}</small></span><span class="txt">${esc(d.text)}</span>
          ${has[i] ? `<span class="st active">Added</span>` : `<button type="button" class="ghost small" data-o="week-add" data-i="${i}">Add</button>`}</li>`).join("")}</ol>
        <div class="row" style="margin-top:12px">${all ? `<button type="button" class="ghost" data-o="week-ics" style="flex:1">Download week (.ics)</button>` : `<button type="button" class="primary" data-o="week-all" style="flex:1">Add all to reminders</button>`}</div>
      </section>`;
  }

  // ---------- inside each agent card ----------
  function agentExtras(plan, a) {
    O.ensure(a);
    const ex = O.exampleFor(a, plan);
    return `
      <details class="mini-d"><summary>Example conversation</summary>
        <div class="example" aria-label="Example conversation"><span class="ex-tag">Example</span>
          ${ex.map(([who, t]) => `<p class="bubble ${who === "you" ? "you" : "bot"}"><b>${who === "you" ? "You" : esc(a.role)}:</b> ${esc(t)}</p>`).join("")}
          <p class="d small">Brackets show where real details go.</p></div></details>
      <details class="mini-d"><summary>30-second tip</summary><p class="tip">${esc(O.tipFor(a))}</p></details>
      <details class="mini-d"><summary>Refine this prompt</summary>
        <p class="d small">Adds an About me section to the starter prompt. Template-based, nothing is sent anywhere.</p>
        <input type="text" data-rf="niche" maxlength="120" placeholder="Your niche, like budget travel for families">
        <input type="text" data-rf="audience" maxlength="120" placeholder="Who it is for (optional)">
        <input type="text" data-rf="style" maxlength="120" placeholder="Your style, like warm, practical, no jargon">
        <input type="text" data-rf="avoid" maxlength="120" placeholder="Anything to avoid (optional)">
        <button type="button" class="ghost small" data-o="refine" data-id="${esc(a.id)}" style="margin-top:10px">Add to starter prompt</button></details>
      <details class="mini-d"><summary>Notes and outcomes${a.log.length ? ` (${a.log.length})` : ""}</summary>
        ${a.log.length ? `<ul class="alog">${a.log.map((l) => `<li><span class="kind ${l.kind}">${l.kind === "outcome" ? "Outcome" : "Note"}</span> ${esc(l.text)} <span class="d">${esc(fmtDate(l.date))}</span></li>`).join("")}</ul>` : ""}
        <div class="add-row"><select data-lg="kind" aria-label="Type"><option value="note">Note</option><option value="outcome">Outcome</option></select><input type="text" data-lg="text" maxlength="300" placeholder="What happened or what you learned" aria-label="Note text"><button type="button" class="ghost" data-o="log-add" data-id="${esc(a.id)}">Add</button></div></details>
      <button type="button" class="linkish" data-o="iterate" data-id="${esc(a.id)}">My goal changed: refresh this agent</button>`;
  }

  // ---------- "My goal changed" sheet ----------
  function iterateView(plan, focusId) {
    return `
      <h1 class="sheet-h">My goal changed</h1>
      <p class="lead">Update the goal, then refresh the agents that need it. Each agent keeps its notes, outcomes, setup steps, and reported runs.</p>
      <section class="card">
        <label class="mini">Goal<textarea id="it-goal" rows="2" maxlength="400">${esc(plan.goal.statement)}</textarea></label>
        <label class="mini">Success looks like<input type="text" id="it-success" maxlength="300" value="${esc(plan.goal.success_criteria)}"></label>
        <div class="block"><span class="label">Refresh which agents</span>
          ${plan.agents.map((a) => `<label class="check"><input type="checkbox" data-it="${esc(a.id)}" ${a.id === focusId ? "checked" : ""}> ${esc(a.role)}${a.starter_custom ? ' <span class="d">(your edited prompt will be replaced)</span>' : ""}</label>`).join("")}</div>
        <div class="block"><span class="label">What to refresh</span>
          <label class="check"><input type="checkbox" id="it-prompt" checked> Starter prompt, purpose, and first task</label>
          <label class="check"><input type="checkbox" id="it-routines" checked> Routines</label></div>
        <p class="err hidden" id="it-err">Pick at least one agent and one thing to refresh.</p>
        <button type="button" class="primary big" data-o="iterate-apply">Refresh agents</button>
      </section>`;
  }

  // ---------- sheet ----------
  let sheet = null;
  function openSheet(kind, arg) { sheet = { kind, arg }; renderSheet(); const el = $("#ops-sheet"); el.classList.remove("hidden"); el.scrollTop = 0; document.body.style.overflow = "hidden"; }
  function closeSheet() { sheet = null; $("#ops-sheet").classList.add("hidden"); $("#ops-sheet").innerHTML = ""; document.body.style.overflow = ""; }
  function renderSheet() {
    const body = sheet.kind === "pulse" ? pulseView(P()) : iterateView(P(), sheet.arg);
    $("#ops-sheet").innerHTML = `<div class="wrap"><div class="row-between sheet-top"><span class="label">${sheet.kind === "pulse" ? "Weekly pulse" : "Refresh agents"}</span><button type="button" class="ghost small" data-o="close">Close</button></div>${body}</div>`;
  }

  // ---------- My plans (richer) ----------
  function savedHtml(list) {
    const live = list.filter((p) => !p.archived), arch = list.filter((p) => p.archived);
    const row = (p) => { const s = O.summary(p); return `
      <li class="plan-row"><div><div class="t">${esc(p.goal.statement)}</div>
        <div class="d">${s.setUp} of ${s.agents} agents set up${s.pct != null ? ` · ${s.pct}% of the way` : ""}${s.attention ? ` · <span class="warn-t">${s.attention} need attention</span>` : ""} · ${esc(S.platformsLabel(S.ensurePlatforms(p)))} · saved ${esc(new Date(p.updated_at).toLocaleDateString())}</div>
        <div class="d">Next check-in: ${esc(s.next)}</div></div>
      <div class="row"><button type="button" class="ghost small" data-open="${esc(p.id)}">Open</button><button type="button" class="ghost small" data-o="dup" data-pid="${esc(p.id)}">Use as template</button><button type="button" class="ghost small" data-o="archive" data-pid="${esc(p.id)}">${p.archived ? "Unarchive" : "Archive"}</button><button type="button" class="ghost small danger" data-del="${esc(p.id)}">Delete</button></div></li>`; };
    const agents = live.flatMap((p) => O.roster(p).map((r) => Object.assign({ goal: p.goal.statement, pid: p.id }, r))).filter((r) => r.status !== "not_setup");
    return (live.length ? live.map(row).join("") : `<li><span class="d">No saved plans yet. Build one and tap Save plan.</span></li>`)
      + (agents.length ? `<li class="all-agents"><div style="width:100%"><span class="label">All my agents</span><ul class="roster-list compact">${agents.map((r) => `<li><div><b>${esc(r.role)}</b> <span class="st ${STATUS_CLS[r.status]}">${esc(r.statusLabel)}</span><div class="d">${esc(r.goal)}</div></div><button type="button" class="ghost small" data-open="${esc(r.pid)}">Open</button></li>`).join("")}</ul></div></li>` : "")
      + (arch.length ? `<li class="arch"><details style="width:100%"><summary>Archived (${arch.length})</summary><ul class="saved-list">${arch.map(row).join("")}</ul></details></li>` : "");
  }

  // ---------- actions ----------
  function addReminder(r) { if (!rem().hasSource(r.sourceKey)) rem().add(r); feat().refreshBadges(); }
  function onAction(el, e) {
    const o = el.dataset.o, plan = P(), id = el.dataset.id;
    if (o === "roster-f") { rosterUI.f = el.dataset.k; rosterUI.all = false; return rerender(); }
    if (o === "roster-all") { rosterUI.all = true; return rerender(); }
    if (o === "hub-more") { rosterUI.all = true; rerender(); const l = $("#roster .roster-list"); if (l) l.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    if (o === "hub-add") {
      const card = $(".add-card"), sel = $("#add-role");
      if (!sel) return app().toast("Every role is already on your team");
      card.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(() => sel.focus({ preventScroll: true }), 350); return;
    }
    if (o === "close") return closeSheet();
    if (o === "dup" || o === "archive") return onSavedAction(el);
    if (!plan) return;
    const a = id ? find(id) : null;
    if (o === "copy-starter") { O.setStep(a, "copied", true); save(); app().copy(S.fullStarter(a, S.platformOf(plan, a)), el); return setTimeout(rerender, 700); }
    if (o === "open-platform") { O.setStep(a, "opened", true); save(); setTimeout(rerender, 100); return; }   // the link itself opens the site
    if (o === "created") { O.setStep(a, "created", true); save(); app().toast(`${a.role} is set up`); rerender(); const w = $("#win"); if (w) w.scrollIntoView({ block: "start" }); return; }
    if (o === "copy-win") return app().copy(a.first_task, el);
    if (o === "win-done") { a.setup.win_done = true; O.logRun(a, true); save(); app().toast("Nice. That is your first win."); return rerender(); }
    if (o === "mark-setup") { O.setStep(a, "created", true); save(); return rerender(); }
    if (o === "log-run") { O.logRun(a, true); save(); app().toast(`Run logged for ${a.role}`); return rerender(); }
    if (o === "open-pulse") return openSheet("pulse");
    if (o === "log-progress") {
      const v = $("#pg-val").value; if (v === "" || isNaN(+v)) { app().toast("Enter a number"); return; }
      O.logProgress(plan, +v, $("#pg-note").value); save(); app().toast(`Logged. ${O.percent(plan) != null ? O.percent(plan) + "% of the way." : ""}`); return rerender();
    }
    if (o === "set-target") { const p = O.initProgress(plan), t = $("#pg-target").value; p.target = t === "" ? null : +t; p.unit = $("#pg-unit").value.trim(); p.direction = $("#pg-dir").value; if (p.direction === "up" && p.log.length) p.start = 0; save(); return rerender(); }
    if (o === "ms-add") { const t = $("#ms-text").value.trim(); if (!t) return; O.initProgress(plan).milestones.push({ text: t.slice(0, 120), done: false }); save(); return rerender(); }
    if (o === "copy-sleep") { const r = S.sleepFor(plan).routines.find((x) => x.agentId === id); return app().copy(r.prompt, el); }
    if (o === "copy-combined") { const cb = S.combineSleep(plan); if (cb.count) app().copy(cb.prompt, el); return; }
    if (o === "sleep-all") { plan.sleep_off = S.sleepSelected(plan).length === plan.agents.length ? plan.agents.map((x) => x.id) : []; save(); return rerender(); }
    if (o === "copy-checkin") return app().copy(S.checkinPrompt(plan), el);
    if (o === "checkin-read") {
      const txt = $("#ci-answer").value; pending = { planId: plan.id, text: txt, parsed: O.parseCheckin(txt, plan) }; rerender();
      const el2 = $("#ci-preview"); if (el2) el2.scrollIntoView({ block: "nearest" }); return;
    }
    if (o === "checkin-cancel") { pending = null; return rerender(); }
    if (o === "checkin-apply") {
      if (!pending || !pending.parsed.found) return;
      O.applyCheckin(plan, pending.parsed); pending = null; save(); app().toast("Check-in applied. Roster and progress updated."); rerender();
      const r = $("#roster"); if (r) r.scrollIntoView({ block: "start" }); return;
    }
    if (o === "sleep-remind") {
      const w = S.sleepFor(plan), d = new Date(); d.setDate(d.getDate() + 1);
      addReminder({ title: w.morning.title, when: `${R.toLocal(d).slice(0, 10)}T${w.morning.when}`, repeat: "daily", minutes: 10, details: "Read your Coordinator's morning brief and pick the single most important action.", link: { type: "plan", id: plan.id, label: plan.goal.statement }, sourceKey: `${plan.id}:sleep:morning` });
      save(); app().toast("Morning review added to reminders"); return rerender();
    }
    if (o === "sleep-ics") { const r = rem().list().filter((x) => x.sourceKey === `${plan.id}:sleep:morning`); download("ORKr-morning-review.ics", R.toICS(r)); return; }
    if (o === "week-add" || o === "week-all") {
      const days = O.firstWeek(plan, plan.created_at ? new Date(plan.created_at) : new Date());
      const pick = o === "week-all" ? days : [days[+el.dataset.i]];
      pick.forEach((d) => addReminder({ title: `Day ${d.day}: ${d.text}`, when: d.when, repeat: "none", minutes: 15, details: "From your ORKr first-week plan.", link: { type: "plan", id: plan.id, label: plan.goal.statement }, sourceKey: d.sourceKey }));
      save(); app().toast(pick.length > 1 ? "First week added to reminders" : "Added to reminders"); return rerender();
    }
    if (o === "week-ics") { const r = rem().list().filter((x) => x.sourceKey && x.sourceKey.startsWith(`${plan.id}:week1:`)); download("ORKr-first-week.ics", R.toICS(r)); return; }
    if (o === "refine") {
      const card = el.closest(".agent"), v = (k) => $(`[data-rf=${k}]`, card).value.trim();
      const opts = { niche: v("niche"), audience: v("audience"), style: v("style"), avoid: v("avoid") };
      if (!opts.niche && !opts.style && !opts.audience && !opts.avoid) { app().toast("Add your niche or style first"); return; }
      a.starter_prompt = O.refinePrompt(S.fullStarter(a, S.platformOf(plan, a)), opts); a.starter_custom = true; save(); app().toast("Starter prompt updated. Copy it again."); return rerender();
    }
    if (o === "log-add") { const card = el.closest(".agent"), t = $("[data-lg=text]", card).value; if (!t.trim()) return; O.addLog(a, $("[data-lg=kind]", card).value, t); save(); rerender(); const d = $(`.agent[data-id="${a.id}"] details.mini-d:nth-of-type(4)`); if (d) d.open = true; return; }
    if (o === "iterate") return openSheet("iterate", id);
    if (o === "iterate-apply") {
      const ids = $$("[data-it]:checked").map((x) => x.dataset.it), what = { prompt: $("#it-prompt").checked, routines: $("#it-routines").checked };
      if (!ids.length || (!what.prompt && !what.routines)) { $("#it-err").classList.remove("hidden"); return; }
      const patch = { statement: $("#it-goal").value, success: $("#it-success").value };
      ids.forEach((x, i) => O.refreshAgent(plan, x, S, what, i === 0 ? patch : null));
      save(); closeSheet(); rerender(); app().toast(`${ids.length} ${ids.length === 1 ? "agent" : "agents"} refreshed. Notes kept.`); return;
    }
  }
  function onChange(e) {
    const el = e.target; if (!el.dataset || !el.dataset.o) return;
    const plan = P(); if (!plan) return;
    if (el.dataset.o === "sleep-pick") { const off = new Set(plan.sleep_off || []); el.checked ? off.delete(el.dataset.id) : off.add(el.dataset.id); plan.sleep_off = [...off]; save(); return rerender(); }
    if (el.dataset.o === "step") { O.setStep(find(el.dataset.id), el.dataset.k, el.checked); save(); return rerender(); }
    if (el.dataset.o === "ms-toggle") { const m = plan.progress.milestones[+el.dataset.i]; m.done = el.checked; m.date = el.checked ? new Date().toISOString() : null; save(); return rerender(); }
  }
  function onSavedAction(el) {
    const list = app().savedPlans(), p = list.find((x) => x.id === el.dataset.pid); if (!p) return;
    if (el.dataset.o === "archive") { p.archived = !p.archived; app().saveAll(list); app().toast(p.archived ? "Plan archived" : "Plan restored"); }
    else { const c = O.duplicateAsTemplate(p); app().saveAll([c].concat(list)); app().toast("Copied as a fresh plan"); app().openPlan(c); return; }
    app().refreshSaved();
  }

  function init() {
    $("#output").addEventListener("click", (e) => { const el = e.target.closest("[data-o]"); if (el) onAction(el, e); });
    $("#output").addEventListener("change", onChange);
    $("#output").addEventListener("input", (e) => {
      if (e.target.id !== "roster-q") return;
      rosterUI.q = e.target.value; const pos = e.target.selectionStart; rerender();
      const q = $("#roster-q"); if (q) { q.focus({ preventScroll: true }); q.setSelectionRange(pos, pos); }
    });
    $("#saved-list").addEventListener("click", (e) => { const el = e.target.closest("[data-o]"); if (el) onSavedAction(el); });
    $("#ops-sheet").addEventListener("click", (e) => { const el = e.target.closest("[data-o]"); if (el) onAction(el, e); });
    $("#ops-sheet").addEventListener("submit", (e) => {
      e.preventDefault(); const plan = P(), fd = new FormData(e.target), ans = {};
      for (const [k, v] of fd.entries()) if (v !== "skip" && v !== "") ans[k] = v;
      O.applyPulse(plan, ans); save(); closeSheet(); rerender(); app().toast("Pulse saved. Statuses updated.");
      const r = $("#roster"); if (r) r.scrollIntoView({ block: "start" });
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && sheet) closeSheet(); });
  }
  document.addEventListener("DOMContentLoaded", init);
  window.OrkrOpsUI = { flowHtml, guidedHtml, rosterHtml, pulseCardHtml, progressHtml, sleepHtml, weekHtml, agentExtras, savedHtml, openSheet };
})();
