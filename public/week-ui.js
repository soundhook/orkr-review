/* ORKr planner views (rendered inside #ritual by ritual-ui.js): goal details, This Week, Today's extras,
   While you slept. Everything is self-reported and saved in this browser only. */
(function () {
  "use strict";
  const W = window.OrkrWeek, RT = window.OrkrRitual;
  const $ = (q) => document.querySelector(q);
  const esc = (x) => String(x == null ? "" : x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const wui = { pick: null, open: null, pop: null };
  let ws = W.load(localStorage.getItem(W.KEY));
  const reload = () => { ws = W.load(localStorage.getItem(W.KEY)); };
  const save = () => { try { localStorage.setItem(W.KEY, JSON.stringify(ws)); } catch (e) { /* blocked */ } };
  const R = () => window.OrkrRitualUI;
  const A = () => window.OrkrApp;
  const short = (g) => RT.projectName({ goal: { statement: g.text } }) || g.text;
  const areaOf = (g) => RT.areaByKey(W.meta(ws, g.id).area) || RT.areaByKey(g.area) || RT.areaFor(g.text);
  const I = (n, z, l) => (window.OrkrIcons ? window.OrkrIcons.svg(n, z, l) : "");
  const AV = (name, z, me) => (window.OrkrIcons ? window.OrkrIcons.avatar(name, z, me) : "");
  const iconFor = (role) => (window.OrkrBuilder ? window.OrkrBuilder.iconFor(role) : "🤖");
  const avatars = (agents, max) => agents.length ? `<span class="avs">${agents.slice(0, max || 4).map((a) => `<span class="av" title="${esc(a.role)}">${iconFor(a.role)}</span>`).join("")}${agents.length > (max || 4) ? `<span class="av more">+${agents.length - (max || 4)}</span>` : ""}</span>` : "";
  // A goal's team: agents linked to its project plus agents on its tasks.
  function teamFor(g, fl) { const ids = new Set(g.subtasks.filter((t) => t.agent_id).map((t) => t.agent_id)); return fl.filter((a) => ids.has(a.id) || (g.plan_id && a.plan_id === g.plan_id)); }

  // ---------- Goals: details ----------
  function goalDetail(g, fl) {
    const m = W.meta(ws, g.id), a = areaOf(g), habit = m.kind === "habit", pr = W.progress(ws, g), team = teamFor(g, fl);
    return `<div class="g-detail" id="gd-${g.id}">
      <div class="gd-areas" role="group" aria-label="Life area">${RT.AREAS.map((x) => `<button type="button" class="gd-a${x.k === a.k ? " on" : ""}" data-wk="area" data-g="${g.id}" data-k="${x.k}" aria-pressed="${x.k === a.k}" title="${esc(x.l)}">${x.e}</button>`).join("")}</div>
      <div class="gd-row"><label class="gd-date o-date"><span class="o-field-l">Target date</span> <span class="o-date-wrap${m.due ? " has" : ""}"><input type="date" class="o-input" data-wk-f="due" data-g="${g.id}" value="${esc(m.due)}" placeholder="Add a date" aria-label="Target date">${m.due ? "" : `<span class="o-date-ph" aria-hidden="true">Add a date</span>`}</span></label>
        <span class="sg2 o-seg" role="group" aria-label="Kind"><button type="button" class="${habit ? "" : "on"}" data-wk="kind" data-g="${g.id}" data-k="achieve" aria-pressed="${!habit}">Achieve</button><button type="button" class="${habit ? "on" : ""}" data-wk="kind" data-g="${g.id}" data-k="habit" aria-pressed="${habit}">Habit</button></span></div>
      <div class="gd-why" role="group" aria-label="Why it matters">${W.WHYS.map((w) => { const r = m.whys.indexOf(w); return `<button type="button" class="why${r >= 0 ? " on" : ""}" data-wk="why" data-g="${g.id}" data-w="${w}" aria-pressed="${r >= 0}">${r >= 0 ? `<b>${r + 1}</b>` : ""}${w}</button>`; }).join("")}</div>
      <ul class="gd-steps">${m.steps.map((s) => `<li class="${s.done ? "done" : ""}"><button type="button" class="st-box o-check${s.done ? " on" : ""}" data-wk="step" data-g="${g.id}" data-s="${s.id}" aria-pressed="${s.done}" aria-label="Step: ${esc(s.text)}">${s.done ? "✓" : ""}</button><span>${esc(s.text)}</span><button type="button" class="x o-icon-btn" data-wk="step-rm" data-g="${g.id}" data-s="${s.id}" aria-label="Remove">${I("x", 16)}</button></li>`).join("")}</ul>
      ${m.steps.length < 5 ? `<div class="g-add sm o-field-row"><input type="text" class="o-input" id="gd-step-${g.id}" maxlength="100" placeholder="Next step" aria-label="Next step"><button type="button" class="o-icon-btn o-icon-btn-fill" data-wk="step-add" data-g="${g.id}" aria-label="Add step">${I("plus", 16)}</button></div>` : ""}
      ${g.subtasks.some((t) => !t.done && t.status === "working") ? `<ul class="gd-working" aria-label="Working now">${g.subtasks.filter((t) => !t.done && t.status === "working").map((t) => { const a = fl.find((x) => x.id === t.agent_id); return `<li><span class="o-av-wrap is-working">${AV(a ? a.role : "Agent", 28)}<span class="o-av-ring" aria-hidden="true"></span></span><span><b>${esc(a ? a.role : "Agent")}</b><span class="w-work">Working${t.started_at ? ` · started ${new Date(t.started_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : ""}</span></span></li>`; }).join("")}</ul>` : ""}
      <label class="gd-reward"><span class="o-field-l">Reward</span> <input type="text" class="o-input" data-wk-f="reward" data-g="${g.id}" maxlength="80" value="${esc(m.reward)}" placeholder="When it's done" aria-label="Reward"></label>
      ${habit ? gridHtml(g, 4) : `<div class="gd-prog"><span class="g-bar big"><i style="width:${pr.pct}%"></i></span><b>${pr.pct}%</b></div>`}
      ${team.length && window.OrkrBuilder ? `<details class="gd-map tmap-d o-disclosure"><summary>Team map</summary><ol class="tmap">${window.OrkrBuilder.teamMap(team).map((n) => `<li class="tm-n tm-${n.kind}"><span class="tm-ic" aria-hidden="true">${esc(n.icon)}</span><span class="tm-t"><b>${esc(n.role)}</b><small>${esc(n.does)}</small></span>${n.to ? `<span class="tm-to">${esc(n.gives)}</span>` : ""}</li>`).join("")}</ol></details>` : ""}
      <div class="gd-team">${avatars(team, 5) || `<span class="o-caption">No team yet</span>`}<button type="button" class="o-btn o-btn-sm o-btn-primary" data-bd-open data-g="${g.id}">Build your team</button></div>
    </div>`;
  }
  function gridHtml(g, weeks) {
    const grid = W.habitGrid(ws, g.id, null, weeks), n = W.habitStreak(ws, g.id);
    return `<div class="hb"><div class="hb-grid" role="group" aria-label="Habit days">${grid.map((row) => `<div class="hb-row">${row.map((d) => `<button type="button" class="hb-d${d.on ? " on" : ""}${d.today ? " today" : ""}" data-wk="habit" data-g="${g.id}" data-k="${d.k}" ${d.future ? "disabled" : ""} aria-pressed="${d.on}" aria-label="${d.k}"></button>`).join("")}</div>`).join("")}</div><span class="hb-n">${I("flame", 14)} ${n}</span></div>`;
  }
  // Extra bits on each goal row: team avatars and habit streak / % progress.
  function goalBadge(g, fl) { const m = W.meta(ws, g.id), team = teamFor(g, fl); return { avatars: avatars(team, 3), pct: W.progress(ws, g).pct, habit: m.kind === "habit", streak: W.habitStreak(ws, g.id), area: areaOf(g) }; }

  // ---------- Big 3 (week or day) ----------
  function big3Html(scope, goals) {
    const list = scope === "week" ? W.week(ws).big3 : W.day(ws).big3, open = wui.pick === scope;
    const slots = [0, 1, 2].map((i) => { const it = list[i]; if (!it) return `<li class="b3-empty"><button type="button" data-wk="pick" data-scope="${scope}" aria-expanded="${open}"><span class="o-plus">${I("plus", 16)}</span>Add a priority</button></li>`;
      const g = goals.find((x) => x.id === it.gid), done = it.state === "done";
      return `<li class="b3-item${done ? " done" : ""}${wui.pop === it.id ? " just" : ""}"><button type="button" class="b3-box o-check${done ? " on" : ""}" data-wk="b3-done" data-id="${it.id}" aria-pressed="${done}" aria-label="Done: ${esc(it.text)}"><span class="o-check-c">${I("check", 16)}</span></button>
        <span class="b3-t">${esc(it.text)}${g ? `<small>${esc(short(g))}</small>` : ""}</span><button type="button" class="x o-icon-btn" data-wk="rm" data-id="${it.id}" aria-label="Remove ${esc(it.text)}">${I("x", 16)}</button></li>`; }).join("");
    const used = new Set(list.map((x) => x.gid)), n = list.filter((x) => x.state === "done").length;
    return `<section class="o-card big3-card" id="${scope}-big3" aria-labelledby="${scope}-b3h">
      <div class="o-sec-head"><h2 id="${scope}-b3h" class="o-title3">${scope === "week" ? "This week's Big 3" : "Big 3"}</h2><span class="sec-note o-count" aria-label="${n} of 3 done">${n}/3</span></div>
      <ol class="b3 o-list">${slots}</ol>
      ${open && list.length < 3 ? `<div class="b3-pick">${goals.length ? `<div class="chip-row o-chips">${goals.filter((g) => !used.has(g.id)).map((g) => `<button type="button" class="chip-btn" data-wk="b3-add" data-scope="${scope}" data-g="${g.id}">${esc(W.nextStep(ws, g.id) || short(g))}</button>`).join("")}</div>` : ""}
        <div class="o-field-row"><input type="text" class="o-input" id="b3-${scope}" maxlength="120" placeholder="Or type one" aria-label="Big 3 item"><button type="button" class="o-btn o-btn-sm o-btn-primary" data-wk="b3-add" data-scope="${scope}">Add</button></div></div>` : ""}
    </section>`;
  }
  // ---------- This Week ----------
  function weekHtml(goals, fl) {
    const w = W.week(ws), last = W.lastWeek(ws), habits = goals.filter((g) => W.meta(ws, g.id).kind === "habit");
    const chip = (l) => { const s = w.keep.includes(l) ? "keep" : w.change.includes(l) ? "change" : ""; return `<button type="button" class="kc ${s}" data-wk="keep" data-l="${esc(l)}" aria-label="${esc(l)}: ${s || "not set"}">${esc(l)}</button>`; };
    return `${big3Html("week", goals)}
      <section class="o-card review-card" id="week-review" aria-labelledby="wr-h">
        <div class="o-sec-head"><h2 id="wr-h" class="o-title2">Weekly review</h2></div>
        <label class="gd-reward"><span class="o-field-l">Wins</span> <input type="text" class="o-input" data-wk-f="wins" maxlength="160" value="${esc(w.wins)}" placeholder="This week" aria-label="Wins this week"></label>
        ${last && last.big3.length ? `<ul class="sliders">${last.big3.map((it) => `<li><span>${esc(it.text)}</span><input type="range" min="0" max="100" step="10" value="${it.pct || 0}" data-wk-r="pct" data-id="${it.id}" aria-label="Progress: ${esc(it.text)}"><b>${it.pct || 0}%</b></li>`).join("")}</ul>` : `<p class="o-caption">Last week's Big 3 show here.</p>`}
        <div class="chip-row kc-row" aria-label="Keep or change">${W.KEEP.map(chip).join("")}</div>
      </section>
      ${habits.length ? `<section class="o-card habit-card" id="week-habits"><div class="o-sec-head"><h2 class="o-title3">Habits</h2></div>${habits.map((g) => `<div class="hb-line"><span class="hb-name">${esc(short(g))}</span>${gridHtml(g, 1)}</div>`).join("")}</section>` : ""}
      <section class="o-card recharge-card" id="week-recharge"><div class="o-sec-head"><h2 class="o-title3">Recharge</h2><span class="o-count">Optional</span></div>
        ${Object.entries(W.RECHARGE).map(([k, c]) => `<div class="rc-line"><span class="rc-l">${esc(c.l)}</span><span class="chip-row">${c.opts.map((o) => `<button type="button" class="chip-btn${w.recharge[k] === o ? " on" : ""}" data-wk="recharge" data-c="${k}" data-o="${esc(o)}" aria-pressed="${w.recharge[k] === o}">${esc(o)}</button>`).join("")}</span></div>`).join("")}
      </section>`;
  }

  // ---------- Today extras ----------
  function sleptHtml(st, fl) {
    const on = RT.overnight(st), h = new Date().getHours();
    if (!on.all.length || !(on.back.length || h < 12)) return "";
    const agents = fl.filter((a) => on.all.some((x) => x.t.agent_id === a.id));
    const who = (x) => { const a = fl.find((y) => y.id === x.t.agent_id); return a ? a.role : "Agent"; };
    return `<section class="o-card slept-card" id="slept" aria-labelledby="slept-h">
      <div class="o-sec-head"><span class="o-badge-ic">${I("moon", 18)}</span><h2 id="slept-h" class="o-title3">While you slept</h2><span class="o-pill o-pill-info">${on.back.length} ready</span></div>
      ${on.back.length ? `<ul class="sl-list o-list">${on.back.slice(0, 4).map((x) => `<li>${AV(who(x), 32)}<span class="o-row-main"><b>${esc(x.t.text)}</b><span>${esc(who(x))} · ${esc(short(x.g))}</span></span></li>`).join("")}</ul>
        <button type="button" class="o-btn o-btn-quiet o-block" data-wk="to-work">Review in Today's Work</button>` : `<p class="o-caption">${on.open.length} out tonight${agents.length ? ` · ${agents.length} ${agents.length === 1 ? "agent" : "agents"}` : ""}.</p>`}
      <p class="o-caption">You mark what came back. Nothing runs live.</p>
    </section>`;
  }
  function otherHtml() {
    const d = W.day(ws), IC = { done: "check", delegate: "users", wait: "clock", defer: "arrow" };
    return `<section class="o-card other-card" id="other" aria-labelledby="other-h">
      <div class="o-sec-head"><h2 id="other-h" class="o-title3">Other tasks</h2>${d.other.length ? `<span class="o-count">${d.other.filter((x) => x.state === "done").length}/${d.other.length}</span>` : ""}</div>
      ${d.other.length ? `<ul class="ot o-list">${d.other.map((x) => `<li class="ot-i s-${x.state}"><span class="ot-t">${esc(x.text)}</span><span class="ot-acts" role="group" aria-label="Status: ${esc(x.text)}">${["done", "delegate", "wait", "defer"].map((s) => `<button type="button" class="o-icon-btn${x.state === s ? " on" : ""}" data-wk="st" data-id="${x.id}" data-s="${s}" aria-pressed="${x.state === s}" aria-label="${W.STATES[s].l}" title="${W.STATES[s].l}">${I(IC[s], 18)}</button>`).join("")}</span></li>`).join("")}</ul>` : ""}
      <div class="o-field-row"><input type="text" class="o-input" id="ot-new" maxlength="120" placeholder="Add a task" aria-label="Add a task"><button type="button" class="o-icon-btn o-icon-btn-fill" data-wk="ot-add" aria-label="Add task">${I("plus", 18)}</button></div>
    </section>`;
  }
  function winHtml() { return `<section class="o-card win-card" id="today-win" aria-label="Today's win"><label class="o-win">${I("trophy", 20)}<input type="text" class="o-input o-input-bare" data-wk-f="win" maxlength="160" value="${esc(W.day(ws).win)}" placeholder="Today's win" aria-label="Today's win"></label></section>`; }
  function moreDoneN(goals) { return W.teamDoneThisWeek(goals).team; }
  function moreDone(goals) { const n = W.teamDoneThisWeek(goals); return `<span class="more-done" id="more-done" title="Tasks you marked done this week">${I("up", 14)} <b>${n.team}</b> by your team this week</span>`; }

  function render() { if (R()) R().renderAll(); }
  function onClick(e) {
    const b = e.target.closest("[data-wk]"); if (!b || !b.closest("#ritual")) return;
    reload(); const k = b.dataset.wk, gid = b.dataset.g;
    if (k === "area") W.setField(ws, gid, "area", b.dataset.k);
    else if (k === "kind") W.setField(ws, gid, "kind", b.dataset.k);
    else if (k === "why") W.toggleWhy(ws, gid, b.dataset.w);
    else if (k === "step") W.toggleStep(ws, gid, b.dataset.s);
    else if (k === "step-rm") W.removeStep(ws, gid, b.dataset.s);
    else if (k === "step-add") { const i = $(`#gd-step-${gid}`); try { W.addStep(ws, gid, i ? i.value : ""); } catch (err) { if (i) i.focus(); return A().toast(err.message === "MAX_STEPS" ? "5 steps max" : "Type a step"); } }
    else if (k === "habit") { const on = W.habitToggle(ws, gid, b.dataset.k); if (on) A().toast(`Streak ${W.habitStreak(ws, gid)}`); }
    else if (k === "pick") { wui.pick = wui.pick === b.dataset.scope ? null : b.dataset.scope; return render(); }
    else if (k === "b3-add") { const sc = b.dataset.scope, g = gid && RT.findGoal(R().state(), gid), i = $(`#b3-${sc}`), text = g ? (W.nextStep(ws, g.id) || g.text) : (i ? i.value : "");
      try { const it = sc === "week" ? W.addWeekBig(ws, text, gid) : W.addDayBig(ws, text, gid); wui.pop = it.id; } catch (err) { return A().toast(err.message === "MAX_BIG" ? "3 is the point 🙂" : "Pick a goal or type one"); }
      if ((sc === "week" ? W.week(ws) : W.day(ws)).big3.length >= 3) wui.pick = null; }
    else if (k === "b3-done") { const it = W.setState(ws, b.dataset.id, "done"); wui.pop = it && it.state === "done" ? it.id : null; if (wui.pop) A().toast("Nice ✓"); }
    else if (k === "rm") W.removeItem(ws, b.dataset.id);
    else if (k === "keep") W.toggleKeep(ws, b.dataset.l);
    else if (k === "recharge") W.pickRecharge(ws, b.dataset.c, b.dataset.o);
    else if (k === "ot-add") { const i = $("#ot-new"); try { W.addOther(ws, i ? i.value : ""); } catch (err) { if (i) i.focus(); return A().toast("Type a task"); } }
    else if (k === "st") { const it = W.setState(ws, b.dataset.id, b.dataset.s); save(); render(); if (it && it.state === "delegate" && R().openAssign) R().openAssign(it.text); return; }
    else if (k === "to-work") { const w = $("section#work"); if (w) w.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
    save(); render();
    if (k === "step-add") { const i = $(`#gd-step-${gid}`); if (i) i.focus(); }
  }
  function onChange(e) {
    const el = e.target; if (!el.closest || !el.closest("#ritual")) return;
    if (el.dataset.wkF) { reload(); const f = el.dataset.wkF, gid = el.dataset.g;
      if (f === "due" || f === "reward") W.setField(ws, gid, f, el.value);
      else if (f === "wins") W.week(ws).wins = String(el.value).slice(0, 160);
      else if (f === "win") { W.day(ws).win = String(el.value).slice(0, 160); if (el.value.trim()) A().toast("Saved"); }
      save(); return; }
    if (el.dataset.wkR === "pct") { reload(); W.setPct(ws, el.dataset.id, el.value); save(); const b = el.nextElementSibling; if (b) b.textContent = `${el.value}%`; }
  }
  document.addEventListener("click", onClick);
  document.addEventListener("change", onChange);
  document.addEventListener("input", (e) => { const el = e.target; if (el.dataset && el.dataset.wkR === "pct") { const b = el.nextElementSibling; if (b) b.textContent = `${el.value}%`; } });
  window.addEventListener("storage", (ev) => { if (ev.key === W.KEY) { reload(); render(); } });
  document.addEventListener("DOMContentLoaded", () => { reload(); if (W.rollDeferred(ws)) save(); W.prune(ws); });
  window.OrkrWeekUI = { moreDoneN, goalDetail, goalBadge, big3Html, weekHtml, sleptHtml, otherHtml, winHtml, moreDone, teamFor, avatars, reload, ui: wui };
})();
