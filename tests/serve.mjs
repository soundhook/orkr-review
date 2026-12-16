// Local preview of the llms tree with the deployed worker source (copy in ../src). Real first-time-user path: no unlock cookie.
// Fake keys only. Never touches orkr.app. PORT default 8940, PUB env override (for the untouched live tree = "before").
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { handleRequest } from "../src/worker.js";
const PUB = process.env.PUB || "/workspace/orkr-review/next-push-llms/public", PORT = +(process.env.PORT || 8961);
const types = { ".html": "text/html; charset=utf-8", ".txt": "text/plain", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".ico": "image/x-icon", ".mp4": "video/mp4", ".webp": "image/webp", ".txt": "text/plain", ".xml": "application/xml" };
const ASSETS = { fetch: async (req) => { let p = decodeURIComponent(new URL(req.url).pathname); if (!p.endsWith("/") && !path.extname(p) && fs.existsSync(path.join(PUB, p, "index.html"))) return new Response(null, { status: 307, headers: { Location: p + "/" } }); if (p.endsWith("/")) p += "index.html"; const f = path.join(PUB, p);
  if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return new Response("nf", { status: 404 }); return new Response(fs.readFileSync(f), { headers: { "Content-Type": types[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" } }); } };
const env = { APP_KEY: "qc-fake-app-key-llms", MCP_TOKEN: "qc-fake-mcp-token-llms", ASSETS };
const srv = http.createServer(async (rq, rs) => { try { const chunks = []; for await (const c of rq) chunks.push(c); const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const res = await handleRequest(new Request(`http://127.0.0.1:${PORT}` + rq.url, { method: rq.method, headers: rq.headers, body: ["GET", "HEAD"].includes(rq.method) ? undefined : body, redirect: "manual", duplex: "half" }), env, { waitUntil() {} });
  const h = {}; res.headers.forEach((v, k) => { h[k] = k === "set-cookie" ? res.headers.getSetCookie() : v; }); h["cache-control"] = "no-store"; rs.writeHead(res.status, h); rs.end(Buffer.from(await res.arrayBuffer())); }
  catch (e) { console.error("ERR", rq.method, rq.url, e && e.stack); rs.writeHead(500); rs.end("err"); } });
srv.listen(PORT, "127.0.0.1", () => console.log(`preview http://127.0.0.1:${PORT}/ PUB=${PUB}`));
