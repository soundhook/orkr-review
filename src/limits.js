/* ORKr MCP limits (fair use). Cheap by design: no model calls, a few small records per connection, nothing is sent anywhere.
   Plans: Free 60 MCP tool calls an hour, Pro (active or trialing subscription) 600. One connection can use at most half of
   its account's hour, so one runaway agent cannot starve the others. Each budget is a leaky bucket that refills all hour long,
   so a short burst is fine as long as the hour averages out. A loop guard slows only the connection that repeats the same call
   or keeps asking an empty queue for work. A separate write cap stops add_note (and plan tasks) from flooding Plan.
   Runs inside the Durable Object that holds the account (or in memory for tests). kv has get, put, delete and list. */
export const LIMITS = Object.freeze({
  windowMs: 60 * 60 * 1000,
  free: 60,
  pro: 600,
  connShare: 0.5,
  writesPerDay: 200,
  writeWindowMs: 24 * 60 * 60 * 1000,
  loopCalls: 10,        // the 11th identical call inside loopWindowMs is slowed
  loopWindowMs: 60 * 1000,
  noTasks: 10           // 10 empty get_next_task answers inside loopWindowMs, then the next ask is slowed
});

export function budgets(pro, capOverride, single = false) {
  const o = Number(capOverride), plan = pro ? LIMITS.pro : LIMITS.free;
  // Tests may lower the cap. Production numbers cannot be raised from env.
  if (Number.isInteger(o) && o >= 1 && o < plan) return { plan: o, conn: o, tier: pro ? "pro" : "free" };
  // One active connection gets the whole account budget. With two or more, each connection gets half.
  return { plan, conn: single ? plan : Math.max(1, Math.floor(plan * LIMITS.connShare)), tier: pro ? "pro" : "free" };
}

// A bucket is { u: units used, at: when, cap }. Used units drain at cap per window, so the bucket is empty again after a quiet hour.
function drained(rec, cap, windowMs, now) {
  if (!rec || typeof rec.u !== "number") return 0;
  return Math.max(0, rec.u - Math.max(0, now - rec.at) * cap / windowMs);
}
const secondsFor = (over, cap, windowMs) => Math.max(1, Math.ceil(over * windowMs / cap / 1000));

async function sweep(kv, now) {
  const last = (await kv.get("mbsweep")) || 0;
  if (now - last < 6 * 60 * 60 * 1000) return;
  await kv.put("mbsweep", now);
  for (const p of ["mb:", "ml:"]) {
    for (const [k, v] of await kv.list({ prefix: p })) {
      const at = v && typeof v.at === "number" ? v.at : 0;
      if (now - at > LIMITS.writeWindowMs + 60 * 60 * 1000) await kv.delete(k);
    }
  }
}

// How many connections of this account can still call ORKr. Same rule as the Agents list: a personal key is live unless it was
// disconnected; an OAuth connection is live only while it still holds an unexpired access or refresh token. Returns at most 2.
async function activeConns(kv, a, now) {
  if (!a.acctPlan && a.acct !== "owner") return 2;
  const revokedBefore = (await kv.get("orevokedBefore")) || 0;
  const live = (rec) => rec && rec.exp > now && rec.issued >= revokedBefore && !rec.revoked;
  const oauthLive = new Set();
  for (const p of ["oat:", "ort:"]) for (const [, v] of await kv.list({ prefix: p })) {
    if (!v || !v.grant || !live(v)) continue;
    if (a.acctPlan ? v.plan === a.acctPlan : !v.plan) oauthLive.add(v.grant);
  }
  let n = 0;
  for (const [k, g] of await kv.list({ prefix: "ogrant:" })) {
    if (!g) continue;
    if (a.acctPlan ? g.plan !== a.acctPlan : !!g.plan) continue;
    const id = k.slice(7);
    if (await kv.get("orevg:" + id)) continue;
    if (g.kind !== "pat" && !oauthLive.has(id)) continue;
    if (++n >= 2) break;
  }
  // The operator's own token is one more connection of the operator account.
  if (a.acct === "owner" && a.bearer) n = Math.min(2, n + 1);
  return Math.max(1, n);
}

/* a: { acct, conn, pro, n, writes, sigs: [hash...], nextTask, cap }  Returns { ok:true, used, remaining } or
   { ok:false, reason: "loop"|"empty"|"connection"|"account"|"writes", retryAfter, ... }. Nothing is spent when it refuses. */
export async function mcpTake(kv, a, now = Date.now()) {
  const n = Math.max(1, Math.min(Number(a.n) || 1, 8));
  const writes = Math.max(0, Math.min(Number(a.writes) || 0, 1000));
  let pro = !!a.pro;
  if (a.bill) { const br = await kv.get("bill:" + a.bill); pro = !!(br && (br.status === "active" || br.status === "trialing")); } // same statuses as PRO_STATUSES in worker.js
  const b = budgets(pro, a.cap, (await activeConns(kv, a, now)) <= 1);
  const W = LIMITS.windowMs;
  const kC = "mb:c:" + a.conn, kA = "mb:a:" + a.acct, kW = "mb:w:" + a.acct, kL = "ml:" + a.conn;
  const [rc, ra, rw, rl] = [await kv.get(kC), await kv.get(kA), writes ? await kv.get(kW) : null, await kv.get(kL)];
  // 1. loop guard (this connection only)
  const lp = { s: [], z: [], at: now };
  if (rl && Array.isArray(rl.s)) lp.s = rl.s.filter((e) => Array.isArray(e) && now - e[0] < LIMITS.loopWindowMs);
  if (rl && Array.isArray(rl.z)) lp.z = rl.z.filter((t) => now - t < LIMITS.loopWindowMs);
  for (const h of a.sigs || []) {
    const same = lp.s.filter((e) => e[1] === h);
    if (same.length >= LIMITS.loopCalls) return { ok: false, reason: "loop", retryAfter: Math.max(1, Math.ceil((same[0][0] + LIMITS.loopWindowMs - now) / 1000)) };
    lp.s.push([now, h]);
  }
  if (a.nextTask && lp.z.length >= LIMITS.noTasks) return { ok: false, reason: "empty", retryAfter: Math.max(1, Math.ceil((lp.z[0] + LIMITS.loopWindowMs - now) / 1000)) };
  // 2. this connection's share, 3. the whole account, 4. writes
  const uc = drained(rc, b.conn, W, now), ua = drained(ra, b.plan, W, now);
  if (uc + n > b.conn + 1e-9) return { ok: false, reason: b.conn < b.plan ? "connection" : "account", retryAfter: secondsFor(uc + n - b.conn, b.conn, W), limit: b.conn, plan_limit: b.plan, tier: b.tier };
  if (ua + n > b.plan + 1e-9) return { ok: false, reason: "account", retryAfter: secondsFor(ua + n - b.plan, b.plan, W), limit: b.plan, tier: b.tier };
  let uw = 0;
  if (writes) {
    uw = drained(rw, LIMITS.writesPerDay, LIMITS.writeWindowMs, now);
    if (uw + writes > LIMITS.writesPerDay + 1e-9) return { ok: false, reason: "writes", retryAfter: secondsFor(uw + writes - LIMITS.writesPerDay, LIMITS.writesPerDay, LIMITS.writeWindowMs), limit: LIMITS.writesPerDay };
  }
  await kv.put(kC, { u: uc + n, at: now, cap: b.conn });
  await kv.put(kA, { u: ua + n, at: now, cap: b.plan });
  if (writes) await kv.put(kW, { u: uw + writes, at: now, cap: LIMITS.writesPerDay });
  if ((a.sigs && a.sigs.length) || lp.z.length) { lp.s = lp.s.slice(-60); await kv.put(kL, lp); }
  await sweep(kv, now);
  return { ok: true, used: Math.round(uc + n), remaining: Math.max(0, Math.floor(b.conn - uc - n)), tier: b.tier };
}

// After get_next_task ran: remember an empty answer, or forget the streak when a task came back.
export async function mcpEmpty(kv, a, now = Date.now()) {
  const k = "ml:" + a.conn, rl = (await kv.get(k)) || { s: [], z: [], at: now };
  const z = (Array.isArray(rl.z) ? rl.z : []).filter((t) => now - t < LIMITS.loopWindowMs);
  const empties = Math.max(0, Math.min(Number(a.empty) || 0, 8));
  if (a.got) z.length = 0;
  for (let i = 0; i < empties; i++) z.push(now);
  await kv.put(k, { s: Array.isArray(rl.s) ? rl.s : [], z: z.slice(-30), at: now });
  return { ok: true };
}

// For the Agents tab: how much of its hour a connection has used, and how much of the account's hour is gone.
export async function mcpUsage(kv, conn, acct, now = Date.now(), opts = null) {
  const rc = await kv.get("mb:c:" + conn), ra = await kv.get("mb:a:" + acct);
  let connCap = null;
  if (opts) {
    let pro = false;
    if (opts.bill) { const br = await kv.get("bill:" + opts.bill); pro = !!(br && (br.status === "active" || br.status === "trialing")); } else pro = !!opts.pro;
    connCap = budgets(pro, null, (await activeConns(kv, { acct, acctPlan: opts.acctPlan, bearer: opts.bearer }, now)) <= 1).conn;
  }
  const pct = (rec) => { if (!rec || !rec.cap) return null; const cap = connCap || rec.cap; const u = drained(rec, rec.cap, LIMITS.windowMs, now); return Math.max(0, Math.min(100, Math.round(u / cap * 100))); };
  return { use_pct: pct(rc), acct_pct: pct(ra) };
}
