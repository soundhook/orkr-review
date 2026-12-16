/* ORKr UI (includes the free setup step). Plain JS, no build step, no network calls. */
(function () {
  "use strict";
  const S = window.OrkrEngine;
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const STORE = "orkr.plans.v1";
  const LEGACY_STORES = ["orcha.plans.v1", "spinup.plans.v1"]; // older prototype keys, still read so saved plans keep loading

  const F = () => window.OrkrFeatures;
  const U = () => window.OrkrOpsUI;
  let plan = null;          // current plan
  let removed = [];         // agents removed from current plan (for undo)
  let editing = null;       // agent id being tweaked
  let horizonTouched = false;
  let includeNotes = false;

  // ---------- storage ----------
  function readKey(k) { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  // One-time copy of plans saved under older keys. Old keys are left in place.
  function migrateLegacy() {
    try {
      if (localStorage.getItem(STORE) !== null) return;
      const seen = new Set(), merged = [];
      LEGACY_STORES.forEach((k) => readKey(k).forEach((p) => { if (p && p.id && !seen.has(p.id)) { seen.add(p.id); merged.push(p); } }));
      if (merged.length) localStorage.setItem(STORE, JSON.stringify(merged));
    } catch (e) { /* storage blocked: nothing to migrate */ }
  }
  function loadAll() { return readKey(STORE); }
  function saveAll(list) { try { localStorage.setItem(STORE, JSON.stringify(list)); return true; } catch (e) { toast("Could not save. Storage may be full or blocked."); return false; } }
  function isSaved(p) { return loadAll().some((x) => x.id === p.id); }
  // force: the guided setup, pulse, and progress save the plan on first use so checkboxes persist.
  function persist(force) {
    if (plan && force === true && !plan.saved) plan.saved = true;
    if (!plan || !plan.saved) return;
    plan.updated_at = new Date().toISOString();
    const list = loadAll().filter((x) => x.id !== plan.id);
    list.unshift(JSON.parse(JSON.stringify(plan)));
    saveAll(list);
    refreshCount();
  }
  function refreshCount() { $("#plan-count").textContent = loadAll().length; }

  // ---------- toast + copy ----------
  let tt;
  // Scroll carry (Dec 9 draft): while a toast shows, the simple app scrolls inside #sx instead of the window (simple.css). Remember
  // where the window was before the toast shows, and put it back when the toast goes, so the page never jumps.
  let toastOn = false, toastWinY = 0, toastSxY = 0;
  const innerScroll = () => { const sx = document.getElementById("sx"); return !!sx && window.matchMedia("(max-width:1023px)").matches && document.documentElement.classList.contains("sx-ready") && !document.documentElement.classList.contains("sx-legacy") && getComputedStyle(sx).overflowY === "auto"; };
  const toastCarry = (on) => {
    const sx = document.getElementById("sx"); if (!sx || on === toastOn || !document.documentElement.classList.contains("o-simple") || document.documentElement.classList.contains("sx-legacy")) { toastOn = on; return; }
    toastOn = on;
    if (innerScroll()) return; // phone: #sx is always the scroller, so the toast never changes what scrolls (Dec 11 nav fix 3)
    if (on) { toastWinY = window.scrollY; }
    else { toastSxY = sx.scrollTop; }
  };
  function toast(msg) { const t = $("#toast"); t.textContent = msg; toastCarry(true); const wasOn = t.classList.contains("show"); t.classList.add("show");
    { const sx = document.getElementById("sx"); if (!wasOn && sx && toastOn && toastWinY && document.documentElement.classList.contains("o-simple")) sx.scrollTop = toastWinY; } document.documentElement.style.setProperty("--sx-toast-h", t.offsetHeight + "px"); clearTimeout(tt); tt = setTimeout(() => { toastCarry(false); t.classList.remove("show"); if (toastSxY && !innerScroll()) window.scrollTo(0, toastSxY); }, 1800); }
  function hideToast() { const t = $("#toast"); if (!t) return; const wasShown = t.classList.contains("show"); clearTimeout(tt); toastCarry(false); t.classList.remove("show"); t.textContent = ""; if (wasShown && toastSxY && !innerScroll()) window.scrollTo(0, toastSxY); } // only put the scroll back if a message was showing
  async function copy(text, btn) {
    let ok = false;
    try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); ok = true; } } catch (e) { ok = false; }
    if (!ok) {
      const ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.top = "-1000px";
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      ta.remove();
    }
    toast(ok ? "Copied" : "Copy failed. Press and hold to select the text.");
    if (btn && ok) { const o = btn.textContent; btn.textContent = "Copied"; btn.classList.add("done"); setTimeout(() => { btn.textContent = o; btn.classList.remove("done"); }, 1400); }
  }

  // ---------- intake ----------
  function buildChips() {
    $("#work").innerHTML = Object.entries(S.WORK).map(([k, v]) => `<button type="button" class="chip" data-k="${k}" aria-pressed="false">${esc(v)}</button>`).join("");
    $("#tools").innerHTML = Object.entries(S.TOOLS).map(([k, v]) => `<button type="button" class="chip" data-k="${k}" aria-pressed="false">${esc(v.label)}</button>`).join("");
  }
  const picked = (id) => $$(`#${id} .chip[aria-pressed=true]`).map((b) => b.dataset.k);
  function limitWork() {
    const n = picked("work").length;
    $$("#work .chip").forEach((b) => { b.disabled = n >= 3 && b.getAttribute("aria-pressed") !== "true"; });
    $("#other-work").classList.toggle("hidden", !picked("work").includes("other"));
  }
  function setPressed(id, keys) { $$(`#${id} .chip`).forEach((b) => b.setAttribute("aria-pressed", keys.includes(b.dataset.k) ? "true" : "false")); }

  function suggestFromGoal() {
    const g = $("#goal").value.trim();
    if (g.length < 6) return;
    if (!picked("work").length) {
      const w = S.inferWork(g);
      if (w.length) {
        setPressed("work", w); limitWork();
        const h = $("#work-hint"); h.textContent = "We picked these from your goal. Change them if they are off."; h.classList.remove("hidden");
      }
    }
    if (!horizonTouched) {
      const h = S.inferHorizon(g);
      if (h) {
        $(`input[name=horizon][value=${h}]`).checked = true;
        const el = $("#horizon-hint"); el.textContent = `Set to ${S.HORIZON[h].label} based on your goal.`; el.classList.remove("hidden");
      }
    }
  }

  const PLATFORM_NOTES = {
    grok: "Each agent gets its own Grok agent.",
    claude: "Each agent gets its own Claude Project or chat.",
    instaclaw: "InstaClaw runs one agent that takes each role in turn.",
    gemini: "Each agent gets its own Gem or chat.",
    muse: "Each agent gets its own saved instructions in Muse.",
    other: "Works with any AI tool that saves instructions."
  };
  const pickedPlatforms = () => $$("input[name=platform]:checked").map((x) => x.value);
  function platformNote() {
    const v = pickedPlatforms();
    $("#platform-note").textContent = v.length > 1 ? `ORKr matches each agent to the best fit of your ${v.length}.` : v.length ? PLATFORM_NOTES[v[0]] : "None picked yet? Prompts work in any AI tool.";
  }

  function readForm() {
    return {
      goal: $("#goal").value,
      horizon: $("input[name=horizon]:checked").value,
      work: picked("work"),
      otherWork: $("#other-work").value,
      tools: picked("tools"),
      capacity: $("input[name=capacity]:checked").value,
      platforms: pickedPlatforms().length ? pickedPlatforms() : ["other"],
      platform: pickedPlatforms()[0] || "other",
      success: $("#success").value,
      safety: $$("#safety-check input:checked").map((c) => c.value)
    };
  }

  // ---------- render plan ----------
  function codeBlock(label, text, key, extraCls) {
    return `<div class="block"><div class="block-h"><span class="label">${esc(label)}</span><button type="button" class="copy" data-copy="${esc(key)}">Copy</button></div><pre class="${extraCls || ""}">${esc(text)}</pre></div>`;
  }

  const lv = (k) => !window.OrkrLevels || window.OrkrLevels.has(k);
  function platPicker(a) {
    const P = S.platformOf(plan, a), list = plan.goal.platforms || [P];
    const fit = S.PLATFORM_FIT[P] ? S.PLATFORM_FIT[P].why : "";
    return `<div class="plat-row"><span class="plat-tag p-${P}">${esc(S.PLATFORMS[P].label)}</span>${list.length > 1 && !a.platform_custom ? `<span class="d">${esc(fit)}</span>` : ""}
      ${list.length > 1 ? `<label class="sr-wrap"><span class="sr">Run ${esc(a.role)} on</span><select class="plat-mini" data-plat-agent="${a.id}">${list.map((k) => `<option value="${k}" ${k === P ? "selected" : ""}>${esc(S.PLATFORMS[k].label)}</option>`).join("")}</select></label>` : ""}</div>`;
  }
  function agentCard(a, i) {
    const P = S.platformOf(plan, a);
    if (editing === a.id) return editCard(a, i);
    const routines = a.suggested_routines.map((r, j) => `
      <div class="routine">
        <div class="row-between"><div><b>${esc(r.name)}</b><div class="meta">${esc(r.cadence)} · ${esc(r.trigger_type === "event" ? "when something happens" : r.trigger_type === "manual" ? "when you ask" : "scheduled")}</div></div>
        <button type="button" class="copy" data-copy="routine:${a.id}:${j}">Copy</button></div>
        <p>${esc(r.prompt_template)}</p>
      </div>`).join("");
    const conns = a.required_connections.filter((c) => c.id !== "web" || a.role_id === "researcher" || a.role_id === "monitor")
      .map((c) => `<span class="${c.have ? "have" : ""}">${esc(c.label)}${c.have ? " · you have this" : " · optional"}</span>`).join("");
    return `
    <article class="card agent ${a.status === "accepted" ? "accepted" : ""}" data-id="${a.id}">
      <div class="row-between"><h3><span class="order">${i + 1}</span>${esc(a.role)}${a.draft ? ` <span class="pending-tag">Pending</span>` : ""}</h3><span class="badge status">${a.status === "accepted" ? "Accepted" : a.kind === "visibility" ? "Keeps you informed" : "Does the work"}</span></div>
      ${platPicker(a)}
      <p class="purpose">${esc(a.purpose)}</p>
      ${a.why.length ? `<p class="why"><b>Why:</b> ${esc(cap(a.why.slice(0, 3).join("; ")))}.</p>` : ""}
      ${codeBlock("Starter prompt", S.fullStarter(a, P), "starter:" + a.id)}
      <div class="block"><span class="label">${esc(cap(S.PLATFORMS[P].routineWord))}s</span>${routines}</div>
      ${conns ? `<div class="block"><span class="label">What to connect</span><div class="conn" style="margin-top:6px">${conns}</div></div>` : ""}
      ${codeBlock("First task", a.first_task, "first:" + a.id, "short")}
      ${S.AGENT_SAFETY[a.role_id] ? `<p class="agent-safe"><b>Safety tip:</b> ${esc(S.AGENT_SAFETY[a.role_id])}</p>` : ""}
      ${a.notes ? `<p class="why" style="margin-top:10px"><b>Your notes:</b> ${esc(a.notes)}</p>` : ""}
      ${U().agentExtras(plan, a)}
      <div class="actions">
        <button type="button" class="${a.status === "accepted" ? "ghost" : "primary"}" data-act="accept" data-id="${a.id}">${a.status === "accepted" ? "Undo accept" : "Accept"}</button>
        <button type="button" class="ghost" data-agent="${a.id}" data-lock="team">Details</button>
        <button type="button" class="ghost" data-act="tweak" data-id="${a.id}">Tweak</button>
        <button type="button" class="ghost danger" data-act="remove" data-id="${a.id}">Remove</button>
      </div>
    </article>`;
  }

  function editCard(a, i) {
    const P = S.platformOf(plan, a);
    const routines = a.suggested_routines.map((r, j) => `
      <label>${esc(cap(S.PLATFORMS[P].routineWord))} ${j + 1} name</label><input type="text" data-f="rname" data-j="${j}" value="${esc(r.name)}">
      <label>When</label><input type="text" data-f="rcad" data-j="${j}" value="${esc(r.cadence)}">
      <label>Prompt</label><textarea rows="3" data-f="rprompt" data-j="${j}">${esc(r.prompt_template)}</textarea>`).join("");
    return `
    <article class="card agent edit" data-id="${a.id}">
      <div class="row-between"><h3><span class="order">${i + 1}</span>Tweak agent</h3></div>
      <label>Name</label><input type="text" data-f="role" value="${esc(a.role)}">
      <label>Purpose</label><textarea rows="2" data-f="purpose">${esc(a.purpose)}</textarea>
      <label>Starter prompt</label><textarea rows="12" data-f="starter">${esc(S.fullStarter(a, P))}</textarea>
      ${routines}
      <label>First task</label><textarea rows="3" data-f="first">${esc(a.first_task)}</textarea>
      <label>Notes for yourself</label><input type="text" data-f="notes" value="${esc(a.notes)}" placeholder="Optional">
      <div class="actions">
        <button type="button" class="primary" data-act="save-tweak" data-id="${a.id}">Save changes</button>
        <button type="button" class="ghost" data-act="cancel-tweak" data-id="${a.id}">Cancel</button>
      </div>
    </article>`;
  }

  // Progressive disclosure: lead with the core agents; the rest wait under "Add when ready".
  function agentsHtml() {
    if (!plan.agents.length) return `<div class="card"><p>No agents left. Add one below or start a new goal.</p></div>`;
    const core = S.coreCount(plan), G = window.OrkrOps.guide(plan);
    const isLater = (a, i) => i >= core && !a.user_added;
    const now = plan.agents.map((a, i) => (isLater(a, i) ? "" : agentCard(a, i))).join("");
    const later = plan.agents.map((a, i) => (isLater(a, i) ? agentCard(a, i) : "")).join("");
    if (!later) return now;
    const n = plan.agents.filter(isLater).length;
    return now + `
      <details class="later-group" id="later" ${G.coreDone ? "open" : ""}>
        <summary><span><b>Add when ready</b> <span class="sub">${n} more ${n === 1 ? "agent" : "agents"}</span></span><span class="d">${G.coreDone ? "Your core agents are set up. Add these one at a time." : `Set up your first ${core} first. These can wait.`}</span></summary>
        ${later}
      </details>`;
  }

  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

  function renderPlan() {
    S.ensurePlatforms(plan);
    const g = plan.goal, P = S.platformOf(plan), PL = S.PLATFORMS[P];
    const starter = !lv("team"), later = Math.max(0, plan.agents.length - 1);
    const addable = S.addableRoles(plan);
    const trip = !!plan.trip, TU = window.OrkrTripsUI;
    const phases = S.phasesFor(plan);
    const steps = S.startHere(plan);
    const accepted = plan.agents.filter((a) => a.status === "accepted").length;

    const planTitle = trip ? "Your trip" : starter ? "Your first goal" : "Your plan";
    $("#output").innerHTML = `
      <header class="o-pagehead"><h1 class="o-large" id="plan-title">${planTitle}</h1></header>
      ${plan.example ? `<div class="example-banner" role="note"><span><b>Example project</b> · sample data, not live</span><button type="button" class="ghost small" data-act="make-mine">Make this mine</button></div>` : ""}
      <div class="plan-head"><span class="label">${planTitle}</span><h2>${esc(g.statement)}</h2>
        <p class="plan-plats">${(g.platforms || [P]).map((k) => `<span class="plat-tag p-${k}">${esc(S.PLATFORMS[k].label)}</span>`).join("")}</p></div>
      ${trip ? TU.summaryHtml(plan) : ""}
      ${U().flowHtml(plan)}
      ${U().guidedHtml(plan)}
      ${window.OrkrTeamsUI ? window.OrkrTeamsUI.timelineHtml(plan) : ""}
      ${trip ? TU.checklistHtml(plan) + TU.savingsHtml(plan) : ""}
      ${window.OrkrTeamsUI ? window.OrkrTeamsUI.trackerHtml(plan) : ""}
      ${trip ? "" : `<section class="card summary" data-lock="team">
        <h2 class="sec-h">Summary</h2>
        <div class="block" style="margin-top:0"><span class="label">Platforms</span>
          <div class="chips toggle plat-toggles" role="group" aria-label="Platforms for this plan">${(S.PICKER_ORDER || S.PLATFORM_ORDER).map((k) => `<button type="button" class="chip" data-plat-toggle="${k}" aria-pressed="${(g.platforms || [P]).includes(k)}">${esc(S.PLATFORMS[k].label)}</button>`).join("")}</div></div>
        <dl>
          <dt>Time frame</dt><dd>${esc(S.HORIZON[g.horizon].label)}</dd>
          <dt>Daily time</dt><dd>${esc(S.CAPACITY[g.capacity].label)}, ${esc(S.CAPACITY[g.capacity].text)}</dd>
          <dt>Success</dt><dd>${g.success_criteria ? esc(g.success_criteria) : "Not set yet. Your first agent will help you define it."}</dd>
          ${g.work_types.length ? `<dt>Work</dt><dd>${esc(g.work_types.map((k) => S.WORK[k]).join(", "))}${g.inferred_work_types.length ? " (picked from your goal)" : ""}</dd>` : ""}
        </dl>
        <div class="block"><span class="label">Workstreams</span><ul class="streams">${plan.workstreams.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></div>
      </section>`}

      <div class="toolbar" data-lock="team">
        <button type="button" class="ghost" data-pj="bots-save">Save project bots</button>
        <button type="button" class="ghost" data-act="export-md">Export as Markdown</button>
        <button type="button" class="ghost" data-act="copy-md">Copy all</button>
        <button type="button" class="ghost" data-act="new">${trip ? "New goal or trip" : "New goal"}</button>
        <label class="check inc-notes"><input type="checkbox" id="inc-notes" ${includeNotes ? "checked" : ""}> Include linked notes in export</label>
      </div>

      ${U().rosterHtml(plan)}
      ${window.OrkrProjectsUI ? window.OrkrProjectsUI.html(plan) : ""}
      ${U().pulseCardHtml(plan)}
      ${trip || (plan.team && plan.team.tracker) ? "" : U().progressHtml(plan)}
      ${F().safetyCard(plan)}

      <h2 class="list-h">${starter ? "Your first agent" : trip ? "Your trip team" : "Your agents"} ${starter ? "" : `<span class="sub">${plan.agents.length} in setup order${accepted ? `, ${accepted} accepted` : ""}</span>`}</h2>
      ${agentsHtml()}
      ${starter && later ? `<section class="card teaser"><span class="lv-ico" aria-hidden="true">🔒</span><div><b>${later} more ${later === 1 ? "agent is" : "agents are"} ready</b><span class="d">Set up this one first. Save your goal to unlock the rest.</span></div></section>` : ""}
      ${plan.agents.length > 5 && !trip ? `<p class="hint" data-lock="team">More than 5 agents is a lot to keep up with. Consider removing one.</p>` : ""}

      <section class="card add-card" data-lock="team">
        <h2 class="sec-h">Add or bring back an agent</h2>
        ${removed.length ? `<p class="removed">Removed: ${removed.map((a) => `<button type="button" class="chip" data-act="restore" data-id="${a.id}">Bring back ${esc(a.role)}</button>`).join(" ")}</p>` : ""}
        ${addable.length ? `<div class="add-row"><select id="add-role" aria-label="Agent to add">${addable.map((r) => `<option value="${r}">${esc(S.roleLabel(plan, r))}</option>`).join("")}</select><button type="button" class="ghost" data-act="add">Add</button></div>` : `<p class="removed">Every role is already in your plan.</p>`}
      </section>

      <section class="card start-card" data-lock="team">
        <h2 class="sec-h">Start here</h2>
        <details class="more"><summary>How setup works in ${esc(S.platformsLabel(plan))}</summary>${(g.platforms || [P]).map((k) => `<p class="hint-muted">${esc(S.PLATFORMS[k].intro)}</p>`).join("")}</details>
        <ol class="steps">${steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
      </section>

      ${U().weekHtml(plan)}
      ${U().sleepHtml(plan)}
      ${trip ? TU.milestonesHtml(plan) : ""}
      ${F().planRemindersCard(plan)}
      ${F().planNotesCard(plan)}

      <section class="card soon" data-lock="weekly">
        <span class="soon-tag">Coming soon</span>
        <h2>Next phase</h2>
        <p class="hint-muted" style="margin-top:0">Your plan updates as you move through phases.</p>
        <ol class="phases">${phases.map((p, i) => `<li class="${i === 0 ? "now" : i === 1 ? "next" : ""}"><span class="n">${p.n}</span><div><b>${esc(p.name)}</b>${i === 0 ? " · now" : i === 1 ? " · next" : ""}</div></li>`).join("")}</ol>
        ${phases[1] ? `<div class="nextbox"><b>When you reach "${esc(phases[1].name)}":</b> ${esc(phases[1].changes)}</div>` : ""}
      </section>

      <section class="card soon" data-lock="weekly">
        <span class="soon-tag">Coming soon</span>
        <h2>Weekly check-in</h2>
        <p class="hint-muted" style="margin-top:0">2 minutes a week: numbers, blockers, and next steps.</p>
        <button type="button" class="ghost" data-act="open-checkin" style="width:100%;margin-top:6px">See an example (cookbook goal)</button>
      </section>

      <section class="card soon" data-lock="weekly">
        <span class="soon-tag">Coming soon</span>
        <h2>Advice feed</h2>
        <p class="hint-muted" style="margin-top:0">What to change after each check-in, with exact prompt edits.</p>
        <button type="button" class="ghost" data-act="open-advice" style="width:100%;margin-top:6px">See an example (cookbook goal)</button>
      </section>
      <div class="sticky-cta"><button type="button" class="primary big" data-act="${plan.saved ? "new" : "save-plan"}">${plan.saved ? (starter ? "Saved. Add another goal" : "Add another goal") : starter ? "Save my goal" : "Save plan"}</button></div>
    `;
    $("#output").classList.remove("hidden");
  }

  // ---------- plan actions ----------
  const find = (id) => plan.agents.find((a) => a.id === id);

  function onOutputClick(e) {
    const btn = e.target.closest("button");
    if (!btn) return;
    if (btn.dataset.f) return F().onPlanAction(btn);
    if (btn.dataset.o || btn.dataset.t) return; // handled by ops-ui.js and trips-ui.js
    if (btn.dataset.platToggle) {
      const k = btn.dataset.platToggle, cur = plan.goal.platforms || [S.platformOf(plan)];
      const next = cur.includes(k) ? cur.filter((x) => x !== k) : cur.concat(k);
      if (!next.length) return toast("Keep at least one platform");
      S.assignPlatforms(plan, S.PLATFORM_ORDER.filter((x) => next.includes(x))); persist(); renderPlan();
      return toast(`Platforms: ${S.platformsLabel(plan)}`);
    }
    if (btn.dataset.copy) {
      const [kind, id, j] = btn.dataset.copy.split(":");
      const a = find(id); if (!a) return;
      const text = kind === "starter" ? S.fullStarter(a, S.platformOf(plan, a)) : kind === "first" ? a.first_task : a.suggested_routines[+j].prompt_template;
      return copy(text, btn);
    }
    const act = btn.dataset.act, id = btn.dataset.id;
    if (!act) return;
    if (act === "accept") { const a = find(id); a.status = a.status === "accepted" ? "suggested" : "accepted"; persist(); renderPlan(); }
    else if (act === "tweak") { editing = id; renderPlan(); scrollToAgent(id); }
    else if (act === "cancel-tweak") { editing = null; renderPlan(); scrollToAgent(id); }
    else if (act === "save-tweak") { saveTweak(id); }
    else if (act === "remove") {
      const i = plan.agents.findIndex((a) => a.id === id);
      const [a] = plan.agents.splice(i, 1); removed.push(a); if (editing === id) editing = null;
      persist(); renderPlan(); toast(`Removed ${a.role}`);
    }
    else if (act === "restore") {
      const i = removed.findIndex((a) => a.id === id); const [a] = removed.splice(i, 1);
      a.user_added = true; plan.agents.push(a); sortAgents(); persist(); renderPlan(); scrollToAgent(a.id);
    }
    else if (act === "add") {
      const r = $("#add-role").value; const a = S.agentForPlan(plan, r); a.user_added = true;
      plan.agents.push(a); sortAgents(); persist(); renderPlan(); scrollToAgent(a.id); toast(`Added ${a.role}`);
    }
    else if (act === "make-mine") {
      if (window.OrkrDemo) window.OrkrDemo.makeMine(plan); else delete plan.example;
      if (window.OrkrRitualUI) window.OrkrRitualUI.makeMine(plan.id);
      persist(true); renderPlan(); toast("It's yours now. Edit anything.");
    }
    else if (act === "save-plan") {
      plan.saved = true; persist(); renderPlan(); toast("Plan saved on this device");
    }
    else if (act === "export-md") exportMd();
    else if (act === "copy-md") copy(S.toMarkdown(plan, mdOpts()), btn);
    else if (act === "new") goHome();
    else if (act === "open-checkin") openCheckin();
    else if (act === "open-advice") openCheckin("advice");
  }

  function sortAgents() { plan.agents.sort((a, b) => a.priority - b.priority); }
  function scrollToAgent(id) { const el = $(`.agent[data-id="${id}"]`); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); }

  function saveTweak(id) {
    const a = find(id), card = $(`.agent[data-id="${id}"]`);
    const v = (f) => $(`[data-f=${f}]`, card).value.trim();
    a.role = v("role") || a.role;
    a.purpose = v("purpose") || a.purpose;
    const starter = v("starter");
    if (starter !== S.fullStarter(a, S.platformOf(plan, a)).trim()) { a.starter_prompt = starter; a.starter_custom = true; }
    a.first_task = v("first") || a.first_task;
    a.notes = v("notes");
    $$("[data-f=rname]", card).forEach((el) => { a.suggested_routines[+el.dataset.j].name = el.value.trim() || a.suggested_routines[+el.dataset.j].name; });
    $$("[data-f=rcad]", card).forEach((el) => { a.suggested_routines[+el.dataset.j].cadence = el.value.trim() || a.suggested_routines[+el.dataset.j].cadence; });
    $$("[data-f=rprompt]", card).forEach((el) => { a.suggested_routines[+el.dataset.j].prompt_template = el.value.trim() || a.suggested_routines[+el.dataset.j].prompt_template; });
    editing = null; persist(); renderPlan(); scrollToAgent(id); toast("Changes saved");
  }

  // Notes are added only when the box is ticked. The vault is never read here.
  function mdOpts() { return { notes: includeNotes ? F().linkedNotes(plan.id) : [] }; }
  function exportMd() {
    const md = S.toMarkdown(plan, mdOpts());
    const slug = plan.goal.statement.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "plan";
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = `ORKr-${slug}.md`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast("Markdown file ready");
  }

  // ---------- saved plans ----------
  function renderSaved() {
    const list = loadAll();
    if (U()) { $("#saved-list").innerHTML = U().savedHtml(list); return; }
    $("#saved-list").innerHTML = list.length ? list.map((p) => `
      <li><div><div class="t">${esc(p.goal.statement)}</div><div class="d">${p.agents.length} agents · ${esc(S.platformsLabel(S.ensurePlatforms(p)))} · saved ${esc(new Date(p.updated_at).toLocaleDateString())}</div></div>
      <div class="row"><button type="button" class="ghost small" data-open="${p.id}">Open</button><button type="button" class="ghost small danger" data-del="${p.id}">Delete</button></div></li>`).join("")
      : `<li><span class="d">No saved plans yet. Build one and tap Save plan.</span></li>`;
  }
  function onSavedClick(e) {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.open) {
      plan = loadAll().find((p) => p.id === b.dataset.open); removed = []; editing = null;
      $("#saved").classList.add("hidden"); showPlan();
    } else if (b.dataset.del) {
      if (!confirm("Delete this saved plan from this device?")) return;
      saveAll(loadAll().filter((p) => p.id !== b.dataset.del));
      if (plan && plan.id === b.dataset.del) plan.saved = false;
      renderSaved(); refreshCount(); if (plan) renderPlan();
    }
  }

  function showPlan() {
    S.ensurePlatforms(plan);
    $("#intake").classList.add("hidden"); $("#intro").classList.add("hidden");
    if (window.OrkrTripsUI) window.OrkrTripsUI.hideSetup();
    renderPlan(); window.scrollTo(0, 0);
  }

  // ---------- weekly check-in mock (cookbook demo, coming soon) ----------
  const demo = {
    goal: "Write and self-publish an 80-recipe family cookbook",
    week: 7, weeks: 16,
    m: [
      { k: "drafted", label: "Recipes drafted", n: 52, of: 80, expected: 49 },
      { k: "tested", label: "Recipes tested", n: 31, of: 80, expected: 45, pace: 7, dueDays: 17 },
      { k: "photographed", label: "Recipes photographed", n: 0, of: 80, expected: 0, startsWeek: 9 },
      { k: "layout", label: "Layout chapters done", n: 0, of: 8, expected: 0, startsWeek: 11 },
      { k: "launch", label: "Launch tasks done", n: 0, of: 6, expected: 0, startsWeek: 14 }
    ],
    bots: ["Recipe Writer", "Recipe Tester", "Photo Planner", "Cookbook Coordinator"],
    stuck: ["Ingredient costs", "Not enough time to cook", "Waiting on tasters", "Photo setup", "Something else"],
    rating: { "Photo Planner": 2 }, stuckSel: [], view: "checkin"
  };

  function boardHtml() {
    const lines = demo.m.map((m) => {
      const pct = Math.round((m.n / m.of) * 100);
      let status = "", behind = false;
      if (m.n === 0 && m.startsWeek && demo.week < m.startsWeek) status = `Not started. Starts week ${m.startsWeek}`;
      else if (m.n === 0) status = "Not started";
      if (m.pace && m.expected > m.n) { const wk = Math.round((m.expected - m.n) / m.pace); if (wk >= 1) { behind = true; status = `${wk} week${wk > 1 ? "s" : ""} behind`; } }
      return `<div class="ms"><div class="row-between"><b>${esc(m.label)}</b><span>${m.n} of ${m.of}</span></div>
        <div class="bar ${behind ? "behind" : ""}"><i style="width:${pct}%"></i></div>${status ? `<div class="flag${behind ? " behind" : ""}">${esc(status)}</div>` : ""}</div>`;
    }).join("");
    const t = demo.m[1]; const left = t.of - t.n; const perDay = Math.ceil(left / t.dueDays);
    const d = demo.m[0];
    const summary = `${d.n} of ${d.of} drafted, ${t.n} tested, photos ${demo.m[2].n ? demo.m[2].n + " done" : "not started"}` +
      (Math.round((t.expected - t.n) / t.pace) >= 1 ? `, ${Math.round((t.expected - t.n) / t.pace)} week${Math.round((t.expected - t.n) / t.pace) > 1 ? "s" : ""} behind on testing` : ", testing on track");
    return { lines, summary, next: `This week: give your Recipe Tester bot ${perDay} recipes a day.` };
  }

  function renderCheckin() {
    const b = boardHtml();
    $("#checkin").innerHTML = `
    <div class="wrap">
      <div class="row-between"><span class="soon-tag" style="margin:0">Coming soon · preview with sample data</span><button type="button" class="ghost small" data-ci="close">Close</button></div>
      <h1 id="ci-title" style="font-size:28px;margin:14px 0 4px">Weekly check-in</h1>
      <p class="lead" style="margin-bottom:14px">Example goal: ${esc(demo.goal)}. Week ${demo.week} of ${demo.weeks}.</p>

      <section class="card">
        <h2>Progress board</h2>
        ${b.lines}
        <div class="callout"><b>${esc(b.summary)}.</b><br>${esc(b.next)}</div>
      </section>

      <section class="card">
        <h2>Your 2-minute check-in</h2>
        <p class="hint-muted" style="margin-top:0">Tap to update this week's numbers.</p>
        ${demo.m.map((m, i) => `<div class="stepper"><span>${esc(m.label)}</span><span class="ctl"><button type="button" data-ci="dec" data-i="${i}" aria-label="Less">−</button><input type="number" inputmode="numeric" min="0" max="${m.of}" value="${m.n}" data-ci-in="${i}" aria-label="${esc(m.label)}"><button type="button" data-ci="inc" data-i="${i}" aria-label="More">+</button></span></div>`).join("")}
        <div class="block"><span class="label">Or paste a bot's weekly summary</span>
          <textarea id="ci-paste" rows="3" placeholder="Example: This week I drafted 6 recipes (58 total) and 38 recipes tested so far.">This week: 58 recipes drafted so far, 38 tested. Photos not started.</textarea>
          <button type="button" class="ghost" data-ci="parse" style="width:100%;margin-top:8px">Pull the numbers out</button>
        </div>
      </section>

      <section class="card">
        <h2>What is stuck?</h2>
        <div class="chips toggle">${demo.stuck.map((s) => `<button type="button" class="chip" data-ci="stuck" data-s="${esc(s)}" aria-pressed="${demo.stuckSel.includes(s)}">${esc(s)}</button>`).join("")}</div>
      </section>

      <section class="card">
        <h2>Rate each bot</h2>
        <p class="hint-muted" style="margin-top:0">1 means you stopped reading it. 5 means it saves you real time.</p>
        ${demo.bots.map((bot) => `<div class="botrow"><span>${esc(bot)}</span><span class="rate">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-ci="rate" data-bot="${esc(bot)}" data-n="${n}" aria-pressed="${demo.rating[bot] === n}">${n}</button>`).join("")}</span></div>`).join("")}
      </section>

      <section class="card">
        <h2>Next steps and tweaks</h2>
        <ul class="steps" style="padding-left:18px">
          <li>${esc(b.next)}</li>
          <li><b>Routine tweak:</b> Recipe Tester's "Test batch" moves from Mon, Wed, Fri to daily at 9:00 AM until testing catches up.</li>
          <li><b>Prompt tweak:</b> add to Recipe Writer: "Group drafts by shared ingredients so testing days use one shopping trip."</li>
          ${demo.stuckSel.length ? `<li><b>Stuck on ${esc(demo.stuckSel.join(", ").toLowerCase())}:</b> your Coordinator will suggest one fix for each in Monday's digest.</li>` : ""}
          ${Object.entries(demo.rating).filter(([, n]) => n <= 2).map(([bot]) => `<li><b>${esc(bot)}</b> is rated low. Consider pausing it or cutting its routine to once a week.</li>`).join("")}
        </ul>
        <button type="button" class="ghost" disabled style="width:100%;margin-top:10px">Link a Google Sheet or Doc to count automatically (later)</button>
        <button type="button" class="primary big" data-ci="save" style="margin-top:10px">Save check-in and see advice</button>
      </section>
      <p class="fine">Sample data only. Nothing here is saved.</p>
    </div>`;
  }

  function renderModal() { if (demo.view === "advice") renderAdvice(); else renderCheckin(); }

  // Advice is built from the check-in numbers, so it changes when the numbers change.
  function adviceItems() {
    const [d, t, ph] = demo.m;
    const items = [];
    const behindWk = Math.round((t.expected - t.n) / t.pace);
    const perDay = Math.ceil((t.of - t.n) / t.dueDays);
    if (behindWk >= 1) items.push({ type: "behind", tag: "Falling behind", when: `Week ${demo.week}`,
      title: `Testing is ${behindWk} week${behindWk > 1 ? "s" : ""} behind`,
      body: `${t.n} of ${t.of} tested. You should be near ${t.expected}. To finish testing on time, test ${perDay} recipes a day for the next ${t.dueDays} days.`,
      tweak: null });
    else items.push({ type: "win", tag: "On track", when: `Week ${demo.week}`, title: "Testing caught up", body: `${t.n} of ${t.of} tested. Keep the current pace and drop the extra test day next week.` });
    if (behindWk >= 1) items.push({ type: "routine", tag: "Routine change", when: `Week ${demo.week}`,
      title: "Recipe Tester: test daily until you catch up",
      body: `Change the "Test batch" routine from Mon, Wed, Fri to daily at 9:00 AM. Switch it back once testing is on pace.`,
      tweak: `Daily at 9:00 AM: Give me today's ${perDay} recipes to test, with a shopping list that combines all ${perDay}. After I test, log what changed in each recipe.` });
    Object.entries(demo.rating).filter(([, n]) => n <= 2).forEach(([bot, n]) => items.push({ type: "bot", tag: "Agent not helping", when: `Week ${demo.week}`,
      title: `${bot} is rated ${n} of 5`,
      body: bot === "Photo Planner" ? "Photos do not start until week 9, so its daily routine is noise right now. Pause it, or cut it to one shot-list update on Fridays." : `Pause ${bot} or cut its routine to once a week. If it still does not help, remove it.`,
      tweak: null }));
    demo.stuckSel.forEach((s) => items.push({ type: "stuck", tag: "Stuck", when: `Week ${demo.week}`, title: s, body: ({
      "Ingredient costs": "Ask the Recipe Writer to flag expensive ingredients and suggest a cheaper swap that keeps the dish.",
      "Not enough time to cook": "Batch testing: 3 recipes that share ingredients on one evening, instead of one a night.",
      "Waiting on tasters": "Give tasters a 3-question form and a 48-hour deadline. Coordinator sends the reminder drafts.",
      "Photo setup": "Photo Planner drafts a one-window, one-backdrop setup list you can reuse for every shot.",
      "Something else": "Tell ORKr what it is in one line and it will suggest which agent should take it."
    })[s] || "" }));
    items.push({ type: "prompt", tag: "Prompt change", when: `Week ${demo.week}`, title: "Recipe Writer: group drafts by ingredients",
      body: "Testing is the bottleneck, so drafts should make testing cheaper. Add this line to the Recipe Writer's starter prompt:",
      tweak: "When you draft new recipes, group them in sets of 3 that share main ingredients, so one shopping trip covers a testing day." });
    if (d.n >= d.of) items.push({ type: "phase", tag: "Phase finished", when: `Week ${demo.week}`, title: "Drafting is done",
      body: "All recipes are drafted. ORKr will switch the Recipe Writer to headnotes and intros, and move its time to testing support." });
    else if (d.n > d.expected) items.push({ type: "win", tag: "Ahead", when: `Week ${demo.week}`, title: `Drafting is ahead of plan (${d.n} vs ${d.expected})`,
      body: `At this pace drafting finishes in about ${Math.ceil((d.of - d.n) / 6)} weeks. Then the Recipe Writer moves to headnotes and intros.` });
    items.push({ type: "phase", tag: "Phase finished", when: "Week 3", title: "Recipe list locked: 80 picked",
      body: "ORKr moved the Recipe Writer from choosing recipes to drafting them, and added the Recipe Tester." });
    return items;
  }

  function renderAdvice() {
    const items = adviceItems();
    $("#checkin").innerHTML = `
    <div class="wrap">
      <div class="row-between"><span class="soon-tag" style="margin:0">Coming soon · preview with sample data</span><button type="button" class="ghost small" data-ci="close">Close</button></div>
      <h1 id="ci-title" style="font-size:28px;margin:14px 0 4px">Advice feed</h1>
      <p class="lead" style="margin-bottom:14px">Example goal: ${esc(demo.goal)}. Updated after your week ${demo.week} check-in.</p>
      <ul class="feed">${items.map((it) => `
        <li><div><span class="type ${it.type}">${esc(it.tag)}</span><span class="when">${esc(it.when)}</span></div>
          <h3>${esc(it.title)}</h3><p>${esc(it.body)}</p>
          ${it.tweak ? `<pre>${esc(it.tweak)}</pre><div class="row"><button type="button" class="copy" data-ci="copy-tweak" data-text="${esc(it.tweak)}">Copy</button><button type="button" class="ghost small" disabled>Apply to agent (later)</button></div>` : ""}
        </li>`).join("")}</ul>
      <button type="button" class="ghost" data-ci="to-checkin" style="width:100%">Back to check-in</button>
      <p class="fine">Sample data only. Change the numbers or ratings in the check-in and the advice changes.</p>
    </div>`;
  }

  function openCheckin(view) { demo.view = view || "checkin"; renderModal(); $("#checkin").classList.remove("hidden"); $("#checkin").scrollTop = 0; document.body.style.overflow = "hidden"; }
  function closeCheckin() { $("#checkin").classList.add("hidden"); document.body.style.overflow = ""; }

  function parseSummary(text) {
    const t = text.toLowerCase();
    const found = {};
    const rx = { drafted: /(\d+)\s*(?:recipes?\s*)?(?:drafted|written)|(?:drafted|written)[^\d]{0,20}(\d+)/, tested: /(\d+)\s*(?:recipes?\s*)?tested|tested[^\d]{0,20}(\d+)/, photographed: /(\d+)\s*(?:recipes?\s*)?(?:photographed|photos? (?:done|taken))|photographed[^\d]{0,20}(\d+)/ };
    // Prefer totals like "(58 total)" or "58 ... so far"
    for (const [k, r] of Object.entries(rx)) {
      const all = [...t.matchAll(new RegExp(r.source, "g"))].map((m) => +(m[1] || m[2]));
      if (all.length) found[k] = Math.max(...all);
    }
    return found;
  }

  function onCheckinClick(e) {
    const b = e.target.closest("button"); if (!b || !b.dataset.ci) return;
    const a = b.dataset.ci;
    if (a === "close") return closeCheckin();
    if (a === "inc" || a === "dec") { const m = demo.m[+b.dataset.i]; m.n = Math.max(0, Math.min(m.of, m.n + (a === "inc" ? 1 : -1))); }
    else if (a === "parse") {
      const f = parseSummary($("#ci-paste").value);
      const keys = Object.keys(f);
      keys.forEach((k) => { const m = demo.m.find((x) => x.k === k); if (m) m.n = Math.min(m.of, f[k]); });
      toast(keys.length ? `Found: ${keys.map((k) => `${f[k]} ${k}`).join(", ")}` : "No counts found in that text");
    }
    else if (a === "stuck") { const s = b.dataset.s; demo.stuckSel = demo.stuckSel.includes(s) ? demo.stuckSel.filter((x) => x !== s) : demo.stuckSel.concat(s); }
    else if (a === "rate") { demo.rating[b.dataset.bot] = +b.dataset.n; }
    else if (a === "save" || a === "to-advice") { demo.view = "advice"; renderModal(); $("#checkin").scrollTop = 0; return; }
    else if (a === "to-checkin") { demo.view = "checkin"; renderModal(); $("#checkin").scrollTop = 0; return; }
    else if (a === "copy-tweak") { return copy(b.dataset.text, b); }
    const y = $("#checkin").scrollTop; renderModal(); $("#checkin").scrollTop = y;
  }

  // ---------- wire up ----------
  function init() {
    migrateLegacy(); buildChips(); refreshCount(); platformNote();
    $("#work").addEventListener("click", (e) => {
      const b = e.target.closest(".chip"); if (!b || b.disabled) return;
      b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") === "true" ? "false" : "true");
      $("#work-hint").classList.add("hidden"); limitWork();
    });
    $("#tools").addEventListener("click", (e) => {
      const b = e.target.closest(".chip"); if (!b) return;
      const on = b.getAttribute("aria-pressed") !== "true";
      b.setAttribute("aria-pressed", on ? "true" : "false");
      if (on && b.dataset.k === "none") setPressed("tools", ["none"]);
      else if (on) $(`#tools .chip[data-k=none]`).setAttribute("aria-pressed", "false");
    });
    $("#templates").innerHTML = S.TEMPLATES.map((t) => `<button type="button" class="chip" data-tpl="${t.id}">${esc(t.label)}</button>`).join("");
    $$("#templates .chip").forEach((b) => b.addEventListener("click", () => {
      const t = S.TEMPLATES.find((x) => x.id === b.dataset.tpl);
      $("#goal").value = t.goal; $("#success").value = t.success; $("#goal-err").classList.add("hidden");
      if (t.horizon) { $(`input[name=horizon][value=${t.horizon}]`).checked = true; horizonTouched = true; const el = $("#horizon-hint"); el.textContent = `Set to ${S.HORIZON[t.horizon].label} by the template. Change it if you like.`; el.classList.remove("hidden"); }
      $$("#templates .chip").forEach((c) => c.classList.toggle("picked", c === b));
      setPressed("work", []); limitWork(); suggestFromGoal();
    }));
    $("#goal").addEventListener("blur", suggestFromGoal);
    $$("input[name=horizon]").forEach((r) => r.addEventListener("change", () => { horizonTouched = true; $("#horizon-hint").classList.add("hidden"); }));
    $$("input[name=platform]").forEach((r) => r.addEventListener("change", () => { if (!pickedPlatforms().length) r.checked = true; platformNote(); }));

    $("#intake").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = readForm();
      if (input.goal.trim().length < 3) { $("#goal-err").classList.remove("hidden"); $("#goal").focus(); return; }
      if (!input.work.length) suggestFromGoal();
      plan = S.generatePlan(Object.assign(readForm(), { product: $("#goal").dataset.product || "" })); plan.goal.safety_checks = input.safety; plan.saved = false; removed = []; editing = null;
      showPlan();
    });

    $("#output").addEventListener("click", onOutputClick);
    $("#output").addEventListener("change", (e) => {
      if (e.target.id === "inc-notes") { includeNotes = e.target.checked; return; }
      const ag = e.target.dataset.platAgent;
      if (ag) { const a = find(ag); S.setAgentPlatform(plan, a, e.target.value); persist(); renderPlan(); toast(`${a.role} now runs on ${S.PLATFORMS[e.target.value].label}`); }
    });
    $("#checkin").addEventListener("click", onCheckinClick);
    $("#checkin").addEventListener("change", (e) => {
      const i = e.target.dataset.ciIn; if (i == null) return;
      const m = demo.m[+i]; m.n = Math.max(0, Math.min(m.of, parseInt(e.target.value, 10) || 0));
      const y = $("#checkin").scrollTop; renderModal(); $("#checkin").scrollTop = y;
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#checkin").classList.contains("hidden")) closeCheckin(); });

    $("#my-plans-btn").addEventListener("click", () => { renderSaved(); const s = $("#saved"); s.classList.toggle("hidden"); if (!s.classList.contains("hidden")) window.scrollTo(0, 0); });
    $("#close-saved").addEventListener("click", () => $("#saved").classList.add("hidden"));
    $("#saved-list").addEventListener("click", onSavedClick);
    $("#home-link").addEventListener("click", (e) => { e.preventDefault(); $("#saved").classList.add("hidden"); window.scrollTo(0, 0); });

    // Test hook: ?demo=checkin opens the coming-soon check-in.
    if (/[?&]demo=checkin/.test(location.search)) openCheckin();
    if (/[?&]plans=1\b/.test(location.search)) { renderSaved(); const s = $("#saved"); if (s) { s.classList.remove("hidden"); window.scrollTo(0, 0); } }
  }
  document.addEventListener("DOMContentLoaded", init);
  function goHome() { if (window.OrkrTripsUI) window.OrkrTripsUI.hideSetup(); plan = null; removed = []; editing = null; $("#saved").classList.add("hidden"); $("#output").classList.add("hidden"); $("#intake").classList.remove("hidden"); $("#intro").classList.remove("hidden"); window.scrollTo(0, 0); }
  function openPlan(p) { plan = p; removed = []; editing = null; $("#saved").classList.add("hidden"); showPlan(); }
  window.OrkrApp = { get plan() { return plan; }, parseSummary, toast, hideToast, copy, persist, renderPlan, savedPlans: loadAll, saveAll: (l) => { saveAll(l); refreshCount(); }, openPlan, goHome, refreshSaved: () => { renderSaved(); refreshCount(); } };
})();
