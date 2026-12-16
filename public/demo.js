/* ORKr demo project: "SoundHook launch", built from the "Launch my app and get paid subscribers" pack and timeline.
   Johnny's platforms (Claude, Grok, InstaClaw), six bots, two past ORKodoro rounds, updates, metrics, milestones,
   and Today's Work goals (ritualGoals) with mixed statuses. TestFlight build uploaded Nov 30, 2026: testing in
   TestFlight is the bottleneck and App Store submission is next. Sample data until "Make this mine". Works in Node for tests. */
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const g = (n, w) => (node ? require(`./${n}.js`) : root[w]);
  const DAY = 86400000, ID = "example-soundhook";
  const BOTS = {   // pack role -> bot name, platform, purpose line
    launch_coordinator: ["Growth bot", "instaclaw", "Runs the launch plan, tracks users and paid subscribers, and keeps the next 3 actions clear."],
    community_outreach: ["Copy bot", "claude", "Writes the App Store listing, launch posts and outreach drafts. You post and send."],
    growth_analyst: ["Research bot", "grok", "Finds trends, hashtags, communities and pricing data for SoundHook."],
    seo_pages: ["Writer bot", "grok", "Writes Learn pages and how-to guides that bring in search traffic."],
    demo_clips: ["Design bot", "instaclaw", "Plans App Store screenshots and short demo clips."]
  };
  function build(now) {
    const S = g("engine", "OrkrEngine"), O = g("ops", "OrkrOps"), P = g("projects", "OrkrProjects");
    if (node) require("./teams.js");
    now = now ? new Date(now) : new Date();
    const at = (d, h) => { const x = new Date(now.getTime() + d * DAY); x.setHours(h == null ? 10 : h, 0, 0, 0); return x; };
    const f = S.FEATURED.find((x) => x.id === "launch-paid");
    const plan = S.generatePlan(Object.assign({}, S.featuredInput(f), { platforms: ["claude", "grok", "instaclaw"] }));
    plan.id = ID; plan.example = true; plan.saved = true;
    plan.goal.statement = "Launch SoundHook and get paid subscribers";
    plan.created_at = at(-21).toISOString();
    plan.agents.forEach((a) => { const b = BOTS[a.role_id]; if (!b) return; a.role = b[0]; a.purpose = b[2]; S.setAgentPlatform ? S.setAgentPlatform(plan, a, b[1]) : (a.platform = b[1]); });
    const bot = (name) => plan.agents.find((a) => a.role === name);
    // Scout: Johnny's research and scouting agent on Grok.
    const rb = bot("Research bot"), scout = JSON.parse(JSON.stringify(rb));
    scout.id = "scout-" + rb.id.split("-").pop(); scout.role = "Scout"; scout.user_added = true;
    scout.purpose = "Scouts the market: competitors, communities, creators and App Store trends for SoundHook.";
    plan.agents.push(scout); S.setAgentPlatform ? S.setAgentPlatform(plan, scout, "grok") : (scout.platform = "grok");
    plan.hub_main = bot("Growth bot").id;
    O.ensurePlan(plan); const pg = O.initProgress(plan);
    pg.target = 100; pg.unit = "users"; pg.direction = "up";
    plan.agents.forEach((a, i) => { O.setStep(a, "copied", true, at(-20 + i)); O.setStep(a, "created", true, at(-20 + i)); });
    // Milestones from the launch timeline phases.
    pg.milestones = [
      { text: "Waitlist form and analytics live", done: true, date: at(-16).toISOString() },
      { text: "3 demo clips posted", done: true, date: at(-8).toISOString() },
      { text: "TestFlight build uploaded", done: true, date: at(0, 9).toISOString() },
      { text: "Submit SoundHook for App Store review", done: false, due: at(3).toISOString() },
      { text: "Launch day: Product Hunt + Show HN", done: false, due: at(9).toISOString() },
      { text: "First 100 users", done: false, due: at(20).toISOString() },
      { text: "Paid tier test: first 10 subscribers", done: false, due: at(40).toISOString() }
    ];
    P.ensure(plan);
    P.addUpdate(plan, { source: "manual", metric: 12, notes: "Waitlist form is live. 12 signups from friends." }, O, at(-14));
    P.addUpdate(plan, { source: "agents", metric: 27, done: ["Analytics set up", "First demo clip script"], next: ["Record 2 more clips"], notes: "Clips get the most clicks." }, O, at(-10));
    // Two past ORKodoro rounds: the agent share grows.
    const round = (tasks, doneIds, kinds, d, result) => {
      P.startOrkodoro(plan, { tasks, round: plan.orkodoros.length + 1 }, at(d, 9));
      Object.entries(kinds).forEach(([id, ks]) => ks.forEach((k) => P.logRound(plan, id, k, "", at(d, 10))));
      doneIds.forEach((id) => P.setStatus(plan, id, "done", at(d, 11)));
      return P.finishOrkodoro(plan, { result }, O, at(d, 17));
    };
    const T = (text, who, name, night) => ({ text, who, agent_id: name ? bot(name).id : null, night: !!night });
    round([T("Record demo clip 1", "me"), T("Script demo clips 2 and 3", "agent", "Design bot"), T("Draft the waitlist email", "agent", "Copy bot"), T("Post the build-in-public update", "me"), T("List 10 creator communities", "agent", "Research bot")],
      ["t1", "t2", "t3", "t5"], { t2: ["ok"], t3: ["redo", "ok"], t5: ["ok"] }, -6, "not");
    P.addUpdate(plan, { source: "agents", metric: 41, done: ["Clips 2 and 3 posted"], blocked: [], next: ["App Store listing"], notes: "Shorts drove most signups." }, O, at(-3));
    round([T("Approve the clips 2 and 3 posts", "me"), T("Write the Product Hunt draft", "agent", "Copy bot"), T("Pick 3 Learn guide topics", "agent", "Writer bot"), T("Find 20 relevant hashtags", "agent", "Research bot"), T("Set up the launch checklist", "agent", "Growth bot")],
      ["t1", "t2", "t3", "t4", "t5"], { t2: ["ok"], t3: ["wrong", "ok"], t4: ["ok"], t5: ["ok"] }, -2, "done");
    P.addUpdate(plan, { source: "overnight", metric: 58, done: ["Hashtag shortlist", "Launch checklist v1"], notes: "Morning check-in: 2 tasks done while you slept." }, O, at(-1, 7));
    P.addUpdate(plan, { source: "overnight", done: ["3 Learn / how-to guide drafts"], notes: "Morning check-in: 1 task came back overnight." }, O, at(0, 7));
    // Agents have reported runs, so the hub shows them as Active (not "Needs attention").
    plan.agents.forEach((a, i) => { O.logRun(a, true, at(-3 + (i % 2), 21)); O.logRun(a, true, at(-1, 21)); if (O.statusSetActive) O.statusSetActive(a); });
    P.saveSnapshot(plan, S, O, at(-12), "First team");
    P.saveSnapshot(plan, S, O, at(-2), "After round 2");
    plan.project_notes = "Sample project for SoundHook. Tap \"Make this mine\" to keep it as your own and edit everything.";
    plan.updated_at = now.toISOString();
    return plan;
  }
  // Load (or reopen) the demo in the browser.
  function open() {
    const A = root.OrkrApp, list = A.savedPlans();
    let p = list.find((x) => x.id === ID);
    if (!p) { p = build(); A.saveAll([p].concat(list)); }
    if (root.OrkrRitualUI && p.example) root.OrkrRitualUI.seed(ritualGoals(p));
    if (root.OrkrLevels && root.OrkrLevels.jump) root.OrkrLevels.jump(4);   // the example shows the whole app
    A.openPlan(p);
    const pj = root.document && root.document.getElementById("project"); if (pj) pj.scrollIntoView({ block: "start" });
    return p;
  }
  // Today's Work for the example: 3 goals, mixed statuses, a TestFlight bottleneck, one overnight result to review,
  // Copy bot idle, and one goal checked off yesterday with an unfinished sub-task (it comes back as a suggestion).
  function ritualGoals(plan, now) {
    const RT = g("ritual", "OrkrRitual");
    now = now ? new Date(now) : new Date();
    const at = (d, h) => { const x = new Date(now.getTime() + d * DAY); x.setHours(h == null ? 10 : h, 0, 0, 0); return x; };
    const fl = RT.fleet([plan], node ? null : root.OrkrEngine), id = (name) => (plan.agents.find((a) => a.role === name) || {}).id;
    const s = RT.fresh();
    const mk = (gid, text, dw, d) => { const x = RT.addGoal(s, { id: gid, text, done_when: dw, plan_id: plan.id, source: "example", example: true, force: true }, fl, at(d || 0, 8)); return x; };
    const add = (x, o) => RT.addSub(x, o, fl, true);
    const y = mk("ex-sh-0", "SoundHook demo clips", "Clips 4 and 5 scripted and approved", -1);
    add(y, { agent_id: id("Design bot"), type: "design", text: "Script demo clip 4" });
    const y2 = add(y, { agent_id: id("Design bot"), type: "design", text: "Script demo clip 5" }); RT.logRound(s, y.id, y2.id, "ok", "", at(-1, 11)); RT.setStatus(s, y.id, y2.id, "done", at(-1, 12));
    RT.checkOff(s, y.id, at(-1, 18)); y.recorded = true;
    const g1 = mk("ex-sh-1", "SoundHook: finish TestFlight testing", "Tested on 2 devices with no blockers, then submit for App Store review");
    const t1 = add(g1, { who: "me", type: "me", text: "Test SoundHook in TestFlight", priority: "high", bottleneck: true, note: "Build uploaded today. Submit for review next.", waiting_agent: id("Scout"), context: "TestFlight build uploaded Nov 30. Test on iPhone and iPad." });
    RT.setStatus(s, g1.id, t1.id, "working", at(0, 9));
    const t2 = add(g1, { agent_id: id("Scout"), type: "research", text: "Collect TestFlight feedback into a bug list" }); RT.logRound(s, g1.id, t2.id, "ok", "", at(0, 10));
    add(g1, { who: "me", type: "me", text: "Submit SoundHook for App Store review", note: "Next, after testing" });
    const g2 = mk("ex-sh-2", "SoundHook App Store listing package", "Copy, screenshots, keywords and pricing are approved and ready to submit");
    const c1 = add(g2, { agent_id: id("Copy bot"), type: "copy", text: "App Store listing copy", priority: "high" });
    RT.logRound(s, g2.id, c1.id, "redo", "Too long", at(0, 9)); RT.logRound(s, g2.id, c1.id, "ok", "", at(0, 10)); RT.setStatus(s, g2.id, c1.id, "done", at(0, 10));
    const c2 = add(g2, { agent_id: id("Design bot"), type: "design", text: "App Store screenshots", priority: "high", context: "6.7-inch and 6.5-inch sizes. Brand colors navy and teal." });
    RT.logRound(s, g2.id, c2.id, "redo", "Wrong device size", at(0, 9)); RT.logRound(s, g2.id, c2.id, "wrong", "Off-brand colors", at(0, 10));
    add(g2, { agent_id: id("Growth bot"), type: "growth", text: "Paid-subscriber pricing test (about $7 a month, with a waitlist)", priority: "low", night: true });
    const g3 = mk("ex-sh-3", "Grow SoundHook search traffic", "3 Learn guides drafted and approved by me");
    const w1 = add(g3, { agent_id: id("Writer bot"), type: "writer", text: "Draft 3 Learn / how-to guides", night: true });
    w1.night_done = true; RT.logRound(s, g3.id, w1.id, "night", "", at(0, 7));
    const r1 = add(g3, { agent_id: id("Research bot"), type: "research", text: "Promo hashtags and post drafts (I approve posting)" }); RT.logRound(s, g3.id, r1.id, "ok", "", at(0, 9));
    return s.goals;
  }
  function makeMine(plan) { delete plan.example; plan.mine_at = new Date().toISOString(); plan.goal.statement = plan.goal.statement || "Launch SoundHook"; return plan; }
  const API = { ID, BOTS, build, ritualGoals, open, makeMine };
  if (node) module.exports = API;
  else {
    root.OrkrDemo = API;
    root.document.addEventListener("click", (e) => {
      const b = e.target.closest && e.target.closest("[data-demo]"); if (!b) return;
      e.preventDefault(); open();
    });
  }
})(typeof window !== "undefined" ? window : globalThis);
