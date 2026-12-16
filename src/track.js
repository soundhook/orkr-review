/* ORKr signup tracking (all users). First-party only: no third-party analytics, no IP address kept, no email.
   - First touch: the first page load that carries utm_source, utm_campaign or utm_content sets __Host-orkr_ft
     (utm_source, utm_campaign, utm_content, landing_path, time). It is never overwritten. About 6 months.
   - Visits: a page load with no __Host-orkr_seen cookie counts one visit (that cookie lasts 30 minutes from the last page).
     The first visit from a browser (no __Host-orkr_v cookie yet) also counts as a new visitor.
   - Events from the page (POST /api/track, same origin): signup, paywall steps, checkout failed, cancelled, returned.
   - Server events: plan_created, checkout_started (with plan), and every Stripe billing event (tag, plan, amount).
   Storage: one Durable Object instance of the existing OrkrStore class, named "orkr-track" (no new binding).
   Daily counts per event and per tag, plus the last 300 events and the last 2000 billing events.
   Read: GET /api/track/summary?days=30 with the app bearer (worker.js checks it). */
export const TRK = {
  name: "orkr-track", ft: "__Host-orkr_ft", seen: "__Host-orkr_seen", v: "__Host-orkr_v",
  ftAge: 180 * 24 * 3600, seenAge: 30 * 60, maxBody: 1024, raw: 300, bill: 2000, keepDays: 400,
  perIpPerHour: 400, globalPerHour: 50000, windowMs: 60 * 60 * 1000
};
// Page events the browser may send. Anything else is dropped.
export const PAGE_EVENTS = new Set(["signup", "paywall_open", "paywall_step_2", "paywall_plan_select", "paywall_see_all_plans", "paywall_close_attempt",
  "paywall_exit_stay", "paywall_exit_try_monthly", "paywall_keep_free", "paywall_buy_click", "paywall_close",
  "checkout_failed", "checkout_cancelled", "checkout_returned_success", "portal_opened",
  "hero_view", "hero_tap", "hero_chip"]); // first page: viewed, main button tapped, example chip tapped (fp = version)
const SERVER_EVENTS = new Set(["visit", "visitor", "plan_created", "checkout_started", "builder_listed", "builder_rejected", "builder_removed"]);

const cleanPart = (v, n) => String(v == null ? "" : v).trim().replace(/[^A-Za-z0-9._~+-]/g, "_").slice(0, n || 60);
const cleanPath = (p) => { let s = String(p || "/").split("?")[0].split("#")[0]; if (!s.startsWith("/")) s = "/"; return s.replace(/[^A-Za-z0-9/._~-]/g, "_").slice(0, 120); };
export function cleanTag(t) {
  if (!t || typeof t !== "object") return null;
  const o = { utm_source: cleanPart(t.utm_source), utm_campaign: cleanPart(t.utm_campaign), utm_content: cleanPart(t.utm_content), landing_path: cleanPath(t.landing_path), at: /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(String(t.at || "")) ? String(t.at) : "" };
  return o.utm_source || o.utm_campaign || o.utm_content ? o : null;
}
const b64e = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64d = (s) => { try { const t = String(s).replace(/-/g, "+").replace(/_/g, "/"); return decodeURIComponent(escape(atob(t + "===".slice((t.length + 3) % 4)))); } catch (e) { return ""; } };
function cookie(req, name) {
  const m = new RegExp("(?:^|;\\s*)" + name.replace(/[-$]/g, "\\$&") + "=([^;]*)").exec((req && req.headers && req.headers.get("Cookie")) || "");
  return m ? m[1] : null;
}
export function readTag(req) {
  const raw = cookie(req, TRK.ft); if (!raw || raw.length > 600) return null;
  let o = null; try { o = JSON.parse(b64d(raw)); } catch (e) { o = null; }
  return o ? cleanTag({ utm_source: o.s, utm_campaign: o.c, utm_content: o.ct, landing_path: o.lp, at: o.t }) : null;
}
const tagKey = (t) => (t ? [t.utm_source || "-", t.utm_campaign || "-", t.utm_content || "-"].join("|") : "(none)");
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|quora|pinterest|vkshare|whatsapp|telegram|discord|skype|curl|wget|python|headless|lighthouse|monitor/i;
function isPageNav(req, route) {
  if (req.method !== "GET") return false;
  if (route.startsWith("/api") || route.startsWith("/mcp") || route.startsWith("/oauth") || route.startsWith("/.well-known") || route.startsWith("/open")) return false;
  if (!(route === "/" || !/\.[a-z0-9]{1,6}$/i.test(route) || route.endsWith(".html"))) return false;
  const dest = req.headers.get("Sec-Fetch-Dest"); if (dest && dest !== "document") return false;
  return true;
}

// ---- runs inside the Durable Object ----
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
export async function trackOp(storage, body, now = Date.now()) {
  const op = body && body.op;
  if (op === "add") {
    const rl = (await storage.get("rl")) || { ips: {}, all: 0, hour: 0 };
    const hour = Math.floor(now / TRK.windowMs);
    if (rl.hour !== hour) { rl.hour = hour; rl.ips = {}; rl.all = 0; }
    const ip = String(body.ip || "-").slice(0, 32);
    const evs = (Array.isArray(body.events) ? body.events : []).slice(0, 5);
    if ((rl.ips[ip] || 0) + evs.length > TRK.perIpPerHour || rl.all + evs.length > TRK.globalPerHour) { await storage.put("rl", rl); return { ok: false, limited: true }; }
    rl.ips[ip] = (rl.ips[ip] || 0) + evs.length; rl.all += evs.length; await storage.put("rl", rl);
    const dk = "d:" + dayOf(now), d = (await storage.get(dk)) || {};
    const raw = (await storage.get("raw")) || [];
    for (const e of evs) {
      if (!e || (!PAGE_EVENTS.has(e.ev) && !SERVER_EVENTS.has(e.ev))) continue;
      const k = tagKey(e.tag); d[e.ev] = d[e.ev] || {}; d[e.ev][k] = (d[e.ev][k] || 0) + 1;
      if (e.plan) { const pk = e.ev + ":" + e.plan; d[pk] = d[pk] || {}; d[pk][k] = (d[pk][k] || 0) + 1; }
      if (e.fp) { const fk = e.ev + ":fp-" + e.fp; d[fk] = d[fk] || {}; d[fk][k] = (d[fk][k] || 0) + 1; }
      raw.unshift({ ev: e.ev, at: new Date(now).toISOString(), tag: e.tag || null, plan: e.plan || null, step: e.step || null, entry: e.entry || null, fp: e.fp || null, path: e.path || null });
    }
    await storage.put(dk, d); await storage.put("raw", raw.slice(0, TRK.raw));
    return { ok: true };
  }
  if (op === "bill") {
    const list = (await storage.get("bill")) || [];
    const b = body.row; if (!b || !b.type) return { ok: false };
    if (b.id && list.some((x) => x.id === b.id)) return { ok: true, duplicate: true };
    list.unshift(b); await storage.put("bill", list.slice(0, TRK.bill));
    return { ok: true };
  }
  if (op === "summary") {
    const days = Math.max(1, Math.min(TRK.keepDays, Number(body.days) || 30));
    const out = { ok: true, days, from: dayOf(now - (days - 1) * 864e5), to: dayOf(now), daily: [], totals: {}, by_tag: {}, billing: [], revenue: { total_cents: 0, by_tag: {}, currency: null }, subscribers: { by_tag: {}, total: 0 } };
    for (let i = days - 1; i >= 0; i--) {
      const day = dayOf(now - i * 864e5), d = (await storage.get("d:" + day)) || {};
      const counts = {};
      for (const [ev, tags] of Object.entries(d)) for (const [tk, n] of Object.entries(tags)) {
        counts[ev] = (counts[ev] || 0) + n; out.totals[ev] = (out.totals[ev] || 0) + n;
        out.by_tag[tk] = out.by_tag[tk] || {}; out.by_tag[tk][ev] = (out.by_tag[tk][ev] || 0) + n;
      }
      out.daily.push({ date: day, counts, by_tag: d });
    }
    const from = out.from;
    for (const b of (await storage.get("bill")) || []) {
      if (String(b.at || "").slice(0, 10) < from) continue;
      out.billing.push(b);
      const tk = tagKey(b.tag);
      if (b.type === "invoice.paid" && typeof b.amount === "number") { out.revenue.total_cents += b.amount; out.revenue.by_tag[tk] = (out.revenue.by_tag[tk] || 0) + b.amount; out.revenue.currency = out.revenue.currency || b.currency || null; }
      if (b.type === "customer.subscription.created") { out.subscribers.total++; out.subscribers.by_tag[tk] = (out.subscribers.by_tag[tk] || 0) + 1; }
    }
    out.recent = ((await storage.get("raw")) || []).slice(0, 100);
    return out;
  }
  return { ok: false, error: "bad op" };
}

const memStore = new Map();
function memoryStorage() {
  return {
    async get(k) { return memStore.has(k) ? JSON.parse(JSON.stringify(memStore.get(k))) : undefined; },
    async put(k, v) { memStore.set(k, JSON.parse(JSON.stringify(v))); }
  };
}
export function resetTrackForTests() { memStore.clear(); }
export async function trackRun(env, body) {
  if (env && env.STORE) {
    try { const s = env.STORE.get(env.STORE.idFromName(TRK.name)); const r = await s.fetch("https://store/track-op", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); return await r.json(); } catch (e) { return { ok: false }; }
  }
  return trackOp(memoryStorage(), body);
}
async function ipKey(req) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("trk-ip:" + (req.headers.get("CF-Connecting-IP") || "local")));
  return [...new Uint8Array(d)].slice(0, 8).map((x) => x.toString(16).padStart(2, "0")).join("");
}
// A server event (never fails the request it rides on).
export async function trackServer(req, env, ev, extra) {
  try { return await trackRun(env, { op: "add", ip: req ? await ipKey(req) : "server", events: [Object.assign({ ev, tag: req ? readTag(req) : null }, extra || {})] }); } catch (e) { return { ok: false }; }
}
export async function trackBill(env, row) { try { return await trackRun(env, { op: "bill", row }); } catch (e) { return { ok: false }; } }

// The billing row for one Stripe event: type, time, plan, amount, and the first-touch tag copied onto the session or subscription.
export function billRow(ev, planKindOf) {
  const o = (ev && ev.data && ev.data.object) || {};
  const sd = (o.parent && o.parent.subscription_details) || o.subscription_details || null;
  const meta = (sd && sd.metadata) || o.metadata || {};
  const item = o.items && o.items.data && o.items.data[0];
  const line = o.lines && o.lines.data && o.lines.data[0];
  const price = (item && item.price) || (line && (line.price || (line.pricing && line.pricing.price_details && line.pricing.price_details.price))) || null;
  let amount = null;
  if (ev.type && ev.type.startsWith("checkout.session")) amount = typeof o.amount_total === "number" ? o.amount_total : null;
  else if (ev.type === "invoice.paid") amount = typeof o.amount_paid === "number" ? o.amount_paid : null;
  else if (ev.type === "invoice.payment_failed") amount = typeof o.amount_due === "number" ? o.amount_due : null;
  else if (ev.type && ev.type.startsWith("customer.subscription")) amount = price && typeof price.unit_amount === "number" ? price.unit_amount : null;
  const tag = cleanTag({ utm_source: meta.utm_source, utm_campaign: meta.utm_campaign, utm_content: meta.utm_content, landing_path: meta.landing_path, at: meta.utm_at });
  return {
    id: typeof ev.id === "string" ? ev.id.slice(0, 80) : null, type: String(ev.type || "").slice(0, 60),
    at: new Date((Number(ev.created) || Math.floor(Date.now() / 1000)) * 1000).toISOString(), livemode: ev.livemode === true,
    plan: (planKindOf && planKindOf(meta, price)) || (typeof meta.orkr_plan === "string" ? meta.orkr_plan.slice(0, 20) : null),
    amount, currency: typeof o.currency === "string" ? o.currency.slice(0, 8) : null, status: typeof o.status === "string" ? o.status.slice(0, 30) : null, tag
  };
}
// Checkout Session params for the tag (session metadata and the subscription's own metadata).
export function tagPairs(tag, sub) {
  if (!tag) return [];
  const out = [];
  for (const k of ["utm_source", "utm_campaign", "utm_content", "landing_path"]) if (tag[k]) { out.push(["metadata[" + k + "]", tag[k]]); if (sub) out.push(["subscription_data[metadata][" + k + "]", tag[k]]); }
  if (tag.at) { out.push(["metadata[utm_at]", tag.at]); if (sub) out.push(["subscription_data[metadata][utm_at]", tag.at]); }
  return out;
}

// POST /api/track from the page. Same origin, small, allowlisted. The tag comes from the cookie, not the body.
export async function trackRoute(req, env) {
  const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  const reply = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });
  if (req.method !== "POST") return reply({ error: "method not allowed" }, 405);
  if (req.headers.get("Origin") !== new URL(req.url).origin) return reply({ error: "forbidden" }, 403);
  const raw = await req.text(); if (raw.length > TRK.maxBody) return reply({ error: "too big" }, 413);
  let b; try { b = JSON.parse(raw); } catch (e) { return reply({ error: "bad request" }, 400); }
  const list = (b && Array.isArray(b.events) ? b.events : b && b.ev ? [b] : []).slice(0, 5);
  const tag = readTag(req);
  const events = list.filter((e) => e && PAGE_EVENTS.has(e.ev)).map((e) => ({
    ev: e.ev, tag,
    plan: ["monthly", "yearly", "onetime"].includes(e.plan) ? e.plan : null,
    step: e.step === 1 || e.step === 2 ? e.step : null,
    entry: ["upgrade", "url", "other", "exit"].includes(e.entry) ? e.entry : null,
    fp: ["pick", "night", "steps", "possible", "base"].includes(e.fp) ? e.fp : null,
    path: e.path ? cleanPath(e.path) : null
  }));
  if (!events.length) return reply({ ok: true, kept: 0 });
  const out = await trackRun(env, { op: "add", ip: await ipKey(req), events });
  return reply({ ok: true, kept: out && out.ok ? events.length : 0 });
}

// Wraps a page answer: sets the first-touch cookie once, counts a visit once per 30 minutes, and a new visitor once.
export async function trackVisit(req, env, ctx, route, res) {
  try {
    if (!res || !isPageNav(req, route) || res.status !== 200) return res;
    const ct = res.headers.get("Content-Type") || ""; if (!/text\/html/i.test(ct)) return res;
    if (BOT.test(req.headers.get("User-Agent") || "")) return res;
    const url = new URL(req.url), sets = [];
    let tag = readTag(req);
    if (!cookie(req, TRK.ft)) {
      const q = url.searchParams, t = cleanTag({ utm_source: q.get("utm_source"), utm_campaign: q.get("utm_campaign"), utm_content: q.get("utm_content"), landing_path: url.pathname, at: new Date().toISOString() });
      if (t) { tag = t; sets.push(`${TRK.ft}=${b64e(JSON.stringify({ s: t.utm_source, c: t.utm_campaign, ct: t.utm_content, lp: t.landing_path, t: t.at }))}; Path=/; Max-Age=${TRK.ftAge}; Secure; SameSite=Lax`); }
    }
    const events = [];
    if (!cookie(req, TRK.seen)) events.push({ ev: "visit", tag, path: cleanPath(url.pathname) });
    if (!cookie(req, TRK.v)) { events.push({ ev: "visitor", tag, path: cleanPath(url.pathname) }); sets.push(`${TRK.v}=1; Path=/; Max-Age=${TRK.ftAge}; Secure; HttpOnly; SameSite=Lax`); }
    sets.push(`${TRK.seen}=1; Path=/; Max-Age=${TRK.seenAge}; Secure; HttpOnly; SameSite=Lax`);
    if (events.length) {
      const job = (async () => trackRun(env, { op: "add", ip: await ipKey(req), events }))().catch(() => {});
      if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(job); else await job;
    }
    const h = new Headers(res.headers); sets.forEach((c) => h.append("Set-Cookie", c));
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  } catch (e) { return res; }
}
