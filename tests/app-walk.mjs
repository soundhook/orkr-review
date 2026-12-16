// Walk the steps the Mon Dec 14 story (learn a skill in 30 days with an AI agent and a plan) describes, as a first-time user,
// on localhost (iPhone UA, 390 wide). Two real inputs: "sketch people" (self-learner, agent path) and "edit HTML and CSS"
// (moonlighter, Copy prompt + Paste the result path). Agent side is a real local OAuth connect + MCP calls. LOCAL ONLY, fake keys.
import { launch, ctxFor, watch, connectAgent } from "./brief-lib.mjs";
const BASE = process.env.BASE || "http://127.0.0.1:21914"; if (!BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const ENG = process.env.ENG || "chromium", SCH = process.env.SCH || "light";
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
const b = await launch(ENG); const ctx = await ctxFor(b, ENG, "phone", SCH, BASE); const p = await ctx.newPage(); const errs = watch(p);
p.setDefaultTimeout(8000); const SH = (n) => `../screenshots/walk-${ENG}-${SCH}-${n}.png`;
const sleep = (ms) => p.waitForTimeout(ms); const txt = () => p.evaluate(() => (document.querySelector("#sx") || document.body).innerText);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await sleep(1600); };
const tab = async (n) => { const t = p.locator("[role=tab]", { hasText: new RegExp("^" + n + "$") }).first(); if (await t.count()) { await t.click(); await sleep(600); } };
const plan = async (n = "Today") => { await p.goto(`${BASE}/?view=plan`, { waitUntil: "load" }); await sleep(1200); await tab(n); };
const tryit = async (n, f) => { try { await f(); } catch (e) { ok(false, n + " threw " + e.message.split("\n").slice(0, 3).join(" | ")); await p.screenshot({ path: SH("zz-fail-" + n.replace(/\W+/g, "-")) }).catch(() => {}); } };
const st = () => p.evaluate(() => JSON.parse(localStorage.getItem("orkr.ritual.v1") || "{}"));
const learnGoal = async (topic) => (await st()).goals.find((g) => g.learn && g.learn.topic && g.text.toLowerCase().includes(topic));
const card = (text) => p.locator(".sx-task").filter({ has: p.locator(".sx-ttl", { hasText: text }) }).first();
const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
// step 2: the Learn page links to Learn something
await p.goto(`${BASE}/learn/`, { waitUntil: "load" }); await sleep(500);
ok(await p.locator('a[href="../?template=learn-something"]', { hasText: /Learn something new/ }).count() > 0, "step 2: the Learn page has Learn something new");
await p.goto(`${BASE}/?template=learn-something`, { waitUntil: "load" }); await sleep(1200);
let t = await txt();
ok(/What do you want to learn\?/.test(t) && /About how much time a week\?/.test(t) && /Where are you starting\?/.test(t) && /Brand new/.test(t) && /Some experience/.test(t) && /Create my plan/.test(t) && /Plan it myself instead/.test(t), "step 2: template has What do you want to learn?, About how much time a week?, Where are you starting? (Brand new / Some experience), Create my plan, Plan it myself instead");
ok(await p.locator('[data-sx=learn-course][aria-pressed=true]', { hasText: /^Learn something new$/ }).count() === 1, "step 2: Learn something new is picked by default");
await p.screenshot({ path: SH("1-template") });
// step 2, input 1: sketch people
await tryit("step 2 create", async () => {
  await p.fill("#sx-lt-topic", "sketch people"); await p.locator("[data-sx=learn-opt]", { hasText: "2 hours" }).click(); await p.locator("[data-sx=learn-opt]", { hasText: "Brand new" }).click(); await sleep(300);
  await p.locator("[data-sx=learn-add]").click(); await p.locator("[data-sx=learn-add]").click({ timeout: 800 }).catch(() => {}); await sleep(1500);
});
let g = await learnGoal("sketch people"); t = await txt();
ok(g && g.text === "Learn to sketch people" && g.done_when === "I can do it myself" && g.subtasks.length === 1 && g.subtasks[0].text === "Map out how to sketch people", "step 2: one goal Learn to sketch people, Done when I can do it myself, first task Map out how to sketch people | " + (g && g.text));
ok((await st()).goals.filter((x) => x.learn).length === 1, "step 2: a double tap on Create my plan makes one goal, not two");
ok(/Done when: I can do it myself/.test(t) && /Set an agent/.test(t) && /Copy prompt/.test(t), "step 2/3: the goal shows Done when, Set an agent, Copy prompt");
// step 2: Done when (optional) -> finish line
const FL = "On day 30, I can sketch a person from a photo in 15 minutes";
await tryit("step 2 done when", async () => {
  await p.locator("[data-sx=goal-sheet]", { hasText: "Learn to sketch people" }).first().click(); await sleep(700);
  t = await txt(); ok(/Goal name/.test(t) && /Done when \(optional\)/.test(t) && /Save/.test(t), "step 2: tapping the goal name opens Goal name, Done when (optional), Save");
  const dw = p.locator("input:visible, textarea:visible").filter({ hasNot: p.locator("xx") }); const ids = await p.evaluate(() => [...document.querySelectorAll("input,textarea")].filter((e) => e.offsetParent).map((e) => e.id + "|" + e.value));
  const dwId = ids.find((x) => x.endsWith("|I can do it myself")); ok(!!dwId, "step 2: Done when shows I can do it myself | " + ids.join(","));
  await p.fill("#" + dwId.split("|")[0], FL); await p.locator("button:visible", { hasText: /^Save$/ }).first().click(); await sleep(900);
  await plan("Goals"); t = await txt(); ok(t.includes("Done when: " + FL), "step 2: the goal shows the new finish line");
});
await p.screenshot({ path: SH("2-goal") });
// step 3: Set an agent > Connect Grok, connect, then pick Grok
let ag;
await tryit("step 3 connect", async () => {
  await plan("Goals"); await p.locator("button:visible", { hasText: /^Set an agent$/ }).first().click(); await sleep(700);
  t = await txt(); ok(/Connect Grok/.test(t) && /Connect Claude/.test(t) && /Another app/.test(t), "step 3: Set an agent offers Connect Grok, Connect Claude, Another app right there");
  await p.locator("button:visible", { hasText: /^Connect Grok$/ }).first().click(); await sleep(1200);
  ag = await connectAgent(ctx, BASE, "grok"); ok(ag.got, "step 3: Grok connected (local OAuth Approve)"); await back();
  await p.goto(`${BASE}/?view=agents`, { waitUntil: "load" }); await sleep(900); t = await txt(); ok(/Can take tasks/.test(t), "step 3: Agents shows the Can take tasks switch");
  await p.screenshot({ path: SH("3-agents") });
  await plan("Goals"); await p.locator("button:visible", { hasText: /^Set an agent$/ }).first().click(); await sleep(700);
  await p.locator(".sx-pick-row:visible", { hasText: /Grok/ }).first().click(); await sleep(1000);
  t = await txt(); ok(/Waiting for Grok/.test(t), "step 3: the goal says Waiting for Grok");
});
let gid;
await tryit("step 3 agent maps", async () => {
  const nx = await ag.mcp("get_next_task"); gid = nx.goal_id; ok(nx.text === "Map out how to sketch people" && /beginner/.test(nx.context || ""), "step 3: through the connector Grok gets Map out how to sketch people with the lesson-finding prompt");
  await ag.mcp("report_status", { task_id: nx.task_id, goal_id: gid, status: "working" });
  const r = await ag.mcp("add_note", { goal_id: gid, text: "Week 1: one short session a day after a free beginner video.", tasks: [
    { title: "Optional extra video on shading", details: "Only if you have time.", for: "you", when: d(0) },
    { title: "Watch the face proportions video", details: "https://www.youtube.com/ Watch the first 15 minutes.", for: "you", when: d(0) },
    { title: "Pick 3 face photos for tomorrow", details: "Free photos with a clear face.", for: "agent", when: d(0) },
    { title: "Draw 10 ovals with guide lines", details: "20 minutes, soft pencil.", for: "you", when: d(1) },
    { title: "Sketch one face from a photo", details: "15 minutes, then compare.", for: "you", when: d(2) },
    { title: "Sketch two faces, 10 minutes each", details: "Use the photos.", for: "you", when: d(3) } ] });
  ok(r.ok && r.tasks === 6, "step 3: add_note plan with 6 dated steps accepted | " + JSON.stringify(r).slice(0, 120));
  await ag.mcp("report_status", { task_id: nx.task_id, goal_id: gid, status: "check", result: "Found a free beginner video on face proportions and a supply list: soft pencil, eraser, sketchbook. Suggested 5 steps for week 1." });
  await back(); await plan("Goals"); t = await txt();
  ok(/Your agent suggested these steps/.test(t) && /Add this step/.test(t) && /Skip/.test(t) && /Add all 6 steps/.test(t) && /Nothing is on your plan until you add it/.test(t), "step 3: the goal shows Your agent suggested these steps with Add this step, Skip, Add all, nothing on the plan until added");
  await p.screenshot({ path: SH("4-suggested") });
  const s1 = await p.locator(".sx-ls-step.is-first h4").first().innerText(); ok(s1 === "Optional extra video on shading", "step 3: first suggested step shown | " + s1);
  await p.locator("[data-sx=learn-step-skip]").first().click(); await sleep(900);
  await p.reload({ waitUntil: "load" }); await sleep(1300); await tab("Goals");
  const allb = await p.locator("[data-sx=learn-steps-all]:visible").first().innerText().catch(() => "none"); ok(allb === "Add all 5 steps", "step 3: after Skip and a reload, the other 5 steps still wait | " + allb);
  await p.locator("[data-sx=learn-steps-all]").first().click(); await p.locator("[data-sx=learn-steps-all]").first().click({ timeout: 600 }).catch(() => {}); await sleep(1500);
  g = await learnGoal("sketch people"); const titles = g.subtasks.map((x) => x.text);
  ok(titles.filter((x) => x === "Watch the face proportions video").length === 1 && titles.length === 6 && !titles.includes("Optional extra video on shading"), "step 3: Skip then Add all (double tap): the 5 kept steps each once, the skipped one not added | " + titles.join(", "));
  const ag3 = g.subtasks.find((x) => x.text === "Pick 3 face photos for tomorrow"); ok(ag3 && ag3.who === "agent" && !ag3.agent_id, "step 5: the agent step lands as an agent task with no agent set yet");
  t = await txt(); ok(/Agent, not set yet/.test(t), "step 5: the goal list says Agent, not set yet");
});
// step 4: Week shows the dated sessions; reload keeps them once
await tryit("step 4 week", async () => {
  await plan("Week"); t = await txt();
  ok(["Draw 10 ovals with guide lines", "Sketch one face from a photo", "Sketch two faces, 10 minutes each"].every((x) => t.includes(x)), "step 4: Week shows the sessions with dates this week");
  await p.reload({ waitUntil: "load" }); await sleep(1200); await tab("Week"); const t2 = await txt();
  ok((t2.match(/Sketch one face from a photo/g) || []).length === (t.match(/Sketch one face from a photo/g) || []).length, "step 4: after a reload each session shows once");
  await p.screenshot({ path: SH("5-week") });
});
// step 5 (first look): the agent step waits for the session before it
await tryit("step 5 waits", async () => {
  await plan("Today"); const c = card("Pick 3 face photos for tomorrow"); ok(/Agent, not set yet|No agent yet/.test(await c.innerText()), "step 5: the agent step has no agent yet");
  await c.locator("button:visible", { hasText: /^Set an agent$/ }).first().click(); await sleep(600);
  await p.locator(".sx-pick-row:visible", { hasText: /Grok/ }).first().click(); await sleep(900);
  await plan("Today"); const ct = await card("Pick 3 face photos for tomorrow").innerText(); ok(/Waits for: Watch the face proportions video/.test(ct), "step 5: set to Grok, the agent step waits for the session before it | " + ct.replace(/\n/g, " / "));
  const nx = await ag.mcp("get_next_task"); ok(!nx.task_id && nx.reason === "not_yet", "step 5: through the connector Grok is told to wait | " + nx.reason);
});
// step 4: Today's three and Also today / Move to top 3
await tryit("step 4 today three", async () => {
  await plan("Today");
  for (const x of ["Buy a sketchbook", "Sharpen pencils", "Read chapter 1"]) { await p.locator('[data-sx="add-open"]').first().click().catch(() => {}); await sleep(300); await p.fill("#sx-task-text", x); await p.locator("button", { hasText: /^Add task$/ }).first().click(); await sleep(700); }
  await plan("Today"); t = await txt(); if (process.env.DBG) console.log("DBG today:", t.slice(0, 1500).replace(/\n/g, " / ")); ok(/Today.s three/.test(t) && /Also today/.test(t), "step 4: Today shows Today's three and Also today");
  const also = p.locator(".sx-task").filter({ has: p.locator(".sx-ttl", { hasText: "Read chapter 1" }) }).first(); await also.locator('[data-sx="task-more"]').first().click(); await sleep(500);
  const mv = p.locator("button:visible", { hasText: /^Move to top 3$/ }).first(); ok(await mv.count() > 0, "step 4: the three dots on an Also today task offer Move to top 3 | " + (await p.evaluate(() => [...document.querySelectorAll("button")].filter((e) => e.offsetParent && /top 3|Slide/.test(e.innerText)).map((e) => e.innerText).join(","))));
  if (await mv.count()) { await mv.click(); await sleep(900); const th = await p.evaluate(() => document.querySelector(".sx-three")?.innerText || ""); ok(/Read chapter 1/.test(th), "step 4: Move to top 3 puts it in Today's three"); }
  await p.screenshot({ path: SH("6b-three") });
  ok(/Free day off|streak/i.test(t), "step 6: Today shows the streak card");
});
// step 6: check off a session with the circle, streak starts
await tryit("step 6 check off", async () => {
  await plan("Today"); const c = card("Watch the face proportions video"); const lab = await c.locator('[data-sx="toggle"]').first().getAttribute("aria-label"); ok(/^Check off\./.test(lab || ""), "step 6: the circle is the check-off | " + lab);
  await c.locator('[data-sx="toggle"]').first().click(); await sleep(2600); t = await txt();
  ok(/Done today/.test(t) && /Checked off by you/.test(t), "step 6: the session moves to Done today, Checked off by you");
  ok(/Free day off left this week|Day 1|Streak started|smiling/i.test(t), "step 6: the streak starts | " + (t.match(/(Free day off[^\n]*|Day \d+[^\n]*|Streak started)/) || [""])[0]);
  await p.screenshot({ path: SH("7-checked"), fullPage: false });
});
// step 5: set Grok on the agent step; its result waits for your OK
await tryit("step 5 agent practice", async () => {
  await plan("Today"); t = await card("Pick 3 face photos for tomorrow").innerText(); ok(!/Waits for/.test(t), "step 5: after the session before it is checked off, the agent step no longer waits | " + t.replace(/\n/g, " / ")); 
  if (process.env.DBG) { console.log("DBG card:", (await card("Pick 3 face photos for tomorrow").innerText()).replace(/\n/g, " / ")); const gg = await learnGoal("sketch people"); console.log("DBG task:", JSON.stringify(gg.subtasks.find((x) => x.text.startsWith("Pick 3")))); }
  const nx = await ag.mcp("get_next_task"); if (process.env.DBG) console.log("DBG nx:", JSON.stringify(nx).slice(0, 300)); ok(nx.text === "Pick 3 face photos for tomorrow", "step 5: Grok gets the practice task | " + nx.text);
  await ag.mcp("report_status", { task_id: nx.task_id, goal_id: nx.goal_id, status: "check", result: "Three free photos of faces, each with a clear front view." });
  await back(); await plan("Today"); t = await card("Pick 3 face photos for tomorrow").innerText();
  ok(/Grok finished\. Your OK\./.test(t) && /Looks good, done/.test(t) && /Change this/.test(t), "step 5: Grok finished. Your OK. with Looks good, done and Change this");
  await p.screenshot({ path: SH("6-your-ok") });
  await card("Pick 3 face photos for tomorrow").locator("[data-sx=ok]").first().click(); await sleep(2200);
  t = await txt(); ok(/Done today/.test(t) && /Pick 3 face photos for tomorrow/.test(t), "step 5: Looks good, done moves it to Done today");
});
// step 7: Plan week 2 sessions under the goal, set to Grok, new steps come back the same way
await tryit("step 7 week 2", async () => {
  await plan("Goals"); await p.locator("[data-sx=goal-sheet]", { hasText: "Learn to sketch people" }).first().click(); await sleep(700);
  t = await txt(); ok(/Add a task/.test(t) && /Notes \(optional\)/.test(t), "step 7: the goal sheet has Add a task with Notes (optional)");
  const inputs = await p.evaluate(() => [...document.querySelectorAll("input,textarea")].filter((e) => e.offsetParent).map((e) => (e.id || e.name) + "|" + (e.placeholder || "") + "|" + e.tagName));
  const ti = inputs.find((x) => /task/i.test(x) && /INPUT/.test(x)); const ni = inputs.find((x) => /TEXTAREA/.test(x) && /note|detail|done/i.test(x));
  ok(!!ti, "step 7: task box found | " + inputs.join(" ; "));
  await p.fill("#" + ti.split("|")[0], "Plan week 2 sessions"); if (ni) await p.fill("#" + ni.split("|")[0], "Done 5 of 5. Ovals easy, eyes hard.");
  await p.locator("button:visible", { hasText: /^Add task$/ }).first().click(); await sleep(900);
  await plan("Goals"); g = await learnGoal("sketch people"); const w2 = g.subtasks.find((x) => x.text === "Plan week 2 sessions"); ok(!!w2, "step 7: Plan week 2 sessions is under the goal");
  const c = card("Plan week 2 sessions"); const sa = p.locator(".sx-task, li").filter({ hasText: "Plan week 2 sessions" }).first();
  await sa.click(); await sleep(700); await p.locator("button:visible", { hasText: /^Set an agent$/ }).first().click(); await sleep(600);
  await p.locator(".sx-pick-row:visible", { hasText: /Grok/ }).first().click(); await sleep(900);
  const nx = await ag.mcp("get_next_task"); ok(nx.text === "Plan week 2 sessions", "step 7: Grok gets Plan week 2 sessions | " + nx.text + " | ctx " + String(nx.context || "").slice(0, 60));
  await ag.mcp("add_note", { goal_id: nx.goal_id, task_id: nx.task_id, text: "Week 2: eyes and noses.", tasks: [{ title: "Draw 10 eyes", for: "you", when: d(7) }, { title: "Sketch a face, eyes first", for: "you", when: d(8) }] });
  await ag.mcp("report_status", { task_id: nx.task_id, goal_id: nx.goal_id, status: "check", result: "Planned week 2: two sessions so far." });
  await back(); await plan("Goals"); t = await txt();
  ok(/Your agent suggested these steps/.test(t) && /Draw 10 eyes/.test(t), "step 7: the new week's steps come back the same way, waiting for you to add them");
  await p.screenshot({ path: SH("8-week2") });
});
// step 7: Sunday check repeats: check off, Done today ... > Schedule it > Sun > Every week
await tryit("step 7 schedule", async () => {
  await plan("Today"); await p.locator('[data-sx="add-open"]').first().click().catch(() => {}); await sleep(300); await p.fill("#sx-task-text", "Sunday check"); await p.locator("button", { hasText: /^Add task$/ }).first().click(); await sleep(800);
  await plan("Today"); await card("Sunday check").locator('[data-sx="toggle"]').first().click(); await sleep(2600);
  const dt = p.locator("li.sx-dt").filter({ hasText: "Sunday check" }).first(); await dt.locator('[data-sx="task-more"]').first().click(); await sleep(500);
  await p.locator('.sx-more-m [data-sx="sched-open"]').first().click(); await sleep(500);
  const sh = await p.evaluate(() => document.querySelector(".sx-rsched")?.innerText || ""); ok(/Sun/.test(sh) && /Every week/.test(sh), "step 7: Schedule it offers Sun and Every week");
  const pressed = await p.locator(".sx-rsched .sx-dchip[aria-pressed=true]").allInnerTexts(); for (const x of pressed) if (x !== "Sun") await p.locator(".sx-rsched .sx-dchip", { hasText: new RegExp("^" + x + "$") }).first().click();
  if (!(await p.locator(".sx-rsched .sx-dchip[aria-pressed=true]", { hasText: /^Sun$/ }).count())) await p.locator('[data-sx="sched-day"][data-d="0"]').first().click();
  await p.locator('[data-sx="sched-every"][data-n="1"]').first().click(); await sleep(200);
  await p.locator('[data-sx="sched-save"]').first().click(); await sleep(1200); t = await txt();
  ok(/Repeats/.test(t) && /Sun, every week/.test(t), "step 7: Sunday check shows under Repeats, Sun, every week");
  await p.screenshot({ path: SH("9-repeats") });
});
// input 2 (moonlighter): edit HTML and CSS, Copy prompt + Paste the result, no agent
await tryit("input 2 html css", async () => {
  await p.goto(`${BASE}/?template=learn-something`, { waitUntil: "load" }); await sleep(1200);
  await p.fill("#sx-lt-topic", "edit HTML and CSS"); await p.locator("[data-sx=learn-opt]", { hasText: "2 hours" }).click(); await p.locator("[data-sx=learn-opt]", { hasText: "Brand new" }).click();
  await p.locator("[data-sx=learn-add]").click(); await sleep(1500);
  const g2 = (await st()).goals.find((x) => x.learn && /html/i.test(x.text)); ok(g2 && /^Learn to edit HTML and CSS$/.test(g2.text) && /Map out how to edit HTML and CSS/.test(g2.subtasks[0].text), "input 2: goal Learn to edit HTML and CSS with Map out how to edit HTML and CSS | " + (g2 && g2.text));
  const sec = p.locator("#sx-lg-" + g2.id); await sec.locator("button:visible", { hasText: /^Copy prompt$/ }).first().click(); await sleep(500); await back();
  const po = p.locator("#sx-lg-" + g2.id + " button:visible", { hasText: /^Paste the result$/ }).first(); ok(await po.count() > 0, "input 2: Paste the result is on the goal after Copy prompt"); await po.click(); await sleep(500);
  const ta = p.locator("form[data-sx-form=paste] textarea:visible, #sx-lg-" + g2.id + " textarea:visible").first(); await ta.fill("1. Read the beginner HTML page. 2. Change one heading on a copy of my page. 3. Change one color in the CSS.");
  await p.locator("form[data-sx-form=paste] button[type=submit]:visible, #sx-lg-" + g2.id + " button[type=submit]:visible").first().click(); await sleep(1200);
  t = await txt(); const g2b = (await st()).goals.find((x) => x.id === g2.id); ok(/Change one heading/.test(t) || JSON.stringify(g2b).includes("Change one heading"), "input 2: the pasted result is saved on the goal");
  await p.screenshot({ path: SH("10-html-css"), fullPage: true });
});
const real = errs.filter((e) => !/cloudflareinsights|plausible/i.test(e)); ok(real.length === 0, "console clean " + real.join(";"));
console.log(`TOTAL pass=${pass} fail=${fail}`); await b.close();
