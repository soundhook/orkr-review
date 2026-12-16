/* ORKr ops: the "living plan" logic. Setup steps, roster status and health, weekly pulse, progress toward the
   success criteria, first-week calendar, examples and tips, prompt refinement, and plan management.
   Pure functions on plan objects. Works in the browser (window.OrkrOps) and in Node (tests). Rule-based, not AI. */
(function (root) {
  "use strict";
  const DAY = 86400000;
  const iso = (d) => (d instanceof Date ? d : new Date(d)).toISOString();
  const pad = (n) => String(n).padStart(2, "0");
  const toLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const at9 = (d, add) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + (add || 0), 9, 0);

  // ---------- platforms: where "Open your platform" goes (just opens the site) ----------
  const PLATFORM_URL = { grok: "https://grok.com", claude: "https://claude.ai", instaclaw: "https://instaclaw.io", gemini: "https://gemini.google.com", other: null };
  const SETUP_STEPS = [
    { k: "copied", label: "Copy the starter prompt" },
    { k: "opened", label: "Open {platform}" },
    { k: "pasted", label: "Paste it as the agent's instructions" },
    { k: "created", label: "Come back and mark it created" }
  ];

  function ensure(a) {
    a.setup = a.setup || { copied: false, opened: false, pasted: false, created: false, created_at: null, win_done: false };
    a.runs = a.runs || [];
    a.log = a.log || [];
    a.ratings = a.ratings || [];
    return a;
  }
  function ensurePlan(p) {
    p.agents.forEach(ensure);
    p.pulses = p.pulses || [];
    p.progress = p.progress || null;
    p.archived = !!p.archived;
    return p;
  }
  function setStep(agent, k, on, now) {
    ensure(agent); agent.setup[k] = !!on;
    if (k === "created") agent.setup.created_at = on ? iso(now || new Date()) : null;
    // Ticking a later step implies the earlier ones were done.
    if (on) { const idx = SETUP_STEPS.findIndex((s) => s.k === k); SETUP_STEPS.slice(0, idx).forEach((s) => { agent.setup[s.k] = true; }); }
    return agent;
  }
  const isCreated = (a) => !!(a.setup && a.setup.created);

  // ---------- guided setup ----------
  function coreCount(plan) { return Math.min(plan.agents.length, plan.goal.capacity === "low" ? 2 : 3); }
  function guide(plan) {
    ensurePlan(plan);
    const core = plan.agents.slice(0, coreCount(plan));
    const later = plan.agents.slice(core.length);
    const current = core.find((a) => !isCreated(a)) || null;
    const winFor = core.find((a) => isCreated(a) && !a.setup.win_done) || null;
    return { core, later, current, winFor, coreDone: core.every(isCreated), doneCount: core.filter(isCreated).length, index: current ? core.indexOf(current) : -1 };
  }
  function immediateWin(agent) {
    return { title: `Send this first task to your ${agent.role} now`, minutes: 5, text: agent.first_task, after: "Then read the reply and note one thing it got right or wrong." };
  }

  // ---------- roster: status and health (all self-reported) ----------
  const STATUS = { not_setup: "Not set up", setup: "Set up", active: "Active", attention: "Needs attention" };
  const STATUS_ORDER = ["not_setup", "setup", "active", "attention"];
  function health(agent, now) {
    ensure(agent); now = now ? new Date(now) : new Date();
    if (!isCreated(agent)) return { score: null, label: "Not set up", level: "none" };
    const recent = agent.runs.filter((r) => now - new Date(r.date) <= 21 * DAY);
    const rating = agent.ratings.length ? agent.ratings[agent.ratings.length - 1].n : null;
    if (!recent.length && rating == null) return { score: null, label: "No reports yet", level: "none" };
    let s = 60;
    s += Math.min(3, recent.filter((r) => r.ok).length) * 12;
    s -= recent.filter((r) => !r.ok).length * 20;
    if (rating != null) s += (rating - 3) * 12;
    s = Math.max(0, Math.min(100, s));
    return { score: s, label: s >= 70 ? "Healthy" : s >= 40 ? "OK" : "Needs attention", level: s >= 70 ? "good" : s >= 40 ? "ok" : "low" };
  }
  function lastRun(agent) { ensure(agent); const ok = agent.runs.filter((r) => r.ok); return ok.length ? ok[ok.length - 1].date : null; }
  // A status the person set by hand wins until something newer is reported (a run, a stuck flag, or setup).
  function statusSetActive(agent) {
    const st = agent.status_set; if (!st || !STATUS[st.k]) return false;
    const t = Date.parse(st.at), runs = agent.runs.map((r) => Date.parse(r.date));
    const newer = [...runs, Date.parse(agent.stuck_at || ""), Date.parse(agent.setup.created_at || "")].filter((x) => !isNaN(x) && x > t);
    return !newer.length;
  }
  function status(agent, now) {
    ensure(agent); now = now ? new Date(now) : new Date();
    if (statusSetActive(agent)) return agent.status_set.k;
    if (!isCreated(agent)) return "not_setup";
    const h = health(agent, now);
    if (h.level === "low") return "attention";
    if (agent.stuck_at && now - new Date(agent.stuck_at) <= 7 * DAY) return "attention";
    const lr = lastRun(agent);
    if (lr && now - new Date(lr) <= 10 * DAY) return "active";
    const since = agent.setup.created_at ? now - new Date(agent.setup.created_at) : 0;
    if (since > 10 * DAY) return "attention";       // set up a while ago but no runs reported
    return "setup";
  }
  // ---------- agent drafts: edits wait as "pending" until the person pastes the new instructions and marks them applied ----------
  const DRAFT_FIELDS = ["role", "purpose", "platform", "status", "notes"];
  function current(agent) { return { role: agent.role, purpose: agent.purpose, platform: agent.platform, status: status(agent), notes: agent.notes || "" }; }
  function setDraft(agent, changes, now) {
    ensure(agent);
    const cur = current(agent), d = Object.assign({}, agent.draft || {});
    DRAFT_FIELDS.forEach((k) => {
      if (!(k in changes)) return;
      const v = typeof changes[k] === "string" ? changes[k].trim() : changes[k];
      if (k === "role" && !v) return;
      if (v === cur[k] || (v === "" && !cur[k])) delete d[k]; else d[k] = v;
    });
    const keys = Object.keys(d).filter((k) => DRAFT_FIELDS.includes(k));
    if (!keys.length) { delete agent.draft; return null; }
    d.updated_at = iso(now || new Date()); d.copied_at = agent.draft && agent.draft.copied_at && sameDraft(agent.draft, d) ? agent.draft.copied_at : null;
    agent.draft = d; return d;
  }
  function sameDraft(a, b) { return DRAFT_FIELDS.every((k) => a[k] === b[k]); }
  const hasDraft = (agent) => !!(agent.draft && DRAFT_FIELDS.some((k) => k in agent.draft));
  // Only fields that change the agent's instructions need a re-paste. Status and notes are ORKr-side.
  const needsPaste = (agent) => hasDraft(agent) && ["role", "purpose", "platform", "notes"].some((k) => k in agent.draft);
  function pendingCount(plan) { return plan.agents.filter(hasDraft).length; }
  function nextCheckin(plan, now) {
    ensurePlan(plan); now = now ? new Date(now) : new Date();
    const last = plan.pulses.length ? new Date(plan.pulses[plan.pulses.length - 1].date) : null;
    const created = plan.agents.filter(isCreated).map((a) => new Date(a.setup.created_at)).sort((a, b) => a - b)[0];
    const base = last || created; if (!base) return { date: null, due: false, label: "After your first agent is set up" };
    const d = at9(base, 7);
    return { date: toLocal(d), due: d <= now, label: d <= now ? "Due now" : d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }) };
  }
  function roster(plan, now) {
    ensurePlan(plan);
    const nc = nextCheckin(plan, now);
    return plan.agents.map((a, i) => ({ id: a.id, n: i + 1, role: a.role, role_id: a.role_id, platform: a.platform || plan.goal.platform || "grok", pending: hasDraft(a), status: status(a, now), statusLabel: STATUS[status(a, now)], health: health(a, now), lastRun: lastRun(a), next: isCreated(a) ? nc.label : "After setup", later: i >= coreCount(plan), notes: a.log.length }));
  }
  function logRun(agent, ok, now) { ensure(agent).runs.push({ date: iso(now || new Date()), ok: !!ok }); return agent; }
  function addLog(agent, kind, text, now) {
    const t = String(text || "").trim(); if (!t) throw new Error("EMPTY");
    ensure(agent).log.unshift({ id: "log-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), kind: kind === "outcome" ? "outcome" : "note", text: t.slice(0, 1000), date: iso(now || new Date()) });
    return agent;
  }

  // ---------- weekly pulse ----------
  function weekKey(d) { d = new Date(d); const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-W${pad(Math.ceil(((t - y) / DAY + 1) / 7))}`; }
  function pulseQuestions(plan) {
    ensurePlan(plan);
    const qs = [];
    const core = coreCount(plan);
    plan.agents.forEach((a, i) => {
      if (!isCreated(a)) { if (i < core) qs.push({ id: `setup:${a.id}`, type: "yesno", agentId: a.id, text: `Did you set up your ${a.role}?` }); return; }
      const r = a.suggested_routines[0];
      qs.push({ id: `run:${a.id}`, type: "yesno", agentId: a.id, text: r ? `Did you run the ${a.role} "${r.name}" this week?` : `Did you use your ${a.role} this week?` });
      qs.push({ id: `rate:${a.id}`, type: "rate", agentId: a.id, text: `How helpful was the ${a.role}?` });
    });
    if (plan.progress && plan.progress.target != null) qs.push({ id: "progress", type: "number", text: `Where are you now? (${plan.progress.unit || "number"})` });
    return qs;
  }
  function applyPulse(plan, answers, now) {
    ensurePlan(plan); now = now ? new Date(now) : new Date();
    const find = (id) => plan.agents.find((a) => a.id === id);
    Object.entries(answers || {}).forEach(([qid, v]) => {
      const [kind, id] = qid.split(":"); const a = id ? find(id) : null;
      if (kind === "setup" && a && v === "yes") setStep(a, "created", true, now);
      else if (kind === "run" && a && (v === "yes" || v === "no")) logRun(a, v === "yes", now);
      else if (kind === "rate" && a && +v >= 1 && +v <= 5) a.ratings.push({ date: iso(now), n: +v });
      else if (kind === "progress" && v !== "" && v != null && !isNaN(+v)) logProgress(plan, +v, "Weekly pulse", now);
    });
    plan.pulses.push({ date: iso(now), week: weekKey(now), answers: Object.assign({}, answers) });
    return plan;
  }
  function pulseDoneThisWeek(plan, now) { ensurePlan(plan); const w = weekKey(now || new Date()); return plan.pulses.some((p) => p.week === w); }

  // ---------- progress toward success criteria ----------
  function parseTarget(text) {
    const t = String(text || "");
    const m = /(\$)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|K|m|M)?\b\s*([a-zA-Z][a-zA-Z-]*(?:\s+[a-zA-Z][a-zA-Z-]*)?)?/.exec(t);
    if (!m) return null;
    let n = parseFloat(m[2].replace(/,/g, "")); if (m[3]) n *= /k/i.test(m[3]) ? 1000 : 1000000;
    const down = /\b(under|below|less than|lower|lose|drop|down to|reduce|cut)\b/i.test(t.slice(0, m.index + m[0].length));
    const stop = /^(and|a|an|the|by|in|of|to|for|this|per|each|with|on)$/i;
    let unit = (m[4] || "").split(/\s+/).filter((w, i, arr) => !stop.test(w) && !(i > 0 && stop.test(arr[i - 1]))).slice(0, 2).join(" ");
    if (m[1]) unit = unit ? "$ " + unit : "$";
    if (!unit) { const before = t.slice(0, m.index).trim().split(/\s+/).slice(-3).join(" ").replace(/\b(under|below|to|than|less|lower)\b/gi, "").trim(); unit = before || "points"; }
    if (n === 0 && !down) return null;   // "0 missed deadlines" reads better as milestones
    return { target: n, unit, direction: down ? "down" : "up" };
  }
  function initProgress(plan) {
    if (plan.progress) return plan.progress;
    const t = parseTarget(plan.goal.success_criteria);
    plan.progress = { target: t ? t.target : null, unit: t ? t.unit : "", direction: t ? t.direction : "up", start: null, log: [], milestones: [] };
    return plan.progress;
  }
  function logProgress(plan, value, note, now) {
    const p = initProgress(plan); const v = +value; if (isNaN(v)) throw new Error("NOT_A_NUMBER");
    if (p.start == null) p.start = p.direction === "down" ? v : 0;
    p.log.push({ date: iso(now || new Date()), value: v, note: String(note || "").slice(0, 200) });
    return p;
  }
  function percent(plan) {
    const p = plan.progress; if (!p) return null;
    if (p.target != null && p.log.length) {
      const latest = p.log[p.log.length - 1].value;
      let pct;
      if (p.direction === "down") { const s = p.start != null ? p.start : p.log[0].value; pct = s === p.target ? (latest <= p.target ? 100 : 0) : ((s - latest) / (s - p.target)) * 100; }
      else { const s = p.start || 0; pct = p.target === s ? 100 : ((latest - s) / (p.target - s)) * 100; }
      return Math.max(0, Math.min(100, Math.round(pct)));
    }
    if (p.milestones.length) return Math.round((p.milestones.filter((m) => m.done).length / p.milestones.length) * 100);
    return p.target != null ? 0 : null;
  }
  const HORIZON_DAYS = { days: 7, weeks: 42, months: 180 };
  function focusNext(plan, engine, now) {
    ensurePlan(plan); now = now ? new Date(now) : new Date();
    const out = [], p = plan.progress, pct = percent(plan);
    const byRole = (ids) => plan.agents.find((a) => ids.includes(a.role_id) && isCreated(a)) || plan.agents.find((a) => ids.includes(a.role_id));
    const notSet = plan.agents.slice(0, coreCount(plan)).filter((a) => !isCreated(a));
    if (notSet.length) out.push({ k: "setup", text: `Finish setting up your ${notSet[0].role}. Plans move faster once the core agents are running.` });
    plan.agents.filter((a) => status(a, now) === "attention").slice(0, 1).forEach((a) => out.push({ k: "attention", text: `Your ${a.role} needs attention. Run its routine once by hand this week, or tweak its prompt so it is more useful.` }));
    if (!p || !p.log.length) out.push({ k: "log", text: p && p.target != null ? `Log where you are today toward ${p.target.toLocaleString()} ${p.unit}. One number is enough to start.` : "Add a number or a milestone to track, so you can see how far you have come." });
    else {
      const total = HORIZON_DAYS[plan.goal.horizon];
      const elapsed = (now - new Date(plan.created_at || plan.goal.created_at)) / DAY;
      const doer = byRole(["content", "builder", "outreach", "coach", "strategist"]);
      const watcher = byRole(["analyst", "researcher", "coordinator"]);
      if (total && pct != null && elapsed > 3) {
        const expected = Math.min(100, (elapsed / total) * 100);
        if (pct + 15 < expected) out.push({ k: "behind", text: `You are about ${Math.round(expected - pct)} points behind pace. Have your ${doer ? doer.role : "main agent"} focus on the one task that moves ${p.unit || "the number"} most this week, and drop the rest.` });
        else if (pct > expected + 15) out.push({ k: "ahead", text: `You are ahead of pace. Keep the routine as is, and ask your ${watcher ? watcher.role : "agent"} what is working so you can do more of it.` });
      }
      const L = p.log;
      if (L.length >= 2 && L[L.length - 1].value === L[L.length - 2].value) out.push({ k: "stalled", text: `No change since your last update. Ask your ${watcher ? watcher.role : "agent"} what changed and for one experiment to try this week.` });
      if (pct === 100) out.push({ k: "done", text: "You reached the target. Set the next one, or switch your agents to keep-it-going mode with fewer check-ins." });
    }
    if (engine && engine.phasesFor) { const ph = engine.phasesFor(plan); const i = Math.min(ph.length - 1, Math.floor(((pct || 0) / 100) * ph.length)); out.push({ k: "phase", text: `Phase focus: ${ph[i].name}.` }); }
    return out.slice(0, 4);
  }

  // ---------- first-week calendar ----------
  function firstWeek(plan, now) {
    now = now ? new Date(now) : new Date();
    const core = plan.agents.slice(0, coreCount(plan));
    const [a1, a2, a3] = core, r1 = a1 && a1.suggested_routines[0];
    const days = [
      a1 && `Set up your ${a1.role} and send it the first task.`,
      a2 ? `Set up your ${a2.role} and send it the first task.` : `Read what your ${a1.role} sent back. Note one thing to change.`,
      a1 && `Review what your ${a1.role} found. Copy one useful idea into your notes.`,
      a3 ? `Set up your ${a3.role} and send it the first task.` : r1 ? `Run "${r1.name}" once by hand to see how it works.` : "Run one routine by hand.",
      plan.trip ? "Log the first prices you see in the savings tracker." : "Log your first progress number toward your goal.",
      `Refine one starter prompt with your niche and style.`,
      "Do your weekly pulse: tick what ran, rate each agent, and log your number."
    ];
    return days.map((text, i) => ({ day: i + 1, text, when: toLocal(at9(now, i + 1)), sourceKey: `${plan.id}:week1:d${i + 1}` }));
  }

  // ---------- teach by doing: examples and tips ----------
  const EX = {
    coordinator: (g) => [["you", `Quick update on "${g}": I finished yesterday's task but I'm stuck on the next one. What should I focus on today?`], ["agent", "Today: 1) Spend 30 minutes on the stuck item, and tell me what is blocking it. 2) One small task that moves the number. 3) Log your progress. Is the blocker time or information?"]],
    researcher: (g) => [["you", `What changed this week that matters for "${g}"? Links please.`], ["agent", "3 things: 1) [finding] (link). 2) [finding] (link). 3) [finding] (link). Biggest opportunity: #2, because it fits what you already do. Confidence: medium. Want a deeper look at #2?"]],
    strategist: (g) => [["you", `Here's what the research found. What's the plan for "${g}" this month?`], ["agent", "One focus: [the option with the best payoff for your time]. Why: it builds on what is already working. 3 steps this week. What I would not do yet: [the tempting distraction]. Agree, or want two other options?"]],
    content: (g) => [["you", "Draft 3 short post ideas from this week's research. My style is casual and practical."], ["agent", "1) [Hook] + one practical tip. 2) [Hook] + a before and after. 3) [Hook] + a quick story. Draft of #1 below, about 80 words. These are drafts only: tell me which to polish, and nothing gets posted without your OK."]],
    outreach: (g) => [["you", "Draft a short intro message to someone who could help, from my notes."], ["agent", "Draft (62 words): Hi [name], I liked your [specific thing]. I'm working on [goal] and would value 10 minutes of advice on [one question]. No pressure if now's not good. Want it warmer or shorter? I won't send anything."]],
    inbox: (g) => [["you", "Sort what came in today and draft replies for anything urgent."], ["agent", "2 need you today: [sender] about [topic] (reply drafted) and [sender] about [deadline]. 5 can wait. 9 look like newsletters, so archive? Drafts are ready for you to review and send."]],
    analyst: (g) => [["you", "Here are this week's numbers. What do they say?"], ["agent", "Up: [metric] +12% vs last week. Flat: [metric]. Down: [metric], likely because [reason]. One change to try: [specific]. I need last month's [number] to compare. Can you paste it?"]],
    builder: (g) => [["you", "I want to add [feature]. Where do I start?"], ["agent", "Smallest version first: 1) [step]. 2) [step]. 3) A test you can run in 5 minutes. Risk: [one thing]. Keep keys and passwords out of this chat. Want the step 1 checklist?"]],
    coach: (g) => [["you", "I skipped two sessions this week. Help me get back on track."], ["agent", "No problem, that happens. Let's make it smaller: 2 short sessions this week, [days]. First one is just [easy version]. What time works tomorrow? I'll check in after."]],
    scheduler: (g) => [["you", "Find time this week for 3 focused sessions."], ["agent", "Options: Tue 7:00 to 7:45 AM, Thu 12:30 to 1:15 PM, Sat 9:00 to 10:00 AM. Want me to draft the calendar holds? You'll accept them yourself."]],
    monitor: (g) => [["you", "Anything I should know about this week?"], ["agent", "One thing: [change] (link). It could affect [part of your goal]. No action needed yet. I'll flag it again only if it grows."]]
  };
  const TIPS = {
    coordinator: "Talk to it like a chief of staff. Give it a quick status, even a messy one, and ask for today's top 3. Tell it when priorities change.",
    researcher: "Ask a question, not a topic: \"What changed this week in X, with links\" beats \"research X\". Ask for a confidence level, and check the key claims.",
    strategist: "Give it constraints (time, money, what you won't do) and ask for one recommendation with the reason, not a list of ideas.",
    content: "Paste 2 examples of your own writing so it learns your voice. Ask for drafts, then edit. You always approve before anything is posted.",
    outreach: "Give it the person's context and your one ask. Ask for short, specific messages. You send them yourself.",
    inbox: "Start read-only if you can. Ask it to sort and draft, never to send. Tell it which senders always matter.",
    analyst: "Paste the same numbers each week in the same format. Ask what changed and what to try next, not just a summary.",
    builder: "Describe what done looks like, and ask for the smallest version first. Keep keys and passwords out of the chat.",
    coach: "Be honest about missed days. Ask it to make the plan smaller when life gets busy, not to push harder.",
    scheduler: "Tell it your fixed times and energy levels. Let it suggest slots. You accept invites yourself.",
    monitor: "Tell it what counts as important so it stays quiet otherwise. Alerts only, no actions."
  };
  function exampleFor(agent, plan) { const f = EX[agent.role_id]; return f ? f(plan.goal.statement) : [["you", "Here's where I am. What should I do next?"], ["agent", "Next: [one clear step]. Why: [reason]. Anything blocking you?"]]; }
  function tipFor(agent) { return TIPS[agent.role_id] || "Be specific about what you want back, how long, and in what format. Tell it when it gets something wrong."; }

  // ---------- prompt refinement (template-based) ----------
  const REFINE_START = "About me (added with ORKr):", REFINE_END = "(End of About me)";
  function refinePrompt(prompt, opts) {
    const o = opts || {};
    const lines = [];
    if (o.niche) lines.push(`- My niche: ${String(o.niche).trim()}. Make every suggestion specific to it, not generic.`);
    if (o.audience) lines.push(`- Who it is for: ${String(o.audience).trim()}.`);
    if (o.style) lines.push(`- My style: ${String(o.style).trim()}. Match it in anything you draft.`);
    if (o.avoid) lines.push(`- Avoid: ${String(o.avoid).trim()}.`);
    const base = String(prompt).replace(new RegExp(`\\n*${REFINE_START.replace(/[()]/g, "\\$&")}[\\s\\S]*?${REFINE_END.replace(/[()]/g, "\\$&")}`), "").trimEnd();
    if (!lines.length) return base;
    return `${base}\n\n${REFINE_START}\n${lines.join("\n")}\n${REFINE_END}`;
  }

  // ---------- "My goal changed": refresh one agent, keep its history ----------
  function refreshAgent(plan, agentId, engine, what, goalPatch) {
    ensurePlan(plan);
    if (goalPatch) {
      if (goalPatch.statement && goalPatch.statement.trim()) plan.goal.statement = goalPatch.statement.trim().slice(0, 400);
      if (goalPatch.success != null) plan.goal.success_criteria = String(goalPatch.success).trim().slice(0, 300);
      if (!plan.trip) plan.goal.domain = engine.domainFor(engine.normalize({ goal: plan.goal.statement, success: plan.goal.success_criteria })).id;
      if (goalPatch.success != null && plan.progress && !plan.trip) { const t = parseTarget(plan.goal.success_criteria); if (t) Object.assign(plan.progress, { target: t.target, unit: t.unit, direction: t.direction }); }
    }
    const i = plan.agents.findIndex((a) => a.id === agentId); if (i < 0) return null;
    const old = plan.agents[i], fresh = engine.agentForPlan(plan, old.role_id);
    const keep = { id: old.id, role: old.role, status: old.status, notes: old.notes, setup: old.setup, runs: old.runs, log: old.log, ratings: old.ratings };
    const next = Object.assign({}, old);
    if (what.prompt) { next.starter_prompt = fresh.starter_prompt; next.starter_custom = false; next.purpose = fresh.purpose; next.first_task = fresh.first_task; }
    if (what.routines) next.suggested_routines = fresh.suggested_routines;
    Object.assign(next, keep);
    next.refreshed_at = new Date().toISOString();
    plan.agents[i] = next;
    return next;
  }

  // ---------- plans: archive, duplicate as template ----------
  function duplicateAsTemplate(plan) {
    const c = JSON.parse(JSON.stringify(plan));
    c.id = "plan-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    c.goal.statement = plan.goal.statement;
    c.template_of = plan.id; c.archived = false; c.saved = true; c.pulses = []; c.skipped_reminders = [];
    c.progress = plan.progress ? { target: plan.progress.target, unit: plan.progress.unit, direction: plan.progress.direction, start: null, log: [], milestones: (plan.progress.milestones || []).map((m) => ({ text: m.text, done: false })) } : null;
    const off = new Set(plan.sleep_off || []); c.checkins = []; c.sleep_off = [];
    c.agents.forEach((a, i) => { const was = plan.agents[i] && off.has(plan.agents[i].id); a.id = a.role_id + "-" + Math.random().toString(36).slice(2, 8); if (was) c.sleep_off.push(a.id); a.stuck_at = null; a.setup = null; a.runs = []; a.log = []; a.ratings = []; a.status = "suggested"; ensure(a); });
    if (c.trip) { c.trip.done = {}; c.trip.items = (c.trip.items || []).map((x) => ({ id: x.id, label: x.label, kind: x.kind, first: null, booked: null, booked_at: null })); c.trip.depart = null; }
    c.created_at = c.updated_at = c.goal.created_at = new Date().toISOString();
    return c;
  }
  function summary(plan, now) {
    ensurePlan(plan);
    const r = roster(plan, now);
    return { id: plan.id, goal: plan.goal.statement, archived: plan.archived, agents: r.length, setUp: r.filter((x) => x.status !== "not_setup").length, attention: r.filter((x) => x.status === "attention").length, pct: percent(plan), next: nextCheckin(plan, now).label };
  }

  function fmt(v, unit) { const n = Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 }); return unit && unit[0] === "$" ? `$${n}${unit.slice(1)}` : `${n}${unit ? " " + unit : ""}`; }

  // ---------- "Where am I?" answer parser (best effort, rule-based) ----------
  const NUM_RX = /(\$)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|K|m|M)?(?![\d%])(?!\s*%)/g;
  function firstNumber(text) {
    let m; NUM_RX.lastIndex = 0;
    while ((m = NUM_RX.exec(text))) {
      const after = text.slice(m.index + m[0].length, m.index + m[0].length + 2);
      if (/^\s*%/.test(after)) continue;
      let n = parseFloat(m[2].replace(/,/g, "")); if (isNaN(n)) continue;
      if (m[3]) n *= /k/i.test(m[3]) ? 1000 : 1000000;
      return n;
    }
    return null;
  }
  function sections(text) {
    const out = {}; const rx = /^\s*(?:#+\s*)?\**\s*([1-5])\s*[.)]\s*\**/gm; const idx = []; let m;
    while ((m = rx.exec(text))) idx.push({ n: +m[1], start: m.index, body: m.index + m[0].length });
    idx.forEach((x, i) => { if (!(x.n in out)) out[x.n] = text.slice(x.body, i + 1 < idx.length ? idx[i + 1].start : text.length).trim(); });
    return out;
  }
  function agentMatchers(plan) {
    const last = (r) => r.split(/\s+/).pop().toLowerCase();
    const counts = {}; plan.agents.forEach((a) => { const l = last(a.role); counts[l] = (counts[l] || 0) + 1; });
    return plan.agents.map((a) => {
      const names = [a.role.toLowerCase()]; if (counts[last(a.role)] === 1) names.push(last(a.role));
      return { a, rx: new RegExp(`\\b(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "i") };
    });
  }
  function parseCheckin(text, plan) {
    ensurePlan(plan);
    const t = String(text || "").replace(/\r/g, "");
    const res = { value: null, unknown: false, ran: [], notRan: [], stuck: [], changed: "", working: "", next: "", found: false };
    if (t.trim().length < 10) return res;
    const sec = sections(t);
    // 1. Where I am now
    const s1 = sec[1] || (t.match(/where i am now[^\n]*/i) || [""])[0];
    const s1body = s1.replace(/^[^:]*where i am now\s*:?/i, "").replace(/^\s*:/, "").replace(/(^|\s)[1-5][.)](?=\s|$)/g, " ");
    if (/\bunknown\b|\bnot sure\b|\bno data\b|\bdon'?t have\b/i.test(s1body) && firstNumber(s1body.replace(/\b(19|20)\d\d\b/g, "")) == null) res.unknown = true;
    else if (s1body) res.value = firstNumber(s1body.replace(/\bweek\s*\d+\b/gi, ""));
    // 3. Agents: which ran, which haven't, which seem stuck
    const s3 = sec[3] || (t.match(/agents in use[\s\S]*?(?=\n\s*\d[.)]|$)/i) || [""])[0];
    const matchers = agentMatchers(plan), seen = new Set();
    const kindOf = (c) => /\bstuck\b|\bblocked\b|struggl|not helping|not useful|going in circles/.test(c) ? "stuck"
      : /haven'?t|hasn'?t|have not|has not|didn'?t|did not|not run|no runs?\b|never ran|idle|unused|skipped|not yet|not started/.test(c) ? "notRan"
      : /\bran\b|\bran:|\brun\b|\bused\b|\bactive\b|\bworking\b|\bdone\b|\bcompleted\b|\bdelivered\b|\bsent\b|\bproduced\b/.test(c) ? "ran" : null;
    // Sentences, then comma parts. A part with no verb ("Ran: A, B") takes the kind of the part before it.
    s3.split(/[.;\n]|\bbut\b/i).forEach((sentence) => {
      let prev = null;
      sentence.split(/,/).forEach((clause) => {
        const c = clause.toLowerCase(); if (!c.trim()) return;
        const kind = kindOf(c) || prev; prev = kind;
        if (!kind) return;
        matchers.forEach(({ a, rx }) => { if (rx.test(clause) && !seen.has(a.id)) { seen.add(a.id); res[kind].push(a.id); } });
      });
    });
    res.changed = (sec[2] || "").replace(/^[^:]*changed[^:]*:\s*/i, "").slice(0, 300);
    res.working = (sec[4] || "").replace(/^[^:]*(working|isn'?t)[^:]*:\s*/i, "").slice(0, 300);
    res.next = (sec[5] || "").replace(/^[^:]*next step[^:]*:\s*/i, "").slice(0, 300);
    res.found = res.value != null || res.unknown || res.ran.length + res.notRan.length + res.stuck.length > 0 || !!res.next;
    return res;
  }
  // What applying a parsed answer would change, as plain lines for the preview.
  function checkinChanges(plan, parsed) {
    const name = (id) => (plan.agents.find((a) => a.id === id) || {}).role;
    const p = plan.progress || null, unit = p && p.unit ? p.unit : "";
    const lines = [];
    if (parsed.value != null) lines.push({ k: "progress", text: `Log ${fmt(parsed.value, unit)} in Progress` });
    else if (parsed.unknown) lines.push({ k: "unknown", text: "Current number is unknown, so Progress is not changed. Log it yourself when you have it." });
    parsed.ran.forEach((id) => lines.push({ k: "ran", id, text: `${name(id)}: log a run${isCreated(plan.agents.find((a) => a.id === id)) ? "" : " and mark it set up"} (Active)` }));
    parsed.notRan.forEach((id) => lines.push({ k: "notRan", id, text: isCreated(plan.agents.find((a) => a.id === id)) ? `${name(id)}: log a missed week` : `${name(id)}: not set up yet, no change` }));
    parsed.stuck.forEach((id) => lines.push({ k: "stuck", id, text: `${name(id)}: mark as stuck (Needs attention)` }));
    if (parsed.next) lines.push({ k: "next", text: `Save the next step with this check-in: "${parsed.next}"` });
    return lines;
  }
  function applyCheckin(plan, parsed, now) {
    ensurePlan(plan); now = now ? new Date(now) : new Date();
    const find = (id) => plan.agents.find((a) => a.id === id);
    if (parsed.value != null) logProgress(plan, parsed.value, "Where am I? check-in", now);
    parsed.ran.forEach((id) => { const a = find(id); if (!a) return; if (!isCreated(a)) setStep(a, "created", true, now); logRun(a, true, now); a.stuck_at = null; });
    parsed.notRan.forEach((id) => { const a = find(id); if (a && isCreated(a)) logRun(a, false, now); });
    parsed.stuck.forEach((id) => { const a = find(id); if (a) { if (!isCreated(a)) setStep(a, "created", true, now); a.stuck_at = iso(now); addLog(a, "note", "Reported stuck in a Where am I? check-in", now); } });
    plan.checkins = (plan.checkins || []).concat({ date: iso(now), value: parsed.value, unknown: parsed.unknown, next: parsed.next, changed: parsed.changed, working: parsed.working });
    return plan;
  }
  const API = { firstNumber, DRAFT_FIELDS, STATUS_ORDER, setDraft, hasDraft, needsPaste, pendingCount, statusSetActive, parseCheckin, checkinChanges, applyCheckin, fmt, PLATFORM_URL, SETUP_STEPS, STATUS, ensure, ensurePlan, setStep, isCreated, coreCount, guide, immediateWin, health, status, lastRun, nextCheckin, roster, logRun, addLog,
    weekKey, pulseQuestions, applyPulse, pulseDoneThisWeek, parseTarget, initProgress, logProgress, percent, focusNext, firstWeek, exampleFor, tipFor, refinePrompt, refreshAgent, duplicateAsTemplate, summary, EX, TIPS };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.OrkrOps = API;
})(typeof window !== "undefined" ? window : globalThis);
