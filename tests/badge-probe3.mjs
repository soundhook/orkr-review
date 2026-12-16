// Probe: what does the Plan badge count, and where does tapping Plan go? LOCAL ONLY.
import { launch, ctxFor, watch, connectAgent } from "./cards/brief-lib.mjs";
import { seedPlanInPage, addNotes } from "./fixtures/busy-shape.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const MODE = process.env.MODE || "notes";
const b = await launch("chromium"); const ctx = await ctxFor(b, "chromium", "phone", "light", BASE); const p = await ctx.newPage(); watch(p); p.setDefaultTimeout(9000);
const W = (ms) => p.waitForTimeout(ms);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(1500); };
await fetch(BASE + "/__reset-limits");
await p.goto(BASE + "/", { waitUntil: "load" }); await W(1000);
await p.fill("#sx-goal-text", "ORKestrate"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(500);
await p.fill("#sx-task-text", "Find 3 bounce houses under $300"); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700);
await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await W(500); await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click(); await W(600);
const ag = await connectAgent(ctx, BASE, "grok"); await back(); await back();
const goals = (await ag.mcp("list_goals")).goals; const gid = goals.find((g) => g.text === "ORKestrate").id;
await p.evaluate(seedPlanInPage);
if (MODE.includes("notes")) { await addNotes(ag.mcp, gid); }
await back(); await back();
if (MODE.includes("check")) {
  await p.evaluate(() => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); for (const g of j.goals) for (const t of g.subtasks) if (t.text === "Practice 50 wedge shots from 80 yards") { t.who = "agent"; t.type = "agent"; t.agent_id = "grok"; t.status = "check"; t.result = "Fixes done: the hole 8 image now shows the Hole 8, par 4."; t.bucket = "today"; } localStorage.setItem("orkr.ritual.v1", JSON.stringify(j)); });
}
await p.reload({ waitUntil: "load" }); await W(1800);
const info = () => p.evaluate(() => { const hit = document.querySelector(".sx-badge-hit"); const r = hit && hit.getBoundingClientRect(); return { tab: (document.querySelector("[data-sx=tab][aria-selected=true]")||{}).textContent, hit: hit ? hit.dataset.key + " top " + Math.round(r.top) + " cls " + hit.className : null, anim: hit ? getComputedStyle(hit).animationName + " " + getComputedStyle(hit).boxShadow : null }; });
await p.locator(".sx-dock [data-sx=nav][data-k=plan]").click();
for (const t of [1,2,3]) { await W(300); console.log(JSON.stringify(await info())); if (t===1) await p.screenshot({ path: "shots-badge/dbg-notes-hit.png" }); }
await b.close();
