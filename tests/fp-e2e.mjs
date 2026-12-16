
// First page e2e, LOCAL ONLY. Usage: node tests/fp-e2e.mjs <chromium|webkit> <phone|desktop> <light|dark>
import { createRequire } from "node:module";
const pw = createRequire("/node_modules/")("/node_modules/playwright-core");
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const [eng, dev, scheme] = process.argv.slice(2);
const BASE = "http://127.0.0.1:" + (eng === "webkit" ? 21282 : 21281);
const OUT = "/workspace/orkr-review/next-push-1213-streak-share/shots-first-page/";
const V = eng + "-" + dev + "-" + scheme; let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
const b = eng === "webkit" ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const mob = dev === "phone";
async function ctxNew() {
  const ctx = await b.newContext({ viewport: mob ? { width: 390, height: 844 } : { width: 1440, height: 900 }, colorScheme: scheme, deviceScaleFactor: 2, ...(mob ? { userAgent: UA, isMobile: eng === "chromium", hasTouch: true } : {}) });
  ctx.track = []; ctx.blocked = [];
  await ctx.route(/.*/, (r) => { const u = r.request().url(); if (u.startsWith(BASE + "/")) { if (u.endsWith("/api/track")) { try { ctx.track.push(JSON.parse(r.request().postData())); } catch (e) {} } return r.continue(); } if (u.startsWith("data:") || u.startsWith("blob:")) return r.continue(); ctx.blocked.push(u); return r.abort(); });
  return ctx;
}
const BAN = /[\u2013\u2014]|\britual|\bprep\b|\bthe first\b|\bthe only\b|nothing else|SpaceX|Meta\b|Facebook|Zuckerberg/i;
const INPUTS = { pick: "Plan a knitting project for a winter scarf", possible: "Plan a knitting project for a winter scarf", night: "Set up Stripe billing for my app", steps: null };
for (const fp of ["pick", "night", "steps", "possible"]) {
  const ctx = await ctxNew(); const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  const t0 = Date.now(); await p.goto(BASE + "/?fp=" + fp, { waitUntil: "domcontentloaded" });
  await p.locator(".sx-fp-h").first().waitFor({ state: "visible", timeout: 15000 }); const tHero = Date.now() - t0;
  await p.waitForTimeout(700);
  const h = await p.locator(".sx-fp-h").innerText(), sub = await p.locator(".sx-fp-sub").innerText(), btn = await p.locator(".sx-fp-go").innerText();
  console.log("COPY", fp, "|", h, "|", sub, "|", btn, "| hero visible ms", tHero);
  if (fp === "pick" || fp === "possible") {
    ok(h.replace(/\s+/g, " ") === "Your daily planner just got a super power.", "pick headline is the owner's copy: " + h.replace(/\s+/g, " "));
    ok(sub === (fp === "possible" ? "Find out what’s possible" : "Add a task and get started"), fp + " line under headline: " + sub);
    ok(btn === "Add a task and get started", "pick button: " + btn);
    const lines = await p.locator(".sx-fp-h").evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); const ys = [...r.getClientRects()].map((x) => Math.round(x.top)); return new Set(ys).size; });
    const nw = await p.locator(".sx-fp-nw").evaluate((el) => el.getClientRects().length);
    console.log("HEADLINE lines", lines, "super power rects", nw);
    ok(nw === 1, "pick headline keeps 'super power.' on one line");
    ok(!/first/i.test(btn + sub), "pick button and explainer make no 'first' claim");
  }
  ok(tHero < 3000, fp + " hero visible in " + tHero + " ms (under 3 s on local preview)");
  const box = await p.locator(".sx-fp-go").boundingBox(); ok(box && box.y + box.height <= (mob ? 844 - 64 : 900), fp + " main button above the fold (y=" + Math.round(box.y) + ")");
  const heroTxt = await p.locator(".sx-fp").innerText(); ok(!BAN.test(heroTxt), fp + " copy rules (no dashes, banned words, claims)");
  const splash = await p.evaluate(() => { const s = document.getElementById("sx-boot"); return !!(s && s.classList.contains("sx-splash-full") && getComputedStyle(s).display !== "none"); }); ok(!splash, fp + " no splash in front of the hero");
  await p.screenshot({ path: OUT + fp + "-" + V + ".png" });
  ok(ctx.track.some((e) => e.ev === "hero_view" && e.fp === fp), fp + " hero_view sent with fp");
  // empty tap: nothing added, input focused
  if (fp !== "steps") { await p.locator(".sx-fp-go").click(); await p.waitForTimeout(400); ok(await p.locator("#sx-fp-text").evaluate((el) => el === document.activeElement) && !(await p.locator(".sx-task").count()), fp + " empty tap adds nothing and puts the cursor in the box"); }
  // main path
  let text = INPUTS[fp];
  if (fp === "steps") { text = await p.locator("#sx-fp-text").inputValue(); ok(text === "Find a twilight tee time for Saturday", "steps box comes prefilled"); }
  else { await p.locator("#sx-fp-text").fill(text); }
  ctx.track.length = 0;
  await p.locator(".sx-fp-go").click(); await p.waitForTimeout(1200);
  ok(ctx.track.some((e) => e.ev === "hero_tap" && e.fp === fp), fp + " hero_tap sent with fp");
  ok(ctx.track.some((e) => e.ev === "signup" && e.fp === fp), fp + " signup (first saved task) sent with fp");
  const card = p.locator(".sx-task", { hasText: text }).first(); ok(await card.count() === 1, fp + " task is in the app: " + text);
  const who = await p.locator(".sx-who").first().innerText().catch(() => ""); ok(/Do it myself/.test(who) && /Grok/.test(who) && /Claude/.test(who), fp + " who-does-it picker open (me, Grok, Claude)");
  ok(!(await p.locator(".sx-fp").count()), fp + " hero gone after the task is added");
  await p.screenshot({ path: OUT + fp + "-added-" + V + ".png" });
  await p.reload({ waitUntil: "load" }); await p.waitForTimeout(1200);
  ok(await p.locator(".sx-task", { hasText: text }).count() >= 1, fp + " task still there after reload");
  ok(!errs.length, fp + " no page errors " + errs.join("|")); ok(!ctx.blocked.some((u) => /orkr\.app/.test(u)), fp + " no live orkr.app requests");
  await ctx.close();
}
// chip path (pick): one tap
{ const ctx = await ctxNew(); const p = await ctx.newPage(); await p.goto(BASE + "/?fp=pick", { waitUntil: "load" }); await p.locator(".sx-fp-chip").first().waitFor();
  await p.waitForTimeout(1500); await p.evaluate(() => document.querySelector(".sx-mq").scrollIntoView({ block: "center" })); await p.waitForTimeout(200);
  const cc = await p.evaluate(() => { const r = document.querySelector(".sx-mq-row"), rr = r.getBoundingClientRect(); for (const c of r.querySelectorAll(".sx-fp-chip")) { const q = c.getBoundingClientRect(), m = q.left + q.width / 2; if (m >= rr.left + rr.width * 0.12 && m <= rr.right - rr.width * 0.12) return { x: m, y: q.top + q.height / 2, text: c.dataset.text }; } return null; });
  if (mob) await p.touchscreen.tap(cc.x, cc.y); else { await p.mouse.move(cc.x, cc.y); await p.mouse.click(cc.x, cc.y); } await p.waitForTimeout(1200);
  ok(ctx.track.some((e) => e.ev === "hero_chip" && e.fp === "pick"), "pick chip sends hero_chip");
  ok(await p.locator(".sx-task", { hasText: cc.text }).count() === 1, "pick chip (moving marquee) adds a real task in one tap: " + cc.text);
  await ctx.close(); }
// base still works and is counted
{ const ctx = await ctxNew(); const p = await ctx.newPage(); await p.goto(BASE + "/?fp=base", { waitUntil: "load" }); await p.waitForTimeout(3000);
  ok(await p.locator(".sx-intro-slot #intro").count() === 1 && !(await p.locator(".sx-fp").count()), "base shows the Dec 12 page");
  ok(ctx.track.some((e) => e.ev === "hero_view" && e.fp === "base"), "base hero_view sent");
  await p.locator(".sx-try-chip").first().click(); await p.waitForTimeout(1000); ok(await p.locator(".sx-task").count() >= 1 && ctx.track.some((e) => e.ev === "hero_chip" && e.fp === "base"), "base chip adds task and counts");
  await ctx.close(); }
// default (no ?fp, fresh browser) is pick
{ const ctx = await ctxNew(); const p = await ctx.newPage(); await p.goto(BASE + "/", { waitUntil: "load" }); await p.locator(".sx-fp-h").waitFor({ timeout: 10000 }); ok((await p.evaluate(() => document.documentElement.getAttribute("data-fp"))) === "possible" && (await p.locator(".sx-fp-sub").innerText()) === "Find out what\u2019s possible", "no ?fp shows the default (possible)"); ok(ctx.track.some((e) => e.ev === "hero_view" && e.fp === "possible"), "default hero_view counted as fp-possible"); await p.screenshot({ path: OUT + "default-" + V + ".png" }); await ctx.close(); }
// stored choice stays: a browser that saved pick still gets pick
{ const ctx = await ctxNew(); const p = await ctx.newPage(); await p.goto(BASE + "/?fp=pick", { waitUntil: "load" }); await p.goto(BASE + "/", { waitUntil: "load" }); await p.locator(".sx-fp-sub").waitFor(); ok((await p.locator(".sx-fp-sub").innerText()) === "Add a task and get started", "browser with pick stored still shows pick"); await ctx.close(); }
for (const fp of ["night", "steps", "base"]) { const ctx = await ctxNew(); const p = await ctx.newPage(); await p.goto(BASE + "/?fp=" + fp, { waitUntil: "load" }); await p.waitForTimeout(fp === "base" ? 3000 : 800); ok((await p.evaluate(() => document.documentElement.getAttribute("data-fp"))) === fp, "?fp=" + fp + " still reachable"); await ctx.close(); }
console.log("RESULT " + V + " pass " + pass + " fail " + fail);
await b.close();
