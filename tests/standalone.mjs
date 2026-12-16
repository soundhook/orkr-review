// Home Screen app (standalone) regressions, LOCAL ONLY. Chromium phone with CDP: display-mode standalone + a 59px notch inset,
// and a fresh storage that only has the plan cookie (an iPhone Home Screen app keeps its own storage apart from Safari).
import fs from "node:fs";
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./cards/brief-lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const scheme = process.argv[2] || "light", V = "chromium-phone-" + scheme;
const OUT = "/workspace/orkr-review/next-push-1214-mcp-links/shots-mine/hunt-out/"; fs.mkdirSync(OUT, { recursive: true });
const C = mkCheck(), ok = C.ok;
const b = await launch("chromium");
const A = await ctxFor(b, "chromium", "phone", scheme, BASE); const p = await A.newPage(); const errs = watch(p);
const W = (ms) => p.waitForTimeout(ms);
const G = "Get organized for the holidays", T1 = "Book dinner Saturday for 2 in Example City", T2 = "40 minute mobility session Tuesday";
async function addTask(pg, text, first) {
  if (first) { await pg.fill("#sx-goal-text", G); await pg.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await pg.waitForTimeout(500); }
  else { await pg.locator("[data-sx=add-open], button:has-text('Add Task or Goal')").first().click(); await pg.waitForTimeout(400); }
  await pg.fill("#sx-task-text", text); const r = pg.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
  await pg.locator("button", { hasText: /^Add task$/ }).first().click(); await pg.waitForTimeout(700);
  await pg.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await pg.waitForTimeout(500); await pg.locator("button", { hasText: /^Copy and open Grok/ }).first().click(); await pg.waitForTimeout(600);
}
// iOS Home Screen app as Safari reports it: navigator.standalone, display-mode standalone, and the page filling the whole screen.
async function standalone(pg, top) { await pg.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} } : mm(q)); Object.defineProperty(screen, "height", { get: () => window.innerHeight }); Object.defineProperty(screen, "width", { get: () => window.innerWidth }); }); return standalone0(pg, top); }
async function standalone0(pg, top) { const s = await pg.context().newCDPSession(pg); await s.send("Emulation.setEmulatedMedia", { features: [{ name: "display-mode", value: "standalone" }] }); let inset = false; try { await s.send("Emulation.setSafeAreaInsetsOverride", { insets: { top, bottom: 34 } }); inset = true; } catch (e) { inset = false; } return inset; }
try {
  await p.goto(BASE + "/", { waitUntil: "load" }); await W(1000);
  await addTask(p, T1, true); await addTask(p, T2, false);
  const ag = await connectAgent(A, BASE, "grok"); ok(ag.got, "Grok connected");
  await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(2500);
  const tid = (await ag.mcp("get_next_task")).task_id; const goal = (await ag.mcp("list_goals")).goals.find((g) => g.text === G);
  await ag.mcp("report_status", { task_id: tid, goal_id: goal.id, status: "check", result: "Three tables open Saturday at 7 PM: Bluewater Grill, Cucina Enoteca, The Winery. Pick one and say book it." });
  // In the browser (no notch inset) the header sits at the very top: no gap.
  const topA = await p.locator(".sx-top").evaluate((e) => e.getBoundingClientRect().top);
  ok(topA === 0, "browser: header at the top with no gap | top " + topA);
  // The Home Screen app: same cookie, its own empty storage.
  const B = await ctxFor(b, "chromium", "phone", scheme, BASE); await B.addCookies(await A.cookies());
  const q = await B.newPage(); const errsB = watch(q); const inset = await standalone(q, 59);
  await q.goto(BASE + "/", { waitUntil: "load" }); await q.waitForTimeout(3500);
  const isHome = await q.evaluate(() => matchMedia("(display-mode: standalone)").matches); ok(isHome, "standalone display mode is on");
  let txt = await q.evaluate(() => document.body.innerText);
  ok(!/super power/i.test(txt), "standalone with an empty plan: no first-time page");
  ok(/Your plan is ready to open/.test(txt) && /2 tasks/.test(txt) && /Open my plan/.test(txt), "standalone: one-tap Open my plan card | " + txt.replace(/\s+/g, " ").slice(0, 200));
  { const hb = await q.locator(".sx-top").evaluate((e) => { const r = e.getBoundingClientRect(); return { top: r.top, h: r.height }; }); ok(hb.top >= 47, "standalone: header clears the notch | " + JSON.stringify(hb)); }
  await q.screenshot({ path: OUT + "10-standalone-open-card-" + V + ".png" });
  await q.locator("[data-sx=mine-open]").click(); await q.waitForTimeout(1500);
  txt = await q.evaluate(() => document.body.innerText);
  ok(txt.includes(T1) && txt.includes(T2), "after Open my plan: both tasks are in the planner");
  ok(/Grok finished\. Your OK\./.test(txt) && /Looks good, done/.test(txt), "the task waiting for review keeps its result and buttons");
  ok(await q.locator("[data-sx=tab][data-k=today]").count() > 0, "Today/Week/Month tabs show");
  await q.screenshot({ path: OUT + "11-standalone-plan-" + V + ".png" });
  await q.reload({ waitUntil: "load" }); await q.waitForTimeout(2500); txt = await q.evaluate(() => document.body.innerText);
  ok(txt.includes(T1) && !/Your plan is ready to open/.test(txt), "after reload the plan stays, no card again");
  // Looks good, done on the Home Screen app reaches ORKr (same ids)
  await q.locator(".sx-task", { hasText: T1 }).first().locator("[data-sx=ok]").click(); await q.waitForTimeout(1500);
  const n1 = await ag.mcp("get_next_task", { task_id: tid, goal_id: goal.id }); ok(n1.reason === "done", "Looks good, done in the Home Screen app checks it off on ORKr | " + n1.reason);
  ok(!errsB.length, "no page errors (standalone) " + JSON.stringify(errsB.slice(0, 3)));
} catch (e) { ok(false, "threw: " + String(e && e.message || e).split("\n")[0].slice(0, 300)); }
ok(!errs.length, "no page errors " + JSON.stringify(errs.slice(0, 3)));
await b.close(); console.log("RESULT pass=" + C.pass + " fail=" + C.fail); process.exit(C.fail ? 1 : 0);
