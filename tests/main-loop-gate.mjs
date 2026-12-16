// Main loop gate (Dec 15, all users), LOCAL ONLY, busy-shape fixture. Permanent check for every release.
// add a task (double tap) and pick Grok, reload, card shows working, agent reports an unfinished result ("Not built yet...")
// and the card must NOT show "Grok finished. Your OK.", agent reports finished and the card shows "Grok finished. Your OK.",
// Review it opens the full result, "Looks good, done" (double tap) checks it off once and shows it in Done today, reload keeps it.
// Also: a task already stuck at "finished, your OK" with a "Not built yet" result goes back to working on load.
// Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/main-loop-gate.mjs <chromium|webkit> <phone|desktop> <light|dark> [standalone]
import fs from "node:fs";
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./cards/brief-lib.mjs";
import { seedPlanInPage, addNotes } from "./fixtures/busy-shape.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev = process.argv[3] || "phone", scheme = process.argv[4] || "light", sa = process.argv[5] === "standalone";
const V = eng + "-" + dev + "-" + scheme + (sa ? "-standalone" : "");
const OUT = new URL("./fp-logs/main-loop-shots/", import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const C = mkCheck(), ok = C.ok;
const b = await launch(eng); const ctx = await ctxFor(b, eng, dev === "desktop" ? "desktop" : "phone", scheme, BASE); const p = await ctx.newPage(); const errs = watch(p); p.setDefaultTimeout(9000);
if (sa) await p.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} } : mm(q)); });
const W = (ms) => p.waitForTimeout(ms);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(1700); };
const tab = async (k) => { const nav = (n) => p.locator("[data-sx=nav][data-k=" + n + "]:visible").first(); if (await nav("plan").count()) { await nav("plan").click(); await W(400); } const t = p.locator("[data-sx=tab][data-k=" + k + "]:visible").first(); if (await t.count()) { await t.click(); await W(500); } };
const shot = async (n) => { await W(250); await p.screenshot({ path: OUT + n + "-" + V + ".png" }).catch(() => {}); };
const T = "Paste pictures into a note";
const tcard = () => p.locator(".sx-task").filter({ has: p.locator(".sx-ttl", { hasText: new RegExp("^" + T + "$") }) }).first();
const cardText = async () => (await tcard().innerText().catch(() => "")).replace(/\n+/g, " | ");
const lsT = () => p.evaluate((T) => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); const out = []; for (const g of j.goals) for (const t of g.subtasks) if (t.text === T) out.push({ g: g.id, id: t.id, done: !!t.done, status: t.status, who: t.who }); return out; }, T);
const cnt = async () => { const m = /(\d+) of (\d+)\s*done(?: today)?\b/.exec((await p.evaluate(() => document.body.innerText)).replace(/\n/g, " ")); return m ? +m[1] : -1; };
const tapTwice = async (loc) => { await loc.scrollIntoViewIfNeeded(); await W(200); const q = await loc.boundingBox(); await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2); };
try {
  await fetch(BASE + "/__reset-limits");
  await p.goto(BASE + "/", { waitUntil: "load" }); await W(1000);
  await p.fill("#sx-goal-text", "ORKestrate"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(500);
  await p.fill("#sx-task-text", "Find 3 bounce houses under $300"); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700);
  await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await W(500); await p.locator("button[data-sx=grok-go], button[data-sx=grok-close]").first().click(); await W(600);
  const ag = await connectAgent(ctx, BASE, "grok"); ok(ag.got, "main loop: Grok connected"); await back(); await back();
  const gid = (await ag.mcp("list_goals")).goals.find((g) => g.text === "ORKestrate").id;
  const nt = await p.evaluate(seedPlanInPage); ok(nt >= 17, "main loop: busy-shape plan has 17+ tasks | " + nt);
  await addNotes(ag.mcp, gid); await back(); await back();
  await p.reload({ waitUntil: "load" }); await W(1800); await tab("today");
  const c0 = await cnt();

  // 1. add a task (double tap) and pick Grok
  if (!(await p.locator("#sx-task-text").isVisible().catch(() => false))) { await p.locator("[data-sx=add-open]").first().click(); await W(400); }
  await p.fill("#sx-task-text", T); const gr2 = p.locator("input[name=goal]"); if (await gr2.count() > 1) await gr2.nth(1).check();
  await tapTwice(p.locator("button", { hasText: /^Add task$/ }).first()); await W(900);
  ok((await lsT()).length === 1, "main loop: double tap on Add task adds it once | " + (await lsT()).length);
  if (!(await p.locator(".sx-pick-row").count())) { const sb = tcard().locator("button, [data-sx]", { hasText: /^Set an agent$/ }).first(); if (await sb.count()) { await sb.scrollIntoViewIfNeeded(); await sb.click(); await W(700); } }
  { const gr = p.locator(".sx-pick-row", { hasText: /Grok/ }).first(); await gr.scrollIntoViewIfNeeded(); const q = await gr.boundingBox(); await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2); }
  await W(900);
  await p.reload({ waitUntil: "load" }); await W(1800); await tab("today");
  let L = await lsT(); ok(L.length === 1 && L[0].who === "agent", "main loop: added once and set to Grok, kept after reload | " + JSON.stringify(L));

  // 2. working
  await ag.mcp("get_next_task", { task_id: L[0].id, goal_id: L[0].g }).catch(() => {});
  await ag.mcp("report_status", { task_id: L[0].id, goal_id: L[0].g, status: "working", result: "Looking at how pictures can go in notes." }); await back(); await back();
  let ct = await cardText(); ok(/working/i.test(ct) && !/finished\. Your OK/.test(ct), "main loop: the card shows working | " + ct.slice(0, 160)); await shot("1-working");

  // 3. unfinished result reported as check: must not show finished
  const un = await ag.mcp("report_status", { task_id: L[0].id, goal_id: L[0].g, status: "check", result: "Not built yet. You approved the design on Dec 14 at 11:19 PM PT. Building waits until the bug fixes you pushed are live." });
  await back(); await back();
  L = await lsT(); ct = await cardText();
  ok(L.length === 1 && L[0].status !== "check" && !L[0].done, "main loop: an unfinished result does not put the task at finished | " + JSON.stringify(L) + " reply " + JSON.stringify(un).slice(0, 160));
  ok(un && un.ok === true && un.status === "working" && /not done yet/.test(un.note || ""), "main loop: ORKr accepted the unfinished check report and kept it as working on the server | " + JSON.stringify(un).slice(0, 220));
  { const nx = await ag.mcp("get_next_task", { task_id: L[0].id, goal_id: L[0].g }).catch((e) => ({ err: String(e) })); ok(nx && nx.reason !== "waiting_for_review", "main loop: ORKr does not hold the unfinished task for the person's review | " + JSON.stringify(nx).slice(0, 160)); }
  ok(!/finished\. Your OK/.test(ct) && (await tcard().locator("[data-sx=ok]").count()) === 0, "main loop: the card does not show Grok finished. Your OK. for an unfinished result | " + ct.slice(0, 200));
  ok(/working/i.test(ct), "main loop: the card stays working after the unfinished result | " + ct.slice(0, 160)); await shot("2-unfinished-stays-working");
  await p.reload({ waitUntil: "load" }); await W(1800); await tab("today");
  L = await lsT(); ok(L[0] && L[0].status !== "check", "main loop: reload keeps it not finished | " + JSON.stringify(L));

  // 3b. a task already stuck at finished with an unfinished result (reported before the fix) goes back to working on load
  await p.evaluate((T) => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); for (const g of j.goals) for (const t of g.subtasks) if (t.text === T) { t.status = "check"; t.result = "Not built yet. You approved the design on Dec 14 at 11:19 PM PT."; } localStorage.setItem("orkr.ritual.v1", JSON.stringify(j)); }, T);
  await p.reload({ waitUntil: "load" }); await W(1800); await tab("today"); await back();
  L = await lsT(); ct = await cardText();
  ok(L[0] && L[0].status === "working" && !/finished\. Your OK/.test(ct), "main loop: a task stuck at finished with a Not built yet result goes back to working on load | " + JSON.stringify(L) + " " + ct.slice(0, 120)); await shot("3-stuck-goes-back");

  // 4. agent reports finished
  await ag.mcp("report_status", { task_id: L[0].id, goal_id: L[0].g, status: "working", result: "Building pictures in notes." });
  await ag.mcp("report_status", { task_id: L[0].id, goal_id: L[0].g, status: "check", result: "Built and live: pasting a picture into a note shows a small thumbnail with an x to remove it. Checked on your plan." });
  await back(); await back(); await p.reload({ waitUntil: "load" }); await W(1800); await tab("today");
  L = await lsT(); ct = await cardText();
  ok(L[0] && L[0].status === "check" && /finished\. Your OK\./.test(ct), "main loop: a finished result shows Grok finished. Your OK. | " + JSON.stringify(L) + " " + ct.slice(0, 160)); await shot("4-finished");

  // 5. Review it
  const ri = tcard().locator(".sx-review-it").first();
  ok((await ri.count()) === 1, "main loop: Review it shows on the finished card");
  if (await ri.count()) {
    await ri.scrollIntoViewIfNeeded(); await ri.click(); await W(800);
    const sheet = await p.evaluate(() => { const h = document.querySelector("#sx-ri-h"); const s = h && h.closest("section, [role=dialog], .sx-task-sheet"); return s ? s.innerText : ""; });
    ok(/Built and live: pasting a picture/.test(sheet), "main loop: Review it opens the full result | " + sheet.replace(/\n+/g, " | ").slice(0, 160)); await shot("5-review-it");
    const cl = p.locator('[data-sx="review-it-close"]:visible').last(); if (await cl.count()) { await cl.click(); await W(600); }
  }

  // 6. Looks good, done (double tap) checks it off once, shows in Done today
  const okb = tcard().locator("[data-sx=ok]").first();
  ok((await okb.count()) === 1, "main loop: Looks good, done shows");
  await tapTwice(okb); await W(1800);
  L = await lsT(); ok(L.length === 1 && L[0].done, "main loop: Looks good, done (double tap) checks it off once | " + JSON.stringify(L));
  const dt = await p.locator(".sx-dt", { hasText: T }).count(); ok(dt === 1, "main loop: it shows once in Done today | " + dt);
  ok((await cnt()) === c0 + 1, "main loop: the done counter went up by one | " + c0 + " -> " + (await cnt())); await shot("6-done");
  await p.reload({ waitUntil: "load" }); await W(1600); await tab("today");
  L = await lsT(); ok(L.length === 1 && L[0].done && (await p.locator(".sx-dt", { hasText: T }).count()) === 1, "main loop: after a reload it is still done once");
  const nx = await ag.mcp("get_next_task", { task_id: L[0].id, goal_id: L[0].g }); ok(nx.reason === "done", "main loop: ORKr agrees it is done | " + (nx.reason || ""));

  // 7. Looks good, done still checks off when the Make tasks panel is open (Make tasks never blocks it)
  const T2 = "Draft the tee time reminder";
  if (!(await p.locator("#sx-task-text").isVisible().catch(() => false))) { await p.locator("[data-sx=add-open]").first().click(); await W(400); }
  await p.fill("#sx-task-text", T2); await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(900);
  if (!(await p.locator(".sx-pick-row").count())) { const sb = p.locator(".sx-task").filter({ hasText: T2 }).locator("button, [data-sx]", { hasText: /^Set an agent$/ }).first(); if (await sb.count()) { await sb.click(); await W(700); } }
  { const gr = p.locator(".sx-pick-row", { hasText: /Grok/ }).first(); if (await gr.count()) { await gr.click(); await W(900); } }
  const L2 = await p.evaluate((T) => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); for (const g of j.goals) for (const t of g.subtasks) if (t.text === T) return { g: g.id, id: t.id, who: t.who }; return null; }, T2);
  if (L2) {
    await ag.mcp("report_status", { task_id: L2.id, goal_id: L2.g, status: "check", result: "Draft ready: Tee time Saturday 3:40 PM at Lakeside Golf Club." }); await back(); await back(); await tab("today");
    const c2 = () => p.locator(".sx-task").filter({ hasText: T2 }).first();
    const mt = c2().locator('[data-sx="mt-open"]').first();
    if (await mt.count()) { await mt.scrollIntoViewIfNeeded(); await mt.click(); await W(700); }
    const ok2 = c2().locator('[data-sx="ok"]').first();
    const panel = await p.locator(".sx-mt").count();
    ok((await ok2.count()) === 1 && panel === 1, "main loop: Make tasks panel is open and Looks good, done still shows | panel " + panel + " ok " + (await ok2.count())); await shot("7a-mt-open");
    if (await ok2.count()) { await ok2.scrollIntoViewIfNeeded(); await ok2.click(); await W(1600); }
    const d2 = await p.evaluate((T) => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); for (const g of j.goals) for (const t of g.subtasks) if (t.text === T) return !!t.done; return null; }, T2);
    ok(d2 === true, "main loop: Looks good, done checks off with the Make tasks panel open | " + d2 + " who " + L2.who); await shot("7-mt-open-done");
  } else ok(false, "main loop: second task missing");
} catch (e) { ok(false, "threw: " + String(e && e.message || e).split("\n")[0].slice(0, 300)); await p.screenshot({ path: OUT + "zz-error-" + V + ".png" }).catch(() => {}); }
errs.splice(0, errs.length, ...errs.filter((e) => !/due to access control checks/.test(e)));
ok(!errs.length, "no page errors " + JSON.stringify(errs.slice(0, 3)));
await b.close(); console.log("RESULT pass=" + C.pass + " fail=" + C.fail); process.exit(C.fail ? 1 : 0);
