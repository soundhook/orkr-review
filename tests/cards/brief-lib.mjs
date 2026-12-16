
// Shared helpers for the handoff brief tests. LOCAL ONLY (127.0.0.1), fake keys, no live requests.
import crypto from "node:crypto";
import { launch, ctxFor, watch } from "file:///workspace/orkr-review/prelaunch-1209/tests/lib.mjs";
export { launch, ctxFor, watch };
export function mkCheck() { const c = { pass: 0, fail: 0 }; c.ok = (cond, msg) => { cond ? c.pass++ : c.fail++; console.log((cond ? "PASS " : "FAIL ") + msg); }; return c; }
// The agent's own side: OAuth with a real Approve tap in this browser context, then MCP over HTTP.
export async function connectAgent(ctx, BASE, kind) {
  const redirect = kind === "grok" ? "https://grok.com/connectors/callback" : "https://claude.ai/api/mcp/auth_callback";
  const reg = await (await fetch(BASE + "/oauth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_name: "ORKr", redirect_uris: [redirect], token_endpoint_auth_method: "none" }) })).json();
  const verifier = crypto.randomBytes(32).toString("base64url"), challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  const q = { response_type: "code", client_id: reg.client_id, redirect_uri: redirect, code_challenge: challenge, code_challenge_method: "S256", state: "s", scope: "orkr.plan", resource: "https://orkr.app/mcp" };
  const ap = await ctx.newPage(); let code = null; ap.on("request", (r) => { if (r.url().startsWith(redirect)) code = new URL(r.url()).searchParams.get("code"); });
  await ap.goto(BASE + "/oauth/authorize?" + new URLSearchParams(q), { waitUntil: "load" });
  await ap.locator("button", { hasText: /^Approve$/ }).click(); await ap.waitForTimeout(900); await ap.close();
  const tok = await (await fetch(BASE + "/oauth/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: reg.client_id, redirect_uri: redirect, code_verifier: verifier }).toString() })).json();
  let rid = 1; const rpc = async (method, params) => { const r = await fetch(BASE + "/mcp", { method: "POST", headers: { Authorization: "Bearer " + tok.access_token, "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: rid++, method, params }) }); try { return JSON.parse(await r.text()); } catch (e) { return {}; } };
  const mcp = async (name, args = {}) => { const j = await rpc("tools/call", { name, arguments: args }); return j.result ? j.result.structuredContent || j.result : j; };
  await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: kind, version: "1" } });
  return { mcp, rpc, got: !!code && !!tok.access_token };
}
