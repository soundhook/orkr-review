// ORKr post-deploy check: ONE read-only load of the live plan view, then looks only (no clicks that write, no MCP, no polling, no loops).
// Usage:  ORKR_STORAGE_STATE=/path/to/his-state.json node post-deploy-check.mjs          (his own plan: Playwright storage state of his browser)
//         node post-deploy-check.mjs                                                      (no state: loads live once with the saved fixture copy of his plan shape in this browser only)
// Never prints cookies, tokens or note text. Exit 0 = pass, 1 = FAILED (roll back), 2 = could not check.
// Fails loudly if: any note card shows in Today or Week outside the Review sheet, the Review notes task is missing while notes exist,
// a deferred note is on Today, or the streak card is missing while something is done today.
import fs from "node:fs";
import { launch, UA } from "file:///workspace/orkr-review/prelaunch-1209/tests/lib.mjs";
const LIVE = "https://orkr.app/", OUT = "/workspace/orkr-review/deploy-proof/"; fs.mkdirSync(OUT, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-"), STATE = process.env.ORKR_STORAGE_STATE, FIX = "/workspace/orkr-review/next-push-1213-bug-hunt/tests/fixtures/busy-shape.localstorage.json";
const DEFERRED = process.env.ORKR_DEFERRED_TITLE || "Book a table task for Grok Bot";
const fails = []; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails.push(m); };
const b = await launch("chromium");
const opts = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA, colorScheme: process.env.SCHEME || "light" };
if (STATE) { if (!fs.existsSync(STATE)) { console.log("NOT CHECKED: ORKR_STORAGE_STATE file not found"); process.exit(2); } opts.storageState = STATE; }
const ctx = await b.newContext(opts); const p = await ctx.newPage(); let reqs = 0; p.on("request", (r) => { if (r.url().startsWith(LIVE)) reqs++; });
if (!STATE) { const fx = JSON.parse(fs.readFileSync(FIX, "utf8")); await ctx.addInitScript((fx) => { if (!localStorage.getItem("orkr.ritual.v1")) { localStorage.setItem("orkr.ritual.v1", fx.ritual); localStorage.setItem("orkr.notes.v1", fx.notes); } }, fx); }
try {
  await p.goto(LIVE, { waitUntil: "load" }); await p.waitForTimeout(4000);
  const tab = async (k) => { const t = p.locator("[data-sx=tab][data-k=" + k + "]:visible").first(); if (await t.count()) { await t.click(); await p.waitForTimeout(600); } };
  const loose = () => p.evaluate(() => Array.from(document.querySelectorAll("#sx .sx-anote")).filter((e) => !e.closest(".sx-review-sheet")).length);
  const notes = await p.evaluate(() => { try { const d = new Date(), t = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); return JSON.parse(localStorage.getItem("orkr.notes.v1") || "[]").filter((x) => x && !x.closed_at && !x.saved_at && !(x.defer_until && x.defer_until > t)).length; } catch (e) { return 0; } });
  const doneToday = await p.evaluate(() => { const m = /(\d+) of \d+\s*done today/.exec(document.body.innerText.replace(/\n/g, " ")); return m ? +m[1] : 0; });
  await tab("today"); await p.screenshot({ path: OUT + stamp + "-today.png" });
  ok((await loose()) === 0, "Today: no note card outside the Review sheet");
  ok(!(await p.evaluate(() => /Notes from your agents|Tasks? suggested by your agents/.test(document.querySelector("#sx") ? document.querySelector("#sx").innerText : ""))), "Today: no 'Notes from your agents' header");
  if (notes > 0) { const n = await p.locator(".sx-revtask .sx-pill").first().textContent().catch(() => ""); ok(await p.locator(".sx-revtask").count() === 1 && +String(n).replace(/\D+/g, "") === notes, "Today: the Review notes for today task shows with the count (" + notes + ")"); }
  else ok(true, "no open notes: the Review task is not expected");
  ok(!(await p.evaluate((d) => { const el = document.querySelector("#sx"); return !!el && Array.from(el.querySelectorAll(".sx-anote")).some((e) => !e.closest(".sx-review-sheet") && e.innerText.includes(d)); }, DEFERRED)), "Today: the deferred note is not on Today");
  if (doneToday > 0) ok(await p.locator(".sx-donny").count() >= 1, "Today: the streak card shows (" + doneToday + " done today)"); else ok(true, "nothing done today: no streak card expected");
  await tab("week"); await p.screenshot({ path: OUT + stamp + "-week.png" });
  ok((await loose()) === 0, "Week: no note card outside the Review sheet");
  { const srcs = await p.evaluate(() => Array.from(document.scripts).map((x) => x.src).filter((x) => /simple-ui\.js/.test(x)));
    const tok = process.env.ORKR_EXPECT_TOKEN; if (tok) ok(srcs.some((x) => x.includes("v=" + tok)), "live serves simple-ui.js?v=" + tok + " | " + srcs.map((x) => x.split("/").pop()).join(","));
    const js = await p.evaluate(async (u) => (u ? await (await fetch(u)).text() : ""), srcs[0]);
    if (process.env.ORKR_EXPECT_WORDING) { ok(!/ready for your OK/i.test(js), "live simple-ui.js has no 'ready for your OK'"); ok(/waiting for your OK in Today/.test(js) && /checked off today\. /.test(js), "live simple-ui.js has the new wording (waiting for your OK, Today's loop checked off today)"); }
    const bt = await p.evaluate(() => document.body.innerText); ok(!/ready for your OK/i.test(bt), "live page text has no 'ready for your OK'"); }
  ok(reqs <= 70, "one light load (" + reqs + " requests to orkr.app)");
} catch (e) { console.log("NOT CHECKED: " + String(e && e.message || e).split("\n")[0].slice(0, 160)); await b.close(); process.exit(2); }
await b.close();
if (fails.length) { console.log("\n*** LIVE CHECK FAILED: " + fails.length + " problem(s). ROLL BACK. ***"); fails.forEach((f) => console.log(" - " + f)); process.exit(1); }
console.log("LIVE CHECK PASSED. Shots: " + OUT + stamp + "-today.png and -week.png"); process.exit(0);
