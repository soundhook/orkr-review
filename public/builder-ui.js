/* ORKr team builder UI ("Your Team"): a home card under Today's Work, a "Team" tab, and a 👥 button on every goal.
   Steps: 1 Goal (tiles or type), 2 Pick helpers (role chips with icons), 3 Ready. */
(function () {
  "use strict";
  const B = window.OrkrBuilder, S = window.OrkrEngine || window.Spinup || window.SpinupEngine, RT = window.OrkrRitual;
  const $ = (q, el) => (el || document).querySelector(q);
  const esc = (x) => String(x == null ? "" : x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const A = () => window.OrkrApp;
  const icon = (id, z, cls) => (window.OrkrProjectsUI ? window.OrkrProjectsUI.orkIcon(id, z, cls) : "");
  const I = (n, z, l) => (window.OrkrIcons ? window.OrkrIcons.svg(n, z, l) : "");
  const ui = { dep: {}, area: null, src: { kind: "text", id: null }, text: "", platform: B.ANY, sug: null, picked: null, open: null, done: null, err: "", active: false };
  const plans = () => (A() ? A().savedPlans().filter((p) => p && !p.archived && Array.isArray(p.agents)) : []);
  const rstate = () => RT.load(localStorage.getItem(RT.KEY));
  const PALETTE = ["#1f2a44", "#0f766e", "#15803d", "#1d4ed8", "#93c5fd", "#5eead4"];
  const step = () => (ui.done ? 3 : ui.sug ? 2 : 1);

  function stepsHtml() {
    const n = step();
    return `<ol class="bd-steps" aria-label="Step ${n} of 3">${["Goal", "Pick helpers", "Ready"].map((l, i) => `<li class="${i + 1 < n ? "done" : i + 1 === n ? "now" : ""}"><span>${i + 1 < n ? "✓" : i + 1}</span>${l}</li>`).join("")}</ol>`;
  }
  function step1() {
    const rs = rstate(), goals = RT.active(rs).slice(0, 5), ps = plans().filter((p) => !goals.some((g) => g.plan_id === p.id)).slice(0, 3);
    const chip = (kind, id, label, emo) => `<button type="button" class="chip bd-src${ui.src.kind === kind && ui.src.id === id ? " on" : ""}" data-bd="src" data-kind="${kind}" data-id="${esc(id)}" aria-pressed="${ui.src.kind === kind && ui.src.id === id}"><span aria-hidden="true">${emo}</span> ${esc(label)}</button>`;
    return `
      <div class="tiles-g bd-tiles" role="group" aria-label="Pick a goal">${RT.AREAS.map((t) => `<button type="button" class="tile-g${ui.area === t.k ? " on" : ""}" data-bd="tile" data-k="${t.k}" aria-pressed="${ui.area === t.k}"><span class="t-e" aria-hidden="true">${t.e}</span>${esc(t.l)}</button>`).join("")}</div>
      <input type="text" class="o-input" id="bd-text" maxlength="160" aria-label="Your goal" placeholder="Your goal" value="${esc(ui.text)}">
      ${goals.length || ps.length ? `<div class="bd-pick"><span class="label sm">Your goals</span><div class="chips">${goals.map((g) => chip("goal", g.id, RT.projectName({ goal: { statement: g.text } }) || g.text, RT.areaFor(g.text).e)).join("")}${ps.map((p) => chip("plan", p.id, RT.projectName(p), "📁")).join("")}</div></div>` : ""}
      <div class="bd-pick"><span class="label sm">Works in</span><div class="chips bd-plat" role="group" aria-label="Works in">${[[B.ANY, "Any AI tool"]].concat(S.PICKER_ORDER.filter((k) => k !== "other").map((k) => [k, S.PLATFORMS[k].label])).map(([k, l]) => `<button type="button" class="chip${ui.platform === k ? " on" : ""}" data-bd="plat" data-k="${k}" aria-pressed="${ui.platform === k}">${esc(l)}</button>`).join("")}</div></div>
      ${ui.err ? `<p class="bd-err" role="alert">${esc(ui.err)}</p>` : ""}
      <button type="button" class="primary big bd-go" data-bd="suggest">Suggest my team →</button>
      <button type="button" class="linkish small" data-full-setup>Full plan setup</button>`;
  }
  function agentCard(a) {
    const on = ui.picked.has(a.role_id), open = ui.open === a.role_id;
    return `<article class="bd-agent${on ? " on" : ""}" data-role="${esc(a.role_id)}">
      <button type="button" class="bd-role" data-bd="toggle" data-r="${esc(a.role_id)}" aria-pressed="${on}" aria-label="${on ? "On your team" : "Skip"}: ${esc(a.role)}">
        <span class="bd-ic" aria-hidden="true">${esc(a.icon || B.iconFor(a.role))}</span>
        <span class="bd-a-main"><h3>${esc(a.role)}</h3><span class="bd-why">${esc(a.why)}</span></span>
        <span class="bd-tick">${icon(on ? "done" : "todo", 26, on && ui.pop === a.role_id ? "pop" : "")}</span>
      </button>
      <div class="bd-a-acts"><span class="bd-first">▶ ${esc(a.first_task)}</span><span class="soon" title="Phase 2: agents connect to ORKr and status syncs. Not built yet.">🔌 Connect · coming soon</span>
        <span class="row"><button type="button" class="ghost small" data-bd="copy" data-r="${esc(a.role_id)}">Copy setup</button>
        <button type="button" class="linkish small" data-bd="prompt" data-r="${esc(a.role_id)}" aria-expanded="${open}">${open ? "Hide" : "See"} setup</button></span></div>
      ${open ? `<div class="bd-prompt">${ui.sug.platform !== B.ANY ? `<ol class="bd-setup">${a.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>` : `<p class="d small">Paste into any AI tool.</p>`}<pre>${esc(deep(a))}</pre></div>` : ""}
    </article>`;
  }
  const deep = (a) => B.deepPrompt(S, a, ui.sug.source.text, ui.sug.platform, ui.sug.agents.filter((x) => ui.picked.has(x.role_id)));
  // Visual team map: who finds, plans, does and tracks, and how work hands off.
  function mapHtml(agents) {
    const nodes = B.teamMap(agents); if (!nodes.length) return "";
    return `<ol class="tmap" aria-label="Team map">${nodes.map((n) => `<li class="tm-n tm-${n.kind}"><span class="tm-ic" aria-hidden="true">${esc(n.icon)}</span><span class="tm-t"><b>${esc(n.role)}</b><small>${esc(n.does)}</small></span>${n.to ? `<span class="tm-to">↓ ${esc(n.gives)}</span>` : ""}</li>`).join("")}</ol>`;
  }
  function step2() {
    const s = ui.sug, n = s.agents.filter((a) => ui.picked.has(a.role_id)).length, before = RT.fleet(plans(), S).length;
    if (!s.agents.length) return `<p class="d">Your team already covers <b>${esc(s.source.text)}</b></p>
      <button type="button" class="ghost" data-bd="reset">Another goal</button>`;
    return `<p class="bd-for">${esc(RT.areaFor(s.source.text).e)} <b>${esc(s.source.text)}</b> <span class="d small">· ${esc(s.platform_label)}</span></p>
      <details class="tmap-d o-disclosure" open><summary>Team map</summary>${mapHtml(s.agents.filter((a) => ui.picked.has(a.role_id)))}</details>
      <div class="bd-agents">${s.agents.map(agentCard).join("")}</div>
      <p class="bd-xp" aria-live="polite">Team <b>${before}</b> → <b>${before + n}</b></p>
      <button type="button" class="primary big" data-bd="add" ${n ? "" : "disabled"}>${n ? `Add ${n} to my team` : "Pick at least one"}</button>
      <div class="row bd-low"><button type="button" class="linkish small" data-bd="copy-all">Copy all</button><button type="button" class="linkish small" data-bd="reset">Start over</button></div>`;
  }
  function step3() {
    const d = ui.done, plat = ui.dep.plat || (d.added[0] && d.added[0].platform !== "other" ? d.added[0].platform : "other"), goal = d.goal ? d.goal.text : (d.plan && d.plan.goal ? d.plan.goal.statement : "");
    const steps = (a) => B.deploySteps(S, plat, a), all = d.added.reduce((n, a) => n + steps(a).length, 0), done = Object.keys(ui.dep.ck || {}).filter((k) => ui.dep.ck[k] && k.startsWith(plat + ":")).length;
    return `<div class="bd-win">${icon("done", 40, "pop")}<div><h3>+${d.added.length} on your team</h3>
      <p class="d small">${d.goal ? `${d.subs.length ? `${d.subs.length} first ${d.subs.length === 1 ? "task" : "tasks"} in Today's Work` : "Linked to your goal"}` : "Saved as a project · 5 goals max"} · Team of ${d.fleetSize}</p></div></div>
      ${mapHtml(d.added)}
      <div class="deploy" id="bd-deploy"><div class="o-sec-head"><h3 class="o-title3">Deploy</h3><span class="sec-note">${done}/${all}</span></div>
        <div class="chips bd-plat" role="group" aria-label="Deploy to">${Object.entries(B.DEPLOY).map(([k, l]) => `<button type="button" class="chip${plat === k ? " on" : ""}" data-bd="dep-plat" data-k="${k}" aria-pressed="${plat === k}">${esc(l)}</button>`).join("")}</div>
        ${d.added.map((a) => `<div class="dep-a"><b>${esc(B.iconFor(a.role))} ${esc(a.role)}</b><span class="soon">🔌 Connect · coming soon</span>
          <ul class="dep-list">${steps(a).map((t, i) => { const key = `${plat}:${a.id}:${i}`, on = !!(ui.dep.ck || {})[key]; return `<li class="${on ? "on" : ""}"><button type="button" class="st-box" data-bd="dep-ck" data-key="${esc(key)}" aria-pressed="${on}" aria-label="${esc(t)}">${on ? "✓" : ""}</button><span>${esc(t)}</span>${i === 1 ? `<button type="button" class="ghost small" data-bd="dep-copy" data-id="${esc(a.id)}">Copy setup</button>` : i === 2 ? `<button type="button" class="ghost small" data-bd="dep-first" data-id="${esc(a.id)}">Copy task</button>` : ""}</li>`; }).join("")}</ul></div>`).join("")}
        <p class="calm">Copy and paste · no live connection yet</p>
      </div>
      ${d.goal ? `<button type="button" class="primary big" data-bd="see" data-g="${esc(d.goal.id)}">See Today's Work →</button>` : ""}
      <button type="button" class="ghost" data-bd="reset">Another goal</button>`;
  }
  function mcpSoonHtml() {
    return `<div class="o-soon-conn" role="note">
      <div class="o-soon-conn-text"><span class="o-soon-conn-name">InstaClaw MCP</span><span class="o-soon-conn-note">A connection to ORKr is not available yet.</span></div>
      <span class="o-soon-pill">Coming soon</span>
    </div>`;
  }
  function render() {
    const host = $("#builder"); if (!host) return;
    // Under Today's Work. Hidden on a brand-new day until you have a goal or open it.
    const rs = rstate(), any = ui.active || step() > 1 || RT.active(rs).length > 0 || RT.fleet(plans(), S).length > 0;
    const show = $("#output").classList.contains("hidden") && !document.body.classList.contains("first-run") && any;
    host.classList.toggle("bd-hidden", !show); if (!show) return;
    const n = step();
    host.innerHTML = `<div class="bd-head"><span class="bd-hi" aria-hidden="true">${I("users", 22)}</span><div><h2 class="sec-h" id="bd-h">${n === 3 ? "Team ready" : "Your Team"}</h2><p class="bd-tag">${esc(RT.TAGLINE)}</p></div></div>
      ${stepsHtml()}
      ${mcpSoonHtml()}
      ${n === 1 ? step1() : n === 2 ? step2() : step3()}
      <p class="calm">Helpers suggest · You decide and book</p>`;
  }
  function start(src) {
    ui.src = src; ui.sug = null; ui.done = null; ui.err = ""; ui.open = null;
    if (src.kind === "goal") { const g = RT.findGoal(rstate(), src.id); ui.text = g ? g.text : ""; }
    else if (src.kind === "plan") { const p = plans().find((x) => x.id === src.id); ui.text = p ? p.goal.statement : ""; }
  }
  function suggest() {
    const t = $("#bd-text") ? $("#bd-text").value.trim() : ui.text;
    if (ui.src.kind !== "text" && t !== ui.text) ui.src = { kind: "text", id: null };
    ui.text = t;
    try { ui.area = ui.area || null; ui.sug = B.suggest(S, Object.assign({}, ui.src, { text: t, platform: ui.platform }), plans(), rstate()); }
    catch (e) { ui.err = "Pick or type a goal"; return render(); }
    ui.err = ""; ui.picked = new Set(ui.sug.agents.map((a) => a.role_id)); ui.open = null; render();
  }
  function add() {
    const rs = rstate();
    const res = B.addToFleet(S, RT, ui.sug, Array.from(ui.picked), plans(), rs);
    A().saveAll(res.plans); localStorage.setItem(RT.KEY, JSON.stringify(rs));
    if (window.OrkrRitualUI) window.OrkrRitualUI.reload();
    if (window.OrkrLevels && window.OrkrLevels.evaluate) window.OrkrLevels.evaluate();
    ui.done = res; ui.dep = {}; ui.sug = null; render();
    if (window.OrkrTripsUI && window.OrkrTripsUI.celebrate) window.OrkrTripsUI.celebrate(`+${res.added.length} on your team!`, res.goal ? "First tasks are in Today's Work" : "Saved as a project", PALETTE);
  }
  function open(src) {
    ui.active = true;
    if (A()) A().goHome();
    if (window.OrkrRitualUI && window.OrkrRitualUI.setView) window.OrkrRitualUI.setView("goals");
    if (src) start(src);
    render(); const h = $("#builder"); if (h) h.scrollIntoView({ block: "start" });
  }
  document.addEventListener("DOMContentLoaded", () => {
    if (!$("#builder")) $("#saved").insertAdjacentHTML("afterend", `<section id="builder" class="card builder-card" aria-labelledby="bd-h"></section>`);
    const host = $("#builder");
    host.addEventListener("click", (e) => {
      const b = e.target.closest("[data-bd]"); if (!b) return;
      const k = b.dataset.bd, find = (r) => ui.sug && ui.sug.agents.find((a) => a.role_id === r);
      if (k === "src") { const same = ui.src.kind === b.dataset.kind && ui.src.id === b.dataset.id; start(same ? { kind: "text", id: null } : { kind: b.dataset.kind, id: b.dataset.id }); if (same) ui.text = ""; return render(); }
      if (k === "plat") { if ($("#bd-text")) ui.text = $("#bd-text").value; ui.platform = b.dataset.k; return render(); }
      if (k === "tile") { const t = RT.AREAS.find((x) => x.k === b.dataset.k); ui.area = t.k; ui.src = { kind: "text", id: null }; ui.text = t.t; render(); const i = $("#bd-text"); if (i) { i.focus(); i.select(); } return; }
      if (k === "suggest") return suggest();
      if (k === "toggle") { const r = b.dataset.r; if (ui.picked.has(r)) { ui.picked.delete(r); ui.pop = null; } else { ui.picked.add(r); ui.pop = r; } return render(); }
      if (k === "prompt") { ui.open = ui.open === b.dataset.r ? null : b.dataset.r; return render(); }
      if (k === "copy") return A().copy(deep(find(b.dataset.r)), b);
      if (k === "copy-all") return A().copy(B.allPrompts(S, ui.sug), b);
      if (k === "add") return add();
      if (k === "dep-plat") { ui.dep.plat = b.dataset.k; return render(); }
      if (k === "dep-ck") { ui.dep.ck = ui.dep.ck || {}; ui.dep.ck[b.dataset.key] = !ui.dep.ck[b.dataset.key]; render(); const n = $(`[data-key="${b.dataset.key}"]`); if (n) n.focus({ preventScroll: true }); return; }
      if (k === "dep-copy" || k === "dep-first") { const a = ui.done.added.find((x) => x.id === b.dataset.id), plat = ui.dep.plat || a.platform, goal = ui.done.goal ? ui.done.goal.text : "";
        if (k === "dep-first") return A().copy(a.first_task || `Start on: ${goal}`, b);
        const full = Object.assign({}, a, { prompt: S.fullStarter(a, S.PLATFORMS[plat] ? plat : "other") });
        return A().copy(B.deepPrompt(S, full, goal, plat, ui.done.added), b); }
      if (k === "copy-added") { const a = ui.done.added.find((x) => x.id === b.dataset.id); return A().copy(S.fullStarter(a, a.platform), b); }
      if (k === "see") { const gid = b.dataset.g; ui.done = null; start({ kind: "text", id: null }); ui.text = ""; render();
        const st = window.OrkrRitualUI && window.OrkrRitualUI.state(); if (st) { document.dispatchEvent(new CustomEvent("orkr:open-goal", { detail: gid })); }
        if (window.OrkrRitualUI && window.OrkrRitualUI.setView) window.OrkrRitualUI.setView("today");
        const r = $("section#work"); if (r) r.scrollIntoView({ block: "start" }); return; }
      if (k === "reset") { start({ kind: "text", id: null }); ui.text = ""; ui.area = null; return render(); }
    });
    host.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "bd-text") { e.preventDefault(); suggest(); } });
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-bd-open]"); if (!b) return;
      e.preventDefault(); e.stopPropagation();
      if (b.dataset.g) openFor(b.dataset.g); else open(null);
    }, true);
    // Home order: goals + Today's Work first, then Your Team, then everything else. The full-plan form lives in My plans.
    setTimeout(() => {
      const main = $("#welcome") && $("#welcome").parentElement; if (!main) return;
      const rm = $("#roadmap-home"); if (rm && rm.closest("#intake")) main.insertBefore(rm, $("#intro"));
      ["#welcome", "#saved", "#ritual", "#builder", "#unlocks", "#safe-track", "#roadmap-home", "#intro", "#intake", "#output"].map((q) => $(q)).filter(Boolean).forEach((el) => main.appendChild(el));
      render();
    }, 0);
    // Learn guide links (?start=) prefill the full-plan form, so they open full setup too.
    if (/[?&](setup=full\b|start=)/.test(location.search)) document.body.classList.add("full-setup");
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-full-setup]"); if (!b) return;
      document.body.classList.add("full-setup"); if (A()) A().goHome(); const s = $("#saved"); if (s) s.classList.add("hidden");
      const g = $("#intake"); if (g) g.scrollIntoView({ block: "start" }); const i = $("#goal"); if (i) i.focus({ preventScroll: true });
      if (window.OrkrRitualUI && window.OrkrRitualUI.syncChrome) window.OrkrRitualUI.syncChrome();
    });
    new MutationObserver(render).observe($("#output"), { attributes: true, attributeFilter: ["class"] });
    new MutationObserver(render).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    window.addEventListener("storage", render);
  });
  // From the welcome card: start with the typed goal and go straight to suggestions.
  function openWith(text) { open({ kind: "text", id: null }); ui.text = text || ""; render(); if (ui.text) suggest(); else { render(); const i = $("#bd-text"); if (i) i.focus(); } const h = $("#builder"); if (h) h.scrollIntoView({ block: "start" }); }
  // Keep goal/project chips fresh on step 1 without wiping what you're typing.
  function refresh() { if (step() !== 1) return; const i = $("#bd-text"); if (i) { if (document.activeElement === i) return; ui.text = i.value; } render(); }
  // Right after adding a goal: suggestions for that goal.
  function openFor(gid) { open({ kind: "goal", id: gid }); suggest(); const h = $("#builder"); if (h) h.scrollIntoView({ block: "start" }); }
  window.OrkrBuilderUI = { render, open, openWith, openFor, refresh, ui };
})();
