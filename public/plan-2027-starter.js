/* "Your 2027 plan" starter (all users): ?template=learn-something&course=plan-2027&topic=<goal>
   Opened by the free Build your 2027 plan tool (/learn/build-your-2027-plan/), button Open in ORKr.
   Adds one Learn starter to OrkrLearnTemplate.STORIES. It needs the starter engine with per-story text (storyUi, from the
   Get-seen push). On an older engine it does nothing, so the app falls back to the normal Learn something screen.
   Same shape as the other starters: one goal, one task per step with a due day, a copyable prompt in Details, and a
   "Done looks like" line. Agents research and draft only. No new MCP tools, no worker change. Nothing is sent or posted. */
(function (root) {
  "use strict";
  const L = root.OrkrLearnTemplate;
  if (!L || !L.STORIES || typeof L.storyUi !== "function" || L.STORIES["plan-2027"]) return;
  const SAFE = " Do not sign up, buy, book, post, or send anything for me. No passwords, cards, or codes. Link the source for every fact and mark anything you could not confirm.";
  const S = {
    id: "plan-2027",
    goal_tpl: "{idea}",
    goal: "My 2027 goal",
    done_when: "I reached the goal I set for 2027, checked by me",
    examples: ["Run a half marathon", "Learn conversational Spanish", "Launch my Etsy shop"],
    ui: {
      title: "Your 2027 plan",
      eyebrow: "From Build your 2027 plan",
      nameMax: 80,
      lead: "Add {n} steps for week 1 of your goal. Your agent does the research, the outline, and next week's tasks. You decide the path, block the time, and review it on Friday.",
      nameLabel: "Your goal for 2027",
      namePlaceholder: "For example: Run a half marathon",
      examplesLabel: "Examples",
      emptyGoal: "Type your goal and it shows here.",
      listLabel: "Your {n} steps",
      addLabel: "Add these {n} steps",
      error: "Type your goal for 2027, like Run a half marathon.",
      doneLabel: "Done looks like",
      next: [
        "The steps land on your plan under one goal. Nothing is sent, posted, or bought.",
        "On steps {agents}, tap Set an agent, or Copy prompt and paste it into any AI tool.",
        "You do the other steps. Your agent researches and drafts. You decide."
      ],
      foot: "This is a starting plan, not a promise. Change any step or due day later. ORKr assigns and records. It does not do the work. ORKr is independent and is not part of Grok, xAI, or any AI provider.",
      noOther: true
    },
    steps: [
      { id: "done", title: "Write what done looks like", owner: "me", day: 0, words: 0,
        needs: "Notes (Menu, then Notes) or any notes app.",
        what: "You write one line on what done looks like, one line on why it matters, the date you want it done by, and how many hours a week you can really give it.",
        time: "About 10 minutes", done: "Four short lines you could read to a friend.",
        body: "Time: about 10 minutes. My goal: {idea}. Write four short lines in Notes: what done looks like, why it matters to me, the date I want it done by, and the hours a week I can really give it. Steps 2 and 3 use them." },
      { id: "research", title: "Research three ways people reach this goal", owner: "agent", day: 0, night: true, words: 400,
        needs: "your agent, with web access.",
        what: "Your agent finds three ways people reach a goal like yours, with how long each takes, what it costs, and a link for every fact.",
        time: "Runs overnight. About 5 minutes for you to read.", done: "Three options, each with time, cost, and links, and nothing made up.",
        body: "Overnight research. My goal for 2027: {idea}. My four lines on what done looks like, why, the date, and my hours a week come with this message; if they are missing, ask me. Find three ways people reach a goal like this. For each: what it involves, how long it usually takes, what it costs, and one honest downside. Official or well-known sources first." + SAFE },
      { id: "outline", title: "Draft a month by month outline", owner: "agent", day: 1, words: 400,
        needs: "your agent only.",
        what: "Your agent drafts an outline from now to your date, with one result to reach each month, sized to the hours you have.",
        time: "About 10 minutes for you to read and edit.", done: "One line per month, each with a result you can check.",
        body: "Draft only. My goal for 2027: {idea}. My four lines and the research come with this message; if they are missing, ask me. Draft a month by month outline from now to my date, with one result I can check for each month. Size it to the hours a week I gave. Keep it to one line per month, then one line on what would make the plan too much." + SAFE },
      { id: "pick", title: "Pick one path and block your weekly time", owner: "me", day: 2, words: 0,
        needs: "your calendar.",
        what: "You pick one option from the research, edit the outline, and put your weekly sessions on your calendar until your date.",
        time: "About 15 minutes", done: "One path picked, and every weekly session is on your calendar.",
        body: "Time: about 15 minutes. Goal: {idea}. Read the research and the outline. Pick one path. Change any month that looks like too much. Put your weekly sessions on your calendar until your date. Want a nudge? Open Menu, then Reminders, and add one that repeats." },
      { id: "nextweek", title: "Write next week's tasks", owner: "agent", day: 4, words: 300,
        needs: "your agent only.",
        what: "Your agent turns the first month of the outline into next week's tasks, each with an owner, you or the agent, and a due day.",
        time: "About 5 minutes for you to read.", done: "Three to six tasks for next week, each with an owner and a due day.",
        body: "Draft only. My goal for 2027: {idea}. The outline and the path I picked come with this message; if they are missing, ask me. Write 3 to 6 tasks for next week. For each: one line on what to do, who does it (me, or you if it is research or a draft), and a due day. Keep the doing, buying, and sending with me. Suggest only; I add them." + SAFE },
      { id: "review", title: "Friday check: look back and adjust", owner: "me", day: 4, fri: true, words: 0,
        needs: "your plan in ORKr.",
        what: "You take 15 minutes on Friday: what got done, what slipped, and whether the pace is right. Then add next week's tasks to the plan.",
        time: "About 15 minutes", done: "Next week's tasks are on your plan, each with one owner.",
        body: "Time: about 15 minutes. Goal: {idea}. Look at the week: what got done, what slipped, and is the pace right? Change the outline if it needs it. A slower plan you keep beats a fast one you drop. Add next week's tasks from step 5 to this goal and set an owner on each." }
    ]
  };
  S.steps.forEach((x) => { x.ctx = x.body + " Done looks like: " + x.done; x.needs_line = "Needs: " + x.needs; });
  L.STORIES["plan-2027"] = S;
})(typeof window !== "undefined" ? window : globalThis);
