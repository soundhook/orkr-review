// Review notes for today (all users): agent notes are not in the Today list. One task, Review notes for today, opens a sheet with
// Make a task, Save, Defer and Delete. Busy plan like the owner's. LOCAL ONLY (127.0.0.1), fake keys.
// Usage: ORKR_BASE=http://127.0.0.1:PORT [SHOTS=/dir PREFIX=name] node tests/cards/notes-below.mjs <chromium|webkit> <phone|desktop|standalone> <light|dark>
import fs from "node:fs";
import { launch, ctxFor, watch, mkCheck, busyPlan } from "./notes-lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev0 = process.argv[3] || "phone", scheme = process.argv[4] || "light", standalone = dev0 === "standalone", dev = standalone ? "phone" : dev0;
const OUT = process.env.SHOTS || "/workspace/orkr-review/next-push-1213-notes-below/screenshots/", PRE = process.env.PREFIX || "after", V = eng + "-" + dev0 + "-" + scheme;
fs.mkdirSync(OUT, { recursive: true });
const C = mkCheck(), ok = C.ok; let shotN = 0;
const b = await launch(eng); const ctx = await ctxFor(b, eng, dev, scheme, BASE);
if (standalone) await ctx.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} } : mm(q)); Object.defineProperty(screen, "height", { get: () => window.innerHeight }); Object.defineProperty(screen, "width", { get: () => window.innerWidth }); });
const p = await ctx.newPage(); const errs = watch(p); p.setDefaultTimeout(9000);
await p.clock.install({ time: new Date() });
const shot = async (name) => { shotN++; await p.screenshot({ path: OUT + "review-" + PRE + "-" + V + "-" + String(shotN).padStart(2, "0") + "-" + name + ".png" }); };
console.log("== notes-below (Review notes) " + V);
try {
const { h, mcp, goal, N, base } = await busyPlan(ctx, p, BASE, ok);
const { sleep, txt, back, todayTab, tasks, notesLS, api, pill, badge, sheetOpen, sheetClose, card, cardBtn } = h;
ok((await tasks()).length >= 16, "busy plan: " + (await tasks()).length + " tasks");
ok(N.length >= 20, "busy plan: " + N.length + " agent notes");
// ---- nothing in the Today list itself
let t = await txt();
ok(!(await p.locator(".sx-plan-main .sx-anote, .sx-plan-main .sx-sugtask").count()), "no note cards in the Today list");
ok(!/Notes from your agents|Tasks? suggested by your agents|Plan from your agents/.test(t), "no notes sections on Plan");
ok((await pill()) === N.length, "Review notes for today shows the count: " + (await pill()) + " notes");
const rowIdx = await p.evaluate(() => { const li = Array.from(document.querySelectorAll(".sx-plan-main li.sx-task")); return li.findIndex((x) => x.classList.contains("sx-revtask")); });
ok(rowIdx > 0, "the review task is in the list, not pinned to the top (position " + rowIdx + ")");
ok(await p.locator(".sx-also-list .sx-revtask").count() === 1, "it sits in Also today, in normal task styling");
ok((await badge()) === base.badge + 1, "Plan badge counts the review task once: " + base.badge + " -> " + (await badge()));
if (standalone) { const top = await p.locator(".sx-top").evaluate((e) => e.getBoundingClientRect().top); ok(top >= 47, "Home Screen app: the header clears the notch (" + top + ")"); }
await p.locator(".sx-revtask").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await sleep(300); await shot("today-list");
// ---- the sheet
await sheetOpen();
ok((await p.locator(".sx-review-sheet .sx-rv-note").count()) === N.length, "the sheet lists every note: " + (await p.locator(".sx-review-sheet .sx-rv-note").count()));
for (const s of ["Paste fix and Learn wording: live", "Fix paste bug and Learn wording: in progress", "Weekly numbers are in"]) ok((await cardBtn(s, "Make a task").count()) === 0 && (await cardBtn(s, "Save").count()) === 1 && (await cardBtn(s, "Delete").count()) === 1, "progress note has no Make a task: " + s);
ok((await cardBtn("Idea 1:", "Make a task").count()) === 1 && (await cardBtn("Idea 1:", "Save").count()) === 1 && (await cardBtn("Idea 1:", "Defer").count()) === 1 && (await cardBtn("Idea 1:", "Delete").count()) === 1, "a note has Make a task, Save, Defer and Delete");
const sheetT = await p.locator(".sx-review-sheet").innerText();
ok(/Needed by Tue Dec 15/.test(sheetT) && !/\d{4}-\d{2}-\d{2}/.test(sheetT), "needed-by reads Tue Dec 15, no raw dates");
ok(!/[\u2014\u2013]|\britual\b|\bprep\b/i.test(sheetT), "sheet copy has no dashes, ritual or prep");
if (standalone) { const xt = await p.locator(".sx-review-sheet .sx-gw-x").evaluate((e) => e.getBoundingClientRect().top); ok(xt >= 47, "Home Screen app: the sheet's close button clears the notch (" + xt + ")"); }
await shot("sheet-open");
// ---- Save, Saved notes, Move back
await cardBtn("Idea 2:", "Save").click(); await sleep(450);
ok((await card("Idea 2:").count()) === 0, "Save takes the note out of the review list");
ok(await p.locator(".sx-review-sheet [data-sx=review-saved]", { hasText: /Saved notes \(1\)/ }).count() === 1, "Saved notes (1) shows in the sheet");
await p.locator(".sx-review-sheet [data-sx=review-saved]").click(); await sleep(400);
ok((await card("Idea 2:").count()) === 1 && (await cardBtn("Idea 2:", "Move back").count()) === 1, "Saved notes lists it with Move back");
await shot("saved-notes");
await cardBtn("Idea 2:", "Move back").click(); await sleep(450);
await p.locator(".sx-review-sheet [data-sx=review-saved]").click(); await sleep(400);
ok((await card("Idea 2:").count()) === 1, "Move back puts it in Review notes again");
await cardBtn("Idea 2:", "Save").click(); await sleep(450);
// ---- Defer
await cardBtn("Idea 3:", "Defer").click(); await sleep(450);
ok((await card("Idea 3:").count()) === 0 && /1 note is hidden until tomorrow/.test(await p.locator(".sx-review-sheet").innerText()), "Defer hides it until tomorrow");
// ---- Delete and Undo
await cardBtn("Idea 4:", "Delete").click(); await sleep(450);
ok((await card("Idea 4:").count()) === 0 && (await p.locator(".sx-review-sheet [data-sx=rv-undel]").count()) === 1, "Delete removes it and offers Undo");
await shot("delete-undo");
await p.locator(".sx-review-sheet [data-sx=rv-undel]").click(); await sleep(450);
ok((await card("Idea 4:").count()) === 1, "Undo brings the note back");
await cardBtn("Idea 4:", "Delete").click(); await sleep(450);
await sheetClose();
ok((await pill()) === N.length - 3, "count after Save, Defer and Delete: " + (await pill()));
// ---- Make a task, one task, clean note; reload in the middle loses nothing and makes nothing
await sheetOpen(); await cardBtn("Idea 5:", "Make a task").click(); await sleep(600);
ok(!(await p.locator(".sx-review-sheet").count()) && (await p.inputValue("#sx-task-text")).startsWith("Idea 5:"), "Make a task closes the sheet and opens the form");
const nbody = await p.inputValue("textarea[name=notes]").catch(() => "");
ok(nbody === "Note 5 from your agent. Worth a look this week.", "the task note is the note text only: " + JSON.stringify(nbody));
await p.reload({ waitUntil: "load" }); await sleep(1300); await todayTab();
ok((await tasks()).filter((x) => x.text.startsWith("Idea 5:")).length === 0 && (await pill()) === N.length - 3, "a reload before Add task makes no task and keeps the note");
await sheetOpen(); await cardBtn("Idea 5:", "Make a task").click(); await sleep(600);
await p.evaluate(() => { const bt = Array.from(document.querySelectorAll("button")).find((x) => /^Add task$/.test(x.textContent.trim())); bt.click(); bt.click(); }); await sleep(900);
let i5 = (await tasks()).filter((x) => x.text.startsWith("Idea 5:"));
ok(i5.length === 1 && i5[0].from_note && i5[0].who === "me", "double tap on Add task makes one task, no agent set (" + i5.length + ")");
ok(i5[0] && i5[0].notes.join(" ") === "Note 5 from your agent. Worth a look this week.", "the task shows the note cleanly");
ok((await pill()) === N.length - 4, "the note left the review count");
await p.reload({ waitUntil: "load" }); await sleep(1300); await todayTab();
ok((await tasks()).filter((x) => x.text.startsWith("Idea 5:")).length === 1 && (await pill()) === N.length - 4, "after reload: still one task, the note stays gone");
// ---- ORKr has it
await sleep(400); const r1 = await api("/api/plan/results"); const ev = (r1.j && r1.j.events) || [];
const idOf = (s) => (N.find((x) => x.title.startsWith(s)) || {}).id;
ok(!ev.some((e) => e.id === idOf("Idea 5:")) && !ev.some((e) => e.id === idOf("Idea 4:")), "ORKr no longer hands out the tasked or deleted note");
ok(ev.some((e) => e.id === idOf("Idea 2:") && e.mark === "saved") && ev.some((e) => e.id === idOf("Idea 3:") && /^defer:/.test(e.mark || "")), "ORKr keeps the saved and deferred marks");
// ---- handle everything; the task checks itself off into Done today
await sheetOpen();
for (let k = 0; k < 40; k++) { const c = p.locator(".sx-review-sheet .sx-rv-note").first(); if (!(await c.count())) break; await c.locator("button", { hasText: /^Delete$/ }).click(); await sleep(420); }
ok(/All notes are handled/.test(await p.locator(".sx-review-sheet").innerText()), "the sheet says all notes are handled");
await shot("all-handled");
await sheetClose();
ok(!(await p.locator(".sx-revtask").count()), "the review task leaves the list");
const dt = await p.locator(".sx-done-today").innerText().catch(() => "");
ok(/Review notes for today/.test(dt) && /Reviewed \d+ notes/.test(dt), "it is checked off in Done today: " + dt.replace(/\n/g, " ").slice(0, 120));
ok(await p.locator(".sx-done-today .sx-dt-c").count() > 0, "with the smile check");
ok((await badge()) === base.badge, "Plan badge drops back: " + (await badge()));
await p.locator(".sx-done-today").evaluate((e) => e.scrollIntoView({ block: "center" })); await sleep(300); await shot("done-today");
// ---- a new note brings it back with the new count
await mcp("add_note", { goal_id: goal.id, title: "New after the review", text: "Arrived later today." }); await back();
ok((await pill()) === 1 && !/Review notes for today/.test(await p.locator(".sx-done-today").innerText().catch(() => "")), "a new note brings the task back with 1 note, out of Done today");
// ---- tomorrow: the deferred note counts again
await p.clock.fastForward("24:00:00"); await back(); await todayTab();
await sheetOpen();
ok((await card("Idea 3:").count()) === 1, "the deferred note is back the next day");
ok((await card("Idea 2:").count()) === 0, "the saved note stays in Saved notes");
await sheetClose();
ok((await pill()) === 2, "next day count: deferred + new = " + (await pill()));
} catch (e) { ok(false, "threw " + String(e.message || e).split("\n").slice(0, 5).join(" | ")); await shot("fail").catch(() => {}); }
// WebKit logs a fetch that a reload cancels as an access control error; the app catches it (pullResults rejects to null).
errs.splice(0, errs.length, ...errs.filter((e) => !/due to access control checks/.test(e)));
console.log("page errors: " + (errs.length ? JSON.stringify(errs).slice(0, 400) : "none")); ok(!errs.length, "no page errors");
console.log("RESULT " + V + ": " + C.pass + " passed, " + C.fail + " failed");
await b.close(); process.exit(C.fail ? 1 : 0);
