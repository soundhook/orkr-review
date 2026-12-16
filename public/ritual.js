/* ORKodoro by ORKr: Today's Work. A daily layer of 3 to 5 goals, each with a "done when" line and 1 to 4
   sub-tasks handed to agents (or you). Assign > Follow up > Check > Done (or Redo) lives on each sub-task.
   Suggestions come only from your own saved projects and past check-offs. ORKr can't see your agents:
   you paste results and set statuses, nothing syncs live. No timers, no time tracking.
   State: localStorage "orkr.ritual.v1". Pure logic, works in the browser (window.OrkrRitual) and in Node (tests). */
(function (root) {
  "use strict";
  const KEY = "orkr.ritual.v1", DAY = 86400000;
  const MAX_GOALS = 5, MIN_GOALS = 3, MAX_SUBS = 4;
  const BRAND = "ORKodoro by ORKr"; const HEADING = "Today's Work";
  const TAGLINE = "Your trusted team to make amazing things happen in your life. ORKestrated by ORKr.";
  // Goal tiles: tap one to add a longer-term goal (custom = type your own).
  const AREAS = [
    { k: "body", e: "💪", l: "Body", t: "Lose 10 lbs", re: /lbs|weight|fit|run|gym|workout|health|sleep|diet/i },
    { k: "mind", e: "🧠", l: "Mind", t: "Read 12 books this year", re: /\bread(ing)?\b|\bbooks\b|learn|course|study|mind/i },
    { k: "spirit", e: "🧘", l: "Spirit", t: "Meditate 10 minutes a day", re: /meditat|pray|gratitude|journal|spirit|calm/i },
    { k: "love", e: "❤️", l: "Love", t: "Plan a weekly date night", re: /date night|partner|wife|husband|love|anniversary/i },
    { k: "family", e: "🏡", l: "Family", t: "Plan and book a trip to Spain", re: /family|kids|parents|\btrip|travel|spain|vacation|\bflights?\b|hotel|home|house/i },
    { k: "community", e: "🤝", l: "Community", t: "Volunteer once a month", re: /volunteer|community|neighbo|church|club|friends/i },
    { k: "money", e: "💰", l: "Money", t: "Save $500 a month", re: /money|save|budget|\$|invest|debt|income/i },
    { k: "work", e: "💼", l: "Work", t: "Ship my work project", re: /work|launch|app|ship|client|business|soundhook|channel|testflight|listing|career/i },
    { k: "hobbies", e: "⛳", l: "Hobbies", t: "Get better at golf", re: /golf|swing|putt|tee|guitar|paint|hobby|garden|cook/i }
  ];
  const OTHER_AREA = { k: "other", e: "✨", l: "Other", t: "", re: null };
  const areaFor = (text) => AREAS.find((a) => a.re.test(text || "")) || OTHER_AREA;
  const areaByKey = (k) => AREAS.find((a) => a.k === k) || null;
  const LINE = "You direct. Agents execute. Check off what moves forward.";
  const STATUSES = { assigned: "Assigned", working: "Working", check: "Your OK", redo: "Redo", done: "Done" };
  const ROUND_KINDS = { ok: "Came back right", redo: "Redo", wrong: "Wrong direction", night: "Came back overnight" };
  const PRIORITY = { high: "High", med: "Med", low: "Low" };
  const PRI_RANK = { high: 0, med: 1, low: 2 };
  const iso = (d) => new Date(d || Date.now()).toISOString();
  const clip = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n);
  const pad = (n) => String(n).padStart(2, "0");
  const dayKey = (d) => { const x = new Date(d || Date.now()); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
  const rid = (p) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const trimEnd = (s) => String(s || "").replace(/[.\s]+$/, "");

  // Agent types for one-click assign. Each matches agent roles in your saved plans.
  const TYPES = {
    research: { label: "Research", re: /research|analyst|trend|scout|data/i, tpl: (g) => `Research and summarize the top 3 options for: ${g}` },
    writer: { label: "Writer", re: /writer|content|seo|guide|newsletter/i, tpl: (g) => `Draft the written piece for: ${g}` },
    design: { label: "Design", re: /design|clip|video|thumbnail|visual/i, tpl: (g) => `Draft visuals or a shot list for: ${g}` },
    copy: { label: "Copy", re: /copy|outreach|community|listing/i, tpl: (g) => `Write the copy for: ${g}` },
    growth: { label: "Growth", re: /growth|launch|coordinator|ops/i, tpl: (g) => `Plan the next 3 actions for: ${g}` },
    golf: { label: "Golf", re: /golf|swing|coach|caddie/i, tpl: (g) => `Plan a short practice drill for: ${g}` },
    trip: { label: "Trip", re: /trip|travel|flight|hotel|price buster|deal/i, tpl: (g) => `Find and compare 3 options for: ${g}` },
    dinner: { label: "Dinner", re: /meal|dinner|grocer|recipe|chef|family/i, tpl: (g) => `Suggest 3 dinner options and a shopping list for: ${g}` },
    me: { label: "Me", re: null, tpl: (g) => `My part of: ${g}` }
  };
  const typeOf = (role) => { for (const [k, t] of Object.entries(TYPES)) if (t.re && t.re.test(role || "")) return k; return "research"; };

  // Templates: a goal with its "done when" line and starter sub-tasks.
  const TEMPLATES = [
    { id: "appstore", area: "app", label: "SoundHook App Store listing package", text: "SoundHook App Store listing package",
      done_when: "Copy, screenshots, keywords and pricing are approved and ready to submit",
      subs: [["copy", "Write the App Store listing copy (name, subtitle, description)"], ["design", "Draft 5 App Store screenshots with captions"], ["research", "Find 20 App Store keywords to target"], ["growth", "Draft the paid-subscriber pricing test"]] },
    { id: "golf", area: "golf", label: "Golf short game", text: "Golf short game practice",
      done_when: "Drills picked, practiced, and results logged",
      subs: [["golf", "Plan 3 chipping and putting drills for my level"], ["research", "Find 2 short-game lessons worth watching"], ["me", "Practice the drills and log the results"]] },
    { id: "dinner", area: "dinner", label: "Tonight's dinner plan", text: "Tonight's dinner plan",
      done_when: "Dinner picked and everything is on hand",
      subs: [["dinner", "Suggest 3 dinners from what's already in the kitchen"], ["dinner", "Make the shopping list for the one I pick"], ["me", "Pick dinner and grab what's missing"]] },
    { id: "trip", area: "trip", label: "Weekend trip options", text: "Weekend trip options",
      done_when: "3 options compared with total cost, and I picked one",
      subs: [["trip", "Find 3 weekend trip options within my budget"], ["research", "Check the weather and events for each option"], ["me", "Pick one and book it myself"]] }
  ];
  const TIPS = [
    "Pick 3 to 5 goals. Give each one a clear \"done when\" line.",
    "Split each goal into 1 to 4 sub-tasks and hand most of them to agents.",
    "Check what comes back. Right? Mark it done. Off? Redo with a Fix prompt.",
    "Keep every agent busy. Mark long jobs Overnight and review them in the morning."
  ];

  function fresh() { return { v: 1, goals: [], dismissed: { day: null, keys: [] }, tips_hidden: false }; }
  function load(raw) {
    let s = raw; if (typeof raw === "string") { try { s = JSON.parse(raw); } catch (e) { s = null; } }
    if (!s || typeof s !== "object" || !Array.isArray(s.goals)) s = fresh();
    s.v = 1; s.dismissed = s.dismissed && Array.isArray(s.dismissed.keys) ? s.dismissed : { day: null, keys: [] };
    s.goals.forEach((g) => { g.subtasks = Array.isArray(g.subtasks) ? g.subtasks : []; g.subtasks.forEach(normSub); });
    return s;
  }
  function normSub(t) {
    t.rounds = Array.isArray(t.rounds) ? t.rounds.map((r) => (typeof r === "string" ? { at: null, kind: r, note: "" } : r)) : [];
    if (!STATUSES[t.status]) t.status = t.done ? "done" : "assigned";
    t.done = t.status === "done"; t.priority = PRIORITY[t.priority] ? t.priority : "med";
    t.context = t.context || ""; t.who = t.who === "me" ? "me" : "agent";
    t.started_at = t.started_at || ""; t.result = t.result || "";
    return t;
  }

  // ---------- fleet: every agent across your saved plans ----------
  function fleet(plans, S) {
    const out = [];
    (plans || []).filter((p) => p && !p.archived && Array.isArray(p.agents)).forEach((p) => p.agents.forEach((a) => {
      const pk = S && S.platformOf ? S.platformOf(p, a) : a.platform;
      out.push({ id: a.id, role: a.role, plan_id: p.id, plan_goal: p.goal && p.goal.statement, type: typeOf(`${a.role} ${a.role_id || ""}`),
        platform: pk === "other" ? "Any AI tool" : pk && S && S.PLATFORMS && S.PLATFORMS[pk] ? S.PLATFORMS[pk].label : pk || "", purpose: a.purpose || "" });
    }));
    return out;
  }
  function agentFor(type, fl, planId) {
    if (type === "me") return null;
    const m = (fl || []).filter((a) => a.type === type || (TYPES[type] && TYPES[type].re && TYPES[type].re.test(a.role)));
    return m.find((a) => a.plan_id === planId) || m[0] || null;
  }
  const findAgent = (fl, id) => (fl || []).find((a) => a.id === id) || null;

  // ---------- goals ----------
  // A quiet holder (loose / source "loose") is not a real goal. Tasks can still live on it.
  const isLoose = (g) => !!(g && (g.loose || g.source === "loose"));
  const active = (s) => s.goals.filter((g) => g.status === "active" && !isLoose(g));
  const doneToday = (s, now) => s.goals.filter((g) => g.status === "done" && dayKey(g.done_at) === dayKey(now));
  const findGoal = (s, id) => s.goals.find((g) => g.id === id) || null;
  function addGoal(s, input, fl, now) {
    now = now || new Date(); input = input || {};
    const text = clip(input.text, 140); if (!text) throw new Error("NEED_TEXT");
    if (active(s).length >= MAX_GOALS && !input.force) throw new Error("MAX_GOALS");
    const g = { id: input.id || rid("g"), text, done_when: clip(input.done_when, 160), plan_id: input.plan_id || null, area: input.area || null,
      source: input.source || "manual", status: "active", day: dayKey(now), created_at: iso(now), done_at: null, example: !!input.example, subtasks: [] };
    s.goals.push(g);
    (input.subs || []).forEach((x) => { try { addSub(g, Array.isArray(x) ? { type: x[0], text: x[1] } : x, fl, input.force); } catch (e) { /* skip extras */ } });
    return g;
  }
  function editGoal(s, id, patch) {
    const g = findGoal(s, id); if (!g) return null;
    if (patch.text != null && clip(patch.text, 140)) g.text = clip(patch.text, 140);
    if (patch.done_when != null) g.done_when = clip(patch.done_when, 160);
    return g;
  }
  function removeGoal(s, id) { const n = s.goals.length; s.goals = s.goals.filter((g) => g.id !== id); return s.goals.length < n; }
  // Never hands out an id this goal used before (g.sub_seq remembers the highest), so a task moved away cannot have its id
  // reused by a new task here, and an agent's late report for the old task can never land on the new one.
  function nextSubId(g) { const n = Math.max(g.subtasks.reduce((m, t) => Math.max(m, +String(t.id).slice(1) || 0), 0), +g.sub_seq || 0) + 1; g.sub_seq = n; return `s${n}`; }
  function addSub(g, input, fl, force) {
    input = input || {};
    if (g.subtasks.length >= MAX_SUBS && !force) throw new Error("MAX_SUBTASKS");
    const type = TYPES[input.type] ? input.type : input.who === "me" ? "me" : "research";
    let agent = input.agent_id ? findAgent(fl, input.agent_id) : null;
    // An explicit empty agent_id ("" or null) means "no agent yet": do not guess one. Callers that omit it still get the guess.
    const unset = Object.prototype.hasOwnProperty.call(input, "agent_id") && (input.agent_id === "" || input.agent_id === null);
    if (!agent && !input.agent_id && !unset && type !== "me" && input.who !== "me") agent = agentFor(type, fl, g.plan_id);
    const who = type === "me" || input.who === "me" ? "me" : "agent";
    const t = normSub({ id: input.id || nextSubId(g), text: clip(input.text, 160) || TYPES[type].tpl(trimEnd(g.text)), type, who,
      agent_id: who === "agent" ? (agent ? agent.id : input.agent_id || null) : null, plan_id: agent ? agent.plan_id : g.plan_id,
      status: STATUSES[input.status] ? input.status : "assigned", rounds: input.rounds || [], done_at: null, night: who === "agent" && !!input.night, night_done: !!input.night_done,
      priority: input.priority, bottleneck: !!input.bottleneck, note: clip(input.note, 120), waiting_agent: input.waiting_agent || null, context: clip(input.context, 50000),
      started_at: input.started_at || "", result: input.result || "" });
    g.subtasks.push(t); return t;
  }
  const findSub = (g, sid) => (g ? g.subtasks.find((t) => t.id === sid) || null : null);
  function sub(s, gid, sid) { const g = findGoal(s, gid); return { g, t: findSub(g, sid) }; }
  function setStatus(s, gid, sid, status, now) {
    const { t } = sub(s, gid, sid); if (!t || !STATUSES[status]) return null;
    t.status = status; t.done = status === "done"; t.done_at = t.done ? iso(now) : null;
    if (status === "working" && !t.started_at) t.started_at = iso(now);
    return t;
  }
  function setResult(s, gid, sid, text, now) {
    const { t } = sub(s, gid, sid); if (!t) return null;
    t.result = clip(text, 4000);
    if (!t.done && (t.status === "working" || t.status === "assigned")) t.status = "check";
    return t;
  }
  // Check-off rule: a Redo or Wrong direction never closes a sub-task. It stays alive with a Fix prompt.
  function logRound(s, gid, sid, kind, note, now) {
    const { t } = sub(s, gid, sid); if (!t || !ROUND_KINDS[kind]) return null;
    const r = { at: iso(now), kind, note: clip(note, 50000) }; t.rounds.push(r);
    if (kind === "ok" || kind === "night") { if (!t.done) t.status = "check"; } else { t.status = "redo"; t.done = false; t.done_at = null; }
    return r;
  }
  function undoRound(s, gid, sid) { const { t } = sub(s, gid, sid); return t && t.rounds.length ? t.rounds.pop() : null; }
  function markDone(s, gid, sid, on, now) { const { t } = sub(s, gid, sid); if (!t) return null; return setStatus(s, gid, sid, (on == null ? !t.done : on) ? "done" : t.rounds.length ? "check" : "assigned", now); }
  function setOwner(s, gid, sid, agentId, fl) {
    const { g, t } = sub(s, gid, sid); if (!t) return null;
    const a = agentId ? findAgent(fl, agentId) : null;
    t.who = agentId ? "agent" : "me"; t.agent_id = agentId || null; if (a) { t.plan_id = a.plan_id; t.type = a.type; } else { t.night = false; t.plan_id = t.plan_id || g.plan_id; if (!agentId) t.type = "me"; }
    return t;
  }
  function setPriority(s, gid, sid, pr) { const { t } = sub(s, gid, sid); if (t && PRIORITY[pr]) t.priority = pr; return t; }
  function setBottleneck(s, gid, sid, on) { const { t } = sub(s, gid, sid); if (t) t.bottleneck = on == null ? !t.bottleneck : !!on; return t; }
  function setNight(s, gid, sid, on) { const { t } = sub(s, gid, sid); if (t) t.night = t.who === "agent" && (on == null ? !t.night : !!on); return t; }
  function setContext(s, gid, sid, text) { const { t } = sub(s, gid, sid); if (t) t.context = clip(text, 50000); return t; }
  // Move one task to another goal (or the quiet "not under a goal" holder). The same task object moves, so its status, agent,
  // notes, result and history all stay. Gets a fresh id only if the new goal already uses that one.
  function moveSub(s, gid, sid, toGid) {
    const from = findGoal(s, gid), to = findGoal(s, toGid); if (!from || !to || from === to) return null;
    const t = findSub(from, sid); if (!t) return null;
    const oldId = t.id;
    const num = +String(oldId).slice(1) || 0; if (num > (+from.sub_seq || 0)) from.sub_seq = num;
    from.subtasks = from.subtasks.filter((x) => x !== t);
    if (to.subtasks.some((x) => x.id === t.id)) t.id = nextSubId(to);
    to.subtasks.push(t);
    return { from, to, t, oldId };
  }
  function removeSub(s, gid, sid) { const g = findGoal(s, gid); if (!g) return false; const n = g.subtasks.length; g.subtasks = g.subtasks.filter((t) => t.id !== sid); return g.subtasks.length < n; }

  // Partial progress is always visible: done of total, plus what's in Check it, Redo or Working.
  function progress(g) {
    const ts = g.subtasks, c = (st) => ts.filter((t) => t.status === st).length;
    const done = c("done"), total = ts.length;
    const p = { done, total, check: c("check"), redo: c("redo"), working: c("working"), assigned: c("assigned"), pct: total ? Math.round((done / total) * 100) : 0 };
    const bits = [`${done} of ${total} ${total === 1 ? "sub-task" : "sub-tasks"} done`];
    if (p.check) bits.push(`${p.check} to check`); if (p.redo) bits.push(`${p.redo} ${p.redo === 1 ? "redo" : "redos"}`);
    p.label = total ? bits.join(" · ") : "No sub-tasks yet";
    p.allDone = total > 0 && done === total;
    return p;
  }
  function sortedSubs(g) {
    const waiting = (t) => (t.status === "check" || t.status === "redo" ? 0 : 1);
    return g.subtasks.map((t, i) => [t, i]).sort(([a, ia], [b, ib]) => (a.done - b.done) || ((b.bottleneck && !b.done) - (a.bottleneck && !a.done))
      || ((PRI_RANK[a.priority] ?? 1) - (PRI_RANK[b.priority] ?? 1)) || (waiting(a) - waiting(b)) || (ia - ib)).map(([t]) => t);
  }
  // Goals with an open bottleneck first, then the order you added them.
  function sortedGoals(s) {
    const bn = (g) => (g.subtasks.some((t) => t.bottleneck && !t.done) ? 0 : 1);
    return active(s).map((g, i) => [g, i]).sort(([a, ia], [b, ib]) => (bn(a) - bn(b)) || (ia - ib)).map(([g]) => g);
  }
  // Checking a goal off archives it for the day. Open sub-tasks are kept on the record and suggested tomorrow.
  function checkOff(s, gid, now) {
    const g = findGoal(s, gid); if (!g || g.status !== "active") return null;
    g.status = "done"; g.done_at = iso(now); g.partial = !progress(g).allDone; return g;
  }
  function uncheck(s, gid) { const g = findGoal(s, gid); if (!g || g.status !== "done") return null; g.status = "active"; g.done_at = null; delete g.partial; return g; }

  // ---------- fleet status ----------
  function fleetStatus(s, fl) {
    const open = active(s).flatMap((g) => g.subtasks.filter((t) => !t.done).map((t) => ({ g, t })));
    return (fl || []).map((a) => {
      const mine = open.filter((x) => x.t.agent_id === a.id || x.t.waiting_agent === a.id);
      const review = mine.filter((x) => x.t.agent_id === a.id && (x.t.status === "check" || x.t.status === "redo"));
      const busy = mine.filter((x) => !(x.t.agent_id === a.id && (x.t.status === "check" || x.t.status === "redo")));
      const state = review.length ? "review" : busy.length ? "busy" : "idle";
      return Object.assign({}, a, { state, busy: busy.length, review: review.length, waiting: mine.some((x) => x.t.waiting_agent === a.id && x.t.agent_id !== a.id) });
    });
  }
  function reviewQueue(s) {
    return sortedGoals(s).flatMap((g) => sortedSubs(g).filter((t) => !t.done && (t.status === "check" || t.status === "redo")).map((t) => ({ g, t })));
  }
  function summary(s, fl) {
    const fs = fleetStatus(s, fl), q = reviewQueue(s);
    const bn = sortedGoals(s).flatMap((g) => sortedSubs(g).filter((t) => t.bottleneck && !t.done).map((t) => ({ g, t })))[0] || null;
    return { goals: active(s).length, done: doneToday(s).length, busy: fs.filter((a) => a.state === "busy").length, idle: fs.filter((a) => a.state === "idle").length,
      review: q.length, agentsReview: fs.filter((a) => a.state === "review").length, bottleneck: bn, fleet: fs.length };
  }
  // Idle agents: "Assign next toward [goal]", using the agent's own project goal when it has one today.
  function idleSuggestions(s, fl) {
    const goals = sortedGoals(s);
    return fleetStatus(s, fl).filter((a) => a.state === "idle").map((a) => {
      const room = (x) => x.subtasks.length < MAX_SUBS;
      const g = goals.find((x) => room(x) && x.subtasks.some((t) => t.agent_id === a.id)) || goals.find((x) => room(x) && x.subtasks.some((t) => t.type === a.type))
        || goals.find((x) => room(x) && x.plan_id === a.plan_id) || goals.find(room) || null;
      return { agent: a, goal: g, text: g ? TYPES[a.type].tpl(trimEnd(g.text)) : "" };
    });
  }
  function assignIdle(s, agentId, gid, fl, text) {
    const a = findAgent(fl, agentId), g = findGoal(s, gid); if (!a || !g) return null;
    return addSub(g, { type: a.type, agent_id: a.id, text: text || TYPES[a.type].tpl(trimEnd(g.text)), status: "working", started_at: iso() }, fl);
  }

  // ---------- overnight: the morning review queue ----------
  function overnight(s, now) {
    const subs = active(s).concat(doneToday(s, now)).flatMap((g) => g.subtasks.filter((t) => t.night).map((t) => ({ g, t })));
    return { all: subs, back: subs.filter((x) => x.t.night_done && !x.t.done), done: subs.filter((x) => x.t.night_done && x.t.done),
      open: subs.filter((x) => !x.t.night_done && !x.t.done) };
  }
  const codeOf = (i) => `T${i + 1}`;
  function overnightPrompt(s, fl) {
    const subs = overnight(s).open.slice(0, 9);
    const L = ["Overnight work for my ORKodoro goals.", "", "While I sleep, work on these tasks. Draft only: never post, send, book or pay without my OK.",
      ...subs.map((x, i) => { const a = findAgent(fl, x.t.agent_id); return `${codeOf(i)}. ${trimEnd(x.t.text)}${a ? ` (${a.role})` : ""}. Goal: ${trimEnd(x.g.text)}${x.g.done_when ? `, done when ${trimEnd(x.g.done_when).toLowerCase()}` : ""}.`; }),
      "", "In the morning, reply in exactly this format so I can paste it into ORKr:",
      `2. Done: one finished task per line, starting with its code, like "- ${subs.length ? codeOf(0) : "T1"}: what you did"`,
      "4. Blocked: one item per line, starting with \"- \" (or \"none\")",
      "6. Notes: one or two lines", "", "Only list a task as done if you actually finished it. Keep it under 250 words."];
    return L.join("\n");
  }
  const stem = (w) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, "") : w);
  const words = (x) => String(x).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !/^(the|and|for|with|from|this|that|your|my)$/.test(w)).map(stem);
  function doneLines(text) {
    const L = String(text || "").split(/\r?\n/); let on = false; const out = [];
    L.forEach((l) => {
      const h = /^\s*(?:\d\.\s*)?\**\s*([A-Za-z ]{3,20})\**\s*:\s*(.*)$/.exec(l);
      if (h && /^\s*\d\./.test(l)) { on = /^done|completed?/i.test(h[1].trim()); if (on && h[2].trim()) out.push(h[2].trim()); return; }
      if (on && /^\s*[-*•]\s+/.test(l)) out.push(l.replace(/^\s*[-*•]\s+/, "").trim());
    });
    return out.filter(Boolean);
  }
  function parseMorning(s, text) {
    const subs = overnight(s).open.slice(0, 9), lines = doneLines(text), hit = [];
    lines.forEach((d) => {
      const m = /^\s*t(\d)\b/i.exec(d); if (m && subs[+m[1] - 1]) { const x = subs[+m[1] - 1]; if (!hit.includes(x)) hit.push(x); return; }
      const dw = new Set(words(d)); let best = null, score = 0;
      subs.forEach((x) => { const tw = words(x.t.text); if (!tw.length) return; const sc = tw.filter((w) => dw.has(w)).length / tw.length; if (sc > score) { score = sc; best = x; } });
      if (best && score >= 0.6 && !hit.includes(best)) hit.push(best);
    });
    const notes = (/(?:^|\n)\s*6\.\s*Notes?\s*:\s*(.+)/i.exec(String(text || "")) || [])[1] || "";
    return { found: lines.length > 0, lines, matched: hit.map((x) => ({ gid: x.g.id, sid: x.t.id, text: x.t.text, plan_id: x.t.plan_id || x.g.plan_id })), notes: clip(notes, 300) };
  }
  // Morning check-in: what came back overnight goes to Check it (your review), never straight to Done.
  function applyMorning(s, parsed, now) {
    const at = iso(now), byPlan = {};
    parsed.matched.forEach((m) => {
      const { t } = sub(s, m.gid, m.sid); if (!t || t.done) return;
      t.night_done = true; t.night_at = at; t.rounds.push({ at, kind: "night", note: "" }); t.status = "check";
      if (m.plan_id) (byPlan[m.plan_id] = byPlan[m.plan_id] || []).push(t.text);
    });
    return { count: parsed.matched.length, byPlan };
  }

  // ---------- prompts (context is carried into every one) ----------
  const squash = (x) => String(x || "").replace(/\s+/g, " ").trim();
  function myNotes(t) {
    const ctx = squash(t.context), out = [];
    (Array.isArray(t.notes) ? t.notes : []).forEach((n) => {
      if (!n || typeof n !== "object" || n.by !== "You") return;
      const text = String(n.text || "").trim(); if (!text) return;
      if (ctx && ctx.includes(squash(text))) return;
      if (!out.some((x) => squash(x) === squash(text))) out.push(text);
    });
    return out;
  }
  function ctxLines(g, t) {
    // A task under no goal gets no "Goal: Not under a goal." line in its prompt (all users); the agent only needs real goals.
    const L = isLoose(g) ? [] : [`Goal: ${trimEnd(g.text)}.`]; if (g.done_when) L.push(`Done when: ${trimEnd(g.done_when)}.`);
    if (t.done_when) L.push(`Done looks like: ${trimEnd(t.done_when)}.`);
    if (t.context) L.push(`Context so far: ${trimEnd(t.context)}.`);
    const past = (Array.isArray(t.rounds) ? t.rounds : []).filter((r) => r.note).slice(-2).map((r) => `${ROUND_KINDS[r.kind]}: ${trimEnd(r.note)}`);
    if (past.length) L.push(`Earlier rounds: ${past.join("; ")}.`);
    // The person's own notes on this task (added when creating it, or later with "Add a note"), so a copied prompt carries
    // them too. Same rule as the handoff to a connected agent: only notes by "You". Skipped when Details already has the text.
    const mine = myNotes(t);
    if (mine.length === 1) L.push(`Notes from me: ${mine[0]}`);
    else if (mine.length > 1) L.push("Notes from me:\n" + mine.map((n) => `- ${n}`).join("\n"));
    return L.join("\n");
  }
  function taskPrompt(g, t, fl) {
    const a = findAgent(fl, t.agent_id), last = !t.done && t.result ? squash(t.result).slice(0, 300) : "";
    return `${a ? `You are my ${a.role}. ` : ""}Today's task: ${trimEnd(t.text)}.${ctxLines(g, t) ? "\n" + ctxLines(g, t) : ""}${last ? "\nLast report on this task: " + last : ""}

Do just this task now. Reply with:
- Result: what you did or drafted
- Needs my OK: anything I must approve, send, post, book or pay (draft it, don't do it)
- Next: the one thing that should happen after this

Keep it under 150 words. Start your reply with this line so I can paste it back into ORKr:
ORKr task ${g.id}/${t.id}`;
  }
  function resultPrompt(g, t, fl) {
    const a = findAgent(fl, t.agent_id);
    return `${a ? `You are my ${a.role}. ` : ""}Please reply in this short format so I can paste it into ORKr.

Task: ${trimEnd(t.text)}

Result: (2 to 6 sentences, or a link or draft)
Status: done | blocked
Needs my OK: (anything I must approve - draft it, don't do it)

Keep it under 150 words.`;
  }
  function followUpPrompt(g, t, fl) {
    const a = findAgent(fl, t.agent_id);
    return `${a ? `${a.role}, quick` : "Quick"} follow-up on this task: ${trimEnd(t.text)}.${ctxLines(g, t) ? "\n" + ctxLines(g, t) : ""}

1. Status: done, still working, or stuck?
2. Show what you did: paste the draft, the link, or a short summary.
3. What's left, and what you'll do next.
4. Anything you need from me.

Keep it short. Don't start anything new until I confirm.`;
  }
  function fixPrompt(g, t, fl, fix) {
    fix = fix || {}; const a = findAgent(fl, t.agent_id);
    const what = clip(fix.what, 300) || "[what was wrong: missing, off-target, wrong format, or made up]";
    const dir = clip(fix.direction, 400) || "[the clarified direction: what good looks like, the format, and what to avoid]";
    return `${a ? `${a.role}, let's` : "Let's"} redo this task: ${trimEnd(t.text)}.${ctxLines(g, t) ? "\n" + ctxLines(g, t) : ""}

What went wrong: ${what}
Clarified direction: ${dir}

Before you start, restate the task in one line and tell me the format you'll return. If anything is still unclear, ask me one question instead of guessing. Then redo it. Draft only: never post, send, book or pay without my OK.`;
  }

  // ---------- suggestions: only from your own projects and past check-offs ----------
  const norm = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  // A clean project name from its goal: "Grow my YouTube channel" -> "YouTube channel", "Plan a weekend trip to Big Sur" -> "Weekend trip".
  function projectName(p) {
    const raw = String((p && (p.name || (p.goal && p.goal.statement))) || "Project").trim();
    let x = raw.replace(/^(launch|grow|build|plan|get|make|start|finish|create)\s+/i, "").replace(/^(my|a|an|the|our)\s+/i, "").replace(/^better at\s+/i, "").split(/\s+(?:and|to|in|by|for)\s+/i)[0].trim();
    if (!x) x = raw;
    return clip(x[0].toUpperCase() + x.slice(1), 36);
  }
  const short = projectName;
  function areaOf(p) {
    const t = `${p.goal && p.goal.statement} ${p.pack || ""} ${p.team_pack || ""}`.toLowerCase();
    if (p.trip || /\btrip|travel|vacation|hawaii|getaway/.test(t)) return "trip";
    if (/golf/.test(t)) return "golf";
    if (/dinner|meal|recipe|grocer/.test(t)) return "dinner";
    return null;
  }
  function suggestions(s, plans, fl, now, max) {
    now = now || new Date(); const today = dayKey(now);
    const taken = new Set(active(s).map((g) => norm(g.text))), dis = s.dismissed.day === today ? new Set(s.dismissed.keys) : new Set();
    const out = [], push = (x) => { if (!x.text || taken.has(norm(x.text)) || dis.has(x.key) || out.some((y) => y.key === x.key || norm(y.text) === norm(x.text))) return; out.push(x); };
    const live = (plans || []).filter((p) => p && !p.archived && Array.isArray(p.agents) && p.agents.length);
    // 1. Active projects: the next milestone that isn't done.
    live.forEach((p) => {
      const ms = ((p.progress && p.progress.milestones) || []).filter((m) => !m.done).sort((a, b) => Date.parse(a.due || a.date || 0) - Date.parse(b.due || b.date || 0))[0];
      if (ms) push({ key: `ms:${p.id}:${norm(ms.text)}`, text: clip(new RegExp(short(p).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(ms.text) ? ms.text : `${short(p)}: ${ms.text}`, 140), done_when: clip(`${trimEnd(ms.text)} is done`, 160), plan_id: p.id, source: "project", why: `Next milestone in ${short(p)}` });
    });
    // 2. Unfinished sub-tasks from goals you checked off earlier.
    s.goals.filter((g) => g.status === "done" && dayKey(g.done_at) < today).sort((a, b) => Date.parse(b.done_at) - Date.parse(a.done_at)).slice(0, 5).forEach((g) => g.subtasks.filter((t) => !t.done).slice(0, 1).forEach((t) => {
      push({ key: `open:${g.id}:${t.id}`, text: clip(`Finish: ${t.text}`, 140), done_when: clip(`${trimEnd(t.text)} is checked and done`, 160), plan_id: g.plan_id, source: "unfinished", why: `Unfinished from ${new Date(g.done_at).toLocaleDateString("en-US", { weekday: "short" })}`, carry: { gid: g.id, sid: t.id } });
    }));
    // 3. Recurring areas you have plans for (golf, trips, dinners).
    live.concat((plans || []).filter((p) => p && p.trip)).forEach((p) => { const a = areaOf(p); const tp = a && TEMPLATES.find((x) => x.area === a); if (tp) push({ key: `area:${a}`, text: tp.text, done_when: tp.done_when, plan_id: p.id, area: a, source: "area", why: `Recurring: ${a}`, template: tp.id }); });
    // 4. Goals you've checked off on 2 or more days.
    const counts = {}; s.goals.filter((g) => g.status === "done").forEach((g) => { const k = norm(g.text); counts[k] = counts[k] || { g, days: new Set() }; counts[k].days.add(dayKey(g.done_at)); });
    Object.values(counts).filter((c) => c.days.size >= 2).forEach((c) => push({ key: `again:${norm(c.g.text)}`, text: c.g.text, done_when: c.g.done_when, plan_id: c.g.plan_id, source: "habit", why: `Checked off on ${c.days.size} days` }));
    // 5. Idle agents with no goal today.
    const goalsToday = active(s);
    if (!goalsToday.length) fleetStatus(s, fl).filter((a) => a.state === "idle").slice(0, 1).forEach((a) => {
      const p = live.find((x) => x.id === a.plan_id); if (!p) return;
      push({ key: `idle:${a.id}`, text: clip(`Give ${a.role} its next task`, 140), done_when: clip(`${a.role} has delivered its next draft and I checked it`, 160), plan_id: p.id, source: "idle", why: `${a.role} is idle in ${short(p)}`, agent_id: a.id });
    });
    return out.slice(0, max || 4);
  }
  function dismiss(s, key, now) { const d = dayKey(now); if (s.dismissed.day !== d) s.dismissed = { day: d, keys: [] }; if (!s.dismissed.keys.includes(key)) s.dismissed.keys.push(key); }
  function accept(s, sug, fl, now, edits) {
    const tp = sug.template ? TEMPLATES.find((x) => x.id === sug.template) : null;
    const g = addGoal(s, { text: (edits && edits.text) || sug.text, done_when: (edits && edits.done_when != null ? edits.done_when : sug.done_when), plan_id: sug.plan_id, area: sug.area, source: sug.source,
      subs: tp ? tp.subs : sug.carry ? [] : sug.agent_id ? [{ agent_id: sug.agent_id, type: (findAgent(fl, sug.agent_id) || {}).type }] : [] }, fl, now);
    if (sug.carry) { const old = findGoal(s, sug.carry.gid), t = findSub(old, sug.carry.sid); if (t) { addSub(g, Object.assign({}, t, { id: null, status: t.status === "done" ? "assigned" : t.status, rounds: t.rounds.slice() }), fl); t.carried_to = g.id; } }
    return g;
  }
  function fromTemplate(s, id, fl, now, planId) {
    const tp = TEMPLATES.find((x) => x.id === id); if (!tp) throw new Error("NO_TEMPLATE");
    return addGoal(s, { text: tp.text, done_when: tp.done_when, area: tp.area, source: "template", plan_id: planId || null, subs: tp.subs }, fl, now);
  }

  // ---------- migration: an open per-project ORKodoro round becomes a goal in Today's Work ----------
  function migratePlans(s, plans, now) {
    let n = 0;
    (plans || []).forEach((p) => {
      const o = p && p.orkodoro; if (!o || !Array.isArray(o.tasks)) return;
      const g = addGoal(s, { text: o.outcome || `${short(p)}: round ${o.round || 1}`, done_when: o.outcome ? "Every task is checked and done" : "", plan_id: p.id,
        source: "migrated", example: !!p.example, force: true }, [], now);
      g.created_at = o.started_at || g.created_at; g.round = o.round || 1; g.migrated_from = o.id;
      o.tasks.forEach((t) => {
        const x = addSub(g, { text: t.text, who: t.who, type: t.who === "me" ? "me" : "research", status: t.status, priority: t.priority, bottleneck: t.bottleneck, note: t.note,
          waiting_agent: t.waiting_agent, night: t.night, night_done: t.night_done, rounds: (t.rounds || []).map((r) => (typeof r === "string" ? { at: null, kind: r, note: "" } : r)) }, [], true);
        x.agent_id = t.who === "agent" ? t.agent_id || null : null; x.plan_id = p.id; x.done = t.status === "done" || !!t.done; if (x.done) { x.status = "done"; x.done_at = t.done_at || null; }
        const a = x.agent_id && p.agents.find((y) => y.id === x.agent_id); if (a) x.type = typeOf(a.role);
      });
      p.orkodoro = null; p.ritual_migrated = g.id; n++;
    });
    return n;
  }
  // A goal tied to a project, once checked off, is logged on that project like a finished ORKodoro (Stats, Updates).
  function planRecord(g, planId) {
    const subs = g.subtasks.filter((t) => (t.plan_id || g.plan_id) === planId);
    return { id: g.id, outcome: g.text, started_at: g.created_at, tasks: subs.map((t) => ({ id: t.id, text: t.text, who: t.who, agent_id: t.agent_id, status: t.status, rounds: t.rounds.slice(),
      done: t.done, done_at: t.done_at, night: t.night, night_done: t.night_done, priority: t.priority, bottleneck: t.bottleneck, note: t.note, waiting_agent: t.waiting_agent })) };
  }
  // Calendar: goals in progress today show on their project's calendar.
  function liveEvents(s, planId, now) {
    return active(s).filter((g) => g.plan_id === planId || g.subtasks.some((t) => t.plan_id === planId))
      .map((g) => ({ k: "orkodoro", date: iso(now), label: `Today's Work: ${g.text} (${progress(g).done} of ${progress(g).total} done)` }));
  }

  // Streak: consecutive days with at least one check-off (a sub-task marked done or a goal checked off).
  // Today without one yet does not break it; the streak is still alive from yesterday.
  function checkDays(s) {
    const days = new Set();
    s.goals.forEach((g) => { if (g.done_at) days.add(dayKey(g.done_at)); g.subtasks.forEach((t) => { if (t.done && t.done_at) days.add(dayKey(t.done_at)); }); });
    return days;
  }
  function streak(s, now) {
    const days = checkDays(s), d = new Date(now || Date.now()); d.setHours(12, 0, 0, 0);
    if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
    let n = 0; while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function checksToday(s, now) {
    const k = dayKey(now); let n = 0;
    s.goals.forEach((g) => { if (g.done_at && dayKey(g.done_at) === k) n++; g.subtasks.forEach((t) => { if (t.done && t.done_at && dayKey(t.done_at) === k) n++; }); });
    return n;
  }
  const API = { TAGLINE, AREAS, OTHER_AREA, areaFor, areaByKey, projectName, streak, checksToday, KEY, MAX_GOALS, MIN_GOALS, MAX_SUBS, BRAND, HEADING, LINE, TIPS, STATUSES, ROUND_KINDS, PRIORITY, TYPES, TEMPLATES, dayKey, typeOf,
    fresh, load, fleet, agentFor, active, doneToday, findGoal, addGoal, editGoal, removeGoal, addSub, removeSub, moveSub, setStatus, logRound, undoRound, markDone, setOwner,
    setPriority, setBottleneck, setNight, setContext, progress, sortedSubs, sortedGoals, checkOff, uncheck, fleetStatus, reviewQueue, summary, idleSuggestions,
    assignIdle, overnight, overnightPrompt, parseMorning, applyMorning, taskPrompt, resultPrompt, followUpPrompt, fixPrompt, setResult, suggestions, dismiss, accept, fromTemplate,
    migratePlans, planRecord, liveEvents };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else root.OrkrRitual = API;
})(typeof window !== "undefined" ? window : globalThis);
