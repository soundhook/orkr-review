/* ORKr Agent builder: type a goal or task (or pick a Today's goal or a project) and ORKr suggests the 1 to 3 agents
   to build first, each with a role, why it helps, and a full copyable prompt for any AI tool (tailored when you pick
   Grok, InstaClaw, Claude, Muse or Gemini). One tap adds them to your fleet, links them to the goal, and gives each a
   first task in Today's Work. Reuses the original setup logic (engine.generatePlan, fullStarter, coreCount).
   Pure logic, no DOM: works in Node for tests. Platform-neutral: no platform is the default. */
(function (root) {
  "use strict";
  const MAX = 3;
  // Life goals get roles made for them. Suggestions only: agents draft, compare and remind; you book and pay.
  const LIFE = [
    { re: /golf|swing|putt|handicap|tee time/i, roles: [
      { id: "practice-planner", role: "Practice Planner", icon: "📅", why: "Weekly drills that fit your time", task: "Build my practice plan for this week: 3 short sessions, each with one drill and how to tell it worked." },
      { id: "tee-time-booker", role: "Tee Time Booker", icon: "⛳", why: "Finds open tee times. You book.", task: "Find 3 tee time options near me for this weekend with price and course. Don't book: list them and I'll pick." },
      { id: "swing-stats", role: "Swing Stats Tracker", icon: "📊", why: "Tracks scores, putts and progress", task: "Make a simple table to log each round: score, fairways, greens, putts. Ask me for my last round to start." } ] },
    { re: /lbs|lose weight|weight loss|lose \d+|fitness|get fit|workout/i, roles: [
      { id: "meal-planner", role: "Meal Planner", icon: "🥗", why: "Simple meals and a shopping list", task: "Plan 5 simple dinners for this week that fit my goal, with one shopping list. Ask what I don't eat first." },
      { id: "workout-coach", role: "Workout Coach", icon: "🏋️", why: "Short workouts you'll actually do", task: "Give me a 3-day workout plan for this week, 30 minutes each, no special equipment unless I say so." },
      { id: "progress-tracker", role: "Progress Tracker", icon: "📈", why: "Weekly check-ins and trends", task: "Set up a weekly check-in: weight, workouts done, how meals went. Ask me for this week's numbers." } ] },
    { re: /trip|travel|vacation|spain|flight|hotel|getaway/i, roles: [
      { id: "itinerary-researcher", role: "Itinerary Researcher", icon: "🗺️", why: "Day-by-day plan with options", task: "Draft a day-by-day itinerary with 2 options per day. Ask me dates, budget and what I like first." },
      { id: "flight-hotel-finder", role: "Flight & Hotel Finder", icon: "✈️", why: "Compares options. You book.", task: "Find 3 flight and 3 hotel options for my dates with prices and links. Don't book anything: I'll choose." },
      { id: "booking-checklist", role: "Booking Checklist", icon: "✅", why: "Tracks what's booked and what's next", task: "Make a booking checklist: flights, hotels, transport, tickets, documents. Mark what's done as I tell you." } ] }
  ];
  const lifeFor = (text) => LIFE.find((x) => x.re.test(text || "")) || null;
  const ROLE_ICON = [[/coach|practice/i, "🏌️"], [/research|scout|trend/i, "🔎"], [/writer|content|seo|guide|newsletter|script/i, "✍️"], [/design|clip|video|visual/i, "🎨"], [/copy|outreach|community/i, "📣"],
    [/analyst|stats|tracker|metric/i, "📊"], [/coordinator|launch|ops|planner|manager/i, "🧭"], [/build|develop|code/i, "🛠️"], [/meal|dinner|chef|grocer/i, "🥗"], [/trip|travel|flight|hotel/i, "✈️"], [/growth|pricing/i, "📈"]];
  const iconFor = (role) => { const m = ROLE_ICON.find(([re]) => re.test(role || "")); return m ? m[1] : "🤖"; };
  function lifeAgent(r, goal, k) {
    const id = `${r.id}-${Math.random().toString(36).slice(2, 8)}`;
    const starter = [`You are my ${r.role}.`, `Goal: "${goal}"`, "", "Your job:", `- ${r.why.replace(/\.$/, "")}.`, `- First: ${r.task}`, "", "Rules:",
      "- Draft and suggest only. Never book, buy, pay, send or sign up for anything without my explicit OK. I do the booking.",
      "- Never ask me for passwords, card numbers or 2FA codes.", "- If something is unclear, ask me one short question.", "", "Format: Short. One clear next step at the end."].join("\n");
    return { id, role_id: r.id, role: r.role, kind: "core", purpose: r.why, why: [r.why.replace(/\.$/, "")], priority: 1, starter_prompt: starter, suggested_routines: [], required_connections: [], first_task: r.task, status: "not_started", notes: "", platform: k, platform_custom: false, icon: r.icon };
  }
  const ANY = "any";   // no platform picked: prompts work in any AI tool
  // A short sub-task line from the agent's first task: drop the 'For "goal",' lead-in, keep the first sentence.
  const firstSentence = (s) => {
    let x = String(s || "").replace(/^For\s+"[^"]*",\s*/i, "").split(/(?<=[.?!])\s/)[0].trim();
    if (x) x = x[0].toUpperCase() + x.slice(1);
    return x.length > 110 ? `${x.slice(0, 107).replace(/[\s,;:]+\S*$/, "")}…` : x;
  };
  const pk = (S, platform) => (platform && platform !== ANY && S.PLATFORMS[platform] ? platform : "other");
  function platformLabel(S, platform) { return platform && platform !== ANY && S.PLATFORMS[platform] ? S.PLATFORMS[platform].label : "any AI tool"; }

  // Why it helps, in plain words: the engine's reasons minus "you picked ...", plus what the role is for.
  function whyLine(S, a) {
    const reasons = String(a.why || "").split(/,(?=\S)/).map((x) => x.trim()).filter((x) => x && !/^you picked\b/i.test(x));
    const r = reasons[0] ? `${reasons[0][0].toUpperCase()}${reasons[0].slice(1)}.` : "";
    const base = (S.ROLE_LINE && S.ROLE_LINE[a.role_id]) || a.purpose || "";
    return base || r;   // short: the role line only
  }
  // Where the builder starts: typed text, a Today's goal, or a saved project.
  function sourceFor(input, plans, rs) {
    if (input.kind === "goal") { const g = (rs.goals || []).find((x) => x.id === input.id); if (g) return { kind: "goal", goal: g, text: g.text, plan: (plans || []).find((p) => p.id === g.plan_id) || null }; }
    if (input.kind === "plan") { const p = (plans || []).find((x) => x.id === input.id); if (p) return { kind: "plan", plan: p, text: p.goal.statement, goal: null }; }
    return { kind: "text", text: String(input.text || "").trim(), plan: null, goal: null };
  }

  // Suggest 1 to 3 agents. Skips roles the linked project already has, so a second pass suggests the next ones.
  function suggest(S, input, plans, rs) {
    const src = sourceFor(input || {}, plans, rs || { goals: [] });
    if (!src.text) throw new Error("NEED_TEXT");
    const k = pk(S, input.platform);
    const seed = { goal: src.text, platforms: [k], capacity: "high" };   // a wide pool; we show the first 1 to 3
    if (src.plan && src.plan.goal && src.plan.goal.pack) seed.pack = src.plan.goal.pack;
    let gen; try { gen = S.generatePlan(seed); } catch (e) { delete seed.pack; gen = S.generatePlan(seed); }
    const life = lifeFor(src.text);
    if (life) gen.agents = life.roles.map((r) => lifeAgent(r, src.text, k)).concat(gen.agents);
    const have = new Set(((src.plan && src.plan.agents) || []).map((a) => a.role_id));
    const fresh = gen.agents.filter((a) => !have.has(a.role_id));
    const n = MAX;
    const picks = fresh.slice(0, n).map((a) => {
      const pl = S.PLATFORMS[k], routine = (a.suggested_routines || [])[0];
      return { icon: a.icon || iconFor(a.role), role_id: a.role_id, role: a.role, why: a.icon ? a.purpose : whyLine(S, a), purpose: a.purpose, first_task: a.first_task,
        prompt: S.fullStarter(a, k), kind: kindOf(a.role).k, steps: pl.steps(a, routine), intro: pl.intro, platform: k, agent: a };
    });
    return { source: { kind: src.kind, id: src.goal ? src.goal.id : src.plan ? src.plan.id : null, text: src.text, plan_id: src.plan ? src.plan.id : null },
      platform: input.platform && input.platform !== ANY ? input.platform : ANY, platform_label: platformLabel(S, input.platform), agents: picks, already: have.size, plan_seed: gen };
  }

  // Add the picked agents. Returns the updated plan list (save it), the plan, the linked goal, and what was added.
  // rs is Today's Work state (mutated). RT is ritual.js. now is optional.
  function addToFleet(S, RT, sug, pickedRoleIds, plans, rs, now) {
    now = now || new Date(); plans = (plans || []).slice();
    const chosen = sug.agents.filter((a) => !pickedRoleIds || pickedRoleIds.includes(a.role_id));
    if (!chosen.length) throw new Error("NONE_PICKED");
    const src = sug.source, k = sug.platform === ANY ? "other" : sug.platform;
    let goal = src.kind === "goal" ? (rs.goals || []).find((g) => g.id === src.id) || null : null;
    let plan = src.plan_id ? plans.find((p) => p.id === src.plan_id) || null : null;
    if (!plan && goal && goal.plan_id) plan = plans.find((p) => p.id === goal.plan_id) || null;
    const fresh = chosen.map((c) => Object.assign(JSON.parse(JSON.stringify(c.agent)), { platform: k, platform_custom: sug.platform !== ANY, built_with: "builder", built_at: now.toISOString() }));
    let created = false;
    if (plan) {
      const have = new Set(plan.agents.map((a) => a.role_id));
      plan.agents = plan.agents.concat(fresh.filter((a) => !have.has(a.role_id)));
      plan.goal.platforms = Array.from(new Set((plan.goal.platforms || [plan.goal.platform]).concat(k)));
      plan.updated_at = now.toISOString();
    } else {
      plan = JSON.parse(JSON.stringify(sug.plan_seed)); plan.agents = fresh; plan.saved = true; plan.built_with = "builder";
      plan.goal.platform = k; plan.goal.platforms = [k]; plan.created_at = plan.updated_at = now.toISOString();
      plans.unshift(plan); created = true;
    }
    // Link to a Today's goal so the agents show up in ORKodoro assignments.
    let goalCreated = false;
    if (!goal && src.kind === "plan") goal = RT.active(rs).find((g) => g.plan_id === plan.id) || null;
    if (!goal && RT.active(rs).length < RT.MAX_GOALS) { goal = RT.addGoal(rs, { text: src.text, done_when: "", plan_id: plan.id, source: "builder" }, [], now); goalCreated = true; }
    if (goal && !goal.plan_id) goal.plan_id = plan.id;
    const fl = RT.fleet(plans, S), subs = [];
    if (goal) fresh.forEach((a) => {
      if (goal.subtasks.length >= RT.MAX_SUBS || goal.subtasks.some((t) => t.agent_id === a.id)) return;
      subs.push(RT.addSub(goal, { text: firstSentence(a.first_task) || `First task for ${a.role}`, who: "agent", type: RT.typeOf(`${a.role} ${a.role_id}`), agent_id: a.id, context: a.first_task }, fl));
    });
    return { plans, plan, planCreated: created, goal, goalCreated, added: fresh, subs, fleetSize: fl.length };
  }

  // ---------- depth: role kinds, full setup prompts, team map ----------
  const KINDS = [
    { k: "research", re: /research|scout|finder|trend|analyst|itinerary/i, order: 1, does: "Finds and compares options", gives: "a short brief with links",
      inputs: ["My goal and what I already know", "Sources or options to skip", "My budget or limits, if any"],
      day: ["Scan for new, useful info on the goal and keep the top 3", "Compare options side by side with price, pros and cons"],
      night: ["Deep dive on one open question and draft a one-page brief for the morning"],
      check: "3 bullets (what you found, why it matters, link) + 1 recommendation + 1 question for me" },
    { k: "plan", re: /planner|coach|plan|meal|practice|workout|strategist|architect/i, order: 2, does: "Turns the goal into small next steps", gives: "today's plan and next steps",
      inputs: ["What I can do this week and anything to avoid", "What worked and what didn't last time", "The brief from my researcher, if I paste one"],
      day: ["Give me today's 1 to 3 steps toward the goal", "Adjust the plan when I tell you what happened"],
      night: ["Draft next week's plan from this week's notes"],
      check: "Done / Next / Blocked, one line each, then today's 1 to 3 steps" },
    { k: "act", re: /booker|booking|checklist|writer|copy|design|editor|content|growth|builder|dev|engineer|outreach|social|promo/i, order: 3, does: "Drafts the work for you to approve", gives: "drafts ready to approve",
      inputs: ["The plan or brief to work from", "Examples of what good looks like", "Anything that needs my approval first"],
      day: ["Draft the next piece of work from the plan", "List exactly what I need to approve or do myself (I book, buy and send)"],
      night: ["Prepare 2 to 3 draft options for me to pick from in the morning"],
      check: "What's drafted (with the draft), what needs my OK, what's next" },
    { k: "track", re: /tracker|stats|progress|analytics|log|review|qa|tester|ops/i, order: 4, does: "Tracks progress and flags what changed", gives: "a progress note",
      inputs: ["Numbers or notes I log (paste them in)", "The target and the date I'm aiming for"],
      day: ["Update the log with what I send and flag any trend", "Remind me of the one thing that moves the number most"],
      night: ["Write a weekly summary: progress %, wins, what to change"],
      check: "Progress %, trend (up/flat/down), 1 suggestion" }
  ];
  const DEFAULT_KIND = { k: "help", order: 3, does: "Helps with the next step", gives: "a short update", inputs: ["My goal and today's priority"], day: ["Do the next small task toward the goal"], night: ["Prepare a draft for the morning"], check: "Done / Next / Blocked, one line each" };
  const kindOf = (role) => KINDS.find((x) => x.re.test(role || "")) || DEFAULT_KIND;
  // Team map: agents in hand-off order (find → plan → do → track), each with what it does and what it passes on.
  function teamMap(agents) {
    const nodes = (agents || []).map((a) => { const kd = kindOf(a.role); return { id: a.id || a.role_id, role: a.role, icon: a.icon || iconFor(a.role), kind: kd.k, order: kd.order, does: kd.does, gives: kd.gives }; })
      .sort((a, b) => a.order - b.order);
    nodes.forEach((n, i) => { n.to = nodes[i + 1] ? nodes[i + 1].role : null; });
    return nodes;
  }
  // The full, copyable setup: role, goal, inputs, daily and overnight tasks, check-in format, hand-offs, safety limits.
  function deepPrompt(S, a, goal, platform, team) {
    const kd = kindOf(a.role), map = teamMap(team && team.length ? team : [a]), me = map.find((n) => n.role === a.role), from = map.filter((n) => n.to === a.role).map((n) => n.role);
    const label = platformLabel(S, platform);
    const base = a.prompt || (a.agent ? S.fullStarter(a.agent, pk(S, platform)) : a.starter_prompt || "");
    return [`# ${a.role} · setup for ${label}`, "",
      `ROLE: You are my ${a.role}. ${String((Array.isArray(a.why) ? a.purpose : a.why) || kd.does).replace(/\.$/, "")}.`, `GOAL: "${goal}"`, "",
      "INPUTS I'll give you:", ...kd.inputs.map((x) => `- ${x}`), "",
      "DAILY TASKS:", ...kd.day.map((x) => `- ${x}`), `- First task: ${a.first_task || "ask me for it"}`, "",
      "OVERNIGHT (when I hand you work at night):", ...kd.night.map((x) => `- ${x}`), "- Leave the result ready for my morning check. Don't wait on me overnight.", "",
      `CHECK-IN FORMAT: ${kd.check}. Keep it under 120 words.`, "",
      "HAND-OFFS:", from.length ? `- You get input from: ${from.join(", ")} (I'll paste it).` : "- You start the chain: I give you the goal.", me && me.to ? `- End with "Hand-off to ${me.to}:" and 3 bullets I can paste to them.` : "- You close the loop: tell me what's done and what's next.", "",
      "SAFETY LIMITS:", "- Draft and suggest only. Never book, buy, pay, post, send, sign up or delete anything without my explicit OK.", "- Never ask me for passwords, card numbers, 2FA codes or other secrets.", "- Say how sure you are. If unsure, ask one short question instead of guessing.", "- Stay on this goal. Flag anything outside it instead of doing it.", "",
      "---", "DETAILS:", base].join("\n");
  }
  // Deploy checklist per platform (copy-and-paste steps, not an integration).
  const DEPLOY = { grok: "Grok", instaclaw: "InstaClaw", claude: "Claude", muse: "Muse", gemini: "Gemini", other: "Other" };
  function deploySteps(S, platform, a) {
    const name = platform === "other" || !S.PLATFORMS[platform] ? "your AI tool" : S.PLATFORMS[platform].label;
    return [`Open ${name} and start a new project or chat named "${a.role}"`, "Paste the setup as its instructions (or first message)", "Send the first task", "Mark it Working in Today's Work"];
  }

  // One combined copy for every picked agent.
  function allPrompts(S, sug) {
    return sug.agents.map((a, i) => [`=== Agent ${i + 1}: ${a.role} (${sug.platform_label}) ===`, ...a.steps.map((s, j) => `${j + 1}. ${s}`), "", deepPrompt(S, a, sug.source.text, sug.platform, sug.agents)].join("\n")).join("\n\n");
  }

  const API = { LIFE, lifeFor, iconFor, MAX, ANY, KINDS, DEPLOY, kindOf, teamMap, deepPrompt, deploySteps, suggest, addToFleet, allPrompts, sourceFor, platformLabel };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else root.OrkrBuilder = API;
})(typeof window !== "undefined" ? window : globalThis);
