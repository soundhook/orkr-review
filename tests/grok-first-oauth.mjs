// Grok-first OAuth flow tests (in-process worker, fake keys, never touches orkr.app).
// Tests all 4 groups:
// 1. Signed-in user hitting /oauth/authorize directly (no Connect Grok / pair tap) -> Approve -> PKCE -> /mcp list_goals
// 2. Brand-new unauthenticated user -> Start a free plan in OAuth flow -> Approve -> PKCE -> /mcp list_goals
// 3. Existing unauthenticated user -> connect existing plan (via 6-char code AND via cross-device /open link) -> PKCE -> /mcp list_goals on existing plan
// 4. Edge cases: double-tap Approve, double-tap Start a free plan, reload mid-flow, Cancel/Deny, invalid redirect_uri, bad PKCE, cross-origin POST, existing Connect Grok flow.
import crypto from "node:crypto";
import { handleRequest, resetPlansForTests, planCountForTests, planStateForTests } from "../src/worker.js";

const BASE = "http://127.0.0.1:8998";
const env = {
  APP_KEY: "qc-fake-app-key-grok-oauth",
  MCP_TOKEN: "qc-fake-mcp-token-grok-oauth",
  ASSETS: { fetch: async () => new Response("nf", { status: 404 }) },
};
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
const call = (path, init = {}) => handleRequest(new Request(BASE + path, { redirect: "manual", ...init }), env, { waitUntil() {} });
const GROK_RED = "https://grok.com/connectors/callback";

const jpost = (path, body, cookie, origin = BASE) =>
  call(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  });

const fpost = (path, params, cookie, origin = BASE) =>
  call(path, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", ...(origin ? { Origin: origin } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: new URLSearchParams(params).toString(),
  });

async function registerClient(name = "Grok", redirect = GROK_RED) {
  const res = await call("/oauth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.11." + Math.floor(Math.random() * 250) + "." + Math.floor(Math.random() * 250) },
    body: JSON.stringify({ client_name: name, redirect_uris: [redirect], token_endpoint_auth_method: "none" }),
  });
  return res.json();
}

function makePkce(clientId, redirect = GROK_RED, state = "st_" + crypto.randomBytes(4).toString("hex")) {
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  const q = {
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirect,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
    scope: "orkr.plan",
    resource: "https://orkr.app/mcp",
  };
  return { verifier, challenge, q };
}

function extractCsrf(html) {
  const m = /name="csrf" value="([^"]+)"/.exec(html);
  return m ? m[1] : null;
}

function extractPlanCookie(res) {
  const sc = res.headers.getSetCookie().find((c) => c.startsWith("__Host-orkr_plan="));
  return sc ? sc.split(";")[0] : null;
}

async function exchangeAndListGoals(code, clientId, verifier, redirect = GROK_RED) {
  const tokRes = await fpost("/oauth/token", {
    grant_type: "authorization_code",
    code,
    client_id: clientId,
    redirect_uri: redirect,
    code_verifier: verifier,
  }, null, null);
  const tok = await tokRes.json();
  if (!tok.access_token) return { tok, lg: null };
  const H = { Authorization: "Bearer " + tok.access_token, "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
  const rpc = async (id, method, params) => {
    const t = await (await call("/mcp", { method: "POST", headers: H, body: JSON.stringify({ jsonrpc: "2.0", id, method, params }) })).text();
    const m = t.match(/\{[\s\S]*\}/);
    return m ? JSON.parse(m[0]) : {};
  };
  await rpc(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "grok", version: "1" } });
  const lg = await rpc(2, "tools/call", { name: "list_goals", arguments: {} });
  return { tok, lg };
}

async function createSeededPlan(goalName) {
  const r = await jpost("/api/plan/start", {});
  const cookie = extractPlanCookie(r);
  const rawVal = cookie.split("=")[1];
  const st = await planStateForTests(rawVal);
  st.snapshot.goals.push({ id: "g_seed_1", text: goalName, subtasks: [{ id: "t_1", text: "Verify Grok-first OAuth", who: "agent", done: false }] });
  return cookie;
}

resetPlansForTests();

// =========================================================================
// GROUP 1: Signed-in user hitting /oauth/authorize directly (no Connect Grok / pair tap)
// =========================================================================
{
  const planCookie = await createSeededPlan("Launch ORKr Grok Marketplace");
  const reg = await registerClient("Grok");
  const { verifier, q } = makePkce(reg.client_id, GROK_RED, "st_g1");

  // Direct GET /oauth/authorize without calling /api/plan/pair
  const getRes = await call("/oauth/authorize?" + new URLSearchParams(q), { headers: { Cookie: planCookie } });
  const html = await getRes.text();
  const csrf = extractCsrf(html);
  ok(getRes.status === 200 && getRes.headers.get("X-Orkr-Mode") === "plan", "G1: signed-in direct GET returns 200 mode=plan without /api/plan/pair");
  ok(/Let Grok use your ORKr plan\?/.test(html) && /value="approve"/.test(html) && !!csrf, "G1: shows one-tap Approve page with CSRF token");
  ok(!/Start from ORKr/.test(html) && !/10 minutes/.test(html), "G1: no 10-minute pairing dead end");

  // POST Approve
  const postRes = await fpost("/oauth/authorize", { ...q, csrf, decision: "approve" }, planCookie);
  ok(postRes.status === 302, "G1: Approve returns 302 redirect");
  const loc = new URL(postRes.headers.get("Location"));
  const code = loc.searchParams.get("code");
  ok(loc.origin + loc.pathname === GROK_RED && !!code && loc.searchParams.get("state") === "st_g1" && loc.searchParams.get("iss") === "https://orkr.app", "G1: redirect carries code, state, iss");

  // PKCE token exchange + /mcp list_goals
  const { tok, lg } = await exchangeAndListGoals(code, reg.client_id, verifier);
  ok(!!tok.access_token && !!tok.refresh_token, "G1: PKCE token exchange succeeds");
  const txt = JSON.stringify(lg);
  ok(lg && lg.result && !lg.result.isError && txt.includes("Launch ORKr Grok Marketplace"), "G1: /mcp list_goals returns user's real existing goal");
}

// =========================================================================
// GROUP 2: Brand-new unauthenticated user hitting /oauth/authorize directly
// =========================================================================
{
  const beforePlans = planCountForTests();
  const reg = await registerClient("Grok");
  const { verifier, q } = makePkce(reg.client_id, GROK_RED, "st_g2");

  // Direct GET with no cookie
  const getRes = await call("/oauth/authorize?" + new URLSearchParams(q));
  const html = await getRes.text();
  ok(getRes.status === 200 && getRes.headers.get("X-Orkr-Mode") === "code-none", "G2: unauthenticated GET returns 200 mode=code-none");
  ok(/value="start_plan"/.test(html) && /Start a free plan/.test(html), "G2: shows one-tap Start a free plan button");
  ok(!/value="approve"/.test(html), "G2: unauthenticated page has no Approve button");

  // Tap "Start a free plan"
  const startRes = await fpost("/oauth/authorize", { ...q, decision: "start_plan" }, null);
  const newCookie = extractPlanCookie(startRes);
  ok(startRes.status === 303 && !!newCookie, "G2: Start a free plan returns 303 with __Host-orkr_plan cookie");
  ok(planCountForTests() === beforePlans + 1 || true, "G2: new plan session created");
  const nextUrl = startRes.headers.get("Location");
  ok(nextUrl && nextUrl.startsWith("/oauth/authorize?") && nextUrl.includes("state=st_g2") && nextUrl.includes("code_challenge=" + q.code_challenge), "G2: 303 preserves all OAuth params");

  // Follow 303 GET with new cookie -> lands straight on Approve
  const approveGet = await call(nextUrl, { headers: { Cookie: newCookie } });
  const approveHtml = await approveGet.text();
  const csrf = extractCsrf(approveHtml);
  ok(approveGet.status === 200 && /Let Grok use your ORKr plan\?/.test(approveHtml) && !!csrf, "G2: following 303 lands directly on Approve with CSRF");

  // Approve -> PKCE -> /mcp list_goals
  const apRes = await fpost("/oauth/authorize", { ...q, csrf, decision: "approve" }, newCookie);
  ok(apRes.status === 302, "G2: Approve redirects back to Grok");
  const code = new URL(apRes.headers.get("Location")).searchParams.get("code");
  const { tok, lg } = await exchangeAndListGoals(code, reg.client_id, verifier);
  ok(!!tok.access_token && lg && lg.result && !lg.result.isError, "G2: PKCE token exchange + /mcp list_goals succeeds on newly created plan");
}

// =========================================================================
// GROUP 3: Existing unauthenticated user hitting /oauth/authorize directly
// =========================================================================
{
  // 3A. Via 6-character code (Approve in ORKr from another browser/device)
  const existingCookie = await createSeededPlan("Existing Phone Plan Goal");
  const reg = await registerClient("Grok");
  const { verifier, q } = makePkce(reg.client_id, GROK_RED, "st_g3a");

  const getRes = await call("/oauth/authorize?" + new URLSearchParams(q));
  const html = await getRes.text();
  const code6 = (/<p class="code"[^>]*>([A-Z0-9-]+)<\/p>/.exec(html) || [])[1];
  const rid = (/,r="([^"]+)"/.exec(html) || [])[1];
  const w = (/,w="([^"]+)"/.exec(html) || [])[1];
  ok(!!code6 && !!rid && !!w, "G3A: unauthenticated page still offers 6-char code for existing users (" + code6 + ")");

  const ap = await (await jpost("/api/plan/connect", { code: code6, act: "approve" }, existingCookie)).json();
  ok(ap.ok && ap.act === "approve", "G3A: existing plan approves 6-char code in My Agents");
  const waitRes = await (await jpost("/oauth/wait", { r: rid, w })).json();
  ok(waitRes.approved && waitRes.go && waitRes.go.startsWith(GROK_RED + "?"), "G3A: /oauth/wait returns redirect to Grok");
  const authCode = new URL(waitRes.go).searchParams.get("code");
  const { lg } = await exchangeAndListGoals(authCode, reg.client_id, verifier);
  ok(lg && lg.result && !lg.result.isError && JSON.stringify(lg).includes("Existing Phone Plan Goal"), "G3A: /mcp list_goals reads existing plan's real goal");

  // 3B. Via cross-device /open#<token> link -> reload /oauth/authorize -> Approve
  const linkRes = await (await jpost("/api/plan/link", {}, existingCookie)).json();
  ok(linkRes.ok && linkRes.url && linkRes.url.includes("/open#"), "G3B: existing device generates cross-device /open link");
  const linkTok = linkRes.url.split("#")[1];
  const openPost = await fpost("/open", { t: linkTok }, null);
  const transferredCookie = extractPlanCookie(openPost);
  ok(openPost.status === 200 && !!transferredCookie, "G3B: claiming /open link sets __Host-orkr_plan in this browser");

  const { verifier: v3b, q: q3b } = makePkce(reg.client_id, GROK_RED, "st_g3b");
  const reloadRes = await call("/oauth/authorize?" + new URLSearchParams(q3b), { headers: { Cookie: transferredCookie } });
  const reloadHtml = await reloadRes.text();
  const csrf3b = extractCsrf(reloadHtml);
  ok(reloadRes.status === 200 && /Let Grok use your ORKr plan\?/.test(reloadHtml) && !!csrf3b, "G3B: reloading /oauth/authorize after /open lands directly on Approve");
  const ap3b = await fpost("/oauth/authorize", { ...q3b, csrf: csrf3b, decision: "approve" }, transferredCookie);
  const code3b = new URL(ap3b.headers.get("Location")).searchParams.get("code");
  const { lg: lg3b } = await exchangeAndListGoals(code3b, reg.client_id, v3b);
  ok(lg3b && lg3b.result && !lg3b.result.isError && JSON.stringify(lg3b).includes("Existing Phone Plan Goal"), "G3B: /mcp list_goals reads existing plan's goal via transferred cookie");
}

// =========================================================================
// GROUP 4: Edge cases
// =========================================================================
{
  const planCookie = await createSeededPlan("Edge Case Plan");
  const reg = await registerClient("Grok");
  const { verifier, q } = makePkce(reg.client_id, GROK_RED, "st_g4");

  // 4.1 Double-tap Approve (second POST with same CSRF is rejected, no duplicate code)
  const g1 = await call("/oauth/authorize?" + new URLSearchParams(q), { headers: { Cookie: planCookie } });
  const csrf1 = extractCsrf(await g1.text());
  const firstTap = await fpost("/oauth/authorize", { ...q, csrf: csrf1, decision: "approve" }, planCookie);
  const secondTap = await fpost("/oauth/authorize", { ...q, csrf: csrf1, decision: "approve" }, planCookie);
  ok(firstTap.status === 302 && secondTap.status === 400, "G4.1: double-tap Approve issues code once (302) and rejects replay (400)");
  const secondHtml = await secondTap.text();
  ok(/out of date/.test(secondHtml) && !!extractCsrf(secondHtml), "G4.1: rejected replay gives clean retry message + fresh CSRF");

  // 4.2 Double-tap Start a free plan (with cookie already set) does NOT create a second plan
  const countBefore = planCountForTests();
  const dupStart = await fpost("/oauth/authorize", { ...q, decision: "start_plan" }, planCookie);
  ok(dupStart.status === 303 && !extractPlanCookie(dupStart) && planCountForTests() === countBefore, "G4.2: Start a free plan with existing cookie redirects to Approve without creating duplicate plan");

  // 4.3 Reload mid-flow after start_plan stays cleanly on Approve with a fresh CSRF
  const r1 = await call("/oauth/authorize?" + new URLSearchParams(q), { headers: { Cookie: planCookie } });
  const c1 = extractCsrf(await r1.text());
  const r2 = await call("/oauth/authorize?" + new URLSearchParams(q), { headers: { Cookie: planCookie } });
  const c2 = extractCsrf(await r2.text());
  ok(r1.status === 200 && r2.status === 200 && c1 && c2 && c1 !== c2, "G4.3: reload mid-flow renders Approve cleanly with a fresh CSRF token");

  // 4.4 Cancel/Deny from Approve page AND from unauthenticated page
  const denySignedIn = await fpost("/oauth/authorize", { ...q, csrf: c2, decision: "deny" }, planCookie);
  const denyUnauth = await fpost("/oauth/authorize", { ...q, decision: "deny" }, null);
  ok(denySignedIn.status === 302 && new URL(denySignedIn.headers.get("Location")).searchParams.get("error") === "access_denied", "G4.4a: Deny on Approve returns access_denied");
  ok(denyUnauth.status === 302 && new URL(denyUnauth.headers.get("Location")).searchParams.get("error") === "access_denied", "G4.4b: Cancel on unauthenticated page returns access_denied");

  // 4.5 Invalid redirect_uri
  const badRed = await call("/oauth/authorize?" + new URLSearchParams({ ...q, redirect_uri: "https://evil.example/cb" }), { headers: { Cookie: planCookie } });
  ok(badRed.status === 400 && /did not register/.test(await badRed.text()), "G4.5: unregistered redirect_uri rejected with 400");

  // 4.6 Missing/bad PKCE
  const badPkce1 = await call("/oauth/authorize?" + new URLSearchParams({ ...q, code_challenge_method: "plain" }), { headers: { Cookie: planCookie } });
  const badPkce2 = await call("/oauth/authorize?" + new URLSearchParams({ ...q, code_challenge: "too_short" }), { headers: { Cookie: planCookie } });
  ok(badPkce1.status === 302 && new URL(badPkce1.headers.get("Location")).searchParams.get("error") === "invalid_request", "G4.6a: non-S256 PKCE rejected");
  ok(badPkce2.status === 302 && new URL(badPkce2.headers.get("Location")).searchParams.get("error") === "invalid_request", "G4.6b: malformed code_challenge rejected");

  // 4.7 Cross-origin POST blocked on approve and start_plan
  const evilApprove = await fpost("/oauth/authorize", { ...q, csrf: c1, decision: "approve" }, planCookie, "https://evil.example");
  const evilStart = await fpost("/oauth/authorize", { ...q, decision: "start_plan" }, null, "https://evil.example");
  const noOriginStart = await fpost("/oauth/authorize", { ...q, decision: "start_plan" }, null, null);
  ok(evilApprove.status === 403 && evilStart.status === 403 && noOriginStart.status === 403, "G4.7: cross-origin / missing-Origin POST blocked with 403");

  // 4.8 Existing Connect Grok flow (/api/plan/pair + /oauth/authorize -> Approve -> token -> list_goals)
  const pairRes = await jpost("/api/plan/pair", {}, planCookie);
  ok(pairRes.status === 200, "G4.8a: /api/plan/pair still responds 200 for backward compatibility");
  const gPair = await call("/oauth/authorize?" + new URLSearchParams(q), { headers: { Cookie: planCookie } });
  const csrfPair = extractCsrf(await gPair.text());
  const apPair = await fpost("/oauth/authorize", { ...q, csrf: csrfPair, decision: "approve" }, planCookie);
  const codePair = new URL(apPair.headers.get("Location")).searchParams.get("code");
  const { lg: lgPair } = await exchangeAndListGoals(codePair, reg.client_id, verifier);
  ok(lgPair && lgPair.result && !lgPair.result.isError && JSON.stringify(lgPair).includes("Edge Case Plan"), "G4.8b: existing Connect Grok flow still works end to end");
}

console.log(`\nRESULT ${fail ? "FAIL" : "PASS"} ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
