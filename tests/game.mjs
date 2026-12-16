// Game pieces (Dec 13): Donny streak, check-off pop, double taps, undo, all-done moment, week card, share sheet, friend link, X link,
// gentle pause, Learn tiny step, midnight PT and Tokyo, Home Screen notch. LOCAL ONLY (127.0.0.1), fake keys.
// Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/game.mjs <chromium|webkit> <phone|desktop> <light|dark>
import fs from "node:fs";
import { launch, ctxFor, watch, mkCheck } from "./cards/brief-lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev = process.argv[3] || "phone", scheme = process.argv[4] || "light", V = eng + "-" + dev + "-" + scheme;
const OUT = "/workspace/orkr-review/next-push-1213-streak-share/screenshots/"; fs.mkdirSync(OUT, { recursive: true });
const C = mkCheck(), ok = C.ok;
const b = await launch(eng); const ctx = await ctxFor(b, eng, dev, scheme, BASE);
await ctx.addInitScript(() => { window.__shared = []; try { Object.defineProperty(navigator, "share", { configurable: true, value: (d) => { window.__shared.push(d); return Promise.resolve(); } }); } catch (e) {} });
const p = await ctx.newPage(); const errs = watch(p); p.setDefaultTimeout(9000);
const W = (ms) => p.waitForTimeout(ms);
const shot = async (n) => { await W(200); await p.screenshot({ path: OUT + "g-" + n + "-" + V + ".png" }); };
const txt = () => p.evaluate(() => document.body.innerText);
const today = async () => { const tt = p.locator("[data-sx=tab][data-k=today]").first(); if (await tt.count() && await tt.isVisible()) { await tt.click(); await W(400); } };
const dbl = async (loc) => { await loc.scrollIntoViewIfNeeded(); const box = await loc.boundingBox(); const x = box.x + box.width / 2, y = box.y + box.height / 2; await p.mouse.click(x, y); await W(120); await p.mouse.click(x, y); };
const tasks = () => p.evaluate(() => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1") || "{}"); return (j.goals || []).flatMap((g) => (g.subtasks || []).map((t) => ({ gid: g.id, id: t.id, text: t.text, done: !!t.done, done_at: t.done_at || "" }))); });
const card = () => p.locator(".sx-donny:not(.sx-pause):not(.sx-week)").first();
const cardTxt = async () => (await card().innerText().catch(() => "")).replace(/\s+/g, " ");
const G = "Get organized for the holidays", TS = ["Buy wrapping paper", "Call mom about Christmas dinner", "Book the dog sitter for Dec 24"];
async function addTask(text) {
  if (!(await p.locator("#sx-task-text").isVisible().catch(() => false))) { await p.locator("[data-sx=add-open]").first().click(); await W(400); }
  await p.fill("#sx-task-text", text); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700); await p.keyboard.press("Escape"); await W(200);
}
const checkBtn = (text) => p.locator(".sx-task", { hasText: text }).first().locator("[data-sx=toggle]").first();
try {
  await p.goto(BASE + "/", { waitUntil: "load" }); await W(1000);
  await p.fill("#sx-goal-text", G); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(600);
  for (const t of TS) await addTask(t);
  await p.goto(BASE + "/?view=plan", { waitUntil: "load" }); await W(1200); await today();
  let c = await cardTxt(); ok(/No streak yet/.test(c) && /Hi, I'm Donny/.test(c), "Donny card on a fresh plan | " + c.slice(0, 160));
  ok(/One thing first/.test(c), "Donny shows one thing first");
  ok(/Today's loop: 0 checked off today/.test(c), "daily loop starts at 0 checked off");
  await shot("1-donny-fresh");
  // first check-off of the day: pop with Streak started, streak 1
  await checkBtn(TS[0]).click(); await W(250);
  const pop = await p.locator(".sx-dn-pop.is-on").innerText().catch(() => ""); ok(/Streak started/.test(pop) && /1 done today/.test(pop), "check-off pop: Streak started, 1 done today | " + pop.replace(/\s+/g, " "));
  await shot("2-pop-first");
  await W(1600); c = await cardTxt(); ok(/1-day streak/.test(c) && /Day 1\. Nice start\./.test(c), "streak is 1 after the first check-off | " + c.slice(0, 120));
  // double tap on the next check: no double counting, no duplicates
  await dbl(checkBtn(TS[1])); await W(1800);
  let ts = await tasks(); const nDone = ts.filter((x) => x.done).length; c = await cardTxt();
  ok(ts.length === 3 && new Set(ts.map((x) => x.text)).size === 3, "double tap: no duplicate tasks | " + ts.length);
  ok(/1-day streak/.test(c), "double tap: streak still 1 | " + c.slice(0, 60));
  ok(new RegExp("Today's loop: " + nDone + " checked off today").test(c), "loop count matches what is done (" + nDone + ")");
  // Undo everything: streak goes back, nothing comes back twice
  for (let k = 0; k < 4; k++) { const u = p.locator("[data-sx=undo-done]").first(); if (!(await u.count())) break; await u.click(); await W(700); }
  await W(800); c = await cardTxt(); ts = await tasks(); ok(ts.every((x) => !x.done) && /No streak yet/.test(c), "Undo all: streak back to none | " + c.slice(0, 60));
  await p.reload({ waitUntil: "load" }); await W(1400); await today(); c = await cardTxt(); ok(/No streak yet/.test(c), "after reload: still no streak (Undo stuck)");
  // check all three: all-done moment once
  for (const t of TS) { await checkBtn(t).click(); await W(1500); }
  await W(800);
  const cel = p.locator(".sx-cel"); ok(await cel.count() === 1, "all done: one celebration card in the list");
  ok(await p.locator(".sx-cel-new").count() === 1, "celebration animates the first time");
  ok(await p.locator(".sx-celebrate, [aria-modal=true]:visible").count() === 0, "celebration never covers the page");
  const celT = (await cel.innerText().catch(() => "")).replace(/\s+/g, " "); ok(/All done for today/.test(celT) && /3 tasks checked off today/.test(celT), "celebration text has the real count | " + celT.slice(0, 120));
  const celX = await cel.locator("a[data-sx=game-x]").getAttribute("href").catch(() => ""); ok(/^https:\/\/x\.com\/intent\/post\?text=/.test(celX) && /utm_source%3Dx/.test(celX) && /utm_campaign%3Dday/.test(celX), "celebration Share on X opens X compose with utm");
  await shot("3-celebrate");
  const u0 = p.locator("[data-sx=undo-done]").first(); await u0.click({ timeout: 4000 }); await W(900); ok(await p.locator(".sx-cel").count() === 0, "Undo right after works and the card leaves");
  for (const t of TS) { const cb = checkBtn(t); if (await cb.count() && !(await p.locator(".sx-dt", { hasText: t }).count())) { await cb.click(); await W(1500); } }
  await W(800); ok(await p.locator(".sx-cel").count() === 1 && await p.locator(".sx-cel-new").count() === 0, "checking it off again: card back, no second animation the same day");
  await p.reload({ waitUntil: "load" }); await W(1600); await today(); ok(await p.locator(".sx-cel-new").count() === 0 && await p.locator(".sx-cel").count() === 1, "after reload: card stays, no animation again");
  const donnyTxt = (await p.locator(".sx-cel").innerText()).replace(/\s+/g, " "); ok(/All done for today/.test(donnyTxt), "all-done card after reload");
  { const c2 = await p.evaluate(() => JSON.parse(localStorage.getItem("orkr.game.v1")).celebrated); ok(!!c2, "celebrated day stored"); }
  /* old overlay checks removed */
  if (false) {
  }
  let body = await txt(); ok(!/Nothing left for today/.test(body) && /All done for today/.test(body), "empty Today: the All-done card shows and the old duplicate line is gone");
  await shot("4-all-done-today");
  // Done today row: one tap Share on X with the task
  const dx = await p.locator(".sx-dt-share").first().getAttribute("href").catch(() => ""); ok(/x\.com\/intent\/post/.test(dx) && /orkrapp/.test(decodeURIComponent(dx)) && /utm_campaign%3Dtask/.test(dx), "Done today row: Share on X link | " + decodeURIComponent(dx).slice(0, 140));
  ok(new RegExp("I just finished").test(decodeURIComponent(dx)), "task post is first person");
  // Share sheet from Donny
  await p.locator(".sx-cel [data-sx=game-share]").click(); await W(700);
  const sh = p.locator(".sx-gm-share"); ok(await sh.count() === 1, "share sheet opens");
  const post = await sh.locator(".sx-gm-post").innerText(); ok(/I checked off everything on today.s list with @orkrapp: 3 tasks\./.test(post), "day post text uses real counts | " + post);
  const cvOk = await p.evaluate(() => { const cv = document.querySelector(".sx-gm-canvas"); if (!cv) return false; const d = cv.getContext("2d").getImageData(230, 315, 1, 1).data; return d[2] > 200 && d[0] < 80; });
  ok(cvOk, "share card canvas draws Donny");
  await shot("5-share-sheet");
  await sh.locator("[data-sx=game-friend]").click(); await W(400);
  const shared = await p.evaluate(() => window.__shared); ok(shared.length === 1 && /\/share\/\?utm_source=friend/.test(shared[0].url), "Send to a friend shares a read-only link | " + (shared[0] && shared[0].url || "").slice(0, 90));
  await p.keyboard.press("Escape"); await W(400); ok(await p.locator(".sx-gm-share").count() === 0, "Escape closes the share sheet");
  if (shared[0]) { const q = await ctx.newPage(); const qe = watch(q); await q.goto(shared[0].url.replace("https://orkr.app", BASE), { waitUntil: "load" }); await q.waitForTimeout(600);
    const qt = (await q.evaluate(() => document.body.innerText)).replace(/\s+/g, " "); ok(/3 tasks, all done today/.test(qt) && /Make your own plan/.test(qt), "friend page shows the card read only | " + qt.slice(0, 160));
    await q.screenshot({ path: OUT + "g-6-friend-page-" + V + ".png" }); ok(!qe.length, "friend page: no errors " + JSON.stringify(qe.slice(0, 2)));
    await q.goto(BASE + "/share/#d=garbage", { waitUntil: "load" }); const qg = await q.evaluate(() => document.body.innerText); ok(/Make your own plan/.test(qg), "friend page with a bad link still loads"); await q.close(); }
  // Week card
  await p.locator("[data-sx=tab][data-k=week]").first().click(); await W(500);
  const wk = (await p.locator(".sx-week").innerText().catch(() => "")).replace(/\s+/g, " "); ok(/This week: 3 tasks done/.test(wk), "Week card: real count | " + wk);
  await shot("7-week-card"); await today();
  // Streak across days: yesterday and the day before in the log -> 3; matches OrkrGame.streak
  const exp = await p.evaluate(() => { const G = window.OrkrGame, t = G.dayStr(Date.now()); const days = [G.plus(t, -1), G.plus(t, -2)]; const j = JSON.parse(localStorage.getItem("orkr.game.v1")); j.days = days; localStorage.setItem("orkr.game.v1", JSON.stringify(j)); return G.streak(days.concat([t]), t).n; });
  await p.reload({ waitUntil: "load" }); await W(1400); await today(); c = await cardTxt(); ok(exp === 3 && (/3-day streak/.test(c) || /Day 3 of your streak/.test(await p.locator(".sx-cel").innerText().catch(() => ""))), "log of past days: 3-day streak | " + c.slice(0, 80));
  // Gentle pause: ORKr says it was 6 days
  // (a) no plan on ORKr yet: this browser's own clock (last open 6 days ago)
  await p.evaluate(() => { const j = JSON.parse(localStorage.getItem("orkr.game.v1")); j.seen = Date.now() - 6 * 86400000; localStorage.setItem("orkr.game.v1", JSON.stringify(j)); });
  await p.reload({ waitUntil: "load" }); await W(2200); await today();
  const pzA = (await p.locator(".sx-pause").innerText().catch(() => "")).replace(/\s+/g, " "); ok(/Welcome back/.test(pzA), "gentle pause from this browser's clock (no plan on ORKr) | " + pzA.slice(0, 80));
  await p.reload({ waitUntil: "load" }); await W(2200); ok(await p.locator(".sx-pause").count() === 0, "local pause card does not come back after reload");
  // (b) a plan on ORKr: its reply says 6 days away
  await p.route("**/api/plan/results", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, away_ms: 6 * 86400000, events: [], closed: [] }) }));
  await p.reload({ waitUntil: "load" }); await W(2200); await today();
  const pz = (await p.locator(".sx-pause").innerText().catch(() => "")).replace(/\s+/g, " "); ok(/Welcome back/.test(pz) && /Your agents paused their tasks until you're back/.test(pz), "gentle pause card | " + pz.slice(0, 120));
  await shot("8-gentle-pause");
  await p.unroute("**/api/plan/results");
  await p.locator("[data-sx=game-pause-ok]").click(); await W(500); ok(await p.locator(".sx-pause").count() === 0, "pause card closes");
  await p.reload({ waitUntil: "load" }); await W(2200); ok(await p.locator(".sx-pause").count() === 0, "pause card does not come back after reload");
  // Learn tiny step: a Learn goal with a step for you today
  const lp = await p.evaluate(() => window.OrkrLearnTemplate.mapPrompt({ topic: "knit a scarf", level: "new", hours: 2 })); ok(/tiny steps, each one small action of about 3 minutes/.test(lp) && lp.length <= 1000 && /report_status/.test(lp), "Learn prompt asks for 3 minute steps and stays whole");
  await p.goto(BASE + "/?template=learn-something", { waitUntil: "load" }); await W(1000);
  await p.fill("#sx-lt-topic", "knit a scarf").catch(() => {}); const add = p.locator("button", { hasText: /^Create my plan$/ }).first(); if (await add.count()) { await add.click(); await W(900); }
  const self = p.locator("[data-sx=learn-self]").first(); ok(await self.count() > 0, "Learn plan made, Plan it myself offered");
  await p.evaluate(() => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); const g = j.goals.find((x) => x.learn); const t0 = (g.subtasks || [])[0]; g.subtasks.push({ id: "t-cast", text: "Cast on 10 stitches", who: "me", type: "me", bucket: "today", status: "new" }); localStorage.setItem("orkr.ritual.v1", JSON.stringify(j)); });
  await p.goto(BASE + "/?view=plan", { waitUntil: "load" }); await W(1400); await today();
  c = await cardTxt(); ok(/One thing first Cast on 10 stitches/.test(c) && /about 3 minutes/.test(c), "Learn tiny step is the one thing first | " + c.slice(0, 220));
  await shot("9-learn-tiny");
  body = await txt(); ok(!/\u2013|\u2014/.test(body), "no en or em dashes on the page");
  ok(!/ritual|\bprep\b/i.test(await p.locator(".sx-donny").allInnerTexts().then((a) => a.join(" "))), "no banned words in Donny copy");
} catch (e) { ok(false, "threw: " + String(e && e.message || e).split("\n")[0].slice(0, 300)); await p.screenshot({ path: OUT + "zz-fail-" + V + ".png" }).catch(() => {}); }
ok(!errs.length, "no page errors " + JSON.stringify(errs.slice(0, 3)));
await b.close(); console.log("RESULT " + V + " pass=" + C.pass + " fail=" + C.fail); process.exit(C.fail ? 1 : 0);
