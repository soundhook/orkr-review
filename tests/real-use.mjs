// Real use suite (Dec 13): a busy plan like the owner's, double taps on every action button, reloads in the middle of an action,
// and the iPhone Home Screen app with a notch. Asserts: no duplicates, notes leave after they become tasks, nothing acted on
// comes back after reload, ORKr's server copy agrees (list_goals, get_next_task), and the header clears the notch.
// LOCAL ONLY (127.0.0.1, fake keys). Never run against live orkr.app.
// Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/real-use.mjs <chromium|webkit> <phone|desktop> <light|dark>
import fs from "node:fs";
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./cards/brief-lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev = process.argv[3] || "phone", scheme = process.argv[4] || "light", V = eng + "-" + dev + "-" + scheme;
const OUT = "/workspace/orkr-review/next-push-1214-mcp-links/shots-mine/hunt-out/"; fs.mkdirSync(OUT, { recursive: true });
const C = mkCheck(), ok = C.ok, NL = String.fromCharCode(10);
const b = await launch(eng); const ctx = await ctxFor(b, eng, dev, scheme, BASE); const p = await ctx.newPage(); const errs = watch(p); p.setDefaultTimeout(9000);
const W = (ms) => p.waitForTimeout(ms);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(1700); };
const today = async () => { const tt = p.locator("[data-sx=tab][data-k=today]").first(); if (await tt.count() && await tt.isVisible()) { await tt.click(); await W(400); } };
const reload = async () => { await p.reload({ waitUntil: "load" }); await W(1500); await today(); };
const shot = async (name) => { if (dev !== "phone") return; await W(250); await p.screenshot({ path: OUT + "ru-" + name + "-" + V + ".png" }); };
// A real double tap: two taps on the same spot about 120 ms apart, so the second lands on whatever slid under the finger.
const dbl = async (loc) => { for (let k = 0; k < 3; k++) { try { await loc.scrollIntoViewIfNeeded({ timeout: 3000 }); break; } catch (e) { await W(400); } } const box = await loc.boundingBox(); const x = box.x + box.width / 2, y = box.y + box.height / 2; await p.mouse.click(x, y); await W(120); await p.mouse.click(x, y); };
const tasks = () => p.evaluate(() => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1") || "{}"); return (j.goals || []).flatMap((g) => (g.subtasks || []).map((t) => ({ gid: g.id, id: t.id, text: t.text, rep_of: t.rep_of || "", done: !!t.done, status: t.status || "", from_note: t.from_note || "" }))); });
const openNotes = () => p.evaluate(() => JSON.parse(localStorage.getItem("orkr.notes.v1") || "[]").filter((x) => x && !x.closed_at).map((x) => ({ id: x.id, title: x.title || "", text: x.text || "" })));
const dupes = (list) => { const seen = {}; list.filter((t) => !t.rep_of).forEach((t) => { seen[t.text] = (seen[t.text] || 0) + 1; }); return Object.keys(seen).filter((k) => seen[k] > 1); };
const noteCard = (t) => p.locator(".sx-anote", { hasText: t }).first();
const card = (t) => p.locator(".sx-task", { hasText: t }).first();
const G = "ORKestrate", TREV = "Book dinner Saturday for 2 in Example City";
async function addTask(text, grok) {
  if (!(await p.locator("#sx-task-text").isVisible().catch(() => false))) { await p.locator("[data-sx=add-open]").first().click(); await W(400); }
  await p.fill("#sx-task-text", text); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700);
  if (grok) { await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await W(500); await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click(); await W(600); }
}
try {
  await fetch(BASE + "/__reset-limits");
  await p.goto(BASE + "/", { waitUntil: "load" }); await W(1000);
  await p.fill("#sx-goal-text", G); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(500);
  await addTask(TREV, true);
  await addTask("40 minute mobility session Tuesday", false);
  const ag = await connectAgent(ctx, BASE, "grok"); ok(ag.got, "Grok connected"); await back(); await back();
  const lg = await ag.mcp("list_goals"); const goal = lg.goals.find((g) => g.text === G); const gid = goal.id;
  const rev = goal.tasks.find((t) => t.text === TREV);
  await ag.mcp("report_status", { task_id: rev.id, goal_id: gid, status: "check", result: "Three tables Saturday 7 PM in Example City: Bluewater Grill, Cucina Enoteca, The Winery. Pick one and say book it." });
  // A busy plan: 15+ tasks across Today, Also today, Week, Month, a repeat, and Done today.
  await p.evaluate((gid) => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); const g = j.goals.find((x) => x.id === gid); const now = new Date(), iso = now.toISOString();
    const d = (n) => { const x = new Date(now); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    const mk = (i, text, extra) => Object.assign({ id: "seed" + i, text, who: "me", type: "me", agent_id: null, status: "assigned", done: false, done_at: null, rounds: [], notes: [], priority: "med", bucket: "today", created_at: iso, offer_set: true }, extra || {});
    const list = [["Reply to the golf trip email"], ["Pay the shop insurance", { priority: "high" }], ["Plan a knitting project"], ["Record the Golf Organizer clip"], ["Order range balls"],
      ["Call the course about afternoon times", { bucket: "today" }], ["Draft the Product Hunt blurb", { bucket: "week" }], ["Update the ORKr pricing page", { bucket: "week" }], ["Book a practice session", { bucket: "week", needed_by: d(1) }],
      ["Review Stripe test payouts", { bucket: "month" }], ["Write the January Learn plan", { bucket: "month" }], ["Stretch 10 minutes", { bucket: "today", needed_by: d(0) }],
      ["Check the SoundHook GitHub issues", { done: true, status: "done", done_at: iso, done_by: "you" }], ["Send the tee time to a friend", { done: true, status: "done", done_at: iso, done_by: "you" }], ["Clean up the demo folder", { done: true, status: "done", done_at: iso, done_by: "you" }],
      ["Speed stick ladder", { done: true, status: "done", done_at: iso, done_by: "you", repeat: { days: [0, 1, 2, 3, 4, 5, 6], every: 1, from: d(-3), anchor: d(-3), upd: false, agent_id: null, upd_p: 0, title: "Speed stick ladder", plan: "Speed stick ladder, 3 rounds", parts: [], made_at: iso, stopped: false } }]];
    list.forEach((x, i) => g.subtasks.push(mk(i, x[0], x[1]))); localStorage.setItem("orkr.ritual.v1", JSON.stringify(j)); }, gid);
  await reload();
  // 22 notes from agents: plain notes, suggested tasks, notes on tasks that already exist, and two plans.
  const tlist = (await ag.mcp("list_goals")).goals.find((g) => g.id === gid).tasks;
  for (let i = 1; i <= 10; i++) await ag.mcp("add_note", { goal_id: gid, title: "Progress " + i, text: "Progress note " + i + ": checked the Example City tables and the trip flights." });
  for (let i = 1; i <= 6; i++) await ag.mcp("add_note", { goal_id: gid, title: "Task: Follow up idea " + i, text: "Follow up idea " + i + " for the launch week.", as_task: true });
  for (const t of tlist.slice(0, 2)) for (let i = 1; i <= 2; i++) await ag.mcp("add_note", { goal_id: gid, task_id: t.id, title: "On your task " + i, text: "A note on " + t.text + " number " + i });
  await ag.mcp("add_note", { goal_id: gid, title: "Holiday plan", text: "Two steps for the holidays.", tasks: [{ title: "Buy gifts for the family" }, { title: "Book the golf trip tee times", for: "agent" }] });
  await ag.mcp("add_note", { goal_id: gid, title: "Launch plan", text: "Two steps for launch.", tasks: [{ title: "Post the launch thread" }, { title: "Email the waitlist" }] });
  await back(); await back();
  // spread the notes over several days, as they would be after a week of use
  await p.evaluate(() => { const a = JSON.parse(localStorage.getItem("orkr.notes.v1") || "[]"); a.forEach((x, i) => { const d = new Date(); d.setDate(d.getDate() - (i % 5)); x.at = d.toISOString(); }); localStorage.setItem("orkr.notes.v1", JSON.stringify(a)); });
  await reload();
  let notes = await openNotes(); ok(notes.length >= 18, "busy plan: 18+ open notes from agents | " + notes.length);
  let ts = await tasks(); ok(ts.length >= 15, "busy plan: 15+ tasks | " + ts.length); ok(!dupes(ts).length, "no duplicate tasks at the start | " + dupes(ts).join(","));
  await shot("01-busy-plan");
  // Review notes for today (all users): notes are not in Today; one task opens a sheet with Make a task, Save, Defer and Delete.
  const rv = () => p.evaluate(() => { const d = new Date(), t = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); return JSON.parse(localStorage.getItem("orkr.notes.v1") || "[]").filter((x) => x && !x.closed_at && !x.saved_at && !(x.defer_until && x.defer_until > t)).map((x) => ({ id: x.id, title: x.title || "", text: x.text || "" })); });
  const sheet = async () => { if (!(await p.locator(".sx-review-sheet").count())) { await today(); await p.locator(".sx-revtask [data-sx=review-open]").first().click(); await W(700); } };
  const unsheet = async () => { if (await p.locator(".sx-review-sheet").count()) { await p.locator(".sx-review-sheet .sx-gw-x").first().click(); await W(450); } };
  const rcard = (t) => p.locator(".sx-review-sheet .sx-rv-note", { hasText: t }).first();
  const rbtn = (t, name) => rcard(t).locator("button", { hasText: new RegExp("^" + name + "$") }).first();
  const pillN = async () => { const t = await p.locator(".sx-revtask .sx-pill").first().textContent().catch(() => null); return t ? +t.replace(/\D+/g, "") : 0; };
  const has = (list, re) => list.some((x) => re.test(x.title + " " + x.text));
  ok(!(await p.locator(".sx-plan-main .sx-anote, .sx-plan-main .sx-sugtask").count()), "no note cards in the Today list");
  let rn = await rv(); ok((await pillN()) === rn.length, "Review notes for today counts every unreviewed note | pill " + (await pillN()) + " vs " + rn.length);
  await sheet(); ok((await p.locator(".sx-review-sheet .sx-rv-note").count()) === rn.length, "the sheet lists every note | " + (await p.locator(".sx-review-sheet .sx-rv-note").count()));
  await shot("01b-review-sheet");
  let n0 = rn.length; await dbl(rbtn("Progress note 1:", "Save")); await W(900); rn = await rv();
  ok(rn.length === n0 - 1 && !has(rn, /Progress note 1:/), "Save, double tap: exactly one note leaves | " + n0 + " -> " + rn.length);
  n0 = rn.length; await dbl(rbtn("Progress note 3:", "Defer")); await W(900); rn = await rv();
  ok(rn.length === n0 - 1 && !has(rn, /Progress note 3:/), "Defer, double tap: exactly one note hidden | " + n0 + " -> " + rn.length);
  n0 = rn.length; await dbl(rbtn("Progress note 4:", "Delete")); await W(900); rn = await rv();
  ok(rn.length === n0 - 1 && !has(rn, /Progress note 4:/), "Delete, double tap: exactly one note deleted | " + n0 + " -> " + rn.length);
  const ud = p.locator(".sx-review-sheet [data-sx=rv-undel]").first();
  if (await ud.count()) { await dbl(ud); await W(900); rn = await rv(); ok(rn.length === n0 && rn.filter((x) => /Progress note 4:/.test(x.text)).length === 1, "Undo delete, double tap: back once | " + rn.length); await rbtn("Progress note 4:", "Delete").click(); await W(700); }
  else ok(false, "Delete offers Undo");
  await reload(); rn = await rv();
  ok(!has(rn, /Progress note [134]:/), "reload with the sheet open: Save, Defer and Delete stuck | " + rn.length);
  ok((await pillN()) === rn.length, "after reload the count matches | " + (await pillN()) + " vs " + rn.length);
  await sheet(); await dbl(rbtn("Follow up idea 1 ", "Make a task")); await W(800);
  const title = await p.inputValue("#sx-task-text").catch(() => "");
  ok(!!title, "Make a task opens the add form with a title | " + title);
  await reload(); rn = await rv(); ts = await tasks();
  ok(has(rn, /Follow up idea 1\b/), "reload in the middle of Make a task: the note is still in Review notes");
  ok(!ts.some((t) => t.text === title), "reload in the middle of Make a task: no half-made task");
  await sheet(); await rbtn("Follow up idea 1 ", "Make a task").click(); await W(800);
  await dbl(p.locator("button", { hasText: /^Add task$/ }).first()); await W(1100);
  ts = await tasks(); rn = await rv();
  ok(ts.filter((t) => t.text === title).length === 1, "Make a task, double tap on Add task: exactly one task | " + ts.filter((t) => t.text === title).length);
  ok(!has(rn, /Follow up idea 1\b/), "Make a task: the note leaves Review notes");
  ok(has(rn, /Follow up idea 2\b/), "Make a task, double tap: the next note was not taken too");
  await shot("02-after-make-a-task");
  await sheet(); const pa = rcard("Holiday plan").locator("[data-sx=plan-accept], [data-sx=plan-accept-steps]").first();
  if (await pa.count()) { await dbl(pa); await W(1100); ts = await tasks(); ok(ts.filter((t) => /Buy gifts for the family|Holiday plan/.test(t.text)).length === 1, "Accept the plan, double tap: one copy | " + ts.filter((t) => /family|Holiday plan/.test(t.text)).map((t) => t.text).join(",")); }
  else ok(false, "plan card has an accept button");
  // Handle every remaining note: the review task checks itself off and shows in Done today
  await sheet(); for (let k = 0; k < 40; k++) { const c = p.locator(".sx-review-sheet .sx-rv-note").first(); if (!(await c.count())) break; await c.locator("button", { hasText: /^Delete$/ }).click(); await W(450); }
  rn = await rv(); ok(rn.length === 0, "all notes handled | " + rn.length); await unsheet(); await today();
  ok(!(await p.locator(".sx-plan-main .sx-revtask").count()), "Review notes for today leaves the list when all notes are handled");
  ok(/Review notes for today/.test(await p.locator(".sx-done-today").innerText().catch(() => "")), "Review notes for today is checked off in Done today");
  await reload(); ok(!(await p.locator(".sx-plan-main .sx-revtask").count()) && (await rv()).length === 0, "after reload: no handled note came back");
  notes = await openNotes();
  // Check off, double tap: done once, not undone by the second tap
  await today(); const co = "Order range balls"; let tk = (await tasks()).find((t) => t.text === co);
  await dbl(p.locator('.sx-check[data-t="' + tk.id + '"]').first()); await W(1300);
  tk = (await tasks()).find((t) => t.text === co); ok(tk && tk.done, "check off, double tap: the task is done (the second tap did not undo it)");
  ok(await p.locator(".sx-dt", { hasText: co }).count() === 1, "check off: it shows once in Done today");
  // Undo, double tap: back once
  await dbl(p.locator(".sx-dt", { hasText: co }).locator("[data-sx=undo-done]").first()); await W(1000);
  ts = await tasks(); ok(ts.filter((t) => t.text === co).length === 1 && !ts.find((t) => t.text === co).done, "Undo, double tap: back on the list once, not done");
  // Looks good, done, double tap on the agent's result; then reload right away
  await today(); await dbl(card(TREV).locator("[data-sx=ok]").first()); await W(150); await p.goto(BASE + "/", { waitUntil: "load" }).catch(async () => { await W(800); await p.goto(BASE + "/", { waitUntil: "load" }); }); await W(1500); await today(); await back();
  ts = await tasks(); ok(ts.find((t) => t.text === TREV).done, "Looks good, done, double tap then an instant reload: still done");
  ok(ts.filter((t) => t.text === TREV).length === 1, "Looks good, done: no duplicate");
  const nx = await ag.mcp("get_next_task", { task_id: rev.id, goal_id: gid }); ok(nx.reason === "done", "ORKr agrees: done | " + (nx.reason || nx.text));
  // Check off then reload before the page settles: it stays done
  tk = (await tasks()).find((t) => t.text === "Plan a knitting project"); await p.locator('.sx-check[data-t="' + tk.id + '"]').first().click(); await W(80); await reload();
  ok((await tasks()).find((t) => t.text === "Plan a knitting project").done, "check off then an instant reload: still done");
  // Nothing acted on comes back after two more reloads and a visit
  await reload(); await back(); await reload();
  ts = await tasks(); notes = await rv();
  ok(!dupes(ts).length, "after reloads: no duplicate tasks | " + dupes(ts).join(","));
  ok(!notes.some((x) => /Progress note [14]:|Follow up idea 1\b|Holiday plan/.test(x.title + " " + x.text)), "after reloads: no acted-on note came back | " + notes.map((x) => x.title).join(","));
  ok(ts.filter((t) => t.text === "Speed stick ladder").filter((t) => !t.done).length <= 1, "repeat: at most one open copy for today");
  const body = await p.evaluate(() => document.body.innerText);
  const m = /(\d+) of (\d+)\s*done/.exec(body); const open = ts.filter((t) => !t.done).length;
  ok(!m || +m[1] <= +m[2], "done meter reads sensibly | " + (m ? m[0] : "none"));
  await shot("03-after-reloads");
  // The same plan in the iPhone Home Screen app with a notch: the header clears it
  if (dev === "phone") {
    const st = await ctx.storageState(); const B = await ctxFor(b, eng, dev, scheme, BASE); await B.addCookies(st.cookies);
    const q = await B.newPage(); const eB = watch(q);
    const ls = (st.origins.find((o) => o.origin === BASE) || { localStorage: [] }).localStorage;
    await q.addInitScript((ls) => { if (!sessionStorage.getItem("ru-seeded")) { ls.forEach((x) => localStorage.setItem(x.name, x.value)); sessionStorage.setItem("ru-seeded", "1"); }
      Object.defineProperty(navigator, "standalone", { get: () => true }); const mm = window.matchMedia.bind(window); window.matchMedia = (qq) => (/display-mode:\s*standalone/.test(qq) ? { matches: true, media: qq, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} } : mm(qq));
      Object.defineProperty(screen, "height", { get: () => window.innerHeight }); Object.defineProperty(screen, "width", { get: () => window.innerWidth }); }, ls);
    await q.goto(BASE + "/", { waitUntil: "load" }); await q.waitForTimeout(1800);
    const hb = await q.locator(".sx-top").evaluate((e) => e.getBoundingClientRect().top);
    ok(hb >= 47, "Home Screen app with a notch: header clears it | top " + hb);
    const tq = await q.evaluate(() => document.body.innerText); ok(!/super power/i.test(tq) && /Today/.test(tq), "Home Screen app opens the planner, not the first-time page");
    await q.screenshot({ path: OUT + "ru-04-standalone-notch-" + V + ".png" });
    ok(!eB.length, "no page errors (Home Screen app) " + JSON.stringify(eB.slice(0, 2)));
    await B.close();
  }
} catch (e) { ok(false, "threw: " + String(e && e.message || e).split(NL)[0].slice(0, 300)); await p.screenshot({ path: OUT + "ru-zz-error-" + V + ".png" }).catch(() => {}); }
ok(!errs.length, "no page errors " + JSON.stringify(errs.slice(0, 3)));
await b.close(); console.log("RESULT pass=" + C.pass + " fail=" + C.fail); process.exit(C.fail ? 1 : 0);
