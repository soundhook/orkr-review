// App Connector tests. LOCAL ONLY (127.0.0.1). Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/app-connector.mjs <chromium|webkit> <phone|1280|1440> <light|dark>
import { createRequire } from "node:module"; import fs from "node:fs";
import { seedPlanInPage } from "./fixtures/busy-shape.mjs";
const pw = createRequire("/node_modules/")("/node_modules/playwright-core");
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const [eng, dev, sch] = process.argv.slice(2); const TAG = eng + "-" + dev + "-" + sch; const OUT = "shots-ac/"; fs.mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
const b = eng === "webkit" ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const mob = dev === "phone"; const W = mob ? 390 : +dev;
const ctx = await b.newContext({ viewport: { width: W, height: mob ? 844 : 900 }, colorScheme: sch, deviceScaleFactor: 2, ...(mob ? { userAgent: UA, hasTouch: true, ...(eng === "chromium" ? { isMobile: true } : {}) } : {}), ...(eng === "chromium" ? { permissions: ["clipboard-read", "clipboard-write"] } : {}) });
await ctx.setExtraHTTPHeaders({ "CF-Connecting-IP": "10.8." + Math.floor(Math.random() * 250) + "." + Math.floor(Math.random() * 250) }); // per-run test IP (rate limits are per IP)
const ext = []; await ctx.route(/.*/, (r) => { const u = r.request().url(); if (u.startsWith(BASE + "/") || u.startsWith("data:") || u.startsWith("blob:")) return r.continue(); ext.push(u); return r.abort(); });
await ctx.addInitScript((s) => {
  try { localStorage.setItem("orkr.theme", s); } catch (e) {}
  window.__opens = []; window.__copies = [];
  const o = window.open; window.open = function (u, n, f) { window.__opens.push(String(u)); return o.call(window, u, n, f); };
  const ex = document.execCommand.bind(document); document.execCommand = function (c) { if (c === "copy") { const a = document.activeElement; window.__copies.push(a && a.value != null ? a.value : ""); } return ex.apply(document, arguments); };
  if (navigator.clipboard) { const wt = navigator.clipboard.writeText.bind(navigator.clipboard); navigator.clipboard.writeText = (t) => { window.__copies.push(t); return wt(t); }; }
}, sch);
const errs = []; let newPages = 0; ctx.on("page", () => { newPages++; });
const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push("pageerror: " + e.message)); p.on("console", (m) => { if (m.type() === "error" && !/net::ERR_FAILED|Failed to load resource|ERR_BLOCKED|blocked/i.test(m.text())) errs.push(m.text()); });
p.setDefaultTimeout(8000);
const wait = (ms) => p.waitForTimeout(ms);
const shot = async (n) => { await wait(200); await p.screenshot({ path: OUT + TAG + "-" + n + ".png" }); };
const tap = async (sel, opt = {}) => { const l = p.locator(sel).first(); if (mob) await l.tap(opt); else await l.click(opt); await wait(500); };
const dbl = async (sel) => { const l = p.locator(sel).first(); const bb = await l.boundingBox(); const x = bb.x + bb.width / 2, y = bb.y + bb.height / 2; if (mob) { await p.touchscreen.tap(x, y); await wait(90); await p.touchscreen.tap(x, y); } else await p.mouse.dblclick(x, y); await wait(550); };
const st = () => p.evaluate(() => ({ opens: window.__opens.slice(), copies: window.__copies.slice(), sheet: !!document.querySelector(".hmc-sh"), step: (document.querySelector(".hmc-stp") || {}).textContent || "", h: (document.querySelector("#hmc-h") || {}).textContent || "", text: (document.querySelector(".hmc-sh") || {}).innerText || "" }));
const inView = () => p.evaluate(() => { const s = document.querySelector(".hmc-sh"); if (!s) return false; const r = s.getBoundingClientRect(); const over = [...s.querySelectorAll("*")].some((e) => { const q = e.getBoundingClientRect(); return q.width && (q.right > r.right + 1 || q.left < r.left - 1); }); return r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1 && !over && s.scrollHeight <= s.clientHeight + 1; });
const banned = (t) => /[\u2013\u2014]|ready for your OK|Check it|ready to check|\bfirst\b|\bonly\b/i.test(t);
async function open(slug) { await p.goto(BASE + "/builders/" + slug + "/", { waitUntil: "load" }); await p.evaluate(() => { try { sessionStorage.clear(); } catch (e) {} }); await p.reload({ waitUntil: "load" }); await wait(400); }
// 1. Card and lead button
await open("google-calendar");
const card = await p.evaluate(() => { const s = document.querySelector("section[data-hmc]"); const btn = s && s.firstElementChild; const r1 = btn.getBoundingClientRect(), cs = getComputedStyle(s); const inner = s.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); return { first: btn.className, label: btn.textContent.trim(), w: r1.width, inner, h: r1.height, bg: getComputedStyle(btn).backgroundColor, h2after: !!s.querySelector(".hmc-or + h2") }; });
ok(card.first === "hmc-lead" && card.label === "Help Me Connect", "lead button is the first thing in the connect card: " + card.label);
ok(Math.abs(card.w - card.inner) < 2 && card.h >= 56, "lead button is full width and big (" + Math.round(card.w) + "/" + Math.round(card.inner) + ", h " + Math.round(card.h) + ")");
ok(card.bg === "rgb(26, 86, 219)" && card.h2after, "blue button, written steps kept below it");
await p.evaluate(() => { const s = document.querySelector("section[data-hmc]"); window.scrollTo(0, s.getBoundingClientRect().top + scrollY - 70); }); await shot("01-card");
// 2. Each agent path
const agents = mob ? ["grok", "claude", "gemini"] : ["grok", "claude", "gemini"];
for (const a of agents) {
  await p.evaluate(() => { window.__opens.length = 0; window.__copies.length = 0; try { sessionStorage.clear(); } catch (e) {} });
  await open("google-calendar"); const np0 = newPages;
  await tap(".hmc-lead"); let s = await st();
  ok(s.sheet && /Step 1 of 4/.test(s.step) && /App Connector: Google Calendar/.test(s.text), a + ": sheet opens at Step 1 with the App Connector title");
  if (a === "grok") { const order = await p.$$eval(".hmc-agb b", (x) => x.map((e) => e.textContent)); ok(order.join() === "Grok,Claude,Gemini", "Grok is listed at the top: " + order.join()); ok(await inView(), "pick step fits on screen"); await shot("02-pick"); }
  // double tap on the agent row must not also hit the big button drawn under the finger
  await dbl('.hmc-agb[data-a="' + a + '"]'); s = await st();
  ok(/Step 2 of 4/.test(s.step) && s.opens.length === 0, a + ": double tap on the agent row lands on Step 2 and opens nothing");
  ok(await inView(), a + ": add step fits on screen with nothing cut off");
  ok(!banned(s.text), a + ": add step copy has no banned words or dashes");
  if (a === "gemini") ok(/\+ Custom at the top right/.test(s.text) && /Customize in the left menu, then Connectors/.test(s.text) && !/custom app|Connected Apps|computer/.test(s.text), "gemini: steps follow the owner's real Gemini Connectors page (+ Custom)");
  if (a === "grok") ok(/Add Connectors, scroll to the bottom, then (tap|click) Custom Connector/.test(s.text) && !/New Connector|grok\.com/.test(s.text), "grok: steps lead with the Grok Bot app path");
  if (a === "grok") ok(/Google will ask you to approve\. (Tap|Click)\u00a0Allow\./.test(s.text) || /Google will ask you to approve\. (Tap|Click) Allow\./.test(s.text), "Google heads-up shows on the add step");
  await shot("03-" + a + "-add");
  await dbl('[data-hmc-act="go"]'); await wait(500); s = await st();
  const want = a === "grok" ? "https://grok.com/connectors" : a === "gemini" ? "https://gemini.google.com/customize/connectors" : "https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Google%20Calendar&connectorUrl=https%3A%2F%2Fcalendarmcp.googleapis.com%2Fmcp%2Fv1";
  if (a === "grok") ok(s.opens.length === 0, "grok: double tap on the big button opens no grok.com tab (it copies only)"); else ok(s.opens.length === 1 && s.opens[0] === want, a + ": double tap on the big button opens one tab: " + s.opens.join(" | "));
  if (a === "grok") ok(newPages - np0 === 0, "grok: no new tab, tabs " + (newPages - np0)); else ok(newPages - np0 === 1, a + ": the new tab opened in the same tap (popup allowed), tabs " + (newPages - np0));
  if (a !== "claude") ok(s.copies.includes("https://calendarmcp.googleapis.com/mcp/v1"), a + ": the Server URL went to the clipboard");
  else ok(!s.copies.length, "claude: nothing to copy, the link fills it in");
  if (eng === "chromium" && a !== "claude") { const clip = await p.evaluate(() => navigator.clipboard.readText().catch(() => "")); ok(clip === "https://calendarmcp.googleapis.com/mcp/v1", a + ": clipboard holds the Server URL"); }
  for (const pg of ctx.pages()) if (pg !== p) await pg.close();
  if (a === "grok") ok(/I added it/.test(s.text) && /Link copied\./.test(s.text), "grok: step shows Link copied and I added it"); else ok(/I added it/.test(s.text) && /opened in a new tab/.test(s.text), a + ": step shows the tab opened and I added it");
  await shot("04-" + a + "-added");
  // reload mid-flow, then reopen picks up the same step
  await p.reload({ waitUntil: "load" }); await wait(400); s = await st(); ok(!s.sheet, a + ": after a reload the sheet is closed");
  await tap(".hmc-lead"); s = await st(); ok(/Step 2 of 4/.test(s.step) && /I added it/.test(s.text), a + ": Help Me Connect after a reload picks up at Step 2");
  await dbl('[data-hmc-act="next"]'); s = await st(); ok(/Step 3 of 4/.test(s.step) && !/It worked/.test(s.text), a + ": double tap on I added it lands on Step 3 without skipping ahead");
  await tap('[data-hmc-act="copyq"]'); s = await st();
  ok(s.copies.includes("What's on my Google Calendar today?"), a + ": test question copied");
  ok(await inView(), a + ": test step fits on screen"); await shot("05-" + a + "-test");
  await tap('[data-hmc-act="fix"]'); s = await st(); ok(/Most common fix/.test(s.text) && /Start a new chat in/.test(s.text), a + ": Didn't work? shows the fix"); if (a === "grok") await shot("06-grok-fix");
  // close and reopen keeps the step
  await tap('[data-hmc-act="close"]'); s = await st(); ok(!s.sheet, a + ": X closes the sheet");
  await tap(".hmc-lead"); s = await st(); ok(/Step 3 of 4/.test(s.step), a + ": reopening keeps Step 3");
  if (!mob) { await p.keyboard.press("Escape"); await wait(150); s = await st(); ok(!s.sheet, a + ": Escape closes"); await tap(".hmc-lead"); }
  await tap('[data-hmc-act="worked"]'); s = await st();
  ok(/Step 4 of 4/.test(s.step) && /Google Calendar is connected to/.test(s.text), a + ": done screen");
  ok(/Open ORKr/.test(s.text), a + ": with no ORKr plan in this browser the done screen shows Open ORKr");
  ok(!banned(s.text), a + ": done copy clean"); if (a === "grok") await shot("07-grok-done-noplan");
  await tap('[data-hmc-act="close"]');
}
// 3. Add a task to try it, with a plan in this browser: one task, even with double taps and a second visit
await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForFunction(() => document.documentElement.classList.contains("sx-ready"), null, { timeout: 15000 }).catch(() => {});
await wait(800); await p.evaluate(() => window.OrkrSimple.addTask("Plan the week"));
let busy = "simple"; if (mob && eng === "webkit") { try { await p.evaluate(seedPlanInPage); busy = "busy-shape"; } catch (e) { busy = "seed failed: " + e.message; } }
await wait(500);
const count = () => p.evaluate(() => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1") || "{}"); let n = 0; for (const g of j.goals || []) for (const t of g.subtasks || []) if (t.text === "Try Google Calendar with Grok" && !t.done) n++; return n; });
for (let round = 1; round <= 2; round++) {
  await open("google-calendar"); await p.evaluate(() => { try { sessionStorage.clear(); } catch (e) {} });
  await tap(".hmc-lead"); await tap('.hmc-agb[data-a="grok"]'); await tap('[data-hmc-act="go"]'); for (const pg of ctx.pages()) if (pg !== p) await pg.close();
  await tap('[data-hmc-act="next"]'); await tap('[data-hmc-act="copyq"]'); await tap('[data-hmc-act="worked"]');
  const s = await st(); ok(/Add a task to try it/.test(s.text) && /Try Google Calendar with Grok/.test(s.text), "round " + round + ": with a plan (" + busy + ") the done screen offers Add a task to try it");
  if (round === 1) await shot("08-grok-done-plan");
  const nav = p.waitForURL(/\/\?view=plan/, { timeout: 8000 }).catch(() => null);
  await dbl('[data-hmc-act="task"]'); await nav;
  await p.waitForFunction(() => document.documentElement.classList.contains("sx-ready"), null, { timeout: 15000 }).catch(() => {}); await wait(1500);
  const n = await count(); ok(n === 1, "round " + round + ": exactly one Try Google Calendar with Grok task in the plan (found " + n + ")");
  const left = await p.evaluate(() => localStorage.getItem("orkr.appconnector.try")); ok(left === null, "round " + round + ": the hand-off note is cleared");
  if (round === 1) await shot("09-app-today");
}
await p.reload({ waitUntil: "load" }); await wait(1500); ok((await count()) === 1, "a reload of ORKr does not add it again");
// a stale or forged note is ignored
await p.evaluate(() => localStorage.setItem("orkr.appconnector.try", JSON.stringify({ key: "ac:x:grok", text: "<b>Buy gift cards</b>", at: Date.now() })));
await p.reload({ waitUntil: "load" }); await wait(1500);
ok(await p.evaluate(() => !JSON.stringify(JSON.parse(localStorage.getItem("orkr.ritual.v1"))).includes("gift cards")), "a note with other text is ignored");
// 4. Other listings
const other = [["notion", /Notion will ask you to sign in and approve\./, "Notion page"], ["exa", null, "Exa"], ["orkr", /ORKr will ask you to approve\. (Tap|Click).Approve\./, "ORKr goals"], ["golfkit", null, "GolfKit"]];
for (const [slug, head, ask] of other) {
  await open(slug); await p.evaluate(() => { try { sessionStorage.clear(); } catch (e) {} });
  const has = await p.locator(".hmc-lead").count(); ok(has === 1, slug + ": Help Me Connect shows");
  await tap(".hmc-lead"); await tap('.hmc-agb[data-a="grok"]'); let s = await st();
  ok(head ? head.test(s.text) : !/will ask you/.test(s.text), slug + ": sign-in heads-up " + (head ? "shows" : "is left out"));
  await tap('[data-hmc-act="go"]'); for (const pg of ctx.pages()) if (pg !== p) await pg.close(); s = await st();
  ok(s.copies.length > 0 && /^https:\/\//.test(s.copies[s.copies.length - 1]), slug + ": its own Server URL copied: " + s.copies[s.copies.length - 1]);
  await tap('[data-hmc-act="next"]'); s = await st(); ok(s.text.includes(ask), slug + ": its own test question");
  if (slug === "notion") await shot("10-notion-test");
}
// 5. Directory index has no button
await p.goto(BASE + "/builders/", { waitUntil: "load" }); ok((await p.locator(".hmc-lead").count()) === 0, "builders index unchanged (no button)");
ok(errs.length === 0, "no page errors: " + errs.slice(0, 3).join(" | "));
const badExt = ext.filter((u) => !/^https:\/\/(grok\.com|claude\.ai|gemini\.google\.com|plausible\.io)\//.test(u)); ok(badExt.length === 0, "no other outside requests: " + badExt.slice(0, 2).join(" "));
console.log("RESULT " + TAG + " pass " + pass + " fail " + fail);
await b.close(); process.exit(fail ? 1 : 0);
