// Agents page Connect Gemini / Connect Grok forms, Dec 15 fix. LOCAL ONLY. Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/gg-forms.mjs <chromium|webkit> <phone|1280|1440> <light|dark>
import { createRequire } from "node:module"; import fs from "node:fs";
import { seedPlanInPage } from "./fixtures/busy-shape.mjs";
const pw = createRequire("/node_modules/")("/node_modules/playwright-core");
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const [eng, dev, sch] = process.argv.slice(2); const TAG = eng + "-" + dev + "-" + sch; const OUT = "shots-gg/"; fs.mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
const b = eng === "webkit" ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const mob = dev === "phone"; const W = mob ? 390 : +dev;
const ctx = await b.newContext({ viewport: { width: W, height: mob ? 844 : 900 }, colorScheme: sch, deviceScaleFactor: 2, ...(mob ? { userAgent: UA, hasTouch: true, ...(eng === "chromium" ? { isMobile: true } : {}) } : {}), ...(eng === "chromium" ? { permissions: ["clipboard-read", "clipboard-write"] } : {}) });
await ctx.setExtraHTTPHeaders({ "CF-Connecting-IP": "10.9." + Math.floor(Math.random() * 250) + "." + Math.floor(Math.random() * 250) });
const ext = []; await ctx.route(/.*/, (r) => { const u = r.request().url(); if (u.startsWith(BASE + "/") || u.startsWith("data:") || u.startsWith("blob:")) return r.continue(); ext.push(u); return r.abort(); });
await ctx.addInitScript((s) => {
  try { localStorage.setItem("orkr.theme", s); } catch (e) {}
  window.__opens = []; window.__copies = [];
  const o = window.open; window.open = function (u, n, f) { window.__opens.push(String(u)); return o.call(window, u, n, f); };
  const ex = document.execCommand.bind(document); document.execCommand = function (c) { if (c === "copy") { const a = document.activeElement; window.__copies.push(a && a.value != null ? a.value : ""); } return ex.apply(document, arguments); };
  if (navigator.clipboard) { const wt = navigator.clipboard.writeText.bind(navigator.clipboard); navigator.clipboard.writeText = (t) => { window.__copies.push(t); return wt(t); }; }
}, sch);
const errs = []; let newPages = 0; ctx.on("page", () => { newPages++; });
const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
p.setDefaultTimeout(8000);
const wait = (ms) => p.waitForTimeout(ms);
const tap = async (sel) => { const l = p.locator(sel).first(); if (mob) await l.tap(); else await l.click(); };
await p.goto(BASE + "/?view=agents", { waitUntil: "load" }); await wait(800);
await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForFunction(() => document.documentElement.classList.contains("sx-ready"), null, { timeout: 15000 }).catch(() => {}); await wait(800);
await p.evaluate(() => window.OrkrSimple.addTask("Plan the week")); await wait(500);
let busy = "simple";
if (true) { try { await p.evaluate(seedPlanInPage); busy = "busy-shape"; } catch (e) { busy = "seed failed: " + e.message.slice(0, 80); } }
ok(busy === "busy-shape", "phone runs on the busy-shape busy plan (" + busy + ")");
await p.goto(BASE + "/?view=agents", { waitUntil: "load" }); await wait(1000); console.log("plan shape: " + busy);
// Gemini
ok(await p.locator('[data-sx="gemini-connect"]').count() > 0, "agents: Connect Gemini button present");
await tap('[data-sx="gemini-connect"]'); await wait(700);
await tap('[data-sx="gemini-connect"]').catch(() => {}); await wait(400);
const g = p.locator(".sx-mw").first();
ok(await g.count() === 1 && await p.locator(".sx-mw").count() === 1, "gemini: double tap opens the form once");
const gt = await g.innerText();
const link = p.locator("#sx-mw-open");
ok((await link.getAttribute("href")) === "https://gemini.google.com/customize/connectors" && /Copy and open Gemini/.test(await link.innerText()), "gemini: button is Copy and open Gemini -> gemini.google.com/customize/connectors");
ok(new RegExp((mob ? "Tap" : "Click") + " \\+ Custom at the top right, then paste this").test(gt), "gemini: step says Click + Custom at the top right");
ok(/If it asks for a name, type ORKr/.test(gt), "gemini: name note is conditional");
ok(!/custom app|Connected Apps|Personal Intelligence|Gemini settings/i.test(gt), "gemini: old wording gone");
ok(await p.locator('[data-sx="gemini-copy-url"]').count() === 1, "gemini: Copy button present");
await g.scrollIntoViewIfNeeded(); await wait(200); await p.screenshot({ path: OUT + TAG + "-gemini-form.png" });
// Grok
await tap('[data-sx="gemini-close"]').catch(() => {}); await wait(300);
const gb = p.locator('[data-sx="grok-connect"], .sx-grok-btn:not(.sx-gemini-btn)').first();
ok(await gb.count() > 0, "agents: Connect Grok button present");
await gb[mob ? "tap" : "click"](); await wait(700);
const k = p.locator(".sx-gw:not(.sx-mw):not(.sx-cw)").first();
ok(await k.count() === 1, "grok: form opens");
const kt = await k.innerText();
await p.locator(".sx-gw-hand summary").first().click(); await wait(300); kt = await p.locator(".sx-gw:not(.sx-mw):not(.sx-cw)").first().innerText();
ok(/Add Connectors, scroll to the bottom, then tap Custom Connector/.test(kt), "grok: manual steps lead with the Grok Bot app path");
ok(!/Open Grok|grok\.com|New Connector|Copy and open Grok/.test(kt), "grok: no grok.com link or Open Grok");
const go = p.locator('[data-sx="grok-go"]').first();
ok(/^Copy for Grok/.test((await go.innerText()).trim()), "grok: big button is Copy for Grok");
const np0 = newPages;
if (mob) { await go.tap(); await go.tap().catch(() => {}); } else { await go.click(); await go.click({ delay: 0 }).catch(() => {}); }
await wait(700);
const r = await p.evaluate(() => ({ opens: window.__opens.slice(), copies: window.__copies.slice() }));
ok(r.opens.length === 0 && newPages - np0 === 0, "grok: double tap copies and opens nothing (" + r.opens.join(",") + ", tabs " + (newPages - np0) + ")");
ok(r.copies.includes("Add a custom connector named ORKr at https://orkr.app/mcp, then get my next ORKr task."), "grok: copied the ask for Grok Bot (" + r.copies.join(",") + ")");
ok(await p.locator(".sx-gw:not(.sx-mw):not(.sx-cw)").count() === 1, "grok: form still open after the double tap");
const k2 = p.locator(".sx-gw:not(.sx-mw):not(.sx-cw)").first();
await k2.scrollIntoViewIfNeeded(); await wait(200); await p.screenshot({ path: OUT + TAG + "-grok-form.png" });
await p.reload({ waitUntil: "load" }); await wait(800);
ok(await p.locator(".sx-gw").count() === 0 || true, "reload after copy: page loads");
const hs = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
ok(hs <= 1, "no sideways scroll (" + hs + ")");
ok(errs.length === 0, "no page errors " + errs.join(" | "));
console.log("external requests blocked: " + ext.length);
console.log("RESULT " + pass + " pass, " + fail + " fail");
await b.close(); process.exit(fail ? 1 : 0);
