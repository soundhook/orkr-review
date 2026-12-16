// Walk the steps the Dec 13 story (weekly review template for your AI agents) describes, as a first-time user, on localhost (iPhone UA, 390 wide).
// Agent side is a real local OAuth connect + MCP calls (brief-lib connectAgent). LOCAL ONLY, fake keys.
import { launch, ctxFor, watch, connectAgent } from "./brief-lib.mjs";
const BASE = "http://127.0.0.1:21914"; if (!BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
const b = await launch("chromium"); const ctx = await ctxFor(b, "chromium", "phone", "light", BASE); const p = await ctx.newPage(); const errs = watch(p);
p.setDefaultTimeout(8000);
const txt = () => p.evaluate(() => document.body.innerText); const sleep = (ms) => p.waitForTimeout(ms);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await sleep(1600); };
const card = (text) => p.locator(".sx-task").filter({ has: p.locator(".sx-ttl", { hasText: new RegExp("^" + text.replace(/[()]/g, "\\$&") + "$") }) }).first();
const tryit = async (n, f) => { try { await f(); } catch (e) { ok(false, n + " threw " + e.message.split("\n").slice(0, 4).join(" | ")); await p.screenshot({ path: "../screenshots/zz-fail-" + n.replace(/\W+/g, "-") + ".png" }).catch(() => {}); } };
const today = async () => { const tt = p.locator("[role=tab]", { hasText: /^Today$/ }).first(); if (await tt.count()) { await tt.click(); await sleep(400); } };
const plan = async () => { await p.goto(`${BASE}/?view=plan`, { waitUntil: "load" }); await sleep(1000); await today(); };
const addTask = async (text, due) => { const open = p.locator('[data-sx="add-open"]'); if (!(await p.locator("#sx-task-text").isVisible().catch(() => false)) && await open.count()) { await open.first().click(); await sleep(400); }
  await p.fill("#sx-task-text", text); const gr = p.locator("input[name=goal]"); if (await gr.count() > 1) await gr.nth(1).check(); if (due) await p.fill("#sx-task-due", due); await p.locator("button", { hasText: /^Add task$/ }).first().click(); await sleep(800); };
await p.goto(`${BASE}/?view=plan`, { waitUntil: "load" }); await sleep(1200);
await p.fill("#sx-goal-text", "Run the office with less of my time"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await sleep(900);
for (const n of ["Today", "Week", "Month", "Goals"]) ok(await p.locator("[role=tab]", { hasText: new RegExp("^" + n + "$") }).count() > 0, `Plan tab ${n}`);
ok(!(await p.locator("nav a, nav button", { hasText: /^Check it$/ }).count()), "no Check it tab");
// step 1: Add a task, Due (optional), Notes (optional), Add task
let t = await txt(); ok(/Due \(optional\)/.test(t) && /Notes \(optional\)/.test(t) && /Add task/.test(t), "step 1/3: Add a task form has Notes (optional), Due (optional), Add task");
await tryit("step 1 add", async () => { await addTask("Weekly review", "2026-12-18"); });
t = await txt(); ok(/Weekly review/.test(t), "step 1: Weekly review task added");
ok(await p.locator("[data-sx=add-open]", { hasText: /Add a task/ }).count() > 0, "step 1: Plan shows Add a task");
await p.keyboard.press("Escape").catch(() => {});
// step 5: an overdue task shows Overdue, a task with no agent shows Not started
await tryit("step 5 overdue", async () => { await addTask("Send the quarterly letter", "2026-12-10"); });
await plan();
t = await txt(); ok(/Overdue/.test(t), "step 5: a past due date shows Overdue");
ok(/No agent yet/.test(t), "step 5: a task nobody has shows No agent yet");
ok(/Today.s three/i.test(t), "step 7: Today shows Today's three");
await p.screenshot({ path: "../screenshots/app-1-plan.png" });
// step 3: Agents page
await p.goto(`${BASE}/?view=agents`, { waitUntil: "load" }); await sleep(900);
t = await txt(); ok(/Connect Grok/.test(t) && /Connect Claude/.test(t) && /Another app/.test(t), "step 3: Agents has Connect Grok, Connect Claude, Another app");
await p.screenshot({ path: "../screenshots/app-2-agents.png" });
// step 3: no agent yet: Copy prompt, then Paste the result on the task
await plan();
await tryit("step 3 copy/paste", async () => {
  const CD = "Make the client deadline list";
  await addTask(CD);
  let c = card(CD); ok(await c.locator("button:visible", { hasText: /^Set an agent$/ }).count() > 0, "step 3: a task with no agent offers Set an agent");
  ok(await c.locator("button:visible", { hasText: /^Copy prompt$/ }).count() > 0, "step 3: the task offers Copy prompt");
  await c.locator("button:visible", { hasText: /^Copy prompt$/ }).first().click(); await sleep(500);
  await back(); await card(CD).locator('[data-sx="pick"]:visible').first().click(); await sleep(500);
  const po = card(CD).locator('[data-sx="paste-open"]:visible');
  ok(await po.count() > 0, "step 3: after Copy prompt, Set an agent on the task offers Paste the result");
  await po.first().click(); await sleep(400);
  await p.locator("form[data-sx-form=paste] textarea").first().fill("Weekly note: 3 results wait for your OK. 1 task is overdue.");
  await p.locator("form[data-sx-form=paste] button[type=submit]").first().click(); await sleep(900);
  await plan(); t = await card(CD).innerText(); ok(/Your OK/.test(t) && /Looks good, done/.test(t), "step 3: the pasted result waits on the task for your OK | " + t.split("\n").slice(0, 3).join(" / "));
});
// steps 3-5: set Grok on the draft task, connect Grok, and Grok drafts the review
const DR = "Grok weekly note";
await tryit("step 3 set agent", async () => {
  await addTask(DR);
  const row = p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first(); if (await row.count()) { await row.click(); await sleep(500); }
  const go = p.locator("button", { hasText: /^Copy and open Grok/ }).first(); if (await go.count()) { await go.click(); await sleep(700); }
});
await plan();
t = await card(DR).innerText().catch(() => ""); ok(/Grok( bot)? up next/i.test(t), "step 5: a task set to Grok but not picked up shows Grok up next | " + t.split("\n").slice(0, 4).join(" / "));
// steps 3-5: a connected Grok agent drafts the review
const ag = await connectAgent(ctx, BASE, "grok"); ok(ag.got, "step 3: Grok connected (local OAuth Approve)"); await back();
await p.goto(`${BASE}/?view=agents`, { waitUntil: "load" }); await sleep(900);
t = await txt(); ok(/Can take tasks/.test(t), "step 3: Agents shows the Can take tasks switch");
await plan();
await tryit("step 3 agent reports", async () => {
  const lg = await ag.mcp("list_goals"); const mine = (lg.goals || []).flatMap((g) => g.tasks || []).filter((x) => x.who === "agent"); ok(mine.some((x) => x.text === DR && x.status), "step 3: through the connector the agent sees the task set to it, with its status | " + JSON.stringify(mine));
  const nx = await ag.mcp("get_next_task"); ok(nx.text === DR, "step 3: Grok gets its weekly note task | " + nx.text);
  const goal = (lg.goals || []).find((g) => (g.tasks || g.subtasks || []).some((x) => x.id === nx.task_id)) || (lg.goals || [])[0];
  await ag.mcp("report_status", { task_id: nx.task_id, goal_id: nx.goal_id || (goal && goal.id), status: "check", result: "Weekly review draft. 1) Waiting for your OK: the copy prompt draft. 2) Waiting on you: none. 3) Overdue: Send the quarterly letter. 4) Could hand off: the Monday deadline list. 5) Next week: three tasks." });
  await back(); await plan();
});
await tryit("step 4 review card", async () => {
  const c = card(DR); t = await c.innerText(); ok(/Grok( bot)? finished\. Your OK\./.test(t), "step 4: the agent's result waits on its task: Grok finished. Your OK. | " + t.split("\n").slice(0, 3).join(" / "));
  const btns = (await c.locator(".sx-review .sx-btn").allInnerTexts()).map((s) => s.trim());
  ok(JSON.stringify(btns) === JSON.stringify(["Looks good, done", "Schedule it", "Change this"]), "step 4: review card has Looks good, done, Schedule it, Change this | " + btns.join(","));
  await p.screenshot({ path: "../screenshots/app-3-review-card.png" });
  await c.locator("[data-sx=review-change]").first().click(); await sleep(500);
  t = await card(DR).innerText(); ok(/What should Grok.* change\?/.test(t) && /Make a task from this instead/.test(t), "step 4: Change this opens What should ... change? with Make a task from this instead");
  await p.screenshot({ path: "../screenshots/app-4-change-this.png" });
  await plan();
  await card(DR).locator("[data-sx=ok]").first().click(); await sleep(2500);
  t = await txt(); ok(/Done today/.test(t), "step 4: Looks good, done moves it to Done today");
});
// step 7: suggested task from an agent
await tryit("step 7 suggested", async () => {
  await ag.mcp("add_note", { title: "Make the Monday deadline list", text: "I can make this each Monday.", as_task: true }); await back();
  await plan();
  // Since Dec 13 (Review notes, approved by the owner) notes and suggested tasks wait in one Review notes for today task, not in the list.
  t = await txt(); ok(/Review notes for today/.test(t) && !/Make the Monday deadline list/.test(t), "step 7: the suggestion waits in Review notes for today, not in the list");
  await p.locator(".sx-revtask").first().click(); await p.waitForTimeout(600);
  const sv = await p.evaluate(() => document.querySelector(".sx-review-sheet")?.innerText || ""); ok(/Make the Monday deadline list/.test(sv) && /Make a task/.test(sv) && /Save/.test(sv) && /Defer/.test(sv) && /Delete/.test(sv), "step 7: Review notes shows the suggestion with Make a task, Save, Defer, Delete");
  await p.screenshot({ path: "../screenshots/app-5-suggested.png" }); const cx = p.locator(".sx-review-sheet [data-sx=review-close]").first(); if (await cx.count()) { await cx.click(); await p.waitForTimeout(400); }
});
// step 7: Check it off on Weekly review, then ... > Schedule it > Fri > Every week > Schedule it
await tryit("step 7 schedule", async () => {
  await plan();
  const c = card("Weekly review"); const lab = await c.locator('[data-sx="toggle"]').first().getAttribute("aria-label");
  ok(/^Check off\./.test(lab || ""), "step 7: the circle next to the task is the check-off | " + lab);
  await c.locator('[data-sx="toggle"]').first().click(); await sleep(2600);
  const dt = p.locator("li.sx-dt").filter({ hasText: "Weekly review" }).filter({ hasNotText: "Grok weekly note" }).filter({ hasText: /Checked off by you/ }).first();
  ok(await dt.count() > 0, "step 7: Weekly review is in Done today, Checked off by you");
  await dt.locator('[data-sx="task-more"]').first().click(); await sleep(500);
  const menu = await p.evaluate(() => document.querySelector(".sx-more-m")?.innerText || ""); ok(/Schedule it/.test(menu), "step 7: the three dots in Done today offer Schedule it | " + menu.replace(/\n/g, ", "));
  await p.locator('.sx-more-m [data-sx="sched-open"]').first().click(); await sleep(500);
  const sh = await p.evaluate(() => document.querySelector(".sx-rsched")?.innerText || ""); ok(/Every week/.test(sh) && /Fri/.test(sh), "step 7: Schedule it offers days and Every week");
  await p.locator('[data-sx="sched-day"][data-d="5"]').first().click(); await sleep(200);
  const pressed = await p.locator(".sx-rsched .sx-dchip[aria-pressed=true]").allInnerTexts(); if (pressed.length !== 1 || pressed[0] !== "Fri") console.log("note: days pressed", pressed);
  await p.locator('[data-sx="sched-every"][data-n="1"]').first().click(); await sleep(200);
  await p.screenshot({ path: "../screenshots/app-6-schedule-it.png" });
  await p.locator('[data-sx="sched-save"]').first().click(); await sleep(1200);
  t = await txt(); ok(/Repeats/.test(t) && /Fri, every week/.test(t), "step 7: Weekly review shows under Repeats, Fri, every week");
  await p.screenshot({ path: "../screenshots/app-7-repeats.png" });
});
ok(errs.length === 0, "console clean " + errs.join(";"));
console.log(`TOTAL pass=${pass} fail=${fail}`); await b.close();
