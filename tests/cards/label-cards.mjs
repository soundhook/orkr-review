// Review card button labels, LOCAL ONLY. One-step task, 3-step task on step 1, the same task on step 3.
// Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/cards/label-cards.mjs <chromium|webkit> <phone|desktop> <light|dark>
import fs from "node:fs";
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./brief-lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev = process.argv[3] || "phone", scheme = process.argv[4] || "light";
const OUT = "/workspace/orkr-review/next-push-1212-golf-icon/screenshots/", V = eng + "-" + dev + "-" + scheme;
fs.mkdirSync(OUT, { recursive: true });
const C = mkCheck(), ok = C.ok;
const b = await launch(eng); const ctx = await ctxFor(b, eng, dev, scheme, BASE);
const p = await ctx.newPage(); const errs = watch(p);
const openRv = async () => { if (!(await p.locator(".sx-review-sheet").count()) && await p.locator(".sx-revtask [data-sx=review-open]").count()) { await p.locator(".sx-revtask [data-sx=review-open]").first().click(); await p.waitForTimeout(600); } };

const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await p.waitForTimeout(1700); };
const card = (text) => p.locator(".sx-task, .sx-aon-i", { hasText: text }).first();
const tab = async (name) => { await p.locator("button", { hasText: new RegExp("^" + name + "$") }).first().click(); await p.waitForTimeout(500); };
const seek = async (text) => { for (const k of ["today", "week", "month"]) { if (await p.locator(".sx-task, .sx-aon-i", { hasText: text }).count()) return; await p.locator("[data-sx=tab][data-k=" + k + "]").click(); await p.waitForTimeout(500); } };
const tasks = async () => p.evaluate(() => { const out = []; for (let i = 0; i < localStorage.length; i++) { try { const j = JSON.parse(localStorage.getItem(localStorage.key(i))); if (j && Array.isArray(j.goals)) j.goals.forEach((g) => (g.subtasks || []).forEach((t) => out.push({ gid: g.id, tid: t.id, text: t.text, done: !!t.done, status: t.status, steps: Array.isArray(t.steps) ? t.steps.map((s) => s.state).join(",") : "" }))); } catch (e) {} } return out; });
const find = async (text) => (await tasks()).find((x) => x.text === text);
const btnText = async (text, sel) => { const l = card(text).locator(sel).first(); return (await l.count()) ? (await l.innerText()).trim() : "(no button)"; };
const shotCard = async (text, name) => { const c = card(text); await c.scrollIntoViewIfNeeded(); await c.evaluate((e) => { const sc = document.getElementById("sx") || document.scrollingElement; const r = e.getBoundingClientRect(); sc.scrollTop += r.bottom - (window.innerHeight - 110); }); await p.waitForTimeout(300); await p.screenshot({ path: OUT + name + "-" + V + ".png" }); };
console.log("== labels " + V);
try {
await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForTimeout(1000);
await p.fill("#sx-goal-text", "Get better at golf"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await p.waitForTimeout(500);
await p.fill("#sx-task-text", "Practice 50 wedge shots from 80 yards"); await p.locator("input[name=goal]").nth(1).check(); await p.locator("button", { hasText: /^Add task$/ }).first().click(); await p.waitForTimeout(700);
await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await p.waitForTimeout(600); await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click(); await p.waitForTimeout(600);
const ag = await connectAgent(ctx, BASE, "grok"); ok(ag.got, "Grok connected"); await back();
const mcp = ag.mcp;
const lg0 = await mcp("list_goals"); const golf = lg0.goals.find((g) => g.text === "Get better at golf");

// ---- one-step task (no steps) ----
const a0 = await mcp("get_next_task"); ok(!!a0.task_id && /Practice 50 wedge/.test(a0.text), "one-step task handed out");
await mcp("report_status", { task_id: a0.task_id, goal_id: a0.goal_id, status: "working", result: "Reading your wedge notes." });
await mcp("report_status", { task_id: a0.task_id, goal_id: a0.goal_id, status: "check", result: "Wedge plan is ready: https://orkr.app/learn" });
await back(); await tab("Today"); await seek("Practice 50 wedge");
const one = await btnText("Practice 50 wedge", '[data-sx="ok"]');
ok(one === "Looks good, done", "one-step task: button reads 'Looks good, done' (got " + one + ")");
ok((await card("Practice 50 wedge").locator("[data-sx=review-change]").innerText()).trim() === "Change this", "one-step task: Change this is unchanged");
ok((await card("Practice 50 wedge").locator("[data-sx=sched-open]").innerText()).trim() === "Schedule it", "one-step task: Schedule it sits between the two");
ok(!/go on/.test(await p.evaluate(() => document.body.innerText)), "one-step task: no 'go on' anywhere on the page");
await shotCard("Practice 50 wedge", "card-onestep");
await card("Practice 50 wedge").locator('[data-sx="ok"]').first().click(); await p.waitForTimeout(2200);
await back(); const prog = await p.evaluate(() => { const t = document.body.innerText; const m = t.match(/(\d+) of (\d+)\s*\n?\s*done today/); const i = t.lastIndexOf("Done today"); return { m: m ? m[0] : "", inDone: i >= 0 && t.slice(i).includes("Practice 50 wedge") }; }); const stillOpen = await card("Practice 50 wedge").locator('[data-sx="ok"]').count();
ok((/^1 of /.test(prog.m) || prog.inDone) && stillOpen === 0, "one-step task: tapping it checks the task off (" + (prog.m.replace(/\n/g, " ") + ", listed under Done today=" + prog.inDone) + ", review button gone=" + (stillOpen === 0) + ")");

// ---- 3-step task, all agent steps ----
const plan = await mcp("add_note", { title: "Range session plan", text: "Three steps for the range.", goal_id: golf.id, as_steps: true, tasks: [
  { title: "Pick the drills", for: "agent", agent: "Grok" }, { title: "Write the practice plan", for: "agent", agent: "Grok" }, { title: "Summarize the session", for: "agent", agent: "Grok" } ] });
ok(plan.ok === true, "agent offered a 3 step plan");
await back(); await tab("Today");
await openRv(); await p.locator('[data-sx="plan-accept-steps"]').first().click(); await p.waitForTimeout(2500);
let st = await find("Range session plan"); ok(!!st && st.steps === "todo,todo,todo", "accepted as one task with 3 steps: " + (st && st.steps));
const id = st.tid, gid = st.gid;
const rep = async (status, result) => mcp("report_status", { task_id: id, goal_id: gid, status, result });
await mcp("get_next_task", { task_id: id, goal_id: gid });
await rep("working", "Picking drills.");
const c1 = await rep("check", "Drills picked: https://orkr.app/learn"); ok(c1.step === 1, "step 1 reported for review");
ok(/Looks good, next step/.test(c1.note || "") && !/go on/.test(c1.note || ""), "agent note for step 1 names 'Looks good, next step'");
await back(); await seek("Range session plan");
let lab = await btnText("Range session plan", '[data-sx="step-ok"]');
ok(lab === "Looks good, next step", "3-step task, step 1: button reads 'Looks good, next step' (got " + lab + ")");
ok(/Step 1 of 3/.test(await card("Range session plan").innerText()), "card shows Step 1 of 3");
ok((await card("Range session plan").locator("[data-sx=step-change-open]").first().innerText()).trim() === "Change this", "step card: Change this is unchanged");
await shotCard("Range session plan", "card-midstep");
// the same card inside the task sheet
await card("Range session plan").locator("[data-sx=task-open]").first().click(); await p.waitForTimeout(600);
const sheetLab = (await p.locator('.sx-task-sheet [data-sx="step-ok"]').first().innerText().catch(() => "(none)")).trim();
ok(sheetLab === "Looks good, next step", "task sheet, step 1: button reads 'Looks good, next step' (got " + sheetLab + ")");
await p.locator("button.sx-gw-x[data-sx=task-close]").first().click(); await p.waitForTimeout(400);
await card("Range session plan").locator('[data-sx="step-ok"]').first().click(); await p.waitForTimeout(2200);
st = await find("Range session plan"); ok(st.steps === "done,todo,todo" || st.steps.startsWith("done,"), "step 1 approved: hands off to the next step (" + st.steps + ")");
await back(); await seek("Range session plan");
ok(/Step 2 of 3/.test(await card("Range session plan").innerText()), "card moved to Step 2 of 3");
const nx = await mcp("get_next_task", { task_id: id, goal_id: gid }); ok(nx.step && nx.step.n === 2, "agent is handed step 2");

// step 2 is also mid-way
await rep("working", "Writing the plan.");
await rep("check", "Plan written: https://orkr.app/learn");
await back(); await seek("Range session plan");
lab = await btnText("Range session plan", '[data-sx="step-ok"]');
ok(lab === "Looks good, next step", "3-step task, step 2: button reads 'Looks good, next step' (got " + lab + ")");
await card("Range session plan").locator('[data-sx="step-ok"]').first().click(); await p.waitForTimeout(2200);
await mcp("get_next_task", { task_id: id, goal_id: gid });

// ---- step 3, the last step ----
await rep("working", "Summarizing.");
const c3 = await rep("check", "Summary ready: https://orkr.app/learn"); ok(c3.step === 3, "step 3 reported for review");
ok(/Looks good, done/.test(c3.note || "") && !/go on/.test(c3.note || ""), "agent note for the last step names 'Looks good, done'");
await back(); await seek("Range session plan");
lab = await btnText("Range session plan", '[data-sx="step-ok"]');
ok(lab === "Looks good, done", "3-step task, step 3: button reads 'Looks good, done' (got " + lab + ")");
ok(await card("Range session plan").locator("[data-sx=sched-open]").count() === 1, "3-step task, final step: Schedule it is offered");
ok(/Step 3 of 3/.test(await card("Range session plan").innerText()), "card shows Step 3 of 3");
await shotCard("Range session plan", "card-laststep");
await card("Range session plan").locator('[data-sx="step-ok"]').first().click(); await p.waitForTimeout(2500);
st = await find("Range session plan"); ok(!!st && (st.done || st.steps === "done,done,done"), "last step approved: the task is checked off (done=" + (st && st.done) + ", steps " + (st && st.steps) + ")");
const body = await p.evaluate(() => document.body.innerText);
ok(!/go on/.test(body), "no 'go on' anywhere on the page at the end");
ok(!/[\u2013\u2014]/.test(body), "no dashes in page copy");
ok(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.slice(0, 2).join(" | ") : ""));
} catch (e) { ok(false, "exception: " + String(e).split("\n")[0]); }
console.log("RESULT " + V + " pass " + C.pass + " fail " + C.fail);
await b.close();
