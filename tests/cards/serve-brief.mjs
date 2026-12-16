// TEST HARNESS ONLY (never deployed). STRIP_SECURE=1 drops the Secure cookie flag so WebKit keeps the plan cookie over plain http://127.0.0.1 (real Safari on https keeps it).
// Local preview for the founders tree. Fake keys only. Stripe calls are answered by a local mock that logs the exact
// Checkout parameters to work/stripe-mock-log.jsonl (so they can be replayed in Stripe TEST mode). Never touches orkr.app.
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const ROOT = new URL("../..", import.meta.url).pathname;
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === "string" ? input : input.url;
  if (url.startsWith("https://api.stripe.com/")) {
    const u = new URL(url), body = init.body ? Object.fromEntries(new URLSearchParams(init.body)) : null;
    fs.appendFileSync(ROOT + "work/stripe-mock-log.jsonl", JSON.stringify({ method: init.method, path: u.pathname, query: u.search, body }) + "\n");
    if (u.pathname === "/v1/prices") return new Response(JSON.stringify({ data: [{ id: u.search.includes("yearly") ? "price_1Uk42lQmuJX5M2fqkCk2sZjv" : "price_1Uk41RQmuJX5M2fqPL8qMYXM", livemode: false, type: "recurring" }] }), { headers: { "Content-Type": "application/json" } });
    if (u.pathname === "/v1/checkout/sessions") {
      if (body && body["discounts[0][coupon]"] && process.env.MOCK_NO_COUPON === "1") return new Response(JSON.stringify({ error: { message: "No such coupon: 'orkr_founder_50_12m'" } }), { status: 400 });
      return new Response(JSON.stringify({ id: "cs_test_mock", url: "https://checkout.stripe.com/c/pay/cs_test_mock", livemode: false }), { headers: { "Content-Type": "application/json" } });
    }
    return new Response("{}", { status: 404 });
  }
  if (url.startsWith("https://orkr.app") || url.includes("orkr.app/")) throw new Error("blocked: live orkr.app");
  return realFetch(input, init);
};
const { handleRequest } = await import("../../src/worker.js");
const PUB = process.env.PUB || ROOT + "public", PORT = +(process.env.PORT || 8993);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".ico": "image/x-icon", ".mp4": "video/mp4", ".webp": "image/webp", ".txt": "text/plain", ".xml": "application/xml" };
const ASSETS = { fetch: async (req) => { let p = decodeURIComponent(new URL(req.url).pathname); if (!p.endsWith("/") && !path.extname(p) && fs.existsSync(path.join(PUB, p, "index.html"))) return new Response(null, { status: 307, headers: { Location: p + "/" } }); if (p.endsWith("/")) p += "index.html"; const f = path.join(PUB, p);
  if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { const nf = path.join(PUB, "404.html"); return new Response(fs.existsSync(nf) ? fs.readFileSync(nf) : "nf", { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } }); } return new Response(fs.readFileSync(f), { headers: { "Content-Type": types[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" } }); } };
const env = { APP_KEY: "qc-fake-app-key-founders", MCP_TOKEN: "qc-fake-mcp-token-founders", STRIPE_SECRET_KEY: "sk_test_fake_local_mock_only", STRIPE_WEBHOOK_SECRET: "whsec_localmockonly", ASSETS, BUILDERS_SEED: process.env.BUILDERS_SEED, BUILDERS_TEST_LOOPBACK: "1" };
const srv = http.createServer(async (rq, rs) => { try { const chunks = []; for await (const c of rq) chunks.push(c); const body = chunks.length ? Buffer.concat(chunks) : undefined;
  // TEST HARNESS ONLY: clears the in-memory MCP call counts so one long e2e run can make more than an hour's calls. Never deployed.
  if (rq.url === "/__reset-limits") { const m = await import("../../src/worker.js"); m.resetMcpLimitsForTests(); rs.writeHead(200); return rs.end("ok"); }
  if (rq.url === "/__cron" ) { const { builderRecheck } = await import("../src/builders.js"); const out = await builderRecheck(env, { force: true }); rs.writeHead(200, { "Content-Type": "application/json" }); return rs.end(JSON.stringify(out)); }
  if (process.env.STRIP_SECURE === "1" && rq.headers.cookie) rq.headers.cookie = rq.headers.cookie.replace(/(^|;\s*)(orkr_[a-z_]+)=/g, "$1__Host-$2=");
  const res = await handleRequest(new Request(`http://127.0.0.1:${PORT}` + rq.url, { method: rq.method, headers: rq.headers, body: ["GET", "HEAD"].includes(rq.method) ? undefined : body, redirect: "manual", duplex: "half" }), env, { waitUntil() {} });
  const h = {}; res.headers.forEach((v, k) => { h[k] = k === "set-cookie" ? res.headers.getSetCookie().map((c) => (process.env.STRIP_SECURE === "1" ? c.replace(/^__Host-/, "").replace(/;\s*Secure/gi, "") : c)) : v; }); rs.writeHead(res.status, h); rs.end(Buffer.from(await res.arrayBuffer())); }
  catch (e) { console.error("ERR", rq.method, rq.url, e && e.stack); rs.writeHead(500); rs.end("err"); } });
srv.listen(PORT, "127.0.0.1", () => console.log(`preview http://127.0.0.1:${PORT}/`));
