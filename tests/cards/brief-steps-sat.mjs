
// Lakeside Golf Club flow e2e, LOCAL ONLY. One task with steps (task chat, ask_user buttons, approvals, answers given in chat), plus the plain task ask_user flow.
// Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/brief-steps.mjs <chromium|webkit> <phone|desktop> <light|dark>
import fs from "node:fs";
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./brief-lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev = process.argv[3] || "phone", scheme = process.argv[4] || "light";
const OUT = "/workspace/orkr-review/next-push-1212-golf-icon/tests/cards/out/", V = eng + "-" + dev + "-" + scheme;
const C = mkCheck(), ok = C.ok; let shotN = 0;
const b = await launch(eng); const ctx = await ctxFor(b, eng, dev, scheme, BASE);
await ctx.addInitScript(() => { const R = Date, off = 864e5; class D extends R { constructor(...a) { if (a.length === 0) super(R.now() - off); else super(...a); } static now() { return R.now() - off; } } window.Date = D; });
const p = await ctx.newPage(); const errs = watch(p);
const txt = async () => (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, " | ");
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await p.waitForTimeout(1600); };
const shot = async (name) => { shotN++; await p.screenshot({ path: OUT + "steps-" + V + "-" + String(shotN).padStart(2, "0") + "-" + name + ".png" }); };
const tab = async (name) => { await p.locator("button", { hasText: new RegExp("^" + name + "$") }).first().click(); await p.waitForTimeout(500); };
const fmt = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const plusDays = (n) => { const d = new Date(Date.now() - 864e5); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const D1 = fmt(plusDays(1)), D2 = fmt(plusDays(2)), D2w = plusDays(2).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const briefs = {};
await ctx.addInitScript(() => { window.__ho = []; const f = window.fetch; window.fetch = async function (u, o) { const res = await f.apply(this, arguments); try { if (String(u).endsWith("/api/handoff")) { const j = await res.clone().json().catch(() => null); let req = null; try { req = JSON.parse(o.body); } catch (e) { req = null; } window.__ho.push({ op: req && req.op, action: req && req.action, res: j, code: res.status }); } } catch (e) { /* none */ } return res; }; });
const hos = async () => p.evaluate(() => window.__ho || []);
const tasks = async () => p.evaluate(() => { const out = []; for (let i = 0; i < localStorage.length; i++) { try { const j = JSON.parse(localStorage.getItem(localStorage.key(i))); if (j && Array.isArray(j.goals)) j.goals.forEach((g) => (g.subtasks || []).forEach((t) => out.push({ gid: g.id, gtext: g.text, tid: t.id, text: t.text, who: t.who, status: t.status, done: !!t.done, steps: t.steps ? t.steps.map((s) => s.state).join(",") : "", hasAsk: !!t.ask, chat: (t.chat || []).length }))); } catch (e) { /* skip */ } } return out; });
const find = async (text) => (await tasks()).find((x) => x.text === text);
const card = (text) => p.locator(".sx-task, .sx-aon-i", { hasText: text }).first();
const dashes = async (sel) => { const t = await p.evaluate((s) => Array.from(document.querySelectorAll(s)).map((e) => e.innerText).join(" "), sel); return !/[\u2014\u2013]|\britual\b|\bprep\b/i.test(t); };
const openSheet = async (text) => { await card(text).locator("[data-sx=task-open]").first().click(); await p.waitForTimeout(500); };
const seek = async (text) => { for (const k of ["today", "week", "month"]) { if (await p.locator(".sx-task, .sx-aon-i", { hasText: text }).count()) return; await p.locator("[data-sx=tab][data-k=" + k + "]").click(); await p.waitForTimeout(500); } };
const closeSheet = async () => { await p.locator("button.sx-gw-x[data-sx=task-close]").first().click(); await p.waitForTimeout(400); };
const NEW = "ask-new";
console.log("== steps " + V + " dates " + D1 + " " + D2);
try {
p.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.log("CONSOLE", m.type(), m.text().slice(0, 300)); }); await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForTimeout(1000);
await p.fill("#sx-goal-text", "Get better at golf"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await p.waitForTimeout(500);
await p.fill("#sx-task-text", "Practice 50 wedge shots from 80 yards"); await p.locator("input[name=goal]").nth(1).check(); await p.locator("button", { hasText: /^Add task$/ }).first().click(); await p.waitForTimeout(700);
await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await p.waitForTimeout(600); await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click(); await p.waitForTimeout(600);
const ag = await connectAgent(ctx, BASE, "grok"); ok(ag.got, "Grok connected"); await back();
let calls = 0; const mcp = async (n, a) => { if (++calls % 20 === 0) await fetch(BASE + "/__reset-limits"); return ag.mcp(n, a); };
const lg0 = await mcp("list_goals"); const golf = lg0.goals.find((g) => g.text === "Get better at golf");
const tools = await ag.rpc("tools/list", {}); const names = (tools.result.tools || []).map((t) => t.name);
ok(names.slice().sort().join(",") === "add_note,ask_user,get_next_task,list_goals,report_status", "tools/list has the five tools: " + names.join(","));
// ---------- Flow C: ask_user on a plain task ----------
const a0 = await mcp("get_next_task"); const plainId = a0.task_id; ok(!!plainId && /Practice 50 wedge/.test(a0.text), "plain task handed out");
ok(a0.answer === undefined, "no answer field before a question");
await mcp("report_status", { task_id: plainId, goal_id: a0.goal_id, status: "working", result: "Reading your wedge notes." });
await back(); await tab("Today");
ok(/Grok working/.test(await card("Practice 50 wedge").innerText()) && /Reading your wedge notes/.test(await card("Practice 50 wedge").innerText()), "plain task shows Agent working with the latest result line");
await shot("plain-agent-working");
// validation
const bad = async (args, why) => { const r = await mcp("ask_user", { task_id: plainId, goal_id: a0.goal_id, ...args }); ok(!!r.error, "ask_user refuses " + why + (r.error ? " (" + String(r.error).slice(0, 50) + ")" : "")); };
await bad({ question: "Which?", options: ["Only one"] }, "1 option");
await bad({ question: "Which?", options: ["a", "b", "c", "d", "e"] }, "5 options");
await bad({ question: "", options: ["a", "b"] }, "an empty question");
await bad({ question: "x".repeat(301), options: ["a", "b"] }, "a 301 character question");
await bad({ question: "Which?", options: ["a", "b".repeat(41)] }, "an option over 40 characters");
await bad({ question: "Which?", options: ["Same", "same"] }, "duplicate options");
const unk = await mcp("ask_user", { task_id: "nope", question: "Which?", options: ["a", "b"] }); ok(!!unk.error, "ask_user refuses an unknown task");
const qa = await mcp("ask_user", { task_id: plainId, goal_id: a0.goal_id, question: "Which distance device should I plan around?", options: ["Rangefinder", "Laser", "No device"] });
ok(qa.ok === true && qa.status === "your_move" && qa.options.length === 3, "ask_user stores the question (3 options)");
const held0 = await mcp("get_next_task", { task_id: plainId, goal_id: a0.goal_id }); ok(held0.task === null && held0.reason === "waiting_for_answer", "get_next_task says waiting_for_answer while the question is open");
const none0 = await mcp("get_next_task"); ok(none0.task === null || none0.task_id !== plainId, "the open question task is not handed out by a plain get_next_task");
await back(); await tab("Today");
const c0 = await card("Practice 50 wedge").innerText();
ok(/Your move/.test(c0) && /Which distance device/.test(c0), "task shows the Your move badge and the question");
for (const l of ["Rangefinder", "Laser", "No device"]) ok(await card("Practice 50 wedge").locator("button.sx-ask-opt", { hasText: l }).count() === 1, "answer button " + l);
ok(!/Grok working/.test(c0), "no Agent working line while a question is open");
await shot("plain-question"); ok(await dashes(".sx-ask,.sx-pill,.sx-aw,.sx-answered"), "no dashes or banned words in the question card");
await card("Practice 50 wedge").locator("button.sx-ask-opt", { hasText: "Laser" }).click(); await p.waitForTimeout(1500);
const c1 = await card("Practice 50 wedge").innerText(); ok(/You answered: Laser/.test(c1) && !/Your move/.test(c1), "tap records the answer and clears Your move");
await shot("plain-answered");
const got = await mcp("get_next_task", { task_id: plainId, goal_id: a0.goal_id }); ok(got.task_id === plainId && got.answer === "Laser", "get_next_task returns the task with answer: Laser");
ok(/answered your question.*Laser/.test(got.brief), "the brief carries the answer"); briefs.plain_answered = got.brief;
await mcp("report_status", { task_id: plainId, goal_id: a0.goal_id, status: "working", result: "Planning around the laser." });
const got2 = await mcp("get_next_task", { task_id: plainId, goal_id: a0.goal_id }); ok(got2.answer === undefined || got2.reason === "already_working", "the answer is used up after the next report");
// answered in chat
await mcp("ask_user", { task_id: plainId, goal_id: a0.goal_id, question: "Should the drills be short or long?", options: ["Short", "Long"] });
await back(); ok(/Your move/.test(await card("Practice 50 wedge").innerText()), "second question shows Your move");
const rc = await mcp("report_status", { task_id: plainId, goal_id: a0.goal_id, status: "working", result: "Answered in chat: Short" }); ok(rc.ok === true && rc.question_cleared === true, "report_status Answered in chat clears the question");
await back(); const c2 = await card("Practice 50 wedge").innerText();
ok(!/Your move/.test(c2) && /Grok working/.test(c2) && /Answered in chat: Short/.test(c2), "badge cleared, Agent working with latest line 'Answered in chat: Short'");
await shot("plain-answered-in-chat");
// ---------- Flow A: Lakeside Golf Club, one task with steps ----------
const plan = await mcp("add_note", { title: "Golf weekend", text: "Build the Page, review it, play the round, post it, then recap.", goal_id: golf.id, as_steps: true, tasks: [
  { title: "Build the Page", details: "A one page scorecard for Lakeside Golf Club, white tees", for: "agent", agent: "Grok" },
  { title: "Review the Page" },
  { title: "Play the round", details: "Lakeside Golf Club, white tees", when: D1 },
  { title: "Post on X" },
  { title: "Recap the round", for: "agent", agent: "Grok", when: D2 } ] });
ok(plan.ok === true && plan.tasks === 5, "agent offered the Lakeside Golf Club plan (5 items, as_steps)");
await back(); await tab("Today");
const accS = p.locator('[data-sx="plan-accept-steps"]'); ok(await accS.count() > 0, "plan shows Accept as one task with steps (as_steps)");
ok(await p.locator('[data-sx="plan-accept"]').count() > 0, "and still offers Accept as separate tasks");
await shot("oak-plan-offered");
await accS.first().click(); await p.waitForTimeout(2500);
let oak = await find("Golf weekend"); ok(!!oak && oak.steps === "todo,todo,todo,todo,todo", "accepted as one task with 5 steps");
ok(oak && oak.who === "agent", "the task mirrors step 1 (agent)");
const hs = await hos(); const created = hs.filter((x) => x.op === "set" && x.res && x.res.state && x.res.state.of === 5); ok(created.length >= 1 && created[0].res.state && created[0].res.state.of === 5, "the server copy was created with 5 steps");
ok(created.length && !("wake" in created[0].res && created[0].res.wake === "queued"), "no wake is possible locally (no wake link): " + (created[0] && created[0].res.wake));
const ct = await card("Golf weekend").innerText(); ok(/Step 1 of 5/.test(ct) && /Build the Page/.test(ct), "card shows Step 1 of 5 and the current step");
await shot("oak-accepted");
const oakId = oak.tid, oakGoal = oak.gid;
// agent gets step 1
const g1 = await mcp("get_next_task", { task_id: oakId, goal_id: oakGoal }); ok(g1.task_id === oakId && g1.step && g1.step.n === 1 && g1.step.of === 5, "get_next_task returns step 1 of 5");
ok(/Step 1 of 5: Build the Page/.test(g1.brief) && /Steps after this: 2\. Review the Page; 3\. Play the round; 4\. Post on X; 5\. Recap the round/.test(g1.brief), "brief names the step and the steps after it"); briefs.oak_step1 = g1.brief;
await mcp("report_status", { task_id: oakId, goal_id: oakGoal, status: "working" });
await back(); const c3 = await card("Golf weekend").innerText(); ok(/Grok working/.test(c3), "step shows Agent working after the agent reports working");
await mcp("report_status", { task_id: oakId, goal_id: oakGoal, status: "working", result: "Drafting the scorecard layout." }); await back();
ok(/Drafting the scorecard layout/.test(await card("Golf weekend").innerText()), "Agent working shows the latest result line");
await shot("oak-agent-working");
// question on a step moves the task to the top
const qs = await mcp("ask_user", { task_id: oakId, goal_id: oakGoal, question: "Use the front nine or all eighteen holes?", options: ["Front nine", "All eighteen"] }); ok(qs.ok === true, "agent asks on the step");
await back();
const order = await p.evaluate(() => Array.from(document.querySelectorAll(".sx-task h3")).map((e) => e.innerText.trim()));
ok(/Golf weekend/.test(order[0]) , "Your move task sorts to the top of Today (first: " + order[0] + ")");
const c4 = await card("Golf weekend").innerText(); ok(/Your move/.test(c4) && /front nine or all eighteen/.test(c4), "step question shows with the Your move badge");
await shot("oak-your-move");
await openSheet("Golf weekend"); await p.waitForTimeout(300);
const sh = await p.locator(".sx-task-sheet").innerText();
ok(/Step 1 of 5/.test(sh) && /Task chat/.test(sh) && /Use the front nine/.test(sh) && /Agent working|Started/.test(sh), "sheet shows the steps, the task chat with the question, and a state for step 1");
ok(await p.locator(".sx-task-sheet form[data-sx-form=step-reply] textarea").count() === 1, "sheet has a reply field");
await p.locator(".sx-task-sheet").evaluate((e) => { e.scrollTop = 0; }); await shot("oak-sheet-question");
// answer by typing in the reply field (counts as the answer)
await p.fill(".sx-task-sheet form[data-sx-form=step-reply] textarea", "All eighteen, please"); await p.locator(".sx-task-sheet form[data-sx-form=step-reply] button[type=submit]").click(); await p.waitForTimeout(1500);
const ch1 = await p.locator(".sx-task-sheet").innerText(); ok(/All eighteen, please/.test(ch1) && !/Which|Use the front nine or all eighteen holes\?\s*Front nine/.test("") , "the typed reply shows in the task chat");
const g2 = await mcp("get_next_task", { task_id: oakId, goal_id: oakGoal }); ok(g2.answer === "All eighteen, please", "typed reply counts as the answer: get_next_task answer = " + g2.answer);
await p.locator(".sx-task-sheet").evaluate((e) => { e.scrollTop = e.scrollHeight; }); await shot("oak-sheet-chat");
await closeSheet();
await mcp("report_status", { task_id: oakId, goal_id: oakGoal, status: "working", result: "Building all 18 holes." });
// agent finishes step 1: needs your OK
const chk = await mcp("report_status", { task_id: oakId, goal_id: oakGoal, status: "check", result: "Page is ready: orkr.app/oak-creek (18 holes, white tees)." }); ok(chk.ok === true && chk.status === "check" && chk.step === 1, "agent reports step 1 done: needs OK");
const noMore = await mcp("get_next_task", { task_id: oakId, goal_id: oakGoal }); ok(noMore.task === null && noMore.reason === "waiting_for_review", "nothing is handed out while the step needs your OK");
await back(); const c5 = await card("Golf weekend").innerText();
ok(/finished\. Your OK/.test(c5) && /Looks good, next step/.test(c5) && /Change this/.test(c5) && /orkr\.app\/oak-creek/.test(c5), "card shows the result with Looks good, next step and Change this");
await shot("oak-needs-ok"); ok(await dashes(".sx-ask,.sx-pill,.sx-stepline,.sx-aw"), "no dashes in the OK card");
// Change this
await card("Golf weekend").locator("button", { hasText: "Change this" }).click(); await p.waitForTimeout(600);
ok(await p.locator(".sx-task-sheet").count() === 1 && /What should change\?/.test(await p.locator(".sx-task-sheet").innerText()), "Change this opens the task chat with the reply field");
await p.fill(".sx-task-sheet form[data-sx-form=step-reply] textarea", "Add the tee times for Sunday."); await shot("oak-change-in-chat");
await p.locator(".sx-task-sheet form[data-sx-form=step-reply] button[type=submit]").click(); await p.waitForTimeout(1500);
ok(/Add the tee times for Sunday/.test(await p.locator(".sx-task-sheet").innerText()), "the change shows in the task chat");
await closeSheet();
const g3 = await mcp("get_next_task", { task_id: oakId, goal_id: oakGoal }); ok(g3.task_id === oakId && g3.status === "redo" && /Sent back, change this: Add the tee times/.test(g3.brief), "Change this sends step 1 back with the note"); briefs.oak_sent_back = g3.brief;
ok(/Step 1 of 5/.test(g3.brief), "still step 1 of 5");
await mcp("report_status", { task_id: oakId, goal_id: oakGoal, status: "working", result: "Adding tee times." });
await mcp("report_status", { task_id: oakId, goal_id: oakGoal, status: "check", result: "Added Sunday tee times to the Page: orkr.app/oak-creek" });
await back(); ok(/Looks good, next step/.test(await card("Golf weekend").innerText()), "second result needs OK again");
// approve in chat (report_status), step 2 is yours
const ap = await mcp("report_status", { task_id: oakId, goal_id: oakGoal, status: "working", result: "Answered in chat: Looks good, go on" }); ok(ap.ok === true && /Approved in chat/.test(ap.note) && ap.step === 2, "approval given in chat moves to step 2: " + String(ap.note).slice(0, 80));
await back(); const c6 = await card("Golf weekend").innerText();
ok(/Step 2 of 5/.test(c6) && /Review the Page/.test(c6) && /I did this/.test(c6), "page follows: Step 2 of 5, your step, I did this");
const y2 = await mcp("get_next_task", { task_id: oakId, goal_id: oakGoal }); ok(y2.task === null && y2.reason === "not_yet" && /Review the Page/.test(y2.waits_for || ""), "agent step 5 waits: get_next_task says not_yet, waits_for Review the Page");
await shot("oak-your-step");
// the person edits steps; an agent can only suggest one
await openSheet("Golf weekend");
await p.locator(".sx-task-sheet [data-sx=step-add-open]").click(); await p.waitForTimeout(300);
await p.fill(".sx-task-sheet form[data-sx-form=step-add] input[name=text]", "Book a Sunday tee time"); await p.locator(".sx-task-sheet form[data-sx-form=step-add] button[type=submit]").click(); await p.waitForTimeout(1500);
let st6 = await p.locator(".sx-task-sheet").innerText(); ok(/Book a Sunday tee time/.test(st6) && /Step 2 of 6/.test(st6), "person adds a step (now 6 steps)");
await p.locator('.sx-task-sheet [data-sx=step-up][aria-label="Move up: Book a Sunday tee time"]').click(); await p.waitForTimeout(1500);
const ord6 = await p.evaluate(() => Array.from(document.querySelectorAll(".sx-task-sheet .sx-st-t")).map((e) => e.textContent));
ok(ord6[4] === "Book a Sunday tee time" && ord6[5] === "Recap the round", "person moves it up before the recap: " + ord6.join(" / "));
await p.locator(".sx-task-sheet").evaluate((e) => { e.scrollTop = 0; }); await shot("oak-sheet-edit");
await p.locator('.sx-task-sheet [data-sx=step-drop][aria-label="Drop step: Book a Sunday tee time"]').click(); await p.waitForTimeout(1500);
ok(/Step 2 of 5/.test(await p.locator(".sx-task-sheet").innerText()), "person drops it again (back to 5 steps)");
await closeSheet();
const sug = await mcp("add_note", { task_id: oakId, goal_id: oakGoal, as_step: true, title: "Print the scorecard", text: "Print the scorecard", for: "you" }); ok(sug.ok === true, "agent suggests a step with add_note as_step " + JSON.stringify(sug).slice(0, 160));
const tryAdd = await mcp("report_status", { task_id: oakId, goal_id: oakGoal, status: "working", result: "x" }); ok(tryAdd.ignored === true, "an agent cannot change the person's step (report ignored)");
{ const mk = await p.evaluate(() => { const out = { marks: [], anyA: false, title: "", oakBadge: "" }; document.querySelectorAll(".sx-task").forEach((li) => { const m = li.querySelector(".sx-check .sx-minidot"); const b = li.querySelector(".sx-check"); const h = (li.querySelector("h3") || {}).innerText || ""; if (m) { out.marks.push(h.trim().slice(0, 30) + "=" + m.textContent); if (m.textContent === "A") out.anyA = true; if (b.title) out.title = b.title; } if (/Golf weekend/.test(h)) out.oakBadge = Array.from(li.querySelectorAll(".sx-meta .sx-pill")).map((x) => x.textContent).join("|"); }); return out; }); ok(!mk.anyA && mk.marks.some((x) => /=G$/.test(x)) && mk.title === "Set to Grok", "agent circle shows G with Set to Grok label, never a plain A " + JSON.stringify(mk)); ok(/Your move/.test(mk.oakBadge) && /Step 2 of 5/.test(mk.oakBadge), "multi-step card shows whose move next to the step count " + mk.oakBadge); }
await back(); await p.waitForSelector(".sx-sugstep", { timeout: 12000 }).catch(() => {}); console.log("DBG", JSON.stringify(await p.evaluate(() => ({ mem: (() => { const S = window.OrkrRitualUI && window.OrkrRitualUI.state && window.OrkrRitualUI.state(); if (!S) return "no RUI"; const t = S.goals.flatMap((g) => g.subtasks || []).find((x) => x.text === "Golf weekend"); return t ? { sug: (t.suggest || []).length, keys: Object.keys(t).join(",") } : "no task"; })(), keys: Object.keys(localStorage).map((k) => k + ":" + (localStorage.getItem(k) || "").includes("Print the scorecard")), n: document.querySelectorAll(".sx-sugstep").length, cards: Array.from(document.querySelectorAll(".sx-task")).filter((e) => /Golf weekend/.test(e.innerText)).map((e) => e.className + " | " + e.innerText.slice(0, 200).split(String.fromCharCode(10)).join(" ~ ")) })))); await card("Golf weekend").locator("[data-sx=task-more]").click(); await p.waitForTimeout(300); console.log("DBG2", await p.evaluate(() => document.querySelectorAll(".sx-sugstep").length), await p.evaluate(() => { const li = Array.from(document.querySelectorAll(".sx-task")).find((e) => /Golf weekend/.test(e.innerText)); return li ? li.innerHTML.length + " " + /sugstep/.test(li.innerHTML) : "none"; })); await card("Golf weekend").locator("[data-sx=task-more]").click(); await p.waitForTimeout(300); const cs = await card("Golf weekend").innerText(); ok(/suggests a step/.test(cs) && /Print the scorecard/.test(cs), "suggested step shows on the task with Add step " + oakId + " " + JSON.stringify(await p.evaluate(() => { for (let i = 0; i < localStorage.length; i++) { try { const j = JSON.parse(localStorage.getItem(localStorage.key(i))); if (j && Array.isArray(j.goals)) { const ts = j.goals.flatMap((g) => (g.subtasks || []).map((x) => ({ g: g.id, id: x.id, text: x.text, done: !!x.done, steps: Array.isArray(x.steps) ? x.steps.length : 0, sug: (x.suggest || []).length }))).filter((x) => /Lakeside Golf Club/.test(x.text)); return ts; } } catch (e) {} } return null; })).slice(0, 400));
await shot("oak-suggested-step");
await card("Golf weekend").locator("button", { hasText: "Add step" }).click(); await p.waitForTimeout(1500);
const oakS = await find("Golf weekend"); ok(oakS.steps.split(",").length === 6 && !/suggests a step/.test(await card("Golf weekend").innerText()), "one tap adds the suggested step (6 steps)");
await openSheet("Golf weekend"); await p.locator('.sx-task-sheet [data-sx=step-drop][aria-label="Drop step: Print the scorecard"]').click(); await p.waitForTimeout(1500); await closeSheet();
ok((await find("Golf weekend")).steps.split(",").length === 5, "dropped again, Lakeside Golf Club is back to its 5 steps");
// step 2 by the button, step 3 by the circle (dated for tomorrow), step 4
await card("Golf weekend").locator("button", { hasText: "I did this" }).click(); await p.waitForTimeout(1500);
ok(!(await p.locator(".sx-task", { hasText: "Golf weekend" }).count()), "a step dated tomorrow leaves Today");
await p.locator("[data-sx=tab][data-k=week]").click(); await p.waitForTimeout(600);
let c7 = await card("Golf weekend").innerText(); ok(/Step 3 of 5/.test(c7) && /Play the round/.test(c7), "I did this moves to Step 3 of 5, Play the round");
await shot("oak-play-round");
await card("Golf weekend").locator("button.sx-check").click(); await p.waitForTimeout(1500);
await seek("Golf weekend"); c7 = await card("Golf weekend").innerText(); ok(/Step 4 of 5/.test(c7) && /Post on X/.test(c7), "the circle finishes your step: Step 4 of 5, Post on X");
await seek("Golf weekend"); await card("Golf weekend").locator("button", { hasText: "I did this" }).click(); await p.waitForTimeout(1500);
const lastSet = (await hos()).filter((x) => x.action === "done").pop(); ok(lastSet && lastSet.res && lastSet.res.held === true && !lastSet.res.wake, "step 5 is held (recap day is ahead): no wake");
await seek("Golf weekend"); c7 = await card("Golf weekend").innerText(); ok(/Step 5 of 5/.test(c7) && /Recap the round/.test(c7) && new RegExp("Starts " + D2w.replace(" ", "\\s")).test(c7), "card shows Step 5 of 5 and Starts " + D2w);
const ny = await mcp("get_next_task", { task_id: oakId, goal_id: oakGoal }); ok(ny.task === null && ny.reason === "not_yet" && ny.starts_on === D2, "get_next_task holds the recap until " + D2 + " (not_yet)");
const ny2 = await mcp("get_next_task"); ok(ny2.task === null || ny2.task_id !== oakId, "a plain get_next_task does not hand out the held recap");
await shot("oak-recap-held");
await seek("Golf weekend"); await openSheet("Golf weekend"); const sh2 = await p.locator(".sx-task-sheet").innerText();
ok((sh2.match(/Done/g) || []).length >= 4 && /Starts/.test(sh2) && /Approved step 1|Answered in chat: Looks good/.test(sh2) && /Finished step 2/.test(sh2), "sheet: four steps Done, recap held, chat shows the approvals " + sh2.replace(/\n+/g, " | ").slice(-900));
await p.locator(".sx-task-sheet").evaluate((e) => { e.scrollTop = 0; }); await shot("oak-sheet-steps"); await closeSheet();
// ---------- Flow B: no review needed, the day arrives, proof in the thread, the task checks itself off ----------
const planB = await mcp("add_note", { title: "Lakeside Golf Club again", text: "Play, notes, recap.", goal_id: golf.id, as_steps: true, tasks: [ { title: "Play the back nine" }, { title: "Write swing notes", for: "agent", agent: "Grok" }, { title: "Recap the back nine", for: "agent", agent: "Grok", when: D1 } ] });
ok(planB.ok === true, "second plan offered");
await back(); await tab("Today"); await p.locator('[data-sx="plan-accept-steps"]').first().click(); await p.waitForTimeout(2000);
const bt = await find("Lakeside Golf Club again"); ok(!!bt && bt.steps === "todo,todo,todo", "second plan accepted as 3 steps");
const goalBefore = await p.evaluate(() => document.body.innerText.match(/(\d+) of (\d+)/g));
await seek("Lakeside Golf Club again"); await card("Lakeside Golf Club again").locator("button", { hasText: "I did this" }).first().click(); await p.waitForTimeout(1500);
const hb = (await hos()).filter((x) => x.action === "done").pop(); ok(hb && hb.res && hb.res.fresh !== false, "finishing your step hands the agent step over at once (wake " + (hb && hb.res && hb.res.wake) + ")");
const gN = await mcp("get_next_task", { task_id: bt.tid, goal_id: bt.gid }); ok(gN.step && gN.step.n === 2, "agent gets step 2 right away");
await mcp("report_status", { task_id: bt.tid, goal_id: bt.gid, status: "working", result: "Writing notes." });
const rN = await mcp("report_status", { task_id: bt.tid, goal_id: bt.gid, status: "check", result: "Notes written: tempo was good, long irons drifted right." });
ok(rN.ok === true && rN.step === 3 && /nothing to review/.test(rN.note), "check with nothing to review (no link, file or proof) does not stop for an OK: on to step 3");
await back(); await seek("Lakeside Golf Club again"); let bc = await card("Lakeside Golf Club again").innerText(); ok(/Step 3 of 3/.test(bc) && /Starts/.test(bc) && !/Looks good, next step/.test(bc), "recap is held until its day: " + bc.replace(/\n+/g, " | ").slice(0, 120));
const nb = await mcp("get_next_task", { task_id: bt.tid, goal_id: bt.gid }); ok(nb.task === null && nb.reason === "not_yet", "recap held (tomorrow): not_yet");
const rel = await p.evaluate(async ({ gid, tid }) => { const r = await fetch("/api/handoff", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ op: "set", goal: { id: gid, text: "x" }, task: { id: tid, text: "Lakeside Golf Club again", steps: [], tz: "Pacific/Kiritimati" } }) }); return r.json(); }, { gid: bt.gid, tid: bt.tid });
ok(rel.ok === true && rel.status === "assigned" && !rel.held && (rel.wake === "none" || rel.wake === "queued"), "when the day arrives in the person's zone ORKr hands the step out and wakes it (wake " + rel.wake + ") " + JSON.stringify(rel).slice(0, 300));
const gb = await mcp("get_next_task", { task_id: bt.tid, goal_id: bt.gid }); ok(gb.task_id === bt.tid && gb.step && gb.step.n === 3 && /Earlier steps: 1\. Play the back nine \(done\); 2\. Write swing notes \(Notes written/.test(gb.brief), "recap is handed out with the earlier steps and their results in the brief"); briefs.recap_released = gb.brief;
const dn = await mcp("report_status", { task_id: bt.tid, goal_id: bt.gid, status: "done", result: "Recap posted to the task.", proof: "Scorecard photo, 78 total" }); ok(dn.ok === true && dn.status === "done", "agent reports done with proof: last step done");
await back(); await tab("Today");
const bt2 = await find("Lakeside Golf Club again"); ok(bt2 && bt2.done === true, "the whole task checks itself off");
ok(await p.locator('.sx-task.is-done .sx-check[aria-pressed="true"]', { hasText: "" }).count() >= 1 || /Done today/.test(await txt()), "it shows as done with the smile check");
await shot("oak-done");
const fin = await mcp("get_next_task", { task_id: bt.tid, goal_id: bt.gid }); ok(fin.task === null && fin.reason === "done", "get_next_task: the finished task is done");
await tab("Goals"); const gtxt = await txt(); ok(/Get better at golf/.test(gtxt) && /1 of \d+ done|1 of \d+/.test(gtxt), "the finished task counts toward the goal: " + (gtxt.match(/\d+ of \d+[^|]*/) || [""])[0]); await shot("goal-progress");
await tab("Today");
ok(await dashes(".sx-task,.sx-task-sheet"), "no dashes or banned words in task cards");
} catch (e) { C.fail++; console.log("FAIL exception: " + (e && e.stack || e).toString().slice(0, 600)); try { await shot("FAIL"); } catch (e2) { /* none */ } }
fs.writeFileSync(OUT + "steps-" + V + "-briefs.json", JSON.stringify(briefs, null, 2));
console.log("page errors: " + JSON.stringify(errs.slice ? errs.slice(0, 5) : errs));
console.log("RESULT " + V + " pass " + C.pass + " fail " + C.fail);
await b.close(); process.exit(C.fail ? 1 : 0);
