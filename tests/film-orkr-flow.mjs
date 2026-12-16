// Films a real run of the real ORKr app code on a LOCAL preview with a fresh demo account. LOCAL ONLY (127.0.0.1).
// Usage: ORKR_TREE=/path/to/tree PORT=19051 OUT=/path/to/dir node tests/film-orkr-flow.mjs
// If the tree has the steps flow (plan-accept-steps), the plan is accepted as one task with steps (new cards). Otherwise the older separate-task flow runs.
import fs from "node:fs";
import { serveTree, connectAgent, PW } from "./film-lib.mjs";
const { chromium } = await import(PW);
const TREE = process.env.ORKR_TREE || "/workspace/orkr-review/next-push-1212-golf-planner", PORT = process.env.PORT || "19051";
const OUT = process.env.OUT || "/workspace/orkr-review/golfkit-timelapse/orkr-flow-v4";
const GOAL = process.env.GOAL || "Get better at golf";
const TITLE = process.env.TITLE || "First time playing Lakeside Golf Club";
const STEPS = (process.env.STEPS || "Build first-time course planner|Review the planner|Play Lakeside Golf Club Sunday|Recap the round|Post the story").split("|");
if (!/^\d+$/.test(PORT) || Number(PORT) < 1024) throw new Error("bad port");
const BASE = "http://127.0.0.1:" + PORT; fs.mkdirSync(OUT, { recursive: true });
const srv = await serveTree(TREE, PORT);
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const ctx = await b.newContext({ viewport: { width: 390, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.route(/.*/, (r) => { const u = r.request().url(); return u.startsWith(BASE + "/") || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
await ctx.addInitScript(() => { addEventListener("DOMContentLoaded", () => {
  const t = document.createElement("div"); t.id = "film-tag"; t.textContent = "Demo account, real ORKr app";
  t.style.cssText = "position:fixed;top:6px;right:40px;z-index:2147483647;font:600 9.5px/1.2 system-ui,sans-serif;color:#0b3d91;background:rgba(255,255,255,.92);border:1px solid #9db8e8;border-radius:8px;padding:3px 7px;pointer-events:none"; document.body.appendChild(t);
  const c = document.createElement("div"); c.id = "film-cap"; c.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:2147483647;font:700 13px/1.25 system-ui,sans-serif;color:#fff;background:rgba(14,40,26,.94);padding:7px 12px;display:none;pointer-events:none"; document.body.appendChild(c); }); });
const p = await ctx.newPage(); const log = []; let n = 0;
const txt = async () => (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, " | ");
const settle = async (ms = 700) => p.waitForTimeout(ms);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await settle(1600); };
const nav = async (k) => { await p.locator('button[data-sx="nav"]:visible[data-k="' + k + '"]').first().click(); await settle(); };
const tab = async (name) => { await p.locator('button[data-sx="tab"]', { hasText: new RegExp("^" + name + "$") }).first().click(); await settle(800); };
const top = async () => { for (let k = 0; k < 4; k++) { await p.evaluate(() => { window.scrollTo({ top: 0, behavior: "instant" }); document.querySelectorAll("*").forEach((e) => { if (e.scrollTop > 0) e.scrollTop = 0; }); }); await settle(300); } };
async function shot(name, caption, staged, focus) {
  if (focus === "top") { await top(); focus = null; }
  await p.evaluate(([c, s]) => { const e = document.getElementById("film-cap"); e.style.display = "block"; e.innerHTML = (s ? '<span style="background:#f5b301;color:#222;border-radius:6px;padding:1px 6px;margin-right:6px;font-size:11px">STAGED</span>' : "") + c; }, [caption, !!staged]);
  if (focus) { await focus.scrollIntoViewIfNeeded().catch(() => {}); await focus.evaluate((el) => { el.scrollIntoView({ block: "center", behavior: "instant" }); }).catch(() => {}); }
  await settle(400); n++; const f = OUT + "/" + String(n).padStart(2, "0") + "-" + name + ".png"; await p.screenshot({ path: f }); log.push({ n, name, caption, staged: !!staged }); console.log("shot", f.split("/").pop(), staged ? "(STAGED)" : "");
}
const tryStep = async (label, fn) => { try { await fn(); } catch (e) { console.log("STEP FAILED", label, String(e.message).slice(0, 200)); } };
const card = () => p.locator(".sx-task", { hasText: TITLE }).first();

await p.goto(BASE + "/"); await settle(1400);
await shot("empty-plan", "1. A fresh ORKr account. The Plan is empty.", false, p.locator("#sx-goal-text"));
await p.fill("#sx-goal-text", GOAL); await settle(300);
await shot("goal-typed", "2. Add the goal: " + GOAL);
await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await settle(800);
await tab("Goals"); await shot("goal-added", "3. The goal is in the Plan (Goals tab).", false, "top"); await tab("Today");
await nav("agents"); await p.locator('button[data-sx="grok-connect"]').first().click(); await settle(700);
await shot("connect-grok", "4. Connect Grok (the Connect Grok flow).");
await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click().catch(() => {}); await settle(400);
const ag = await connectAgent(ctx, BASE, "grok"); if (!ag.got) throw new Error("agent did not connect"); await back();
await p.locator('[data-sx="grok-close"]').first().click().catch(() => {}); await settle(600); await shot("grok-connected", "5. Grok is connected (real OAuth, real Approve tap).", false, "top");
await nav("plan");
const lg = await ag.mcp("list_goals"); const goal = lg.goals.find((g) => g.text === GOAL); if (!goal) throw new Error("goal not found");
const stepsMode = true;
await ag.mcp("add_note", { title: TITLE, text: "Build the planner, review it, play the round, recap, post.", goal_id: goal.id, as_steps: true, tasks: STEPS.map((t, i) => i === 0 ? { title: t, for: "agent", agent: "Grok" } : { title: t }) }); await back();
if (!(await p.locator('[data-sx="plan-accept-steps"]').count())) throw new Error("this tree has no steps flow");
await shot("agent-plan-card", "6. Grok sends the plan over MCP (add_note).", false, "top");
await shot("agent-plan-accept", "7. Accept as one task with steps.", false, p.locator('[data-sx="plan-accept-steps"]').first());
await p.locator('[data-sx="plan-accept-steps"]').first().click(); await settle(2500);
await shot("plan-accepted", "7. Accept as one task with steps. Step 1 of 5, Grok up next.", false, card());
await tryStep("top3", async () => { await card().locator('[data-sx="task-more"]').first().click(); await settle(600); await shot("more-menu", "8. Move the task to the top 3.", false, card()); await card().locator('[data-sx="top3-up"]').first().click(); await settle(1200); });
await shot("agents-on-it", "9. Agents on it: Step 1 of 5, Grok up next. The G mark is Grok.", false, p.locator(".sx-aon").first());
const tk = await p.evaluate((T) => { for (let i = 0; i < localStorage.length; i++) { try { const j = JSON.parse(localStorage.getItem(localStorage.key(i))); if (j && Array.isArray(j.goals)) for (const g of j.goals) for (const t of g.subtasks || []) if (t.text === T) return { gid: g.id, tid: t.id }; } catch (e) {} } return null; }, TITLE);
if (!tk) throw new Error("task not found");
const g1 = await ag.mcp("get_next_task", { task_id: tk.tid, goal_id: tk.gid }); console.log("next step", g1.step && g1.step.n, "of", g1.step && g1.step.of);
await ag.mcp("report_status", { task_id: tk.tid, goal_id: tk.gid, status: "working", result: "Pulling the course from GolfKit." }); await back();
await shot("working", "10. Grok took step 1 (get_next_task). Grok working.", false, p.locator(".sx-aon").first());
await ag.mcp("report_status", { task_id: tk.tid, goal_id: tk.gid, status: "check", result: "Planner page is ready: https://orkr.app/golf/first-round/oak-creek/" }); await back();
await shot("ready-ok", "11. Grok reports back (report_status). Grok finished. Your OK.", false, card());
await shot("ready-ok-buttons", "12. Looks good, next step, or Change this.", false, p.locator('[data-sx="step-ok"]').first());
await p.locator('[data-sx="step-ok"]').first().click(); await settle(1800);
await shot("step2", "13. Looks good, next step. Step 2 of 5 is next: Review the planner.", false, card());
await p.locator('[data-sx="step-done"]').first().click(); await settle(1800);
await shot("step3", "14. Review done: I did this. Step 3 of 5 is next.", false, card());
// Staged: real taps on the demo account, standing in for Sunday.
for (const [k, label] of [[3, STEPS[2]], [4, STEPS[3]], [5, STEPS[4]]]) await tryStep("staged " + k, async () => {
  await shot("before-step" + k, "Next: " + label, true, card());
  await p.locator('[data-sx="step-done"]').first().click(); await settle(1800);
  await shot("after-step" + k, label + " checked off.", true, k === 5 ? "top" : card());
});
await shot("all-done", "All five steps checked off.", true, "top");
await tryStep("goals", async () => { await tab("Goals"); await shot("goals-tab", "The goal, with the task checked off.", true, "top"); console.log("GOALS", (await txt()).slice(0, 600)); });
await tryStep("goal done", async () => { const m = p.locator("button", { hasText: /^Mark goal done$/ }).first(); if (await m.count()) { await m.scrollIntoViewIfNeeded(); await shot("goal-before-done", "Last tap: Mark the goal done.", true, m); await m.click(); await settle(1500); await shot("goal-done", "The goal is checked off.", true, "top"); } else console.log("no Mark goal done button"); });
fs.writeFileSync(OUT + "/film-log.json", JSON.stringify({ tree: TREE, port: PORT, calls: ag.log.map((l) => ({ name: l.name })), shots: log }, null, 1));
console.log("FINAL", (await txt()).slice(0, 500));
await b.close(); srv.close();
