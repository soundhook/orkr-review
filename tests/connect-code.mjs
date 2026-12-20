// Approve in ORKr (Dec 17): a sign-in opened in a browser without the plan waits on a code; the person approves in ORKr.
// Runs the worker in-process with fake keys. Never touches orkr.app. Usage: node tests/connect-code.mjs
import crypto from "node:crypto";
import { handleRequest } from "../src/worker.js";
const BASE = "http://127.0.0.1:8999";
const env = { APP_KEY: "qc-fake-app-key-connect", MCP_TOKEN: "qc-fake-mcp-token-connect", ASSETS: { fetch: async () => new Response("nf", { status: 404 }) } };
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
const call = (path, init = {}) => handleRequest(new Request(BASE + path, { redirect: "manual", ...init }), env, { waitUntil() {} });
const RED = "https://claude.ai/api/mcp/auth_callback";
const jpost = (path, body, cookie) => call(path, { method: "POST", headers: { "Content-Type": "application/json", Origin: BASE, ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) });

async function newPlan() {
  const r = await jpost("/api/plan/start", {}); const sc = r.headers.getSetCookie().find((c) => c.startsWith("__Host-orkr_plan="));
  return sc.split(";")[0];
}
async function startSignIn(cookie) {
  const reg = await (await call("/oauth/register", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.9." + Math.floor(Math.random() * 250) + ".1" }, body: JSON.stringify({ client_name: "Claude", redirect_uris: [RED], token_endpoint_auth_method: "none" }) })).json();
  const verifier = crypto.randomBytes(32).toString("base64url"), challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  const q = { response_type: "code", client_id: reg.client_id, redirect_uri: RED, code_challenge: challenge, code_challenge_method: "S256", state: "st1", scope: "orkr.plan", resource: "https://orkr.app/mcp" };
  const res = await call("/oauth/authorize?" + new URLSearchParams(q), { headers: cookie ? { Cookie: cookie } : {} });
  const html = await res.text();
  const code = (/<p class="code"[^>]*>([A-Z0-9-]+)<\/p>/.exec(html) || [])[1];
  const r = (/,r="([^"]+)"/.exec(html) || [])[1], w = (/,w="([^"]+)"/.exec(html) || [])[1];
  return { reg, verifier, html, code, r, w, csp: res.headers.get("Content-Security-Policy") || "" };
}
const wait = async (s) => (await jpost("/oauth/wait", { r: s.r, w: s.w })).json();

// 1. Claude's sign-in window has no plan: it waits on a code. The person approves in ORKr in another browser.
const A = await newPlan();
const s = await startSignIn(null);
ok(/Approve Claude in ORKr/.test(s.html) && s.code && s.r && s.w, "no plan in the sign-in window: the waiting page shows a code (" + s.code + ")");
ok(!/decision" value="approve"/.test(s.html), "the waiting page has no Approve button of its own");
ok(/connect-src 'self'/.test(s.csp), "the waiting page may ask ORKr for news (connect-src 'self')");
ok((await wait(s)).state === "pending", "before approving, the window keeps waiting");
const look = await (await jpost("/api/plan/connect", { code: s.code.toLowerCase(), act: "look" }, A)).json();
ok(look.ok && look.name === "Claude" && look.host === "claude.ai", "ORKr shows who asks, from a lower-case code with a dash: " + JSON.stringify(look));
ok((await wait(s)).state === "pending", "looking does not approve");
const ap = await (await jpost("/api/plan/connect", { code: s.code, act: "approve" }, A)).json();
ok(ap.ok && ap.act === "approve", "Approve in ORKr works");
const go = await wait(s);
ok(go.go && go.go.startsWith(RED + "?") && go.approved, "the waiting window gets sent back to Claude");
const back = new URL(go.go); const code = back.searchParams.get("code");
ok(back.searchParams.get("state") === "st1" && back.searchParams.get("iss") === "https://orkr.app", "state and iss come back unchanged");
const tok = await (await call("/oauth/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: s.reg.client_id, redirect_uri: RED, code_verifier: s.verifier }).toString() })).json();
ok(!!tok.access_token && !!tok.refresh_token, "Claude swaps the code for tokens");
const H = { Authorization: "Bearer " + tok.access_token, "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
const rpc = async (id, method, params) => { const t = await (await call("/mcp", { method: "POST", headers: H, body: JSON.stringify({ jsonrpc: "2.0", id, method, params }) })).text(); const m = t.match(/\{[\s\S]*\}/); return m ? JSON.parse(m[0]) : {}; };
await rpc(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude", version: "1" } });
const lg = await rpc(2, "tools/call", { name: "list_goals", arguments: {} });
ok(lg.result && !lg.result.isError, "Claude can now use the plan (list_goals)");
// Directory review (Dec 18): the wording describes the tools and never tells Claude how to act.
const BOSSY = /\b(Never ask|Do not ask|word for word|Use only when|follow (its|set_up)|Call no other)/i;
const init = await rpc(10, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude", version: "1" } });
ok(init.result && init.result.instructions && !BOSSY.test(init.result.instructions), "directory: server instructions describe, not direct");
const tl = await rpc(11, "tools/list", {}); const tls = (tl.result && tl.result.tools) || [];
ok(tls.length === 6 && tls.every((t) => t.title && t.annotations && typeof t.annotations.readOnlyHint === "boolean" && !BOSSY.test(t.description)), "directory: six tools, each with a title and hints, no orders in descriptions");
ok(!(lg.result.structuredContent || {}).orkr_wake, "directory: Claude's list_goals carries no self-setup offer");
const su = await rpc(12, "tools/call", { name: "set_up_instant_start", arguments: {} }); const sc = (su.result && su.result.structuredContent) || {};
ok(sc.name === "ORKr tasks" && /You are my ORKr agent/.test(sc.prompt || "") && !BOSSY.test(sc.next || ""), "set_up_instant_start still hands back the scheduled task's name and instructions");
const ag = await (await jpost("/api/plan/agents", {}, A)).json();
ok((ag.agents || []).some((x) => x.agent === "claude" && x.live && x.enabled), "Claude shows in My Agents, connected, Can take tasks On");
ok((await wait(s)).state === "expired", "the window gets the answer only once");
ok((await jpost("/api/plan/connect", { code: s.code, act: "approve" }, A)).status === 404, "a used code does not work again");

// 2. Deny sends the window back to Claude with access_denied.
const s2 = await startSignIn(null);
await jpost("/api/plan/connect", { code: s2.code, act: "deny" }, A);
const g2 = await wait(s2);
ok(g2.go && new URL(g2.go).searchParams.get("error") === "access_denied" && !g2.approved, "Deny in ORKr sends Claude a no");

// 3. This browser has the plan, even without tapping Connect in ORKr first: one-tap Approve directly (no 10-minute pairing gate).
const s3 = await startSignIn(A);
ok(/Let Claude use your ORKr plan/.test(s3.html) && /value="approve"/.test(s3.html), "plan here, no Connect tap first: one-tap Approve page directly");
// And a cookie-less window still generates a code for section 5 checks below.
const s3code = await startSignIn(null);

// 4. Plan here and Connect tapped in ORKr: the old one-tap Approve page stays.
await jpost("/api/plan/pair", {}, A);
const s4 = await startSignIn(A);
ok(/Let Claude use your ORKr plan/.test(s4.html) && /value="approve"/.test(s4.html), "Connect tapped in ORKr first: the one-tap Approve page is unchanged");

// 5. Wrong secret, bad codes, no plan, other origin.
ok((await wait({ r: s3code.r, w: "x".repeat(32) })).state === "expired", "the wrong window secret learns nothing");
ok((await jpost("/api/plan/connect", { code: "ZZZ-ZZZ", act: "look" }, A)).status === 404, "an unknown code is refused");
ok((await jpost("/api/plan/connect", { code: "12", act: "look" }, A)).status === 400, "a malformed code is refused");
ok((await jpost("/api/plan/connect", { code: s3code.code, act: "approve" }, null)).status === 401, "no plan cookie: cannot approve");
ok((await call("/api/plan/connect", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://evil.example", Cookie: A }, body: JSON.stringify({ code: s3code.code, act: "approve" }) })).status === 403, "another site cannot approve");
ok((await call("/oauth/wait", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://evil.example" }, body: JSON.stringify({ r: s3code.r, w: s3code.w }) })).status === 403, "another site cannot read the waiting window's answer");

console.log(`\nRESULT ${fail ? "FAIL" : "PASS"} ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
