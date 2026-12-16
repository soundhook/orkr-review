// ORKr listing App Connector -> Approve. LOCAL ONLY. Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/ac-orkr-pair.mjs <chromium|webkit> <phone|1280>
import { createRequire } from "node:module"; import fs from "node:fs"; import crypto from "node:crypto";
import { seedPlanInPage, GOALS } from "./fixtures/busy-shape.mjs";
const pw = createRequire("/node_modules/")("/node_modules/playwright-core");
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const [eng, dev] = process.argv.slice(2); const TAG = eng + "-" + dev; const OUT = "shots-ac-pair/"; fs.mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
const b = eng === "webkit" ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const mob = dev === "phone"; const W = mob ? 390 : +dev;
async function mkctx() {
  const ctx = await b.newContext({ viewport: { width: W, height: mob ? 844 : 900 }, deviceScaleFactor: 2, ...(mob ? { userAgent: UA, hasTouch: true, ...(eng === "chromium" ? { isMobile: true } : {}) } : {}) });
  const api = []; await ctx.route(/.*/, (r) => { const u = r.request().url(); if (u.startsWith(BASE + "/")) { if (/\/api\/plan\/(start|pair)/.test(u)) api.push(u.replace(BASE, "")); return r.continue(); } if (u.startsWith("data:") || u.startsWith("blob:")) return r.continue(); return r.abort(); });
  ctx.on("page", (pg) => { if (ctx.__main && pg !== ctx.__main && !ctx.__auth) pg.close().catch(() => {}); });
  const p = await ctx.newPage(); ctx.__main = p; p.setDefaultTimeout(8000);
  return { ctx, p, api };
}
const tapIn = (p) => async (sel) => { const l = p.locator(sel).first(); if (mob) await l.tap(); else await l.click(); await p.waitForTimeout(550); };
const RED = { grok: "https://grok.com/connectors/callback", claude: "https://claude.ai/api/mcp/auth_callback" };
async function authorize(ctx, kind, approve, shotName) {
  const redirect = RED[kind];
  const reg = await (await fetch(BASE + "/oauth/register", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.7." + Math.floor(Math.random() * 250) + "." + Math.floor(Math.random() * 250) }, body: JSON.stringify({ client_name: kind === "grok" ? "Grok" : "Claude", redirect_uris: [redirect], token_endpoint_auth_method: "none" }) })).json();
  const verifier = crypto.randomBytes(32).toString("base64url"), challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  const q = { response_type: "code", client_id: reg.client_id, redirect_uri: redirect, code_challenge: challenge, code_challenge_method: "S256", state: "s", scope: "orkr.plan", resource: "https://orkr.app/mcp" };
  ctx.__auth = true; const ap = await ctx.newPage(); ctx.__auth = false; let code = null; ap.on("request", (r) => { if (r.url().startsWith(redirect)) code = new URL(r.url()).searchParams.get("code"); });
  await ap.goto(BASE + "/oauth/authorize?" + new URLSearchParams(q), { waitUntil: "load" });
  const h1 = await ap.locator("h1").first().textContent();
  const hasApprove = await ap.locator("button", { hasText: /^Approve$/ }).count();
  if (shotName) await ap.screenshot({ path: OUT + TAG + "-" + shotName + ".png" });
  let goals = null;
  if (approve && hasApprove) {
    await ap.locator("button", { hasText: /^Approve$/ }).click(); await ap.waitForTimeout(900);
    const tok = await (await fetch(BASE + "/oauth/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: reg.client_id, redirect_uri: redirect, code_verifier: verifier }).toString() })).json();
    if (tok.access_token) {
      const H = { Authorization: "Bearer " + tok.access_token, "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
      const rpc = async (id, method, params) => { const t = await (await fetch(BASE + "/mcp", { method: "POST", headers: H, body: JSON.stringify({ jsonrpc: "2.0", id, method, params }) })).text(); const m = t.match(/\{[\s\S]*\}/); return m ? JSON.parse(m[0]) : {}; };
      await rpc(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: kind, version: "1" } });
      const j = await rpc(2, "tools/call", { name: "list_goals", arguments: {} });
      goals = JSON.stringify(j.result || j);
    }
  }
  if (!ap.isClosed()) await ap.close().catch(() => {});
  return { h1: (h1 || "").trim(), hasApprove, goals };
}
async function seed(p) {
  await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForFunction(() => document.documentElement.classList.contains("sx-ready"), null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(800); await p.evaluate(() => window.OrkrSimple.addTask("Plan the week")); await p.waitForTimeout(1500);
  await p.evaluate(seedPlanInPage); await p.evaluate(() => fetch("/api/plan/start", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: "{}" }).then((r) => r.ok)); await p.reload({ waitUntil: "load" }); await p.waitForTimeout(1500);
}
for (const kind of ["grok", "claude"]) {
  // A. Browser with a plan
  const { ctx, p, api } = await mkctx(); const tap = tapIn(p);
  await seed(p);
  const before = await authorize(ctx, kind, false);
  ok(/Start from ORKr/.test(before.h1) && !before.hasApprove, kind + ": control, before App Connector the approve page is closed: " + before.h1);
  api.length = 0;
  await p.goto(BASE + "/builders/orkr/", { waitUntil: "load" }); await p.evaluate(() => { try { sessionStorage.clear(); } catch (e) {} });
  await tap(".hmc-lead"); await tap('[data-hmc-act="pick"][data-a="' + kind + '"]');
  ok(api.includes("/api/plan/pair"), kind + ": picking the agent on ORKr's listing opens the pair window (" + api.join(",") + ")");
  // reload mid-flow, then the big button
  await p.reload({ waitUntil: "load" }); await p.waitForTimeout(400); await tap(".hmc-lead");
  const step = await p.locator(".hmc-stp").first().textContent(); ok(/Step 2 of 4/.test(step), kind + ": reload resumes at " + step);
  api.length = 0; const l = p.locator('[data-hmc-act="go"]').first(); const bb = await l.boundingBox();
  if (mob) { await p.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(90); await p.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); } else await l.dblclick();
  await p.waitForTimeout(900);
  ok(api.filter((u) => u === "/api/plan/pair").length >= 1, kind + ": double tap on the go button opens the pair window (" + api.filter((u) => u === "/api/plan/pair").length + " pair calls)");
  await p.screenshot({ path: OUT + TAG + "-" + kind + "-sheet.png" });
  const after = await authorize(ctx, kind, true, kind + "-approve");
  ok(/Let .* use your ORKr plan/.test(after.h1) && after.hasApprove === 1, kind + ": approve page now shows Approve: " + after.h1);
  ok(!!after.goals && /goals/.test(after.goals) && !/"isError":true|error/i.test(after.goals.slice(0, 200)), kind + ": after Approve, list_goals answers: " + (after.goals || "none").slice(0, 160));
  await ctx.close();
  // B. Browser with no plan: no plan is made, no pair call
  const n = await mkctx(); const tap2 = tapIn(n.p);
  await n.p.goto(BASE + "/builders/orkr/", { waitUntil: "load" }); await tap2(".hmc-lead"); await tap2('[data-hmc-act="pick"][data-a="' + kind + '"]'); ok(await n.p.locator('.hmc-sh a.hmc-big[href="/"]').count() === 1, kind + ": no plan: one big Open ORKr button instead of the add button");
  ok(n.api.length === 0, kind + ": no plan in this browser, so no plan is made and no pair call (" + n.api.length + ")");
  await n.ctx.close();
}
// C. Another listing with a plan: no pair call
{ const { ctx, p, api } = await mkctx(); const tap = tapIn(p);
  await seed(p); api.length = 0;
  await p.goto(BASE + "/builders/google-calendar/", { waitUntil: "load" }); await tap(".hmc-lead"); await tap('[data-hmc-act="pick"][data-a="grok"]'); await tap('[data-hmc-act="go"]');
  ok(api.length === 0, "google-calendar listing makes no plan or pair calls (" + api.length + ")"); await ctx.close(); }
await b.close();
console.log("RESULT " + TAG + " pass=" + pass + " fail=" + fail);
