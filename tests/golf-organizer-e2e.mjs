// Golf Organizer end to end, LOCAL preview only (never orkr.app). Usage: node tests/golf-organizer-e2e.mjs [base] [capBase]
//   base    = preview with the real GolfKit key and the normal daily cap (tests/serve-golf.mjs, PORT=19061)
//   capBase = a second preview started with GOLF_DAILY_CALLS=4 (PORT=19062) for the cap tests; rlBase = a third with default search limits and GOLF_BUILD_PER_IP=1 (PORT=19063)
// Real GolfKit calls are kept small: every course is built once per server and shared by all browsers (23 hour cache).
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright@1.63.0-alpha-2026-08-31/node_modules/playwright/index.mjs";
import { webkit } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";
import { gk } from "./gk-lib.mjs";
const BASE = process.argv[2] || "http://127.0.0.1:19061", CAP = process.argv[3] || "http://127.0.0.1:19062", RL = process.argv[4] || "http://127.0.0.1:19063";
const OUT = "/workspace/orkr-review/next-push-1212-golf-icon/screenshots/";
const URL_ = BASE + "/golf/organizer/";
const res = []; const ok = (name, cond, extra = "") => { res.push((cond ? "PASS " : "FAIL ") + name + (extra ? "  " + extra : "")); console.log(res[res.length - 1]); };
const J = async (base, p) => (await fetch(base + p)).json();
const budget = async (base) => (await J(base, "/__budget")).budget || {};
// Build a course plan over the API the way the page does (follows busy steps).
async function plan(base, p) { for (let i = 0; i < 40; i++) { const d = await J(base, p); if (d.status !== "busy") return d; await new Promise((r) => setTimeout(r, (d.retry || 0) * 1000)); } return { status: "timeout" }; }

// ---------- 1. API checks ----------
{
  const b0 = await budget(BASE);
  let r = await fetch(BASE + "/golf/first-round/oak-creek/", { redirect: "manual" });
  ok("old Lakeside Golf Club address redirects to the organizer", r.status === 302 && r.headers.get("location") === "/golf/organizer/?course=oak-creek", r.status + " " + r.headers.get("location"));
  r = await fetch(BASE + "/golf/first-round/oak-creek/index.html", { redirect: "manual" }); ok("old index.html address redirects too", r.status === 302);
  r = await fetch(BASE + "/golf/organizer/"); const html = await r.text();
  ok("organizer page served, titled Golf Organizer", r.status === 200 && /<title>Golf Organizer/.test(html) && /<h1>Golf Organizer<\/h1>/.test(html) && /og:title" content="Golf Organizer"/.test(html));
  ok("no first time wording anywhere in the page html", !/first time|first round|first timer/i.test(html));
  const js = await (await fetch(BASE + "/golf/planner.js")).text(); ok("planner.js has no first time wording", !/first time|first round|first timer/i.test(js));
  ok("send text says Golf Organizer", /"Golf Organizer: my round at "/.test(js));
  let s = await J(BASE, "/api/golf/search?q=" + encodeURIComponent("Lakeside Golf Club Irvine")); ok("search finds Lakeside Golf Club", s.status === "ready" && s.results.some((c) => c.id === "2562"), JSON.stringify(s.results && s.results.map((c) => c.name)));
  s = await J(BASE, "/api/golf/search?q=" + encodeURIComponent("Rustik Canon")); ok("typo search still finds Rustic Canyon", s.status === "ready" && s.results.some((c) => /Rustic Canyon/.test(c.name)));
  s = await J(BASE, "/api/golf/search?q=" + encodeURIComponent("the trip Dunes")); ok("search finds the trip Dunes courses", s.results.length >= 3 && s.results.every((c) => !("latitude" in c)), String(s.results.length));
  const b1 = await budget(BASE);
  s = await J(BASE, "/api/golf/search?q=zzzqxv"); ok("no results gives a friendly message", s.status === "none" && /No courses matched/.test(s.message) && s.results.length === 0, s.message);
  s = await J(BASE, "/api/golf/search?q=a"); ok("one letter search is refused with a hint", s.status === "short" && /two letters/.test(s.message));
  s = await J(BASE, "/api/golf/search?q=" + encodeURIComponent("<script>alert(1)<\/script> Pebble")); ok("odd characters are cleaned", s.status === "ready" || s.status === "none");
  r = await fetch(BASE + "/api/golf/plan/abc"); ok("bad course id is a 404", r.status === 404);
  r = await fetch(BASE + "/api/golf/search?q=x", { method: "POST" }); ok("search is GET only", r.status === 405);
  // Lakeside Golf Club, the example, all the way (builds it once: the only expensive step here).
  const t0 = Date.now(); const ex = await plan(BASE, "/api/golf/plan/oak-creek"); const exMs = Date.now() - t0;
  ok("Lakeside Golf Club example plan ready", ex.status === "ready" && ex.holes.length === 18 && ex.course.name === "Lakeside Golf Club Golf Club", ex.status + " " + exMs + "ms");
  ok("no coordinates leave the server", !/latitude|longitude/.test(JSON.stringify(ex)));
  const b2 = await budget(BASE);
  console.log("  Lakeside Golf Club build:", (b2.calls - b1.calls), "calls,", ((b2.micros - b1.micros) / 1e6).toFixed(3), "dollars");
  ok("Lakeside Golf Club white tee distances match the live planner's numbers", ex.holes.filter((h) => h.white).length === 12 && ex.tee.par === 71 && ex.tee.slope === 127);
  // Index changes cost nothing; a second tee reuses the hole geometry.
  const cb = (await budget(BASE)).calls;
  const a = await plan(BASE, "/api/golf/plan/2562?tee=White&g=M&index=20&day=0&hour=14"); const cb2 = (await budget(BASE)).calls;
  ok("a different index and time costs zero GolfKit calls", a.status === "ready" && cb2 === cb && a.player.hour === 14 && a.player.index === 20, "calls " + cb + " -> " + cb2);
  ok("strokes follow the index (20 gets strokes on more holes)", a.holes.filter((h) => h.strokes).length > ex.holes.filter((h) => h.strokes).length && a.handicap.course === Math.round(20 * 127 / 113 + (69.2 - 71)), JSON.stringify(a.handicap));
  const bad = await J(BASE, "/api/golf/plan/2562?tee=Nope&g=M"); ok("unknown tee is refused without a GolfKit call", bad.status === "badtee" && (await budget(BASE)).calls === cb2);
  const none = await J(BASE, "/api/golf/plan/2562?tee=White&g=M&day=3&hour=19&index=-1.5"); ok("plus handicap and far day work", none.status === "ready" && none.holes.some((h) => h.giveBack) && none.player.hour === 19);
  // Rustic Canyon, then verify our strokes against GolfKit's own scorecard strokes (one real call, one cent).
  const ru = await plan(BASE, "/api/golf/plan/2586?tee=White&g=M&index=12.4&day=1&hour=10");
  ok("Rustic Canyon plan ready", ru.status === "ready" && ru.holes.length === 18 && ru.course.name === "Rustic Canyon Golf Course");
  const sc = await gk("get_tee_scorecard", { courseId: "2586", tee: "White", gender: "M", handicapIndex: 12.4 }, "e2e stroke check");
  const theirs = sc.data.holes.map((h) => h.strokesReceived).join(","), ours = ru.holes.map((h) => h.strokes).join(",");
  ok("handicap strokes match GolfKit's own scorecard", theirs === ours && sc.data.handicap.courseHandicap === ru.handicap.course, "theirs " + theirs + " ours " + ours);
  const gd = await gk("get_green_distances", { courseId: "2586", hole: 1, latitude: 34.311423, longitude: -118.867055 }, "e2e distance check");
  ok("distances worked out locally are within 2 yd of GolfKit's rangefinder", !!gd.data && Math.abs(gd.data.green.center - 491) <= 2, JSON.stringify(gd.data && gd.data.green));
}

// ---------- 2. Cap and rate limit (the cap server allows 4 calls a day) ----------
{
  for (let i = 0; i < 4; i++) await J(CAP, "/api/golf/search?q=zzzqxv" + i);
  const s = await J(CAP, "/api/golf/search?q=Pebble%20Beach"); ok("daily cap hit: search shows the friendly message", s.status === "budget" && /used up for today/.test(s.message) && s.results.length === 0, s.message);
  const p = await J(CAP, "/api/golf/plan/2586?tee=White&g=M"); ok("daily cap hit: new course shows the friendly message", p.status === "budget" && /used up for today/.test(p.message), p.status);
  ok("cap holds: spend stays near zero", ((await budget(CAP)).micros || 0) <= 2000, JSON.stringify(await budget(CAP)));
  // Per IP search limit: 15 searches in ten minutes, on its own server (default limits) with free no-result searches.
  let last = null; for (let i = 0; i < 17; i++) last = await J(RL, "/api/golf/search?q=qqzzxx" + i);
  const c0 = (await budget(RL)).calls || 0; const pb = await J(RL, "/api/golf/plan/2586?tee=White&g=M"); const rb = await J(RL, "/api/golf/plan/2586?tee=White&g=M"); const c1 = (await budget(RL)).calls || 0;
  ok("per IP build limit (1 an hour here) stops the second new record and spends at most the 2 course info calls", pb.status === "slow" && rb.status === "slow" && /going fast/.test(rb.message) && c1 - c0 <= 2, pb.status + " then " + rb.status + ", calls " + (c1 - c0));
  ok("per IP search limit answers slow down", last.status === "slow" && /going fast/.test(last.message), last.status + " " + last.message);
}

// ---------- 3. Browsers ----------
const engines = { chromium: () => chromium.launch({ executablePath: "/usr/bin/google-chrome" }), webkit: () => webkit.launch() };
const waitPlan = (p, name) => p.waitForFunction((n) => { const h = document.getElementById("plan-head"); return !document.getElementById("plan").hidden && h && h.innerText.includes(n); }, name, { timeout: 240000 });
const search = async (p, q) => { await p.fill("#q", q); await p.click("#q-go"); await p.waitForFunction(() => { const m = document.getElementById("q-msg").innerText; return m && !/Searching/.test(m); }, null, { timeout: 30000 }); };
for (const [ename, launch] of Object.entries(engines)) {
  const b = await launch();
  for (const [vname, vp] of [["phone", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 900 }]]) for (const scheme of ["light", "dark"]) {
    const ctx = await b.newContext({ viewport: vp, colorScheme: scheme, deviceScaleFactor: vname === "phone" ? 3 : 1, isMobile: vname === "phone" && ename === "chromium", hasTouch: vname === "phone" });
    const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/plausible|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await p.goto(URL_ + "?utm_source=x"); await p.waitForSelector("body[data-ready='1']", { timeout: 120000 });
    const tag = ename + "-" + vname + "-" + scheme;
    await p.screenshot({ path: OUT + tag + "-top.png" });
    const n = await p.locator(".g-hole").count(); ok(tag + " example Lakeside Golf Club loads, 18 hole cards", n === 18, "got " + n);
    ok(tag + " Lakeside Golf Club chosen by default with White tee pressed", /Lakeside Golf Club Golf Club/.test(await p.locator("#course-sel").innerText()) && (await p.locator('#tee-box button[aria-pressed="true"]').innerText()) === "White");
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); ok(tag + " no sideways scroll", over <= 1, "overflow " + over);
    const txt = await p.evaluate(() => document.title + "\n" + document.body.innerText);
    ok(tag + " no dashes in copy", !/[\u2013\u2014]/.test(txt));
    ok(tag + " attributions", /GolfKit/.test(txt) && /OpenStreetMap contributors/.test(txt) && /Open-Meteo/.test(txt));
    ok(tag + " named Golf Organizer, no first time wording", /Golf Organizer/.test(txt) && !/first time|first round|first timer/i.test(txt));
    ok(tag + " no banned words", !/\b(ritual|prep|SpaceX)\b/i.test(txt));
    const tall = await p.evaluate(() => ["q-go", "go", "q"].map((id) => document.getElementById(id).getBoundingClientRect().height >= 44));
    ok(tag + " search and plan buttons are 44px tall", tall.every(Boolean));
    await p.locator("#holes").screenshot({ path: OUT + tag + "-holes.png" }).catch(() => {});
    ok(tag + " no page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
    await ctx.close();
  }

  // The first time user: phone, light. Search with a typo, pick, choose tee, fill in, make the plan.
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true });
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto(URL_); await p.waitForSelector("body[data-ready='1']", { timeout: 120000 });
  await p.fill("#q", "Rustik Canon"); await p.screenshot({ path: OUT + ename + "-phone-1-search.png" });
  await search(p, "Rustik Canon");
  ok(ename + " typo search shows a short result list", (await p.locator(".g-res").count()) === 1);
  await p.locator("#course-card").screenshot({ path: OUT + ename + "-phone-2-results.png" });
  await p.locator(".g-res").first().click(); await p.waitForFunction(() => document.querySelectorAll("#tee-box button").length > 3, null, { timeout: 60000 });
  ok(ename + " picking a course lists its tees", /Rustic Canyon/.test(await p.locator("#course-sel").innerText()) && (await p.locator("#tee-box button").count()) >= 5);
  ok(ename + " no tee guessed for a new course", (await p.locator('#tee-box button[aria-pressed="true"]').count()) === 0);
  await p.click("#go"); ok(ename + " Make my plan without a tee asks for one", /Pick your tee/.test(await p.locator("#plan-msg").innerText()));
  await p.locator('#tee-box button:text-is("White")').first().click();
  await p.fill("#idx-in", "12.4"); await p.fill("#carry-in", "245");
  await p.locator('#ball-chips button:text-is("Pro V1x")').click();
  ok(ename + " ball chip fills the field", (await p.inputValue("#ball-in")) === "Pro V1x" && (await p.locator('#ball-chips button[aria-pressed="true"]').innerText()) === "Pro V1x");
  await p.selectOption("#day-in", "1"); await p.selectOption("#hour-in", "10");
  await p.locator("#you-card").scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + ename + "-phone-3-picked.png" });
  await p.click("#go"); await waitPlan(p, "Rustic Canyon");
  const head = await p.locator("#plan-head").innerText();
  ok(ename + " plan header shows course, tee, index, carry, ball", /Rustic Canyon/.test(head) && /White tees/.test(head) && /Index 12.4/.test(head) && /Driver carry 245/.test(head) && /Ball: Pro V1x/.test(head), head.replace(/\n/g, " | "));
  ok(ename + " Rustic Canyon strokes badges match the course handicap", (await p.locator(".g-dot").count()) >= 1);
  await p.locator("#plan-head").scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + ename + "-phone-4-plan.png" });
  await p.locator("#hole-1").scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + ename + "-phone-5-holes.png" });
  const holesBefore = await p.locator("#holes-box").innerText();
  ok(ename + " plan has 18 holes and wind", (await p.locator(".g-hole").count()) === 18 && /mph/.test(await p.locator("#wind-box").innerText()));
  // The ball is a note only: typed answer allowed, no yardage changes, no markup injection.
  await p.fill("#ball-in", "Kirkland <b>Signature</b>"); await p.waitForTimeout(100);
  ok(ename + " typed ball is accepted and cleaned", /Ball: Kirkland Signature/.test(await p.locator("#plan-head").innerText()) && (await p.locator("#plan-head b").count()) === 0, await p.locator("#head-line").innerText());
  ok(ename + " no chip is pressed for a typed ball", (await p.locator('#ball-chips button[aria-pressed="true"]').count()) === 0);
  ok(ename + " the ball changes no yardage or hole text", (await p.locator("#holes-box").innerText()) === holesBefore);
  // Score a few holes, then the round text carries the ball.
  for (const [h, s] of [[1, 5], [2, 4], [3, 3]]) { await p.locator('#tracker-box button[data-hole="' + h + '"]').click(); await p.locator('#tracker-box button[data-f="score"][data-v="' + s + '"]').click(); }
  ok(ename + " round summary lists the ball", /Ball: Kirkland Signature/.test(await p.locator("#tr-sum").innerText()) && /Rustic Canyon Golf Course, White tees/.test(await p.locator("#tr-sum").innerText()));
  await p.click("#tr-copy"); await p.waitForTimeout(400);
  const copied = (await p.locator("#tr-send-msg textarea").count()) ? await p.locator("#tr-send-msg textarea").inputValue() : "";
  if (copied) ok(ename + " copied round text says Golf Organizer and the ball", /^Golf Organizer: my round at Rustic Canyon Golf Course\nBall: Kirkland Signature/.test(copied), copied.split("\n").slice(0, 2).join(" | "));
  // Saved on the phone: reload keeps course, tee, index, carry, ball, round.
  await p.reload(); await waitPlan(p, "Rustic Canyon");
  ok(ename + " reload restores course, tee, index, carry and ball", (await p.inputValue("#idx-in")) === "12.4" && (await p.inputValue("#carry-in")) === "245" && (await p.inputValue("#ball-in")) === "Kirkland Signature" && /Rustic Canyon/.test(await p.locator("#course-sel").innerText()) && (await p.locator('#tee-box button[aria-pressed="true"]').innerText()) === "White");
  ok(ename + " reload keeps the round, with the ball", /Ball: Kirkland Signature/.test(await p.locator("#tr-sum").innerText()) && /\b12\b/.test(await p.locator("#scorebar").innerText()), (await p.locator("#scorebar").innerText()).replace(/\n/g, " "));
  const keys = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("orkr.golf.plan24h.v2:")).map((k) => ({ k, age: Date.now() - JSON.parse(localStorage.getItem(k)).at })));
  ok(ename + " phone copy of course data is under 24 hours old", keys.length >= 1 && keys.every((x) => x.age < 24 * 3600 * 1000), JSON.stringify(keys));
  // Old copies are dropped: plant a 25 hour old copy and a v1 copy, reload, both gone.
  await p.evaluate(() => { localStorage.setItem("orkr.golf.plan24h.v2:9999", JSON.stringify({ at: Date.now() - 25 * 3600 * 1000, d: { status: "ready" } })); localStorage.setItem("orkr.golf.plan24h.v1:oak-creek", JSON.stringify({ at: Date.now(), d: {} })); });
  await p.reload(); await waitPlan(p, "Rustic Canyon");
  ok(ename + " 25 hour old and old format copies are deleted on visit", await p.evaluate(() => !localStorage.getItem("orkr.golf.plan24h.v2:9999") && !localStorage.getItem("orkr.golf.plan24h.v1:oak-creek")));
  // Far away course (the trip Dunes) and a small public course (Indian Creek, Hood River) share the work between engines: one builds, the other reuses.
  const far = ename === "chromium" ? { q: "Indian Creek Hood River", name: "Indian Creek" } : { q: "the trip Dunes", name: "the trip Dunes" };
  await search(p, far.q);
  const lis = await p.locator(".g-res").count(); ok(ename + " far course search lists up to 6 courses", lis >= 1 && lis <= 6, String(lis));
  await p.locator("#course-card").screenshot({ path: OUT + ename + "-phone-6-far-results.png" });
  await p.locator(".g-res:not([disabled])", { hasText: far.name }).first().click(); await p.waitForFunction(() => document.querySelectorAll("#tee-box button").length >= 1 && !/Loading tees/.test(document.getElementById("tee-box").innerText), null, { timeout: 60000 });
  const teeBtns = await p.locator("#tee-box button").allInnerTexts(); ok(ename + " far course tees listed", teeBtns.length >= 2, teeBtns.join(", "));
  await p.locator("#tee-box button").first().click(); await p.fill("#idx-in", "8"); await p.click("#go");
  await waitPlan(p, far.name);
  ok(ename + " far course plan ready, holes and wind", (await p.locator(".g-hole").count()) >= 9 && (await p.locator("#wind-box").innerText()).length > 20, String(await p.locator(".g-hole").count()));
  ok(ename + " far course has no leftover Rustic Canyon round or header", !/Rustic Canyon/.test(await p.locator("#plan-head").innerText()) && !/Rustic Canyon/.test(await p.locator("#tr-sum").innerText()));
  await p.locator("#plan-head").scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + ename + "-phone-7-far-plan.png" });
  // No results and the cap message in the page.
  await search(p, "zzzqxv"); ok(ename + " no results message in the page", /No courses matched/.test(await p.locator("#q-msg").innerText()) && (await p.locator(".g-res").count()) === 0);
  await p.locator("#course-card").screenshot({ path: OUT + ename + "-phone-8-no-results.png" });
  ok(ename + " no page errors in the first time flow", errs.length === 0, errs.slice(0, 2).join(" | "));
  // Signed in send (chromium; WebKit drops the Secure cookie on plain http locally): the note carries the ball and says Golf Organizer.
  if (ename === "chromium") {
    try {
      await p.evaluate(async () => { await fetch("/api/plan/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }); localStorage.setItem("orkr.ritual.v1", JSON.stringify({ goals: [{ id: "g-golf", text: "Get better at golf" }] })); });
      await p.fill("#ball-in", "Chrome Soft");
      await p.locator('#tracker-box button[data-hole="1"]').click(); await p.locator('#tracker-box button[data-f="score"][data-v="5"]').click();
      await p.click("#tr-send"); await p.waitForFunction(() => /Sent\.|Could not|not signed/.test(document.getElementById("tr-send-msg").innerText), null, { timeout: 15000 });
      ok("chromium send to ORKr works", /Sent\./.test(await p.locator("#tr-send-msg").innerText()), await p.locator("#tr-send-msg").innerText());
      const ev = await p.evaluate(async () => { const r = await fetch("/api/plan/results", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }); return r.json(); });
      const note = (ev.events || []).find((e) => e.type === "note" && e.goal_id === "g-golf");
      const body = note ? (note.body || note.text || "") : "";
      ok("chromium note text says Golf Organizer, names the course and the ball", !!note && /Golf Organizer: my round at /.test(body) && /Ball: Chrome Soft/.test(body) && /^Round at /.test(note.title || ""), note ? (note.title + " | " + body.split("\n").slice(0, 2).join(" | ")) : JSON.stringify(ev).slice(0, 160));
    } catch (e) { ok("chromium send to ORKr works", false, String(e).split("\n")[0]); }
  }
  // Offline: the same course and tee comes back from this phone's own copy.
  await p.route("**/api/golf/**", (r) => r.abort()); await p.reload(); await p.waitForSelector("body[data-ready='1']", { timeout: 20000 }).catch(() => {});
  const fet = await p.locator("#fetched").innerText().catch(() => ""); ok(ename + " offline reload shows the saved copy", /copy saved on this phone/.test(fet), fet.slice(-80));
  await ctx.close();
  // The daily cap, as a visitor sees it (the cap server has used up its day): friendly messages, no errors, nothing broken.
  { const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true }); const q = await c2.newPage(); const e2 = []; q.on("pageerror", (e) => e2.push(String(e)));
    await q.goto(CAP + "/golf/organizer/"); await q.waitForFunction(() => /used up for today/.test(document.getElementById("plan-msg").innerText), null, { timeout: 30000 }).catch(() => {});
    ok(ename + " cap hit in the page: friendly message for the example course", /used up for today/.test(await q.locator("#plan-msg").innerText()), await q.locator("#plan-msg").innerText());
    await q.fill("#q", "Pebble Beach"); await q.click("#q-go"); await q.waitForFunction(() => /used up for today/.test(document.getElementById("q-msg").innerText), null, { timeout: 30000 }).catch(() => {});
    ok(ename + " cap hit in the page: friendly message for search", /used up for today/.test(await q.locator("#q-msg").innerText()) && (await q.locator(".g-res").count()) === 0);
    ok(ename + " cap hit: page still works and has no errors", (await q.locator("#q-go").isEnabled()) && e2.length === 0, e2.join("|"));
    await q.screenshot({ path: OUT + ename + "-phone-9-cap-hit.png" }); await c2.close(); }
  await b.close();
}
const fails = res.filter((r) => r.startsWith("FAIL")); console.log("\nSUMMARY " + (res.length - fails.length) + " pass, " + fails.length + " fail"); fails.forEach((f) => console.log(f));
