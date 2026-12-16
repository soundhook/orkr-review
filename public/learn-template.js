/* Learn something plan template (all users).
   Opens from ?template=learn-something or ?start=learn-something, with optional
   &course=grok-university (or &course=new with an optional &topic=). Builds ordinary goals
   and tasks in this browser. The "new" path makes one goal and one agent task that asks the
   person's own agent to find lessons and suggest the steps.
   Uses no new MCP tools. ORKr only assigns and records. It does not take the
   course, and it is not part of Grok, xAI, or SpaceX. */
(function (root) {
  "use strict";

  const GROK_COURSES = [
    { id: "ai-foundations", title: "Finish AI Foundations", name: "AI Foundations", url: "https://learn.grok.com/courses/ai-foundations" },
    { id: "ai-adoption", title: "Read the AI Adoption Maturity Model", name: "AI Adoption Maturity Model", note: "five levels article", url: "https://learn.grok.com/courses/ai-adoption-maturity-model" },
    { id: "intro-grok-bot", title: "Finish Introduction to Grok Bot", name: "Introduction to Grok Bot", url: "https://learn.grok.com/courses/introduction-to-grok-bot" },
    { id: "grok-bot-marketing", title: "Finish Grok Bot for Marketing", name: "Grok Bot for Marketing", url: "https://learn.grok.com/courses/grok-bot-for-marketing" },
    { id: "getting-started-grok-build", title: "Finish Getting Started With Grok Build", name: "Getting Started With Grok Build", url: "https://learn.grok.com/courses/getting-started-with-grok-build" },
    { id: "directing-agents", title: "Finish Directing Agents", name: "Directing Agents", url: "https://learn.grok.com/courses/directing-agents" }
  ];

  const PREVIEW_PROMPT = "Write a one-page preview of the next course session I will take. If I have named a course or lesson in this task, use that one. Cover what it is for, the main ideas I should watch for, and one question to keep in mind while I take it. Do not take the course for me, and do not invent details that the official page does not support. Keep it to one page.";
  const PRACTICE_PROMPT = "Suggest one short practice task that uses what I just learned on something in my own work. Do not take the course for me, and do not claim a badge. Keep it to a few sentences.";

  const ISO = /^\d{4}-\d{2}-\d{2}$/;

  // Ready-made step lists from Learn stories (?template=learn-something&course=<id>). The person types an idea,
  // and every step is added as an ordinary task with its own due day and, for agent steps, a copyable prompt.
  const STORIES = { "roblox-build": {"id": "roblox-build", "goal": "Make a Roblox game", "done_when": "My game is made, playtested, and shared by me", "examples": ["A cozy fishing game on a lake", "An obstacle course for my 10-year-old", "A Wild West showdown"], "steps": [{"id": "idea", "needs": "nothing but paper or a notes app.", "title": "Write your game idea notes", "owner": "me", "day": 0, "words": 0, "what": "You write five short lines about the game: what the player does, where it happens, what makes it fun, how it looks, and what it must not include. If a child is making it with you, ask them and write down their answers.", "time": "About 15 minutes", "checkpoint": "Five lines you could hand to a stranger.", "ctx": "Needs: nothing but paper or a notes app. Time: about 15 minutes. Write five short lines: what the player does, where it happens, what makes it fun, how it should look, and what it must not include. Idea: {idea}. Making it with a child? Ask them and write down their answers. Checkpoint: five lines you could hand to a stranger. Steps 2 and 3 use them.", "needs_line": "Needs: nothing but paper or a notes app."}, {"id": "research", "needs": "your agent, with web access to read Roblox's public pages. No Roblox account.", "title": "Research Build and your idea overnight", "owner": "agent", "day": 1, "words": 400, "night": true, "what": "Your agent reads Roblox's own pages and writes a short report with links: who can use Build, what it costs, what it can and cannot make, and three public Roblox games close to your idea. It does not sign in, use Build, or spend anything.", "time": "Runs overnight. About 5 minutes for you to read.", "checkpoint": "A short report where every fact has a link, and anything unconfirmed is marked not confirmed.", "ctx": "Needs: your agent, with web access to read Roblox's public pages. No Roblox account. Overnight research for a Roblox game made with Roblox Build. My idea: {idea}. My idea notes come with this message; if they are missing, ask me. Use official Roblox pages first and give a link for every fact. 1) Who can use Build, what it costs, and any limit that matters for this idea, from Roblox's help page. 2) What Build can and cannot make, from Roblox pages. 3) Three public Roblox games close to this idea and what players like about them. Do not sign in to anything, use Build, or spend money. Mark anything you cannot confirm as not confirmed. If an app or tool you need is not connected yet, tell me which one and how to connect it, then wait. Do not connect anything without my yes.", "needs_line": "Needs: your agent, with web access to read Roblox's public pages. No Roblox account."}, {"id": "prompts", "needs": "your agent only.", "title": "Write the prompts to paste into Build overnight", "owner": "agent", "day": 1, "words": 500, "night": true, "what": "Your agent turns your notes and the research into four plain-word prompts you can paste into Build, plus a short playtest checklist. It cannot run Build for you.", "time": "Runs overnight. About 10 minutes for you to read and edit.", "checkpoint": "You can paste prompt 1 into Build as it is, and you understand what prompts 2 to 4 change.", "ctx": "Needs: your agent only. Overnight writing. My idea: {idea}. My idea notes and the research report come with this message; if they are missing, say so and ask me. Write 4 numbered prompts to paste into Roblox Build, in plain words with no code. 1) The first prompt: describe the whole game, what the player does, the setting, the look, and how you win or lose. 2) Add or change one feature. 3) Adjust difficulty or speed. 4) Change the look and sound. Then a 3-line playtest checklist. Do not use Build, sign in, or spend money. If an app or tool you need is not connected yet, tell me which one and how to connect it, then wait. Do not connect anything without my yes.", "needs_line": "Needs: your agent only."}, {"id": "signup", "needs": "the Roblox app and a Roblox account.", "title": "Sign up for Build and finish the age check", "owner": "me", "day": 1, "words": 0, "what": "You open the Roblox app and unlock Build. Build needs an account aged 9 or older with a finished age check. For a child's account, do the age check together.", "time": "10 to 20 minutes, longer if the age check needs a parent", "checkpoint": "You can open the Build tab and see the box where you type your game.", "ctx": "Needs: the Roblox app and a Roblox account. Time: 10 to 20 minutes. Build needs an account aged 9 or older with a finished age check, in a region where Build is available. In the Roblox app, look for the Build tab at the bottom. No tab? Check the age check, close and reopen the app, and try later, since the US rollout is gradual. Do the age check with a child. Leave automatic top-ups off, or set a spend limit. Never give an agent a password or code. Checkpoint: you can open the Build tab and see the box where you type your game.", "needs_line": "Needs: the Roblox app and a Roblox account."}, {"id": "build", "needs": "the Roblox app (the Build tab).", "title": "Paste the prompts into Build and play your game", "owner": "me", "day": 2, "words": 0, "what": "You paste prompt 1 into Build, tap Send, then Playtest, and change one thing at a time. An agent cannot run Build for you.", "time": "30 to 60 minutes for a first version (our estimate)", "checkpoint": "You have played your game once from start to finish. Do not publish yet.", "ctx": "Needs: the Roblox app (the Build tab). Time: 30 to 60 minutes for a first version (our estimate). An agent cannot run Build for you. Open the Build tab, paste prompt 1, tap Send, then tap Playtest. Change one thing at a time with prompts 2 to 4 or your own words. Each message uses part of your weekly free allowance. Playing does not. If it stops early, type: please continue. Checkpoint: you have played your game once from start to finish. Do not publish yet.", "needs_line": "Needs: the Roblox app (the Build tab)."}, {"id": "share", "needs": "your agent to draft it.", "title": "Draft the share post for X and friends", "owner": "agent", "day": 3, "words": 250, "what": "Your agent drafts one post for X and one message for friends or family. It posts and sends nothing. You send it yourself in step 7.", "time": "About 15 minutes", "checkpoint": "You have a post and a message you are happy to send, and you have chosen private early testers or public.", "ctx": "Needs: your agent to draft it. Draft only. I post and send it myself. My game: {idea}. Write 1) one X post under 250 characters about my game that says I made it with Roblox Build and AI help, without Roblox's slogan or logo. 2) a short plain invite for friends and family. 3) one line on the two ways to share: a private early-test link for up to 10 friends, or public after I publish. Do not name or show a child, or give a child's username. Leave a spot for the game link. Do not post, send, or message anyone. If an app or tool you need is not connected yet, tell me which one and how to connect it, then wait. Do not connect anything without my yes.", "needs_line": "Needs: your agent to draft it."}, {"id": "send", "needs": "X and your messages app.", "title": "You send it", "owner": "me", "day": 3, "words": 0, "what": "You post the agent's draft on X from your own account, and send the private early-test link to friends or family. Nobody posts or sends for you.", "time": "About 10 minutes", "checkpoint": "The X post is up, and your friends or family have the early-test link.", "ctx": "Needs: X and your messages app. Time: about 10 minutes. Use the post and the message from step 6. From your own account, post it on X, then in Build tap Share, then Get Early Test Link, and send the private early-test link to up to 10 friends or family with the message. Ask a child before you post a game they made, and leave out their name, face and Roblox username. Checkpoint: the X post is up, and your friends or family have the early-test link.", "needs_line": "Needs: X and your messages app."}]} };

  // ---- "Get seen" starter plan (all users): ?template=learn-something&course=get-seen
  // For makers (app builders, solo game devs, small software teams) who need their product found and their first users.
  // Same shape as the Learn stories above: one goal, one task per step, each with a needed-by day, a copyable prompt in Details
  // and a "Done looks like" line. Agents draft only. The person pastes, submits and posts by hand. No new MCP tools.
  // Roles (Copywriter, Builder, Scout, Drafter, Audit) are only the hat an agent wears for a step. One agent can wear them all.
  // Each prompt must fit in a task's details (1000 characters) with the longest allowed name, one-liner and site filled in.
  const GS_SAFE = " Draft only. No passwords, cards or codes.";
  const GS_PRODUCT = "Product: {idea}. What it does: {what}.";
  const GS_AUDIT_Q = "\"What is {idea}?\" and \"What are the best tools like {idea}?\"";
  function gsFriday(n) {
    const w = "Friday check " + n + ", ";
    return [
      { id: "ask" + n, mod: 5, role: "", title: w + "ask two AI assistants about it", owner: "me", day: n === 1 ? 6 : 13, fri: true, words: 0,
        needs: "two different AI assistants, such as Grok, Claude or Gemini.",
        what: "You ask two different AI assistants what your product is and what the best tools like it are, and save their answers. This shows what people are told about you today.",
        time: "About 10 minutes",
        done: "Both answers, from two assistants, saved in Notes.",
        body: "Time: about 10 minutes. Open two different AI assistants. Ask each: " + GS_AUDIT_Q + " Copy each answer into Notes (Menu, then Notes). Paste both into your Audit agent in the next step." + (n === 1 ? " Want a weekly nudge? Open Menu, then Reminders, and add one that repeats every Friday." : "") },
      { id: "audit" + n, mod: 5, role: "Audit", title: w + "check their answers and plan a clip", owner: "agent", day: n === 1 ? 6 : 13, fri: true, words: 400,
        needs: "your agent. Paste in the two answers from the step before.",
        what: "Your agent compares what the two assistants said with your real site, lists what they got wrong or missed and the exact line to change, then gives you three points for a 15-second screen clip.",
        time: "Runs on your agent. About 5 minutes for you to read.",
        done: "A short list of wrong or missing facts with the new wording for each, and three clip points.",
        body: "Act as my auditor. " + GS_PRODUCT + " Site: {site}. I will paste two AI assistants' answers about what it is and the best tools like it." + (n > 1 ? " If I also paste last week's, say what changed." : "") + " Compare them with my site and facts. List what each got wrong or missed, and for each the exact line on my site or FAQ to change, with the new wording. Then give 3 short points to say or caption in one 15-second screen clip of the main thing it does. Mark guesses. Do not edit my site or post anything." + GS_SAFE },
      { id: "fix" + n, mod: 5, role: "", title: w + "fix your site lines and post a clip", owner: "me", day: n === 1 ? 6 : 13, fri: true, words: 0,
        needs: "your site, and your phone or a screen recorder.",
        what: "You fix one to three site lines from the audit, record one raw 15-second clip using the three points, and post it once yourself.",
        time: "About 15 minutes",
        done: "Site lines fixed, one clip posted by you, and one line in Notes on what changed.",
        body: "Time: about 15 minutes. Change one to three site lines from the audit. Record one raw 15-second screen clip using the three points, no polish. Post it once, yourself, where your user hangs out. Add one line in Notes: what you fixed and where you posted." + (n === 1 ? " Do this again next Friday." : " Repeat it any Friday you like.") }
    ];
  }
  const GET_SEEN = {
    id: "get-seen",
    goal_tpl: "Get {idea} indexed by AI search and reach 100 real users",
    goal: "Get seen",
    done_when: "My site is readable by search and AI tools, submitted for indexing, and I have posted help-first replies",
    examples: [
      { name: "Tiny Streaks", what: "A mobile habit app that helps you keep one small daily habit", site: "" },
      { name: "Ashen Descent", what: "An indie roguelike you can finish in 20 minutes, on itch.io", site: "" },
      { name: "Billfold", what: "Invoicing software for small agencies, with no monthly fee", site: "" }
    ],
    ui: {
      title: "Get your game or app found",
      eyebrow: "Powered by ORKr",
      step0: "Step 0: Set up",
      nameMax: 50, whatMax: 120, siteMax: 80,
      lead: "Five short modules, {n} steps in all: about one small step a day, under 30 minutes a day. Your agents write the hook, the page code, the FAQ and the reply drafts. You paste, submit and post by hand.",
      nameLabel: "What is it called?", namePlaceholder: "For example: Tiny Streaks",
      whatLabel: "What does it do, in one line?", whatPlaceholder: "For example: a habit app for one small daily habit",
      siteLabel: "Your site or store link", sitePlaceholder: "For example: tinystreaks.app",
      examplesLabel: "Made-up examples",
      examplesNote: "Or try a made-up example:",
      fieldNote: "These words go into the prompts for your steps. Leave the last two empty and your agent will ask you.",
      emptyGoal: "Type what your product is called and your goal shows here.",
      listLabel: "Your {n} steps",
      addLabel: "Set up my agents",
      setup: [["How long", "Weeks. Every step gets a due day over about three weeks."], ["Time", "Low, under 30 minutes a day."], ["Agents", "You pick the agents you use on each agent step."], ["Safety", "Agents draft, I approve. No passwords, cards or codes in chats."]],
      error: "Type what your product is called, like Tiny Streaks.",
      doneLabel: "Done looks like",
      groups: [
        { from: 0, label: "Module 1, Day 1: Hook, store descriptions and AI prompts (Copywriter)" },
        { from: 3, label: "Module 2, Days 2 and 3: Page tags, structured data and llms.txt (Builder)" },
        { from: 5, label: "Module 3, Day 4: FAQ, quickstart and demo link (Builder)" },
        { from: 8, label: "Module 4, Days 5 and 6: Find places and write replies (Scout and Drafter)" },
        { from: 11, label: "Module 5, weekly on Fridays: AI visibility check and clip (Audit agent)" }
      ],
      next: [
        "The steps land on your plan under one goal. Nothing is sent, posted or bought.",
        "On the agent steps ({agents}), tap Set an agent, or Copy prompt and paste it into any AI tool. Copywriter, Builder, Scout, Drafter and Audit are just roles. One agent can do them all.",
        "You do the other steps: you paste, submit and post by hand. Agents draft. You approve before anything goes out."
      ],
      foot: "Nobody can promise that Google or an AI assistant will list or recommend you. This plan does the groundwork. ORKr assigns and records. It does not do the work, post, or send anything. ORKr is independent and is not part of Google, Bing, or any AI provider.",
      noOther: true
    },
    steps: [
      { id: "user", mod: 1, role: "", title: "Define your user in 10 minutes", owner: "me", day: 0, words: 0,
        needs: "Notes (Menu, then Notes) or any notes app.",
        what: "You write five short lines: who your one best user is, the job they want done, the words they would type to an AI, where they ask for help online, and what they use today. Add two lines on who it is not for.",
        time: "About 10 minutes",
        done: "Five lines you could read to a stranger.",
        body: "Time: about 10 minutes. Open Notes (Menu, then Notes) or any notes app. Write five short lines about {idea}: 1) who your one best user is, 2) the job they want done, 3) the words they would type or say to an AI, 4) where they ask for help online, 5) what they use now. Add two lines on who it is not for. Step 2 uses these." },
      { id: "copy", mod: 1, role: "Copywriter", title: "Write your hook, store descriptions and five AI prompts", owner: "agent", day: 0, words: 500,
        needs: "your agent. Paste in your five lines from step 1.",
        what: "Your agent writes five one-line hooks, three short descriptions for the places your product could be listed, and five plain sentences people might type to an AI assistant when they need what you made.",
        time: "Runs on your agent. About 10 minutes for you to read.",
        done: "Five hooks, three descriptions and five AI prompts, with no claim you cannot back up.",
        body: "Act as my copywriter. " + GS_PRODUCT + " My user notes come with this message; if missing, ask me. Write: 1) five one-line hooks, each under 12 words, led by what the user gets; 2) three descriptions of 40 to 60 words for places it could be listed (Steam or itch.io for a game, App Store or Google Play for a mobile app, Product Hunt or a software directory for web apps and SaaS), using only facts I gave you; 3) five plain sentences a person might type to an AI assistant when they need this. Mark any guess." + GS_SAFE },
      { id: "pick", mod: 1, role: "", title: "Pick your hook and save it in Notes", owner: "me", day: 0, words: 0,
        needs: "the agent's hooks and prompts, and Notes.",
        what: "You pick the one hook that sounds most like you and your three to five favorite AI prompts, save them in Notes, and put the hook at the top of your home page.",
        time: "About 10 minutes",
        done: "Your hook and prompts are in Notes, and the hook is the first line on your home page or store page.",
        body: "Time: about 10 minutes. Read the agent's hooks and prompts. Pick one hook and your best three to five AI prompts. Change any words that do not sound like you. Save them in Notes (Menu, then Notes) so later steps can reuse them. Put the hook as the first line on your home page, or on your store page if that is all you have." },
      { id: "tags", mod: 2, role: "Builder", title: "Write your page tags, structured data and llms.txt", owner: "agent", day: 1, words: 700,
        needs: "your agent. Paste in your hook and the facts a visitor needs: platforms, price or free, and link.",
        what: "Your agent writes three things to paste in: the title, description and Open Graph tags for your home page, a JSON-LD block that tells search tools what your product is, and an llms.txt file for your site root.",
        time: "Runs on your agent. About 10 minutes for you to read.",
        done: "Three code blocks ready to paste, each marked with where it goes.",
        body: "Act as my web builder. " + GS_PRODUCT + " Site: {site}. My hook and facts (platforms, price or free, link) come with this message; if missing, ask me. Write, ready to paste: 1) title, description and Open Graph tags for the home page; 2) JSON-LD: SoftwareApplication (or WebApplication or MobileApplication), or VideoGame for a game, with name, description, platform, price and url; 3) llms.txt for the site root: name, one-line summary, then short sections linking to key pages. Use only facts that are true and visible on the page. No made-up ratings or reviews. If I have no site of my own, say so first." + GS_SAFE },
      { id: "paste", mod: 2, role: "", title: "Add the tags, structured data and llms.txt to your site", owner: "me", day: 2, words: 0,
        needs: "access to edit your site, or your site builder's custom code settings.",
        what: "You paste the tags and the JSON-LD into the head of your home page and save llms.txt at your site root. Then you check the structured data with a free validator.",
        time: "About 15 minutes",
        done: "Your llms.txt opens in a browser, and the new tags show in your page source.",
        body: "Time: about 15 minutes. Paste the title, description and Open Graph tags, and the JSON-LD block, into the head of your home page. Save llms.txt at your site root so it opens at yourdomain.com/llms.txt. On a site builder, look for custom code or SEO settings. Check the JSON-LD at validator.schema.org. llms.txt is a newer convention that not every assistant reads, so treat it as a small extra. Only a store page, like itch.io or Steam? You cannot edit its head, so ask your agent for a simple one-page site you can host free, and paste the tags there. Stuck? Ask your agent to explain the steps for your site tool." },
      { id: "faq", mod: 3, role: "Builder", title: "Write your FAQ, quickstart and demo link", owner: "agent", day: 3, words: 500,
        needs: "your agent. Paste in your facts: price, platforms, what data it collects.",
        what: "Your agent writes a five-question FAQ in plain words, a three-step quickstart, and an idea for one link that drops a new visitor straight into the good part, such as a web demo or a sample project.",
        time: "Runs on your agent. About 10 minutes for you to read.",
        done: "Five questions with honest answers, a three-step quickstart and one demo link idea.",
        body: "Act as my web builder. " + GS_PRODUCT + " Site: {site}. Write: 1) a 5-question FAQ with short honest answers, on the questions a person asks before choosing it (for example price or free, offline use, platforms, what data it collects, how to get help); mark any answer you cannot know so I can fill it in; 2) a 3-step quickstart, one action per step, ending at the first real result; 3) one direct link idea that drops a new visitor into the good part, such as a web demo, a playable build or a sample project with no signup." + GS_SAFE },
      { id: "faqpaste", mod: 3, role: "", title: "Put the FAQ, quickstart and demo link on your site", owner: "me", day: 3, words: 0,
        needs: "access to edit your site.",
        what: "You add the FAQ and quickstart to your home page or an FAQ page, fill in any answer your agent marked as unknown, and test the demo link on your phone.",
        time: "About 10 minutes",
        done: "A new visitor can reach the first real result in about a minute from your home page.",
        body: "Time: about 10 minutes. Add the FAQ and the 3-step quickstart to your home page or a /faq page, where visitors and crawlers see them without a click. Fill in any answer your agent marked as unknown. Test the demo link in a private window and on your phone. On itch.io, Steam or an app store, paste the FAQ and quickstart into your page description instead." },
      { id: "index", mod: 3, role: "", title: "Submit your pages for indexing", owner: "me", day: 3, words: 0,
        needs: "your site, a Google account, and access to your domain or site settings.",
        what: "You verify your site in Google Search Console, submit your sitemap, and request indexing for your home page. For Bing and others, you add an IndexNow key file and submit your page addresses once.",
        time: "About 15 minutes for the first request. Verifying a domain can take longer.",
        done: "Your site is verified in Search Console and you have requested indexing for your home page.",
        body: "Time: about 15 minutes, longer if domain verification waits on DNS. In Google Search Console (search.google.com/search-console) verify your site, submit your sitemap, paste your home page address in the top box, and tap Request indexing. For Bing and others, add an IndexNow key file at your site root and submit your page addresses once (indexnow.org). IndexNow does not cover Google. Indexing can take days and nobody can promise it. You cannot verify a store page's domain, so use a site of your own, even a one-page one. Stuck? Ask your agent to explain the steps for your site tool." },
      { id: "scout", mod: 4, role: "Scout", title: "Find five places where people ask for this", owner: "agent", day: 4, words: 400,
        needs: "your agent, with web access.",
        what: "Your agent searches the live web for five places where real people are asking for or comparing products like yours right now, with a link, why it fits, and whether the rules allow a helpful reply. It does not post or join anything.",
        time: "Runs on your agent. About 5 minutes for you to read.",
        done: "Five real links, each with why it fits and whether the rules allow a helpful reply.",
        body: "Act as my scout. You need web access. " + GS_PRODUCT + " My user notes come with this message. Find 5 places where real people are asking for or comparing this kind of product right now, such as Reddit threads, Discord or forum posts, or curated lists. For each give the link, why it fits, the date of the latest post, and whether the rules allow a helpful reply that mentions my own work. Skip dead threads and anything over a year old. Only real links you opened; mark anything unconfirmed. Do not post, join or message anyone." + GS_SAFE },
      { id: "reply", mod: 4, role: "Drafter", title: "Write three help-first replies", owner: "agent", day: 5, words: 450,
        needs: "your agent. Paste in the five places from the Scout step.",
        what: "Your agent writes three reply drafts for three of those places. Each one answers the person's question first, in a casual voice, and mentions your product at most once, at the end, only if it truly fits.",
        time: "Runs on your agent. About 10 minutes for you to read and edit.",
        done: "Three replies you would be happy to post under your own name.",
        body: "Act as my community writer. " + GS_PRODUCT + " The five places my scout found, and my user notes, come with this message; if missing, ask me. Write 3 reply drafts for 3 of those places. Each first answers what the person asked, with real help, in a casual voice. Mention my product at most once, at the end, only if it truly fits, and say I made it. No hype, no pitch words, no link in the first line. Note each place's rules. I post by hand." + GS_SAFE },
      { id: "post", mod: 4, role: "", title: "Edit and post one or two replies by hand", owner: "me", day: 5, words: 0,
        needs: "your own account where each reply goes.",
        what: "You rewrite the drafts in your own words and post one or two yourself, where the rules allow it. Agents never post for you.",
        time: "About 15 minutes",
        done: "One or two replies are live, posted by you, with their links saved in Notes.",
        body: "Time: about 15 minutes. Read each draft and rewrite it in your own words. Post one or two from your own account, where the rules allow it. Do not post all three on one day. Come back and answer anyone who replies. Save the links in Notes." }
    ].concat(gsFriday(1), gsFriday(2))
  };
  GET_SEEN.steps.forEach((x) => { x.title = "Module " + x.mod + ": " + x.title; x.ctx = x.body + " Done looks like: " + x.done; x.needs_line = "Needs: " + x.needs; });
  STORIES["get-seen"] = GET_SEEN;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function readArrival(search) {
    let p;
    try { p = new URLSearchParams(search || ""); } catch (e) { return null; }
    const id = (p.get("template") || p.get("start") || "").trim().toLowerCase();
    if (id !== "learn-something") return null;
    const course = (p.get("course") || "").trim().toLowerCase();
    const topic = (p.get("topic") || "").trim().slice(0, 80);
    if (course === "grok-university") return { courseId: "grok-university", courseName: "Grok University", unknown: false };
    if (STORIES[course]) return { courseId: course, topic: topic, unknown: false };
    return { courseId: "new", topic: topic, unknown: !!course && course !== "new" && course !== "custom" };
  }

  function blankState(arrival) {
    const a = arrival || { courseId: "new" };
    const grok = a.courseId === "grok-university";
    const story = !!STORIES[a.courseId];
    return {
      courseId: grok ? "grok-university" : story ? a.courseId : "new",
      topic: grok ? "" : String(a.topic || a.courseName || ""),
      what: "",
      site: "",
      hours: 2,
      level: "new",
      own: false,
      sessions: 2,
      firstDate: "",
      groundwork: true,
      shown: 1,
      skipped: {},
      unknown: !!a.unknown
    };
  }

  // "Learn How To Use Titles.xyz" -> goal "Learn to use Titles.xyz". "knit a scarf" -> "Learn to knit a scarf".
  // "French" -> "Learn French". The goal never starts with "Finish" or repeats the word Learn.
  const VERBS = "knit crochet sew cook bake brew draw paint sketch sing play speak write code program build make use run swim ride drive dance fix repair grow garden draft edit design set install start manage invest read trade sell cut carve weld solder photograph film record mix master".split(" ");
  function normalizeTopic(raw) {
    let s = String(raw == null ? "" : raw).replace(/\s+/g, " ").trim();
    s = s.replace(/^(i want to|i would like to|i'd like to|help me)\s+/i, "");
    s = s.replace(/^learn(ing)?\b\s*/i, "").replace(/^how\s+/i, "");
    let verb = false;
    if (/^to\s+/i.test(s)) { s = s.replace(/^to\s+/i, ""); verb = true; }
    s = s.slice(0, 80).trim();
    if (!s) return { core: "", verb: false, goal: "", map: "" };
    const first = s.split(" ")[0].toLowerCase();
    if (!verb && s.split(" ").length > 1 && VERBS.indexOf(first) >= 0) verb = true;
    if (verb) {
      const w = s.split(" ")[0];
      if (/^[A-Z][a-z]*$/.test(w)) s = w.toLowerCase() + s.slice(w.length);
      return { core: s, verb: true, goal: "Learn to " + s, map: "Map out how to " + s };
    }
    return { core: s, verb: false, goal: "Learn " + s, map: "Map out how to learn " + s };
  }

  const HOURS = [{ v: 1, t: "1 hour" }, { v: 2, t: "2 hours" }, { v: 4, t: "4 hours" }];
  const LEVELS = [{ v: "new", t: "Brand new" }, { v: "some", t: "Some experience" }];
  const EXAMPLES = ["Knit a scarf", "Use Titles.xyz", "Speak basic French"];

  // The prompt Copy prompt and the connected agent get. It must fit in a task's details (1000 characters).
  function mapPrompt(st) {
    const tp = normalizeTopic(st.topic);
    const lvl = st.level === "some" ? "I have some experience" : "I am brand new";
    const hrs = Math.max(1, st.hours | 0 || 2);
    const text = "Goal: " + tp.goal + ". " + lvl + ", and I can give it about " + hrs + (hrs === 1 ? " hour" : " hours") + " a week. There is no ready-made course, so map out the path.\n" +
      "1. Find good beginner resources with real links only: a beginner video and a simple pattern for a hobby, or the official docs and a getting-started guide for software. Add a supply or setup list if it needs one.\n" +
      "2. Propose 4 to 8 tiny steps, each one small action of about 3 minutes. If you have ORKr's add_note tool, call it once with this task's goal_id, a one-line summary as text, and tasks. Each task has title (a few words), details (the link and one line on what to do), and for: you (my sessions) or agent (prep or practice you can do). No add_note? Number the steps in your reply, mine first.\n" +
      "3. Do not do my sessions for me. Do not buy anything. Then call report_status with status check and a short summary.";
    return text.slice(0, 1000);
  }

  function addDays(iso, n) {
    const d = new Date(iso + "T12:00:00");
    d.setDate(d.getDate() + n);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  // Local date as YYYY-MM-DD. Used when no first session is picked, so scheduling still gives every session a date.
  function todayIso() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  // The day the first session is scheduled for: the picked first session, or today. With no pick, scheduling after 6 PM local
  // starts tomorrow, so the first lesson is not squeezed into the end of the day.
  function startDate(st, now) {
    if (ISO.test(String((st && st.firstDate) || ""))) return st.firstDate;
    const d = now || new Date();
    const iso = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    return d.getHours() >= 18 ? addDays(iso, 1) : iso;
  }
  function sessionDue(first, index, perWeek) {
    if (!ISO.test(String(first || ""))) first = todayIso();
    const n = Math.max(1, Math.min(7, perWeek | 0));
    return addDays(first, Math.round(index * (7 / n)));
  }

  function fmtDue(iso) {
    if (!ISO.test(iso)) return "";
    const d = new Date(iso + "T12:00:00");
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  }

  function includedCourses(st) {
    if (st.courseId === "grok-university") {
      return GROK_COURSES.filter((c) => !st.skipped[c.id]).map((c) => ({
        id: c.id,
        title: c.title,
        name: c.name,
        note: c.note || "",
        url: c.url,
        owner: "me"
      }));
    }
    return [];
  }

  // Rows in plan order: for each session, its prep task (agent), the session (you), then its practice task (agent).
  // Dates: the session gets its scheduled day. Prep is the day before its session, but never before today. Practice is the day
  // after its session, but before the next session when there is room (otherwise the same day as its session).
  function previewTasks(st, now) {
    const courses = includedCourses(st);
    const per = Math.max(1, Math.min(7, st.sessions | 0));
    const start = startDate(st, now);
    const today = todayIso();
    const sess = courses.map((c, i) => sessionDue(start, i, per));
    const rows = [];
    courses.forEach((c, i) => {
      const due = sess[i];
      if (st.groundwork) {
        let prep = addDays(due, -1);
        if (prep < today) prep = due < today ? due : today;
        rows.push({ kind: "preview", id: c.id + "-preview", title: "Write a one-page preview of " + c.name, name: c.name, url: c.url, owner: "agent", due: prep, session: due, parent: c.id });
      }
      rows.push({ kind: "course", id: c.id, title: c.title, name: c.name, note: c.note, url: c.url, owner: "me", due: due, session: due });
      if (st.groundwork) {
        let prac = addDays(due, 1);
        const next = sess[i + 1];
        if (next && prac >= next) prac = due;
        rows.push({ kind: "practice", id: c.id + "-practice", title: "Set a practice task after " + c.name, name: c.name, url: c.url, owner: "agent", due: prac, session: due, parent: c.id });
      }
    });
    return rows;
  }

  function goalTitle(st) {
    if (st.courseId === "grok-university") return "Finish Grok University";
    return normalizeTopic(st.topic).goal;
  }

  // Details for one preview step, shown in the step sheet when its title is tapped.
  function stepInfo(st, id) {
    if (STORIES[st.courseId]) {
      const r = storyRows(st).find((x) => x.id === id); if (!r) return null;
      const U = storyUi(STORIES[st.courseId]);
      return { step: r.step, title: r.title, what: r.what + " " + r.needs, who: r.owner === "agent" ? (r.role ? "Your agent, in the " + r.role + " role" : "Your agent") + (r.night ? ", overnight" : "") + ". No agent is set yet, so you set one after you add the plan. It drafts or researches only." : "You.", when: (U.groups ? r.dayLabel + ", due " : "Due ") + fmtDue(r.due) + ". " + String(r.time).replace(/\.$/, "") + ". " + U.doneLabel + ": " + r.checkpoint, url: "", name: "" };
    }
    if (id === "map") {
      const tp = normalizeTopic(st.topic);
      if (!tp.goal) return null;
      return { step: 1, title: tp.map, what: "Your agent finds beginner lessons and a supply or setup list, then suggests tiny steps of about 3 minutes for this goal. You choose which ones to add.", who: "Agent, not set yet. You set an agent after you create the plan.", when: "First, as soon as the plan is created.", url: "", name: "" };
    }
    const rows = numbered(previewTasks(st));
    const r = rows.find((x) => x.id === id);
    if (!r) return null;
    const course = rows.find((x) => x.kind === "course" && x.id === (r.parent || r.id));
    const date = r.due ? fmtDue(r.due) : "";
    let what, who, when;
    if (r.kind === "course") {
      what = "You take this course at Grok University and earn any badge yourself." + (r.note ? " It is the " + r.note + "." : "");
      who = "You.";
      when = "Scheduled for " + date + ".";
    } else if (r.kind === "preview") {
      what = "Your agent writes a one-page preview of " + r.name + ": what it is for, the main ideas to watch for, and one question to keep in mind. It does not take the course for you.";
      who = "Your agent. No agent is set yet, so you set one after you schedule.";
      when = "Before you start " + r.name + ", on or before " + date + ".";
    } else {
      what = "Your agent suggests one short practice task that uses what you learned in " + r.name + " on something in your own work.";
      who = "Your agent. No agent is set yet, so you set one after you schedule.";
      when = "After you finish " + r.name + ", around " + date + ".";
    }
    return { step: r.step, title: r.title, what, who, when, url: course && /^https:\/\/learn\.grok\.com\//.test(course.url) ? course.url : "", name: r.name };
  }

  function contextFor(row) {
    const bits = [];
    if (row.url) bits.push("Official page: " + row.url);
    if (row.kind === "preview") bits.push(PREVIEW_PROMPT);
    if (row.kind === "practice") bits.push(PRACTICE_PROMPT);
    if (row.kind === "course") bits.push("You take this course and earn any badge yourself.");
    return bits.join("\n\n");
  }

  // Before anything is added, nothing can be checked, so the preview shows step numbers in one left column, not check circles.
  function stepNum(n) {
    return `<span class="sx-lt-num" aria-hidden="true">${n}</span>`;
  }

  // The "Learn something" card moved to the top of the Learn stories page (orkr.app/learn/). Plan shows tasks only, so this
  // returns nothing. simple-ui.js still calls it, and the Learn flows below are reached from the Learn page links.
  function entryHtml() { return ""; }

  // Spoon fed: the first view shows the goal, the first session, and its prep task. "Open more" reveals
  // the next session at a time. "Show the whole plan" opens everything. Nothing here changes what gets added.
  // Step numbers run 1, 2, 3 across every step in plan order (prep, session, practice), including steps hidden behind Open more.
  function numbered(rows) {
    let n = 0;
    sessionGroups(rows).forEach((g) => { g.prep.concat([g.course], g.after).forEach((r) => { r.step = ++n; }); });
    return rows;
  }
  function sessionGroups(rows) {
    const out = [], pending = [];
    rows.forEach((r) => {
      if (r.kind === "course") out.push({ course: r, prep: pending.splice(0), after: [] });
      else if (r.kind === "preview") pending.push(r);
      else if (out.length) out[out.length - 1].after.push(r);
    });
    return out;
  }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function summaryLine(st, groups) {
    const agentN = groups.reduce((n, g) => n + g.prep.length + g.after.length, 0);
    const sess = plural(groups.length, "session", "sessions");
    return st.groundwork ? sess + " for you + " + plural(agentN, "prep and practice task", "prep and practice tasks") + " for agents" : sess + " for you. No agent tasks.";
  }
  function rowHtml(r, grok) {
    const due = r.due ? `<span class="sx-lt-due">Due ${esc(fmtDue(r.due))}</span>` : "";
    const who = r.owner === "agent" ? "Agent, not set yet" : "You";
    const note = r.note ? " · " + esc(r.note) : "";
    const when = r.kind === "preview" ? " · before you start" : r.kind === "practice" ? " · after you finish" : "";
    const skip = r.kind === "course" && grok
      ? `<button type="button" class="sx-link sx-lt-skip" data-sx="learn-skip" data-id="${esc(r.id)}" aria-label="Skip ${esc(r.name)}">Skip course</button>`
      : "";
    const open = r.url && /^https:\/\/learn\.grok\.com\//.test(r.url)
      ? `<a class="sx-link sx-lt-open" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(r.name)} on Grok University (new tab)">Open course</a>`
      : "";
    return `<div class="sx-lt-task">
        ${stepNum(r.step || 1)}
        <div class="sx-lt-task-b">
          <h3><button type="button" class="sx-lt-title" data-sx="learn-info" data-id="${esc(r.id)}" aria-haspopup="dialog" aria-label="Step ${r.step || 1}: ${esc(r.title)}. Open details">${esc(r.title)}</button></h3>
          <div class="sx-lt-meta"><span>${who}${note}${when}</span>${r.kind === "course" ? open : ""}</div>
        </div>
        ${skip}
      </div>`;
  }
  function planListHtml(st, grok) {
    const rows = previewTasks(st);
    numbered(rows);
    const groups = sessionGroups(rows);
    if (!groups.length) return { html: "", groups };
    const total = groups.length;
    const maxShown = total + 1; // one extra step reveals the first session's practice task when there is only one session
    const shown = Math.max(1, Math.min(maxShown, st.shown | 0 || 1));
    const first = shown === 1;
    const vis = Math.min(total, shown);
    const out = [];
    groups.slice(0, vis).forEach((g) => {
      g.prep.forEach((x) => out.push(rowHtml(x, grok)));
      out.push(rowHtml(g.course, grok));
      if (!first) g.after.forEach((x) => out.push(rowHtml(x, grok)));
    });
    const hiddenSess = total - vis;
    const hiddenAgent = groups.slice(vis).reduce((n, g) => n + g.prep.length + g.after.length, 0) + (first ? groups[0].after.length : 0);
    const left = [hiddenSess ? plural(hiddenSess, "more session", "more sessions") : "", hiddenAgent ? plural(hiddenAgent, "more agent task", "more agent tasks") : ""].filter(Boolean).join(" and ");
    const canCollapse = total > 1 || groups[0].after.length > 0;
    let acts = "";
    if (!left) {
      acts = canCollapse ? `<div class="sx-lt-more"><button type="button" class="sx-btn sx-ghost sx-lt-more-btn" data-sx="learn-reveal" data-k="less" aria-controls="sx-lt-list" aria-expanded="true">Show less<span class="sx-lt-chev is-up" aria-hidden="true"></span></button></div>` : "";
    } else {
      acts = `<p class="sx-note sx-lt-left" id="sx-lt-left">Next: ${left}</p>
        <div class="sx-lt-more sx-acts-row">
          <button type="button" class="sx-btn sx-ghost sx-lt-more-btn" data-sx="learn-reveal" data-k="more" aria-controls="sx-lt-list" aria-expanded="false" aria-describedby="sx-lt-left">${hiddenSess ? "Open more" : "Open the rest"}<span class="sx-lt-chev" aria-hidden="true"></span></button>
          <button type="button" class="sx-btn sx-ghost sx-lt-more-btn" data-sx="learn-reveal" data-k="all" aria-controls="sx-lt-list" aria-expanded="false">Go faster<span class="sx-lt-go-sub">See the whole plan</span></button>
        </div>`;
    }
    return { html: `<div id="sx-lt-list" class="sx-lt-list">${out.join("")}</div>${acts}`, groups, maxShown };
  }

  function grokScreenHtml(st) {
    const grok = true;
    const plan = planListHtml(st, grok);
    const list = plan.html;
    const groups = plan.groups;
    const goal = goalTitle(st);
    const agentToggle = st.groundwork
      ? `<button type="button" class="sx-link sx-lt-agent-off" data-sx="learn-groundwork-set" data-on="0">Skip agent tasks</button>`
      : `<button type="button" class="sx-link sx-lt-agent-off" data-sx="learn-groundwork-set" data-on="1">Add agent prep and practice back</button>`;
    const summary = groups.length
      ? `<div class="sx-lt-sum"><p class="sx-lab">Your goal</p><h2 class="sx-lt-goal">${esc(goal || "Finish your course")}</h2><p class="sx-lt-count">${esc(summaryLine(st, groups))}</p>${agentToggle}</div>`
      : "";

    const skipped = grok ? GROK_COURSES.filter((c) => st.skipped[c.id]) : [];
    const skippedHtml = skipped.length
      ? `<p class="sx-note sx-lt-skipped">Skipped: ${skipped.map((c) => `<button type="button" class="sx-link" data-sx="learn-unskip" data-id="${esc(c.id)}">${esc(c.name)}</button>`).join(", ")}. Tap a name to put it back.</p>`
      : "";

    const unknown = st.unknown
      ? `<p class="sx-note" role="status">That option was not found, so here is Grok University.</p>`
      : "";

    const courseValue = grok ? "Grok University" : String(st.courseName || "");
    const listLabel = "Start here";
    const sess = groups.map((g) => g.course.due).filter(Boolean);
    const tmrD = new Date(); tmrD.setDate(tmrD.getDate() + 1);
    const tmrIso = tmrD.getFullYear() + "-" + String(tmrD.getMonth() + 1).padStart(2, "0") + "-" + String(tmrD.getDate()).padStart(2, "0");
    const startWord = (iso) => iso === todayIso() ? "today" : iso === tmrIso ? "tomorrow" : fmtDue(iso);
    const perWk = Math.max(1, Math.min(7, st.sessions | 0));
    const schedLine = sess.length
      ? `<p class="sx-note sx-lt-sched" id="sx-lt-sched">${sess.length === 1 ? "Your lesson is scheduled for " + esc(startWord(sess[0])) : "Scheduled: " + sess.length + " lessons, starting " + esc(startWord(sess[0])) + ", last on " + esc(fmtDue(sess[sess.length - 1]))}, ${perWk} a week.</p>`
      : "";
    const sourceNote = grok
      ? `<p class="sx-note">From the official catalog at learn.grok.com. You can skip a course or add more later.</p>`
      : `<p class="sx-note">Four short sessions to start. You can add more later. Due dates stay optional.</p>`;

    return `<div class="sx-lt">
      <div class="sx-subhead"><button type="button" class="sx-back" data-sx="learn-back">${backIcon()}<span>Plan</span></button></div>
      <h1 class="sx-h1">Learn something</h1>
      ${modeToggle(true)}
      ${unknown}
      <section class="sx-card sx-lt-plan">
        ${summary}
        <p class="sx-lab sx-lt-listlab">${listLabel}</p>
        ${list || `<p class="sx-empty">No courses in this list. Put a skipped course back.</p>`}
        ${skippedHtml}
      </section>
      ${st.error ? `<p class="sx-lt-err" role="alert">${esc(st.error)}</p>` : ""}
      <button type="button" class="sx-btn sx-primary" data-sx="learn-add">Schedule my lessons</button>
      <section class="sx-card">
        <label class="sx-lab" for="sx-lt-course">Course list</label>
        <input id="sx-lt-course" class="sx-lt-input" name="course" maxlength="80" autocomplete="off" value="${esc(courseValue)}" readonly>
        ${sourceNote}
      </section>
      <section class="sx-card">
        <div class="sx-lt-row">
          <div>
            <p class="sx-lab">Sessions a week</p>
            <p class="sx-note">About 40 minutes each</p>
          </div>
          <div class="sx-lt-step" role="group" aria-label="Sessions a week">
            <button type="button" class="sx-lt-step-btn" data-sx="learn-sessions" data-d="-1" aria-label="Fewer sessions a week">−</button>
            <b aria-live="polite">${Math.max(1, Math.min(7, st.sessions | 0))}</b>
            <button type="button" class="sx-lt-step-btn" data-sx="learn-sessions" data-d="1" aria-label="More sessions a week">+</button>
          </div>
        </div>
        <label class="sx-lab" for="sx-lt-first">First session (optional)</label>
        <input id="sx-lt-first" class="sx-lt-input" type="date" name="first" value="${esc(st.firstDate || "")}">
        ${schedLine}
        <p class="sx-note">Leave this empty to start today, or tomorrow if it is after 6 PM. Schedule my lessons gives every session a date at this weekly pace, and you can change or clear any date later.</p>
      </section>
      <p class="sx-note sx-lt-foot">You take the course and earn any badge yourself. An agent only prepares a preview and a practice task for each session. ORKr assigns and records. It does not do the work. ORKr is independent and is not part of Grok, xAI, or SpaceX.</p>
    </div>`;
  }

  function modeToggle(grok) {
    return `<div class="sx-lt-mode" role="group" aria-label="How do you want to start?">
      <button type="button" class="sx-lt-mode-b${grok ? "" : " is-on"}" data-sx="learn-course" data-course="new" aria-pressed="${!grok}">Learn something new</button>
      <button type="button" class="sx-lt-mode-b${grok ? " is-on" : ""}" data-sx="learn-course" data-course="grok-university" aria-pressed="${grok}">Try Grok University Class</button>
    </div>`;
  }

  function newPreviewHtml(st) {
    const tp = normalizeTopic(st.topic);
    if (!tp.goal) {
      return `<section class="sx-card sx-lt-plan sx-lt-prev"><p class="sx-lab">Your goal</p><p class="sx-lt-goal sx-lt-goal-empty">Type what you want to learn and your goal shows here.</p></section>`;
    }
    const first = st.own
      ? `<p class="sx-lt-count">No agent task. You will add your own steps.</p>`
      : `<p class="sx-lab sx-lt-listlab">First task</p>
        <div class="sx-lt-task">${stepNum(1)}<div class="sx-lt-task-b"><h3><button type="button" class="sx-lt-title" data-sx="learn-info" data-id="map" aria-haspopup="dialog" aria-label="Step 1: ${esc(tp.map)}. Open details">${esc(tp.map)}</button></h3><div class="sx-lt-meta"><span>Agent, not set yet</span></div></div></div>
        <p class="sx-note">Set an agent and it finds beginner lessons, then suggests the steps here. Nothing is added until you say yes.</p>`;
    return `<section class="sx-card sx-lt-plan sx-lt-prev"><p class="sx-lab">Your goal</p><h2 class="sx-lt-goal">${esc(tp.goal)}</h2>${first}</section>`;
  }

  function newScreenHtml(st) {
    const chips = (list, key, cur) => list.map((o) => `<button type="button" class="sx-lt-chip${String(cur) === String(o.v) ? " is-on" : ""}" data-sx="learn-opt" data-k="${key}" data-v="${esc(o.v)}" aria-pressed="${String(cur) === String(o.v)}">${esc(o.t)}</button>`).join("");
    const unknown = st.unknown ? `<p class="sx-note" role="status">That option was not found, so you can name what you want to learn here.</p>` : "";
    return `<div class="sx-lt sx-lt-new">
      <div class="sx-subhead"><button type="button" class="sx-back" data-sx="learn-back">${backIcon()}<span>Plan</span></button></div>
      <h1 class="sx-h1">Learn something</h1>
      ${modeToggle(false)}
      <p class="sx-lead">Name what you want to learn. Your agent finds beginner lessons and splits them into tiny steps of about 3 minutes. You choose which ones to add.</p>
      ${unknown}
      <section class="sx-card">
        <label class="sx-lab" for="sx-lt-topic">What do you want to learn?</label>
        <input id="sx-lt-topic" class="sx-lt-input" name="topic" maxlength="80" autocomplete="off" enterkeyhint="done" placeholder="For example: knit a scarf" value="${esc(st.topic || "")}">
        <div class="sx-lt-chips" aria-label="Examples">${EXAMPLES.map((x) => `<button type="button" class="sx-lt-chip" data-sx="learn-example" data-v="${esc(x)}">${esc(x)}</button>`).join("")}</div>
        <p class="sx-lab sx-lt-optlab">About how much time a week? <span class="sx-opt">Optional</span></p>
        <div class="sx-lt-chips" role="group" aria-label="Time a week">${chips(HOURS, "hours", st.hours)}</div>
        <p class="sx-lab sx-lt-optlab">Where are you starting? <span class="sx-opt">Optional</span></p>
        <div class="sx-lt-chips" role="group" aria-label="Where you are starting">${chips(LEVELS, "level", st.level)}</div>
        <p class="sx-note">Your agent uses this to size the steps. You can change any of them later.</p>
      </section>
      ${newPreviewHtml(st)}
      ${st.error ? `<p class="sx-lt-err" role="alert">${esc(st.error)}</p>` : ""}
      <button type="button" class="sx-btn sx-primary" data-sx="learn-add">Create my plan</button>
      <button type="button" class="sx-link sx-lt-own" data-sx="learn-own" aria-pressed="${!!st.own}">${st.own ? "Add an agent task after all" : "Plan it myself instead"}</button>
      <section class="sx-card sx-lt-next">
        <h2>What happens next</h2>
        <ol class="sx-lt-steps">
          <li>You set your agent, or copy the prompt into any AI tool.</li>
          <li>It finds beginner lessons and a supply or setup list, then suggests the steps. Some are for you. Some are prep or practice for your agents.</li>
          <li>You add the steps you want. Nothing lands on your plan without your yes.</li>
        </ol>
      </section>
      <p class="sx-note sx-lt-foot">ORKr assigns and records. It does not do the work or pick the lessons for you. ORKr is independent and is not part of Grok, xAI, or SpaceX.</p>
    </div>`;
  }


  // ---- Story step lists (Learn stories). Rows: one per step, each with a due day counted from the start day.
  // Strings that are not set on a story's ui object fall back to the Roblox story's, so that story reads exactly as before.
  const STORY_UI = {
    title: "Make a Roblox game",
    nameMax: 80,
    lead: "Add seven steps to your plan. Your agent does the research and writes the prompts overnight. You sign up for Build, paste the prompts, and send the game to friends yourself.",
    nameLabel: "What is your game idea?",
    namePlaceholder: "For example: a fishing game",
    emptyGoal: "Type your game idea and your goal shows here.",
    listLabel: "Your seven steps",
    addLabel: "Add these 7 steps",
    error: "Type your game idea, like a cozy fishing game on a lake.",
    doneLabel: "Checkpoint",
    next: [
      "The steps land on your plan under one goal. Nothing is sent, posted, or bought.",
      "On steps 2, 3 and 6, tap Set an agent, or Copy prompt and paste it into any AI tool.",
      "You do steps 1, 4, 5 and 7. An agent cannot run Roblox Build or post for you."
    ],
    foot: "Build is for accounts aged 9 or older with a finished age check. It is rolling out in the US, so you may not see it yet. ORKr assigns and records. It does not do the work. ORKr is independent and is not part of Roblox, Grok, xAI, or SpaceX.",
    noOther: false
  };
  function storyOf(st) { return STORIES[st && st.courseId] || null; }
  function storyUi(S) { return Object.assign({}, STORY_UI, (S && S.ui) || {}); }
  const oneLine = (v, max) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max);
  function storyIdea(st) { const S = storyOf(st); return oneLine(st && st.topic, storyUi(S).nameMax); }
  function storyWhat(st) { const S = storyOf(st); return oneLine(st && st.what, storyUi(S).whatMax || 0); }
  function storySite(st) { const S = storyOf(st); return oneLine(st && st.site, storyUi(S).siteMax || 0); }
  function storyGoal(st) {
    const S = storyOf(st); if (!S) return "";
    const idea = storyIdea(st);
    if (S.goal_tpl) return idea ? S.goal_tpl.replace("{idea}", () => idea) : "";
    return idea ? S.goal + ": " + idea : S.goal;
  }
  // The Friday on or after a date (a weekly check lands on a Friday).
  function onOrAfterFriday(iso) {
    const d = new Date(iso + "T12:00:00");
    return addDays(iso, (5 - d.getDay() + 7) % 7);
  }
  function storyRows(st, now) {
    const S = storyOf(st); if (!S) return [];
    const idea = storyIdea(st) || "my game idea";
    const what = storyWhat(st) || "not given, ask me";
    const site = storySite(st) || "not given";
    const start = startDate(st, now);
    const vals = { idea: idea, what: what, site: site };
    const sub = (t) => t.replace(/\{(idea|what|site)\}/g, (m, k) => vals[k]);
    return S.steps.map((x, i) => {
      const day = x.day | 0, due = x.fri ? onOrAfterFriday(addDays(start, day)) : addDays(start, day);
      return { id: x.id, step: i + 1, title: x.title, owner: x.owner === "agent" ? "agent" : "me", night: !!x.night, due: due, words: x.words | 0, role: x.role || "",
        dayLabel: x.fri ? "Friday" : "Day " + (day + 1),
        context: sub(x.ctx).slice(0, 1000), needs: x.needs_line, what: x.what, time: x.time, checkpoint: x.done || x.checkpoint };
    });
  }
  function storyRowHtml(r) {
    const who = r.owner === "agent" ? (r.role ? r.role + " agent" : "Agent") + ", not set yet" + (r.night ? " · overnight" : "") : "You";
    return `<div class="sx-lt-task">
        ${stepNum(r.step)}
        <div class="sx-lt-task-b">
          <h3><button type="button" class="sx-lt-title" data-sx="learn-info" data-id="${esc(r.id)}" aria-haspopup="dialog" aria-label="Step ${r.step}: ${esc(r.title)}. Open details">${esc(r.title)}</button></h3>
          <div class="sx-lt-meta"><span>${who}</span><span class="sx-lt-due">Due ${esc(fmtDue(r.due))}</span></div>
        </div>
      </div>`;
  }
  function storyListHtml(U, rows) {
    if (!U.groups) return rows.map(storyRowHtml).join("");
    return rows.map((r, i) => {
      const g = U.groups.find((x) => x.from === i);
      return (g ? `<p class="sx-lab sx-lt-grp">${esc(g.label)}</p>` : "") + storyRowHtml(r);
    }).join("");
  }
  function agentStepList(rows) {
    const n = rows.filter((r) => r.owner === "agent").map((r) => r.step);
    return n.length > 1 ? n.slice(0, -1).join(", ") + " and " + n[n.length - 1] : n.join("");
  }
  function storyFieldsHtml(st, U) {
    if (!U.whatLabel) return "";
    return `<label class="sx-lab sx-lt-optlab" for="sx-lt-what">${esc(U.whatLabel)} <span class="sx-opt">Optional</span></label>
        <input id="sx-lt-what" class="sx-lt-input" name="what" maxlength="${U.whatMax}" autocomplete="off" enterkeyhint="next" placeholder="${esc(U.whatPlaceholder)}" value="${esc(st.what || "")}">
        <label class="sx-lab sx-lt-optlab" for="sx-lt-site">${esc(U.siteLabel)} <span class="sx-opt">Optional</span></label>
        <input id="sx-lt-site" class="sx-lt-input" name="site" maxlength="${U.siteMax}" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="done" placeholder="${esc(U.sitePlaceholder)}" value="${esc(st.site || "")}">
        <p class="sx-note">${esc(U.fieldNote)}</p>`;
  }
  function storyChipsHtml(S, U) {
    const ex = S.examples.map((x) => typeof x === "string" ? { name: x } : x);
    return (U.examplesNote ? `<p class="sx-note sx-lt-exnote">${esc(U.examplesNote)}</p>` : "") + `<div class="sx-lt-chips" aria-label="${esc(U.examplesLabel || "Examples")}">${ex.map((x) => `<button type="button" class="sx-lt-chip" data-sx="learn-example" data-v="${esc(x.name)}"${x.what != null ? ` data-what="${esc(x.what)}" data-site="${esc(x.site || "")}"` : ""}>${esc(x.name)}</button>`).join("")}</div>`;
  }
  function storyScreenHtml(st) {
    const S = storyOf(st), U = storyUi(S), rows = storyRows(st), n = rows.length;
    const idea = storyIdea(st), goal = storyGoal(st);
    const mine = rows.filter((r) => r.owner === "me").length, ag = rows.length - mine;
    const unknown = st.unknown ? `<p class="sx-note" role="status">That option was not found.</p>` : "";
    const summary = idea
      ? `<p class="sx-lab">Your goal</p><h2 class="sx-lt-goal">${esc(goal)}</h2><p class="sx-lt-count">${plural(mine, "step", "steps")} for you + ${plural(ag, "step", "steps")} for your agents</p>`
      : `<p class="sx-lab">Your goal</p><p class="sx-lt-goal sx-lt-goal-empty">${esc(U.emptyGoal)}</p>`;
    const fill = (t) => t.split("{n}").join(String(n)).split("{agents}").join(agentStepList(rows));
    return `<div class="sx-lt sx-lt-story">
      <div class="sx-subhead"><button type="button" class="sx-back" data-sx="learn-back">${backIcon()}<span>Plan</span></button></div>
      ${U.eyebrow ? `<p class="sx-lab sx-lt-eyebrow">${esc(U.eyebrow)}</p>` : ""}
      <h1 class="sx-h1">${esc(U.title)}</h1>
      <p class="sx-lead">${esc(fill(U.lead))}</p>
      ${unknown}
      <section class="sx-card">
        ${U.step0 ? `<h2 class="sx-lt-step0">${esc(U.step0)}</h2>` : ""}
        <label class="sx-lab" for="sx-lt-topic">${esc(U.nameLabel)}</label>
        <input id="sx-lt-topic" class="sx-lt-input" name="topic" maxlength="${U.nameMax}" autocomplete="off" enterkeyhint="${U.whatLabel ? "next" : "done"}" placeholder="${esc(U.namePlaceholder)}" value="${esc(st.topic || "")}">
        ${storyChipsHtml(S, U)}
        ${storyFieldsHtml(st, U)}
        <label class="sx-lab sx-lt-optlab" for="sx-lt-first">First day <span class="sx-opt">Optional</span></label>
        <input id="sx-lt-first" class="sx-lt-input" type="date" name="first" value="${esc(st.firstDate || "")}">
        <p class="sx-note">Leave this empty to start today, or tomorrow if it is after 6 PM. Every step gets a due day, and you can change any of them later.</p>
        ${U.setup ? `<ul class="sx-lt-setup">${U.setup.map((x) => `<li><span class="sx-lt-sk">${esc(x[0])}:</span> ${esc(x[1])}</li>`).join("")}</ul>` : ""}
      </section>
      <section class="sx-card sx-lt-plan">
        ${summary}
        <p class="sx-lab sx-lt-listlab">${esc(fill(U.listLabel))}</p>
        <div id="sx-lt-list" class="sx-lt-list">${storyListHtml(U, rows)}</div>
      </section>
      ${st.error ? `<p class="sx-lt-err" role="alert">${esc(st.error)}</p>` : ""}
      <button type="button" class="sx-btn sx-primary" data-sx="learn-add">${esc(fill(U.addLabel))}</button>
      <section class="sx-card sx-lt-next">
        <h2>What happens next</h2>
        <ol class="sx-lt-steps">
          ${U.next.map((t) => `<li>${esc(fill(t))}</li>`).join("\n          ")}
        </ol>
      </section>
      ${U.noOther ? "" : `<button type="button" class="sx-link sx-lt-own" data-sx="learn-course" data-course="new">Learn something else instead</button>`}
      <p class="sx-note sx-lt-foot">${esc(U.foot)}</p>
    </div>`;
  }

  function screenHtml(st) { return st.courseId === "grok-university" ? grokScreenHtml(st) : STORIES[st.courseId] ? storyScreenHtml(st) : newScreenHtml(st); }

  function backIcon() {
    return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>`;
  }

  const api = {
    GROK_COURSES,
    readArrival,
    blankState,
    sessionDue,
    previewTasks,
    startDate,
    stepInfo,
    goalTitle,
    STORIES,
    storyRows,
    storyGoal,
    storyIdea,
    storyWhat,
    storySite,
    storyUi,
    contextFor,
    entryHtml,
    screenHtml,
    normalizeTopic,
    mapPrompt,
    ISO
  };
  root.OrkrLearnTemplate = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
