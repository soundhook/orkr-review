// Schedule it e2e, LOCAL ONLY (127.0.0.1, fake keys). Real first-time flows with three real inputs:
// a golf plan with day sections (Tue/Thu/Sat), a knitting plan with no days, and "Set up Stripe billing".
// Dates are simulated with Playwright's clock (setFixedTime: Date moves, timers still run).
// Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/sched-e2e.mjs <chromium|webkit> <phone|desktop> <light|dark>
import fs from "node:fs";
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./cards/brief-lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev = process.argv[3] || "phone", scheme = process.argv[4] || "light";
const OUT = "/workspace/orkr-review/next-push-1212-golf-icon/tests/sched-out/", V = eng + "-" + dev + "-" + scheme;
fs.mkdirSync(OUT, { recursive: true });
const C = mkCheck(), ok = C.ok, NL = String.fromCharCode(10);
const b = await launch(eng);
const DASH = /[\u2013\u2014]| - /;
const GOLF = "Make a golf exercise plan using Apple Health MCP and notes from the practice center";
const GOLF_PLAN = ["Your weekly golf plan. Focus: flexibility, sequence and posting.", "",
  "Tuesday: On your own, about 40 min of mobility", "Hip 90/90 switches, 3 sets of 8", "Thoracic openers, 2 sets of 10 each side", "Lead leg posting drill with a band, 3 sets of 6", "",
  "Thursday: the practice center session with your trainer", "Start with the TrackMan sequence check", "Work on posting into the lead side and pelvis first transition", "Speed sets: 5 swings at 90 percent, 3 at full", "",
  "Saturday: On your own", "Speed stick ladder, 3 rounds", "Range: 20 balls with long irons, hold the finish on the lead leg", "",
  "Apple Health: keep resting heart rate and sleep in view before Thursday."].join(NL);
const GOLF_PLAN2 = GOLF_PLAN.replace("about 40 min of mobility", "about 45 min of mobility, more hips").replace("the practice center session with your trainer", "the practice center session with your trainer, sequence focus");
const KNIT = "Make a beginner knitting practice plan";
const KNIT_PLAN = ["Practice plan for a beginner knitter.", "Week 1: cast on 20 stitches and knit garter rows for 15 minutes.", "Week 2: add purl rows and try stockinette.", "Week 3: knit a small dishcloth from start to finish.", "Keep the yarn worsted weight and size 8 needles."].join(NL);
const STRIPE = "Set up Stripe billing";
const STRIPE_RES = "Done. Products and prices are in Stripe test mode, the checkout link works, and the webhook is set. Check the payouts and failed payments each time.";
const fixed = async (ctx, iso) => { await ctx.clock.setFixedTime(new Date(iso)); };
const shot = async (p, name, sel) => { if (sel) { const el = p.locator(sel).first(); if (await el.count()) { await el.scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, -110)); } } await p.waitForTimeout(350); const f = OUT + name + "-" + V + ".png"; await p.screenshot({ path: f }); return f; };
const back = async (p) => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await p.waitForTimeout(1600); };
const reload = async (p) => { await p.reload({ waitUntil: "load" }); await p.waitForTimeout(1300); const tt = p.locator("[data-sx=tab][data-k=today]").first(); if (await tt.count() && await tt.isVisible()) { await tt.click(); await p.waitForTimeout(400); } };
const card = (p, text) => p.locator(".sx-task", { hasText: text }).first();
const todayTxt = (p) => p.evaluate(() => (document.querySelector('.sx-screen[data-s="plan"]') || document.body).innerText);
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("orkr.ritual.v1") || "{}"));
async function newTask(p, goal, text, first) {
  if (first) { await p.fill("#sx-goal-text", goal); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await p.waitForTimeout(500); }
  else { await p.locator("[data-sx=add-open], button:has-text('Add Task or Goal')").first().click(); await p.waitForTimeout(400); if (await p.locator("#sx-goal-text").count() && await p.locator("#sx-goal-text").isVisible()) { await p.fill("#sx-goal-text", goal); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await p.waitForTimeout(500); } }
  await p.fill("#sx-task-text", text); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check(); await p.locator("button", { hasText: /^Add task$/ }).first().click(); await p.waitForTimeout(700);
  await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await p.waitForTimeout(500); await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click(); await p.waitForTimeout(600);
}

// Wake regression (Dec 12): record every /api/handoff the page sends, with ORKr's answer.
// A wake is attempted only when the answer carries "wake" (locally "none": no wake link in tests).
function trackHandoffs(p) { const list = [];
  p.on("response", async (r) => { if (!r.url().includes("/api/handoff")) return; let req = null, res = null; try { req = JSON.parse(r.request().postData() || "null"); } catch (e) { /* */ } try { res = JSON.parse(await r.text()); } catch (e) { /* */ } list.push({ req, res }); });
  return list; }
const setsFor = (list, id) => list.filter((x) => x.req && x.req.op === "set" && x.req.task && x.req.task.id === id);
const wakesIn = (list) => list.filter((x) => x.res && "wake" in x.res);
const brief = (list) => list.map((x) => (x.req && x.req.op) + ":" + (x.req && x.req.task && x.req.task.id) + (x.res && "wake" in x.res ? ":wake=" + x.res.wake : "")).join(",");

async function scenario(name, fn) { const ctx = await ctxFor(b, eng, dev, scheme, BASE); const p = await ctx.newPage(); if (process.env.ONLY && name !== process.env.ONLY) { await ctx.close(); return; } p.on("response", async (r) => { if (/api\/handoff/.test(r.url())) { let q = ""; try { q = r.request().postData() || ""; } catch (e) {} let t = ""; try { t = await r.text(); } catch (e) {} console.log("HO", q.slice(0, 160), "=>", r.status(), t.slice(0, 200)); } }); const errs = watch(p);

  try { await fn(ctx, p); } catch (e) { ok(false, name + " threw: " + String(e && e.message || e).split(NL)[0].slice(0, 300)); try { await shot(p, "zz-error-" + name); } catch (e2) { /* */ } }
  const bad = (errs.list || errs.errors || errs || []); ok(!(Array.isArray(bad) ? bad : []).length, name + ": no page errors " + JSON.stringify(Array.isArray(bad) ? bad.slice(0, 3) : []));
  await ctx.close(); }

// ---------- 1) Golf plan, Tue/Thu/Sat, with the weekly Grok update ----------
await scenario("golf", async (ctx, p) => {
  const HO = trackHandoffs(p);
  await fixed(ctx, "2026-12-12T10:00:00"); // Saturday
  await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForTimeout(1000);
  await newTask(p, "Get better at golf", GOLF, true);
  const ag = await connectAgent(ctx, BASE, "grok"); ok(ag.got, "golf: Grok connected"); await back(p);
  const lg = await ag.mcp("list_goals"); const goal = lg.goals.find((g) => g.text === "Get better at golf");
  const nx = await ag.mcp("get_next_task"); ok(nx.text === GOLF, "golf: Grok gets the task with get_next_task");
  await ag.mcp("report_status", { task_id: nx.task_id, goal_id: goal.id, status: "check", result: GOLF_PLAN }); await back(p);
  const btns = await card(p, GOLF).locator(".sx-review .sx-btn").allInnerTexts();
  ok(JSON.stringify(btns.map((s) => s.trim())) === JSON.stringify(["Looks good, done", "Schedule it", "Change this"]), "golf: review card has three buttons in order | " + btns.join(","));
  const cardShot = await shot(p, "01-card-three", '.sx-task:has-text("' + GOLF + '")');
  // the three buttons fit: none wraps its label, all same row on desktop or stacked on phone
  const boxes = await card(p, GOLF).locator(".sx-review .sx-btn").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, sw: e.scrollWidth, cw: e.clientWidth }; }));
  ok(boxes.every((x) => x.h <= 56 && x.sw <= x.cw + 1), "golf: buttons do not wrap or clip " + JSON.stringify(boxes));
  await card(p, GOLF).locator("[data-sx=sched-open]").click(); await p.waitForTimeout(500);
  const pressed = await p.locator(".sx-rsched .sx-dchip[aria-pressed=true]").allInnerTexts();
  ok(pressed.join(",") === "Tue,Thu,Sat", "golf: picker prefilled Tue, Thu, Sat from the plan | " + pressed.join(","));
  const cb = await p.locator(".sx-rsched .sx-dchip").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), sw: e.scrollWidth, cw: e.clientWidth, txt: e.textContent.trim() }; }));
  const rows = [...new Set(cb.map((x) => x.t))].length, row1 = cb.filter((x) => x.t === cb[0].t).map((x) => x.txt).join(",");
  const roomy = cb.every((x) => x.sw <= x.cw + 1 && x.h >= 40 && x.w >= 56);
  if (dev === "phone") ok(rows === 2 && row1 === "Mon,Tue,Wed,Thu" && roomy, "golf: phone chips in two rows, Mon to Thu then Fri to Sun, roomy | rows " + rows + " first row " + row1 + " " + JSON.stringify(cb.map((x) => x.w + "x" + x.h)));
  else ok(rows === 1 && roomy, "golf: desktop chips in one roomy row | rows " + rows + " " + JSON.stringify(cb.map((x) => x.w + "x" + x.h)));
  ok((await p.locator(".sx-rsched .sx-seg-b[aria-pressed=true]").innerText()).trim() === "Every week", "golf: Every week is the default");
  const sTxt = await p.locator(".sx-rsched").innerText();
  ok(/Have Grok update the plan each week/.test(sTxt) && /We picked Tue, Thu and Sat from the plan/.test(sTxt) && /Which days\?/.test(sTxt) && /How often\?/.test(sTxt) && /Every 2 weeks/.test(sTxt), "golf: picker copy | " + sTxt.split(NL).join(" / ").slice(0, 300));
  ok(!DASH.test(sTxt), "golf: no dashes in picker copy");
  ok(await p.locator(".sx-rsched [data-sx=sched-save]").innerText() === "Schedule it", "golf: save button says Schedule it");
  ok(!(await card(p, GOLF).locator("[data-sx=ok]").count()), "golf: picker replaces the three buttons while open");
  const pickShot = await shot(p, "02-picker-golf", ".sx-rsched");
  // Cancel, then open again: still works, old buttons back
  await p.locator("[data-sx=sched-cancel]").click(); await p.waitForTimeout(300);
  ok(await card(p, GOLF).locator("[data-sx=ok]").count() === 1 && await card(p, GOLF).locator("[data-sx=review-change]").count() === 1, "golf: Cancel brings back the buttons");
  await card(p, GOLF).locator("[data-sx=sched-open]").click(); await p.waitForTimeout(300);
  await p.locator(".sx-rsched input[data-sx=sched-upd]").check(); await p.waitForTimeout(150);
  HO.length = 0;
  await p.locator(".sx-rsched [data-sx=sched-save]").click(); await p.waitForTimeout(1500);
  await back(p); await p.waitForTimeout(800);
  ok(!HO.some((x) => x.req && x.req.op === "set") && wakesIn(HO).length === 0, "golf: schedule save from the review card sends no set and queues no wake | " + brief(HO));
  let st = await stored(p); const gg = st.goals.find((g) => g.text === "Get better at golf"), src = gg.subtasks.find((t) => t.text === GOLF);
  ok(src.done && src.repeat && src.repeat.days.join() === "2,4,6" && src.repeat.every === 1 && src.repeat.upd === true && src.repeat.agent_id, "golf: original checked off and holds the schedule");
  const dt = await p.locator(".sx-done-today").innerText().catch(() => ""); ok(dt.includes(GOLF), "golf: original shows in Done today");
  const nxAfter = await ag.mcp("get_next_task"); ok(!nxAfter.task_id || nxAfter.task_id !== nx.task_id, "golf: the checked off task is closed for Grok");
  let tt = await todayTxt(p);
  ok(/Saturday: On your own/.test(tt) && /Speed stick ladder/.test(tt), "golf: Saturday's part shows in Today on Saturday");
  ok(/Next: Tue/.test(await card(p, "Saturday: On your own").innerText()), "golf: repeat mark says Next: Tue");
  ok(!/Thursday: the practice center/.test(tt) && !/Tuesday: On your own/.test(tt), "golf: only today's part shows");
  // check it off like any task
  await card(p, "Saturday: On your own").locator("[data-sx=toggle]").first().click(); await p.waitForTimeout(1800);
  ok((await p.locator(".sx-done-today").innerText()).includes("Saturday: On your own"), "golf: Saturday's part checks off into Done today");
  await reload(p); st = await stored(p);
  ok(st.goals.find((g) => g.text === "Get better at golf").subtasks.filter((t) => t.rep_date === "2026-12-12").length === 1, "golf: reload makes no duplicate");
  // Monday: nothing in Today for golf, Repeats shows Next: Tue; Grok gets the weekly update step
  await fixed(ctx, "2026-12-14T09:00:00"); await reload(p); await p.waitForTimeout(1500);
  tt = await todayTxt(p);
  ok(/Repeats/.test(tt) && /Next: Tue/.test(tt) && /Tue, Thu and Sat, every week/.test(tt), "golf: Monday shows the plan under Repeats with Next: Tue");
  const upSets = HO.filter((x) => x.req && x.req.op === "set" && /^Update the plan: /.test((x.req.task && x.req.task.text) || ""));
  ok(upSets.length >= 1 && upSets.some((x) => x.res && "wake" in x.res), "golf: the due weekly update is sent to Grok and goes through the wake path | " + brief(HO));
  ok(setsFor(HO, nx.task_id).length === 0, "golf: the due weekly update does not re-send the done source task | " + brief(HO));
  const up = await ag.mcp("get_next_task"); ok(/^Update the plan: /.test(up.text || "") && /Checked off: Sat, Dec 12/.test(JSON.stringify(up)), "golf: Grok gets the weekly update as a normal task with what was checked off | " + String(up.text).slice(0, 80));
  const upById = await ag.mcp("get_next_task", { task_id: up.task_id, goal_id: goal.id });
  ok(upById.task_id === up.task_id && /^Update the plan: /.test(upById.text || ""), "golf: get_next_task with the update task_id (as a wake ping gives) returns the update step | " + String(upById.reason || upById.text).slice(0, 60));
  await ag.mcp("report_status", { task_id: up.task_id, goal_id: goal.id, status: "working", result: "Looking at last week." }); await back(p);
  await ag.mcp("report_status", { task_id: up.task_id, goal_id: goal.id, status: "check", result: GOLF_PLAN2 }); await back(p);
  const ub = await card(p, "Update the plan").locator(".sx-review .sx-btn").allInnerTexts();
  ok(ub.join(",") === "Looks good, done,Change this", "golf: the update comes back as a normal review card (no second Schedule it) | " + ub.join(","));
  await card(p, "Update the plan").locator("[data-sx=ok]").click(); await p.waitForTimeout(1500);
  // Tuesday: the new plan's Tuesday part
  await fixed(ctx, "2026-12-15T08:00:00"); await reload(p);
  tt = await todayTxt(p); ok(/Tuesday: On your own, about 45 min of mobility, more hips/.test(tt), "golf: Tuesday shows the updated plan");
  ok(/Next: Thu/.test(await card(p, "Tuesday: On your own").innerText()), "golf: Tuesday says Next: Thu");
  // Thursday: the practice center session; Tuesday's untouched task is cleared
  await fixed(ctx, "2026-12-17T07:30:00"); await reload(p);
  tt = await todayTxt(p);
  ok(/Thursday: the practice center session with your trainer/.test(tt) && /TrackMan sequence check/.test(tt), "golf: Thursday shows the the practice center session");
  ok(!/Tuesday: On your own/.test(tt), "golf: Tuesday's unchecked part does not pile up");
  ok(/Next: Sat/.test(await card(p, "Thursday: the practice center").innerText()), "golf: Thursday says Next: Sat");
  const thuShot = await shot(p, "03-today-thursday", '.sx-task:has-text("Thursday: the practice center")');
  // ... menu: Change days to Tue and Thu
  await card(p, "Thursday: the practice center").locator("[data-sx=task-more]").click(); await p.waitForTimeout(300);
  const mt = await card(p, "Thursday: the practice center").locator(".sx-more-m").innerText(); ok(/Change days/.test(mt) && /Stop repeating/.test(mt), "golf: ... menu has Change days and Stop repeating");
  await shot(p, "04-more-menu", '.sx-task:has-text("Thursday: the practice center")');
  await card(p, "Thursday: the practice center").locator("[data-sx=rep-days]").click(); await p.waitForTimeout(400);
  ok(await p.locator(".sx-rsched").count() === 1 && /Change days/.test(await p.locator(".sx-rsched").innerText()), "golf: Change days opens the picker");
  await p.locator(".sx-rsched .sx-dchip", { hasText: "Sat" }).click(); await p.waitForTimeout(200);
  await p.locator(".sx-rsched [data-sx=sched-save]").click(); await p.waitForTimeout(800);
  ok(/Next: Tue/.test(await card(p, "Thursday: the practice center").innerText()), "golf: after Change days, Next: Tue");
  await card(p, "Thursday: the practice center").locator("[data-sx=toggle]").first().click(); await p.waitForTimeout(1500);
  await fixed(ctx, "2026-12-19T10:00:00"); await reload(p); tt = await todayTxt(p);
  ok(!/Saturday: On your own/.test(tt) && /Tue and Thu, every week/.test(tt), "golf: Saturday is off after Change days");
  // Stop repeating from the Repeats row
  await p.locator(".sx-rep-row [data-sx=rep-stop]").first().click(); await p.waitForTimeout(600);
  await fixed(ctx, "2026-12-22T10:00:00"); await reload(p); tt = await todayTxt(p);
  ok(!/Tuesday: On your own/.test(tt) && !/Repeats/.test(tt), "golf: stopped, nothing shows on the next Tuesday");
  if (scheme === "dark" && dev === "phone") { await fixed(ctx, "2026-12-22T10:00:00"); }
  console.log("SHOTS " + [cardShot, pickShot, thuShot].join(" "));
});

// ---------- 2) Knitting plan with no days in the text ----------
await scenario("knitting", async (ctx, p) => {
  await fixed(ctx, "2026-12-12T11:00:00");
  await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForTimeout(1000);
  await newTask(p, "Learn to knit", KNIT, true);
  const ag = await connectAgent(ctx, BASE, "grok"); await back(p);
  const goal = (await ag.mcp("list_goals")).goals.find((g) => g.text === "Learn to knit"); const nx = await ag.mcp("get_next_task");
  await ag.mcp("report_status", { task_id: nx.task_id, goal_id: goal.id, status: "check", result: KNIT_PLAN }); await back(p);
  await card(p, KNIT).locator("[data-sx=sched-open]").click(); await p.waitForTimeout(400);
  ok(!(await p.locator(".sx-rsched .sx-dchip[aria-pressed=true]").count()), "knitting: no days prefilled");
  ok(/Pick the days it shows up in Today/.test(await p.locator(".sx-rsched").innerText()), "knitting: hint asks to pick days");
  await p.locator(".sx-rsched [data-sx=sched-save]").click(); await p.waitForTimeout(400);
  ok(/Pick at least one day/.test(await p.evaluate(() => document.body.innerText)) && await p.locator(".sx-rsched").count() === 1, "knitting: saving with no day asks for one");
  await p.locator(".sx-rsched .sx-dchip", { hasText: "Mon" }).click(); await p.locator(".sx-rsched .sx-dchip", { hasText: "Wed" }).click(); await p.waitForTimeout(200);
  await shot(p, "05-picker-knitting", ".sx-rsched");
  await p.locator(".sx-rsched [data-sx=sched-save]").click(); await p.waitForTimeout(1200);
  let tt = await todayTxt(p); ok(/Repeats/.test(tt) && /Mon and Wed, every week/.test(tt) && /Next: Mon/.test(tt), "knitting: Saturday shows it under Repeats with Next: Mon");
  await fixed(ctx, "2026-12-14T18:00:00"); await reload(p); tt = await todayTxt(p);
  ok(card(p, KNIT) && /cast on 20 stitches/.test(await card(p, KNIT).innerText()) && /Next: Wed/.test(await card(p, KNIT).innerText()), "knitting: Monday shows the whole plan as one task, Next: Wed");
  await shot(p, "06-today-knitting", '.sx-task:has-text("' + KNIT + '")');
  await card(p, KNIT).locator("[data-sx=toggle]").first().click(); await p.waitForTimeout(1500);
  ok((await p.locator(".sx-done-today").innerText()).includes(KNIT), "knitting: checks off into Done today");
});

// ---------- 3) Set up Stripe billing, Fri every 2 weeks, no agent update ----------
await scenario("stripe", async (ctx, p) => {
  await fixed(ctx, "2026-12-12T12:00:00");
  await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForTimeout(1000);
  await newTask(p, "Launch ORKr billing", STRIPE, true);
  const ag = await connectAgent(ctx, BASE, "grok"); await back(p);
  const goal = (await ag.mcp("list_goals")).goals.find((g) => g.text === "Launch ORKr billing"); const nx = await ag.mcp("get_next_task");
  await ag.mcp("report_status", { task_id: nx.task_id, goal_id: goal.id, status: "check", result: STRIPE_RES }); await back(p);
  await card(p, STRIPE).locator("[data-sx=sched-open]").click(); await p.waitForTimeout(400);
  ok(!(await p.locator(".sx-rsched .sx-dchip[aria-pressed=true]").count()), "stripe: no days prefilled");
  await p.locator(".sx-rsched .sx-dchip", { hasText: "Fri" }).click(); await p.locator(".sx-rsched .sx-seg-b", { hasText: "Every 2 weeks" }).click(); await p.waitForTimeout(200);
  ok(/Have Grok update the plan every 2 weeks/.test(await p.locator(".sx-rsched").innerText()), "stripe: toggle copy follows Every 2 weeks");
  await p.locator(".sx-rsched [data-sx=sched-save]").click(); await p.waitForTimeout(1200);
  ok(/Next: Fri/.test(await todayTxt(p)), "stripe: Next: Fri");
  const seen = [];
  for (const d of ["2026-12-18", "2026-12-25", "2027-01-01"]) { await fixed(ctx, d + "T09:00:00"); await reload(p); seen.push((await stored(p)).goals.flatMap((g) => g.subtasks).some((x) => x.rep_date === d) ? 1 : 0); if (d === "2026-12-18") { ok(/Next: Fri Jan 1/.test(await card(p, STRIPE).innerText()), "stripe: two weeks out reads Next: Fri Jan 1"); } }
  ok(seen.join() === "1,0,1", "stripe: shows every 2 weeks (Dec 18, not Dec 25, Jan 1) | " + seen.join());
  const st = await stored(p); ok(!(st.goals.flatMap((g) => g.subtasks).some((t) => t.rep_update_of)), "stripe: no update step when the toggle is off");
});

// ---------- 4) A golf plan already checked off (like s102): schedule it from the ... menu in Done today ----------
await scenario("done-golf", async (ctx, p) => {
  const HO = trackHandoffs(p);
  await fixed(ctx, "2026-12-12T14:00:00"); // Saturday
  await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForTimeout(1000);
  await newTask(p, "Get better at golf", GOLF, true);
  const ag = await connectAgent(ctx, BASE, "grok"); await back(p);
  const goal = (await ag.mcp("list_goals")).goals.find((g) => g.text === "Get better at golf"); const nx = await ag.mcp("get_next_task");
  await ag.mcp("report_status", { task_id: nx.task_id, goal_id: goal.id, status: "check", result: GOLF_PLAN }); await back(p);
  await card(p, GOLF).locator("[data-sx=ok]").click(); await p.waitForTimeout(2200);
  const row = p.locator(".sx-done-today .sx-dt", { hasText: GOLF }).first();
  ok(await row.count() === 1, "done golf: checked off with Looks good, done, in Done today");
  ok(await row.locator("[data-sx=task-more]").count() === 1, "done golf: the Done today row has a ... menu");
  // layout: ... sits left of Undo and does not overlap it or the text
  const rb = await row.evaluate((el) => { const r = (s) => { const e = el.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; }; return { more: r("[data-sx=task-more]"), undo: r(".sx-dt-undo"), txt: r(".sx-dt-b b"), row: el.getBoundingClientRect() }; });
  ok(rb.more && rb.undo && rb.more.r <= rb.undo.l + 1 && rb.more.l >= rb.txt.r - 1 && rb.more.r <= rb.row.right, "done golf: ... sits between the title and Undo without overlap " + JSON.stringify(rb));
  await row.locator("[data-sx=task-more]").click(); await p.waitForTimeout(400);
  const mt = await row.locator(".sx-more-m").innerText();
  ok(/Schedule it/.test(mt) && /Open details/.test(mt), "done golf: ... menu has Schedule it | " + mt.split(NL).join(", "));
  await shot(p, "07-done-menu", ".sx-done-today");
  await row.locator("[data-sx=sched-open]").click(); await p.waitForTimeout(500);
  ok(await row.locator(".sx-rsched").count() === 1 && !(await row.locator(".sx-more-m").count()), "done golf: Schedule it opens the picker in the Done today row");
  const pressed = await row.locator(".sx-rsched .sx-dchip[aria-pressed=true]").allInnerTexts();
  ok(pressed.join(",") === "Tue,Thu,Sat", "done golf: picker prefilled Tue, Thu, Sat from the result | " + pressed.join(","));
  await shot(p, "08-done-picker", ".sx-done-today");
  await row.locator(".sx-rsched input[data-sx=sched-upd]").check(); await p.waitForTimeout(150);
  HO.length = 0;
  await row.locator("[data-sx=sched-save]").click(); await p.waitForTimeout(1400);
  await back(p); await reload(p); await p.waitForTimeout(1500);
  ok(setsFor(HO, nx.task_id).length === 0 && wakesIn(HO).length === 0, "done golf: schedule save (weekly update on) sends no set and queues no wake for the done task | " + brief(HO));
  const doneNow = await ag.mcp("get_next_task", { task_id: nx.task_id, goal_id: goal.id });
  ok(doneNow.task == null && doneNow.reason === "done", "done golf: the scheduled task is still done on ORKr | " + doneNow.reason);
  let st = await stored(p); let src = st.goals.find((g) => g.text === "Get better at golf").subtasks.find((t) => t.text === GOLF);
  ok(src.done && src.repeat && src.repeat.days.join() === "2,4,6" && src.repeat.upd === true, "done golf: schedule saved, task stays done");
  let tt = await todayTxt(p);
  ok(/Saturday: On your own/.test(tt) && /Speed stick ladder/.test(tt), "done golf: Saturday's part shows in Today");
  ok((await p.locator(".sx-done-today .sx-dt", { hasText: GOLF }).locator("[data-sx=task-more]").count()) === 0, "done golf: once scheduled, the done row has no second Schedule it");
  // Make a task from the done row, set it to Grok: only the new task is sent, never the done s102-like source
  HO.length = 0;
  const drow = p.locator(".sx-done-today .sx-dt", { hasText: GOLF }).first();
  await drow.locator(".sx-dt-make").click(); await p.waitForTimeout(800);
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await p.waitForTimeout(800);
  await p.locator(".sx-who .sx-pick-row, .sx-pick-row", { hasText: /Grok/ }).first().click(); await p.waitForTimeout(2500);
  const mk = (await stored(p)).goals.flatMap((g) => g.subtasks).find((t) => !t.done && t.who === "agent" && t.id !== nx.task_id && !t.rep_of && !t.rep_update_of);
  ok(!!mk && setsFor(HO, mk.id).length >= 1, "done golf: Make a task then Grok sends the new task | " + brief(HO));
  ok(setsFor(HO, nx.task_id).length === 0 && !HO.some((x) => x.res && "wake" in x.res && x.res.task_id === nx.task_id), "done golf: Make a task queues no set or wake for the done source | " + brief(HO));
  // A stale copy that sends the done task again as done must not reopen it or wake it
  const stale = await p.evaluate(async (a) => { const r = await fetch("/api/handoff", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ op: "set", goal: { id: a.g }, task: { id: a.t, text: a.text, agent_id: a.agent, status: "done" } }) }); return r.json(); }, { g: goal.id, t: nx.task_id, text: GOLF, agent: src.repeat.agent_id });
  const afterStale = await ag.mcp("get_next_task", { task_id: nx.task_id, goal_id: goal.id });
  ok(stale && !stale.wake && afterStale.reason === "done", "done golf: a set that still says done does not reopen or wake the done task | " + JSON.stringify({ ignored: stale && stale.ignored, wake: stale && stale.wake, reason: afterStale.reason }));
  await fixed(ctx, "2026-12-17T08:00:00"); await reload(p); tt = await todayTxt(p);
  ok(/Thursday: the practice center session with your trainer/.test(tt) && /Next: Sat/.test(await card(p, "Thursday: the practice center").innerText()), "done golf: Thursday shows the the practice center session, Next: Sat");
  // Week tab, Done group: a done task there also has the ... menu with Schedule it
  await p.locator("[data-sx=tab][data-k=week]").first().click(); await p.waitForTimeout(700);
  const wk = card(p, GOLF);
  const hasMore = await wk.locator("[data-sx=task-more]").count();
  ok(hasMore === 0, "done golf: the scheduled source on the Week tab offers no second schedule (more=" + hasMore + ")");
});

// ---------- 5) Final step of a step task ----------
await scenario("steps", async (ctx, p) => {
  await fixed(ctx, "2026-12-12T15:00:00");
  await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForTimeout(1000);
  await newTask(p, "Get better at golf", "Practice 50 wedge shots from 80 yards", true);
  const ag = await connectAgent(ctx, BASE, "grok"); await back(p);
  const goal = (await ag.mcp("list_goals")).goals.find((g) => g.text === "Get better at golf");
  const plan = await ag.mcp("add_note", { title: "Golf week plan", text: "Two steps.", goal_id: goal.id, as_steps: true, tasks: [{ title: "Review practice notes", for: "agent", agent: "Grok" }, { title: "Write the weekly plan", for: "agent", agent: "Grok" }] });
  ok(plan.ok === true, "steps: Grok offered a 2 step plan"); await back(p);
  if (!(await p.locator(".sx-review-sheet").count()) && await p.locator(".sx-revtask [data-sx=review-open]").count()) { await p.locator(".sx-revtask [data-sx=review-open]").first().click(); await p.waitForTimeout(600); } await p.locator('[data-sx="plan-accept-steps"]').first().click(); await p.waitForTimeout(2500);
  const find = async () => { const st = await stored(p); for (const g of st.goals) for (const t of g.subtasks) if (t.text === "Golf week plan") return { g, t }; return null; };
  let f = await find(); ok(!!f && (f.t.steps || []).length === 2, "steps: accepted as one task with 2 steps");
  const id = f.t.id, gid = f.g.id;
  await ag.mcp("get_next_task", { task_id: id, goal_id: gid });
  await ag.mcp("report_status", { task_id: id, goal_id: gid, status: "working", result: "Reading the the practice center notes." });
  await ag.mcp("report_status", { task_id: id, goal_id: gid, status: "check", result: "the practice center notes reviewed: flexibility, sequence and posting are the focus. Notes: https://orkr.app/learn" }); await back(p);
  const c1 = card(p, "Golf week plan");
  ok(!(await c1.locator("[data-sx=sched-open]").count()) && /Looks good, next step/.test(await c1.innerText()), "steps: step 1 of 2 has no Schedule it");
  await c1.locator("[data-sx=step-ok]").click(); await p.waitForTimeout(2000); await back(p);
  await ag.mcp("get_next_task", { task_id: id, goal_id: gid });
  await ag.mcp("report_status", { task_id: id, goal_id: gid, status: "working", result: "Writing the weekly plan." });
  await ag.mcp("report_status", { task_id: id, goal_id: gid, status: "check", result: GOLF_PLAN + NL + "the practice center notes: https://orkr.app/learn" }); await back(p);
  const c2 = card(p, "Golf week plan");
  const sb = await c2.locator(".sx-okcard .sx-btn").allInnerTexts();
  ok(sb.map((s) => s.trim()).join(",") === "Looks good, done,Schedule it,Change this", "steps: final step card has Looks good, done, Schedule it, Change this | " + sb.join(","));
  await shot(p, "09-final-step-card", '.sx-task:has-text("Golf week plan")');
  await c2.locator("[data-sx=sched-open]").click(); await p.waitForTimeout(500);
  const pressed = await card(p, "Golf week plan").locator(".sx-rsched .sx-dchip[aria-pressed=true]").allInnerTexts();
  ok(pressed.join(",") === "Tue,Thu,Sat", "steps: picker prefilled Tue, Thu, Sat from the step results | " + pressed.join(","));
  await shot(p, "10-final-step-picker", ".sx-rsched");
  await card(p, "Golf week plan").locator("[data-sx=sched-save]").click(); await p.waitForTimeout(2500); await back(p);
  f = await find();
  ok(!!f.t.done && f.t.repeat && f.t.repeat.days.join() === "2,4,6", "steps: schedule saved and the step task is checked off (done=" + f.t.done + ", steps " + (f.t.steps || []).map((x) => x.state).join() + ")");
  ok((f.t.steps || []).every((x) => x.state === "done"), "steps: the final step is approved");
  let tt = await todayTxt(p);
  ok(/Saturday: On your own/.test(tt) && (await p.locator(".sx-done-today").innerText()).includes("Golf week plan"), "steps: Saturday's part in Today, the step task in Done today");
  const nx2 = await ag.mcp("get_next_task"); ok(!nx2.task_id || nx2.task_id !== id, "steps: the step task is closed for Grok | " + String(nx2.text || "").slice(0, 60));
  await fixed(ctx, "2026-12-17T08:00:00"); await reload(p); tt = await todayTxt(p);
  ok(/Thursday: the practice center session with your trainer/.test(tt), "steps: Thursday shows the the practice center session");
  await shot(p, "11-steps-thursday", '.sx-task:has-text("Thursday: the practice center")');
});

console.log("RESULT " + C.pass + " passed, " + C.fail + " failed");
await b.close(); process.exit(C.fail ? 1 : 0);
