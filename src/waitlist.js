/* ORKr email waitlist (all users). Public signup at POST /api/waitlist, pages at /waitlist, owner-only count and list.
   Storage: one Durable Object instance of the existing OrkrStore class, named "orkr-waitlist". No new binding, no KV, no D1.
   Everything the Durable Object does is in waitlistOp(), which only needs a storage object, so tests and the in-memory fallback
   use the same code. It calls no outside service. The one email it can cause is the owner notice for a NEW signup, built and sent
   by waitlist-mail.js through the optional WAITLIST_MAIL binding (never to the signer, and a failed send never fails the signup).
   It never reads or prints a secret: the owner check is passed in by worker.js (the same owner bearer or cookie the other admin
   paths use). */
import { notifyJoin, MAIL } from "./waitlist-mail.js";

export const WL = {
  name: "orkr-waitlist",
  maxBody: 2048,
  perIpPerHour: 5,        // signups or removals from one network address
  globalPerHour: 1500,    // all addresses together, so a bot swarm cannot fill storage
  windowMs: 60 * 60 * 1000,
  maxEmail: 254,
  maxName: 80,
  maxList: 200,
  notifyPerHour: MAIL.perHour // owner notices an hour, so a bot swarm cannot flood the inbox or the sender's reputation
};

const memStore = new Map(); // fallback when there is no Durable Object (tests, local)
function memoryStorage() {
  return {
    async get(k) { return memStore.has(k) ? JSON.parse(JSON.stringify(memStore.get(k))) : undefined; },
    async put(k, v) { memStore.set(k, JSON.parse(JSON.stringify(v))); },
    async delete(k) { return memStore.delete(k); },
    async list({ prefix = "" } = {}) { const m = new Map(); [...memStore.keys()].sort().forEach((k) => { if (k.startsWith(prefix)) m.set(k, JSON.parse(JSON.stringify(memStore.get(k)))); }); return m; }
  };
}
export function resetWaitlistForTests() { memStore.clear(); }

const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
export function cleanEmail(raw) {
  const e = String(raw == null ? "" : raw).trim().toLowerCase();
  if (!e || e.length > WL.maxEmail) return null;
  const at = e.lastIndexOf("@");
  if (at < 1 || at > 64) return null;
  if (e.includes("..") || e.startsWith(".") || e.slice(0, at).endsWith(".")) return null;
  if (!EMAIL_RE.test(e)) return null;
  const tld = e.slice(e.lastIndexOf(".") + 1);
  if (tld.length < 2 || /^\d+$/.test(tld)) return null;
  return e;
}
export function cleanName(raw) {
  return String(raw == null ? "" : raw).replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, WL.maxName);
}
async function sha(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

// ---- runs inside the Durable Object (one object, so reads and writes cannot interleave) ----
export async function waitlistOp(storage, body, now = Date.now()) {
  const op = body && body.op;
  if (op === "join" || op === "remove") {
    // Per-address and global rate limit. Only hashed addresses with timestamps are kept, and they are pruned every call.
    const rl = (await storage.get("rl")) || { ips: {}, all: [] };
    const cut = now - WL.windowMs;
    for (const k of Object.keys(rl.ips)) { rl.ips[k] = rl.ips[k].filter((t) => t > cut); if (!rl.ips[k].length) delete rl.ips[k]; }
    rl.all = rl.all.filter((t) => t > cut);
    const mine = rl.ips[body.ip] || [];
    if (mine.length >= WL.perIpPerHour || rl.all.length >= WL.globalPerHour) {
      const first = mine.length >= WL.perIpPerHour ? mine[0] : rl.all[0];
      await storage.put("rl", rl);
      return { ok: false, limited: true, retryAfter: Math.max(1, Math.ceil((first + WL.windowMs - now) / 1000)) };
    }
    mine.push(now); rl.ips[body.ip] = mine; rl.all.push(now);
    await storage.put("rl", rl);
    const key = "e:" + body.hash;
    const had = await storage.get(key);
    if (op === "join") {
      if (!had) {
        const row = { email: body.email, name: body.name || "", at: new Date(now).toISOString(), src: body.src === "landing" ? "landing" : "page" };
        await storage.put(key, row);
        await storage.put("n", ((await storage.get("n")) || 0) + 1);
        const nl = ((await storage.get("nl")) || []).filter((t) => t > cut);
        const notify = nl.length < WL.notifyPerHour;
        if (notify) { nl.push(now); }
        await storage.put("nl", nl);
        return { ok: true, added: true, notify, row };
      }
      return { ok: true };
    }
    if (had) { await storage.delete(key); await storage.put("n", Math.max(0, ((await storage.get("n")) || 1) - 1)); }
    return { ok: true };
  }
  if (op === "summary") {
    const mail = (await storage.get("mail")) || { sent: 0, failed: 0 };
    const all = [...(await storage.list({ prefix: "e:" })).values()].sort((a, b) => (a.at < b.at ? 1 : -1));
    const day = new Date(now - 24 * 3600 * 1000).toISOString(), week = new Date(now - 7 * 24 * 3600 * 1000).toISOString();
    return {
      ok: true, count: all.length, mail,
      last24h: all.filter((r) => r.at >= day).length, last7d: all.filter((r) => r.at >= week).length,
      from_landing: all.filter((r) => r.src === "landing").length,
      recent: all.slice(0, WL.maxList).map((r) => ({ email: r.email, name: r.name, at: r.at, src: r.src })),
      all: body.all ? all.map((r) => ({ email: r.email, name: r.name, at: r.at, src: r.src })) : undefined
    };
  }
  if (op === "mail") { // outcome of an owner notice, kept so the admin view shows if the email side stopped working (no addresses stored)
    const m = (await storage.get("mail")) || { sent: 0, failed: 0 };
    if (body.sent) m.sent++; else { m.failed++; m.lastError = String(body.code || "failed").slice(0, 40); m.lastErrorAt = new Date(now).toISOString(); }
    await storage.put("mail", m);
    return { ok: true };
  }
  return { ok: false, error: "bad op" };
}

function stub(env) {
  if (!env || !env.STORE) return null;
  try { return env.STORE.get(env.STORE.idFromName(WL.name)); } catch (e) { return null; }
}
async function run(env, body) {
  const s = stub(env);
  if (!s) return waitlistOp(memoryStorage(), body);
  const res = await s.fetch("https://store/waitlist-op", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return res.json();
}

// ---- HTTP side ----
export function isWaitlistRoute(route) {
  return route === "/waitlist" || route === "/waitlist/admin" || route === "/api/waitlist" || route.startsWith("/api/waitlist/");
}
const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const reply = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), { status, headers: { ...H, ...extra } });

function csvCell(v) {
  let s = String(v == null ? "" : v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // a spreadsheet must never run a typed value as a formula
  return '"' + s.replace(/"/g, '""') + '"';
}

// The public page. Asked for as "/" (the home page while the planner is locked) it carries the home canonical and og:url.
export async function waitlistPage(env, url, as) {
  if (!env || !env.ASSETS || !env.ASSETS.fetch) return reply({ error: "not found" }, 404);
  const page = as === "/waitlist/admin" ? "/waitlist/admin/" : "/waitlist/";
  const r = await env.ASSETS.fetch(new Request(url.origin + page, { method: "GET" }));
  const hd = new Headers(r.headers); hd.set("Cache-Control", "no-store"); hd.delete("etag"); hd.delete("ETag"); hd.set("X-Content-Type-Options", "nosniff");
  if (!r.ok || as !== "/") return new Response(r.body, { status: r.status, headers: hd });
  const html = (await r.text()).replace(/(rel="canonical" href=")https:\/\/orkr\.app\/waitlist(")/, "$1https://orkr.app/$2").replace(/(property="og:url" content=")https:\/\/orkr\.app\/waitlist(")/, "$1https://orkr.app/$2");
  hd.delete("content-length");
  return new Response(html, { status: 200, headers: hd });
}

// h: { owner(req, env) -> Promise<boolean>, ip(req, env) -> Promise<string> } supplied by worker.js
export async function handleWaitlist(req, env, route, h) {
  const url = new URL(req.url);
  // Pages: /waitlist and /waitlist/admin answer with the static page, no redirect, so the bio link stays orkr.app/waitlist.
  if (route === "/waitlist" || route === "/waitlist/admin") {
    if (req.method !== "GET" && req.method !== "HEAD") return reply({ error: "method not allowed" }, 405);
    return waitlistPage(env, url, route);
  }
  if (route === "/api/waitlist" || route === "/api/waitlist/remove") {
    if (req.method !== "POST") return reply({ error: "method not allowed" }, 405, { Allow: "POST" });
    if (req.headers.get("Origin") !== url.origin) return reply({ error: "forbidden" }, 403);
    const len = Number(req.headers.get("Content-Length") || 0);
    if (len > WL.maxBody) return reply({ error: "too big" }, 413);
    const raw = await req.text();
    if (raw.length > WL.maxBody) return reply({ error: "too big" }, 413);
    let b; try { b = JSON.parse(raw); } catch (e) { return reply({ error: "bad request" }, 400); }
    if (!b || typeof b !== "object" || Array.isArray(b)) return reply({ error: "bad request" }, 400);
    // Honeypot: a real person never sees or fills this field. A bot gets the same friendly answer and nothing is stored.
    if (typeof b.website === "string" && b.website.trim() !== "") return reply({ ok: true });
    const email = cleanEmail(b.email);
    if (!email) return reply({ ok: false, error: "email" }, 400);
    const ip = (await sha("wl-ip:" + String((env && env.APP_KEY) || "") + ":" + (req.headers.get("CF-Connecting-IP") || "local"))).slice(0, 16);
    const out = await run(env, { op: route === "/api/waitlist" ? "join" : "remove", email, hash: (await sha("wl-email:" + email)).slice(0, 40), name: cleanName(b.name), src: b.src === "landing" ? "landing" : "page", ip });
    if (out && out.limited) return reply({ ok: false, error: "slow" }, 429, { "Retry-After": String(out.retryAfter || 3600) });
    if (out && out.added && out.notify && route === "/api/waitlist") {
      // Owner notice for a new address only. Runs after the answer when the platform allows (waitUntil); either way it cannot fail the signup.
      const job = notifyJoin(env, out.row).then((r) => (r.code === "no_binding" ? null : run(env, { op: "mail", sent: r.sent, code: r.code }))).catch(() => {});
      if (h && typeof h.wait === "function") h.wait(job); else await job;
    }
    return reply({ ok: true }); // same answer whether the address was new, already there, or never there
  }
  if (route === "/api/waitlist/admin" || route === "/api/waitlist/export") {
    if (req.method !== "GET") return reply({ error: "method not allowed" }, 405, { Allow: "GET" });
    if (!(await h.owner(req, env))) return reply({ error: "unauthorized" }, 401);
    if (route === "/api/waitlist/admin") return reply(await run(env, { op: "summary" }));
    const s = await run(env, { op: "summary", all: true });
    const rows = ["email,name,joined_at,from"].concat((s.all || []).map((r) => [r.email, r.name, r.at, r.src].map(csvCell).join(",")));
    return new Response(rows.join("\r\n") + "\r\n", { status: 200, headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store", "Content-Disposition": 'attachment; filename="orkr-waitlist.csv"', "X-Content-Type-Options": "nosniff" } });
  }
  return reply({ error: "not found" }, 404);
}
