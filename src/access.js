/* ORKr private access gate (all visitors).
   For now orkr.app shows everyone the waitlist page. The planner (Plan / Agents / Check it) opens only on a device that holds a
   signed access cookie. The owner gets that cookie by typing an access code once per device. The code is a Worker secret named
   ORKR_ACCESS_CODE that the owner sets himself; this module only compares against it and never stores, logs, or returns it.
   - Cookie: __Host-orkr_access = v1.<expiry ms>.<HMAC-SHA256>. HttpOnly, Secure, SameSite=Lax, about 6 months. The signing key is
     derived from the code, so changing the code signs every device out.
   - Fail closed: if the secret is missing or shorter than 8 characters, nobody unlocks.
   - GB-37 (launch): the gate is OFF by default. Everyone gets the web app with the 7-day trial and live billing.
     To close it again, set ORKR_GATE=1 (a variable); ORKR_PUBLIC=1 still forces it open. The access code and its cookie keep working.
   - Always public: /mcp and OAuth/connect, /learn, /pricing, privacy/terms/support, the waitlist page and API, share images, icons, robots. */
import { waitlistPage } from "./waitlist.js";

export const ACCESS = { cookie: "__Host-orkr_access", maxAgeS: 180 * 24 * 3600, minCode: 8, tries: 10, windowMs: 60 * 60 * 1000, maxBody: 512 };

const PUBLIC_EXACT = new Set([
  "/waitlist", "/waitlist/admin", "/privacy", "/terms", "/support",
  "/robots.txt", "/sitemap.xml", "/video-sitemap.xml", "/favicon.ico", "/favicon.png", "/apple-touch-icon.png", "/icon-192.png", "/icon-512.png", "/site.webmanifest",
  "/og-image.png", "/og-image-v2.png", "/og-waitlist.png", "/orkr-logo.svg", "/orkr-logo-dark.svg",
  "/waitlist.css", "/waitlist.js", "/waitlist-admin.js", "/styles.css", "/mcp",
  "/api/health", "/api/access", "/api/access/lock", "/api/agent/wake-register", "/api/stripe/webhook"
]);
// Folders (the folder itself and everything under it). /api/waitlist* answers with its own rules (public signup, owner-only count).
const PUBLIC_DIRS = ["/learn", "/pricing", "/builders", "/badge", "/privacy", "/terms", "/support", "/waitlist", "/fonts", "/mcp", "/.well-known", "/oauth", "/api/waitlist"];
export function isPublicPath(route) {
  if (PUBLIC_EXACT.has(route)) return true;
  return PUBLIC_DIRS.some((d) => route === d || route.startsWith(d + "/"));
}

const enc = new TextEncoder();
async function sha256(text) { return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text))); }
const b64u = (bytes) => { let s = ""; for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
function eqBytes(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i]; return r === 0; }
const codeOf = (env) => { const c = String((env && env.ORKR_ACCESS_CODE) || ""); return c.length >= ACCESS.minCode ? c : ""; };
const gateOpenForAll = (env) => String((env && env.ORKR_PUBLIC) || "").trim() === "1" || String((env && env.ORKR_GATE) || "").trim() !== "1";

async function hmac(code, msg) {
  const key = await crypto.subtle.importKey("raw", await sha256("orkr-access-v1:" + code), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
}
export async function makeCookie(env, now = Date.now()) {
  const code = codeOf(env); if (!code) return null;
  const exp = now + ACCESS.maxAgeS * 1000, body = "v1." + exp;
  return `${ACCESS.cookie}=${body}.${await hmac(code, body)}; Path=/; Max-Age=${ACCESS.maxAgeS}; Secure; HttpOnly; SameSite=Lax`;
}
export const clearCookie = () => `${ACCESS.cookie}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`;
export async function hasAccess(req, env, now = Date.now()) {
  const code = codeOf(env); if (!code) return false;
  const m = new RegExp("(?:^|;\\s*)" + ACCESS.cookie + "=(v1\\.(\\d{10,16})\\.([A-Za-z0-9_-]{43}))(?:;|$)").exec(req.headers.get("Cookie") || "");
  if (!m) return false;
  const exp = Number(m[2]); if (!(exp > now) || exp > now + (ACCESS.maxAgeS + 3600) * 1000) return false;
  const want = enc.encode(await hmac(code, "v1." + exp)), got = enc.encode(m[3]);
  return eqBytes(want, got);
}

// Wrong-guess limiter. Reuses the existing /mcp-limit counter on the waitlist's Durable Object instance, so no new binding.
const memHits = new Map();
export function resetAccessForTests() { memHits.clear(); }
async function takeTry(env, ipKey, now = Date.now()) {
  if (env && env.STORE) {
    try {
      const stub = env.STORE.get(env.STORE.idFromName("orkr-waitlist"));
      const r = await stub.fetch("https://store/mcp-limit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: "access:" + ipKey, now, windowMs: ACCESS.windowMs, max: ACCESS.tries, count: 1 }) });
      return await r.json();
    } catch (e) { /* fall through to memory */ }
  }
  const hits = (memHits.get(ipKey) || []).filter((t) => now - t < ACCESS.windowMs);
  if (hits.length >= ACCESS.tries) return { ok: false, retryAfter: Math.max(1, Math.ceil((hits[0] + ACCESS.windowMs - now) / 1000)) };
  hits.push(now); memHits.set(ipKey, hits); return { ok: true };
}

const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const reply = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), { status, headers: { ...H, ...extra } });

async function accessRoute(req, env, route) {
  const url = new URL(req.url);
  if (route === "/api/access" && req.method === "GET") return reply({ unlocked: gateOpenForAll(env) || (await hasAccess(req, env)) });
  if (req.method !== "POST") return reply({ error: "method not allowed" }, 405, { Allow: route === "/api/access" ? "GET, POST" : "POST" });
  if (req.headers.get("Origin") !== url.origin) return reply({ error: "forbidden" }, 403);
  if (route === "/api/access/lock") return reply({ ok: true }, 200, { "Set-Cookie": clearCookie() });
  const code = codeOf(env);
  if (!code) return reply({ ok: false, error: "closed" }, 503); // not set up yet: nobody unlocks
  const raw = await req.text();
  if (raw.length > ACCESS.maxBody) return reply({ error: "too big" }, 413);
  let b; try { b = JSON.parse(raw); } catch (e) { return reply({ error: "bad request" }, 400); }
  const tried = b && typeof b.code === "string" ? b.code : "";
  const ipKey = b64u(await sha256("access-ip:" + (req.headers.get("CF-Connecting-IP") || "local"))).slice(0, 16);
  const lim = await takeTry(env, ipKey);
  if (!lim.ok) return reply({ ok: false, error: "slow" }, 429, { "Retry-After": String(lim.retryAfter || 3600) });
  // Compare hashes, not the raw strings, so length and content do not leak through timing.
  const same = eqBytes(await sha256("orkr-access-cmp:" + tried), await sha256("orkr-access-cmp:" + code));
  if (!same) return reply({ ok: false, error: "code" }, 401);
  return reply({ ok: true }, 200, { "Set-Cookie": await makeCookie(env) });
}

const isPageNav = (route) => route === "/" || !/\.[a-z0-9]{1,6}$/i.test(route) || route.endsWith(".html");

// Returns a Response when the gate answers the request itself, or null to let the normal worker continue.
export async function accessGate(req, env, route) {
  if (route === "/api/access" || route === "/api/access/lock") return accessRoute(req, env, route);
  if (gateOpenForAll(env) || isPublicPath(route)) return null;
  if (await hasAccess(req, env)) return null;
  if (route === "/api/" || route.startsWith("/api/")) {
    // Owner scripts and agents that carry their own bearer still reach the API, which checks that bearer itself.
    if (/^Bearer\s+\S/i.test(req.headers.get("Authorization") || "")) return null;
    return reply({ error: "locked" }, 401);
  }
  if ((req.method === "GET" || req.method === "HEAD") && isPageNav(route)) return waitlistPage(env, new URL(req.url), route === "/" ? "/" : "/waitlist");
  return new Response("not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
