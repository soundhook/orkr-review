import { launch, ctxFor, watch, mkCheck } from "./cards/brief-lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE.startsWith("http://127.0.0.1:")) throw 0;
const C = mkCheck(), ok = C.ok; const b = await launch("chromium"); const ctx = await ctxFor(b, "chromium", "phone", process.argv[2] || "light", BASE); const p = await ctx.newPage(); const errs = watch(p);
await p.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} } : mm(q)); Object.defineProperty(screen, "height", { get: () => window.innerHeight }); Object.defineProperty(screen, "width", { get: () => window.innerWidth }); });
try {
await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForTimeout(1000);
await p.fill("#sx-goal-text", "Get organized"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await p.waitForTimeout(500);
await p.fill("#sx-task-text", "Order range balls"); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
await p.locator("button", { hasText: /^Add task$/ }).first().click(); await p.waitForTimeout(700);
const me = p.locator(".sx-pick-row", { hasText: /myself|Do it myself|Me\b/i }).first(); if (await me.count()) { await me.click(); await p.waitForTimeout(500); }
await p.keyboard.press("Escape").catch(() => {}); await p.waitForTimeout(300);
const tk = await p.evaluate(() => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); for (const g of j.goals) for (const t of g.subtasks) if (t.text === "Order range balls") return t.id; });
await p.locator('.sx-check[data-t="' + tk + '"]').first().click(); await p.waitForTimeout(700);
const m = await p.evaluate(() => { const t = document.querySelector("body > #toast.toast.show"); const h = document.querySelector("#sx .sx-top"); const bp = parseFloat(getComputedStyle(document.body).paddingTop); const tr = t && t.getBoundingClientRect(); const tp = t ? parseFloat(getComputedStyle(t).paddingTop) : 0; return { toast: !!t, ttop: tr ? tr.top : null, tpad: tp, tbottom: tr ? tr.bottom : null, bodyPad: bp, head: document.querySelector("body > #sx").getBoundingClientRect().top, text: t ? t.innerText : "" }; });
ok(m.toast, "toast shows: " + m.text);
ok(m.ttop === 0 && m.tpad >= 47 + 11 && m.tpad < 47 + 30, "toast fills the notch band once (top " + m.ttop + ", padding " + m.tpad + ")");
ok(m.bodyPad === 0 && Math.abs(m.head - m.tbottom) < 2, "header sits right under the toast, no empty band (body pad " + m.bodyPad + ", head " + m.head + ", toast bottom " + m.tbottom + ")");
await p.screenshot({ path: "/workspace/orkr-review/next-push-1213-streak-share/tests/hunt-out/toast-standalone-" + (process.argv[2] || "light") + ".png" });
const body = await p.evaluate(() => document.body.innerText);
ok(/All done for today/.test(body) && !/Nothing left for today/.test(body), "All done for today shows alone (no second Nothing left line)");
await p.waitForTimeout(5000);
const m2 = await p.evaluate(() => ({ t: !!document.querySelector("body > #toast.toast.show"), bp: parseFloat(getComputedStyle(document.body).paddingTop), head: document.querySelector("body > #sx").getBoundingClientRect().top }));
ok(!m2.t && m2.bp >= 47 && m2.head >= 47, "after the toast: body padding back, header clears the notch (" + m2.head + ")");
} catch (e) { ok(false, "threw " + String(e.message).split("\n")[0].slice(0, 200)); }
ok(!errs.length, "no page errors"); await b.close(); console.log("RESULT pass=" + C.pass + " fail=" + C.fail);
