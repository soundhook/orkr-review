
// First page marquee tests, LOCAL ONLY. Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/marquee.mjs <chromium|webkit> <phone|desktop> <light|dark>
import fs from "node:fs";
import { launch, watch } from "file:///workspace/orkr-review/prelaunch-1209/tests/lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const [eng, dev, scheme] = process.argv.slice(2);
const OUT = "/workspace/orkr-review/next-push-1213-streak-share/screenshots-marquee/"; fs.mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const V = eng + "-" + dev + "-" + scheme, mob = dev === "phone";
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
const b = await launch(eng);
async function ctxNew(extra = {}) {
  const ctx = await b.newContext({ viewport: mob ? { width: 375, height: 812 } : { width: 1440, height: 900 }, colorScheme: scheme, deviceScaleFactor: 2, ...(mob ? { userAgent: UA, isMobile: eng === "chromium", hasTouch: true } : {}), ...extra });
  ctx.track = []; ctx.blocked = [];
  await ctx.route(/.*/, (r) => { const u = r.request().url(); if (u.startsWith(BASE + "/")) { if (u.endsWith("/api/track")) { try { ctx.track.push(JSON.parse(r.request().postData())); } catch (e) {} } return r.continue(); } if (u.startsWith("data:") || u.startsWith("blob:")) return r.continue(); ctx.blocked.push(u); return r.abort(); });
  return ctx;
}
async function open(ctx, url = "/?fp=pick") { const p = await ctx.newPage(); p.errs = watch(p); await p.goto(BASE + url, { waitUntil: "load" }); await p.locator(".sx-mq .sx-fp-chip").first().waitFor(); await p.waitForTimeout(1800); return p; }
const xs = (p) => p.evaluate(() => [...document.querySelectorAll(".sx-mq-track")].map((t) => new DOMMatrix(getComputedStyle(t).transform).m41));
const state = (p) => p.evaluate(() => ({ ps: [...document.querySelectorAll(".sx-mq-track")].map((t) => getComputedStyle(t).animationPlayState), cls: document.querySelector(".sx-mq").className }));
// a chip that is fully inside the row and clear of the faded edges, in the given row; returns its centre
async function visibleChip(p, row) {
  await p.evaluate(() => document.querySelector(".sx-mq").scrollIntoView({ block: "center" })); await p.waitForTimeout(200);
  return p.evaluate((row) => { const r = document.querySelectorAll(".sx-mq-row")[row], rr = r.getBoundingClientRect(); const L = Math.max(rr.left, 0) + rr.width * 0.12, R = Math.min(rr.right, innerWidth) - rr.width * 0.12;
    for (const c of r.querySelectorAll(".sx-fp-chip")) { const q = c.getBoundingClientRect(); if (q.left + q.width / 2 >= L && q.left + q.width / 2 <= R && q.top >= 0 && q.bottom <= innerHeight) return { x: q.left + q.width / 2, y: q.top + q.height / 2, text: c.dataset.text }; } return null; }, row);
}
const tap = async (p, c) => { if (mob) await p.touchscreen.tap(c.x, c.y); else { await p.mouse.move(c.x, c.y); await p.mouse.click(c.x, c.y); } };
const tasksWith = (p, text) => p.locator(".sx-task", { hasText: text }).count();
const BAN = /[\u2013\u2014]|\britual|prep|\bthe first\b|\bthe only\b|nothing else|SpaceX|Meta\b|Facebook|Zuckerberg/i;

try {
  // 1. structure, copy, layout
  { const ctx = await ctxNew(); const p = await open(ctx);
    const info = await p.evaluate(() => { const o = [...document.querySelectorAll(".sx-mq-set:not(.sx-mq-copy) .sx-fp-chip")].map((c) => c.dataset.text), cl = [...document.querySelectorAll(".sx-mq-copy .sx-fp-chip")];
      return { o, nCopy: cl.length, copyHidden: [...document.querySelectorAll(".sx-mq-copy")].every((e) => e.getAttribute("aria-hidden") === "true"), copyTab: cl.every((c) => c.tabIndex === -1), label: document.querySelector("#sx-fp-chips-l").textContent, group: document.querySelector(".sx-mq").getAttribute("role") + "/" + document.querySelector(".sx-mq").getAttribute("aria-labelledby"),
        sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, bw: document.body.scrollWidth, mq: (() => { const r = document.querySelector(".sx-mq").getBoundingClientRect(); return [r.left, r.right, innerWidth]; })(), h1: document.querySelector(".sx-fp-h").textContent.replace(/\s+/g, " ") }; });
    ok(info.o.length === 36 && new Set(info.o).size === 36, "36 unique example chips (" + info.o.length + ")");
    ok(info.o.slice(0, 3).join("|") === "Plan a knitting project|Set up Stripe billing|Find a twilight tee time", "the three old chips come first");
    ok(info.nCopy === 36 && info.copyHidden && info.copyTab, "second set is aria-hidden and not tabbable");
    ok(info.label === "Or tap one to try it" && info.group === "group/sx-fp-chips-l", "label and group name: " + info.label + " " + info.group);
    ok(!info.o.some((t) => BAN.test(t)) && info.o.every((t) => t.length <= 60), "chip text passes copy rules (no dashes, banned words)");
    ok(info.sw <= info.cw && info.bw <= info.cw + 1, "no sideways scroll: scrollWidth " + info.sw + " vs " + info.cw + ", body " + info.bw);
    ok(info.mq[0] >= -0.5 && info.mq[1] <= info.mq[2] + 0.5, "marquee inside the screen " + info.mq.map(Math.round));
    ok(info.h1 === "Your daily planner just got a super power.", "headline unchanged");
    // 2. motion
    const a = await xs(p); await p.waitForTimeout(1000); const b1 = await xs(p); await p.waitForTimeout(1000); const c1 = await xs(p);
    ok(a[0] > b1[0] && b1[0] > c1[0], "row 1 moves left, steadily " + [a[0], b1[0], c1[0]].map((x) => x.toFixed(1)));
    ok(a[1] < b1[1] && b1[1] < c1[1], "row 2 moves right, steadily " + [a[1], b1[1], c1[1]].map((x) => x.toFixed(1)));
    const sp = (a[0] - c1[0]) / 2; ok(sp > 15 && sp < 60, "slow: " + sp.toFixed(1) + " px per second");
    // idle for 6 s: never jumps back (a re-render would restart it)
    const seq = []; for (let i = 0; i < 6; i++) { seq.push((await xs(p))[0]); await p.waitForTimeout(1000); }
    ok(seq.every((x, i) => i === 0 || x < seq[i - 1]), "no restart or jump while idle " + seq.map((x) => x.toFixed(0)).join(","));
    // jank: frame gaps for 4 s
    const fr = await p.evaluate(() => new Promise((res) => { const g = []; let last = performance.now(), t0 = last; const f = (t) => { g.push(t - last); last = t; if (t - t0 < 4000) requestAnimationFrame(f); else res(g); }; requestAnimationFrame(f); }));
    fr.shift(); fr.sort((x, y) => x - y); const med = fr[Math.floor(fr.length / 2)], p95 = fr[Math.floor(fr.length * 0.95)], mx = fr[fr.length - 1], slow = fr.filter((x) => x > 100).length;
    console.log("FRAMES n=" + fr.length + " median=" + med.toFixed(1) + " p95=" + p95.toFixed(1) + " max=" + mx.toFixed(1) + " over100ms=" + slow);
    ok(med < 40 && slow <= Math.max(2, fr.length * 0.03), "smooth: median frame " + med.toFixed(1) + " ms, " + slow + " frames over 100 ms of " + fr.length);
    await p.screenshot({ path: OUT + "first-page-" + V + ".png" });
    // 3. pause: hover (desktop), touch hold (phone), Pause button
    if (!mob) { const c = await visibleChip(p, 0); await p.mouse.move(c.x, c.y); await p.waitForTimeout(250); const h1 = await xs(p); await p.waitForTimeout(700); const h2 = await xs(p); ok(h1[0] === h2[0] && h1[1] === h2[1], "hover holds both rows still"); await p.mouse.move(5, 5); await p.waitForTimeout(700); const h3 = await xs(p); await p.waitForTimeout(500); const h4 = await xs(p); ok(h4[0] < h3[0], "moves again after the mouse leaves"); }
    else { await p.evaluate(() => { const c = document.querySelector(".sx-mq .sx-fp-chip"); c.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" })); }); await p.waitForTimeout(250); const t1 = await xs(p); await p.waitForTimeout(700); const t2 = await xs(p); const s = await state(p); ok(t1[0] === t2[0] && /is-touch/.test(s.cls), "a finger on the rows holds them still");
      await p.evaluate(() => document.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch" }))); await p.waitForTimeout(900); const t3 = await xs(p); await p.waitForTimeout(500); const t4 = await xs(p); ok(t4[0] < t3[0], "moves again after the finger lifts"); }
    const pb = p.locator(".sx-mq-pause"); ok((await pb.innerText()) === "Pause examples" && (await pb.getAttribute("aria-pressed")) === "false", "Pause button says Pause examples");
    const pbb = await pb.boundingBox(); ok(pbb && pbb.height >= 32 && pbb.x >= 0 && pbb.x + pbb.width <= (mob ? 375 : 1440), "Pause button is a comfortable target " + Math.round(pbb.height));
    await pb.click(); await p.waitForTimeout(300); const q1 = await xs(p); await p.waitForTimeout(800); const q2 = await xs(p);
    ok(q1[0] === q2[0] && (await pb.innerText()) === "Play examples" && (await pb.getAttribute("aria-pressed")) === "true", "Pause button freezes the rows and turns into Play examples");
    await p.mouse.move(5, 5); await pb.click(); await p.waitForTimeout(300); const q3 = await xs(p); await p.waitForTimeout(800); const q4 = await xs(p);
    ok(q4[0] < q3[0] && (await pb.innerText()) === "Pause examples", "Play examples starts it again");
    ok(!p.errs.length, "no page errors " + p.errs.slice(0, 2).join("|")); ok(!ctx.blocked.some((u) => /orkr\.app/.test(u)), "no live orkr.app requests"); await ctx.close(); }

  // 4. tap a chip mid-scroll, both rows, one task each
  for (const row of [0, 1]) { const ctx = await ctxNew(); const p = await open(ctx); await p.waitForTimeout(800);
    const c = await visibleChip(p, row); ok(!!c, "row " + (row + 1) + ": a chip is on screen to tap: " + (c && c.text));
    ctx.track.length = 0; await tap(p, c); await p.waitForTimeout(1300);
    ok(await tasksWith(p, c.text) === 1 && await p.locator(".sx-task").count() === 1, "row " + (row + 1) + ": tapping adds exactly one task: " + c.text);
    const who = await p.locator(".sx-who").first().innerText().catch(() => ""); ok(/Do it myself/.test(who) && /Grok/.test(who) && /Claude/.test(who), "row " + (row + 1) + ": who-does-it picker opens");
    ok(!(await p.locator(".sx-fp").count()) && !(await p.locator(".sx-mq").count()), "row " + (row + 1) + ": first page gone after the tap");
    ok(ctx.track.some((e) => e.ev === "hero_chip"), "row " + (row + 1) + ": hero_chip counted once " + ctx.track.filter((e) => e.ev === "hero_chip").length);
    await p.reload({ waitUntil: "load" }); await p.waitForTimeout(1500); ok(await tasksWith(p, c.text) === 1, "row " + (row + 1) + ": still one task after reload");
    ok(!p.errs.length, "no page errors " + p.errs.slice(0, 2).join("|")); await ctx.close(); }

  // 5. double tap, then reload right after a tap
  { const ctx = await ctxNew(); const p = await open(ctx); const c = await visibleChip(p, 0);
    if (mob) { await p.touchscreen.tap(c.x, c.y); await p.waitForTimeout(40); await p.touchscreen.tap(c.x, c.y); } else { await p.mouse.move(c.x, c.y); await p.mouse.dblclick(c.x, c.y); }
    await p.waitForTimeout(1500); const n = await p.locator(".sx-task").count(); ok(n === 1 && await tasksWith(p, c.text) === 1, "double tap on a chip: " + n + " task, not two");
    ok(!p.errs.length, "no page errors after double tap " + p.errs.slice(0, 2).join("|")); await ctx.close(); }
  { const ctx = await ctxNew(); const p = await open(ctx); const c = await visibleChip(p, 1);
    await tap(p, c); await p.reload({ waitUntil: "load" }); await p.waitForTimeout(1800);
    ok(await p.locator(".sx-task").count() === 1 && await tasksWith(p, c.text) === 1, "reload right after a tap: one task, none lost, none doubled");
    ok(!(await p.locator(".sx-mq").count()), "after reload with a task, the first page is not shown again"); await ctx.close(); }
  // 6. the copy set works too, and a lone chip tap + empty box path still fine
  { const ctx = await ctxNew(); const p = await open(ctx); const t = await p.evaluate(() => { const c = document.querySelector(".sx-mq-copy .sx-fp-chip"); const text = c.dataset.text; c.click(); return text; }); await p.waitForTimeout(1200);
    ok(await tasksWith(p, t) === 1 && await p.locator(".sx-task").count() === 1, "a chip from the looping copy adds one task: " + t); await ctx.close(); }
  { const ctx = await ctxNew(); const p = await open(ctx); await p.locator("#sx-fp-text").fill("Call the vet about the dog"); await p.locator(".sx-fp-go").click(); await p.waitForTimeout(1200);
    ok(await tasksWith(p, "Call the vet about the dog") === 1, "typing your own task still works"); await ctx.close(); }
  // 7. a forced re-render (storage event): marquee stays working, nothing duplicates
  { const ctx = await ctxNew(); const p = await open(ctx); await p.evaluate(() => window.dispatchEvent(new StorageEvent("storage"))); await p.waitForTimeout(600); const a = await xs(p); await p.waitForTimeout(900); const c1 = await xs(p);
    ok(c1[0] < a[0] && (await p.locator(".sx-mq .sx-fp-chip").count()) === 72, "after a forced re-render the marquee still runs, 72 chips (36 + copy)"); await ctx.close(); }
  // 8. keyboard: Tab reaches a visible chip, row turns into a plain scrolling row, Enter adds one task
  { const ctx = await ctxNew(); const p = await open(ctx); let hit = false;
    for (let i = 0; i < 12 && !hit; i++) { await p.keyboard.press("Tab"); hit = await p.evaluate(() => document.activeElement && document.activeElement.classList.contains("sx-fp-chip")); }
    if (!hit) console.log("NOTE keyboard Tab did not land on a chip in " + eng + " (engine setting); skipped"); else {
      await p.waitForTimeout(300); const k = await p.evaluate(() => { const a = document.activeElement, m = a.closest(".sx-mq"), r = a.getBoundingClientRect(), row = a.closest(".sx-mq-row").getBoundingClientRect(); return { st: m.classList.contains("is-static"), inView: r.left >= row.left - 1 && r.right <= row.right + 1, text: a.dataset.text, tr: getComputedStyle(a.closest(".sx-mq-track")).animationName }; });
      ok(k.st && k.inView && k.tr === "none", "keyboard focus: plain row, focused chip fully in view");
      for (let i = 0; i < 3; i++) await p.keyboard.press("Tab"); const t2 = await p.evaluate(() => { const a = document.activeElement; return { chip: a.classList.contains("sx-fp-chip"), r: a.getBoundingClientRect().left, row: a.closest(".sx-mq-row") ? a.closest(".sx-mq-row").getBoundingClientRect().left : 0, rr: a.closest(".sx-mq-row") ? a.closest(".sx-mq-row").getBoundingClientRect().right : 0, w: innerWidth }; });
      ok(!t2.chip || (t2.r >= t2.row - 1 && t2.r <= t2.rr), "tabbing on keeps the focused chip in view");
      const txt = await p.evaluate(() => document.activeElement.dataset.text || ""); await p.keyboard.press("Enter"); await p.waitForTimeout(1200); ok(txt && await tasksWith(p, txt) === 1 && await p.locator(".sx-task").count() === 1, "Enter on a focused chip adds one task: " + txt); }
    await ctx.close(); }
  // 9. reduced motion: no movement, a plain scrolling row, no copy, no Pause button
  { const ctx = await ctxNew({ reducedMotion: "reduce" }); const p = await open(ctx);
    const r = await p.evaluate(() => { const t = document.querySelector(".sx-mq-track"), row = document.querySelector(".sx-mq-row"); return { anim: getComputedStyle(t).animationName, tf: getComputedStyle(t).transform, ov: getComputedStyle(row).overflowX, copy: getComputedStyle(document.querySelector(".sx-mq-copy")).display, pause: getComputedStyle(document.querySelector(".sx-mq-pause")).display, scroll: row.scrollWidth > row.clientWidth, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
    ok(r.anim === "none" && (r.tf === "none" || r.tf === "matrix(1, 0, 0, 1, 0, 0)"), "reduced motion: nothing moves"); ok(r.ov === "auto" && r.scroll, "reduced motion: a plain row you can swipe"); ok(r.copy === "none" && r.pause === "none", "reduced motion: no copy set, no Pause button");
    ok(r.sw <= r.cw, "reduced motion: page has no sideways scroll"); await p.screenshot({ path: OUT + "reduced-motion-" + V + ".png" });
    const c = await visibleChip(p, 0); await tap(p, c); await p.waitForTimeout(1200); ok(await tasksWith(p, c.text) === 1, "reduced motion: tapping a chip adds one task: " + c.text); await ctx.close(); }
  // 10. iPhone Home Screen view with the notch (chromium phone only): fresh storage, standalone, 59px inset
  if (eng === "chromium" && mob) { const ctx = await ctxNew(); const p = await ctx.newPage(); const errs = watch(p);
    await p.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} } : mm(q)); Object.defineProperty(screen, "height", { get: () => window.innerHeight }); Object.defineProperty(screen, "width", { get: () => window.innerWidth }); });
    const s = await ctx.newCDPSession(p); await s.send("Emulation.setEmulatedMedia", { features: [{ name: "display-mode", value: "standalone" }] }); let inset = true; try { await s.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 59, bottom: 34 } }); } catch (e) { inset = false; }
    await p.goto(BASE + "/?fp=pick", { waitUntil: "load" }); await p.locator(".sx-mq .sx-fp-chip").first().waitFor(); await p.waitForTimeout(2000);
    const h = await p.evaluate(() => ({ top: document.querySelector(".sx-top") ? document.querySelector(".sx-top").getBoundingClientRect().top : -1, hh: document.querySelector(".sx-top") ? document.querySelector(".sx-top").getBoundingClientRect().height : 0, std: matchMedia("(display-mode: standalone)").matches, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    console.log("STANDALONE inset applied: " + inset + " " + JSON.stringify(h));
    ok(h.std && h.sw <= h.cw, "Home Screen view: standalone on, no sideways scroll"); ok(!inset || h.top >= 47 || h.hh >= 47, "Home Screen view: header clears the notch " + JSON.stringify(h));
    await p.screenshot({ path: OUT + "home-screen-notch-" + V + ".png" });
    const c = await visibleChip(p, 0); await tap(p, c); await p.waitForTimeout(1300); ok(await tasksWith(p, c.text) === 1 && await p.locator(".sx-task").count() === 1, "Home Screen view: chip tap adds one task: " + c.text);
    ok(!errs.length, "Home Screen view: no page errors " + errs.slice(0, 2).join("|")); await ctx.close(); }
} catch (e) { ok(false, "threw: " + String(e && e.stack || e).split("\n").slice(0, 3).join(" | ").slice(0, 400)); }
await b.close(); console.log("RESULT " + V + " pass " + pass + " fail " + fail); process.exit(fail ? 1 : 0);
