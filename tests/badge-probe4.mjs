// Probe: what does the Plan badge count, and where does tapping Plan go? LOCAL ONLY.
import { launch, ctxFor, watch, connectAgent } from "./cards/brief-lib.mjs";
import { seedPlanInPage, addNotes } from "./fixtures/busy-shape.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const MODE = "check+notes";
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
const info = () => p.evaluate(() => { const hit = document.querySelector(".sx-badge-hit"); const r = hit && hit.getBoundingClientRect(); return { se: Math.round(document.scrollingElement.scrollTop), sx: document.querySelector("#sx").scrollTop, y: Math.round(scrollY), hitTop: hit ? Math.round(r.top) : null }; });
await p.locator("[data-sx=tab][data-k=week]:visible").first().click(); await W(500);
await p.locator(".sx-sugline", { hasText: /waiting for your OK/ }).first().click();
for (let t=0;t<8;t++) { await W(500); console.log("line", t, JSON.stringify(await info())); }
await p.locator("[data-sx=tab][data-k=goals]:visible").first().click(); await W(500);
await p.locator(".sx-dock [data-sx=nav][data-k=plan]").click();
for (let t=0;t<8;t++) { await W(500); console.log("goals", t, JSON.stringify(await info())); }
await p.locator("[data-sx=tab][data-k=today]:visible").first().click(); await W(500);
await p.evaluate(() => scrollTo(0, 1500)); await W(400); console.log("scrolled", JSON.stringify(await info()));
await p.locator(".sx-dock [data-sx=nav][data-k=plan]").click();
for (let t=0;t<8;t++) { await W(500); console.log("scr", t, JSON.stringify(await info())); }
await b.close();
