// App Connector "prove it" test on ORKr's own listing. LOCAL ONLY. Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/ac-prove.mjs <chromium|webkit> <phone|1280|1440> <light|dark>
// Real flow: busy-shape plan in this browser -> /builders/orkr/ Help Me Connect -> agent -> (agent's OAuth arrives as a cross-site
// top-level navigation from localhost, like grok.com sending you to orkr.app) -> Approve -> back to the ORKr tab -> ORKr confirms
// the connection -> the agent really calls list_goals -> ORKr confirms it answered -> Finish. Plus no-plan and different-browser pages.
import { createRequire } from "node:module"; import fs from "node:fs"; import crypto from "node:crypto";
import { seedPlanInPage } from "./fixtures/busy-shape.mjs";
const pw = createRequire("/node_modules/")("/node_modules/playwright-core");
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const OTHER = BASE.replace("127.0.0.1", "localhost"); // a different site, standing in for grok.com / claude.ai
const [eng, dev, sch] = process.argv.slice(2); const TAG = eng + "-" + dev + "-" + sch; const OUT = "shots-prove/"; fs.mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const TESTIP = "10.9." + Math.floor(Math.random() * 250) + "." + Math.floor(Math.random() * 250);
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
const banned = (t) => /[\u2013\u2014]|ready for your OK|Check it|ready to check|\bfirst\b|\bonly\b/i.test(t);
const b = eng === "webkit" ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const mob = dev === "phone"; const W = mob ? 390 : +dev;
async function mkctx() {
  const ctx = await b.newContext({ viewport: { width: W, height: mob ? 844 : 900 }, colorScheme: sch, deviceScaleFactor: 2, ...(mob ? { userAgent: UA, hasTouch: true, ...(eng === "chromium" ? { isMobile: true } : {}) } : {}) });
  await ctx.setExtraHTTPHeaders({ "CF-Connecting-IP": TESTIP }); // each run its own test IP: plan start and register are rate-limited per IP
  const api = []; const errs = [];
  await ctx.route(/.*/, (r) => { const u = r.request().url(); if (u.startsWith(BASE + "/") || u.startsWith(OTHER + "/")) { const m = u.match(/\/api\/plan\/(start|pair|agents)/); if (m) api.push(m[1]); return r.continue(); } if (u.startsWith("data:") || u.startsWith("blob:")) return r.continue(); return r.abort(); });
  await ctx.addInitScript((s) => { try { localStorage.setItem("orkr.theme", s); } catch (e) {} window.__opens = []; const o = window.open; window.open = function (u, n, f) { window.__opens.push(String(u)); return null; }; }, sch);
  const p = await ctx.newPage(); p.setDefaultTimeout(9000); p.on("pageerror", (e) => errs.push(e.message));
  return { ctx, p, api, errs };
}
const tapIn = (p) => async (sel) => { const l = p.locator(sel).first(); if (mob) await l.tap(); else await l.click(); await p.waitForTimeout(550); };
const dblIn = (p) => async (sel) => { const l = p.locator(sel).first(); const bb = await l.boundingBox(); const x = bb.x + bb.width / 2, y = bb.y + bb.height / 2; if (mob) { await p.touchscreen.tap(x, y); await p.waitForTimeout(90); await p.touchscreen.tap(x, y); } else await p.mouse.dblclick(x, y); await p.waitForTimeout(600); };
const st = (p) => p.evaluate(() => ({ sheet: !!document.querySelector(".hmc-sh"), step: (document.querySelector(".hmc-stp") || {}).textContent || "", text: (document.querySelector(".hmc-sh") || {}).innerText || "", opens: window.__opens.slice() }));
const REG = {};
const RED = { grok: "https://grok.com/connectors/callback", claude: "https://claude.ai/api/mcp/auth_callback" };
async function seed(p) {
  await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForFunction(() => document.documentElement.classList.contains("sx-ready"), null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(800); await p.evaluate(() => window.OrkrSimple.addTask("Plan the week")); await p.waitForTimeout(1500);
  await p.evaluate(seedPlanInPage); await p.evaluate(() => fetch("/api/plan/start", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: "{}" }).then((r) => r.ok)); await p.reload({ waitUntil: "load" }); await p.waitForTimeout(1500);
}
// The agent's side. The approve page is reached the way it is in real life: a top-level navigation from another site.
async function agentAuth(ctx, kind, shotName) {
  const redirect = RED[kind];
  const reg = REG[kind] || (REG[kind] = await (await fetch(BASE + "/oauth/register", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": TESTIP }, body: JSON.stringify({ client_name: kind === "grok" ? "Grok" : "Claude", redirect_uris: [redirect], token_endpoint_auth_method: "none" }) })).json());
  const verifier = crypto.randomBytes(32).toString("base64url"), challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  const q = { response_type: "code", client_id: reg.client_id, redirect_uri: redirect, code_challenge: challenge, code_challenge_method: "S256", state: "s", scope: "orkr.plan", resource: "https://orkr.app/mcp" };
  ctx.__auth = true; const ap = await ctx.newPage(); ctx.__auth = false; let code = null; ap.on("request", (r) => { if (r.url().startsWith(redirect)) code = new URL(r.url()).searchParams.get("code"); });
  await ap.goto(OTHER + "/robots.txt", { waitUntil: "load" }).catch(() => {});
  const url = BASE + "/oauth/authorize?" + new URLSearchParams(q);
  await Promise.all([ap.waitForNavigation({ waitUntil: "load" }).catch(() => {}), ap.evaluate((u) => { const a = document.createElement("a"); a.href = u; a.textContent = "go"; document.body.appendChild(a); a.click(); }, url)]);
  const h1 = ((await ap.locator("h1").first().textContent().catch(() => "")) || "").trim();
  const info = await ap.evaluate(() => ({ big: [...document.querySelectorAll("a.pri.big")].map((a) => a.textContent + "|" + a.getAttribute("href")), approve: [...document.querySelectorAll("button")].filter((x) => /^Approve$/.test(x.textContent.trim())).length, text: document.body.innerText }));
  if (shotName) await ap.screenshot({ path: OUT + TAG + "-" + shotName + ".png" });
  const out = { h1, ...info, mcp: null };
  if (info.approve) {
    await ap.locator("button", { hasText: /^Approve$/ }).click(); await ap.waitForTimeout(900);
    const tok = await (await fetch(BASE + "/oauth/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: reg.client_id, redirect_uri: redirect, code_verifier: verifier }).toString() })).json();
    if (tok.access_token) {
      const H = { Authorization: "Bearer " + tok.access_token, "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
      let id = 1; const rpc = async (method, params) => { const t = await (await fetch(BASE + "/mcp", { method: "POST", headers: H, body: JSON.stringify({ jsonrpc: "2.0", id: id++, method, params }) })).text(); const m = t.match(/\{[\s\S]*\}/); return m ? JSON.parse(m[0]) : {}; };
      out.mcp = rpc;
    }
  }
  if (!ap.isClosed()) await ap.close().catch(() => {});
  return out;
}
for (const kind of ["grok", "claude"]) {
  const { ctx, p, api, errs } = await mkctx(); const tap = tapIn(p), dbl = dblIn(p);
  ctx.on("page", (pg) => { if (pg !== p && !ctx.__auth) pg.close().catch(() => {}); });
  await seed(p);
  const ctl = await agentAuth(ctx, kind, null);
  ok(/Start from ORKr/.test(ctl.h1) && !ctl.approve, kind + ": control, without Help Me Connect the approve page stays closed: " + ctl.h1);
  ok(ctl.big.length === 1 && /Open ORKr\|\/$/.test(ctl.big[0]), kind + ": the closed page has one big Open ORKr button");
  if (kind === "grok") { const c2 = await agentAuth(ctx, kind, "page-closed"); }
  await p.goto(BASE + "/builders/orkr/", { waitUntil: "load" }); await p.evaluate(() => { try { sessionStorage.clear(); } catch (e) {} });
  await tap(".hmc-lead"); let s = await st(p); ok(/Step 1 of 4/.test(s.step), kind + ": sheet opens at Step 1"); if (kind === "grok") await p.screenshot({ path: OUT + TAG + "-s1-pick.png" });
  await dbl('.hmc-agb[data-a="' + kind + '"]'); s = await st(p);
  ok(/Step 2 of 4/.test(s.step) && s.opens.length === 0, kind + ": double tap on the agent lands on Step 2, nothing opened");
  ok(api.includes("pair"), kind + ": picking the agent opened ORKr's Approve window");
  ok(!banned(s.text), kind + ": add step copy is clean");
  if (kind === "grok") { ok(/Add Connectors, scroll to the bottom, then (tap|click) Custom Connector/.test(s.text) && !/New Connector/.test(s.text), "grok: steps lead with the Grok Bot app path"); await p.screenshot({ path: OUT + TAG + "-s2-add.png" }); }
  await p.reload({ waitUntil: "load" }); await p.waitForTimeout(400); await tap(".hmc-lead"); s = await st(p); ok(/Step 2 of 4/.test(s.step), kind + ": reload mid-step resumes at Step 2");
  await dbl('[data-hmc-act="go"]'); s = await st(p);
  if (kind === "grok") ok(s.opens.length === 0, "grok: double tap on the big button opens no tab (copies only)"); else ok(s.opens.length === 1, kind + ": double tap on the big button opens one tab: " + s.opens.join(" | "));
  if (kind === "grok") await p.screenshot({ path: OUT + TAG + "-s2-opened.png" });
  // the agent's OAuth comes in from another site, Approve, then the person comes back to the ORKr tab
  const au = await agentAuth(ctx, kind, kind === "grok" ? "s2b-approve" : null);
  ok(/Let .* use your ORKr plan/.test(au.h1) && au.approve === 1, kind + ": cross-site arrival shows Approve (plan cookie sent): " + au.h1);
  ok(!!au.mcp, kind + ": Approve gave the agent a token");
  await p.bringToFront(); await p.evaluate(() => window.dispatchEvent(new Event("focus"))); await p.waitForTimeout(1500); s = await st(p);
  if (process.env.DBG) console.log("DBG", JSON.stringify(await p.evaluate(async () => ({ ss: sessionStorage.getItem("orkr.appconnector.flow.orkr"), ag: await (await fetch("/api/plan/agents", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: "{}" })).text() }))).slice(0, 900));
  ok(new RegExp("ORKr sees " + (kind === "grok" ? "Grok" : "Claude") + " connected").test(s.text), kind + ": back in ORKr, the sheet shows ORKr sees it connected");
  if (kind === "grok") await p.screenshot({ path: OUT + TAG + "-s2c-seen.png" });
  await dbl('[data-hmc-act="next"]'); s = await st(p); ok(/Step 3 of 4/.test(s.step) && !/It worked|Finish/.test(s.text), kind + ": double tap on I added it lands on Step 3, no success yet");
  if (process.env.DBG) console.log("DBG2", s.step, JSON.stringify(s.text.slice(0, 300)));
  await tap('[data-hmc-act="copyq"]'); s = await st(p);
  ok(/Waiting for/.test(s.text) && /Check again/.test(s.text) && !/It worked|Finish/.test(s.text), kind + ": before the agent asks, no success is shown (Check again)");
  if (kind === "grok") await p.screenshot({ path: OUT + TAG + "-s3-waiting.png" });
  await tap('[data-hmc-act="check"]'); await p.waitForTimeout(800); s = await st(p); ok(/Check again/.test(s.text) && !/Finish/.test(s.text), kind + ": Check again with nothing new stays waiting");
  // the agent really asks ORKr
  if (au.mcp) { await au.mcp("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: kind, version: "1" } }); const g = await au.mcp("tools/call", { name: "list_goals", arguments: {} }); ok(!!(g && g.result), kind + ": the agent's list_goals call answered"); }
  await p.waitForTimeout(6000); s = await st(p);
  ok(/read your ORKr plan\. It works\./.test(s.text) && /Finish/.test(s.text), kind + ": ORKr confirmed it by itself within 6 s: It works + Finish");
  if (kind === "grok") await p.screenshot({ path: OUT + TAG + "-s3b-confirmed.png" });
  await p.reload({ waitUntil: "load" }); await p.waitForTimeout(400); await tap(".hmc-lead"); s = await st(p); ok(/It works/.test(s.text), kind + ": reload keeps the confirmed state");
  await dbl('[data-hmc-act="worked"]'); s = await st(p); ok(/Step 4 of 4/.test(s.step) && /ORKr is connected to/.test(s.text), kind + ": Finish goes to Done");
  if (kind === "grok") await p.screenshot({ path: OUT + TAG + "-s4-done.png" });
  ok(errs.length === 0, kind + ": no page errors " + errs.slice(0, 2).join(" | "));
  await ctx.close();
}
// No plan in this browser: the ORKr listing says so with one big button; the approve page from another browser too
{ const { ctx, p, api } = await mkctx(); const tap = tapIn(p);
  await p.goto(BASE + "/builders/orkr/", { waitUntil: "load" }); await tap(".hmc-lead"); await tap('.hmc-agb[data-a="grok"]'); const s = await st(p);
  const bigs = await p.$$eval(".hmc-sh .hmc-big", (x) => x.map((e) => e.textContent.trim() + "|" + (e.getAttribute("href") || "")));
  ok(bigs.length === 1 && bigs[0] === "Open ORKr|/" && /don't have one here yet/.test(s.text), "no plan: the add step shows one big Open ORKr button and says why");
  ok(!api.includes("start") && !api.includes("pair") && s.opens.length === 0, "no plan: no plan made, no Approve window, nothing opened");
  ok(!banned(s.text), "no plan: copy is clean");
  await p.screenshot({ path: OUT + TAG + "-noplan-add.png" });
  const au = await agentAuth(ctx, "grok", "page-noplan");
  ok(/Open ORKr to connect/.test(au.h1) && au.big.length === 1 && /Open ORKr\|\/$/.test(au.big[0]) && !au.approve, "different browser: approve page says Open ORKr with one big button: " + au.h1);
  ok(!banned(au.text.replace(/Nothing was shared\./, "")), "different browser page copy is clean");
  await ctx.close(); }
// Gemini steps on this device
{ const { ctx, p } = await mkctx(); const tap = tapIn(p);
  await p.goto(BASE + "/builders/google-calendar/", { waitUntil: "load" }); await tap(".hmc-lead"); let s = await st(p);
  ok(!/computer/.test(s.text), "gemini: pick row no longer says it needs a computer");
  await tap('.hmc-agb[data-a="gemini"]'); s = await st(p);
  ok(/\+ Custom at the top right, next to Search\./.test(s.text) && /Paste the link\. If it asks for a name/.test(s.text) && !/custom app|Connected Apps|Personal Intelligence/.test(s.text), "gemini: steps follow the owner's real Gemini Connectors page");
  await tap('[data-hmc-act="go"]'); s = await st(p); ok(s.opens[0] === "https://gemini.google.com/customize/connectors", "gemini: opens gemini.google.com/customize/connectors");
  await p.screenshot({ path: OUT + TAG + "-gemini-add.png" });
  await ctx.close(); }
await b.close();
console.log("RESULT " + TAG + " pass=" + pass + " fail=" + fail);
