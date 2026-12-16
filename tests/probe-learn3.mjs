import { launch, ctxFor, watch, connectAgent } from "./brief-lib.mjs";
const BASE = "http://127.0.0.1:21914"; const TOPIC = process.argv[2] || "sketch people";
const b = await launch("chromium"); const ctx = await ctxFor(b, "chromium", "phone", "light", BASE); const p = await ctx.newPage(); const errs = watch(p);
p.setDefaultTimeout(8000);
const W = (ms) => p.waitForTimeout(ms); const body = () => p.evaluate(() => document.querySelector("#sx").innerText);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(1600); };
await p.goto(`${BASE}/?template=learn-something`, { waitUntil: "load" }); await W(1200);
await p.fill("#sx-lt-topic", TOPIC); await p.locator("[data-sx=learn-opt]", { hasText: "2 hours" }).click(); await p.locator("[data-sx=learn-opt]", { hasText: "Brand new" }).click();
await p.locator("[data-sx=learn-add]").click(); await W(1500);
const sa = p.locator(".sx-lg button:visible, section button:visible", { hasText: /^Set an agent$/ }).first(); await sa.click(); await W(700);
console.log("=== PICKER\n" + (await body()).slice(0, 1500)); await p.screenshot({ path: "../screenshots/probe-3-picker.png" });
await p.locator("button:visible", { hasText: /^Connect Grok$/ }).first().click(); await W(1500);
console.log("=== CONNECT GROK\n" + (await body()).slice(0, 1800)); await p.screenshot({ path: "../screenshots/probe-3-connect.png" });
console.log("cookies", (await ctx.cookies()).map(c => c.name));
await p.goto(`${BASE}/?view=plan`, { waitUntil: "load" }); await W(1200);
const ag = await connectAgent(ctx, BASE, "grok"); console.log("connected", ag.got); await back();
await p.goto(`${BASE}/?view=plan`, { waitUntil: "load" }); await W(1200); await p.locator("[role=tab]", { hasText: /^Goals$/ }).first().click(); await W(800);
await p.locator("button:visible", { hasText: /^Set an agent$/ }).first().click(); await W(700);
console.log("=== PICKER2\n" + (await body()).split("Paste the result")[1].slice(0, 900)); await p.screenshot({ path: "../screenshots/probe-3-picker2.png" });
await p.locator(".sx-pick-row:visible", { hasText: /Grok/ }).first().click(); await W(1000);
console.log("=== AFTER PICK\n" + (await body()).slice(0, 1400)); await p.screenshot({ path: "../screenshots/probe-3-afterpick.png" });
const nx = await ag.mcp("get_next_task"); console.log("NEXT", JSON.stringify(nx).slice(0, 600));
await ag.mcp("report_status", { task_id: nx.task_id, goal_id: nx.goal_id, status: "working" });
const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const r = await ag.mcp("add_note", { goal_id: nx.goal_id, text: "Week 1: five short sessions after a free beginner video.", tasks: [
  { title: "Watch the beginner video", details: "https://www.youtube.com/ one line", for: "you", when: d(0) },
  { title: "Draw 10 ovals and lines", details: "warm up", for: "you", when: d(1) },
  { title: "Make a practice sheet for session 3", details: "a sheet", for: "agent", when: d(1) },
  { title: "Sketch one face from a photo", details: "15 minutes", for: "you", when: d(2) } ] });
console.log("ADDNOTE", JSON.stringify(r).slice(0, 400));
await ag.mcp("report_status", { task_id: nx.task_id, goal_id: nx.goal_id, status: "check", result: "Found a free beginner video and a supply list. Suggested 4 steps for week 1." });
await back(); await p.goto(`${BASE}/?view=plan`, { waitUntil: "load" }); await W(1500);
console.log("=== TODAY AFTER\n" + await body()); await p.screenshot({ path: "../screenshots/probe-3-today.png", fullPage: true });
await p.locator("[role=tab]", { hasText: /^Goals$/ }).first().click(); await W(800);
console.log("=== GOALS AFTER\n" + await body()); await p.screenshot({ path: "../screenshots/probe-3-goals.png", fullPage: true });
const btns = await p.evaluate(() => [...document.querySelectorAll("#sx button")].filter(e=>e.offsetParent).map(e => (e.dataset.sx||"")+" | "+e.innerText.trim().slice(0,60)));
console.log(btns.join("\n"));
await p.locator("[data-sx=learn-steps-all]").first().click(); await W(1500);
console.log("=== AFTER ADD ALL\n" + (await body()).split("Learn to sketch people")[1]?.slice(0, 1500)); await p.screenshot({ path: "../screenshots/probe-3-added.png", fullPage: true });
const st = await p.evaluate(() => JSON.parse(localStorage.getItem("orkr.ritual.v1"))); const g = st.goals.find(x => x.learn);
console.log(JSON.stringify(g.subtasks.map(t => ({ text: t.text, who: t.who, agent: t.agent_id, needed_by: t.needed_by, push_day: t.push_day, bucket: t.bucket })), null, 0));
await p.locator("[role=tab]", { hasText: /^Week$/ }).first().click(); await W(800);
console.log("=== WEEK\n" + (await body()).slice(0, 1800)); await p.screenshot({ path: "../screenshots/probe-3-week.png", fullPage: true });
await p.locator("[role=tab]", { hasText: /^Today$/ }).first().click(); await W(800);
const c = p.locator(".sx-task").filter({ hasText: "Watch the beginner video" }).first(); console.log("today has session:", await c.count());
if (await c.count()) { await c.locator('[data-sx="toggle"]').first().click(); await W(2600); }
console.log("=== AFTER CHECK\n" + (await body()).slice(0, 1500)); await p.screenshot({ path: "../screenshots/probe-3-checked.png", fullPage: true });
await p.locator("[role=tab]", { hasText: /^Goals$/ }).first().click(); await W(800);
await p.locator("[data-sx=goal-sheet]").first().click(); await W(800);
console.log("=== GOAL SHEET\n" + (await body()).slice(0, 1500)); await p.screenshot({ path: "../screenshots/probe-3-goalsheet.png" });
await b.close(); console.log("ERRS", errs);
