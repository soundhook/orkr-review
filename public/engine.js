/* ORKr engine (free setup step): intake -> scored roles -> plan. No network, no keys.
   Works in the browser (window.OrkrEngine) and in Node (module.exports) for tests. */
(function (root) {
  "use strict";

  // ---------- Labels ----------
  const HORIZON = {
    days: { label: "Days", text: "the next few days" },
    weeks: { label: "Weeks", text: "the next few weeks" },
    months: { label: "Months", text: "the next few months" },
    ongoing: { label: "Ongoing", text: "ongoing, with no end date" }
  };
  const CAPACITY = {
    low: { label: "Low", text: "under 30 minutes a day", max: 3 },
    medium: { label: "Medium", text: "30 to 90 minutes a day", max: 4 },
    high: { label: "High", text: "more than 90 minutes a day, and I can check in often", max: 5 }
  };
  const WORK = {
    research: "Research and information gathering",
    content: "Content creation or publishing",
    outreach: "Outreach, sales, or communication",
    ops: "Operations or project management",
    analysis: "Analysis, tracking, or decisions",
    building: "Building, coding, or technical work",
    habits: "Personal habits or accountability",
    other: "Other"
  };
  // Resources an agent can use. Keys are stable (saved plans store keys); labels were reworded Nov 30.
  const TOOLS = {
    email: { label: "Email inbox", connect: "Email (Gmail or Outlook)" },
    calendar: { label: "Calendar", connect: "Calendar (Google Calendar)" },
    files: { label: "Docs & files", connect: "Files (Google Drive or uploads)" },
    sheets: { label: "Spreadsheets", connect: "Spreadsheets (Google Sheets or Excel)" },
    code: { label: "Code / GitHub", connect: "GitHub" },
    social: { label: "Social accounts (X, etc.)", connect: "X or your social accounts (read only)" },
    web: { label: "Web research", connect: "Web search (built in, nothing to connect)" },
    none: { label: "Not sure yet", connect: "" }
  };
  // Older saved values and labels map to today's keys.
  const TOOL_ALIASES = { "email": "email", "email inbox": "email", "gmail": "email", "calendar": "calendar", "files": "files", "files and documents": "files", "docs & files": "files", "docs": "files", "documents": "files",
    "sheets": "sheets", "spreadsheets": "sheets", "code": "code", "github": "code", "code / github": "code", "social": "social", "social media / x": "social", "social accounts (x, etc.)": "social", "x": "social",
    "web": "web", "web research": "web", "none": "none", "none of these yet": "none", "not sure yet": "none", "unsure": "none" };
  function toolKey(v) { const k = TOOL_ALIASES[String(v || "").trim().toLowerCase()]; return k || null; }


  // ---------- Platforms (setup wording only; no product menus are assumed) ----------
  const PLATFORMS = {
    grok: {
      label: "Grok",
      routineWord: "routine",
      intro: "Each role becomes its own agent in Grok.",
      steps: (a, r) => [
        `Create a new agent in Grok named "${a.role}".`,
        "Paste the starter prompt as its instructions.",
        r ? `Add the "${r.name}" routine (${r.cadence}) using the routine prompt.` : "Skip routines for now.",
        "Send the first task as your first message."
      ],
      promptNote: "If you can run routines on a schedule, run the ones I set for you. If a tool I mention is not connected, tell me instead of working around it."
    },
    claude: {
      label: "Claude",
      routineWord: "scheduled check-in",
      intro: "Give each role its own Project or its own chat in Claude so the instructions stay separate.",
      steps: (a, r) => [
        `Start a new Project (or a dedicated chat) for "${a.role}".`,
        "Paste the starter prompt into its instructions, or as the first message if you use a plain chat.",
        r ? `For "${r.name}" (${r.cadence}): if your plan can run scheduled tasks, set it up there. If not, set a phone or calendar reminder and paste the routine prompt yourself.` : "Skip routines for now.",
        "Send the first task."
      ],
      promptNote: "If you cannot run on a schedule, I will paste the routine prompts to you myself. Treat each one as a fresh check-in and use what you know from this project."
    },
    instaclaw: {
      label: "InstaClaw",
      routineWord: "recurring task",
      intro: "InstaClaw gives you one personal agent, so you hand that agent each role in turn. Start with role 1 and add the next one when it is running well.",
      steps: (a, r) => [
        `Tell your InstaClaw agent you want it to take on a role called "${a.role}", then paste the starter prompt.`,
        r ? `Ask it to run "${r.name}" (${r.cadence}) using the routine prompt. If it cannot schedule that, set a reminder and paste the prompt yourself.` : "Skip recurring tasks for now.",
        "Send the first task.",
        "Check InstaClaw's own help for what it can connect to and schedule."
      ],
      promptNote: `You may be handling several roles for me. When I start a message with this role's name, answer as this role and keep its notes separate.`
    },
    gemini: {
      label: "Gemini",
      routineWord: "scheduled action",
      intro: "Give each role its own Gem (a saved set of instructions) or its own chat in Gemini, so the instructions stay separate. Features vary by plan, so use what yours offers.",
      steps: (a, r) => [
        `Create a Gem (or start a dedicated chat) for "${a.role}".`,
        "Paste the starter prompt as its instructions, or as the first message if you use a plain chat.",
        r ? `For "${r.name}" (${r.cadence}): if your plan offers scheduled actions, set it up there. If not, set a reminder and paste the routine prompt yourself.` : "Skip routines for now.",
        "Send the first task."
      ],
      promptNote: "If you cannot run on a schedule, I will paste the routine prompts to you myself. Treat each one as a fresh check-in."
    },
    muse: {
      label: "Muse",
      routineWord: "routine",
      intro: "Give each role its own saved instructions in Muse, one per role. Features vary, so check Muse's own help for what it can connect to and schedule.",
      steps: (a, r) => [
        `Create a new agent, project, or saved instructions in Muse for "${a.role}".`,
        "Paste the starter prompt as its instructions, or as the first message.",
        r ? `For "${r.name}" (${r.cadence}): use scheduling if Muse offers it. If not, set a reminder and paste the routine prompt yourself.` : "Skip routines for now.",
        "Send the first task."
      ],
      promptNote: "If you cannot run on a schedule, I will paste the routine prompts to you myself. Treat each one as a fresh check-in."
    },
    other: {
      label: "Other",
      routineWord: "routine",
      intro: "Most AI tools have a way to save instructions for an assistant, agent, or project. Use one per role.",
      steps: (a, r) => [
        `Create a new assistant, agent, or project for "${a.role}".`,
        "Paste the starter prompt as its instructions, or as the first message.",
        r ? `For "${r.name}" (${r.cadence}): use the tool's scheduling if it has one. If not, set a reminder and paste the routine prompt yourself.` : "Skip routines for now.",
        "Send the first task."
      ],
      promptNote: "If you cannot run on a schedule, I will paste the routine prompts to you myself. Treat each one as a fresh check-in."
    }
  };

  // ---------- Phases (preview of plan updates over time) ----------
  const PHASES = {
    video: ["Packaging and schedule: titles, thumbnails, a posting rhythm you can keep", "Series and formats: double down on what gets watched", "Collabs and clips: reach new viewers", "Monetize and steady growth"],
    golf: ["Baseline: real stats from 5 to 10 rounds", "Fix the biggest leak: practice where you lose the most strokes", "Scoring: course management and pressure practice", "Maintain: keep the index low through the season"],
    fitness: ["Baseline and a routine you can keep", "Progress: add load, distance, or time", "Peak: a target event or test", "Maintain and recover"],
    app: ["Smallest working version", "Private beta with 5 to 20 real users", "Public launch", "Grow and improve from feedback"],
    sales: ["Offer and pricing", "First 5 conversations", "First paying clients", "Repeatable pipeline"],
    career: ["Target list and resume", "Outreach and applications", "Interviews", "Offer and negotiation"],
    writing: ["Outline and first drafts", "Revise and test with readers", "Design and layout", "Launch"],
    cookbook: ["Recipes: pick and write them", "Testing: cook and fix each recipe", "Photos", "Layout", "Launch"],
    learning: ["Map the material", "Daily practice", "Practice tests", "Final review"],
    home: ["List every bill, deadline, and open task", "Automate what you can: autopay and reminders", "Clear the backlog", "Keep it to one weekly review"],
    meals: ["Know what the family likes and the weekly budget", "A repeatable weekly plan and grocery list", "Prep and batch cooking", "Keep it fresh: rotate and review monthly"],
    trip: ["Dream: pick where and roughly when", "Dates: find the cheapest window", "Flights: watch fares, then book", "Stay: shortlist and book", "Extras: points, perks, and the day-by-day plan", "Booked: confirmations saved, keep watching", "Packed: documents and bags", "Go: enjoy it and log what you saved"],
    declutter: ["Sort: keep, sell, donate, toss", "Price and list the sell pile", "Sell and hand off safely", "Donate the rest and keep it clear"],
    streaming: ["See what you pay and watch", "Keep only what you use", "Rotate services month by month", "Review prices every quarter"],
    money: ["See where money goes", "Set a budget you can keep", "Automate saving and debt payments", "Grow and review monthly"],
    generic: ["Get clear and set up", "Build momentum", "Push to the goal", "Maintain or wrap up"]
  };
  const PHASE_CHANGES = {
    1: "Agents shift from setting up to producing. Routines get a little more frequent where it is working, and any agent you stopped reading gets cut.",
    2: "Prompts get updated with what you learned. A watching agent may be added so you hear about problems early.",
    3: "The plan moves to keep-it-going mode: fewer check-ins, a monthly review, and a short list of what not to drop.",
    4: "Final phase. Agents switch to launch and follow-up tasks."
  };
  function phasesFor(plan) {
    const g = plan.goal;
    const key = /\b(cookbook|recipe|recipes)\b/i.test(g.statement) ? "cookbook" : (PHASES[g.domain] ? g.domain : "generic");
    return PHASES[key].map((name, i) => ({ n: i + 1, name, changes: i ? PHASE_CHANGES[Math.min(i, 4)] : "Where you are now. The agents below are set up for this phase." }));
  }


  // ---------- Start safe: contextual tips (general guidance, not legal, medical, or security advice) ----------
  const AGENT_SAFETY = {
    coordinator: "Keep the checklist free of passwords and private account numbers.",
    researcher: "Ask for links, and check the important claims yourself before you rely on them.",
    strategist: "Treat its numbers as estimates until you check them.",
    content: "Read every draft before it goes out. Nothing gets posted without your OK.",
    outreach: "Approve each message before it is sent, and keep other people's private details out of chats.",
    inbox: "Start with read-only access if you can, and keep it to drafting replies, not sending them.",
    analyst: "Spot-check the numbers against the source before you act on them.",
    builder: "Keep API keys and passwords out of chats and code. Review changes before anything goes live.",
    coach: "Share only what you are comfortable with. For pain, injury, or health questions, ask a qualified professional.",
    scheduler: "Let it suggest times. You accept or decline invites yourself.",
    monitor: "Alerts only. It should not reply, follow, like, or post for you."
  };

  function safetyFor(plan) {
    const g = plan.goal;
    const roles = plan.agents.map((a) => a.role_id);
    const has = (r) => roles.includes(r);
    const P = PLATFORMS[platformOf(plan)];
    const tips = [];
    tips.push("Start with one low-stakes task, like a summary or a draft, before anything that touches money or other people.");
    tips.push("Keep passwords, card numbers, Social Security numbers, and 2FA codes out of every chat. No agent needs them to help you plan.");
    if (has("content") || has("outreach") || has("inbox") || has("scheduler") || g.available_tools.some((t) => ["email", "social", "calendar"].includes(t)))
      tips.push("Your agents draft. You read and approve before anything is sent, posted, booked, or bought.");
    const pk = packOf(plan); if (pk && pk.safety) pk.safety(plan).forEach((x) => tips.push(x));
    if (isWeightGoal(g.statement + " " + (g.success_criteria || ""))) tips.push("Check with your doctor before you change your diet or exercise, especially if you have a health condition. Aim for a slow, steady pace; many health sources suggest about 1 to 2 pounds a week. Your agents are not medical advice.");
    if (g.domain === "money" || g.domain === "sales") tips.push("Money decisions stay with you. Check the numbers yourself, and talk to a qualified professional before big financial moves.");
    if (g.domain === "fitness" || g.domain === "golf") tips.push("For pain, injury, diet, or health questions, check with a doctor or qualified coach before changing your routine.");
    if (g.domain === "career") tips.push("Never share your Social Security number, bank details, or ID documents with an agent, or with a recruiter you have not verified.");
    if (has("researcher") || has("analyst") || has("strategist")) tips.push("Double-check facts and numbers. Agents can sound sure and still be wrong.");
    if (g.available_tools.some((t) => t !== "web")) tips.push("When you connect an account, give the smallest access that works, like read-only, and remove access you stop using.");
    const PLs = (g.platforms || [platformOf(plan)]).map((k) => (PLATFORMS[k] || P).label).filter((x) => x !== "Other");
    const where = !PLs.length ? "your AI tool's privacy settings" : PLs.length === 1 ? `${PLs[0]}'s privacy settings` : `the privacy settings in ${PLs.slice(0, -1).join(", ")} and ${PLs[PLs.length - 1]}`;
    tips.push(`Look in ${where} to see what ${PLs.length > 1 ? "each one keeps" : "it keeps"}, and turn off training or memory if you prefer and the option is offered.`);
    const uniq = [...new Set(tips)];
    // Keep it short: the first two always, then the most specific ones, then the privacy tip.
    const head = uniq.slice(0, 2), last = uniq[uniq.length - 1], mid = uniq.slice(2, -1).slice(0, 3);
    return { plan: [...head, ...mid, last], agent: AGENT_SAFETY };
  }

  // ---------- platforms: one or several per plan, one per agent ----------
  // plan.goal.platforms is the list the person uses; plan.goal.platform stays as the main one (first pick) for older code.
  // Each agent gets agent.platform, matched by fit and then balanced so one tool is not overloaded.
  const PLATFORM_ORDER = ["grok", "claude", "instaclaw", "gemini", "muse", "other"];
  // The picker shows every platform with equal billing, in this order. ORKr is platform-neutral.
  const PICKER_ORDER = ["grok", "instaclaw", "claude", "muse", "gemini", "other"];
  const PLATFORM_FIT = {
    grok: { why: "good for research and trends", re: /research|trend|scout|market|social|news|fare|deal|compar|pric|comps|stats|analy|watchlist|curator|audience|growth|x\b/g },
    claude: { why: "good for writing and careful work", re: /writ|copy|script|editor|listing|content|newsletter|outreach|story|book|recipe|meal|itinerar|coach|strateg|build|develop|code|app|planner|draft/g },
    instaclaw: { why: "good for always-on routines", re: /routine|daily|watcher|monitor|remind|coordinat|schedul|tracker|ops|inbox|pulse|check-in|rotation|keep|pickup|manager|points/g },
    gemini: { why: "good for Google apps like Calendar and Docs", re: /calendar|schedule|gmail|docs|sheet|grocer|family|budget|leftover|packing|docs/g },
    muse: { why: "works with saved instructions", re: /$^/g },
    other: { why: "works with any AI tool", re: /$^/g }
  };
  function platformsFrom(input) {
    const raw = Array.isArray(input && input.platforms) && input.platforms.length ? input.platforms : [input && input.platform];
    const list = PLATFORM_ORDER.filter((k) => raw.includes(k));
    return list.length ? list : ["grok"];
  }
  function fitScore(agent, k) {
    const text = [agent.role, agent.role_id, agent.purpose, (agent.suggested_routines || []).map((r) => r.name).join(" ")].join(" ").toLowerCase();
    return (text.match(PLATFORM_FIT[k].re) || []).length;
  }
  function pickPlatform(agent, list, used) {
    if (list.length === 1) return list[0];
    let best = list[0], bestScore = -Infinity;
    list.forEach((k, i) => {
      const sc = fitScore(agent, k) * 2 - (used[k] || 0) * 1.5 - i * 0.01;
      if (sc > bestScore) { best = k; bestScore = sc; }
    });
    return best;
  }
  // Assign (or reassign) platforms. Agents the person moved by hand (platform_custom) keep theirs if it is still in the list.
  function assignPlatforms(plan, list) {
    list = platformsFrom({ platforms: list || (plan.goal && plan.goal.platforms), platform: plan.goal && plan.goal.platform });
    plan.goal.platforms = list; plan.goal.platform = list[0];
    const used = {};
    plan.agents.forEach((a) => { if (a.platform_custom && list.includes(a.platform)) used[a.platform] = (used[a.platform] || 0) + 1; });
    plan.agents.forEach((a) => {
      if (a.platform_custom && list.includes(a.platform)) return;
      a.platform_custom = false;
      a.platform = pickPlatform(a, list, used); used[a.platform] = (used[a.platform] || 0) + 1;
    });
    return plan;
  }
  // Older plans have one platform and no per-agent platform. Safe to call on every load.
  function ensurePlatforms(plan) {
    if (!plan || !plan.goal || !plan.agents) return plan;
    if (Array.isArray(plan.goal.available_tools)) plan.goal.available_tools = [...new Set(plan.goal.available_tools.map(toolKey).filter(Boolean))];
    const list = platformsFrom({ platforms: plan.goal.platforms, platform: plan.goal.platform });
    const ok = Array.isArray(plan.goal.platforms) && plan.goal.platforms.length && plan.agents.every((a) => list.includes(a.platform));
    return ok ? plan : assignPlatforms(plan, list);
  }
  function setAgentPlatform(plan, agent, k) {
    if (!PLATFORMS[k]) return;
    agent.platform = k; agent.platform_custom = true;
    if (!plan.goal.platforms.includes(k)) { plan.goal.platforms = PLATFORM_ORDER.filter((x) => x === k || plan.goal.platforms.includes(x)); }
  }
  // ---------- agent drafts (edits from the agent sheet) ----------
  function draftView(plan, agent) {
    return Object.assign({ role: agent.role, purpose: agent.purpose, platform: platformOf(plan, agent), notes: agent.notes || "" }, agent.draft || {});
  }
  // The full instruction prompt with pending changes, ready to paste over the agent's current instructions.
  function revisedInstructions(plan, agent) {
    const d = draftView(plan, agent), P = PLATFORMS[d.platform] || PLATFORMS.grok;
    const base = String(agent.starter_prompt || "").split(agent.role).join(d.role);
    const out = [`Updated instructions for ${d.role}. Replace your current instructions with everything below.`, "", base];
    if (agent.draft && "purpose" in agent.draft) out.push("", `Your role now: ${d.purpose}`);
    if (d.notes) out.push("", `Notes from me (follow these): ${d.notes}`);
    if (!agent.starter_custom) out.push("", P.promptNote);
    return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  function applyDraft(plan, agent, now) {
    const d = agent.draft; if (!d) return [];
    const t = new Date(now || Date.now()).toISOString(), keys = ["role", "purpose", "platform", "status", "notes"].filter((k) => k in d);
    if ("role" in d) { if (agent.starter_prompt) agent.starter_prompt = agent.starter_prompt.split(agent.role).join(d.role); agent.role = d.role; }
    if ("purpose" in d) agent.purpose = d.purpose;
    if ("notes" in d) agent.notes = d.notes;
    if ("platform" in d) setAgentPlatform(plan, agent, d.platform);
    if ("status" in d) {
      agent.setup = agent.setup || { copied: false, opened: false, pasted: false, created: false, created_at: null, win_done: false };
      if (d.status === "not_setup") { agent.setup.created = false; agent.setup.created_at = null; }
      else if (!agent.setup.created) { agent.setup.created = true; agent.setup.created_at = t; }
      agent.status_set = { k: d.status, at: t };
    }
    agent.revisions = (agent.revisions || []).concat({ at: t, changes: keys });
    agent.applied_at = t; delete agent.draft;
    return keys;
  }
  function platformsLabel(plan) { return (plan.goal.platforms || [platformOf(plan)]).map((k) => (PLATFORMS[k] || PLATFORMS.grok).label).join(", "); }
  function platformOf(plan, agent) {
    if (agent && PLATFORMS[agent.platform]) return agent.platform;
    return PLATFORMS[plan.goal.platform] ? plan.goal.platform : "grok";
  }
  function fullStarter(agent, platformId) {
    if (agent.starter_custom) return agent.starter_prompt;
    return agent.starter_prompt + "\n\n" + PLATFORMS[platformId].promptNote;
  }

  // ---------- Goal domains (keyword detection) ----------
  const DOMAINS = {
    video: {
      words: ["youtube", "channel", "video", "videos", "subscriber", "subscribers", "tiktok", "shorts", "podcast", "stream", "streaming", "views", "creator", "monetization", "monetize"],
      label: "video channel",
      metrics: "views, click-through rate, average view duration, subscribers, and monetization status",
      sources: "YouTube, X, Reddit, and creator forums",
      unit: "video",
      infer: ["content", "analysis", "research"]
    },
    golf: {
      words: ["golf", "handicap", "swing", "putting", "putt", "driver", "trackman", "fairway", "fairways", "birdie", "scratch", "clubhead"],
      label: "golf game",
      metrics: "handicap index, scores, fairways hit, greens in regulation, putts per round, and practice minutes",
      sources: "coaching content, stat tools, and your own round data",
      unit: "round",
      infer: ["habits", "analysis"]
    },
    declutter: {
      words: ["garage", "declutter", "decluttering", "clutter", "resell", "reselling", "attic", "basement", "marketplace", "ebay"],
      label: "declutter and sell project",
      metrics: "zones cleared, items listed, items sold, and money earned",
      sources: "sold listings on eBay and Facebook Marketplace, and local resale prices",
      unit: "item",
      infer: ["ops", "content"]
    },
    streaming: {
      words: ["streaming", "netflix", "hulu", "disney", "peacock", "paramount", "watchlist"],
      label: "streaming setup",
      metrics: "monthly streaming spend, services kept, and shows actually watched",
      sources: "each service's own site and price pages",
      unit: "service",
      infer: ["research", "analysis"]
    },
    fitness: {
      words: ["workout", "workouts", "gym", "fitness", "marathon", "run", "running", "strength", "lift", "lifting", "weight", "pounds", "lbs", "train", "training", "diet", "sleep", "health", "tennis", "pickleball"],
      label: "training",
      metrics: "sessions completed, key lifts or times, body weight, sleep, and how you feel",
      sources: "training research and your own logs",
      unit: "session",
      infer: ["habits", "analysis"]
    },
    app: {
      words: ["users", "signups", "app", "apps", "mvp", "saas", "software", "website", "site", "startup", "beta", "prototype", "ship", "deploy", "extension", "api"],
      label: "product",
      metrics: "signups, active users, retention, and feedback themes",
      sources: "competitor sites, Product Hunt, Hacker News, Reddit, and app stores",
      unit: "release",
      infer: ["building", "ops", "research"]
    },
    sales: {
      words: ["client", "clients", "customer", "customers", "revenue", "sales", "sell", "leads", "agency", "freelance", "consulting", "service", "offer", "pricing", "store", "shop", "etsy", "business"],
      label: "business",
      metrics: "leads, conversations, conversion rate, revenue, and cost to get a customer",
      sources: "competitor offers, customer reviews, and forums your buyers use",
      unit: "deal",
      infer: ["outreach", "research", "analysis"]
    },
    career: {
      words: ["job", "jobs", "career", "hire", "hired", "hiring", "interview", "interviews", "resume", "promotion", "raise", "linkedin"],
      label: "job search",
      metrics: "applications sent, replies, interviews, and offers",
      sources: "job boards, company career pages, and LinkedIn",
      unit: "application",
      infer: ["outreach", "research", "ops"]
    },
    writing: {
      words: ["book", "cookbook", "recipe", "recipes", "novel", "newsletter", "blog", "writing", "write", "substack", "essay", "essays", "chapter", "manuscript"],
      label: "writing",
      metrics: "words written, pieces published, subscribers, and open rate",
      sources: "similar writers, publications, and reader comments",
      unit: "piece",
      infer: ["content", "habits"]
    },
    learning: {
      words: ["learn", "learning", "study", "exam", "course", "language", "certification", "certificate", "skill", "skills", "class"],
      label: "learning",
      metrics: "study hours, lessons finished, practice scores, and weak topics",
      sources: "course material, practice tests, and good explainers",
      unit: "lesson",
      infer: ["habits", "research"]
    },
    money: {
      words: ["save", "saving", "savings", "budget", "debt", "invest", "investing", "money", "spend", "spending", "retire", "retirement", "emergency"],
      label: "finances",
      metrics: "money saved, spending by category, debt balance, and net worth",
      sources: "your statements and reputable personal finance sources",
      unit: "month",
      infer: ["analysis", "habits"]
    }
  };
  DOMAINS.home = {
    words: ["admin", "paperwork", "bills", "bill", "errands", "appointments", "appointment", "renewals", "renewal", "taxes", "declutter", "chores", "household", "documents", "deadlines", "autopay", "organize", "organized"],
    label: "life admin",
    metrics: "bills paid on time, open tasks, upcoming deadlines, and hours spent on admin",
    sources: "your bills, calendar, and official sites for any forms",
    unit: "task",
    infer: ["ops", "habits"]
  };
  DOMAINS.meals = {
    words: ["meal", "meals", "dinner", "dinners", "groceries", "grocery", "lunches", "breakfast", "pantry", "cooking", "cook", "cooked"],
    label: "family meals",
    metrics: "home-cooked dinners per week, grocery spend, food wasted, and meals the family liked",
    sources: "recipe sites, store flyers, and what your family actually eats",
    unit: "week",
    infer: ["ops", "research", "habits"]
  };
  const GENERIC = { label: "goal", metrics: "the 3 to 5 numbers that best show progress", sources: "reliable sources on the web", unit: "step", infer: [] };

  function words(text) {
    return (text || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  }

  function detectDomains(goal) {
    const w = new Set(words(goal));
    const hits = [];
    for (const [id, d] of Object.entries(DOMAINS)) {
      const n = d.words.filter((k) => w.has(k)).length;
      if (n) hits.push({ id, n });
    }
    hits.sort((a, b) => b.n - a.n);
    return hits.map((h) => h.id);
  }

  function inferHorizon(goal) {
    const t = (goal || "").toLowerCase();
    const m = t.match(/(\d+)\s*(day|days|week|weeks|month|months|year|years)/);
    if (m) {
      const n = parseInt(m[1], 10), u = m[2];
      if (u.startsWith("day")) return n <= 10 ? "days" : n <= 45 ? "weeks" : "months";
      if (u.startsWith("week")) return n <= 1 ? "days" : n <= 8 ? "weeks" : "months";
      if (u.startsWith("month")) return n <= 1 ? "weeks" : "months";
      return "months";
    }
    if (/\b(this week|tomorrow|by friday|this weekend)\b/.test(t)) return "days";
    if (/\b(this month|next month)\b/.test(t)) return "weeks";
    if (/\b(this year|next year|by summer|by spring|season)\b/.test(t)) return "months";
    if (/\b(grow|keep|maintain|consistent|every week|always)\b/.test(t)) return "ongoing";
    return null;
  }

  function inferWork(goal) {
    const t = (goal || "").toLowerCase();
    const out = [];
    const add = (k) => { if (!out.includes(k)) out.push(k); };
    for (const id of detectDomains(goal)) for (const k of DOMAINS[id].infer) add(k);
    if (/\b(research|compare|find|figure out)\b/.test(t)) add("research");
    if (/\b(post|posts|content|publish)\b/.test(t)) add("content");
    if (/\b(launch|organize|plan|project|move|wedding|event)\b/.test(t)) add("ops");
    if (/\b(track|measure|numbers|metrics|data)\b/.test(t)) add("analysis");
    if (/\b(build|code|coding|app)\b/.test(t)) add("building");
    if (/\b(habit|daily|consistent|practice|routine)\b/.test(t)) add("habits");
    return out.slice(0, 3);
  }

  // ---------- Shared prompt pieces ----------
  const RULES = [
    "Draft only. Never send, post, publish, buy, book, or delete anything without my explicit OK.",
    "If something is unclear, ask me one short question instead of guessing.",
    "Keep updates short. Lead with what matters most, then the next action."
  ];

  const HEALTH_RULE = "This is not medical advice. Keep to a safe, gradual pace, suggest I check with my doctor before big changes, and never suggest crash diets, extreme restriction, or skipping meals.";
  const isWeightGoal = (t) => /\b(lose|losing|lost|drop|shed)\b[^.]{0,30}\b(pounds?|lbs?|kg|kilos?|weight)\b|\bweight[- ]loss\b/i.test(t);
  function header(ctx, name) {
    const lines = [
      `You are my ${name}.`,
      `Goal: "${ctx.goal}"`,
      `Time frame: ${HORIZON[ctx.horizon].text}.`,
      `Success looks like: ${ctx.success ? ctx.success : "not defined yet. Help me define it in the first week."}`,
      `Time I can give this: ${CAPACITY[ctx.capacity].text}.`
    ];
    const tools = ctx.tools.filter((t) => t !== "none" && TOOLS[t]);
    lines.push(`Tools I have: ${tools.length ? tools.map((t) => TOOLS[t].label).join(", ") : "none connected yet"}.`);
    return lines.join("\n");
  }

  function prompt(ctx, name, job, how, format) {
    return [
      header(ctx, name),
      "",
      "Your job:",
      ...job.map((x) => "- " + x),
      "",
      "How to work:",
      ...how.map((x) => "- " + x),
      "",
      "Rules:",
      ...RULES.concat(ctx.health ? [HEALTH_RULE] : []).map((x) => "- " + x),
      "",
      "Format: " + format
    ].join("\n");
  }

  const pick = (ctx, low, med, high) => (ctx.capacity === "low" ? low : ctx.capacity === "high" ? high : med);
  const R = (name, cadence, trigger, text) => ({ name, cadence, trigger_type: trigger, prompt_template: text });

  // ---------- Role library ----------
  // kind: "visibility" (shows you where things stand) or "action" (produces work)
  const ROLES = {
    coordinator: {
      kind: "visibility",
      phase: 5,
      workstream: "Plan, priorities, and blockers",
      names: { default: "Coordinator", app: "Launch Coordinator", video: "Channel Coordinator", sales: "Ops Coordinator", golf: "Season Coordinator", career: "Search Coordinator" },
      purpose: () => "Keeps a living checklist, tells you the next 3 actions, and calls out what is blocked.",
      connections: ["calendar", "files"],
      starter: (ctx, n) => prompt(ctx, n,
        ["Keep one living checklist for this goal, grouped into Now, Next, and Later.",
          "Each update: what got done, the top 3 next actions, and anything blocked.",
          "Notice when something has stalled for a week and say so plainly.",
          "Protect my time: suggest what to drop when the list gets longer than I can handle."],
        ["Ask me what changed instead of assuming.",
          "Break big items into steps that take 30 minutes or less.",
          "When I miss things, adjust the plan. Do not lecture."],
        "Short headers and bullets. Under 150 words unless I ask for more."),
      routines: (ctx, n) => {
        const out = [];
        if (ctx.horizon === "days") {
          out.push(R("Morning plan", "Daily at 8:00 AM", "schedule", `Give me today's plan for "${ctx.goal}": the 3 most important actions, what is blocked, and what I can skip. Under 100 words.`));
        } else {
          out.push(R("Status digest", pick(ctx, "Mon, Wed, Fri at 8:00 AM", "Weekdays at 8:00 AM", "Daily at 8:00 AM"), "schedule",
            `Status for "${ctx.goal}": (1) done since last update, (2) top 3 next actions, (3) blockers and who or what can clear them. Under 150 words.`));
          out.push(R("Weekly reset", "Sundays at 6:00 PM", "schedule",
            `Weekly reset for "${ctx.goal}". Review the checklist, mark what is done, move stale items, and propose next week's top 3 priorities. Ask me to confirm.`));
        }
        return out;
      },
      firstTask: (ctx) => `Build a living checklist for "${ctx.goal}". Break it into 5 to 8 concrete steps, sort them into Now, Next, and Later, then ask me which one to start with.`
    },

    researcher: {
      kind: "action",
      phase: 1,
      workstream: "Research and what is changing",
      names: { default: "Researcher", video: "Trend Researcher", app: "Market Researcher", sales: "Market Researcher", golf: "Training Researcher", fitness: "Training Researcher", career: "Job Market Researcher", learning: "Study Researcher", money: "Money Researcher" },
      purpose: (ctx, d) => `Finds what matters from ${d.sources} and sends a short digest so you stop searching by hand.`,
      connections: ["web", "files"],
      starter: (ctx, n, d) => prompt(ctx, n,
        [`Find high-signal information about this goal from ${d.sources}.`,
          "Separate facts from opinions and say how confident you are.",
          "Track what changes over time and point out anything that should change my plan.",
          "Collect real examples of people who already did this well, and what they did differently."],
        ["Prefer primary sources. Link every claim you can.",
          "Skip anything I already know. Ask me what I know if you are unsure.",
          "End each digest with 1 to 2 things worth testing."],
        "A numbered digest of 3 to 5 items, each with one line on why it matters and a link."),
      routines: (ctx, n, d) => {
        if (ctx.horizon === "days") return [R("Quick research", "On demand", "manual", `Research this question for "${ctx.goal}": [your question]. Give me the 3 best answers with links and a recommendation.`)];
        const out = [R("Research digest", pick(ctx, "Weekly on Monday at 9:00 AM", "Mon and Thu at 9:00 AM", "Weekdays at 9:00 AM"), "schedule",
          `Research digest for "${ctx.goal}". Check ${d.sources} for anything new since last time. Give me the 3 to 5 most useful items with links, and one thing I should try this week.`)];
        if (ctx.horizon === "ongoing") out.push(R("Monthly landscape check", "First Monday of each month", "schedule", `Monthly landscape for "${ctx.goal}": what changed this month, who is doing it best right now, and what I should stop or start.`));
        return out;
      },
      firstTask: (ctx, d) => `For "${ctx.goal}", list the 5 most important things I should understand first, then find 3 real examples of people or projects that already succeeded at something similar and what they did.`
    },

    strategist: {
      kind: "action",
      phase: 2,
      workstream: "Offer, strategy, and positioning",
      names: { default: "Strategist", app: "Launch Strategist", sales: "Offer Designer", video: "Channel Strategist", career: "Career Strategist" },
      purpose: () => "Turns the goal into a clear plan: who it is for, what you offer, and the few bets most likely to work.",
      connections: ["files", "web"],
      starter: (ctx, n) => prompt(ctx, n,
        ["Help me decide who this is for, what problem it solves, and why someone would pick it.",
          "Turn the goal into 2 to 3 bets with a clear test for each.",
          "Challenge weak assumptions. Tell me when an idea is a distraction.",
          "Keep a one-page strategy doc current as we learn."],
        ["Give me options with trade-offs, then a recommendation.",
          "Use real numbers when you can and say when you are estimating.",
          "Favor cheap, fast tests over big launches."],
        "One-page summaries. Tables for comparisons."),
      routines: (ctx) => [
        R("Strategy check", ctx.horizon === "days" ? "On demand" : "Weekly on Friday at 10:00 AM", ctx.horizon === "days" ? "manual" : "schedule",
          `Strategy check for "${ctx.goal}". Based on what happened this week, which bet is working, which is not, and what should we change? Give me one recommendation.`)
      ],
      firstTask: (ctx) => `Write a one-page plan for "${ctx.goal}": who it is for, the core promise, 3 bets to test, and how we will know each one worked. Ask me 3 questions first if you need to.`
    },

    content: {
      kind: "action",
      phase: 3,
      workstream: "Content and publishing",
      names: { default: "Content Creator", video: "Video Content Planner", writing: "Writing Partner", app: "Launch Content Writer", sales: "Content Creator" },
      purpose: (ctx, d) => (d.id === "video" ? "Plans video ideas, titles, hooks, and scripts so you always know what to make next." : "Turns ideas and progress into posts, emails, and drafts that are ready for a light edit."),
      connections: ["social", "files"],
      starter: (ctx, n, d) => prompt(ctx, n,
        d.id === "video"
          ? ["Keep a running list of video ideas ranked by how likely they are to perform.",
            "For each idea, write 3 title options, a thumbnail concept, and a hook for the first 5 seconds.",
            "Draft scripts in my voice. Keep my style and running jokes consistent.",
            "Suggest short clips I can cut from long videos."]
          : ["Keep a running list of content ideas tied to this goal.",
            "Draft posts, emails, or articles in my voice, ready for a light edit.",
            "Repurpose one strong idea into several formats.",
            "Point out which past pieces did best and why."],
        ["Write plainly. No hype words, no filler.",
          "Give 2 to 3 options for headlines and openers.",
          "Ask me for my tone and audience once, then remember them."],
        "Drafts clearly marked DRAFT, with options listed first."),
      routines: (ctx, n, d) => {
        const out = [R(d.id === "video" ? "Video idea batch" : "Content drafts",
          pick(ctx, "Weekly on Tuesday at 10:00 AM", "Tue and Fri at 10:00 AM", "Mon, Wed, Fri at 10:00 AM"), "schedule",
          d.id === "video"
            ? `Give me 3 new video ideas for "${ctx.goal}", each with 3 titles, a thumbnail idea, and a 5-second hook. Mark your top pick.`
            : `Draft 1 to 2 pieces of content for "${ctx.goal}" based on recent progress or ideas. Mark them DRAFT and keep them ready for a light edit.`)];
        if (ctx.capacity !== "low" && ctx.horizon !== "days") out.push(R("Repurpose", "Weekly on Thursday at 2:00 PM", "schedule", `Take the best piece I made this week for "${ctx.goal}" and turn it into 3 short posts or clips. Drafts only.`));
        return out;
      },
      firstTask: (ctx, d) => d.id === "video"
        ? `Look at what I make now and what similar channels do well. Give me 10 video ideas for "${ctx.goal}" ranked by potential, with a title and hook for the top 3.`
        : `Suggest 5 content angles that would move "${ctx.goal}" forward, then draft the strongest one.`
    },

    outreach: {
      kind: "action",
      phase: 3,
      workstream: "Outreach and relationships",
      names: { default: "Outreach Operator", career: "Networking Partner", sales: "Sales Outreach Operator", video: "Collab Scout", app: "Early User Outreach" },
      purpose: () => "Finds the right people, drafts specific messages, and keeps track of who needs a follow-up.",
      connections: ["email", "sheets"],
      starter: (ctx, n) => prompt(ctx, n,
        ["Build and maintain a short list of people worth contacting, with why each one fits.",
          "Draft warm, specific messages. Never generic templates.",
          "Track every open conversation and tell me when a follow-up is due.",
          "Learn from replies: what worked, what did not."],
        ["Under 120 words per message unless I ask for longer.",
          "One clear ask per message.",
          "Respect people's time. No more than 2 follow-ups."],
        "A table of people (name, why, status, next step) plus drafts marked DRAFT."),
      routines: (ctx) => [
        R("Outreach review", pick(ctx, "Weekly on Tuesday at 9:00 AM", "Mon, Wed, Fri at 9:00 AM", "Weekdays at 9:00 AM"), "schedule",
          `Outreach review for "${ctx.goal}": open conversations, follow-ups due today with drafts, and up to 3 new people worth contacting. Drafts only.`)
      ],
      firstTask: (ctx) => `Help me plan the first wave of outreach for "${ctx.goal}". Who are the 10 best people or groups to contact first, and draft a message for the top one.`
    },

    inbox: {
      kind: "action",
      phase: 3,
      workstream: "Email and admin",
      names: { default: "Inbox Operator" },
      purpose: () => "Sorts email related to the goal, drafts replies, and pulls out dates and to-dos.",
      connections: ["email", "calendar"],
      starter: (ctx, n) => prompt(ctx, n,
        ["Watch my email for anything related to this goal.",
          "Draft replies for my review. Flag anything urgent.",
          "Pull out dates, deadlines, and to-dos and suggest calendar holds.",
          "Unsubscribe suggestions only. Never unsubscribe or delete on your own."],
        ["Group by: needs me today, can wait, FYI.",
          "Match my writing style from my sent mail."],
        "A short triage list, then drafts."),
      routines: (ctx) => [
        R("Inbox triage", pick(ctx, "Weekdays at 7:30 AM", "Weekdays at 7:30 AM and 1:00 PM", "Weekdays at 7:30 AM, 12:00 PM, 4:00 PM"), "schedule",
          `Check new email related to "${ctx.goal}". Group it into needs me today, can wait, and FYI. Draft replies for the first group.`),
        R("Important email alert", "When a matching email arrives", "event", `A new email arrived that looks related to "${ctx.goal}". Tell me in one line why it matters and draft a reply.`)
      ],
      firstTask: (ctx) => `Look through my last 2 weeks of email and find everything related to "${ctx.goal}". List open threads, deadlines, and who is waiting on me.`
    },

    analyst: {
      kind: "visibility",
      phase: 4,
      workstream: "Metrics and decisions",
      names: { default: "Analyst", video: "Channel Analyst", golf: "Stats Analyst", fitness: "Progress Analyst", app: "Metrics Analyst", sales: "Pipeline Analyst", money: "Budget Analyst", career: "Search Analyst" },
      purpose: (ctx, d) => `Tracks ${d.metrics}, spots trends, and tells you what to change.`,
      connections: ["sheets", "files"],
      starter: (ctx, n, d) => prompt(ctx, n,
        [`Track ${d.metrics}.`,
          "Compare this period to the last one and to the target.",
          "Explain what changed and the most likely reason.",
          "Recommend one change at a time so we can tell what worked."],
        ["Numbers first, then one paragraph of meaning.",
          "Say when data is missing or too small to trust.",
          "Keep a simple log I can paste into a spreadsheet."],
        "A small table of numbers, then 3 bullets: what changed, why, what to do."),
      routines: (ctx) => {
        const out = [R("Weekly numbers", ctx.horizon === "days" ? "At the end of the push" : "Weekly on Friday at 4:00 PM", ctx.horizon === "days" ? "manual" : "schedule",
          `Weekly numbers for "${ctx.goal}". I will paste or connect the latest data. Show this week vs last week vs target, explain the biggest change, and recommend one adjustment.`)];
        if (ctx.horizon === "months" || ctx.horizon === "ongoing") out.push(R("Monthly review", "Last Friday of each month", "schedule", `Monthly review for "${ctx.goal}": trend over the month, are we on pace for the target, and what to double down on or stop.`));
        return out;
      },
      firstTask: (ctx, d) => `For "${ctx.goal}", pick the 3 to 5 numbers that best show progress (start from: ${d.metrics}). Make a simple tracking table I can fill in, and tell me my baseline is missing if it is.`
    },

    builder: {
      kind: "action",
      phase: 3,
      workstream: "Building and shipping",
      names: { default: "Technical Lead", app: "Technical Lead" },
      purpose: () => "Plans the build, breaks it into small shippable pieces, and helps unblock technical problems.",
      connections: ["code", "files"],
      starter: (ctx, n) => prompt(ctx, n,
        ["Keep a short build plan: what ships first, what can wait, and what to cut.",
          "Break work into tasks that take an hour or two.",
          "Prefer the simplest stack that works. Flag risks early: security, cost, and lock-in.",
          "Review my code or plans and give specific, fixable notes."],
        ["Always say what to test and how.",
          "Never put secrets or API keys in code or chat.",
          "Never deploy or push to a live site without my OK."],
        "Numbered steps with a clear definition of done."),
      routines: (ctx) => [
        R("Build check-in", pick(ctx, "Mon and Thu at 10:00 AM", "Every other day at 10:00 AM", "Weekdays at 10:00 AM"), "schedule",
          `Build check-in for "${ctx.goal}": what shipped, what is in progress, the next smallest shippable task, and any technical risk I should know about.`)
      ],
      firstTask: (ctx) => `Outline the smallest working version of "${ctx.goal}". List the features to keep, the ones to cut, the simplest stack, and a first sprint of 5 to 8 tasks.`
    },

    coach: {
      kind: "action",
      phase: 1,
      workstream: "Practice and habits",
      names: { default: "Accountability Coach", golf: "Practice Coach", fitness: "Training Coach", learning: "Study Coach", writing: "Writing Coach", money: "Money Coach" },
      purpose: (ctx, d) => (d.id === "golf" ? "Plans your practice, checks in after sessions, and adjusts the plan to what is actually happening." : "Checks in, keeps the habit small and steady, and adjusts the plan when life gets in the way."),
      connections: ["calendar"],
      starter: (ctx, n, d) => prompt(ctx, n,
        d.id === "golf"
          ? ["Build a weekly practice plan split between range work, short game, putting, and on-course play.",
            "Weight practice toward the parts of my game that cost the most strokes.",
            "Check in after each session: what I worked on, what improved, what felt off.",
            "Adjust the plan every week based on my scores and stats."]
          : ["Help me set the smallest version of this habit that I can do on a bad day.",
            "Check in on a schedule and ask what happened, without judgment.",
            "When I miss, help me redesign the plan, not just try harder.",
            "Celebrate streaks briefly, then move on."],
        ["Be direct and supportive.",
          "One question at a time in check-ins.",
          "Keep a simple log of what I did."],
        "Short messages. One clear action for tomorrow."),
      routines: (ctx, n, d) => {
        const out = [R(d.id === "golf" ? "Practice check-in" : "Daily check-in", pick(ctx, "Daily at 7:00 PM, 1 question", "Daily at 7:00 PM", "Daily at 7:00 AM and 7:00 PM"), "schedule",
          d.id === "golf"
            ? `Practice check-in for "${ctx.goal}". Ask what I practiced today and how it went, log it, and give me the one focus for my next session.`
            : `Check-in for "${ctx.goal}". Ask what I did today, note any friction, and give me the smallest useful action for tomorrow.`)];
        if (ctx.horizon !== "days") out.push(R("Weekly plan", "Sundays at 5:00 PM", "schedule", `Plan next week for "${ctx.goal}" based on last week's log. Keep it realistic for ${CAPACITY[ctx.capacity].text}.`));
        return out;
      },
      firstTask: (ctx, d) => d.id === "golf"
        ? `Help me build a weekly practice plan for "${ctx.goal}". Ask me about my current handicap, typical scores, practice time, and where I lose the most strokes first.`
        : `Help me design the minimum version of a daily or weekly routine for "${ctx.goal}" that fits ${CAPACITY[ctx.capacity].text}. Ask me 3 questions first.`
    },

    scheduler: {
      kind: "action",
      phase: 3,
      workstream: "Time and calendar",
      names: { default: "Scheduler", golf: "Practice Scheduler", fitness: "Training Scheduler" },
      purpose: () => "Finds and protects time on your calendar for the work that moves the goal.",
      connections: ["calendar"],
      starter: (ctx, n) => prompt(ctx, n,
        ["Look at my calendar and suggest the best blocks for this goal each week.",
          "Protect those blocks. Warn me when something tries to take them.",
          "Move blocks when plans change and tell me what moved.",
          "Never accept or decline invites for me."],
        ["Respect my existing commitments and sleep.",
          "Suggest, then wait for my OK before adding anything."],
        "A short list of proposed blocks with day, time, and length."),
      routines: (ctx) => [
        R("Plan the week", "Sundays at 4:00 PM", "schedule", `Look at my calendar for next week and propose time blocks for "${ctx.goal}" that fit ${CAPACITY[ctx.capacity].text}. Wait for my OK before adding them.`),
        R("Conflict alert", "When a new event overlaps a goal block", "event", `A new event overlaps a block I set for "${ctx.goal}". Suggest the best new time.`)
      ],
      firstTask: (ctx) => `Look at my next 2 weeks and propose the time blocks I should protect for "${ctx.goal}". Do not add anything yet.`
    },

    monitor: {
      kind: "visibility",
      phase: 4,
      workstream: "Alerts and watching",
      names: { default: "Monitor", video: "Channel Monitor", app: "Mentions Monitor", sales: "Market Monitor", career: "Job Alert Monitor", money: "Price Monitor" },
      purpose: () => "Watches for the specific events that matter and alerts you only when one happens.",
      connections: ["web", "social", "email"],
      starter: (ctx, n, d) => prompt(ctx, n,
        ["Watch for the specific signals I list, and nothing else.",
          d.id === "video" ? "Examples: policy or monetization changes, a video taking off or dropping, comments that need me." :
            d.id === "app" ? "Examples: mentions of my product, competitor launches, reviews, and outage reports." :
              d.id === "career" ? "Examples: new postings that match my criteria at my target companies." :
                "Examples: new mentions, price changes, deadlines, and news about this goal.",
          "Only message me when a signal fires. Stay quiet otherwise.",
          "Read only. Never reply, like, follow, or post."],
        ["Each alert: what happened, why it matters, and one suggested action.",
          "Do not repeat alerts I already saw."],
        "One-line alerts with a link."),
      routines: (ctx) => [
        R("Signal sweep", pick(ctx, "Daily at 6:00 PM", "Daily at 9:00 AM and 6:00 PM", "Every 3 hours from 8:00 AM to 8:00 PM"), "schedule",
          `Check for new signals related to "${ctx.goal}" since the last check. Message me only if something important happened. Otherwise stay quiet.`),
        R("Weekly quiet summary", "Fridays at 5:00 PM", "schedule", `Summarize any signals this week for "${ctx.goal}" in 3 bullets, even if none fired.`)
      ],
      firstTask: (ctx) => `For "${ctx.goal}", suggest the 5 most useful things to watch for, with where to check each one. Then wait for me to pick which ones to monitor.`
    }
  };

  // ---------- Scoring ----------
  // Friendly names for the everyday domains added with the quick-start templates.
  Object.assign(ROLES.coordinator.names, { home: "Life Admin Coordinator", meals: "Meal Plan Coordinator" });
  Object.assign(ROLES.coach.names, { home: "Admin Habit Coach", meals: "Weekly Meal Coach" });
  Object.assign(ROLES.researcher.names, { home: "Paperwork Researcher", meals: "Recipe and Deals Researcher" });
  Object.assign(ROLES.analyst.names, { home: "Bills Tracker", meals: "Grocery Budget Analyst" });
  Object.assign(ROLES.scheduler.names, { home: "Appointments Scheduler", meals: "Meal Calendar Planner" });

  function score(ctx) {
    const w = (k) => ctx.work.includes(k);
    const t = (k) => ctx.tools.includes(k);
    const d = ctx.domains;
    const dm = (k) => d.includes(k);
    const H = ctx.horizon, C = ctx.capacity;
    const txt = (ctx.goal + " " + ctx.success).toLowerCase();
    const has = (re) => re.test(txt);
    const s = {};
    const why = {};
    const add = (role, pts, reason) => { s[role] = (s[role] || 0) + pts; if (reason) (why[role] = why[role] || []).push(reason); };
    Object.keys(ROLES).forEach((r) => { s[r] = 0; why[r] = []; });

    add("coordinator", 3, "Every plan needs one place that knows what is next");
    if (w("ops")) add("coordinator", 3, "you picked operations and project management");
    if (H === "months" || H === "ongoing") add("coordinator", 1, "a longer time frame needs a steady status check");
    if (ctx.work.length >= 3) add("coordinator", 1, "you are juggling several kinds of work");

    if (w("research")) add("researcher", 4, "you picked research");
    if (t("web")) add("researcher", 1, "you have web research");
    if (H !== "days") add("researcher", 1, "you have more than a few days, so staying current pays off");
    if (dm("video") || dm("app") || dm("sales") || dm("career")) add("researcher", 1, "your goal depends on what others in the space are doing");

    if (dm("app") || dm("sales")) add("strategist", 2, "your goal needs a clear offer and positioning");
    if (has(/\b(launch|offer|pricing|price|position|niche|monetiz)/)) add("strategist", 2, "your goal mentions launching, offers, or pricing");
    if (H === "days") add("strategist", -2);

    if (w("content")) add("content", 5, "you picked content creation");
    if (t("social")) add("content", 1, "you have social accounts to publish to");
    if (dm("video") || dm("writing")) add("content", 2, "your goal is built on making content");

    if (w("outreach")) add("outreach", 5, "you picked outreach");
    if (t("email")) add("outreach", 1, "you have email connected");
    if (dm("sales") || dm("career")) add("outreach", 2, "your goal depends on reaching people");

    if (t("email") && (w("ops") || w("outreach"))) add("inbox", 3, "you have email and the goal runs through it");
    if (has(/\b(email|inbox|reply|replies)\b/)) add("inbox", 2, "your goal mentions email");

    if (w("analysis")) add("analyst", 5, "you picked analysis and tracking");
    if (t("sheets")) add("analyst", 1, "you have spreadsheets to track numbers");
    if (/\d/.test(ctx.success) || has(/\b(under|over|at least|per|percent|%|subscribers|handicap|revenue|users)\b/)) add("analyst", 2, "your success target is a number you can track");
    if (dm("golf") || dm("money") || dm("video")) add("analyst", 1, "progress here shows up in the numbers");
    if (H === "months" || H === "ongoing") add("analyst", 1);

    if (w("building")) add("builder", 5, "you picked building and coding");
    if (t("code")) add("builder", 2, "you have code or GitHub");
    if (dm("app")) add("builder", 2, "your goal is to build a product");

    if (w("habits")) add("coach", 5, "you picked personal habits and accountability");
    if (dm("golf") || dm("fitness") || dm("learning")) add("coach", 3, "results here come from steady practice");
    if (dm("writing")) add("coach", 1);

    if (t("calendar") && (w("habits") || w("ops"))) add("scheduler", 2, "you have a calendar and the goal needs protected time");
    if (t("calendar") && (dm("golf") || dm("fitness") || dm("learning"))) add("scheduler", 1, "practice only happens if it is on the calendar");
    if (C === "low") add("scheduler", -1);

    if (H === "ongoing") add("monitor", 2, "the goal is ongoing, so something should keep watch");
    if (C === "high") add("monitor", 1, "you can act on alerts quickly");
    if (has(/\b(watch|alert|monitor|price|prices|news|mentions|policy|track)\b/)) add("monitor", 3, "your goal involves watching for changes");
    if (dm("video") && has(/\b(monetiz|policy|demonetiz)/)) add("monitor", 2, "platform policy changes affect you directly");
    if (H === "days") add("monitor", -2);

    return { scores: s, why };
  }

  function domainFor(ctx) {
    const id = ctx.domains[0];
    return id ? Object.assign({ id }, DOMAINS[id]) : Object.assign({ id: "generic" }, GENERIC);
  }

  function nameFor(roleId, d) {
    const n = ROLES[roleId].names;
    return n[d.id] || n.default;
  }

  function buildAgent(roleId, ctx, d, reasons) {
    const role = ROLES[roleId];
    const name = nameFor(roleId, d);
    const have = ctx.tools;
    return {
      id: roleId + "-" + Math.random().toString(36).slice(2, 8),
      role_id: roleId,
      role: name,
      kind: role.kind,
      purpose: role.purpose(ctx, d),
      why: reasons && reasons.length ? reasons : [],
      priority: role.phase,
      starter_prompt: role.starter(ctx, name, d),
      suggested_routines: role.routines(ctx, name, d),
      required_connections: role.connections.map((c) => ({ id: c, label: TOOLS[c].connect, have: have.includes(c) || c === "web" })),
      first_task: role.firstTask(ctx, d),
      status: "suggested",
      notes: ""
    };
  }

  function normalize(input) {
    const ctx = {
      goal: (input.goal || "").trim().replace(/\s+/g, " "),
      horizon: HORIZON[input.horizon] ? input.horizon : "weeks",
      work: (input.work || []).filter((k) => WORK[k]).slice(0, 3),
      otherWork: (input.otherWork || "").trim(),
      tools: [...new Set((input.tools || []).map(toolKey).filter(Boolean))],
      capacity: CAPACITY[input.capacity] ? input.capacity : "medium",
      success: (input.success || "").trim(),
      platform: platformsFrom(input)[0],
      platforms: platformsFrom(input)
    };
    if (ctx.tools.includes("none")) ctx.tools = [];
    ctx.health = isWeightGoal(ctx.goal + " " + ctx.success);
    ctx.domains = detectDomains(ctx.goal + " " + ctx.success + " " + ctx.otherWork);
    // If the person picked nothing, infer work types from the goal so the plan still fits.
    ctx.inferredWork = ctx.work.length ? [] : inferWork(ctx.goal);
    if (!ctx.work.length) ctx.work = ctx.inferredWork.slice();
    return ctx;
  }

  function generatePlan(input) { return assignPlatforms(generateRaw(input), platformsFrom(input)); }
  function generateRaw(input) {
    if (input && input.pack && PACKS[input.pack]) return PACKS[input.pack].generate(input);
    const ctx = normalize(input);
    if (!ctx.goal) throw new Error("Goal is required");
    const auto = Object.values(PACKS).find((pk) => pk.match && pk.match(ctx));
    if (auto) return auto.generate(input);
    const d = domainFor(ctx);
    const { scores, why } = score(ctx);

    let max = CAPACITY[ctx.capacity].max;
    if (ctx.horizon === "days") max = Math.min(max, 3);
    const ranked = Object.keys(scores).sort((a, b) => scores[b] - scores[a] || ROLES[a].phase - ROLES[b].phase);
    let chosen = ranked.filter((r) => scores[r] >= 3).slice(0, max);
    for (const r of ranked) { if (chosen.length >= 2) break; if (!chosen.includes(r)) chosen.push(r); }

    // Output rule: at least one visibility agent and one action agent.
    const isVis = (r) => ROLES[r].kind === "visibility";
    if (!chosen.some(isVis)) {
      const v = ranked.find((r) => isVis(r) && !chosen.includes(r));
      if (chosen.length >= max) chosen.pop();
      chosen.push(v);
    }
    if (!chosen.some((r) => !isVis(r))) {
      const a = ranked.find((r) => !isVis(r) && !chosen.includes(r));
      if (chosen.length >= max) {
        const idx = chosen.map((r, i) => [r, i]).filter(([r]) => r !== "coordinator" && r !== "analyst").pop();
        chosen.splice(idx ? idx[1] : chosen.length - 1, 1);
      }
      chosen.push(a);
    }
    // When capacity is low, the analyst can cover visibility if it already scored well; avoid stacking two visibility agents.
    if (ctx.capacity === "low" && chosen.includes("coordinator") && chosen.includes("analyst") && chosen.length >= 3) {
      chosen = chosen.filter((r) => r !== (scores.analyst >= scores.coordinator ? "coordinator" : "analyst"));
      const extra = ranked.find((r) => !chosen.includes(r) && !isVis(r) && scores[r] >= 3);
      if (extra) chosen.push(extra);
    }

    const agents = chosen
      .map((r) => buildAgent(r, ctx, d, why[r]))
      .sort((a, b) => a.priority - b.priority || scores[b.role_id] - scores[a.role_id]);

    const streams = ranked.filter((r) => scores[r] > 0).map((r) => ROLES[r].workstream);
    const workstreams = streams.slice(0, 7);
    while (workstreams.length < 3) workstreams.push(["Plan, priorities, and blockers", "Research and what is changing", "Metrics and decisions"].find((x) => !workstreams.includes(x)));

    const now = new Date().toISOString();
    return {
      id: "plan-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      version: 1,
      goal: {
        statement: ctx.goal,
        horizon: ctx.horizon,
        work_types: ctx.work,
        inferred_work_types: ctx.inferredWork,
        other_work: ctx.otherWork,
        available_tools: ctx.tools,
        capacity: ctx.capacity,
        success_criteria: ctx.success,
        domain: d.id,
        platform: ctx.platform,
        status: "active",
        created_at: now
      },
      workstreams,
      agents,
      scores,
      created_at: now,
      updated_at: now
    };
  }

  function contextFromPlan(plan) {
    const g = plan.goal;
    return normalize({ goal: g.statement, horizon: g.horizon, work: g.work_types, tools: g.available_tools, capacity: g.capacity, success: g.success_criteria, otherWork: g.other_work, platform: g.platform, platforms: g.platforms });
  }

  // Build any role for an existing plan (used by "Add an agent").
  // ---------- Team packs: specialized teams (trips, garage selling, streaming, family dinners) ----------
  // A pack registers { id, roleIds, roleName(r), agentFor(plan, r), generate(input), match(ctx)?, markdown(plan)?, safety(plan)?, end? }.
  const PACKS = {};
  function registerPack(pk) { PACKS[pk.id] = pk; return pk; }
  function packOf(plan) { return plan.trip ? PACKS.trip || null : plan.team && PACKS[plan.team.pack] ? PACKS[plan.team.pack] : null; }
  function agentForPlan(plan, roleId) {
    const a = agentForRaw(plan, roleId), list = (ensurePlatforms(plan).goal.platforms), used = {};
    plan.agents.forEach((x) => { used[x.platform] = (used[x.platform] || 0) + 1; });
    a.platform = pickPlatform(a, list, used); a.platform_custom = false;
    return a;
  }
  function agentForRaw(plan, roleId) {
    const pk = packOf(plan); if (pk) return pk.agentFor(plan, roleId);
    const ctx = contextFromPlan(plan);
    const d = domainFor(ctx);
    const { why } = score(ctx);
    return buildAgent(roleId, ctx, d, why[roleId]);
  }

  function addableRoles(plan) {
    const inPlan = new Set(plan.agents.map((a) => a.role_id));
    const pk = packOf(plan), pool = pk ? pk.roleIds : Object.keys(ROLES);
    return pool.filter((r) => !inPlan.has(r));
  }
  function roleLabel(plan, r) {
    const pk = packOf(plan); if (pk) return pk.roleName(r);
    return nameFor(r, domainFor(normalize({ goal: plan.goal.statement, success: plan.goal.success_criteria })));
  }
  function startHere(plan) {
    const multi = (plan.goal.platforms || []).length > 1;
    const steps = plan.agents.map((a) => {
      const r = a.suggested_routines[0], P = PLATFORMS[platformOf(plan, a)];
      return `${a.role}${multi ? ` (${P.label})` : ""}: ` + P.steps(a, r).join(" ");
    });
    if (plan.agents.length > 1) steps.push("Give it a week before adding or changing agents. Remove any agent whose updates you stop reading.");
    return steps;
  }

  // ---------- While You Sleep: overnight routines (prompt text verbatim, placeholders filled from the plan) ----------
  const SLEEP = {
    research: { name: "Nightly Research Digest", cadence: "Nightly, or at 6–7 AM", text: (g) => `You are my Trend Researcher. Goal: ${g}.

Overnight task:
Scan the most relevant recent sources (YouTube, X, Reddit, news, forums, or whatever fits the goal) for high-signal developments.

Return only:
- 3–5 bullet points of the most important things I should know
- 1 clear opportunity or risk
- 1 suggested next action for me

Keep the entire response under 150 words. Lead with the single most important item. Do not include filler or general advice.` },
    content: { name: "Overnight Content Prep", cadence: "Nightly, or 3–4x per week", text: (g) => `You are my Content Creator. Goal: ${g}.

Overnight task:
Using any recent research, progress notes, or context you have, prepare materials I can use tomorrow.

Return:
- 2 specific content ideas or angles
- A short outline or draft opening for the strongest one
- Any hooks, titles, or key points that would make it stronger

Keep everything concrete and ready for light editing. No generic suggestions.` },
    metrics: { name: "Overnight Metrics Check", cadence: "Nightly, or every other night", text: (g, s) => `You are my Analyst. Goal: ${g}. Success looks like: ${s}.

Overnight task:
Review the key signals or metrics relevant to this goal.

Return:
- Current status on the most important 2–3 metrics (or best available proxies)
- Any notable changes since the last check
- One observation or recommendation

If you lack fresh data, clearly say what is missing and what I should provide. Keep the response under 120 words.` },
    brief: { name: "Morning Priority Brief", cadence: "Every morning at 7 AM", text: (g) => `You are my Coordinator. Goal: ${g}.

Overnight / morning task:
Synthesize everything from the other agents and any recent context.

Return a short brief with exactly these sections:
1. What moved overnight (or since last check)
2. Top 1–3 priorities for today
3. Any blockers or decisions needed from me
4. Single most important next action

Be direct and concise. Total length under 150 words.` },
    // Fallback for roles without a close match (written in the same style).
    prep: { name: "Overnight Prep", cadence: "Nightly, or 3–4x per week", text: (g, s, role) => `You are my ${role}. Goal: ${g}.

Overnight task:
Review where things stand for your part of this goal, using any recent notes or context you have.

Return:
- What is done and what is still open
- The one thing I should do tomorrow
- Anything you need from me

Keep it under 120 words. If you are missing information, say what it is instead of guessing.` }
  };
  // Closest overnight prompt for each role.
  const SLEEP_FOR_ROLE = { researcher: "research", monitor: "research", strategist: "research", content: "content", outreach: "content", analyst: "metrics", coordinator: "brief" };
  const SLEEP_STEP = { research: (n) => `Ensure the ${n} has produced a digest`, content: (n) => `Ensure the ${n} has prepared ideas or drafts`, metrics: (n) => `Ensure the ${n} has checked key signals`, prep: (n) => `Ensure the ${n} has reported where things stand` };
  // What the consolidated morning brief should cover, given the kinds of routines included.
  const BRIEF_INC = { research: "Key findings", content: "Ready-to-use content or ideas", metrics: "Metric snapshot" };
  function briefIncludes(kinds, prepLabel) {
    const out = [];
    ["research", "content", "metrics"].forEach((k) => { if (kinds.has(k)) out.push(BRIEF_INC[k]); });
    kinds.forEach((k) => { if (SLEEP[k] && SLEEP[k].inc && !out.includes(SLEEP[k].inc)) out.push(SLEEP[k].inc); });
    if (kinds.has("prep")) out.push(prepLabel);
    out.push("Today’s top priorities and the single most important action");
    return out;
  }
  function sleepFor(plan) {
    const g = plan.goal.statement.replace(/[.\s]+$/, "");
    const s = plan.goal.success_criteria || "not defined yet, so help me define it";
    const routines = plan.agents.map((a) => {
      const k = SLEEP_FOR_ROLE[a.role_id] || "prep", t = SLEEP[k];
      return { agentId: a.id, role: a.role, role_id: a.role_id, kind: k, name: t.name, cadence: t.cadence, prompt: t.text(g, s, a.role, plan), entry: k === "brief" };
    });
    const workers = routines.filter((r) => r.kind !== "brief");
    const kinds = new Set(workers.map((r) => r.kind));
    const steps = workers.map((r) => (SLEEP_STEP[r.kind] || SLEEP_STEP.prep)(r.role));
    const inc = briefIncludes(kinds, "Where each agent stands");
    steps.push(`Produce a single consolidated morning brief that includes:\n${inc.map((x) => "   - " + x).join("\n")}`);
    const master = `You manage overnight work for the goal: ${g}.

Agents involved:
${plan.agents.map((a) => `- ${a.role}`).join("\n")}

Your job each night/morning:
${steps.map((x, i) => `${i + 1}. ${x}`).join("\n")}

Output only the consolidated brief. Keep it scannable and under 250 words.`;
    return {
      routines, master,
      hasBrief: routines.some((r) => r.entry),
      morning: { title: `Read your morning brief: ${g}`, when: "07:15", repeat: "daily" },
      note: "Overnight agents only know what their platform can actually access. Connect your sources or paste your numbers in. The Analyst will ask instead of guessing."
    };
  }

  // ---------- While You Sleep: combine the checked routines into one overnight direction ----------
  const sleepOff = (plan) => (Array.isArray(plan.sleep_off) ? plan.sleep_off : []);
  function sleepSelected(plan) { const off = sleepOff(plan); return plan.agents.filter((a) => !off.includes(a.id)).map((a) => a.id); }
  // Drop the "You are my X. Goal: ..." intro paragraph; keep the task and the return format.
  function sleepBody(prompt) { return prompt.split("\n\n").slice(1).join("\n\n").trim(); }
  const countWords = (t) => (String(t).trim() ? String(t).trim().split(/\s+/).length : 0);
  function combineSleep(plan, ids) {
    const ws = sleepFor(plan);
    const pick = ws.routines.filter((r) => (ids || sleepSelected(plan)).includes(r.agentId));
    if (!pick.length) return { prompt: "", words: 0, count: 0, sections: [] };
    const g = plan.goal.statement.replace(/[.\s]+$/, "");
    const s = (plan.goal.success_criteria || "not defined yet, so help me define it").replace(/[.\s]+$/, "");
    const brief = pick.find((r) => r.kind === "brief");
    // One section per routine type. Two roles with the same routine share one section instead of repeating it.
    const groups = [];
    pick.filter((r) => r.kind !== "brief").forEach((r) => {
      const gr = groups.find((x) => x.kind === r.kind && x.kind !== "prep");
      if (gr) gr.roles.push(r.role); else groups.push({ kind: r.kind, name: r.name, roles: [r.role], body: sleepBody(r.prompt) });
    });
    const L = [`You run my overnight work as one agent. Goal: ${g}. Success looks like: ${s}.${plan.trip_line ? ` Trip details: ${plan.trip_line}.` : ""}`, "",
      groups.length ? "Each night (or early each morning), work through the sections below in order. Then write one consolidated morning brief. The word limits inside each section are for that part of your work. I only read the final brief." : "Each morning, write one consolidated morning brief."];
    groups.forEach((gr, i) => { L.push("", `## ${i + 1}. ${gr.name} (${gr.roles.join(" and ")})`, "", gr.body); });
    L.push("", `## ${groups.length + 1}. Morning brief`, "");
    if (brief) {
      L.push("Synthesize everything from the sections above and any recent context.", "", "Return a short brief with exactly these sections:", "1. What moved overnight (or since last check)", "2. Top 1–3 priorities for today", "3. Any blockers or decisions needed from me", "4. Single most important next action");
      if (groups.length) L.push("", "Put the key results from each section above under section 1, in compact form.");
    } else {
      const inc = briefIncludes(new Set(groups.map((x) => x.kind)), "Where each part stands");
      L.push("Produce a single consolidated morning brief that includes:", ...inc.map((x) => "- " + x));
    }
    L.push("", "Output only the consolidated brief. Be direct and scannable. Keep it under 250 words in total.");
    const prompt = L.join("\n");
    return { prompt, words: countWords(prompt), count: pick.length, sections: groups.map((x) => x.name).concat("Morning brief") };
  }

  // ---------- "Where am I?" check-in prompt (filled from the plan) ----------
  function checkinPrompt(plan) {
    const g = plan.goal.statement.replace(/[.\s]+$/, "");
    const s = (plan.goal.success_criteria || "not defined yet").replace(/[.\s]+$/, "");
    return `You are helping me check in on my goal: ${g}. Success looks like: ${s}.

Using only what you actually know from our chats, routines, and any connected sources, report:
1. Where I am now: current number or milestone toward the goal (say "unknown" if you don't have it)
2. What changed since last week
3. Agents in use: which ones ran, which ones haven't, and any that seem stuck
4. What's working and what isn't, in one line each
5. The single most important next step this week

Don't guess or invent numbers. If something is missing, tell me exactly what to paste in. Keep it under 150 words, in this exact format so I can paste it into ORKr.`;
  }

  // ---------- Progressive disclosure + flow diagram ----------
  // Lead with 2 core agents on low capacity, otherwise 3. The rest are "Add when ready".
  function coreCount(plan) { return Math.min(plan.agents.length, plan.goal.capacity === "low" ? 2 : 3); }
  // What each role hands on to the next step (2 to 4 words).
  const HANDOFF = {
    coordinator: "surfaces priorities", researcher: "feeds ideas", strategist: "sets the plan", content: "drafts content",
    outreach: "opens conversations", inbox: "clears the inbox", analyst: "tracks results", builder: "ships the work",
    coach: "keeps you consistent", scheduler: "books the time", monitor: "flags changes"
  };
  const HANDOFF_FALLBACK = "passes work on";
  const ROLE_LINE = {
    coordinator: "Keeps the plan, the priorities, and the next steps in one place.",
    researcher: "Finds what is working and what changed, with sources.",
    strategist: "Turns research into a plan, an offer, or a decision.",
    content: "Drafts posts, scripts, and pages for you to approve.",
    outreach: "Drafts messages to the people who can help you.",
    inbox: "Sorts email and drafts replies for you to send.",
    analyst: "Turns your numbers into a short weekly read.",
    builder: "Plans and checks the technical work, step by step.",
    coach: "Keeps you practicing and adjusts the plan to reality.",
    scheduler: "Finds time on your calendar and protects it.",
    monitor: "Watches for changes and only speaks up when it matters."
  };
  // Quick-start templates shown as chips on the first question. Each one runs through the same engine.
  const TEMPLATES = [
    { id: "youtube", label: "Grow my YouTube channel", goal: "Grow my YouTube channel", success: "10,000 subscribers and monetization back on", horizon: "ongoing" },
    { id: "app", label: "Launch a small app", goal: "Launch a small app in 6 weeks", success: "100 signups in the first month", horizon: "weeks" },
    { id: "side", label: "Grow a side project", goal: "Grow my side project to 100 users", success: "100 active users", horizon: "months" },
    { id: "fitness", label: "Get consistent with fitness", goal: "Get consistent with my workouts, 3 a week", success: "12 workouts this month", horizon: "ongoing" },
    { id: "admin", label: "Organize life admin", goal: "Organize my life admin: bills, appointments, and paperwork", success: "All bills on autopay and no missed deadlines", horizon: "weeks" },
    { id: "learn", label: "Learn a skill", goal: "Learn Spanish to a conversational level", success: "60 lessons finished and a 15-minute conversation", horizon: "months" },
    { id: "job", label: "Job search", goal: "Land a new job in product marketing", success: "5 interviews and 1 offer", horizon: "months" },
    { id: "meals", label: "Plan meals for the family", goal: "Plan weekly family meals and groceries", success: "5 home-cooked dinners a week", horizon: "ongoing" },
    { id: "money", label: "Build an emergency fund", goal: "Save $5,000 for an emergency fund", success: "$5,000 saved", horizon: "months" },
    { id: "clients", label: "Land 5 paying clients", goal: "Land 5 paying clients for my service in 90 days", success: "5 paying clients", horizon: "months" },
    { id: "golf", label: "Get my golf handicap under 2", goal: "Get my golf handicap under 2", success: "Handicap index under 2.0", horizon: "months" }
  ];
  function flowFor(plan) {
    const core = coreCount(plan);
    return {
      goal: plan.goal.statement,
      nodes: plan.agents.map((a, i) => ({ n: i + 1, id: a.id, role_id: a.role_id, name: a.role, platform: platformOf(plan, a), platformLabel: PLATFORMS[platformOf(plan, a)].label, line: ROLE_LINE[a.role_id] || a.purpose.split(". ")[0], handoff: HANDOFF[a.role_id] || HANDOFF_FALLBACK, later: i >= core && !a.user_added })),
      end: (packOf(plan) && packOf(plan).end) || "You review & adjust"
    };
  }

  function toMarkdown(plan, opts) {
    opts = opts || {};
    const safe = safetyFor(plan);
    const g = plan.goal;
    const L = [];
    L.push(`# ORKr plan: ${g.statement}`, "", "_Made with the free setup in ORKr (orkr.app)._", "");
    L.push("## Goal summary");
    L.push(`- **Goal:** ${g.statement}`);
    L.push(`- **Time frame:** ${HORIZON[g.horizon].label}`);
    L.push(`- **Daily time:** ${CAPACITY[g.capacity].label} (${CAPACITY[g.capacity].text})`);
    L.push(`- **Success looks like:** ${g.success_criteria || "Not set yet"}`);
    L.push(`- **${(plan.goal.platforms || []).length > 1 ? "Platforms" : "Platform"}:** ${platformsLabel(plan)}`);
    if (g.work_types.length) L.push(`- **Work types:** ${g.work_types.map((k) => WORK[k]).join(", ")}`);
    const res = g.available_tools.map(toolKey).filter((k) => k && TOOLS[k]);
    if (res.length) L.push(`- **Resources:** ${res.map((k) => TOOLS[k].label).join(", ")}`);
    if (packOf(plan) && packOf(plan).markdown) L.push("", ...packOf(plan).markdown(plan));
    L.push("", "## Workstreams");
    plan.workstreams.forEach((w) => L.push(`- ${w}`));
    L.push("", `## Recommended agents (${plan.agents.length}, in setup order)`);
    plan.agents.forEach((a, i) => {
      L.push("", `### ${i + 1}. ${a.role}${a.status === "accepted" ? " (accepted)" : ""}`);
      L.push(a.purpose);
      if (a.why.length) L.push("", `**Why this agent:** ${a.why.join("; ")}.`);
      L.push("", `**Runs on:** ${PLATFORMS[platformOf(plan, a)].label}`, "", "**Starter prompt**", "", "```", fullStarter(a, platformOf(plan, a)), "```");
      L.push("", "**Routines**");
      a.suggested_routines.forEach((r) => L.push(`- **${r.name}** (${r.cadence}, ${r.trigger_type}): ${r.prompt_template}`));
      const conn = a.required_connections.filter((c) => c.id !== "web");
      if (conn.length) L.push("", "**Connect:** " + conn.map((c) => c.label + (c.have ? "" : " (optional, you do not have this yet)")).join("; "));
      L.push("", "**First task**", "", "```", a.first_task, "```");
      if (safe.agent[a.role_id]) L.push("", `**Safety tip:** ${safe.agent[a.role_id]}`);
      if (a.notes) L.push("", `**Notes:** ${a.notes}`);
    });
    if (API.timelineMarkdown) { const tl = API.timelineMarkdown(plan); if (tl.length) L.push("", ...tl); }
    L.push("", "## Start safe");
    safe.plan.forEach((t) => L.push(`- ${t}`));
    L.push("", "## Start here", "", PLATFORMS[platformOf(plan)].intro, "");
    startHere(plan).forEach((s, i) => L.push(`${i + 1}. ${s}`));
    L.push("", "## Quick start checklist");
    plan.agents.forEach((a) => {
      L.push(`- [ ] Create ${a.role} in ${PLATFORMS[platformOf(plan, a)].label}`, `- [ ] Paste its starter prompt`, `- [ ] Set its first ${PLATFORMS[platformOf(plan, a)].routineWord}`, `- [ ] Send its first task`);
    });
    const ws = sleepFor(plan);
    L.push("", "## While You Sleep", "", ws.note, "");
    ws.routines.forEach((r) => {
      L.push(`### ${r.role}: ${r.name}${r.entry ? " (daily entry point)" : ""}`, "", `When: ${r.cadence}`, "", "```", r.prompt, "```", "");
    });
    const cb = combineSleep(plan);
    if (cb.count) {
      L.push(`### All selected routines as one prompt (${cb.count} ${cb.count === 1 ? "routine" : "routines"}, ${cb.words} words)`, "", "Give this to one agent to run every routine you checked and write one morning brief.", "", "```", cb.prompt, "```", "");
    }
    L.push("## Where am I? check-in", "", "Paste this into your main agent once a week, then paste its answer into ORKr.", "", "```", checkinPrompt(plan), "```");
    // Notes are only included when the person asks. Vault contents are never passed in here.
    if (opts.notes && opts.notes.length) {
      L.push("", "## Notes");
      opts.notes.forEach((n) => {
        const meta = [n.pinned ? "pinned" : "", (n.tags || []).map((t) => "#" + t).join(" ")].filter(Boolean).join(", ");
        L.push(`- ${n.title ? `**${n.title}**: ` : ""}${String(n.body).replace(/\n+/g, " ")}${meta ? ` _(${meta})_` : ""}`);
      });
    }
    L.push("", "_Made with ORKr (orkr.app). These are suggestions. Read every prompt before you use it. ORKr is an independent tool and is not made by or affiliated with xAI, Anthropic, InstaClaw, or any AI provider._", "");
    return L.join("\n");
  }

  const API = { PICKER_ORDER, draftView, revisedInstructions, applyDraft, TOOL_ALIASES, toolKey, PLATFORM_ORDER, PLATFORM_FIT, platformsFrom, assignPlatforms, ensurePlatforms, setAgentPlatform, platformsLabel, pickPlatform, PACKS, registerPack, packOf, isWeightGoal, HEALTH_RULE, addableRoles, roleLabel, briefIncludes, SLEEP_STEP, combineSleep, sleepSelected, checkinPrompt, countWords, TEMPLATES, sleepFor, SLEEP, SLEEP_FOR_ROLE, coreCount, HANDOFF, HANDOFF_FALLBACK, ROLE_LINE, flowFor, safetyFor, AGENT_SAFETY, PLATFORMS, PHASES, phasesFor, platformOf, fullStarter, HORIZON, CAPACITY, WORK, TOOLS, DOMAINS, ROLES, detectDomains, inferWork, inferHorizon, normalize, score, generatePlan, agentForPlan, startHere, toMarkdown, nameFor, domainFor };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = API;
    // In Node, load the team packs so tests and tools get the same engine as the browser.
    require("./tracker.js"); require("./trips.js"); require("./teams.js"); require("./timeline.js");
  }
  else root.OrkrEngine = API;
})(typeof window !== "undefined" ? window : globalThis);
