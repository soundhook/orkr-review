/* ORKr project hub UI: the ORKodoro Technique, Project updates, Dashboard, Calendar and Save project bots.
   One card per plan, shown once the full team is unlocked. Local only: self-reported or pasted from agents. */
(function () {
  "use strict";
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const S = window.OrkrEngine, O = window.OrkrOps, P = window.OrkrProjects, R = window.OrkrReminders;
  const app = () => window.OrkrApp, L = () => window.OrkrLevels;
  const plan = () => app().plan;
  const save = () => app().persist(true);
  const rerender = () => { const y = window.scrollY; app().renderPlan(); window.scrollTo(0, y); };
  const fmtDay = (d) => new Date(d).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  const fmtTime = (d) => new Date(d).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const levelName = () => { try { return L().level(L().state()).name; } catch (e) { return "Starter"; } };
  const reminders = () => { try { return JSON.parse(localStorage.getItem(R.KEY || "orkr.reminders.v1")) || []; } catch (e) { return []; } };
  const download = (name, text, type) => { const b = new Blob([text], { type }), u = URL.createObjectURL(b), a = document.createElement("a"); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); };
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "project";

const MOON = `<svg class="moon" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="currentColor"/></svg>`;
  // ORKodoro icons: one shared SVG sprite (from mockups/orkodoro2.svg). Rounds: a smile for each round that came
  // back right (owner color), a deep red redo arrow, a darker red mark for a wrong direction, a dashed teal ring while working.
  const SMILE = '<circle cx="9" cy="10" r="1.4" fill="#fff"/><circle cx="15" cy="10" r="1.4" fill="#fff"/><path d="M8 14 Q12 18 16 14" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round"/>';
  const ORK_COLORS = { me: "#1d4ed8", agent: "#0f766e", night: "#1f2a44" };
  const SPRITE = `<svg id="ork-sprite" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
    ${Object.entries(ORK_COLORS).map(([k, c]) => `<symbol id="ork-${k}" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="${c}"/>${SMILE}</symbol>`).join("")}
    <symbol id="ork-redo" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="#b91c1c"/><path d="M16 9 A5 5 0 1 0 17 13" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M16 5 L16 9 L12 9" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></symbol>
    <symbol id="ork-wrong" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="#7f1d1d"/><path d="M8.5 8.5 L15.5 15.5 M15.5 8.5 L8.5 15.5" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></symbol>
    <symbol id="ork-work" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#fff" stroke="#0f766e" stroke-width="2" stroke-dasharray="4 3"/><circle cx="12" cy="12" r="2.5" fill="#0f766e"/></symbol>
    <symbol id="ork-empty" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#fff" stroke="#c9cfd8" stroke-width="2"/></symbol>
    <symbol id="ork-done" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="#15803d"/><path d="M7 12.5 L10.5 16 L17 9" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></symbol>
    <symbol id="ork-todo" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#fff" stroke="#c9cfd8" stroke-width="2"/></symbol>
  </defs></svg>`;
  function ensureSprite() { if (!document.getElementById("ork-sprite")) document.body.insertAdjacentHTML("afterbegin", SPRITE); }
  // orkIcon("me"|"agent"|"night"|"redo"|"wrong"|"work"|"empty"|"done"|"todo", size, extra class)
  function orkIcon(id, size, cls) {
    const z = size || 22;
    return `<svg class="ork-ic${cls ? " " + cls : ""}" data-sym="${id}" viewBox="0 0 24 24" width="${z}" height="${z}" aria-hidden="true" focusable="false"><use href="#ork-${id}"/></svg>`;
  }
  const TABS = [["ork", "ORKodoro"], ["updates", "Updates"], ["dash", "Stats"], ["cal", "Calendar"], ["bots", "Bots"]];
  const ui = { open: null, fix: null, assign: null, morning: null, tab: "ork", month: null, day: null, parsed: null, checkin: false, last: null, botsOpen: false };
  const drafts = {};   // ORKodoro setup per plan, kept while you type
  function draft(p) {
    if (!drafts[p.id]) drafts[p.id] = { outcome: "", tasks: Array.from({ length: P.ORK.tasks }, () => ({ text: "", who: "me", agent_id: "", night: false })) };
    return drafts[p.id];
  }

  // ---------- ORKodoro: Assign > Follow up > Check > Done (or Redo) ----------
  const STEP_CLS = ["assign", "follow", "check", "done"];
  function loopHtml(cur) {
    return `<ol class="ork-steps" aria-label="The ORKodoro loop">${P.ORK.loop.map((x, i) => `<li class="${STEP_CLS[i]}${i === cur ? " on" : ""}"${i === cur ? ' aria-current="step"' : ""}><b>${i + 1}</b> ${esc(x)}</li>`).join("")}</ol>`;
  }
  const agentOpts = (p, sel, me) => (me ? `<option value="" ${!sel ? "selected" : ""}>Me</option>` : `<option value="">Any agent</option>`) + p.agents.map((a) => `<option value="${esc(a.id)}" ${a.id === sel ? "selected" : ""}>${esc(a.role)}</option>`).join("");
  const today = () => new Date().toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  function orkTop(stage) {
    return `<div class="ork-top">${orkIcon("me", 34)}<div class="ork-title"><b>ORKodoro</b><span class="ork-sub">${esc(P.ORK.subtitle.replace(/\.$/, ""))}</span></div><span class="ork-date">${esc(today())}</span></div>${loopHtml(stage)}`;
  }
  function orkSetupHtml(p) {
    const d = draft(p), lv = levelName(), sug = P.shareSuggestion(d.tasks, lv), n = d.tasks.filter((t) => t.text.trim()).length;
    return `
      ${orkTop(0)}
      ${overnightHtml(p)}
      <label class="mini">Outcome for this round <span class="d">(optional)</span><input type="text" id="ork-outcome" maxlength="160" value="${esc(d.outcome)}" placeholder="Publish this week's Short"></label>
      <span class="label" style="margin-top:12px;display:block">Your 5 tasks</span>
      <ol class="ork-tasks setup">${d.tasks.map((t, i) => `
        <li><input type="text" class="ork-t" data-i="${i}" maxlength="160" value="${esc(t.text)}" placeholder="Task ${i + 1}" aria-label="Task ${i + 1}">
          <div class="who" role="radiogroup" aria-label="Task ${i + 1}: who does it">
            <button type="button" class="${t.who === "me" ? "on" : ""}" data-pj="who" data-i="${i}" data-w="me" aria-pressed="${t.who === "me"}">Me</button>
            <button type="button" class="${t.who === "agent" ? "on" : ""}" data-pj="who" data-i="${i}" data-w="agent" aria-pressed="${t.who === "agent"}">Agent</button></div>
          ${t.who === "agent" ? `<div class="agent-row"><select class="plat-mini ork-agent" data-i="${i}" aria-label="Which agent">${agentOpts(p, t.agent_id)}</select><button type="button" class="night-btn ${t.night ? "on" : ""}" data-pj="night-d" data-i="${i}" aria-pressed="${!!t.night}" title="While You Sleep">${MOON}<span>Overnight</span></button></div>` : ""}</li>`).join("")}</ol>
      <p class="ork-sug ${sug.ok ? "ok" : ""}" id="ork-sug">${esc(sug.text)}</p>
      <button type="button" class="primary big" data-pj="ork-start" ${n < P.ORK.tasks ? "disabled" : ""}>Assign these 5</button>
      <p class="d small center">${n < P.ORK.tasks ? `${P.ORK.tasks - n} more ${P.ORK.tasks - n === 1 ? "task" : "tasks"} to go.` : "Ready."}</p>`;
  }

  function overnightHtml(p) {
    const tg = P.morningTarget(p); if (!tg) return "";
    const n = tg.o.tasks.filter((t) => t.night).length, nd = tg.o.tasks.filter((t) => t.night_done).length, mp = ui.morning;
    return `
      <div class="overnight" id="overnight"><div class="row-between"><span class="label">${MOON} While You Sleep</span><span class="d small">${n} overnight${nd ? `, ${nd} done` : ""}</span></div>
        ${tg.live ? `<button type="button" class="primary night-cta" data-pj="copy-night">Copy overnight prompt</button><p class="d small">Adds your While You Sleep routines too. Paste it before bed.</p>` : ""}
        <details class="mini-d" ${mp || !tg.live ? "open" : ""}><summary>Morning check-in</summary>
          <label class="mini">Paste the morning reply<textarea id="mc-paste" rows="4" placeholder="1. Metric: ...&#10;2. Done:&#10;- T2: ..."></textarea></label>
          <button type="button" class="ghost" data-pj="read-morning">Read it</button>
          ${mp ? mp.found ? `<div class="preview" id="mc-preview"><span class="label">This will be added</span><ul>
              ${mp.tasks.length ? `<li>Check off: ${mp.tasks.map((id) => esc((tg.o.tasks.find((t) => t.id === id) || {}).text)).join("; ")}</li>` : "<li>No ORKodoro tasks matched. Nothing gets checked off.</li>"}
              ${mp.metric != null ? `<li>Metric: <b>${esc(O.fmt(mp.metric, p.progress ? p.progress.unit : ""))}</b></li>` : ""}${mp.blocked.length ? `<li>Blocked: ${mp.blocked.map(esc).join("; ")}</li>` : ""}${mp.next.length ? `<li>Next: ${mp.next.map(esc).join("; ")}</li>` : ""}</ul>
              <div class="row"><button type="button" class="primary" data-pj="apply-morning">Add morning check-in</button><button type="button" class="ghost" data-pj="clear-morning">Cancel</button></div></div>`
            : `<p class="warn-line" id="mc-preview">Couldn't read that. Ask for the exact format in the overnight prompt.</p>` : ""}
          <p class="d small">You paste the results. Nothing syncs live.</p></details></div>`;
  }
  const fresh = (at) => at && Date.now() - Date.parse(at) < 2500;
  function roundsHtml(t) {
    const kindIcon = (k) => (k === "ok" ? (t.who === "me" ? "me" : t.night ? "night" : "agent") : k);
    const label = { ok: "came back right", redo: "redo", wrong: "wrong direction", night: "done while you slept" };
    const shown = t.rounds.slice(-4);
    let out = shown.map((r, i) => `<span class="rd" role="img" aria-label="Round ${t.rounds.length - shown.length + i + 1}: ${label[r.kind]}">${orkIcon(kindIcon(r.kind), 22, fresh(r.at) ? "pop" : "")}</span>`).join("");
    if (!t.done && t.status === "working") out += `<span class="rd" role="img" aria-label="Working on round ${t.rounds.length + 1}">${orkIcon("work", 22)}</span>`;
    return out || `<span class="rd none" aria-label="No rounds yet">${orkIcon("empty", 22)}</span>`;
  }
  const ST_CLS = { assigned: "st-assigned", working: "st-working", check: "st-check", redo: "st-redo", done: "st-done" };
  function statusPill(t) {
    return `<label class="st-pill ${ST_CLS[t.status]}"><span class="sr">Status for ${esc(t.text)}</span><select data-pj-st="${t.id}" aria-label="Status: ${esc(P.STATUSES[t.status])}">${Object.entries(P.STATUSES).map(([k, v]) => `<option value="${k}" ${k === t.status ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
  }
  function ownerLine(p, t) {
    if (t.who === "me") return "You";
    const a = t.agent_id && p.agents.find((x) => x.id === t.agent_id);
    const plat = a ? S.PLATFORMS[S.platformOf(p, a)].label : "";
    return [a ? a.role : "Any agent", plat, t.night ? "overnight" : ""].filter(Boolean).join(" · ");
  }
  function actionsHtml(p, o, t) {
    if (t.done) return "";
    const open = ui.open === t.id || t.status === "redo";
    if (!open) return "";
    const fixOpen = ui.fix === t.id;
    const agent = t.who === "agent";
    const nth = t.rounds.length + 1;
    return `<div class="ork-acts" id="acts-${t.id}">
      ${t.status === "redo" ? `<div class="row act-row"><button type="button" class="act fix" data-pj="fix-open" data-id="${t.id}" aria-expanded="${fixOpen}">✎ Fix prompt</button>${agent ? `<button type="button" class="act" data-pj="follow" data-id="${t.id}">↻ Follow up</button>` : ""}</div>
        <p class="d small">Bad prompt? Wrong direction? Fix it and send round ${nth}.</p>`
      : `<div class="row act-row">${agent ? `${t.status === "assigned" ? `<button type="button" class="act" data-pj="ork-prompt" data-id="${t.id}">Copy task prompt</button>` : ""}<button type="button" class="act" data-pj="follow" data-id="${t.id}">↻ Follow up</button>` : ""}
          <button type="button" class="act ok" data-pj="round" data-k="ok" data-id="${t.id}">${orkIcon(t.who === "me" ? "me" : t.night ? "night" : "agent", 16)} Came back right</button>
          <button type="button" class="act redo" data-pj="round" data-k="redo" data-id="${t.id}">${orkIcon("redo", 16)} Redo</button>
          <button type="button" class="act wrong" data-pj="round" data-k="wrong" data-id="${t.id}">${orkIcon("wrong", 16)} Wrong direction</button>
          <button type="button" class="act fix" data-pj="fix-open" data-id="${t.id}" aria-expanded="${fixOpen}">✎ Fix prompt</button></div>`}
      ${fixOpen ? `<div class="fix-box"><label class="mini">What went wrong<input type="text" id="fx-what-${t.id}" maxlength="300" placeholder="Too generic, wrong format, made things up"></label>
        <label class="mini">Clarified direction<textarea id="fx-dir-${t.id}" rows="2" maxlength="400" placeholder="What good looks like, the format, what to avoid"></textarea></label>
        <button type="button" class="primary" data-pj="fix-copy" data-id="${t.id}">Copy fix prompt</button></div>` : ""}
      <div class="row own-row"><label class="mini">Owner<select class="plat-mini" data-pj-own="${t.id}">${agentOpts(p, t.agent_id, true)}</select></label>
        <label class="mini">Priority<select class="plat-mini" data-pj-pri="${t.id}">${Object.entries(P.PRIORITY).map(([k, v]) => `<option value="${k}" ${k === t.priority ? "selected" : ""}>${v}</option>`).join("")}</select></label>
        <button type="button" class="bn-btn ${t.bottleneck ? "on" : ""}" data-pj="bottleneck" data-id="${t.id}" aria-pressed="${!!t.bottleneck}" title="This blocks other tasks or the goal">Bottleneck</button>
        ${agent ? `<button type="button" class="night-btn sm ${t.night ? "on" : ""}" data-pj="night" data-id="${t.id}" aria-pressed="${!!t.night}">${MOON}<span>Overnight</span></button>` : ""}</div>
    </div>`;
  }
  function assignFormHtml(p, o) {
    const f = ui.assign; if (!f) return "";
    const bn = P.summary(p).bottleneck;
    return `<div class="assign-box" id="assign-box"><span class="label">Assign next task</span>
      ${bn ? `<p class="bn-hint"><span class="bn-chip">Bottleneck</span> ${esc(bn.text)} is blocking. <button type="button" class="linkish small" data-pj="assign-unblock" data-id="${bn.id}">Assign help to unblock it</button></p>` : ""}
      <input type="text" id="as-text" maxlength="160" value="${esc(f.text || "")}" placeholder="What should get done next?" aria-label="Task">
      <div class="row"><label class="mini grow">Owner<select class="plat-mini" id="as-owner">${agentOpts(p, f.agent_id, true)}</select></label>
        <label class="check sm"><input type="checkbox" id="as-night" ${f.night ? "checked" : ""}> ${MOON} Overnight</label></div>
      <div class="row"><button type="button" class="primary" data-pj="assign-add">Assign</button><button type="button" class="ghost" data-pj="assign-cancel">Cancel</button></div></div>`;
  }
  function orkActiveHtml(p, o) {
    const sm = P.summary(p), idle = P.idleAgents(p, O), stage = o.tasks.every((t) => t.done) ? 3 : o.tasks.some((t) => t.status === "check") ? 2 : o.tasks.some((t) => t.status === "working" || t.rounds.length) ? 1 : 0;
    const full = o.tasks.length >= P.ORK.maxTasks;
    return `
      ${orkTop(stage)}
      ${o.outcome ? `<p class="ork-outcome"><span class="label">Round ${o.round}</span> ${esc(o.outcome)}</p>` : ""}
      <div class="ork-table" role="table" aria-label="Tasks">
        <div class="ork-th" role="row"><span role="columnheader">Task · Agent</span><span role="columnheader">Rounds</span><span role="columnheader">Status</span><span role="columnheader" class="sr">Done</span></div>
        ${P.sortedTasks(o).map((t) => `<div class="ork-row${t.done ? " done" : ""}${ui.open === t.id ? " open" : ""}" role="row" data-tid="${t.id}">
          <div class="ork-name" role="cell"><button type="button" class="tname" data-pj="row-open" data-id="${t.id}" aria-expanded="${ui.open === t.id || t.status === "redo"}">${esc(t.text)}${t.night ? ` <span class="moon-i" aria-label="overnight">🌙</span>` : ""}</button>
            ${t.bottleneck && !t.done ? `<span class="bn-chip">Bottleneck</span>` : ""}${t.priority === "high" && !t.done ? `<span class="pri-chip high">High</span>` : t.priority === "low" && !t.done ? `<span class="pri-chip low">Low</span>` : ""}
            <span class="owner">${esc(ownerLine(p, t))}</span>${t.note && !t.done ? `<span class="t-note">${esc(t.note)}</span>` : ""}${t.night_done ? `<span class="slept">Done while you slept</span>` : ""}</div>
          <div class="rounds" role="cell">${roundsHtml(t)}</div>
          <div role="cell">${statusPill(t)}</div>
          <div role="cell"><button type="button" class="done-btn" data-pj="ork-check" data-id="${t.id}" aria-pressed="${t.done}" aria-label="${t.done ? "Done. Tap to reopen" : "Mark done"}: ${esc(t.text)}">${orkIcon(t.done ? "done" : "todo", 26, t.done && fresh(t.done_at) ? "pop" : "")}</button></div>
          ${actionsHtml(p, o, t)}
        </div>`).join("")}
      </div>
      ${idle.length ? `<button type="button" class="idle-bar" data-pj="idle-assign" data-id="${esc(idle[0].id)}">💤 <b>${esc(idle[0].role)}</b> is idle. Assign its next task toward your goal.${idle.length > 1 ? ` <span>+${idle.length - 1} more idle</span>` : ""}</button>` : ""}
      ${assignFormHtml(p, o)}
      <div class="ork-bottom">
        <button type="button" class="primary ork-go" data-pj="assign-open" ${full ? "disabled" : ""}>+ Assign next task</button>
        <div class="sum-pill" id="ork-sum"><b>${sm.done} done · ${sm.busy} ${sm.busy === 1 ? "agent" : "agents"} busy · ${sm.idle} idle · ${sm.redos} ${sm.redos === 1 ? "redo" : "redos"}</b><span class="queue${sm.queue >= P.ORK.queueNudge ? " full" : ""}">Your queue: ${sm.queue}${sm.done ? ` · ${sm.agentShare}% done by agents` : ""}</span></div></div>
      ${sm.bottleneck ? `<button type="button" class="bn-bar" data-pj="row-open" data-id="${sm.bottleneck.id}"><span class="bn-chip">Bottleneck</span> First: ${esc(sm.bottleneck.text)}</button>` : ""}
      ${sm.queue >= P.ORK.queueNudge ? `<p class="queue-nudge" role="note">Your agents are ahead of you. Review before assigning more.</p>` : ""}
      <p class="d small ork-hint">Tap a task for Follow up, Fix prompt and rounds.</p>
      ${overnightHtml(p)}
      <div class="row ork-end-row"><button type="button" class="ghost" data-pj="ork-end">Finish and check in</button><button type="button" class="linkish" data-pj="ork-cancel">Cancel this round</button></div>`;
  }
  function orkCheckinHtml(p, o) {
    const done = o.tasks.filter((t) => t.done).length;
    return `
      ${orkTop(3)}
      <h3 class="sec-h">Quick check-in</h3>
      <p class="d">${done} of ${o.tasks.length} tasks done. How did it go?</p>
      <div class="seg st3" role="radiogroup" aria-label="Result">${Object.entries(P.RESULTS).map(([k, v]) => `<label><input type="radio" name="ork-res" value="${k}" ${(done === o.tasks.length ? k === "done" : k === "not") ? "checked" : ""}><span>${esc(v)}</span></label>`).join("")}</div>
      <label class="mini">One line<input type="text" id="ork-line" maxlength="200" placeholder="What happened, or what's in the way"></label>
      <div class="ask-agents"><span class="label">Your agents check in too</span>
        <button type="button" class="ghost big" data-pj="copy-report">Ask my agents for a progress report</button>
        <p class="d small">Paste their reply in Updates.</p></div>
      <button type="button" class="primary big" data-pj="ork-log">Log this ORKodoro</button>
      <button type="button" class="linkish" data-pj="ork-back">Back to tasks</button>`;
  }
  function orkDoneHtml(p) {
    const r = ui.last;
    return `${orkTop(3)}
      <div class="ork-done">${orkIcon("me", 44, "pop")}<b>Logged. ${r.achieved} of ${r.total} tasks done, ${r.agent_done} by agents, ${r.redos} ${r.redos === 1 ? "redo" : "redos"}.</b>
      <p class="d">Unfinished tasks carry over to the next round.</p>
      <button type="button" class="primary big" data-pj="ork-repeat">Next round</button>
      <button type="button" class="linkish" data-pj="ork-new">Start fresh</button></div>`;
  }
  function orkHtml(p) {
    const o = p.orkodoro;
    const body = o ? (ui.checkin ? orkCheckinHtml(p, o) : orkActiveHtml(p, o)) : ui.last && ui.last.plan === p.id ? orkDoneHtml(p) : orkSetupHtml(p);
    return `${body}
      <details class="more"><summary>Learn more</summary><p class="d"><b>${esc(P.ORK.name)}, ${esc(P.ORK.subtitle.charAt(0).toLowerCase() + P.ORK.subtitle.slice(1))}</b> ${esc(P.ORK.explainer)}</p></details>`;
  }

  // ---------- Updates ----------
  const SRC = { agents: "Agent report", manual: "Note", orkodoro: "ORKodoro", overnight: "Morning check-in" };
  function updateItem(p, u) {
    const unit = p.progress ? p.progress.unit : "";
    const list = (k, arr) => arr.length ? `<div class="u-l"><span>${k}</span>${arr.map((x) => `<i>${esc(x)}</i>`).join("")}</div>` : "";
    return `<li class="upd ${u.source}"><div class="row-between"><span class="u-date">${esc(fmtDay(u.date))}</span><span class="src-tag ${u.source}">${SRC[u.source] || "Update"}</span></div>
      ${u.metric != null ? `<b class="u-m">${esc(O.fmt(u.metric, unit))}</b>` : ""}
      ${list("Done", u.done)}${list("Blocked", u.blocked)}${list("Next", u.next)}
      ${u.notes ? `<p class="u-n">${esc(u.notes)}</p>` : ""}
      <button type="button" class="linkish small" data-pj="upd-del" data-id="${esc(u.id)}" aria-label="Delete this update">Delete</button></li>`;
  }
  function updatesHtml(p) {
    const ups = p.updates.slice().reverse(), pr = ui.parsed;
    return `
      <label class="mini">Project notes<textarea id="pj-notes" rows="3" maxlength="2000" placeholder="Anything to remember about this project">${esc(p.project_notes)}</textarea></label>
      <div class="block"><span class="label">Agent progress report</span>
        <button type="button" class="primary big" data-pj="copy-report">Ask my agents for a progress report</button>
        <details class="mini-d"><summary>See the prompt</summary><pre class="prompt">${esc(P.reportPrompt(p))}</pre></details>
        <label class="mini">Paste their reply<textarea id="pj-paste" rows="4" placeholder="1. Metric: ...&#10;2. Done: ..."></textarea></label>
        <button type="button" class="ghost" data-pj="read-report">Read it</button>
        ${pr ? pr.found ? `<div class="preview" id="pj-preview"><span class="label">This will be added</span><ul>
            ${pr.metric != null ? `<li>Metric: <b>${esc(O.fmt(pr.metric, p.progress ? p.progress.unit : ""))}</b> (also logged in Progress)</li>` : pr.unknown ? "<li>Metric: unknown, Progress unchanged</li>" : ""}
            ${pr.done.length ? `<li>Done: ${pr.done.map(esc).join("; ")}</li>` : ""}${pr.blocked.length ? `<li>Blocked: ${pr.blocked.map(esc).join("; ")}</li>` : ""}
            ${pr.next.length ? `<li>Next: ${pr.next.map(esc).join("; ")}</li>` : ""}${pr.ran.length + pr.notRan.length + pr.stuck.length ? `<li>Agents: ${pr.ran.length} ran, ${pr.notRan.length} didn't, ${pr.stuck.length} stuck</li>` : ""}
            ${pr.notes ? `<li>Notes: ${esc(pr.notes)}</li>` : ""}</ul>
            <div class="row"><button type="button" class="primary" data-pj="add-report">Add update</button><button type="button" class="ghost" data-pj="clear-report">Cancel</button></div></div>`
          : `<p class="warn-line" id="pj-preview">Couldn't find the numbered parts. Ask your agent to reply in the exact format, or add a note below.</p>` : ""}</div>
      <div class="block"><span class="label">Add a note yourself</span>
        <div class="log-row"><input type="number" inputmode="decimal" id="pj-metric" placeholder="Number (optional)" aria-label="Metric"><input type="text" id="pj-note" maxlength="600" placeholder="What happened" aria-label="Note"><button type="button" class="ghost" data-pj="add-note">Add</button></div></div>
      ${ups.length ? `<ul class="upd-list">${ups.slice(0, 8).map((u) => updateItem(p, u)).join("")}</ul>${ups.length > 8 ? `<p class="d small">${ups.length - 8} older in the Calendar.</p>` : ""}` : `<p class="d">No updates yet.</p>`}`;
  }

  // ---------- Dashboard ----------
  function dashHtml(p) {
    const st = P.stats(p), last = st.rounds[st.rounds.length - 1], first = st.rounds[0];
    const tile = (n, l, cls) => `<div class="tile ${cls || ""}"><b>${n}</b><span>${l}</span></div>`;
    const metric = st.metric.latest != null ? O.fmt(st.metric.latest, st.metric.unit && st.metric.unit[0] === "$" ? "$" : "") : "–";
    const mLabel = `${st.metric.unit && st.metric.unit[0] !== "$" ? st.metric.unit[0].toUpperCase() + st.metric.unit.slice(1) : "Metric"}${st.metric.target != null ? `, goal ${O.fmt(st.metric.target, st.metric.unit && st.metric.unit[0] === "$" ? "$" : "")}` : ""}`;
    const chart = P.chartSvg(st), rounds = P.roundsSvg(st);
    return `
      <h3 class="pj-sub">Dashboard</h3>
      <div class="tiles">${tile(`${st.streak}<small>${st.streak === 1 ? " day" : " days"}</small>`, "Streak", "streak")}${tile(st.orkodoros, "ORKodoros")}${tile(st.tasks, "Tasks done")}${tile(`${MOON}${st.night}`, "While you slept", "night")}
        ${tile(last ? `${last.agents}<small> of ${last.total}</small>` : "–", "By agents, last round")}${tile(esc(metric), esc(mLabel))}${tile(`${st.milestones.done}<small> of ${st.milestones.total}</small>`, "Milestones")}</div>
      ${rounds ? `<div class="block"><span class="label">Tasks per ORKodoro</span>${rounds}
        <p class="legend"><i class="lg done"></i>Done <i class="lg agent"></i>By agents <i class="lg total"></i>Planned</p>
        ${first && last && st.rounds.length > 1 ? `<p class="d small">Agent share: ${first.agents} of ${first.total} in your first round, ${last.agents} of ${last.total} now.</p>` : ""}
        <p class="ork-sug ${P.shareSuggestion(last ? Array.from({ length: last.agents }, () => ({ who: "agent", text: "x" })) : [], levelName()).ok ? "ok" : ""}">${esc(P.shareSuggestion(last ? Array.from({ length: last.agents }, () => ({ who: "agent", text: "x" })) : [], levelName()).text)}</p></div>` : ""}
      ${chart ? `<div class="block"><span class="label">Metric and milestones over time</span>${chart}<p class="legend"><i class="lg metric"></i>${esc(st.metric.unit || "Metric")} <i class="lg ms"></i>Milestones done${st.metric.target != null ? ` <i class="lg tgt"></i>Target` : ""}</p></div>` : ""}
      ${!rounds && !chart ? `<p class="d">Finish an ORKodoro or add an update to see your progress here.</p>` : ""}
      <p class="honest">Self-reported or pasted from your agents. Nothing syncs live.</p>`;
  }

  // ---------- Calendar ----------
  function calHtml(p) {
    const now = new Date(); if (!ui.month) ui.month = { y: now.getFullYear(), m: now.getMonth() };
    const g = P.monthGrid(p, reminders(), ui.month.y, ui.month.m, now, liveGoals(p));
    const sel = ui.day && g.weeks.flat().find((c) => c.key === ui.day);
    return `
      <div class="cal-head"><button type="button" class="ghost small" data-pj="cal-prev" aria-label="Previous month">‹</button><b>${esc(g.label)}</b><button type="button" class="ghost small" data-pj="cal-next" aria-label="Next month">›</button></div>
      <div class="cal" role="grid" aria-label="${esc(g.label)}">
        <div class="cal-row dow" role="row">${["S", "M", "T", "W", "T", "F", "S"].map((d) => `<span role="columnheader">${d}</span>`).join("")}</div>
        ${g.weeks.map((w) => `<div class="cal-row" role="row">${w.map((c) => `<button type="button" role="gridcell" class="cal-d${c.inMonth ? "" : " out"}${c.today ? " today" : ""}${ui.day === c.key ? " sel" : ""}" data-pj="cal-day" data-k="${c.key}" aria-label="${c.key}${c.items.length ? `, ${c.items.length} ${c.items.length === 1 ? "item" : "items"}` : ""}"><span>${c.day}</span><span class="cal-dots">${[...new Set(c.items.map((x) => x.k))].map((k) => `<i class="dot ${k}"></i>`).join("")}</span></button>`).join("")}</div>`).join("")}
      </div>
      <p class="legend"><i class="dot milestone"></i>Milestone <i class="dot reminder"></i>Reminder <i class="dot update"></i>Update <i class="dot orkodoro"></i>ORKodoro</p>
      ${sel ? `<div class="cal-list"><b>${esc(fmtDay(sel.key + "T12:00"))}</b>${sel.items.length ? `<ul>${sel.items.map((x) => `<li><i class="dot ${x.k}"></i>${esc(x.label)}</li>`).join("")}</ul>` : `<p class="d small">Nothing this day.</p>`}</div>` : ""}
      <button type="button" class="ghost big" data-pj="cal-ics">Download calendar (.ics)</button>`;
  }

  // ---------- Save project bots ----------
  function botsHtml(p) {
    const snaps = p.snapshots.slice().reverse();
    return `
      <h3 class="pj-sub">Save project bots</h3>
      <p class="d">Your whole team in one setup prompt: roles, platforms, instructions, routines and notes.</p>
      <button type="button" class="primary big" data-pj="bots-save">Save project bots</button>
      ${ui.botsOpen ? `<div class="bots-out" id="bots-out"><span class="label">Version ${p.snapshots.length ? p.snapshots[p.snapshots.length - 1].v : 1} saved</span>
        <pre class="prompt">${esc(P.botsPrompt(p, S, O))}</pre>
        <div class="row"><button type="button" class="primary" data-pj="bots-copy">Copy setup prompt</button><button type="button" class="ghost" data-pj="bots-json">JSON</button><button type="button" class="ghost" data-pj="bots-txt">.txt</button></div>
        <p class="d small">Paste it into any AI tool: Grok, InstaClaw, Claude, Muse, Gemini or another. Each one sets up the agents meant for it.</p></div>` : ""}
      ${snaps.length ? `<div class="block"><span class="label">Versions</span><ul class="snap-list">${snaps.slice(0, 6).map((s, i) => {
        const prev = snaps[i + 1], diff = prev ? P.diffSnapshots(prev, s) : [];
        return `<li><b>v${s.v}</b> <span class="d">${esc(fmtDay(s.at))}, ${esc(fmtTime(s.at))} · ${s.agents} agents</span>${diff.length ? `<span class="d small">${esc(diff.slice(0, 3).join("; "))}${diff.length > 3 ? "…" : ""}</span>` : prev ? `<span class="d small">No changes</span>` : ""}
          <button type="button" class="linkish small" data-pj="snap-dl" data-v="${s.v}">Download</button></li>`;
      }).join("")}</ul></div>` : ""}`;
  }

  const liveGoals = (p) => (window.OrkrRitualUI ? window.OrkrRitualUI.liveEvents(p.id) : []);
  // Past rounds and checked-off goals for this project (the history behind Stats).
  function pastRoundsHtml(p) {
    const rs = p.orkodoros.slice(-3).reverse(); if (!rs.length) return "";
    return `<details class="more rt-past"><summary>Past rounds on this project (${p.orkodoros.length})</summary><ul>${rs.map((r) => `<li><b>${esc(r.outcome || `Round ${r.round}`)}</b> <span class="d small">${esc(fmtDay(r.ended_at))} · ${r.achieved} of ${r.total} done, ${r.agent_done || 0} by agents, ${r.redos || 0} ${r.redos === 1 ? "redo" : "redos"}</span></li>`).join("")}</ul></details>`;
  }
  function html(p) {
    if (!p || !p.agents || !p.agents.length) return "";
    P.ensure(p);
    const ork = (x) => (window.OrkrRitualUI ? window.OrkrRitualUI.scopedHtml(x) + pastRoundsHtml(x) : orkHtml(x));
    const body = { ork, updates: updatesHtml, dash: dashHtml, cal: calHtml, bots: botsHtml }[ui.tab](p);
    return `
      <section class="card project-card" id="project" data-lock="team" aria-labelledby="pj-h">
        <h2 id="pj-h" class="sec-h">Project</h2>
        <div class="pj-tabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" role="tab" class="${ui.tab === k ? "on" : ""}" aria-selected="${ui.tab === k}" data-pj="tab" data-k="${k}">${k === "ork" ? orkIcon("me", 15, "tab-ic") : ""}${l}${k === "ork" && (p.orkodoro || liveGoals(p).length) ? ` <i class="live-dot" aria-label="in progress"></i>` : ""}</button>`).join("")}</div>
        <div class="pj-body" role="tabpanel">${body}</div>
      </section>`;
  }

  // ---------- actions ----------
  function refreshSug(p) { const s = P.shareSuggestion(draft(p).tasks, levelName()), el = $("#ork-sug"); if (el) { el.textContent = s.text; el.classList.toggle("ok", s.ok); } }
  function onClick(e) {
    const el = e.target.closest("[data-pj]"); if (!el) return;
    const p = plan(); if (!p) return; P.ensure(p);
    const k = el.dataset.pj, d = draft(p);
    if (k === "tab") { ui.tab = el.dataset.k; ui.parsed = null; return rerender(); }
    if (k === "who") { const t = d.tasks[+el.dataset.i]; t.who = el.dataset.w; if (t.who === "me") t.night = false; return rerender(); }
    if (k === "ork-start") {
      try { P.startOrkodoro(p, { outcome: d.outcome, tasks: d.tasks, round: d.round || 1 }); } catch (err) { return app().toast("Add all 5 tasks first"); }
      delete drafts[p.id]; ui.checkin = false; ui.open = null; save(); app().toast("Assigned. Now follow up."); return rerender();
    }
    if (k === "ork-check") { const t = p.orkodoro.tasks.find((x) => x.id === el.dataset.id); P.toggleTask(p, t.id, !t.done); if (t.done && ui.open === t.id) ui.open = null; save(); return rerender(); }
    if (k === "row-open") { ui.open = ui.open === el.dataset.id ? null : el.dataset.id; ui.fix = null; return rerender(); }
    if (k === "round") { P.logRound(p, el.dataset.id, el.dataset.k); if (el.dataset.k !== "ok") ui.open = el.dataset.id; save(); return rerender(); }
    if (k === "follow") { const o = p.orkodoro, t = o.tasks.find((x) => x.id === el.dataset.id); if (t.status === "assigned" || t.status === "redo") P.setStatus(p, t.id, "working"); save(); app().copy(P.followUpPrompt(p, o, t), el); return setTimeout(rerender, 600); }
    if (k === "fix-open") { ui.fix = ui.fix === el.dataset.id ? null : el.dataset.id; ui.open = el.dataset.id; rerender(); const w = $(`#fx-what-${el.dataset.id}`); if (w) w.focus({ preventScroll: true }); return; }
    if (k === "fix-copy") {
      const o = p.orkodoro, t = o.tasks.find((x) => x.id === el.dataset.id);
      const txt = P.fixPrompt(p, o, t, { what: $(`#fx-what-${t.id}`).value, direction: $(`#fx-dir-${t.id}`).value });
      if (t.status !== "redo") P.logRound(p, t.id, "redo");
      P.setStatus(p, t.id, "working"); ui.fix = null; save(); app().copy(txt, el); return setTimeout(rerender, 600);
    }
    if (k === "idle-assign") { const a = p.agents.find((x) => x.id === el.dataset.id); const idle = P.idleAgents(p, O).find((x) => x.id === el.dataset.id); ui.assign = { agent_id: a.id, text: idle ? idle.nudge : "" }; rerender(); const i = $("#as-text"); if (i) { i.focus({ preventScroll: true }); i.scrollIntoView({ block: "center" }); } return; }
    if (k === "assign-open") { ui.assign = ui.assign || { agent_id: (P.idleAgents(p, O)[0] || {}).id || "", text: "" }; rerender(); const i = $("#as-text"); if (i) { i.focus({ preventScroll: true }); i.scrollIntoView({ block: "center" }); } return; }
    if (k === "assign-cancel") { ui.assign = null; return rerender(); }
    if (k === "bottleneck") { P.setBottleneck(p, el.dataset.id); save(); return rerender(); }
    if (k === "assign-unblock") { const t = p.orkodoro.tasks.find((x) => x.id === el.dataset.id); ui.assign = { agent_id: t.agent_id || "", text: `Unblock: ${t.text}`, bottleneck: true }; rerender(); const i = $("#as-text"); if (i) i.focus({ preventScroll: true }); return; }
    if (k === "assign-add") {
      const text = $("#as-text").value.trim(), owner = $("#as-owner").value, night = $("#as-night").checked;
      if (!text) return app().toast("Write the task first");
      const t = P.addTask(p, { text, who: owner ? "agent" : "me", agent_id: owner || null, night: !!owner && night, priority: ui.assign && ui.assign.bottleneck ? "high" : "med" });
      if (!t) return app().toast(`Up to ${P.ORK.maxTasks} tasks per round`);
      ui.assign = null; save(); app().toast(`Assigned: ${t.text}`); return rerender();
    }
    if (k === "night-d") { const t = d.tasks[+el.dataset.i]; t.night = !t.night; return rerender(); }
    if (k === "night") { P.setNight(p, el.dataset.id); save(); return rerender(); }
    if (k === "copy-night") return app().copy(P.overnightPrompt(p, p.orkodoro, S), el);
    if (k === "read-morning") { const v = $("#mc-paste").value; ui.morning = P.parseMorning(v, p, O); rerender(); const ta = $("#mc-paste"); if (ta) ta.value = v; const pv = $("#mc-preview"); if (pv) pv.scrollIntoView({ block: "center" }); return; }
    if (k === "clear-morning") { ui.morning = null; return rerender(); }
    if (k === "apply-morning") { const r = P.applyMorning(p, ui.morning, O); ui.morning = null; save(); app().toast(`${r.done.length} ${r.done.length === 1 ? "task" : "tasks"} done while you slept`); return rerender(); }
    if (k === "ork-prompt") { const o = p.orkodoro, t = o.tasks.find((x) => x.id === el.dataset.id); P.setStatus(p, t.id, "working"); save(); app().copy(P.taskPrompt(p, o, t), el); return setTimeout(rerender, 600); }
    if (k === "ork-end") { ui.checkin = true; return rerender(); }
    if (k === "ork-back") { ui.checkin = false; return rerender(); }
    if (k === "ork-cancel") { if (!confirm("Cancel this round? Nothing is logged.")) return; P.cancelOrkodoro(p); ui.checkin = false; save(); return rerender(); }
    if (k === "ork-log") {
      const res = (document.querySelector("input[name=ork-res]:checked") || {}).value || "not";
      const rec = P.finishOrkodoro(p, { result: res, line: $("#ork-line").value }, O);
      ui.last = Object.assign({ plan: p.id }, rec); ui.checkin = false; save(); app().toast("ORKodoro logged"); return rerender();
    }
    if (k === "ork-repeat" || k === "ork-new") {
      const carry = k === "ork-repeat" ? P.carryOver(ui.last) : [];
      const tasks = carry.concat(Array.from({ length: P.ORK.tasks }, () => ({ text: "", who: "me" }))).slice(0, P.ORK.tasks).map((t) => Object.assign({ agent_id: "", night: false }, t, { agent_id: t.agent_id || "" }));
      drafts[p.id] = { outcome: k === "ork-repeat" ? ui.last.outcome || "" : "", tasks, round: k === "ork-repeat" ? (ui.last.round || 1) + 1 : 1 };
      ui.last = null; return rerender();
    }
    if (k === "copy-report") return app().copy(P.reportPrompt(p), el);
    if (k === "read-report") { ui.parsed = P.parseReport($("#pj-paste").value, p, O); ui.paste = $("#pj-paste").value; rerender(); const pv = $("#pj-preview"); if (pv) pv.scrollIntoView({ block: "center" }); const ta = $("#pj-paste"); if (ta) ta.value = ui.paste; return; }
    if (k === "clear-report") { ui.parsed = null; return rerender(); }
    if (k === "add-report") { P.addUpdate(p, Object.assign({ source: "agents" }, ui.parsed), O); ui.parsed = null; save(); app().toast("Update added"); return rerender(); }
    if (k === "add-note") {
      const note = $("#pj-note").value.trim(), m = $("#pj-metric").value;
      if (!note && m === "") return app().toast("Write a note or a number");
      P.addUpdate(p, { source: "manual", notes: note, metric: m === "" ? null : m }, O); save(); app().toast("Note added"); return rerender();
    }
    if (k === "upd-del") { P.removeUpdate(p, el.dataset.id); save(); return rerender(); }
    if (k === "cal-prev" || k === "cal-next") { const m = ui.month.m + (k === "cal-next" ? 1 : -1); ui.month = { y: ui.month.y + Math.floor(m / 12), m: ((m % 12) + 12) % 12 }; ui.day = null; return rerender(); }
    if (k === "cal-day") { ui.day = ui.day === el.dataset.k ? null : el.dataset.k; return rerender(); }
    if (k === "cal-ics") { download(`orkr-${slug(p.goal.statement)}.ics`, P.projectIcs(p, reminders(), R, undefined, liveGoals(p)), "text/calendar;charset=utf-8"); return app().toast("Calendar downloaded"); }
    if (k === "bots-save") { const fromTab = !!el.closest("#project"); P.saveSnapshot(p, S, O); ui.botsOpen = true; ui.tab = "bots"; save(); app().toast(`Saved version ${p.snapshots[p.snapshots.length - 1].v}`); rerender(); if (!fromTab) { const c = $("#project"); if (c) c.scrollIntoView({ block: "start" }); } return; }
    if (k === "bots-copy") return app().copy(P.botsPrompt(p, S, O), el);
    if (k === "bots-json") return download(`orkr-bots-${slug(p.goal.statement)}.json`, JSON.stringify(P.botsData(p, S, O), null, 2), "application/json");
    if (k === "bots-txt") return download(`orkr-bots-${slug(p.goal.statement)}.txt`, P.botsText(p, S, O), "text/plain;charset=utf-8");
    if (k === "snap-dl") { const s = p.snapshots.find((x) => x.v === +el.dataset.v); return download(`orkr-bots-${slug(p.goal.statement)}-v${s.v}.json`, JSON.stringify(s.data, null, 2), "application/json"); }
  }
  function onChange(e) {
    const el = e.target, p = plan(); if (!p || !el.closest || !el.closest("#project")) return;
    if (el.dataset && el.dataset.pjSt) { P.setStatus(p, el.dataset.pjSt, el.value); save(); return rerender(); }
    if (el.dataset && el.dataset.pjPri) { P.setPriority(p, el.dataset.pjPri, el.value); save(); return rerender(); }
    if (el.dataset && el.dataset.pjOwn) { P.setOwner(p, el.dataset.pjOwn, el.value || null); save(); return rerender(); }
    if (el.id === "as-owner" && ui.assign) { ui.assign.agent_id = el.value; ui.assign.text = $("#as-text").value; return; }
    if (el.classList.contains("ork-agent")) { draft(p).tasks[+el.dataset.i].agent_id = el.value; return; }
    if (el.id === "pj-notes") { p.project_notes = el.value.slice(0, 2000); save(); app().toast("Notes saved"); }
  }
  function onInput(e) {
    const el = e.target, p = plan(); if (!p || !el.closest || !el.closest("#project")) return;
    const d = draft(p);
    if (el.classList.contains("ork-t")) {
      d.tasks[+el.dataset.i].text = el.value; refreshSug(p);
      const n = d.tasks.filter((t) => t.text.trim()).length, b = $("[data-pj=ork-start]"); if (b) b.disabled = n < P.ORK.tasks;
      const hint = b && b.nextElementSibling; if (hint && hint.classList.contains("center")) hint.textContent = n < P.ORK.tasks ? `${P.ORK.tasks - n} more ${P.ORK.tasks - n === 1 ? "task" : "tasks"} to go.` : "Ready.";
    }
    if (el.id === "ork-outcome") d.outcome = el.value;
  }
  document.addEventListener("DOMContentLoaded", () => {
    ensureSprite();
    const out = $("#output"); out.addEventListener("click", onClick); out.addEventListener("change", onChange); out.addEventListener("input", onInput);
  });
  window.OrkrProjectsUI = { html, ui, orkIcon };
})();
