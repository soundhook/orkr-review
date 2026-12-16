// Streak across midnight in Los Angeles and Tokyo, and the iPhone Home Screen app with a notch (pop, celebration, Donny card). LOCAL ONLY.
import fs from "node:fs";
import { launch, watch, mkCheck } from "./cards/brief-lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", scheme = process.argv[3] || "light";
const OUT = "/workspace/orkr-review/next-push-1213-streak-share/screenshots/"; const C = mkCheck(), ok = C.ok;
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const b = await launch(eng);
async function run(tz, startIso, label) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme, deviceScaleFactor: 2, userAgent: UA, hasTouch: true, isMobile: eng === "chromium", timezoneId: tz });
  await ctx.route(/.*/, (r) => { const u = r.request().url(); return u.startsWith(BASE + "/") || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = await ctx.newPage(); const errs = watch(p); p.setDefaultTimeout(9000); const W = (ms) => p.waitForTimeout(ms);
  await p.clock.install({ time: new Date(startIso) });
  await p.goto(BASE + "/", { waitUntil: "load" }); await W(1000);
  await p.fill("#sx-goal-text", "Late night list"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(500);
  if (!(await p.locator("#sx-task-text").isVisible().catch(() => false))) { await p.locator("[data-sx=add-open]").first().click(); await W(300); } await p.fill("#sx-task-text", "Lay out clothes for tomorrow"); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700); await p.keyboard.press("Escape");
  if (!(await p.locator("#sx-task-text").isVisible().catch(() => false))) { await p.locator("[data-sx=add-open]").first().click(); await W(300); } await p.fill("#sx-task-text", "Water the plants"); if (await r.count() > 1) await r.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700); await p.keyboard.press("Escape");
  await p.goto(BASE + "/?view=plan", { waitUntil: "load" }); await W(1200); await p.locator("[data-sx=tab][data-k=today]").first().click().catch(() => {}); await W(400);
  const dayA = await p.evaluate(() => window.OrkrGame.dayStr(Date.now()));
  await p.locator(".sx-task", { hasText: "Lay out clothes" }).first().locator("[data-sx=toggle]").click(); await W(1800);
  let c = (await p.locator(".sx-donny").first().innerText()).replace(/\s+/g, " "); ok(/1-day streak/.test(c), label + ": 1-day streak before midnight (" + dayA + ") | " + c.slice(0, 60));
  await p.clock.fastForward("03:00"); await W(2500); await p.evaluate(() => window.OrkrSimple.render());
  const dayB = await p.evaluate(() => window.OrkrGame.dayStr(Date.now()));
  c = (await p.locator(".sx-donny").first().innerText()).replace(/\s+/g, " ");
  ok(dayB !== dayA, label + ": the day turned over (" + dayB + ")");
  ok(/1-day streak/.test(c) && /make it 2/.test(c) && /0 of 3/.test(c), label + ": after midnight the streak stays 1 and waits for today | " + c.slice(0, 140));
  await p.locator(".sx-task", { hasText: "Water the plants" }).first().locator("[data-sx=toggle]").click(); await W(1800);
  c = (await p.locator(".sx-donny").first().innerText()).replace(/\s+/g, " "); ok(/2-day streak|Day 2 of your streak/.test(c), label + ": check-off after midnight makes it 2 | " + c.slice(0, 60));
  ok(!errs.length, label + ": no page errors " + JSON.stringify(errs.slice(0, 2)));
  await ctx.close();
}
await run("America/Los_Angeles", "2026-12-13T23:57:30-08:00", "Los Angeles");
await run("Asia/Tokyo", "2026-12-14T23:57:30+09:00", "Tokyo");
if (eng === "chromium") {
  // Home Screen app with a 59px notch.
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme, deviceScaleFactor: 2, userAgent: UA, hasTouch: true, isMobile: true });
  await ctx.route(/.*/, (r) => { const u = r.request().url(); return u.startsWith(BASE + "/") || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = await ctx.newPage(); const errs = watch(p); const W = (ms) => p.waitForTimeout(ms);
  await p.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); });
  const s = await ctx.newCDPSession(p); await s.send("Emulation.setEmulatedMedia", { features: [{ name: "display-mode", value: "standalone" }, { name: "prefers-color-scheme", value: scheme }] });
  let inset = true; try { await s.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 59, bottom: 34 } }); } catch (e) { inset = false; }
  await p.goto(BASE + "/", { waitUntil: "load" }); await W(1000);
  await p.fill("#sx-goal-text", "Home screen check"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(500);
  if (!(await p.locator("#sx-task-text").isVisible().catch(() => false))) { await p.locator("[data-sx=add-open]").first().click(); await W(300); } await p.fill("#sx-task-text", "Stretch for five minutes"); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700); await p.keyboard.press("Escape");
  await p.goto(BASE + "/?view=plan", { waitUntil: "load" }); await W(1200); await p.locator("[data-sx=tab][data-k=today]").first().click().catch(() => {}); await W(400);
  const top = await p.locator(".sx-top").evaluate((e) => e.getBoundingClientRect().bottom).catch(() => 0);
  const dn = await p.locator(".sx-donny").first().evaluate((e) => e.getBoundingClientRect().top);
  ok(dn >= top, "Home Screen: Donny card sits below the header | header bottom " + top + ", card " + dn + ", inset " + inset);
  await p.screenshot({ path: OUT + "g-10-standalone-donny-chromium-" + scheme + ".png" });
  await p.locator(".sx-task", { hasText: "Stretch" }).first().locator("[data-sx=toggle]").click(); await W(300);
  const pb = await p.locator(".sx-dn-pop").evaluate((e) => { const r = e.getBoundingClientRect(); const d = document.querySelector(".sx-dock"); return { top: r.top, bottom: r.bottom, dock: d ? d.getBoundingClientRect().top : innerHeight, h: innerHeight }; });
  ok(pb.bottom <= pb.dock && pb.top > 59, "Home Screen: the pop sits above the dock, clear of the notch | " + JSON.stringify(pb));
  await p.screenshot({ path: OUT + "g-11-standalone-pop-chromium-" + scheme + ".png" });
  await W(1600); const cel = p.locator(".sx-cel"); ok(await cel.count() === 1, "Home Screen: all-done moment shows");
  const cb = await cel.evaluate((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight }; }); ok(cb.top > 59, "Home Screen: celebration card fits between notch and home bar | " + JSON.stringify(cb));
  await p.screenshot({ path: OUT + "g-12-standalone-celebrate-chromium-" + scheme + ".png" });
  ok(!errs.length, "Home Screen: no page errors " + JSON.stringify(errs.slice(0, 2)));
  await ctx.close();
}
await b.close(); console.log("RESULT clock " + eng + "-" + scheme + " pass=" + C.pass + " fail=" + C.fail); process.exit(C.fail ? 1 : 0);
