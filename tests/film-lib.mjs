// Shared pieces for film-orkr-flow.mjs. LOCAL ONLY: serves a tree's own worker and public files on 127.0.0.1 with fake ORKr keys.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
export const PW = "/usr/local/lib/pnpm/5/.pnpm/playwright@1.63.0-alpha-2026-08-31/node_modules/playwright/index.mjs";
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".ico": "image/x-icon", ".txt": "text/plain", ".xml": "application/xml", ".webp": "image/webp", ".mp4": "video/mp4" };
export async function serveTree(tree, port) {
  if (!/^\d+$/.test(String(port)) || Number(port) < 1024) throw new Error("bad port");
  const PUB = path.join(tree, "public");
  const { handleRequest } = await import(path.join(tree, "src/worker.js"));
  const ASSETS = { fetch: async (req) => { let p = decodeURIComponent(new URL(req.url).pathname); if (!p.endsWith("/") && !path.extname(p) && fs.existsSync(path.join(PUB, p, "index.html"))) return new Response(null, { status: 307, headers: { Location: p + "/" } }); if (p.endsWith("/")) p += "index.html"; const f = path.join(PUB, p);
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return new Response("nf", { status: 404 }); return new Response(fs.readFileSync(f), { headers: { "Content-Type": types[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" } }); } };
  const env = { APP_KEY: "film-fake-app-key", MCP_TOKEN: "film-fake-mcp-token", ASSETS };
  const srv = http.createServer(async (rq, rs) => { try { const chunks = []; for await (const c of rq) chunks.push(c); const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const res = await handleRequest(new Request("http://127.0.0.1:" + port + rq.url, { method: rq.method, headers: rq.headers, body: ["GET", "HEAD"].includes(rq.method) ? undefined : body, redirect: "manual", duplex: "half" }), env, { waitUntil() {} });
    const h = {}; res.headers.forEach((v, k) => { h[k] = k === "set-cookie" ? res.headers.getSetCookie() : v; }); h["cache-control"] = "no-store"; rs.writeHead(res.status, h); rs.end(Buffer.from(await res.arrayBuffer())); }
    catch (e) { rs.writeHead(500); rs.end("err"); } });
  await new Promise((r) => srv.listen(Number(port), "127.0.0.1", r));
  return srv;
}
// The agent's own side: OAuth with a real Approve tap in this browser context, then MCP over HTTP to the local worker.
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
  const log = [];
  const mcp = async (name, args = {}) => { const j = await rpc("tools/call", { name, arguments: args }); const out = j.result ? j.result.structuredContent || j.result : j; log.push({ name, args, out }); return out; };
  await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: kind, version: "1" } });
  return { mcp, rpc, log, got: !!code && !!tok.access_token };
}
