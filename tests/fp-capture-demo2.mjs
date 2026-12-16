
// Captures REAL app screens for the first-page versions. LOCAL ONLY, fake keys.
import fs from "node:fs";
import { launch, ctxFor, watch, connectAgent } from "./cards/brief-lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const scheme = process.argv[2] || "light", dev = process.argv[3] || "phone"; const OUT = "/workspace/orkr-review/next-push-1212-golf-icon/work/demo-cap2/";
fs.mkdirSync(OUT, { recursive: true });
const b = await launch("chromium"); const ctx = await ctxFor(b, "chromium", dev, scheme, BASE);
const p = await ctx.newPage(); const errs = watch(p);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await p.waitForTimeout(1800); };
const GOAL = "Launch my coaching practice", T = ["Draft the welcome email", "Research 5 coaching websites", "Write the pricing page"];
await p.goto(BASE + "/?fp=base", { waitUntil: "load" }); await p.waitForTimeout(1200);
await p.fill("#sx-goal-text", GOAL); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await p.waitForTimeout(500);
await p.fill("#sx-task-text", T[0]); await p.locator("input[name=goal]").nth(1).check(); await p.locator("button", { hasText: /^Add task$/ }).first().click(); await p.waitForTimeout(700);
await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await p.waitForTimeout(600); await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click(); await p.waitForTimeout(600);
const ag = await connectAgent(ctx, BASE, "grok"); await back();
for (const [i, who] of [[1, "grok"], [2, "me"]]) {
  const add = p.locator("button", { hasText: /Add a task/ }).first(); if (await add.count()) { await add.click(); await p.waitForTimeout(400); }
  await p.fill("#sx-task-text", T[i]); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await p.waitForTimeout(800);
  const rows = (await p.locator(".sx-pick-row").allInnerTexts()).map(s => s.replace(/\n/g, " ")); console.log("pick rows", i, rows.join(" | "));
  if (who === "grok") { await p.locator(".sx-pick-row", { hasText: /Grok/ }).first().click(); await p.waitForTimeout(700); const cp = p.locator("button", { hasText: /^Copy and open Grok/ }).first(); if (await cp.count()) { await cp.click(); await p.waitForTimeout(500); } }
  else { const me = p.locator(".sx-pick-row", { hasText: /Do it myself/ }).first(); if (await me.count()) await me.click(); else { const k = p.locator(".sx-pick-row").last(); console.log("me row fallback"); } await p.waitForTimeout(600); }
  await back();
}
const lg = await ag.mcp("list_goals"); const goal = lg.goals.find((g) => g.text === GOAL); const tasks = goal.tasks || goal.subtasks || []; console.log("tasks", JSON.stringify(tasks.map(t => [t.id, t.text, t.who, t.agent || t.agent_id])));
const id = (txt) => (tasks.find((t) => t.text === txt) || {}).id;
await ag.mcp("report_status", { task_id: id(T[0]), goal_id: goal.id, status: "check", result: "Welcome email drafted. Two subject lines to pick from." }); await back();
const c0 = p.locator(".sx-task", { hasText: T[0] }).first(); await c0.locator("[data-sx=ok]").first().click(); await p.waitForTimeout(1000);
await ag.mcp("report_status", { task_id: id(T[1]), goal_id: goal.id, status: "working", result: "Comparing 5 coaching sites: pricing, offers and how they book calls." }); await back();
await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300);
await p.screenshot({ path: OUT + "today-" + dev + "-" + scheme + ".png", fullPage: true });
for (const t of T) { const c = p.locator(".sx-task", { hasText: t }).first(); if (await c.count()) { await c.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await c.screenshot({ path: OUT + "task-" + T.indexOf(t) + "-" + dev + "-" + scheme + ".png" }); console.log("task", t, (await c.innerText()).replace(/\n+/g, " / ")); } else console.log("no card", t); }
const tab = p.locator("[data-sx=tab][data-k=goals]").first(); if (await tab.count()) { await tab.click(); await p.waitForTimeout(800); }
const gc = p.locator(".sx-goalcard", { hasText: GOAL }).first(); if (await gc.count()) { await gc.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await gc.screenshot({ path: OUT + "goal-" + dev + "-" + scheme + ".png" }); console.log("goal", (await gc.innerText()).replace(/\n+/g, " / ")); }
console.log("errs", errs.join(" | "));
await b.close();
