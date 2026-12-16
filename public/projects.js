/* ORKr projects: Save project bots (setup prompt + JSON + versioned snapshots), Project updates (agent progress
   report prompt, paste-back parser, manual notes), the ORKodoro Technique (step-based work sessions),
   a success dashboard (metric, milestones, streak) and a project calendar (month grid + .ics).
   Local only. Everything here is self-reported or pasted from agents. Nothing syncs live.
   Vault contents are never read or exported. Works in the browser (window.OrkrProjects) and in Node. */
(function (root) {
  "use strict";
  const DAY = 86400000;
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => new Date(d).toISOString();
  const dayKey = (d) => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const rid = (p) => `${p}-${Math.random().toString(36).slice(2, 8)}`;
  const clip = (s, n) => String(s == null ? "" : s).trim().slice(0, n);
  const MAX_SNAPSHOTS = 20, MAX_UPDATES = 200;

  function ensure(plan) {
    plan.snapshots = plan.snapshots || [];
    plan.updates = plan.updates || [];
    plan.orkodoros = plan.orkodoros || [];
    if (plan.project_notes == null) plan.project_notes = "";
    return plan;
  }
  const PLAT = (S, k) => (S && S.PLATFORMS && S.PLATFORMS[k] ? S.PLATFORMS[k].label : k);
  const platOf = (plan, a, S) => (S && S.platformOf ? S.platformOf(plan, a) : a.platform || plan.goal.platform || "grok");
  const instructions = (plan, a, S) => (S && S.fullStarter ? S.fullStarter(a, platOf(plan, a, S)) : a.starter_prompt || "");
  const statusOf = (a, O) => (O && O.status ? O.status(a) : "not_setup");

  // ---------- Save project bots ----------
  function botsData(plan, S, O, now) {
    now = now || new Date();
    return {
      app: "ORKr", kind: "project-bots", format: 1, saved_at: iso(now),
      goal: plan.goal.statement, success: plan.goal.success_criteria || "",
      platforms: (plan.goal.platforms || [plan.goal.platform || "grok"]).slice(),
      note: "Self-reported setup. Nothing here is synced live with any AI tool.",
      agents: plan.agents.map((a, i) => ({
        n: i + 1, id: a.id, role: a.role, purpose: a.purpose || "", platform: platOf(plan, a, S),
        status: statusOf(a, O), main: !!(plan.hub_main && plan.hub_main === a.id),
        instructions: instructions(plan, a, S),
        routines: (a.suggested_routines || []).map((r) => ({ name: r.name, cadence: r.cadence, prompt: r.prompt_template || "" })),
        notes: a.notes || ""
      }))
    };
  }
  function botsPrompt(plan, S, O) {
    const d = botsData(plan, S, O);
    const L = [`Set up my project team for: ${d.goal.replace(/[.\s]+$/, "")}.`];
    if (d.success) L.push(`Success looks like: ${d.success.replace(/[.\s]+$/, "")}.`);
    L.push(`It has ${d.agents.length} ${d.agents.length === 1 ? "agent" : "agents"}. Create the ones meant for this platform, using the instructions below exactly. Skip any that run somewhere else and tell me which you skipped. Draft only: never post, send, book or pay without my OK.`, "");
    d.agents.forEach((a) => {
      L.push(`=== Agent ${a.n}: ${a.role} (runs on ${PLAT(S, a.platform)})${a.main ? " [main agent]" : ""} ===`);
      if (a.purpose) L.push(`Role: ${a.purpose}`);
      L.push("Instructions:", a.instructions);
      if (a.routines.length) { L.push("Routines:"); a.routines.forEach((r) => L.push(`- ${r.name} (${r.cadence}): ${r.prompt}`)); }
      if (a.notes) L.push(`Notes from me: ${a.notes}`);
      L.push("");
    });
    L.push("When you're done, reply with a short list: which agents you created, which you skipped, and anything you need from me.");
    return L.join("\n");
  }
  function botsText(plan, S, O) {
    const d = botsData(plan, S, O);
    return `ORKr project bots\nGoal: ${d.goal}\nSaved: ${d.saved_at}\n${d.note}\n\n` + botsPrompt(plan, S, O) + "\n";
  }
  function saveSnapshot(plan, S, O, now, label) {
    ensure(plan); now = now || new Date();
    const v = (plan.snapshots.length ? plan.snapshots[plan.snapshots.length - 1].v : 0) + 1;
    const data = botsData(plan, S, O, now);
    const snap = { v, at: iso(now), label: clip(label, 60) || `Version ${v}`, agents: data.agents.length, data };
    plan.snapshots.push(snap);
    if (plan.snapshots.length > MAX_SNAPSHOTS) plan.snapshots = plan.snapshots.slice(-MAX_SNAPSHOTS);
    return snap;
  }
  // What changed between two snapshots, as short lines.
  function diffSnapshots(a, b) {
    if (!a || !b) return [];
    const by = (s) => new Map(s.data.agents.map((x) => [x.id, x]));
    const A = by(a), B = by(b), out = [];
    B.forEach((x, id) => {
      const y = A.get(id);
      if (!y) return out.push(`Added ${x.role}`);
      if (y.role !== x.role) out.push(`Renamed ${y.role} to ${x.role}`);
      if (y.platform !== x.platform) out.push(`${x.role} moved to ${x.platform}`);
      if (y.instructions !== x.instructions) out.push(`${x.role}: new instructions`);
      if (y.notes !== x.notes) out.push(`${x.role}: notes changed`);
    });
    A.forEach((y, id) => { if (!B.has(id)) out.push(`Removed ${y.role}`); });
    return out;
  }

  // ---------- Project updates ----------
  function reportPrompt(plan) {
    const g = plan.goal.statement.replace(/[.\s]+$/, "");
    const p = plan.progress, metric = p && p.target != null ? `${p.unit || "number"} (target ${p.target})` : "the key number for this goal";
    const names = plan.agents.map((a) => a.role).join(", ");
    return `Progress report for my project: ${g}.
Agents on this project: ${names}.

Using only what you actually know from our chats, routines and connected sources, reply in exactly this format so I can paste it into ORKr:
1. Metric: current ${metric}, as one number (say "unknown" if you don't have it)
2. Done: one item per line, starting with "- "
3. Agents: which ran, which haven't, and any that seem stuck
4. Blocked: one item per line, starting with "- " (or "none")
5. Next: one item per line, starting with "- "
6. Notes: one or two lines

Don't guess or invent numbers. Keep it under 180 words.`;
  }
  function numbered(text) {
    const out = {}, rx = /^\s*(?:#+\s*)?\**\s*([1-6])\s*[.)]\s*\**/gm, idx = []; let m;
    while ((m = rx.exec(text))) idx.push({ n: +m[1], start: m.index, body: m.index + m[0].length });
    idx.forEach((x, i) => { if (!(x.n in out)) out[x.n] = text.slice(x.body, i + 1 < idx.length ? idx[i + 1].start : text.length).trim(); });
    return out;
  }
  const LABELS = { done: /^(?:done|completed?)\b/i, blocked: /^(?:blocked|blockers?)\b/i, next: /^(?:next(?: steps?)?)\b/i, notes: /^(?:notes?)\b/i, metric: /^(?:metric|where i am now)\b/i };
  function stripLabel(s) { return s.replace(/^\**\s*[A-Za-z ']{2,24}\**\s*:\s*/, ""); }
  function items(body) {
    body = stripLabel(String(body || "")).trim();
    if (!body || /^(none|nothing|n\/a|-)\.?$/i.test(body)) return [];
    const lines = body.split(/\n+/).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim()).filter(Boolean);
    const list = lines.length === 1 ? lines[0].split(/;\s*/) : lines;
    return list.map((x) => clip(x.replace(/[.\s]+$/, ""), 160)).filter((x) => x && !/^(none|nothing|n\/a)$/i.test(x)).slice(0, 12);
  }
  // Reuses the "Where am I?" parser for the metric and agent runs, then reads Done / Blocked / Next / Notes.
  function parseReport(text, plan, O) {
    const t = String(text || "").replace(/\r/g, "");
    const base = O.parseCheckin(t, plan);
    const sec = numbered(t);
    // Labeled lines ("Done: ...") also work when the agent drops the numbers.
    if (!Object.keys(sec).length) {
      let cur = null; const acc = {};
      t.split("\n").forEach((line) => {
        const k = Object.keys(LABELS).find((x) => LABELS[x].test(line.trim().replace(/^\**/, "")));
        if (k) { cur = k; acc[k] = line; } else if (cur) acc[cur] += "\n" + line;
      });
      const map = { metric: 1, done: 2, blocked: 4, next: 5, notes: 6 };
      Object.keys(acc).forEach((k) => { sec[map[k]] = acc[k]; });
      if (sec[1] && base.value == null && O.firstNumber) base.value = O.firstNumber(stripLabel(sec[1]));
    }
    const r = {
      metric: base.value, unknown: base.unknown, ran: base.ran, notRan: base.notRan, stuck: base.stuck,
      done: items(sec[2]), blocked: items(sec[4]), next: items(sec[5]), notes: clip(stripLabel(sec[6] || ""), 400)
    };
    r.found = r.metric != null || r.unknown || r.done.length + r.blocked.length + r.next.length + r.ran.length + r.notRan.length + r.stuck.length > 0 || !!r.notes;
    r._checkin = base;
    return r;
  }
  function addUpdate(plan, entry, O, now) {
    ensure(plan); now = now ? new Date(now) : new Date();
    const u = {
      id: rid("u"), date: iso(now), source: entry.source || "manual",
      metric: entry.metric != null && !isNaN(+entry.metric) ? +entry.metric : null,
      done: (entry.done || []).slice(0, 12), blocked: (entry.blocked || []).slice(0, 12), next: (entry.next || []).slice(0, 12),
      notes: clip(entry.notes, 600), ref: entry.ref || null
    };
    if ((entry.source === "agents" || entry.source === "overnight") && entry._checkin && O) {
      // Same effect as a "Where am I?" check-in: logs the number and agent runs.
      O.applyCheckin(plan, Object.assign({}, entry._checkin, { value: u.metric, next: u.next[0] || "" }), now);
    } else if (u.metric != null && O) O.logProgress(plan, u.metric, entry.source === "manual" ? "Project update" : "ORKodoro", now);
    plan.updates.push(u);
    if (plan.updates.length > MAX_UPDATES) plan.updates = plan.updates.slice(-MAX_UPDATES);
    return u;
  }
  function removeUpdate(plan, id) { ensure(plan); const n = plan.updates.length; plan.updates = plan.updates.filter((u) => u.id !== id); return plan.updates.length < n; }

  // ---------- The ORKodoro Technique ----------
  // A new way of working with agents. Same spirit as Pomodoro (clear tasks, focus, checking off), but built for
  // running a team of fast agents, not a timer: Assign > Follow up > Check > Done (or Redo).
  // Each task has an owner (you or an agent), a status, and rounds: a smile for each round that came back right,
  // an amber mark for a redo, a red mark for a wrong direction.
  const QUEUE_NUDGE = 5;
  const ORK = { queueNudge: QUEUE_NUDGE, name: "The ORKodoro Technique", short: "ORKodoro", tasks: 5, maxTasks: 8,
    subtitle: "A new way of working with agents.",
    loop: ["Assign", "Follow up", "Check", "Done"],
    explainer: "Like Pomodoro, it's about clear tasks, focus and checking things off. But it's built for running a team of fast agents, not a timer: assign each task, follow up, check what came back, then mark it done or send it back with a clearer prompt." };
  const findTask = (plan, id) => (plan.orkodoro ? plan.orkodoro.tasks.find((x) => x.id === id) : null);
  const PRIORITY = { high: "High", med: "Med", low: "Low" };
  const PRI_RANK = { high: 0, med: 1, low: 2 };
  function setPriority(plan, id, pr) { const t = findTask(plan, id); if (t && PRIORITY[pr]) t.priority = pr; return t; }
  function setBottleneck(plan, id, on) { const t = findTask(plan, id); if (t) t.bottleneck = on == null ? !t.bottleneck : !!on; return t; }
  // Most important first: open bottlenecks, then priority, then what's waiting on you (Check it, Redo); done last.
  function sortedTasks(o) {
    if (!o) return [];
    const waiting = (t) => (t.status === "check" || t.status === "redo" ? 0 : 1);
    return o.tasks.map((t, i) => [t, i]).sort(([a, ia], [b, ib]) =>
      (a.done - b.done) || ((b.bottleneck && !b.done) - (a.bottleneck && !a.done)) || ((PRI_RANK[a.priority] ?? 1) - (PRI_RANK[b.priority] ?? 1)) || (waiting(a) - waiting(b)) || (ia - ib)).map(([t]) => t);
  }
  const STATUSES = { assigned: "Assigned", working: "Working", check: "Your OK", redo: "Redo", done: "Done" };
  const ROUND_KINDS = { ok: "Came back right", redo: "Redo", wrong: "Wrong direction", night: "Done while you slept" };
  // How many of the 5 tasks to aim to hand to agents, by level.
  const AGENT_TARGET = { Starter: 1, Builder: 3, Orkestrator: 4 };
  function agentTarget(levelName) { return AGENT_TARGET[levelName] || 1; }
  function agentCount(tasks) { return (tasks || []).filter((t) => t.who === "agent" && String(t.text || "").trim()).length; }
  function shareSuggestion(tasks, levelName) {
    const n = agentCount(tasks), want = agentTarget(levelName);
    if (n >= want) return { ok: true, n, want, text: `${n} of ${ORK.tasks} with agents. Nice.` };
    const more = want - n;
    return { ok: false, n, want, text: `${levelName || "Starter"} tip: try giving ${more} more ${more === 1 ? "task" : "tasks"} to an agent (aim for ${want} of ${ORK.tasks}).` };
  }
  function mkTask(s, i) {
    const who = s.who === "agent" ? "agent" : "me";
    return { id: s.id || `t${i + 1}`, text: clip(s.text, 160), who, agent_id: who === "agent" ? (s.agent_id || null) : null, night: who === "agent" && !!s.night,
      status: "assigned", rounds: [], done: false, done_at: null, priority: PRIORITY[s.priority] ? s.priority : "med", bottleneck: !!s.bottleneck, note: clip(s.note, 120), waiting_agent: s.waiting_agent || null };
  }
  function startOrkodoro(plan, input, now) {
    ensure(plan); now = now || new Date();
    const tasks = (input.tasks || []).filter((s) => String(s.text || "").trim()).slice(0, ORK.tasks);
    if (tasks.length < ORK.tasks) throw new Error("NEED_5_TASKS");
    plan.orkodoro = { id: rid("ork"), outcome: clip(input.outcome, 160) || null, round: input.round || 1, started_at: iso(now), tasks: tasks.map(mkTask) };
    return plan.orkodoro;
  }
  function addTask(plan, input) {
    const o = plan.orkodoro; if (!o || o.tasks.length >= ORK.maxTasks) return null;
    const n = o.tasks.reduce((m, t) => Math.max(m, +t.id.slice(1) || 0), 0) + 1;
    const t = mkTask(Object.assign({ id: `t${n}` }, input), n - 1); if (!t.text) return null;
    o.tasks.push(t); return t;
  }
    function setStatus(plan, id, status, now) {
    const t = findTask(plan, id); if (!t || !STATUSES[status]) return null;
    t.status = status; t.done = status === "done"; t.done_at = t.done ? iso(now || new Date()) : null;
    return t;
  }
  function toggleTask(plan, id, on, now) { const t = findTask(plan, id); if (!t) return null; return setStatus(plan, id, (on == null ? !t.done : on) ? "done" : (t.rounds.length ? "check" : "assigned"), now); }
  function setWho(plan, id, who) { const t = findTask(plan, id); if (t) { t.who = who === "agent" ? "agent" : "me"; if (t.who === "me") { t.agent_id = null; t.night = false; } } return t; }
  function setOwner(plan, id, agentId) { const t = findTask(plan, id); if (t) { t.who = agentId ? "agent" : "me"; t.agent_id = agentId || null; if (!agentId) t.night = false; } return t; }
  // A round came back: right (smile), a redo (amber) or the wrong direction (red).
  function logRound(plan, id, kind, note, now) {
    const t = findTask(plan, id); if (!t || !ROUND_KINDS[kind]) return null;
    const r = { at: iso(now || new Date()), kind, note: clip(note, 300) };
    t.rounds.push(r);
    if (kind === "ok" || kind === "night") { if (!t.done) t.status = "check"; } else setStatus(plan, id, "redo", now);
    return r;
  }
  function undoRound(plan, id) { const t = findTask(plan, id); return t && t.rounds.length ? t.rounds.pop() : null; }
  const ownerName = (plan, t) => { const a = t.agent_id && plan.agents.find((x) => x.id === t.agent_id); return a ? a.role : t.who === "agent" ? "Agent" : "Me"; };
  function taskPrompt(plan, o, task) {
    const g = plan.goal.statement.replace(/[.\s]+$/, "");
    const a = task.agent_id ? plan.agents.find((x) => x.id === task.agent_id) : null;
    return `ORKodoro for my project: ${g}.
${o.outcome ? `This round's outcome: ${o.outcome.replace(/[.\s]+$/, "")}.\n` : ""}${a ? `You are my ${a.role}. ` : ""}Your task: ${task.text.replace(/[.\s]+$/, "")}.

Do just this task now. Reply with:
- Result: what you did or drafted
- Needs my OK: anything I must approve, send, post, book or pay (draft it, don't do it)
- Next: the one thing that should happen after this

Keep it under 120 words.`;
  }
  // Follow up: "status? show what you did".
  function followUpPrompt(plan, o, task) {
    const a = task.agent_id ? plan.agents.find((x) => x.id === task.agent_id) : null;
    return `${a ? `${a.role}, quick` : "Quick"} follow-up on this task: ${task.text.replace(/[.\s]+$/, "")}.

1. Status: done, still working, or stuck?
2. Show what you did: paste the draft, the link, or a short summary.
3. What's left, and what you'll do next.
4. Anything you need from me.

Keep it short. Don't start anything new until I confirm.`;
  }
  // Fix: what went wrong + the clarified direction, then redo.
  function fixPrompt(plan, o, task, fix) {
    fix = fix || {};
    const a = task.agent_id ? plan.agents.find((x) => x.id === task.agent_id) : null;
    const what = clip(fix.what, 300) || "[what was wrong: missing, off-target, wrong format, or made up]";
    const dir = clip(fix.direction, 400) || "[the clarified direction: what good looks like, the format, and what to avoid]";
    return `${a ? `${a.role}, let's` : "Let's"} redo this task: ${task.text.replace(/[.\s]+$/, "")}.

What went wrong: ${what}
Clarified direction: ${dir}

Before you start, restate the task in one line and tell me the format you'll return. If anything is still unclear, ask me one question instead of guessing. Then redo it. Draft only: never post, send, book or pay without my OK.`;
  }
  // Keep agents busy: agents with no open task in this ORKodoro, each with a nudge toward the goal.
  function idleAgents(plan, O) {
    const o = plan.orkodoro; if (!o) return [];
    const busy = new Set(o.tasks.filter((t) => !t.done).flatMap((t) => [t.agent_id, t.waiting_agent]).filter(Boolean));
    return plan.agents.filter((a) => !busy.has(a.id)).map((a) => {
      const win = O && O.immediateWin ? O.immediateWin(a).text : "";
      const next = String(win || a.purpose || `Next step toward: ${plan.goal.statement}`).replace(/\s+/g, " ").trim();
      return { id: a.id, role: a.role, nudge: clip(next, 140) };
    });
  }
  function summary(plan) {
    const o = plan.orkodoro; if (!o) return null;
    const done = o.tasks.filter((t) => t.done), rounds = o.tasks.flatMap((t) => t.rounds);
    const busy = new Set(o.tasks.filter((t) => !t.done).flatMap((t) => [t.agent_id, t.waiting_agent]).filter(Boolean)).size;
    const agentsDone = done.filter((t) => t.who === "agent").length;
    return { done: done.length, total: o.tasks.length, redos: rounds.filter((r) => r.kind === "redo" || r.kind === "wrong").length,
      busy, idle: Math.max(0, plan.agents.length - busy), agentsDone, agentShare: done.length ? Math.round((agentsDone / done.length) * 100) : 0,
      unowned: o.tasks.filter((t) => !t.done && t.who === "agent" && !t.agent_id).length,
      // Your queue: what's waiting on you (results to check, redo decisions). Agents can keep you busy too.
      queue: o.tasks.filter((t) => !t.done && (t.status === "check" || t.status === "redo")).length,
      bottleneck: (sortedTasks(o).find((t) => !t.done && t.bottleneck) || null) };
  }
  // End of a round: a quick human check-in (done / not done / blocker, one line). Logged as a project update.
  const RESULTS = { done: "Done", not: "Not done", blocker: "Blocker" };
  function finishOrkodoro(plan, checkin, O, now) {
    ensure(plan); now = now || new Date();
    const o = plan.orkodoro; if (!o) return null;
    const result = RESULTS[checkin && checkin.result] ? checkin.result : "not";
    const line = clip(checkin && checkin.line, 200);
    const achieved = o.tasks.filter((s) => s.done), open = o.tasks.filter((s) => !s.done);
    const sm = summary(plan);
    const rec = { id: o.id, outcome: o.outcome, round: o.round, started_at: o.started_at, ended_at: iso(now),
      tasks: o.tasks.map((s) => ({ id: s.id, text: s.text, who: s.who, agent_id: s.agent_id, status: s.status, priority: s.priority, bottleneck: !!s.bottleneck, done: s.done, night: !!s.night, night_done: !!s.night_done, rounds: s.rounds.map((r) => r.kind) })),
      achieved: achieved.length, total: o.tasks.length, agent_tasks: agentCount(o.tasks), agent_done: sm.agentsDone, redos: sm.redos,
      night_done: o.tasks.filter((s) => s.night_done).length, result, line };
    plan.orkodoros.push(rec);
    const title = o.outcome ? `ORKodoro: ${o.outcome}` : `ORKodoro round ${o.round}`;
    addUpdate(plan, { source: "orkodoro", ref: o.id,
      done: achieved.map((s) => `${s.who === "agent" ? ownerName(plan, s) : "Me"}: ${s.text}`),
      next: open.map((s) => s.text),
      blocked: result === "blocker" && line ? [line] : [],
      notes: `${title} (${RESULTS[result]}, ${achieved.length} of ${o.tasks.length} tasks, ${sm.agentsDone} by agents, ${sm.redos} ${sm.redos === 1 ? "redo" : "redos"})${line && result !== "blocker" ? `. ${line}` : ""}` }, O, now);
    plan.orkodoro = null;
    return rec;
  }
  // Repeat: the next round starts with the unfinished tasks carried over (fill the rest to make 5).
  function carryOver(rec) { return rec ? rec.tasks.filter((t) => !t.done).map((t) => ({ text: t.text, who: t.who, agent_id: t.agent_id, night: t.night, priority: t.priority, bottleneck: t.bottleneck })) : []; }
  function cancelOrkodoro(plan) { plan.orkodoro = null; }

  // ---------- Overnight mode: Agent tasks done "While You Sleep" ----------
  // Any Agent task can be marked overnight (moon). One prompt combines them with the While You Sleep routines.
  // In the morning, the pasted reply checks off the tasks it finished. User-pasted results, not live sync.
  function setNight(plan, taskId, on) {
    const o = plan.orkodoro; const t = o && o.tasks.find((x) => x.id === taskId); if (!t) return null;
    t.night = t.who === "agent" && (on == null ? !t.night : !!on); return t;
  }
  const nightTasks = (o) => (o ? o.tasks.filter((t) => t.who === "agent" && t.night) : []);
  const code = (t) => t.id.toUpperCase();
  function overnightPrompt(plan, o, S) {
    const g = plan.goal.statement.replace(/[.\s]+$/, ""), tasks = nightTasks(o);
    const name = (t) => { const a = t.agent_id && plan.agents.find((x) => x.id === t.agent_id); return a ? ` (${a.role})` : ""; };
    const wys = S && S.combineSleep ? S.combineSleep(plan) : { prompt: "" };
    const L = [`Overnight work for my project: ${g}.`, "", "While I sleep, work on these ORKodoro tasks. Draft only: never post, send, book or pay without my OK.",
      ...tasks.map((t) => `${code(t)}. ${t.text.replace(/[.\s]+$/, "")}${name(t)}`)];
    if (wys.prompt) L.push("", "Also run my usual While You Sleep routines:", "", wys.prompt.replace(/\n*Output only the consolidated brief[^\n]*$/, ""));
    L.push("", "In the morning, reply in exactly this format so I can paste it into ORKr" + (wys.prompt ? " (put the morning brief highlights under 6. Notes)" : "") + ":",
      "1. Metric: the key number for this goal, or \"unknown\"",
      `2. Done: one finished task per line, starting with its code, like "- ${tasks[0] ? code(tasks[0]) : "T1"}: what you did"`,
      "3. Agents: which ran, which haven't, and any that seem stuck",
      "4. Blocked: one item per line, starting with \"- \" (or \"none\")",
      "5. Next: one item per line, starting with \"- \"",
      "6. Notes: one or two lines", "", "Only list a task as done if you actually finished it. Keep it under 250 words.");
    return L.join("\n");
  }
  const stem = (w) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, "") : w);
  const words = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !/^(the|and|for|with|from|this|that|your|my)$/.test(w)).map(stem);
  // Which tasks a "Done" list finished: by code (T2) first, then by matching most of the task's words.
  function matchDone(tasks, done) {
    const hit = new Set();
    done.forEach((d) => {
      const m = /^\s*t(\d)\b/i.exec(d); if (m) { const t = tasks.find((x) => x.id === `t${m[1]}`); if (t) return hit.add(t.id); }
      const dw = new Set(words(d)); let best = null, score = 0;
      tasks.forEach((t) => { const tw = words(t.text); if (!tw.length) return; const sc = tw.filter((w) => dw.has(w)).length / tw.length; if (sc > score) { score = sc; best = t; } });
      if (best && score >= 0.6) hit.add(best.id);
    });
    return [...hit];
  }
  // The ORKodoro a morning check-in applies to: the open one, or the last logged one with overnight tasks still open.
  function morningTarget(plan) {
    ensure(plan);
    if (plan.orkodoro && nightTasks(plan.orkodoro).length) return { live: true, o: plan.orkodoro };
    const r = plan.orkodoros.slice().reverse().find((x) => x.tasks.some((t) => t.night && !t.done));
    return r ? { live: false, o: r } : null;
  }
  function parseMorning(text, plan, O) {
    const tg = morningTarget(plan), r = parseReport(text, plan, O);
    r.tasks = tg ? matchDone(tg.o.tasks, r.done) : [];
    r.target = tg ? (tg.live ? "live" : tg.o.id) : null;
    r.found = r.found || r.tasks.length > 0;
    return r;
  }
  function applyMorning(plan, parsed, O, now) {
    now = now || new Date(); const tg = morningTarget(plan); const at = iso(now);
    const done = [];
    if (tg) tg.o.tasks.forEach((t, i) => {
      const id = t.id || `t${i + 1}`;
      if (parsed.tasks.includes(id) && !t.done) { t.done = true; t.done_at = at; t.status = "done"; t.night_done = true; t.rounds = t.rounds || []; t.rounds.push(tg.live ? { at, kind: "night", note: "" } : "night"); done.push(t.text); }
    });
    if (tg && !tg.live) { tg.o.achieved = tg.o.tasks.filter((t) => t.done).length; tg.o.agent_done = tg.o.tasks.filter((t) => t.done && t.who === "agent").length; tg.o.night_done = tg.o.tasks.filter((t) => t.night_done).length; }
    const u = addUpdate(plan, Object.assign({}, parsed, { source: "overnight", notes: `Morning check-in: ${done.length} ${done.length === 1 ? "task" : "tasks"} done while you slept${parsed.notes ? `. ${parsed.notes}` : ""}` }), O, now);
    return { update: u, done };
  }

  // ---------- Dashboard ----------
  function activityDays(plan) {
    ensure(plan); const s = new Set();
    plan.updates.forEach((u) => s.add(dayKey(u.date)));
    plan.orkodoros.forEach((o) => s.add(dayKey(o.ended_at)));
    return s;
  }
  // Consecutive days with an update or a finished ORKodoro, ending today (or yesterday, so today isn't lost yet).
  function streak(plan, now) {
    const days = activityDays(plan); now = now ? new Date(now) : new Date();
    let d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (!days.has(dayKey(d))) d = new Date(d.getTime() - DAY);
    let n = 0; while (days.has(dayKey(d))) { n++; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1); }
    return n;
  }
  function stats(plan, now) {
    ensure(plan);
    const p = plan.progress || { log: [], milestones: [] };
    const ms = p.milestones || [];
    const series = (p.log || []).map((x) => ({ date: x.date, value: x.value }));
    const msDone = ms.filter((m) => m.done && m.date).map((m) => m.date).sort();
    return {
      updates: plan.updates.length, orkodoros: plan.orkodoros.length,
      tasks: plan.orkodoros.reduce((n, o) => n + o.achieved, 0),
      redos: plan.orkodoros.reduce((n, o) => n + (o.redos || 0), 0) + (plan.orkodoro ? summary(plan).redos : 0),
      // While you slept: what your agents reported done overnight (morning check-ins), or the tasks it checked off, whichever is more.
      night: Math.max(plan.updates.filter((u) => u.source === "overnight").reduce((n, u) => n + (u.done || []).length, 0),
        plan.orkodoros.reduce((n, o) => n + (o.night_done || 0), 0) + (plan.orkodoro ? plan.orkodoro.tasks.filter((t) => t.night_done).length : 0)),
      orkDone: plan.orkodoros.filter((o) => o.result === "done").length,
      // Per ORKodoro: tasks completed and the agent share (2 of 5 by agents, rising to 4 of 5).
      rounds: plan.orkodoros.map((o) => ({ date: o.ended_at, achieved: o.achieved, total: o.total, agents: o.agent_tasks != null ? o.agent_tasks : o.tasks.filter((t) => t.who === "agent").length, agentsDone: o.agent_done || 0, redos: o.redos || 0 })),
      streak: streak(plan, now), milestones: { done: ms.filter((m) => m.done).length, total: ms.length },
      metric: { series, unit: p.unit || "", target: p.target != null ? p.target : null, latest: series.length ? series[series.length - 1].value : null },
      msTimeline: msDone.map((d, i) => ({ date: d, value: i + 1 }))
    };
  }
  // A small SVG chart: metric line (left scale) + milestones done (step line). Returns "" when there's nothing.
  function chartSvg(st, w, h) {
    w = w || 320; h = h || 140;
    const pts = st.metric.series, ms = st.msTimeline;
    if (pts.length + ms.length === 0) return "";
    const all = pts.map((x) => Date.parse(x.date)).concat(ms.map((x) => Date.parse(x.date)));
    let t0 = Math.min(...all), t1 = Math.max(...all); if (t1 - t0 < DAY) { t0 -= DAY; t1 += DAY; }
    const pad = 14, X = (t) => pad + ((t - t0) / (t1 - t0)) * (w - pad * 2);
    const vals = pts.map((x) => x.value).concat(st.metric.target != null ? [st.metric.target] : []);
    let v0 = Math.min(0, ...vals), v1 = Math.max(1, ...vals); if (v1 === v0) v1 = v0 + 1;
    const Y = (v) => h - pad - ((v - v0) / (v1 - v0)) * (h - pad * 2);
    const msMax = Math.max(1, ms.length), YM = (n) => h - pad - (n / msMax) * (h - pad * 2) * 0.6;
    const r = (n) => Math.round(n * 10) / 10;
    let out = `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Progress chart: ${pts.length} metric updates, ${ms.length} milestones done" preserveAspectRatio="none">`;
    out += `<line class="ax" x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}"/>`;
    if (st.metric.target != null) out += `<line class="tgt" x1="${pad}" y1="${r(Y(st.metric.target))}" x2="${w - pad}" y2="${r(Y(st.metric.target))}"/>`;
    if (ms.length) {
      let d = `M${pad} ${h - pad}`; ms.forEach((m) => { const x = r(X(Date.parse(m.date))); d += ` H${x} V${r(YM(m.value))}`; }); d += ` H${w - pad}`;
      out += `<path class="ms" d="${d}"/>`;
    }
    if (pts.length) {
      out += `<polyline class="mt" points="${pts.map((x) => `${r(X(Date.parse(x.date)))},${r(Y(x.value))}`).join(" ")}"/>`;
      pts.forEach((x) => { out += `<circle class="mt-dot" cx="${r(X(Date.parse(x.date)))}" cy="${r(Y(x.value))}" r="3"/>`; });
    }
    return out + "</svg>";
  }

  // Bars per ORKodoro: tasks done (light) with the agent share (solid) inside. Last 10 rounds.
  function roundsSvg(st, w, h) {
    const rs = st.rounds.slice(-10); if (!rs.length) return "";
    w = w || 320; h = h || 110; const pad = 14, gap = 6, n = rs.length, bw = Math.min(26, (w - pad * 2 - gap * (n - 1)) / n), unit = (h - pad * 2) / 5;
    let out = `<svg class="chart rounds" viewBox="0 0 ${w} ${h}" role="img" aria-label="${rs.map((r, i) => `Round ${i + 1}: ${r.achieved} of ${r.total} done, ${r.agents} by agents`).join("; ")}">`;
    out += `<line class="ax" x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}"/>`;
    rs.forEach((r, i) => {
      const x = Math.round((pad + i * (bw + gap)) * 10) / 10;
      out += `<rect class="b-total" x="${x}" y="${h - pad - r.total * unit}" width="${bw}" height="${r.total * unit}" rx="3"/>`;
      out += `<rect class="b-done" x="${x}" y="${h - pad - r.achieved * unit}" width="${bw}" height="${r.achieved * unit}" rx="3"/>`;
      out += `<rect class="b-agent" x="${x + bw * 0.25}" y="${h - pad - r.agents * unit}" width="${bw * 0.5}" height="${r.agents * unit}" rx="2"/>`;
    });
    return out + "</svg>";
  }

  // ---------- Calendar ----------
  // extra: events from outside the plan, like Today's Work goals in progress for this project.
  function events(plan, reminders, extra) {
    ensure(plan); const ev = [];
    if (plan.orkodoro && plan.orkodoro.tasks) ev.push({ k: "orkodoro", date: plan.orkodoro.started_at || iso(new Date()), label: `ORKodoro in progress: ${plan.orkodoro.outcome || `round ${plan.orkodoro.round || 1}`}` });
    (extra || []).forEach((e) => ev.push(e));
    ((plan.progress && plan.progress.milestones) || []).forEach((m) => { if (m.date || m.due) ev.push({ k: "milestone", date: m.date || m.due, label: m.done ? m.text : `Due: ${m.text}` }); });
    ((plan.trip && plan.trip.milestones) || []).forEach((m) => { if (m.when || m.date) ev.push({ k: "milestone", date: m.when || m.date, label: m.text || m.title || "Milestone" }); });
    (reminders || []).filter((r) => r.link && r.link.type === "plan" && r.link.id === plan.id).forEach((r) => ev.push({ k: "reminder", date: r.when, label: r.title, id: r.id }));
    plan.updates.filter((u) => u.source !== "orkodoro").forEach((u) => ev.push({ k: "update", date: u.date, label: u.source === "agents" ? "Agent report" : u.source === "overnight" ? "Morning check-in" : "Update" }));
    plan.orkodoros.forEach((o) => ev.push({ k: "orkodoro", date: o.ended_at, label: o.outcome ? `ORKodoro: ${o.outcome}` : `ORKodoro round ${o.round || 1}` }));
    return ev.filter((e) => !isNaN(Date.parse(e.date)) || /^\d{4}-\d\d-\d\dT/.test(e.date));
  }
  const toDate = (s) => { const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/.exec(s); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : new Date(s); };
  // Weeks start on Sunday. Each cell: { key, day, inMonth, today, items }.
  function monthGrid(plan, reminders, year, month, now, extra) {
    now = now || new Date();
    const by = {}; events(plan, reminders, extra).forEach((e) => { const k = dayKey(toDate(e.date)); (by[k] = by[k] || []).push(e); });
    const first = new Date(year, month, 1), start = new Date(year, month, 1 - first.getDay());
    const weeks = []; let d = start;
    for (let w = 0; w < 6; w++) {
      const row = [];
      for (let i = 0; i < 7; i++) { const k = dayKey(d); row.push({ key: k, day: d.getDate(), inMonth: d.getMonth() === month, today: k === dayKey(now), items: by[k] || [] }); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); }
      if (w >= 4 && !row.some((c) => c.inMonth)) break;
      weeks.push(row);
    }
    return { year, month, label: first.toLocaleDateString("en-US", { month: "long", year: "numeric" }), weeks };
  }
  // Project calendar as .ics, reusing the reminders exporter: linked reminders plus logged updates and ORKodoros.
  function projectIcs(plan, reminders, R, stamp, extra) {
    const loc = (d) => (R.toLocal ? R.toLocal(d) : `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
    const list = (reminders || []).filter((r) => r.link && r.link.type === "plan" && r.link.id === plan.id);
    ensure(plan);
    plan.updates.forEach((u) => list.push({ id: `${plan.id}-${u.id}`, title: u.source === "orkodoro" ? u.notes.split(" (")[0] : u.source === "agents" ? "Agent progress report" : u.source === "overnight" ? "Morning check-in" : "Project update", when: loc(new Date(u.date)), minutes: 15, repeat: "none",
      details: [u.metric != null ? `Metric: ${u.metric}` : "", u.done.length ? `Done: ${u.done.join("; ")}` : "", u.blocked.length ? `Blocked: ${u.blocked.join("; ")}` : "", u.next.length ? `Next: ${u.next.join("; ")}` : "", u.source === "orkodoro" ? "" : u.notes].filter(Boolean).join("\n") }));
    ((plan.progress && plan.progress.milestones) || []).forEach((m, i) => { if (m.date || m.due) list.push({ id: `${plan.id}-ms${i}`, title: `${m.done ? "Milestone" : "Milestone due"}: ${m.text}`, when: loc(new Date(m.date || m.due)), minutes: 15, repeat: "none", details: m.done ? "Marked done in ORKr" : "Target date in ORKr" }); });
    (extra || []).forEach((e, i) => list.push({ id: `${plan.id}-live${i}`, title: e.label, when: loc(new Date(e.date)), minutes: 15, repeat: "none", details: "In progress in ORKr" }));
    return R.toICS(list, stamp);
  }

  const API = { PRIORITY, setPriority, setBottleneck, sortedTasks, ORK, STATUSES, ROUND_KINDS, AGENT_TARGET, agentTarget, agentCount, shareSuggestion, startOrkodoro, addTask, setStatus, toggleTask, setWho, setOwner,
    logRound, undoRound, taskPrompt, followUpPrompt, fixPrompt, idleAgents, summary, finishOrkodoro, carryOver, cancelOrkodoro, RESULTS,
    setNight, nightTasks, overnightPrompt, matchDone, morningTarget, parseMorning, applyMorning,
    ensure, botsData, botsPrompt, botsText, saveSnapshot, diffSnapshots, reportPrompt, parseReport, addUpdate, removeUpdate,
    streak, stats, chartSvg, roundsSvg, events, monthGrid, projectIcs, dayKey };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.OrkrProjects = API;
})(typeof window !== "undefined" ? window : globalThis);
