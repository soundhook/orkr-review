/* ORKr timeline view: a week-by-week plan with phases, steps, the agent for each step, a tool that is a good
   fit, and one success metric per phase. Tool tips are hedged suggestions, never endorsements; ORKr is not
   affiliated with any tool. Any AI tool that follows instructions works. */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const api = factory(node ? require("./engine.js") : root.OrkrEngine);
  if (node) module.exports = api; else root.OrkrTimeline = api;
})(typeof self !== "undefined" ? self : this, function (S) {
  "use strict";
  const TOOLS = {
    grok: { label: "Grok", tip: "good for X trend research and quick builds" },
    claude: { label: "Claude", tip: "good for long-form writing and copy" },
    instaclaw: { label: "InstaClaw", tip: "good for always-on scheduled routines" },
    gemini: { label: "Gemini", tip: "good for work that lives in Google apps, like Docs, Gmail, and Calendar" },
    analytics: { label: "Privacy-friendly analytics", tip: "counts visits without tracking people across sites" },
    payments: { label: "Payments tool, like Stripe", tip: "handles checkout, receipts, and cancellations" },
    email: { label: "Email list tool", tip: "collects a waitlist and sends updates" },
    sheet: { label: "Spreadsheet", tip: "a simple log you can share" },
    calendar: { label: "Calendar reminders", tip: "dates you cannot miss" },
    web: { label: "Web search", tip: "current prices and listings" },
    any: { label: "Any AI tool", tip: "use whichever you already have" }
  };
  // step: [when, action, [role ids in order of preference], tool]
  const st = (when, action, agents, tool) => ({ when, action, agents: [].concat(agents), tool });
  const LAUNCH = [
    { id: "pre", name: "Pre-launch", when: "Weeks -4 to -1", metric: { label: "Waitlist signups", target: 250, unit: "signups" }, steps: [
      st("Week -4", "Pick 6 numbers to track and set up privacy-friendly analytics.", ["growth_analyst", "analyst"], "analytics"),
      st("Week -4", "Turn the launch plan into dated steps, with a target for each phase.", ["launch_coordinator", "coordinator"], "any"),
      st("Week -3", "Start building in public: 2 short posts a week on what you shipped and learned.", ["demo_clips", "content"], "grok"),
      st("Week -3", "Add a simple waitlist form for updates and the future paid tier.", ["growth_analyst", "analyst"], "email"),
      st("Week -2", "Script 3 short demo clips with your agent, then record and post them yourself.", ["demo_clips", "content"], "grok"),
      st("Week -1", "Draft the Product Hunt listing, a Show HN post, and Reddit posts that follow each community's rules.", ["community_outreach", "outreach", "content"], "claude")] },
    { id: "launch", name: "Launch week", when: "Week 1", metric: { label: "Users", target: 100, unit: "users" }, steps: [
      st("Day 1", "Post on Product Hunt and Show HN yourself, and reply to every comment.", ["community_outreach", "outreach"], "claude"),
      st("Day 2", "Share in 2 or 3 subreddits that allow it, following each one's rules and saying you built it.", ["community_outreach", "outreach"], "any"),
      st("Day 3", "Send 10 personal creator notes you drafted with your agent. No mass messages.", ["community_outreach", "outreach"], "claude"),
      st("Daily", "Post one demo clip a day, recorded and posted by you.", ["demo_clips", "content"], "grok"),
      st("Day 5", "Check signups and fix the biggest drop-off.", ["growth_analyst", "analyst"], "analytics")] },
    { id: "w24", name: "Weeks 2 to 4", when: "Weeks 2 to 4", metric: { label: "Activation (first clip made)", target: 40, unit: "%" }, steps: [
      st("Weekly", "Find where new users stop before their first result, and fix one step a week.", ["growth_analyst", "analyst"], "analytics"),
      st("Weekly", "Publish one learn page that answers a real search.", ["seo_pages", "content"], "claude"),
      st("Weekly", "Turn users' work (with their permission) into demo posts.", ["demo_clips", "content"], "grok"),
      st("Nightly", "Run the community scan, and reply yourself where the app truly helps.", ["community_outreach", "outreach", "researcher"], "instaclaw")] },
    { id: "m23", name: "Months 2 to 3", when: "Weeks 5 to 12", metric: { label: "Weekly active users", target: 500, unit: "users" }, steps: [
      st("Ongoing", "Keep the always-on routines running: morning brief, community scan, and weekly numbers.", ["launch_coordinator", "coordinator"], "instaclaw"),
      st("Weekly", "Grow to 8 to 10 learn pages that link to each other.", ["seo_pages", "content"], "claude"),
      st("Weekly", "Watch X for trends your users care about, and script clips around them.", ["demo_clips", "researcher", "content"], "grok"),
      st("Week 8", "Ask active users what they would pay for, and add it to the paid-tier waitlist page.", ["growth_analyst", "analyst"], "email")] },
    { id: "paid", name: "Paid tier", when: "Month 4 and on", metric: { label: "Paid subscribers", target: 10, unit: "subscribers" }, steps: [
      st("Week 13", "Set up checkout with a payments tool like Stripe, with a clear way to cancel.", ["growth_analyst", "builder", "analyst"], "payments"),
      st("Week 13", "Draft the paid-tier announcement, pricing page, and FAQ.", ["community_outreach", "content", "outreach"], "claude"),
      st("Week 14", "Email the waitlist first, with a founding-member price.", ["growth_analyst", "analyst"], "email"),
      st("Weekly", "Track paid conversion and cancellations, and fix the top reason people leave.", ["growth_analyst", "analyst"], "analytics")] }
  ];
  const APP = [
    { id: "build", name: "Smallest working version", when: "Weeks 1 to 2", metric: { label: "Core features working", target: 1, unit: "feature" }, steps: [
      st("Week 1", "Write the one thing the app must do, and cut everything else.", ["strategist", "coordinator"], "claude"),
      st("Week 1", "Build the first version step by step with your agent, testing each step.", ["builder"], "grok"),
      st("Week 2", "Set up privacy-friendly analytics before anyone uses it.", ["analyst", "builder"], "analytics")] },
    { id: "beta", name: "Friends beta", when: "Weeks 3 to 4", metric: { label: "Testers", target: 10, unit: "testers" }, steps: [
      st("Week 3", "Invite 10 friends to try it, and ask each one question.", ["outreach", "coordinator"], "any"),
      st("Week 4", "Fix the top 3 problems testers hit.", ["builder"], "grok")] },
    { id: "launch", name: "Public launch", when: "Weeks 5 to 8", metric: { label: "Users", target: 100, unit: "users" }, steps: [
      st("Week 5", "Draft launch posts that follow each community's rules. You post them.", ["content", "outreach", "coordinator"], "claude"),
      st("Weekly", "Review signups and the biggest drop-off.", ["analyst", "coordinator"], "analytics"),
      st("Ongoing", "Keep a weekly status routine running.", ["coordinator"], "instaclaw")] }
  ];
  const GARAGE = [
    { id: "sort", name: "Sort", when: "Week 1", metric: { label: "Zones cleared", target: 4, unit: "zones" }, steps: [
      st("Sat", "Split the garage into zones and sort one zone into keep, sell, donate, and toss.", ["declutter_planner"], "any"),
      st("Sun", "Sort the next zone. Photograph sell items in good light as you go.", ["declutter_planner"], "any")] },
    { id: "list", name: "Price and list", when: "Week 2", metric: { label: "Items listed", target: 20, unit: "items" }, steps: [
      st("Mon", "Price each item from recent sold listings, not asking prices.", ["item_pricer"], "web"),
      st("Tue", "Draft titles and honest descriptions, then post the listings yourself.", ["listing_writer"], "claude")] },
    { id: "sell", name: "Sell", when: "Weeks 3 to 4", metric: { label: "Earned", target: 1000, unit: "$" }, steps: [
      st("Nightly", "Check messages, draft replies, and drop prices on listings older than 7 days.", ["marketplace_manager"], "instaclaw"),
      st("Each sale", "Meet in public, bring someone, and log the sold price.", ["pickup_safety"], "sheet")] },
    { id: "clear", name: "Clear out", when: "Week 5", metric: { label: "Donation and haul-away done", target: 1, unit: "trip" }, steps: [
      st("Sat", "Drop off donations and book a haul-away for the rest.", ["declutter_planner"], "calendar")] }
  ];
  const STREAMING = [
    { id: "audit", name: "Audit", when: "Week 1", metric: { label: "Services listed", target: 5, unit: "services" }, steps: [
      st("Day 1", "Paste last month's streaming charges (names and amounts) and total them.", ["subscription_auditor"], "sheet"),
      st("Day 2", "Mark when each was last used, and spot bundles you already get.", ["subscription_auditor"], "any")] },
    { id: "plan", name: "Watchlist and rotation", when: "Week 2", metric: { label: "Months planned", target: 3, unit: "months" }, steps: [
      st("Day 8", "Collect everyone's top 3 shows and map each to a service.", ["watchlist_curator"], "any"),
      st("Day 9", "Plan which 1 or 2 services to have each month, with cancel dates.", ["rotation_planner"], "any")] },
    { id: "rotate", name: "Rotate", when: "Months 1 to 3", metric: { label: "Saved per month", target: 30, unit: "$" }, steps: [
      st("Monthly", "Cancel yourself before each renewal. Set reminders 2 days ahead.", ["rotation_planner"], "calendar"),
      st("Weekly", "Run the subscription and price checks on a schedule.", ["price_watcher", "subscription_auditor"], "instaclaw")] },
    { id: "review", name: "Quarterly review", when: "Every 3 months", metric: { label: "Services kept", target: 2, unit: "services" }, steps: [
      st("Quarterly", "Review prices and legit offers, and keep only what you watch.", ["price_watcher"], "web")] }
  ];
  const DINNERS = [
    { id: "map", name: "Map the week", when: "Week 1", metric: { label: "Weeknights mapped", target: 5, unit: "nights" }, steps: [
      st("Sun", "Map each weeknight: who is home and minutes to cook.", ["schedule_matcher"], "gemini"),
      st("Sun", "List 10 dinners the family already likes, plus allergies.", ["meal_planner"], "any")] },
    { id: "plan", name: "First plan and list", when: "Week 2", metric: { label: "Dinners planned", target: 5, unit: "dinners" }, steps: [
      st("Sun", "Plan the week's dinners to fit each night.", ["meal_planner"], "claude"),
      st("Sun", "Build one grocery list by store section.", ["grocery_list"], "any")] },
    { id: "routine", name: "Make it a routine", when: "Weeks 3 to 4", metric: { label: "Grocery trips a week", target: 1, unit: "trip" }, steps: [
      st("Weekly", "Run the Sunday plan and list on a schedule.", ["schedule_matcher", "meal_planner"], "instaclaw"),
      st("Weekly", "Plan leftovers into lunches or a leftovers night.", ["leftover_budget"], "any")] },
    { id: "budget", name: "Budget and variety", when: "Month 2", metric: { label: "Weeks on budget", target: 4, unit: "weeks" }, steps: [
      st("Weekly", "Check grocery spend against the budget and swap one pricey meal.", ["leftover_budget"], "sheet")] }
  ];
  const GOLF = [
    { id: "base", name: "Baseline", when: "Weeks 1 to 2", metric: { label: "Rounds logged", target: 5, unit: "rounds" }, steps: [
      st("Each round", "Log fairways, greens, putts, and penalties.", ["analyst"], "sheet"),
      st("Week 2", "Find where you lose the most strokes.", ["analyst", "coach"], "any")] },
    { id: "leak", name: "Fix the biggest leak", when: "Weeks 3 to 6", metric: { label: "Practice sessions", target: 12, unit: "sessions" }, steps: [
      st("3x a week", "Practice the biggest leak with a set drill and a score.", ["coach"], "any"),
      st("Weekly", "Get a short practice plan and a check-in on a schedule.", ["coordinator", "coach"], "instaclaw")] },
    { id: "score", name: "Scoring", when: "Weeks 7 to 12", metric: { label: "Strokes off handicap", target: 1.5, unit: "strokes" }, steps: [
      st("Weekly", "Play with a simple course-management plan and review it after.", ["coach"], "any"),
      st("Monthly", "Compare stats to your baseline.", ["analyst"], "sheet")] },
    { id: "season", name: "Season goal", when: "Months 4 and on", metric: { label: "Strokes off handicap", target: 3, unit: "strokes" }, steps: [
      st("Monthly", "Keep the routine that worked and drop what did not.", ["coordinator", "coach"], "any")] }
  ];
  const FITNESS = [
    { id: "start", name: "Safe start", when: "Weeks 1 to 2", metric: { label: "Workouts done", target: 6, unit: "workouts" }, steps: [
      st("Week 1", "Check with your doctor before you change diet or exercise, especially with a health condition.", ["coach"], "any"),
      st("Week 1", "Log a starting weight once and 3 easy workouts a week.", ["analyst", "coach"], "sheet")] },
    { id: "habits", name: "Steady habits", when: "Weeks 3 to 8", metric: { label: "Weeks at a steady pace", target: 6, unit: "weeks" }, steps: [
      st("Daily", "A short reminder and one small habit for the day.", ["coach", "coordinator"], "instaclaw"),
      st("Weekly", "Review the weekly average, not daily swings. Aim for a slow, steady pace.", ["analyst"], "sheet")] },
    { id: "goal", name: "Reach and keep it", when: "Months 3 to 5", metric: { label: "Progress toward goal", target: 20, unit: "lb" }, steps: [
      st("Weekly", "Adjust the plan with what worked. No crash diets.", ["coach"], "any")] }
  ];
  const BY = { launch: LAUNCH, app: APP, garage: GARAGE, streaming: STREAMING, dinners: DINNERS, golf: GOLF, fitness: FITNESS };
  function keyFor(plan) {
    const pk = S.packOf(plan); if (pk) return BY[pk.id] ? pk.id : null;
    if (plan.goal.domain === "fitness") return S.isWeightGoal(plan.goal.statement + " " + (plan.goal.success_criteria || "")) ? "fitness" : null;
    return BY[plan.goal.domain] ? plan.goal.domain : null;
  }
  function timelineFor(plan) {
    const key = keyFor(plan); if (!key) return null;
    const log = (plan.timeline && plan.timeline.log) || {};
    const agentFor = (ids) => { for (const id of ids) { const a = plan.agents.find((x) => x.role_id === id); if (a) return a; } return plan.agents.find((x) => x.kind === "visibility") || plan.agents[0]; };
    const phases = BY[key].map((p) => {
      const v = log[p.id] != null ? log[p.id] : null;
      return { id: p.id, name: p.name, when: p.when, metric: Object.assign({ value: v, pct: v != null ? Math.min(100, Math.round((v / p.metric.target) * 100)) : null, hit: v != null && v >= p.metric.target }, p.metric),
        steps: p.steps.map((s) => { const a = agentFor(s.agents); return { when: s.when, action: s.action, agent: a ? a.role : "You", agentId: a ? a.id : null, tool: s.tool, toolLabel: TOOLS[s.tool].label, toolTip: TOOLS[s.tool].tip }; }) };
    });
    const current = phases.find((p) => !p.metric.hit) || phases[phases.length - 1];
    return { key, phases, current: current.id, note: "Tool tips are suggestions, not endorsements, and ORKr is not affiliated with any of them. Any AI tool that follows instructions works." };
  }
  function logMetric(plan, phaseId, value) {
    plan.timeline = plan.timeline || { log: {} };
    const n = Number(String(value).replace(/[$,%\s]/g, ""));
    if (value === "" || value == null || !isFinite(n) || n < 0) delete plan.timeline.log[phaseId]; else plan.timeline.log[phaseId] = n;
    return plan.timeline.log[phaseId];
  }
  function markdown(plan) {
    const t = timelineFor(plan); if (!t) return [];
    const L = ["## Timeline", ""];
    t.phases.forEach((p) => { L.push(`### ${p.name} (${p.when})`, `Success metric: ${p.metric.label}, target ${p.metric.target}${p.metric.unit === "%" ? "%" : " " + p.metric.unit}${p.metric.value != null ? ` (now ${p.metric.value})` : ""}`, "");
      p.steps.forEach((s) => L.push(`- **${s.when}:** ${s.action} _Agent: ${s.agent}. Good fit: ${s.toolLabel} (${s.toolTip})._`)); L.push(""); });
    L.push(`_${t.note}_`);
    return L;
  }
  S.timelineFor = timelineFor; S.timelineMarkdown = markdown;
  return { TOOLS, BY, timelineFor, logMetric, markdown, keyFor };
});
