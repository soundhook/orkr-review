
// Handoff brief e2e, LOCAL ONLY. A first-time user on a fresh browser makes four real tasks, connects Claude, and the agent side
// (MCP over HTTP with a real OAuth token) reads each brief. Also checks report_status in the UI, list_goals shape, the read-only
// "What your agent gets" preview (must equal the server brief), the Copy prompt text, and screenshots.
// Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/brief-e2e.mjs <chromium|webkit> <phone|desktop> <light|dark>
import fs from "node:fs";
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./brief-lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev = process.argv[3] || "phone", scheme = process.argv[4] || "light";
const OUT = "/workspace/orkr-review/next-push-1212-golf-icon/tests/cards/out/", V = eng + "-" + dev + "-" + scheme;
const C = mkCheck(), ok = C.ok; let shotN = 0;
const b = await launch(eng); const ctx = await ctxFor(b, eng, dev, scheme, BASE);
await ctx.addInitScript(() => { try { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { window.__copied = String(t); }, readText: async () => window.__copied || "" } }); } catch (e) {} });
const p = await ctx.newPage(); const errs = watch(p);
const txt = async () => (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, " | ");
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await p.waitForTimeout(1500); };
const shot = async (name) => { shotN++; await p.screenshot({ path: OUT + V + "-" + String(shotN).padStart(2, "0") + "-" + name + ".png" }); };
const DONE_DEFAULT = "Report back with what you did and proof, like a link, a draft, or a short summary.";
const LAST = "When you finish, call report_status with status check and a short result. Add proof if you have it.";
const closeSheet = async () => { await p.locator("button.sx-gw-x[data-sx=task-close]").first().click(); await p.waitForTimeout(400); };
const tab = async (name) => { await p.locator("button", { hasText: new RegExp("^" + name + "$") }).first().click(); await p.waitForTimeout(500); };
const ids = async (title) => p.evaluate((t) => { const e = [...document.querySelectorAll('[data-sx="task-open"]')].find((x) => (x.getAttribute("aria-label") || "") === "Open task: " + t); return e ? { g: e.dataset.g, t: e.dataset.t } : null; }, title);
async function addTask(title, { notes = "", goal = -1, first = false } = {}) {
  await tab("Today"); await p.locator("button", { hasText: /Add a task/ }).first().click(); await p.waitForTimeout(400);
  await p.fill("#sx-task-text", title); if (notes) await p.fill("#sx-task-notes", notes);
  if (goal >= 0) await p.locator("input[name=goal]").nth(goal).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await p.waitForTimeout(700);
  ok(/Who does this task\?/.test(await txt()), "Who does this task? opens after adding: " + title.slice(0, 40));
}
console.log("== " + V);
await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForTimeout(1000);
// --- first goal, then Task A (goal, notes), connect Claude
await p.fill("#sx-goal-text", "Get better at golf"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await p.waitForTimeout(500);
await p.fill("#sx-task-text", "Practice 50 wedge shots from 80 yards"); await p.fill("#sx-task-notes", "Use my 56 degree wedge. Log how many land inside 15 feet.");
await p.locator("input[name=goal]").nth(1).check(); await p.locator("button", { hasText: /^Add task$/ }).first().click(); await p.waitForTimeout(700);
await p.locator(".sx-pick-row", { hasText: /Claude bot/ }).first().click(); await p.waitForTimeout(600);
await p.locator("a.sx-cw-go").first().click(); await p.waitForTimeout(400);
const ag = await connectAgent(ctx, BASE, "claude"); ok(ag.got, "Claude connected (real Approve tap, OAuth token)"); await back();
const mcp = ag.mcp;
// --- goal Done when
await tab("Goals"); await p.locator("text=Get better at golf").first().click(); await p.waitForTimeout(500);
await p.fill("#sx-gs-done", "I can land 8 of 10 wedges within 15 feet"); await p.locator(".sx-goal-sheet form[data-sx-form=goal-edit] button[type=submit], form[data-sx-form=goal-edit] button[type=submit]").first().click(); await p.waitForTimeout(700);
// --- Task B (no goal), Task C and D (golf), all set to the connected Claude
const pickClaude = async () => { await p.locator(".sx-pick-row", { hasText: /Connected/ }).first().click(); await p.waitForTimeout(800); };
await addTask("Find a rainy day activity near Example Town, WA"); await pickClaude();
await addTask("Pick 3 drills for my long irons", { goal: 1 }); await pickClaude();
await addTask("Record a 2 minute swing video", { goal: 1 }); await pickClaude();
await back();
const A = await ids("Practice 50 wedge shots from 80 yards"), B = await ids("Find a rainy day activity near Example Town, WA"), Cc = await ids("Pick 3 drills for my long irons"), D = await ids("Record a 2 minute swing video");
ok(A && B && Cc && D, "all four tasks are on the page with ids");
// --- Task D: Details and Done looks like (optional field), due date, from the task sheet
const openSheet = async (t) => { await p.locator('[data-sx="task-open"][data-g="' + t.g + '"][data-t="' + t.t + '"]').first().click(); await p.waitForTimeout(500); };
await tab("Today"); await openSheet(D);
ok(await p.locator("#sx-ts-dw").count() === 1 && /Done looks like \(optional\)/.test(await txt()), "task sheet has the optional Done looks like field");
ok((await p.locator("#sx-ts-dw").getAttribute("required")) === null, "Done looks like is not required");
await p.fill("#sx-ts-ctx", "Face on, phone on a tripod, 7 iron."); await p.fill("#sx-ts-dw", "One face-on clip, 2 minutes or less, saved to my camera roll"); await p.fill("#sx-ts-due", "2026-12-14");
await p.locator('form[data-sx-form="task-edit"] button[type=submit]').first().click(); await p.waitForTimeout(900);
await back();
// --- list_goals shape (unchanged)
const lg = await mcp("list_goals");
const keys = (o) => Object.keys(o).filter((k) => k !== "orkr_wake").sort().join(",");
ok(keys(lg) === "big3,goals,store,updated_at", "list_goals top level keys unchanged: " + keys(lg));
const golf = lg.goals.find((g) => g.text === "Get better at golf");
ok(golf && keys(golf) === "area,check_it,id,open_tasks,tasks,text" && golf.open_tasks === 3 && !lg.goals.some((g) => /Not under/.test(g.text)), "list_goals golf goal has the same fields, 3 open tasks, loose holder hidden");
ok(golf.tasks.every((t) => keys(t) === "id,priority,status,text,who") && !JSON.stringify(lg).includes("brief") , "list_goals tasks have the same fields and no brief");
const BRIEFS = {}; const seen = [];
async function brief(label, t, wantLines) {
  const r = await mcp("get_next_task", { task_id: t.t, goal_id: t.g }); BRIEFS[label] = r.brief; seen.push(label);
  const oldKeys = ["agent_id", "context", "goal", "goal_id", "needed_by", "night", "notes", "priority", "status", "task_id", "text"];
  ok(oldKeys.every((k) => k in r) && typeof r.brief === "string", label + ": get_next_task keeps every old field and adds brief");
  console.log("--- BRIEF " + label + "\n" + r.brief);
  ok(r.brief === wantLines.join("\n"), label + ": brief text is exactly as expected");
  ok(r.brief.split("\n").length <= 9 && r.brief.length < 900, label + ": brief is short (" + r.brief.split("\n").length + " lines, " + r.brief.length + " chars)");
  ok(!/[\u2013\u2014]/.test(r.brief) && !/ritual|\bprep/i.test(r.brief), label + ": no dash, no banned word");
  return r;
}
const rA = await brief("A golf task with notes", A, ["Task: Practice 50 wedge shots from 80 yards", "Goal: Get better at golf (done when: I can land 8 of 10 wedges within 15 feet)", "Done looks like: " + DONE_DEFAULT, "Notes from the person: Use my 56 degree wedge. Log how many land inside 15 feet.", LAST]);
const rB = await brief("B no goal", B, ["Task: Find a rainy day activity near Example Town, WA", "Done looks like: " + DONE_DEFAULT, LAST]);
ok(!/Goal:/.test(rB.brief), "B: a task with no goal has no Goal line");
const rD = await brief("D details + done looks like + due", D, ["Task: Record a 2 minute swing video", "Details: Face on, phone on a tripod, 7 iron.", "Goal: Get better at golf (done when: I can land 8 of 10 wedges within 15 feet)", "Done looks like: One face-on clip, 2 minutes or less, saved to my camera roll", "Needed by: 2026-12-14", LAST]);
ok(rD.context === "Face on, phone on a tripod, 7 iron." && rD.needed_by === "2026-12-14", "D: old context and needed_by fields still carry the same data");
// --- the read-only preview in the task sheet equals the server brief
async function previewOf(t) { await tab("Today"); await openSheet(t); const d = p.locator(".sx-brief summary"); await d.first().click(); await p.waitForTimeout(300); const s = await p.locator("#sx-brief-pre").innerText(); await p.locator("#sx-brief-pre").scrollIntoViewIfNeeded(); await p.evaluate(() => { const sh = document.querySelector(".sx-task-sheet"); if (sh) sh.scrollTop = sh.scrollHeight; }); await p.waitForTimeout(250); return s; }
const pvA = await previewOf(A); ok(pvA === BRIEFS["A golf task with notes"], "A: What your agent gets preview equals the server brief");
await shot("sheet-A-preview"); await closeSheet();
const pvB = await previewOf(B); ok(pvB === BRIEFS["B no goal"], "B: preview equals the server brief");
await closeSheet();
const pvD = await previewOf(D); ok(pvD === BRIEFS["D details + done looks like + due"], "D: preview equals the server brief");
await shot("sheet-D-preview"); ok(/What your agent gets/.test(await txt()) && /read|short brief/i.test(await txt()), "preview section is labeled in plain words");
const over = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); ok(!over, "no sideways scroll with the preview open");
await closeSheet();
// --- Task C: pick up, report working then check, send back with a reason, pick up again
await brief("C first pickup", Cc, ["Task: Pick 3 drills for my long irons", "Goal: Get better at golf (done when: I can land 8 of 10 wedges within 15 feet)", "Done looks like: " + DONE_DEFAULT, LAST]);
let rep = await mcp("report_status", { task_id: Cc.t, goal_id: Cc.g, status: "working", result: "Looking at long iron drills." }); ok(rep.ok === true && rep.status === "working", "C: report_status working accepted");
await back(); ok(/working/i.test(await txt()), "C: Plan shows Claude working");
rep = await mcp("report_status", { task_id: Cc.t, goal_id: Cc.g, status: "check", result: "Drills: 1) gate drill with two tees, 2) ladder drill at 150, 175, 200 yards, 3) low point line drill." }); ok(rep.ok === true && rep.status === "check", "C: report_status check accepted");
await back(); await tab("Today"); const tC = await txt(); ok(/finished\. Your OK\./.test(tC) && tC.includes("gate drill with two tees") && /Looks good, done/.test(tC) && /Change this/.test(tC) && !(await p.locator("textarea[data-sx-reply]").count()), "C: the report shows in the Plan: Claude finished. Your OK., two buttons, no reply field yet");
await shot("plan-ready-for-ok");
await p.locator("button[data-sx=review-change]").first().click(); await p.waitForTimeout(400); await shot("plan-change-this"); const ta = p.locator("textarea[data-sx-reply]").first(); await ta.fill("Too generic. Name the club and the target distance for each drill."); await p.locator(".sx-reply-go").first().click(); await p.waitForTimeout(900); await back(); await tab("Today"); { const cc = await p.locator(".sx-task", { hasText: "Pick 3 drills" }).first().innerText(); ok(/Sent back to Claude, waiting for it to pick up/.test(cc) && !/Set an agent|Copy prompt|Paste the result|Redo/.test(cc), "C: sent back card shows one state line and no buttons " + cc.split(String.fromCharCode(10)).join(" | ").slice(0, 200)); await p.locator(".sx-task", { hasText: "Pick 3 drills" }).first().scrollIntoViewIfNeeded(); await shot("plan-sent-back"); }
const rC2 = await brief("C sent back", Cc, ["Task: Pick 3 drills for my long irons", "Goal: Get better at golf (done when: I can land 8 of 10 wedges within 15 feet)", "Done looks like: " + DONE_DEFAULT, "Last report: Drills: 1) gate drill with two tees, 2) ladder drill at 150, 175, 200 yards, 3) low point line drill.", "Sent back, change this: Too generic. Name the club and the target distance for each drill.", LAST]);
ok(rC2.status === "redo" && rC2.notes.some((n) => /^Sent back: /.test(n)), "C: status redo and the old notes field still carries the sendback");
const pvC = await previewOf(Cc); ok(pvC === BRIEFS["C sent back"], "C: preview after the sendback equals the server brief"); await shot("sheet-C-sentback");
await closeSheet();
// --- get_next_task with no task_id picks the sent back task first and carries its brief
const nx = await mcp("get_next_task"); ok(nx.task_id === Cc.t && /Sent back, change this:/.test(nx.brief) && /Last report:/.test(nx.brief), "get_next_task with no arguments hands the sent back task first, with its brief");
// --- other report_status paths still work and show in the UI
rep = await mcp("report_status", { task_id: B.t, goal_id: B.g, status: "done", result: "Indoor climbing gym in Hood River.", proof: "Link: gym page, open today 10 to 8." }); ok(rep.ok === true && rep.status === "done", "B: report_status done with proof accepted");
rep = await mcp("report_status", { task_id: A.t, goal_id: A.g, status: "check", result: "Hit 50. 31 inside 15 feet." }); ok(rep.ok === true && rep.status === "check", "A: report_status check accepted");
await back(); await tab("Today"); const tF = await txt(); ok(/Done today/.test(tF) && tF.includes("Find a rainy day activity"), "B: checked off with proof shows in Done today"); ok(tF.includes("31 inside 15 feet"), "A: the check result shows in the Plan");
await shot("plan-after-reports");
// --- Copy prompt text carries the same facts
const copyOf = async (t) => { await tab("Today"); await p.evaluate(() => { window.__copied = ""; }); const mb = p.locator('[data-sx="task-more"][data-k="' + t.g + "/" + t.t + '"]').first(); if (await mb.count()) { await mb.click(); await p.waitForTimeout(300); } const btn = p.locator('[data-sx="copy-task"][data-g="' + t.g + '"][data-t="' + t.t + '"]').first(); if (await btn.count()) { await btn.click(); await p.waitForTimeout(500); } return p.evaluate(() => window.__copied || ""); };
const cpD = await copyOf(D); console.log("--- COPY PROMPT D\n" + cpD);
ok(/Done looks like: One face-on clip, 2 minutes or less, saved to my camera roll\./.test(cpD) && /Goal: Get better at golf\./.test(cpD), "D: Copy prompt carries Goal and Done looks like");
ok(!/[\u2013\u2014]/.test(cpD) && !/ritual|\bprep/i.test(cpD), "D: Copy prompt has no dash or banned word");
const cpC = await copyOf(Cc); console.log("--- COPY PROMPT C\n" + cpC);
ok(/Last report on this task: Drills: 1\)/.test(cpC) && /Earlier rounds: Redo: Too generic/.test(cpC), "C: Copy prompt carries the last report and the sendback reason");
ok(errs.length === 0, "no console or page errors " + errs.slice(0, 2).join(";"));
await shot("end");
console.log("TOTAL " + V + " pass=" + C.pass + " fail=" + C.fail);
fs.writeFileSync(OUT + V + "-briefs.json", JSON.stringify(BRIEFS, null, 1));
await b.close(); process.exit(C.fail ? 1 : 0);
