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

const taskState = () => p.evaluate(() => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); for (const g of j.goals) for (const t of g.subtasks) if (t.id === "s150") return { done: t.done, status: t.status, rounds: (t.rounds||[]).map(r=>r.kind) }; });
const info = async (tag) => { const btns = await p.evaluate(() => Array.from(document.querySelectorAll('[data-sx="ok"]')).filter(b => b.offsetParent !== null).map(b => { const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2); return { t: b.dataset.t, y: Math.round(r.top), hit: top ? (top.closest('[data-sx]') || top).outerHTML.slice(0, 120) : null }; })); console.log(tag, JSON.stringify(await taskState()), JSON.stringify(btns)); };
if (MODE.startsWith("sheet")) { await p.locator('[data-sx="task-open"][data-t="s150"]').first().click(); await W(900); }
if (MODE.endsWith("mt")) { await p.locator('[data-sx="mt-open"][data-t="s150"]:visible').first().click(); await W(900); }
if (MODE.endsWith("mt") && process.argv[4] === "made") { await p.evaluate(() => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); const g = j.goals.find(g => g.text === "ORKestrate"); g.subtasks.push({ id: "s153", text: "Not built yet", who: "agent", agent_id: g.subtasks.find(t=>t.id==="s150").agent_id, status: "assigned", done: false, rounds: [], notes: [], priority: "med", bucket: "today", mt_from: g.id + "/s150", mt_i: 0 }); localStorage.setItem("orkr.ritual.v1", JSON.stringify(j)); }); await p.reload({ waitUntil: "load" }); await W(1500); if (MODE.startsWith("sheet")) { await p.locator('[data-sx="task-open"][data-t="s150"]').first().click(); await W(900); } await p.locator('[data-sx="mt-open"][data-t="s150"]:visible').first().click(); await W(900); }
await info("before");
console.log("mt panel", await p.evaluate(() => { const m = document.querySelector('.sx-mt'); return m ? m.innerText.replace(/\n/g, ' | ') : null; }));
await p.screenshot({ path: "/workspace/paste-deadend/shots/before-" + MODE + "-" + eng + ".png" });
const okb = p.locator('[data-sx="ok"][data-t="s150"]:visible').first();

if (MODE === "change") {
  await p.locator('[data-sx="review-change"]:visible').first().click(); await W(700);
  await p.screenshot({ path: "/workspace/paste-deadend/shots/change-open-" + eng + ".png" });
  const ta = p.locator('.sx-reply textarea:visible').first(); await ta.fill("Not built yet, keep working on it");
  await p.locator('.sx-reply button[type=submit]:visible').first().click(); await W(1500);
  console.log("after change", JSON.stringify(await taskState()));
  console.log("pill", await p.evaluate(() => Array.from(document.querySelectorAll('.sx-pill')).map(x=>x.textContent.trim()).filter(Boolean).slice(0,8)));
  await p.screenshot({ path: "/workspace/paste-deadend/shots/change-sent-" + eng + ".png" });
}
if (MODE.endsWith("chatreply")) {
  const ta = p.locator('form[data-sx-form="step-reply"] textarea:visible').first(); await ta.fill("Move to next week to do");
  await p.locator('form[data-sx-form="step-reply"] button[type=submit]:visible').first().click(); await W(1800);
  console.log("after chat reply", JSON.stringify(await taskState()));
  await p.screenshot({ path: "/workspace/paste-deadend/shots/chatreply-" + eng + ".png" });
}
console.log("errs", errs);
await b.close();
