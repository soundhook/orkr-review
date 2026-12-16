/* Build your 2027 plan: a free tool on orkr.app/learn/build-your-2027-plan/. No sign-up.
   Everything runs in this browser. Nothing typed here is sent anywhere: no fetch, no storage. The page only counts a view through plausible-orkr.js, with the address after # removed.
   The inputs live only in the page and in the URL hash (the hash is never sent to a server), so a refresh keeps the plan.
   "Open in ORKr" opens the ORKr app. With the plan-2027 starter (data-orkr-mode="starter") it opens the starter with the goal filled in.
   Without it (data-orkr-mode="basic") it copies the goal and opens Plan. */
(function (root) {
  "use strict";
  const HOURS = { 1: ["2 sessions of 30 minutes", 2], 2: ["2 sessions of 1 hour", 2], 3: ["3 sessions of 1 hour", 3], 5: ["4 sessions of about 75 minutes", 4], 8: ["4 sessions of 2 hours", 4], 10: ["5 sessions of 2 hours", 5] };
  const AGENTS = { grok: "Grok Bot", claude: "Claude", other: "my AI agent", none: "any AI chat" };
  // Kinds of goal. The first match wins; "general" is the fallback. Every line is plain advice, never a promise.
  const KINDS = [
    { id: "fitness", re: /\b(run|running|marathon|half marathon|5k|10k|triathlon|weight|lbs|pounds|kg|gym|fit|fitness|strength|strong|swim|bike|cycling|yoga|pull-?ups?|push-?ups?|steps|walk|hike|climb|sleep|health|healthy)\b/i,
      setup: "Pick a training plan and get what you need, such as shoes, a log, or a class",
      work: "Do your {sessions}, at an easy pace you can keep up",
      helper: "Make a simple log for each session (date, what you did, how it felt) and a list of three common beginner mistakes for this goal, with links",
      phases: [["Build the habit", "Show up for every session, even short ones. Your agent keeps the log and next week's sessions."], ["Build up", "Add a little each week. Your agent spots weeks that slipped and suggests an easier week when you need one."], ["Hit the target", "Do the event or the test you set. Your agent finds the date, the place, and what to bring. You sign up and pay."]],
      note: "Talk to a doctor before you start a new training plan if you have a health condition." },
    { id: "learn", re: /\b(learn|learning|study|spanish|french|german|italian|japanese|chinese|mandarin|korean|portuguese|language|fluent|guitar|piano|violin|drums|sing|course|class|degree|certificate|certification|exam|code|coding|program|programming|python|skill)\b/i,
      setup: "Pick one course, book, or app to follow and set it up",
      work: "Do your {sessions} of lessons and practice out loud or by hand",
      helper: "Make a short practice sheet for this week (key words, steps, or exercises) and a 10-question quiz you can take on Friday",
      phases: [["Basics every week", "One lesson and real practice each week. Your agent finds the lessons and makes the practice sheets."], ["Use it for real", "Practice on real things, like a conversation, a song, or a small project. Your agent makes quizzes and finds practice partners or groups for you to contact."], ["Show you can do it", "Take the test, play the song, or finish the project you named. Your agent helps you review. You book and pay for anything."]],
      note: "" },
    { id: "home", re: /\b(house|home|garage|garden|yard|move|moving|renovate|renovation|remodel|declutter|organize|kitchen|bathroom|basement|attic|closet|paint the|repair)\b/i,
      setup: "Walk through the space, write the list of jobs, and pick the order",
      work: "Spend your {sessions} on one room or one job at a time",
      helper: "Compare three ways to do the biggest job (do it yourself, hire help, or a mix) with rough costs and links, and list what you would need to buy",
      phases: [["Clear and decide", "Clear out what you do not need and decide the big jobs. Your agent compares options and costs."], ["Do the big jobs", "Do the work or book the help. Your agent drafts messages to contractors for you to send yourself."], ["Finish and enjoy", "Do the last small jobs. Your agent makes a final checklist."]],
      note: "" },
    { id: "business", re: /\b(launch|business|startup|start-?up|side hustle|side project|app|saas|clients?|customers?|revenue|mrr|sales|sell|shop|store|etsy|product|brand|newsletter|subscribers?|podcast|channel|youtube|followers|agency|freelance|consulting)\b/i,
      setup: "Write who it is for and what it does in one line, and set up the one tool you need to start",
      work: "Spend your {sessions} building the smallest version people can try",
      helper: "List five similar products or businesses with links, what they charge, and what their reviews praise or complain about",
      phases: [["Build the smallest version", "Make the simplest thing people can try or buy. Your agent researches, drafts copy, and checks your pages."], ["Get it in front of people", "Talk to real people every week. Your agent finds where they ask for help and drafts replies for you to edit and post yourself."], ["Grow what works", "Keep the one channel that brings people in. Your agent writes a weekly numbers summary from what you paste in."]],
      note: "" },
    { id: "money", re: /\b(save|saving|savings|debt|loan|budget|budgeting|invest|investing|money|finances|financial|retire|retirement|emergency fund|credit|spend less|net worth|taxes)\b/i,
      setup: "List your accounts, bills, and the number you are aiming for, in a private note or sheet",
      work: "Spend your {sessions} on the money tasks for the week, such as moving savings or cancelling one bill",
      helper: "Make a simple monthly budget sheet with blank amounts and a list of five common ways people cut costs, each with a link",
      phases: [["Set the system", "Set up the budget, the automatic transfers, and the accounts you need. Your agent drafts the sheet. You move the money."], ["Stick with it", "Check the numbers each week. Your agent summarizes what you paste in and flags what went over."], ["Hit the number", "Reach the amount you set. Your agent checks the progress and suggests what to do next."]],
      note: "This is planning help, not financial advice. Never put account numbers, passwords, or card numbers in a prompt." },
    { id: "create", re: /\b(write|writing|book|novel|memoir|screenplay|poems?|paint|painting|draw|drawing|art|music|album|songs?|film|movie|video|photography|photos?|blog|comic|game)\b/i,
      setup: "Decide what the finished thing is (length, size, format) and set up a place to work on it",
      work: "Spend your {sessions} making it, one rough piece at a time",
      helper: "Find three examples of finished work like yours, with links, and write a short outline or shot list you can change",
      phases: [["Make a rough draft", "Get the whole thing down, rough. Your agent helps with outlines, research, and notes. You make it."], ["Rework and improve", "Go back over it piece by piece. Your agent gives notes on what you paste in and finds people who give feedback."], ["Finish and share", "Finish it and share it. Your agent drafts the description and the post. You publish it yourself."]],
      note: "" },
    { id: "general", re: /./,
      setup: "Write down what you need to start and set it up",
      work: "Spend your {sessions} on the main work for this goal",
      helper: "Find three ways other people reached a goal like this, with links, the time each takes, and what each costs",
      phases: [["Build the habit", "Do a little every week. Your agent writes next week's tasks from your plan."], ["Push forward", "Take on the bigger pieces. Your agent researches and drafts. You decide."], ["Finish and review", "Finish the last pieces and look back. Your agent summarizes what you did."]],
      note: "" }
  ];
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const parse = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "")); return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : null; };
  const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12); return x; };
  const fmt = (d) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const fmtY = (d) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const one = (s, max) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, max);
  function nextMonday(now) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12); const add = (8 - d.getDay()) % 7 || 7; return addDays(d, add); }
  function kindOf(goal) { return KINDS.find((k) => k.re.test(goal)) || KINDS[KINDS.length - 1]; }
  function endOf(month) { const m = Math.max(1, Math.min(12, month | 0)); return new Date(2027, m, 0, 12); }

  // Build the plan. Input: { goal, done, month (1-12, in 2027), hours, agent, start (YYYY-MM-DD) }. Returns { error } or the plan.
  function makePlan(input, now) {
    now = now || new Date();
    const goal = one(input.goal, 80).replace(/[.!]+$/, "");
    if (goal.length < 3) return { error: "Type your goal for 2027, like \"Run a half marathon\"." };
    const done = one(input.done, 160);
    const h = HOURS[input.hours] ? +input.hours : 3;
    const agent = AGENTS[input.agent] ? input.agent : "grok";
    const start = parse(input.start) || nextMonday(now);
    const end = endOf(input.month || 6);
    const weeks = Math.floor((end - start) / (7 * 864e5)) + 1;
    if (weeks < 12) return { error: "Pick a later done-by month. The plan needs at least 12 weeks from your start date." };
    if (weeks > 70) return { error: "Pick a start date closer to 2027." };
    const K = kindOf(goal), sessions = HOURS[h][0];
    const fill = (t) => t.split("{sessions}").join(sessions).split("{goal}").join(goal);
    const wk = (n) => addDays(start, (n - 1) * 7);
    const ag = AGENTS[agent];
    const w = [
      { n: 1, title: "Get clear", you: ["Write one line on what done looks like" + (done ? " (you wrote: " + done + ")" : "") + ", and one line on why it matters to you", "Put " + sessions + " on your calendar for every week until " + fmt(end)], agent: ["Research three ways people reach a goal like \"" + goal + "\". For each: how long it takes, what it costs, and a link"] },
      { n: 2, title: "Pick a path and set up", you: ["Read the research and pick one way to do it", fill(K.setup)], agent: ["Draft a month by month outline from " + fmt(start) + " to " + fmt(end) + ", with one result to reach each month"] },
      { n: 3, title: "Do the real work", you: [fill(K.work)], agent: [fill(K.helper)] },
      { n: 4, title: "Check and adjust", you: ["Take 15 minutes to look back: what worked, what slipped, and whether the pace is right", "Change the outline if it needs it. A slower plan you keep beats a fast one you drop"], agent: ["Summarize the four weeks from your notes, then write the tasks for weeks 5 to 8, each with an owner and a due day"] }
    ].map((x) => Object.assign(x, { date: wk(x.n) }));
    // Phases after week 4: split what is left 45 / 35 / 20.
    const rest = weeks - 4, a = Math.max(1, Math.round(rest * 0.45)), b = Math.max(1, Math.round(rest * 0.35)), c = Math.max(1, rest - a - b);
    const spans = [[5, 4 + a], [5 + a, 4 + a + b], [5 + a + b, 4 + a + b + c]];
    const phases = [{ name: "Get clear and set up", from: wk(1), to: addDays(wk(4), 6), text: "Weeks 1 to 4, below. You decide the path. Your agent does the research and the outline." }]
      .concat(K.phases.map((p, i) => ({ name: p[0], from: wk(spans[i][0]), to: i === 2 ? end : addDays(wk(spans[i][1]), 6), text: p[1], weeks: [spans[i][0], Math.min(weeks, spans[i][1])] })));
    phases.forEach((p, i) => { if (i > 0) p.text = (p.weeks[0] === p.weeks[1] ? "Week " + p.weeks[0] : "Weeks " + p.weeks[0] + " to " + p.weeks[1]) + ". " + p.text; });
    const rhythm = ["Monday: " + ag + " writes this week's tasks from your outline. You check them.", "During the week: you do " + sessions + ".", "Friday: a 15-minute review. " + ag[0].toUpperCase() + ag.slice(1) + " summarizes the week from your notes and flags what slipped."];
    const plan = { goal, done, hours: h, sessions, agent, agentName: ag, start, end, weeks, kind: K.id, note: K.note, w, phases, rhythm };
    plan.prompt = promptFor(plan); plan.text = textFor(plan);
    return plan;
  }
  // In the prompt, my own tasks are written as mine ("my calendar"), and the done line is already stated above.
  const mine = (t) => t.replace(/ \(you wrote: [^)]*\)/, "").replace(/\b[Yy]our\b/g, (m) => m[0] === "Y" ? "My" : "my");
  function promptFor(p) {
    return [
      "I am working on a goal for 2027: " + p.goal + ". I want it done by " + fmtY(p.end) + "." + (p.done ? " Done looks like: " + p.done + "." : ""),
      "I can give it about " + p.hours + " hour" + (p.hours === 1 ? "" : "s") + " a week (" + p.sessions + "), starting " + fmtY(p.start) + ".",
      "My plan for the next four weeks:",
      p.w.map((x) => "Week " + x.n + " (" + fmt(x.date) + "), " + x.title + ". Me: " + x.you.map(mine).join("; ") + ". You: " + x.agent.join("; ") + ".").join("\n"),
      "Please do your week 1 task now: " + p.w[0].agent[0] + ".",
      "Rules: link the source for every fact and mark anything you could not confirm. Do not sign up, buy, book, post, or send anything for me. Keep passwords, card numbers, and codes out of it. Reply with three short parts: Result, Needs my OK, and Next step."
    ].join("\n\n");
  }
  function textFor(p) {
    const L = ["My 2027 plan: " + p.goal, "Done by " + fmtY(p.end) + ". About " + p.hours + " hour" + (p.hours === 1 ? "" : "s") + " a week (" + p.sessions + "). Starts " + fmtY(p.start) + ". " + p.weeks + " weeks."];
    if (p.done) L.push("Done looks like: " + p.done);
    L.push("", "THE YEAR");
    p.phases.forEach((x) => L.push(x.name + " (" + fmt(x.from) + " to " + fmt(x.to) + "): " + x.text));
    L.push("", "WEEKS 1 TO 4");
    p.w.forEach((x) => { L.push("Week " + x.n + ", " + fmt(x.date) + ": " + x.title); x.you.forEach((t) => L.push("  You: " + t)); x.agent.forEach((t) => L.push("  Agent: " + t)); });
    L.push("", "EVERY WEEK AFTER THAT"); p.rhythm.forEach((t) => L.push("  " + t));
    if (p.note) L.push("", p.note);
    L.push("", "Made with the free Build your 2027 plan tool: https://orkr.app/learn/build-your-2027-plan/");
    return L.join("\n");
  }
  const api = { makePlan, kindOf, nextMonday, KINDS, HOURS, AGENTS, fmt, fmtY, iso };
  root.Orkr2027 = api;
  if (typeof module === "object" && module.exports) { module.exports = api; return; }

  // ---------- Page wiring (browser only) ----------
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const form = $("#p27-form"), out = $("#p27-out"), err = $("#p27-err"), mode = document.body.getAttribute("data-orkr-mode") || "basic";
  if (!form || !out) return;
  let current = null;
  const startIn = $("#p27-start");
  if (startIn && !startIn.value) startIn.value = iso(nextMonday(new Date()));
  document.querySelectorAll("[data-p27-ex]").forEach((b) => b.addEventListener("click", () => { $("#p27-goal").value = b.getAttribute("data-p27-ex"); $("#p27-goal").focus(); }));
  function read() { const f = new FormData(form); return { goal: f.get("goal"), done: f.get("done"), month: +f.get("month"), hours: +f.get("hours"), agent: f.get("agent"), start: f.get("start") }; }
  function orkrHref(p) { return mode === "starter" ? "/?template=learn-something&course=plan-2027&topic=" + encodeURIComponent(p.goal.slice(0, 80)) : "/?view=plan"; }
  function render(p) {
    const li = (a) => a.map((t) => "<li>" + esc(t) + "</li>").join("");
    out.innerHTML = `
      <section class="card p27-card" aria-labelledby="p27-h">
        <p class="p27-eyebrow">Your 2027 plan</p>
        <h2 id="p27-h" tabindex="-1">${esc(p.goal)}</h2>
        <p class="p27-sum">Done by ${esc(fmtY(p.end))}. About ${p.hours} hour${p.hours === 1 ? "" : "s"} a week, ${esc(p.sessions)}. Starts ${esc(fmt(p.start))}. ${p.weeks} weeks.</p>
        ${p.done ? `<p class="p27-done"><b>Done looks like:</b> ${esc(p.done)}</p>` : ""}
        <h3 class="p27-sub">The year at a glance</h3>
        <ol class="p27-phases">${p.phases.map((x) => `<li><b>${esc(x.name)}</b> <span class="p27-dates">${esc(fmt(x.from))} to ${esc(fmt(x.to))}</span><span class="p27-ptext">${esc(x.text)}</span></li>`).join("")}</ol>
        <h3 class="p27-sub">Weeks 1 to 4</h3>
        <div class="p27-weeks">${p.w.map((x) => `<div class="p27-week"><p class="p27-wk"><b>Week ${x.n}</b> <span>${esc(fmt(x.date))}</span> ${esc(x.title)}</p><p class="p27-who">You</p><ul>${li(x.you)}</ul><p class="p27-who p27-ag">${esc(p.agentName === "any AI chat" ? "Your agent or any AI chat" : p.agentName === "my AI agent" ? "Your agent" : p.agentName)}</p><ul>${li(x.agent)}</ul></div>`).join("")}</div>
        <h3 class="p27-sub">Every week after that</h3>
        <ul class="p27-rhythm">${li(p.rhythm)}</ul>
        ${p.note ? `<p class="d small p27-note">${esc(p.note)}</p>` : ""}
        <div class="p27-actions"><button type="button" class="p27-btn" data-p27="copy-plan">Copy plan</button><button type="button" class="p27-btn" data-p27="print">Print</button></div>
      </section>
      <section class="card p27-card" aria-labelledby="p27-ph">
        <h2 id="p27-ph" class="p27-h2">A prompt for your agent</h2>
        <p class="d">Paste it into ${esc(p.agent === "none" ? "any AI chat" : p.agent === "other" ? "your agent" : p.agentName)}. It asks for your week 1 research and keeps the buying, booking, and sending with you.</p>
        <div class="l-prompt p27-prompt"><pre id="p27-prompt-text">${esc(p.prompt)}</pre></div>
        <div class="p27-actions"><button type="button" class="p27-btn p27-primary" data-p27="copy-prompt">Copy prompt</button></div>
      </section>
      <section class="card p27-card p27-orkr" aria-labelledby="p27-oh">
        <h2 id="p27-oh" class="p27-h2">Keep the plan going in ORKr</h2>
        <p class="d">ORKr is the planner app that helps you manage your AI agents, so you get more done and save time. Put this goal on your plan, set an agent on each agent task, and review what comes back on each task in Today. ${mode === "starter" ? "Open in ORKr adds this goal with six starter steps, and you can change any of them." : "Open in ORKr copies your goal. Paste it in the New goal box on Plan."}</p>
        <a class="primary big btnlink p27-open" id="p27-open" href="${esc(orkrHref(p))}">Open in ORKr</a>
        <p class="d small">The monthly plan starts with a 7-day free trial, then $9.99 a month. Grok Bot and Claude connect to ORKr with a sign-in approval.</p>
      </section>`;
    out.hidden = false;
  }
  function toast(btn, ok, label) { const t = btn.textContent; btn.textContent = ok ? "Copied" : "Select and copy"; btn.classList.toggle("done", ok); setTimeout(() => { btn.textContent = label || t; btn.classList.remove("done"); }, 1600); }
  function copy(text) {
    try { if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(() => true, () => legacy(text)); } catch (e) { /* fall through */ }
    return Promise.resolve(legacy(text));
  }
  function legacy(text) { const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; } ta.remove(); return ok; }
  function toHash(v) { const q = new URLSearchParams(); q.set("g", v.goal || ""); if (v.done) q.set("w", v.done); q.set("m", v.month); q.set("h", v.hours); q.set("a", v.agent); if (v.start) q.set("s", v.start); return "#" + q.toString(); }
  function go(v, focus) {
    const p = makePlan(v);
    if (p.error) { err.textContent = p.error; err.hidden = false; out.hidden = true; current = null; if (focus) $("#p27-goal").focus(); return; }
    err.hidden = true; current = p; render(p);
    try { history.replaceState(null, "", location.pathname + location.search + toHash(v)); } catch (e) { /* ignore */ }
    if (focus) { const h = $("#p27-h"); if (h) { h.focus({ preventScroll: true }); h.scrollIntoView({ block: "start", behavior: "smooth" }); } }
  }
  form.addEventListener("submit", (e) => { e.preventDefault(); go(read(), true); });
  out.addEventListener("click", (e) => {
    const b = e.target.closest("[data-p27]"); const o = e.target.closest("#p27-open");
    if (o && current && mode !== "starter") { e.preventDefault(); const href = o.getAttribute("href"); copy(current.goal).then(() => { location.href = href; }, () => { location.href = href; }); return; }
    if (!b || !current) return;
    const k = b.getAttribute("data-p27");
    if (k === "copy-plan") copy(current.text).then((ok) => toast(b, ok, "Copy plan"));
    if (k === "copy-prompt") copy(current.prompt).then((ok) => toast(b, ok, "Copy prompt"));
    if (k === "print") window.print();
  });
  // Restore from the hash (a refresh or a saved link).
  try {
    const q = new URLSearchParams((location.hash || "").slice(1));
    if (q.get("g")) {
      const set = (id, v) => { const el = $(id); if (el && v != null) el.value = v; };
      set("#p27-goal", q.get("g")); set("#p27-done", q.get("w") || ""); set("#p27-month", q.get("m")); set("#p27-hours", q.get("h")); set("#p27-start", q.get("s"));
      const a = q.get("a"); const r = a && form.querySelector(`input[name=agent][value="${a.replace(/[^a-z]/g, "")}"]`); if (r) r.checked = true;
      go(read(), false);
    }
  } catch (e) { /* ignore a bad hash */ }
})(typeof window !== "undefined" ? window : globalThis);
