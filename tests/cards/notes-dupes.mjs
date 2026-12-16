// One note gives one task; notes about existing tasks link; old tabs and other devices; the one-time tidy step. Busy plan. LOCAL ONLY.
// Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/cards/notes-dupes.mjs <chromium|webkit> <phone|desktop> <light|dark>
import fs from "node:fs";
import { launch, ctxFor, watch, mkCheck, busyPlan } from "./notes-lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev = process.argv[3] || "phone", scheme = process.argv[4] || "light", V = eng + "-" + dev + "-" + scheme;
const OUT = process.env.SHOTS || "/workspace/orkr-review/next-push-1213-notes-below/screenshots/", PRE = process.env.PREFIX || "after"; fs.mkdirSync(OUT, { recursive: true });
const C = mkCheck(), ok = C.ok; let shotN = 0;
const b = await launch(eng); const ctx = await ctxFor(b, eng, dev, scheme, BASE); const p = await ctx.newPage(); const errs = watch(p); p.setDefaultTimeout(9000);
const shot = async (name) => { shotN++; await p.screenshot({ path: OUT + "dupes-" + PRE + "-" + V + "-" + String(shotN).padStart(2, "0") + "-" + name + ".png" }); };
console.log("== notes-dupes " + V);
try {
const { h, mcp, goal, N } = await busyPlan(ctx, p, BASE, ok);
const { sleep, txt, back, todayTab, tasks, mutate, addTask, api, pill, sheetOpen, sheetClose, card, cardBtn } = h;
// the owner's older copies: two Book a table tasks (one with Grok's result), three made from a progress note, one stale
const BT = "Idea: Book a table task for Grok Bot", PF = "Paste fix and Learn wording: live", FP = "Fix paste bug and Learn wording: in progress";
for (const x of [BT, BT, PF, PF, PF, FP]) await addTask(x);
await mutate((j) => { const s = j.goals.flatMap((g) => g.subtasks); s.forEach((t) => { if (/^(Idea: Book a table|Paste fix and Learn|Fix paste bug)/.test(t.text)) t.notes = [{ id: "tn-" + t.id, text: "From a note by Grok: " + t.text, by: "You", at: new Date().toISOString() }]; }); const a = s.filter((t) => t.text === "Idea: Book a table task for Grok Bot")[0]; if (a) { a.result = "Idea turned into a ready-to-use ORKr template."; a.status = "check"; } });
await p.reload({ waitUntil: "load" }); await sleep(1200); await todayTab();
const n0 = await pill(); const bt = await mcp("add_note", { goal_id: goal.id, title: BT, text: "From @bot's X post: Grok Bot can see live tables and book them." }); await back();
ok((await pill()) === n0 + 1, "the Book a table note is counted");
// a note about a task that already exists: link, no copy, no agent change
const before = (await tasks()).filter((x) => x.text === BT);
await sheetOpen(); await cardBtn(BT, "Make a task").click(); await sleep(700);
ok(/already has a task/i.test(await txt()), "Make a task on a note whose task exists says so");
ok(!(await p.locator("#sx-task-text").isVisible().catch(() => false)), "no Add task form");
const after = (await tasks()).filter((x) => x.text === BT);
ok(after.length === before.length && JSON.stringify(after.map((x) => x.agent_id)) === JSON.stringify(before.map((x) => x.agent_id)), "no third copy, agents unchanged (" + after.length + ")");
ok((await p.locator(".sx-task-sheet").count()) > 0, "the existing task opens"); await shot("linked");
await p.locator(".sx-task-sheet .sx-gw-x").first().click().catch(() => {}); await sleep(400);
ok((await pill()) === n0, "the note left the review count");
// notes about existing busy-plan tasks link too
await sheetOpen(); const lt = (await tasks()).filter((x) => x.text === "Long irons at the range").length; await cardBtn("Long irons at the range", "Make a task").click(); await sleep(700);
ok((await tasks()).filter((x) => x.text === "Long irons at the range").length === lt, "a note titled like an existing task links to it");
await p.locator(".sx-task-sheet .sx-gw-x").first().click().catch(() => {}); await sleep(400);
// a suggested task keeps Urgent and its date in the form
await sheetOpen(); await cardBtn("Warm up with 10 minutes", "Make a task").click(); await sleep(600);
ok((await p.inputValue("#sx-task-text")) === "Warm up with 10 minutes of hip openers" && (await p.locator("input[name=urgent]").isChecked().catch(() => false)) && (await p.inputValue("input[name=due]").catch(() => "")) === "2026-12-15", "a suggested task keeps Urgent and its needed-by date");
await p.locator("button", { hasText: /^Add task$/ }).first().click(); await sleep(900);
const wu = (await tasks()).filter((x) => x.text === "Warm up with 10 minutes of hip openers"); ok(wu.length === 1 && wu[0].priority === "high", "one urgent task");
const wuT = await p.locator(".sx-task", { hasText: "Warm up with 10" }).first().innerText().catch(() => "");
ok(!/\d{4}-\d{2}-\d{2}/.test(wuT), "the task shows no raw date");
// an old tab writes the note back: no second task, it does not come back
const wid = wu[0].from_note;
await p.evaluate((id) => { const a = JSON.parse(localStorage.getItem("orkr.notes.v1") || "[]"); a.push({ id, text: "Before the range.", title: "Task: Warm up with 10 minutes of hip openers", as_task: true, goal_id: "", from: "", at: new Date().toISOString(), tasks: [] }); localStorage.setItem("orkr.notes.v1", JSON.stringify(a)); }, wid);
await p.reload({ waitUntil: "load" }); await sleep(1400); await todayTab(); await sheetOpen();
ok((await card("Warm up with 10").count()) === 0 && (await tasks()).filter((x) => x.text === "Warm up with 10 minutes of hip openers").length === 1, "an old tab cannot bring the note back or make a second task");
// plan: accepted once
await cardBtn("Golf weekend", "Accept the plan as separate tasks").click(); await sleep(900);
ok((await tasks()).filter((x) => x.text === "Book the 3 PM tee time").length === 1, "plan accepted once");
await sheetOpen(); ok((await card("Golf weekend").count()) === 0, "the plan left the sheet");
await sheetClose();
// another device with empty storage: answered notes stay gone, open ones arrive
await sleep(500);
const ck = await ctx.cookies(); const b2 = await launch(eng); const c2 = await ctxFor(b2, eng, dev, scheme, BASE); await c2.addCookies(ck); const p2 = await c2.newPage();
await p2.goto(BASE + "/?view=plan", { waitUntil: "load" }); await p2.waitForTimeout(1500); await p2.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await p2.waitForTimeout(1800);
const n2 = await p2.evaluate(() => { try { return JSON.parse(localStorage.getItem("orkr.notes.v1") || "[]").filter((x) => !x.closed_at).map((x) => x.title); } catch (e) { return []; } });
ok(!n2.some((x) => /^Idea: Book a table|Warm up|^Golf weekend|^Long irons/.test(x)) && n2.some((x) => /^Idea 1:/.test(x)), "another device gets only the open notes (" + n2.length + ") " + JSON.stringify(n2.filter((x) => /^Idea: Book a table|Warm up|^Golf weekend|^Long irons/.test(x))));
await b2.close();
// answered on another device: leaves this one too
await api("/api/plan/note-close", { items: [{ id: N.find((x) => x.title.startsWith("Idea 1:")).id, how: "deleted" }] }); await back();
await sheetOpen(); ok((await card("Idea 1:").count()) === 0, "a note answered on another device leaves this one"); await sheetClose();
// the tidy step
ok(!/Tidy up tasks made from notes/.test(await txt()), "no tidy card without the link");
const nt = (await tasks()).length;
await p.goto(BASE + "/?view=plan#merge-note-dupes", { waitUntil: "load" }); await sleep(1500); await todayTab();
ok(/Tidy up tasks made from notes/.test(await txt()) && (await p.locator("input[data-merge]").count()) === 5, "the tidy card lists 5 rows: " + (await p.locator("input[data-merge]").count()));
ok((await tasks()).length === nt, "nothing removed until he taps");
await p.locator(".sx-merge").first().evaluate((e) => e.scrollIntoView({ block: "start" })); await sleep(300); await shot("tidy");
await p.locator("[data-sx=merge-go]").click(); await sleep(900);
const al = await tasks(); ok(al.filter((x) => x.text === BT).length === 1 && al.filter((x) => x.text === BT)[0].result && !al.some((x) => x.text === PF || x.text === FP), "kept the copy with Grok's result, removed the rest");
await p.locator("[data-sx=merge-undo]").click(); await sleep(900); ok((await tasks()).length === nt, "Undo puts them all back");
// a close that cannot reach ORKr waits and goes again
await p.goto(BASE + "/?view=plan", { waitUntil: "load" }); await sleep(1200); await todayTab();
await ctx.route("**/api/plan/note-close", (r) => r.abort());
await sheetOpen(); await cardBtn("Idea 6:", "Delete").click(); await sleep(600);
const q1 = await p.evaluate(() => localStorage.getItem("orkr.notes.closeq") || ""); ok(q1.length > 5, "an answer that could not reach ORKr is kept");
await ctx.unroute("**/api/plan/note-close"); await sheetClose(); await back(); await sleep(600);
ok(!(await p.evaluate(() => localStorage.getItem("orkr.notes.closeq"))), "and sent on the next pull");
} catch (e) { ok(false, "threw " + String(e.message || e).split("\n").slice(0, 5).join(" | ")); await shot("fail").catch(() => {}); }
// WebKit logs a fetch that a reload cancels as an access control error; the app catches it (pullResults rejects to null).
errs.splice(0, errs.length, ...errs.filter((e) => !/due to access control checks/.test(e)));
ok(!errs.length, "no page errors " + JSON.stringify(errs).slice(0, 300));
console.log("RESULT " + V + ": " + C.pass + " passed, " + C.fail + " failed");
await b.close(); process.exit(C.fail ? 1 : 0);
