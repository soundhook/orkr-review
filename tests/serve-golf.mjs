// Local preview of the Golf Organizer tree (/__budget shows the day's GolfKit calls and spend; test server only). Fake ORKr keys; the real GolfKit key is read from its file into env only (never printed). Never touches orkr.app.
// Fake keys only. Never touches orkr.app. PORT default 8940, PUB env override (for the untouched live tree = "before").
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { handleRequest } from "../src/worker.js";
import { golfRun } from "../src/golf.js";
const PUB = process.env.PUB || "/workspace/orkr-review/next-push-1212-golf-icon/public", PORT = +(process.env.PORT || 18977);
const types = { ".html": "text/html; charset=utf-8", ".txt": "text/plain", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".ico": "image/x-icon", ".mp4": "video/mp4", ".webp": "image/webp", ".txt": "text/plain", ".xml": "application/xml" };
const ASSETS = { fetch: async (req) => { let p = decodeURIComponent(new URL(req.url).pathname); if (!p.endsWith("/") && !path.extname(p) && fs.existsSync(path.join(PUB, p, "index.html"))) return new Response(null, { status: 307, headers: { Location: p + "/" } }); if (p.endsWith("/")) p += "index.html"; const f = path.join(PUB, p);
  if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return new Response("nf", { status: 404 }); return new Response(fs.readFileSync(f), { headers: { "Content-Type": types[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" } }); } };
const env = { APP_KEY: "qc-fake-app-key-golf", MCP_TOKEN: "qc-fake-mcp-token-golf", ASSETS };
if (process.env.GOLF_NOKEY !== "1") { try { env.GOLFKIT_API_KEY = fs.readFileSync("/workspace/golfkit/.secrets/api.key", "utf8").trim(); } catch (e) { console.log("no golfkit key file"); } }
if (process.env.GOLF_BUILD_PER_IP) env.GOLF_BUILD_PER_IP = process.env.GOLF_BUILD_PER_IP;
if (process.env.GOLF_SEARCH_PER_IP) env.GOLF_SEARCH_PER_IP = process.env.GOLF_SEARCH_PER_IP;
if (process.env.GOLF_DAILY_CALLS) env.GOLF_DAILY_CALLS = process.env.GOLF_DAILY_CALLS;
const srv = http.createServer(async (rq, rs) => { try {
  if (rq.url === "/__budget") { const b = await golfRun(env, { op: "status" }); rs.writeHead(200, { "content-type": "application/json" }); return rs.end(JSON.stringify(b)); } // test server only
  const chunks = []; for await (const c of rq) chunks.push(c); const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const res = await handleRequest(new Request(`http://${rq.headers.host || "127.0.0.1:" + PORT}` + rq.url, { method: rq.method, headers: rq.headers, body: ["GET", "HEAD"].includes(rq.method) ? undefined : body, redirect: "manual", duplex: "half" }), env, { waitUntil() {} });
  const h = {}; res.headers.forEach((v, k) => { h[k] = k === "set-cookie" ? res.headers.getSetCookie() : v; }); h["cache-control"] = "no-store"; rs.writeHead(res.status, h); rs.end(Buffer.from(await res.arrayBuffer())); }
  catch (e) { console.error("ERR", rq.method, rq.url, e && e.stack); rs.writeHead(500); rs.end("err"); } });
srv.listen(PORT, "127.0.0.1", () => console.log(`preview http://127.0.0.1:${PORT}/ PUB=${PUB}`));
