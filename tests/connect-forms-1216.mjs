// Connect Grok / Connect Gemini forms and Agents screen Claude off state (Dec 16). LOCAL ONLY, busy-shape busy plan.
// Grok: ONE big Copy the Server URL, no small copy button, "Server URL copied" only after a real tap (never on open or reload),
// short numbered steps (Grok app, Add Connectors, scroll to the bottom, Custom Connector, type ORKr, paste, Add Connector), no grok.com link.
// Gemini: Copy is the same big button style as Grok's.
// Agents: a Claude connection with Can take tasks off says so plainly with a one-tap Turn on; still not called "connected" before a real call rule is unchanged.
// Usage: ORKR_BASE=http://127.0.0.1:PORT OUT=shots-claude/ node tests/connect-forms-1216.mjs <chromium|webkit> <phone|1280|1440> <light|dark> [standalone]
import { createRequire } from "node:module"; import fs from "node:fs";
import { seedPlanInPage } from "./fixtures/busy-shape.mjs";
import { connectAgent } from "./cards/brief-lib.mjs";
const pw = createRequire("/node_modules/")("/node_modules/playwright-core");
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const [eng, dev, sch, sa] = process.argv.slice(2); const TAG = eng + "-" + dev + "-" + sch + (sa === "standalone" ? "-standalone" : ""); const OUT = process.env.OUT || "shots-claude/"; fs.mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
const b = eng === "webkit" ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const mob = dev === "phone"; const W = mob ? 390 : +dev;
const ctx = await b.newContext({ viewport: { width: W, height: mob ? 844 : 900 }, colorScheme: sch, deviceScaleFactor: 2, ...(mob ? { userAgent: UA, hasTouch: true, ...(eng === "chromium" ? { isMobile: true } : {}) } : {}), ...(eng === "chromium" ? { permissions: ["clipboard-read", "clipboard-write"] } : {}) });
const ext = []; await ctx.route(/.*/, (r) => { const u = r.request().url(); if (u.startsWith(BASE + "/") || u.startsWith("data:") || u.startsWith("blob:")) return r.continue(); ext.push(u); return r.abort(); });
await ctx.addInitScript((s) => { try { localStorage.setItem("orkr.theme", s); } catch (e) {} window.__copies = []; if (navigator.clipboard) { const wt = navigator.clipboard.writeText.bind(navigator.clipboard); navigator.clipboard.writeText = (t) => { window.__copies.push(t); return wt(t); }; } }, sch);
if (sa === "standalone") await ctx.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); });
const errs = []; const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push("pageerror: " + e.message)); p.setDefaultTimeout(8000);
const wait = (ms) => p.waitForTimeout(ms);
const tap = async (sel) => { const l = p.locator(sel).first(); if (mob) await l.tap(); else await l.click(); };
const agents = async () => { await p.goto(BASE + "/?view=agents", { waitUntil: "load" }); await wait(1200); };
try {
await p.goto(BASE + "/", { waitUntil: "load" }); await wait(900);
await p.evaluate(() => window.OrkrSimple.addTask("Plan the week")); await wait(500);
let busy = "simple"; try { await p.evaluate(seedPlanInPage); busy = "busy-shape"; } catch (e) { busy = "seed failed"; }
ok(busy === "busy-shape", "runs on the busy-shape busy plan");
await agents();
// Grok form
ok(await p.locator('[data-sx="grok-connect"]').count() > 0, "agents: Connect Grok button present");
await tap('[data-sx="grok-connect"]'); await wait(700);
const k = p.locator(".sx-gw:not(.sx-mw):not(.sx-cw)").first();
ok(await k.count() === 1, "grok: form opens");
let kt = await k.innerText();
const ASK = "Add a custom connector named ORKr at https://orkr.app/mcp, then get my next ORKr task.";
const gb = k.locator('[data-sx="grok-go"]').first(); const box = await gb.boundingBox();
ok((await gb.innerText()).trim().startsWith("Copy for Grok"), "grok: the big button says Copy for Grok | " + (await gb.innerText()).trim());
ok(box && box.height >= 48 && (await gb.evaluate((e) => e.classList.contains("sx-primary"))), "grok: Copy for Grok is the big blue button | " + (box && Math.round(box.height)));
ok(await k.locator("button:visible", { hasText: /^Copy/ }).count() === 1, "grok: on open, one Copy button is visible (manual copy is collapsed) | " + (await k.locator("button:visible", { hasText: /^Copy/ }).count()));
ok(!/Copied/.test(kt), "grok: no Copied on open");
ok(/Open your Grok Bot, paste, send, then tap Approve when ORKr asks\./.test(kt), "grok: one short line under the button");
const det = k.locator("details.sx-gw-hand");
ok(await det.count() === 1 && !(await det.evaluate((d) => d.open)) && /Or add it by hand/.test(await det.locator("summary").innerText()), "grok: manual steps are collapsed under Or add it by hand");
ok(await k.locator("a[href*='grok.com'], a[href^='grokbot:']").count() === 0, "grok: no grok.com link and no unverified app link");
ok(!/[\u2013\u2014]/.test(kt), "grok: no em or en dash");
await k.scrollIntoViewIfNeeded(); await wait(200); await p.screenshot({ path: OUT + "grok-form-" + TAG + ".png" });
if (mob) { await gb.tap(); await gb.tap().catch(() => {}); } else { await gb.click(); await gb.click().catch(() => {}); } await wait(700);
const k3 = p.locator(".sx-gw:not(.sx-mw):not(.sx-cw)").first();
ok(await k3.locator(".sx-gw-copied").count() === 1 && /Copied/.test(await k3.innerText()), "grok: after a real tap, Copied shows");
const cp = await p.evaluate(() => window.__copies.slice()); ok(eng !== "chromium" || cp.includes(ASK), "grok: the exact ask went to the clipboard | " + cp.join(","));
await k3.scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: OUT + "grok-form-copied-" + TAG + ".png" });
// manual steps
await k3.locator("details.sx-gw-hand summary").click(); await wait(400);
const k4 = p.locator(".sx-gw:not(.sx-mw):not(.sx-cw)").first();
ok(await k4.locator("details.sx-gw-hand").evaluate((d) => d.open), "grok: Or add it by hand opens");
const lis = await k4.locator(".sx-gw-steps li").allInnerTexts(); console.log("GROK STEPS " + JSON.stringify(lis));
const all = lis.join(" ");
ok(/Add Connectors/.test(all) && /scroll to the bottom/.test(all) && /Custom Connector/.test(all) && /ORKr as the name/.test(all) && /paste/i.test(all) && /Add Connector\b/.test(all), "grok: manual steps say Add Connectors, scroll to the bottom, Custom Connector, name ORKr, paste the URL, Add Connector");
const mc = k4.locator('[data-sx="grok-copy-url"]');
ok(await mc.count() === 1 && (await mc.innerText()).trim() === "Copy URL", "grok: manual steps have their own single Copy URL button");
ok(!/Server URL copied/.test(await k4.innerText()), "grok: manual steps show no Server URL copied before a tap");
await mc.click(); await wait(800);
const k5 = p.locator(".sx-gw:not(.sx-mw):not(.sx-cw)").first();
ok(await k5.locator("details.sx-gw-hand").evaluate((d) => d.open), "grok: manual steps stay open after Copy URL");
ok(/Server URL copied/.test(await k5.innerText()), "grok: Copy URL shows Server URL copied after the tap");
const cp2 = await p.evaluate(() => window.__copies.slice()); ok(eng !== "chromium" || cp2[cp2.length - 1] === "https://orkr.app/mcp", "grok: Copy URL copies the Server URL | " + cp2.join(","));
await k5.scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: OUT + "grok-form-manual-" + TAG + ".png" });
await agents();
await tap('[data-sx="grok-connect"]').catch(() => {}); await wait(600);
const kr = await p.locator(".sx-gw:not(.sx-mw):not(.sx-cw)").first().innerText().catch(() => "");
ok(!/Copied/.test(kr), "grok: reopening the form shows no Copied");
await p.reload({ waitUntil: "load" }); await wait(1200);
ok(!/Copied/.test(await p.evaluate(() => document.body.innerText)), "grok: reload does not bring back Copied");
// Gemini form
await agents();
await tap('[data-sx="gemini-connect"]'); await wait(700);
const g = p.locator(".sx-mw").first();
ok(await g.count() === 1, "gemini: form opens");
const gc = g.locator('[data-sx="gemini-copy-url"]').first(); const gbox = await gc.boundingBox();
const gcls = await gc.evaluate((e) => e.className);
ok(gbox && gbox.height >= 48 && /sx-primary/.test(gcls) && /sx-gw-go/.test(gcls), "gemini: Copy is the same big blue button style | " + (gbox && Math.round(gbox.height)) + " " + gcls);
ok(gbox && box && Math.abs(gbox.height - box.height) <= 1, "gemini: Copy is the same height as Grok's big Copy");
const mo = g.locator("#sx-mw-open");
await g.scrollIntoViewIfNeeded(); await wait(200); await p.screenshot({ path: OUT + "gemini-form-" + TAG + ".png" });
ok(/Copy and open Gemini/.test(await mo.innerText()) && (await mo.getAttribute("href")) === "https://gemini.google.com/customize/connectors" && (await mo.getAttribute("target")) === "_blank", "gemini: main button is Copy and open Gemini and opens Gemini Connectors");
ok(!/Copied/.test(await g.innerText()), "gemini: no Copied before the tap");
const np = ctx.waitForEvent("page", { timeout: 6000 }).catch(() => null);
if (mob) await mo.tap(); else await mo.click();
const gp = await np; await wait(800); if (gp) await gp.close().catch(() => {});
await p.bringToFront();
ok(!!gp, "gemini: one tap opens Gemini Connectors in a new tab");
const g2 = p.locator(".sx-mw").first();
ok(/Copied/.test(await g2.innerText().catch(() => "")), "gemini: Copied shows after the tap");
const cg = await p.evaluate(() => window.__copies.slice()); ok(eng !== "chromium" || cg.includes("https://orkr.app/mcp"), "gemini: the same tap copied https://orkr.app/mcp | " + cg.join(","));
const g2t = await g2.innerText().catch(() => "");
ok(/\+ Custom at the top right, then paste/.test(g2t) && /If it asks for a name, type ORKr/.test(g2t), "gemini: step Tap + Custom and the name note stay");
ok(/Google says custom apps are added on a computer/.test(g2t) && /18 or over and in the US/.test(g2t), "gemini: Google help line shows");
ok(!/email me/i.test(g2t), "gemini: no email me option");
await g2.scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: OUT + "gemini-form-copied-" + TAG + ".png" });
// Agents screen: Claude connection with Can take tasks off
await p.evaluate(() => fetch("/api/plan/pair", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: "{}" }));
const cl = await connectAgent(ctx, BASE, "claude"); ok(cl.got, "Claude connected");
const ags = await p.evaluate(async () => (await (await fetch("/api/plan/touch", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).json()).agents);
const cid = (ags.find((a) => a.agent === "claude") || {}).id;
const st = await p.evaluate((id) => fetch("/api/plan/enable", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ grant: id, on: false }) }).then((r) => r.status), cid);
ok(st === 200, "Claude Can take tasks turned off | " + st);
await agents();
const row = p.locator(".sx-cx-i").filter({ hasText: /Claude/ }).first();
const rt = (await row.innerText().catch(() => "")).replace(/\n+/g, " | ");
ok(/Can take tasks is off for Claude/.test(rt), "agents: Claude off says so plainly | " + rt.slice(0, 240));
const on = row.locator("button.sx-cx-on", { hasText: /^Turn on for Claude/ });
ok(await on.count() === 1, "agents: one-tap Turn on for Claude shows");
await row.scrollIntoViewIfNeeded().catch(() => {}); await wait(200); await p.screenshot({ path: OUT + "agents-claude-off-" + TAG + ".png" });
if (await on.count()) { const q = await on.boundingBox(); await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await wait(1500); }
const ags2 = await p.evaluate(async () => (await (await fetch("/api/plan/touch", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).json()).agents);
ok(ags2.some((a) => a.id === cid && a.enabled === true), "agents: double tap on Turn on turns Can take tasks on once");
ok(await p.locator("button.sx-cx-on").count() === 0, "agents: Turn on goes away once it is on");
const hs = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(hs <= 1, "no sideways scroll | " + hs);
ok(errs.length === 0, "no page errors " + errs.join(" | "));
} catch (e) { ok(false, "exception " + (e && e.stack || e)); }
console.log("RESULT " + TAG + " " + pass + " pass " + fail + " fail");
await b.close(); process.exit(fail ? 1 : 0);
