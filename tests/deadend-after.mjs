import { launch, ctxFor, watch, connectAgent } from "./cards/brief-lib.mjs";
import { seedPlanInPage, addNotes } from "./fixtures/busy-shape.mjs";
const BASE = "http://127.0.0.1:8988";
const eng = process.argv[2] || "chromium"; const MODE = process.argv[3] || "card";
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch(eng); const ctx = await ctxFor(b, eng, "phone", "light", BASE); const p = await ctx.newPage(); const errs = watch(p); p.setDefaultTimeout(9000);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(1700); };
await fetch(BASE + "/__reset-limits");
await p.goto(BASE + "/", { waitUntil: "load" }); await W(1000);
await p.fill("#sx-goal-text", "ORKestrate"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(500);
await p.fill("#sx-task-text", "Find 3 bounce houses under $300"); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700);
await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await W(500); await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click(); await W(600);
const ag = await connectAgent(ctx, BASE, "grok"); await back(); await back();
const gid = (await ag.mcp("list_goals")).goals.find((g) => g.text === "ORKestrate").id;
await p.evaluate(seedPlanInPage); await addNotes(ag.mcp, gid); await back(); await back();
// add the paste task via UI
const add = await p.evaluate(() => { const R = window.OrkrRitual || window.Ritual; return Object.keys(window).filter(k => /orkr|ritual/i.test(k)); });
console.log("globals", add);
const st = await p.evaluate(() => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); const g = j.goals.find(g => g.text === "ORKestrate"); g.subtasks.push({ id: "s150", text: "Paste images in notes", who: "agent", agent_id: "grok", status: "assigned", done: false, rounds: [], notes: ["Idea from the owner, Dec 14: let people paste images into ORKr notes (screenshots, photos)."], priority: "med", bucket: "today", offer_set: true, top3_pick: new Date().toLocaleDateString("en-CA") }); localStorage.setItem("orkr.ritual.v1", JSON.stringify(j)); return g.id; });
await p.reload({ waitUntil: "load" }); await W(1500);
console.log("goal", st);
const w = await ag.mcp("report_status", { task_id: "s150", goal_id: st, status: "working", result: "Working on it" }); console.log("working", JSON.stringify(w).slice(0, 200));
const c = await ag.mcp("report_status", { task_id: "s150", goal_id: st, status: "check", result: "Not built yet. You approved the design on Dec 14 at 11:19 PM PT: a goal gets a Make a widget row right under Save. Then you pick connectors, ORKr makes the widget (progress, next step, live numbers), and you add it to your Home Screen. Building waits until the bug fixes you pushed are live, which is the order you set. As of 1:30 AM PT the Gemini card and the beehiiv link fix are still being tested and are not live." });
console.log("check", JSON.stringify(c).slice(0, 300));
await back(); await back(); await p.reload({ waitUntil: "load" }); await W(1800);
await p.screenshot({ path: "/workspace/paste-deadend/shots/repro-1-" + eng + ".png", fullPage: true });
console.log("stored", await p.evaluate(() => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); for (const g of j.goals) for (const t of g.subtasks) if (t.id === "s150") return JSON.stringify({g:g.id, done:t.done, status:t.status, who:t.who, agent:t.agent_id, res:(t.result||"").slice(0,60), top3:t.top3_pick}); }));


const taskState = () => p.evaluate(() => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); for (const g of j.goals) for (const t of g.subtasks) if (t.id === "s150") return { done: t.done, status: t.status, progress: (t.progress||"").slice(0,50), result: (t.result||"").slice(0,50) }; });
const pill = () => p.evaluate(() => { const li = Array.from(document.querySelectorAll('li.sx-task')).find(x => /Paste images in notes/.test(x.innerText)); return li ? li.innerText.replace(/\n+/g, ' | ').slice(0, 300) : null; });
console.log("after unfinished check report:", JSON.stringify(await taskState()), "|", await pill());
const lg = (await ag.mcp("list_goals")); const srv = lg.goals.flatMap(g => (g.tasks||[]).map(t => ({g: g.id, ...t}))).find(t => t.id === "s150"); console.log("server:", JSON.stringify(srv));
await p.screenshot({ path: "/workspace/paste-deadend/shots/after-unfinished-" + eng + ".png", fullPage: false });
// existing stuck task: put it back to check with the unfinished result locally (as reported before the fix), reload
await p.evaluate(() => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); for (const g of j.goals) for (const t of g.subtasks) if (t.id === "s150") { t.status = "check"; t.result = "Not built yet. You approved the design on Dec 14."; delete t.progress; } localStorage.setItem("orkr.ritual.v1", JSON.stringify(j)); });
await p.reload({ waitUntil: "load" }); await W(1800); await back();
console.log("existing stuck after reload:", JSON.stringify(await taskState()), "|", await pill());
await p.screenshot({ path: "/workspace/paste-deadend/shots/stuck-fixed-" + eng + ".png", fullPage: false });
// agent finishes for real
const c2 = await ag.mcp("report_status", { task_id: "s150", goal_id: srv.g, status: "check", result: "Built and live: pasting a picture into a note shows a thumbnail. Checked on your plan." });
await back(); await back(); await p.reload({ waitUntil: "load" }); await W(1800);
console.log("after real finish:", JSON.stringify(await taskState()), "|", await pill());
await p.screenshot({ path: "/workspace/paste-deadend/shots/real-finish-" + eng + ".png", fullPage: false });
const okb = p.locator('[data-sx="ok"][data-t="s150"]:visible').first();
await okb.scrollIntoViewIfNeeded(); await okb.dblclick(); await W(1800);
console.log("after double tap Looks good done:", JSON.stringify(await taskState()));
const dt = await p.evaluate(() => { const d = document.querySelector('.sx-done-today, [class*=done]'); return /Paste images in notes/.test(document.body.innerText); });
console.log("in page text:", dt, "done today:", (await p.evaluate(() => document.body.innerText)).match(/\d+ of \d+\s*done today/)?.[0]);
await p.reload({ waitUntil: "load" }); await W(1500);
console.log("after reload:", JSON.stringify(await taskState()));
await p.screenshot({ path: "/workspace/paste-deadend/shots/done-" + eng + ".png", fullPage: true });
console.log("errs", errs);
await b.close();
