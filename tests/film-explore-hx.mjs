import { serveTree, connectAgent, PW } from "./film-lib.mjs";
const { chromium } = await import(PW);
const TREE = "/workspace/orkr-review/next-push-1212-handoff-brief", PORT = "19041", BASE = "http://127.0.0.1:" + PORT;
const srv = await serveTree(TREE, PORT);
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const ctx = await b.newContext({ viewport: { width: 390, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const p = await ctx.newPage(); const txt = async () => (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, " | ").slice(0, 900);
const btns = async () => console.log("BTNS", (await p.evaluate(() => Array.from(document.querySelectorAll("button")).filter((e) => e.offsetParent).map((e) => (e.dataset.sx || "") + ":" + e.innerText.trim().replace(/\n/g," ").slice(0, 28)))).join(" ## "));
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await p.waitForTimeout(1600); };
const shot = async (n) => p.screenshot({ path: "/tmp/hx-" + n + ".png" });
await p.goto(BASE + "/"); await p.waitForTimeout(1200); await shot("01");
await p.fill("#sx-goal-text", "Get better at golf"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await p.waitForTimeout(700); console.log("GOAL", await txt()); await btns(); await shot("02");
await p.locator('button[data-sx="nav"]:visible[data-k="agents"]').first().click(); await p.waitForTimeout(700);
await p.locator('button[data-sx="grok-connect"]').first().click(); await p.waitForTimeout(700);
await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click().catch(() => {}); await p.waitForTimeout(400);
const ag = await connectAgent(ctx, BASE, "grok"); console.log("agent", ag.got); await back();
await p.locator('button[data-sx="nav"]:visible[data-k="plan"]').first().click(); await p.waitForTimeout(700);
const lg = await ag.mcp("list_goals"); const goal = lg.goals.find((g) => g.text === "Get better at golf");
const n = await ag.mcp("add_note", { title: "First time playing Lakeside Golf Club", text: "Build the planner, review it, play the round, recap, post.", goal_id: goal.id, as_steps: true, tasks: [
  { title: "Build first-time course planner", for: "agent", agent: "Grok" }, { title: "Review the planner" }, { title: "Play Lakeside Golf Club Sunday" }, { title: "Recap the round" }, { title: "Post the story" } ] });
console.log("note", JSON.stringify(n).slice(0, 200)); await back(); console.log("PLAN", await txt()); await btns(); await shot("03");

const card = () => p.locator(".sx-task, .sx-aon-i", { hasText: "First time playing Lakeside Golf Club" }).first();
await p.locator('[data-sx="plan-accept-steps"]').first().click(); await p.waitForTimeout(2500); console.log("ACCEPTED", await txt()); await btns(); await shot("04");
const T = async () => p.evaluate(() => { for (let i = 0; i < localStorage.length; i++) { try { const j = JSON.parse(localStorage.getItem(localStorage.key(i))); if (j && Array.isArray(j.goals)) for (const g of j.goals) for (const t of g.subtasks || []) if (/First time/.test(t.text)) return { gid: g.id, tid: t.id, steps: (t.steps || []).map((s) => s.state + ":" + (s.who || "")).join(",") }; } catch (e) {} } return null; });
const tk = await T(); console.log("TASK", JSON.stringify(tk));

await card().locator('[data-sx="task-more"]').first().click(); await p.waitForTimeout(600); await btns(); await shot("04b"); await p.locator('[data-sx="top3-up"]').first().click(); await p.waitForTimeout(1200); console.log("TOP3", await txt()); await shot("04c");
await ag.mcp("report_status", { task_id: tk.tid, goal_id: tk.gid, status: "working", result: "Pulling the course from GolfKit." }); await back(); console.log("WORKING", await txt()); await shot("05");
await b.close(); srv.close();
