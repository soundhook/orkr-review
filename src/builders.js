// ORKr builder directory (all users). A signed-in person (an ORKr plan cookie) lists an app that has an MCP server.
// The server is checked before it is listed: initialize, then tools/list, over streamable HTTP with an SSE fallback, 8 seconds.
// Working (at least one tool) or Needs sign-in (401 with OAuth details) is listed. Anything else is turned away with a plain reason.
// A listing that passes makes its owner a founder: 50% off ORKr for 12 months at Stripe Checkout (coupon BLD.coupon).
// A daily cron rechecks a small batch, so each listing is rechecked about weekly. Two failed rechecks in a row hide it.
// Stored in its own OrkrStore object ("orkr-builders"). ORKr sends no emails or texts from here.
// ORKr also lists apps itself (builders-seed.js), shown as "Listed by ORKr": checked once from the app's public docs, no founder offer.
import { SEED, SEED_VERSION, SEED_OWNER } from "./builders-seed.js";
export const BLD = {
  coupon: "orkr_founder_50_12m",
  store: "orkr-builders",
  timeoutMs: 8000,
  perOwnerHour: 6, perIpHour: 10, globalHour: 120,
  maxPerOwner: 3, maxListings: 1000,
  recheckMs: 7 * 24 * 3600 * 1000, recheckBatch: 8, failsToHide: 2,
  maxBody: 512 * 1024,
  claimFile: "/.well-known/orkr-claim.txt", claimFileMax: 4096, claimTtlMs: 7 * 24 * 3600 * 1000, claimCodesPerListing: 40, verifyPerOwnerHour: 10, verifyPerIpHour: 20, verifyGlobalHour: 200,
  categories: ["Productivity", "Developer tools", "Data and research", "Finance", "Marketing and sales", "Design and media", "Writing", "Education", "Health and fitness", "Travel", "Home and life", "Other"],
  reserved: ["list", "new", "edit", "mine", "sitemap.xml", "api", "remove", "index.html"],
};
const SCHEMA_CAT = { "Productivity": "BusinessApplication", "Developer tools": "DeveloperApplication", "Data and research": "BusinessApplication", "Finance": "FinanceApplication", "Marketing and sales": "BusinessApplication", "Design and media": "DesignApplication", "Writing": "BusinessApplication", "Education": "EducationalApplication", "Health and fitness": "HealthApplication", "Travel": "TravelApplication", "Home and life": "LifestyleApplication", "Other": "UtilitiesApplication" };

// ---------- storage ----------
const mem = new Map();
const memStorage = { async get(k) { if (Array.isArray(k)) { const m = new Map(); for (const x of k) if (mem.has(x)) m.set(x, structuredClone(mem.get(x))); return m; } return mem.has(k) ? structuredClone(mem.get(k)) : undefined; },
  async put(k, v) { mem.set(k, structuredClone(v)); }, async delete(k) { return mem.delete(k); } };
let seededOnce = false;
export function resetBuildersForTests() { mem.clear(); seededOnce = false; }
async function getMany(storage, keys) {
  const out = [];
  for (let i = 0; i < keys.length; i += 100) { const m = await storage.get(keys.slice(i, i + 100)); for (const k of keys.slice(i, i + 100)) { const v = m.get(k); if (v) out.push(v); } }
  return out;
}
const visible = (r) => r && !r.hidden && (r.status === "working" || r.status === "auth");
function limitTake(rl, key, max, now) {
  const cut = now - 3600 * 1000; rl[key] = (rl[key] || []).filter((t) => t > cut);
  if (rl[key].length >= max) return Math.max(1, Math.ceil((rl[key][0] + 3600 * 1000 - now) / 1000));
  return 0;
}
export async function builderOp(storage, a, now = Date.now()) {
  const op = a && a.op;
  if (op === "rate") {
    const v = a.kind === "verify", rl = (await storage.get("rl")) || {};
    for (const k of Object.keys(rl)) { rl[k] = rl[k].filter((t) => t > now - 3600 * 1000); if (!rl[k].length) delete rl[k]; }
    const ko = (v ? "vo:" : "o:") + a.owner, ki = (v ? "vi:" : "i:") + a.ip, kg = v ? "vall" : "all";
    const wait = limitTake(rl, ko, v ? BLD.verifyPerOwnerHour : BLD.perOwnerHour, now) || limitTake(rl, ki, v ? BLD.verifyPerIpHour : BLD.perIpHour, now) || limitTake(rl, kg, v ? BLD.verifyGlobalHour : BLD.globalHour, now);
    if (wait) { await storage.put("rl", rl); return { ok: false, retryAfter: wait }; }
    for (const k of [ko, ki, kg]) (rl[k] = rl[k] || []).push(now);
    await storage.put("rl", rl); return { ok: true };
  }
  if (op === "seed") {
    if ((await storage.get("seedv")) === a.version) return { ok: true, skipped: true };
    const idx = (await storage.get("idx")) || [], mine = (await storage.get("o:" + SEED_OWNER)) || [];
    const all = await getMany(storage, idx.map((x) => "l:" + x)); let added = 0, kept = 0;
    for (const x of a.list || []) {
      const cur = all.find((o) => o.slug === x.slug), dup = all.find((o) => o.mcp === x.mcp && o.slug !== x.slug);
      if ((cur && cur.owner !== SEED_OWNER) || dup || (await storage.get("tomb:" + x.slug))) { kept++; continue; } // a builder got there first (listed or claimed), or removed a claimed listing: keep theirs, never reset it
      await storage.put("l:" + x.slug, Object.assign({}, x, { owner: SEED_OWNER, by: "orkr", created_at: (cur && cur.created_at) || x.checked_at, updated_at: x.checked_at, fails: 0, hidden: false }));
      if (!idx.includes(x.slug)) { idx.push(x.slug); added++; }
      if (!mine.includes(x.slug)) mine.push(x.slug);
    }
    await storage.put("idx", idx); await storage.put("o:" + SEED_OWNER, mine); await storage.put("seedv", a.version);
    return { ok: true, added, kept };
  }
  if (op === "get") return { ok: true, rec: (await storage.get("l:" + a.slug)) || null };
  if (op === "list") { const idx = (await storage.get("idx")) || []; return { ok: true, list: (await getMany(storage, idx.map((s) => "l:" + s))).filter(visible) }; }
  if (op === "mine") { const mine = (await storage.get("o:" + a.owner)) || []; return { ok: true, list: await getMany(storage, mine.map((s) => "l:" + s)) }; }
  if (op === "founder") { const mine = (await storage.get("o:" + a.owner)) || []; const l = await getMany(storage, mine.map((s) => "l:" + s)); return { ok: true, founder: l.some(visible), used: !!(await storage.get("u:" + a.owner)) }; }
  if (op === "founderUsed") { await storage.put("u:" + a.owner, { at: a.at || now }); return { ok: true }; }
  if (op === "save") {
    const r = a.rec; const idx = (await storage.get("idx")) || [], mine = (await storage.get("o:" + a.owner)) || [];
    let slug = a.slug;
    if (slug) {
      const cur = await storage.get("l:" + slug);
      if (!cur || cur.owner !== a.owner) return { ok: false, error: "not_owner" };
      if (r.mcp !== cur.mcp) { const others = await getMany(storage, idx.filter((x) => !mine.includes(x)).map((x) => "l:" + x)); if (others.some((o) => o.mcp === r.mcp)) return { ok: false, error: "dup_mcp" }; }
      await storage.put("l:" + slug, Object.assign(cur, r, { owner: a.owner, slug, updated_at: now, fails: 0, hidden: false }));
      return { ok: true, slug };
    }
    if (mine.length >= BLD.maxPerOwner) return { ok: false, error: "max_owner" };
    const others = await getMany(storage, idx.filter((x) => !mine.includes(x)).map((x) => "l:" + x));
    if (others.some((o) => o.mcp === r.mcp)) return { ok: false, error: "dup_mcp" };
    if (idx.length >= BLD.maxListings) return { ok: false, error: "max_all" };
    const base = a.base || "app"; slug = base;
    for (let n = 2; idx.includes(slug) || BLD.reserved.includes(slug); n++) slug = base + "-" + n;
    await storage.put("l:" + slug, Object.assign({}, r, { owner: a.owner, slug, created_at: now, updated_at: now, fails: 0, hidden: false }));
    idx.push(slug); mine.push(slug);
    await storage.put("idx", idx); await storage.put("o:" + a.owner, mine);
    return { ok: true, slug, created: true };
  }
  if (op === "claimCode") {
    // Step 1 of a claim: one code per plan and listing. A fresh code replaces the old one. Nothing changes on the listing.
    const cur = await storage.get("l:" + a.slug); if (!cur) return { ok: false, error: "not_found" };
    if (cur.owner !== SEED_OWNER) return { ok: false, error: cur.claimed ? "already_claimed" : "builder_listed" };
    if (cur.claimable !== true) return { ok: false, error: "not_claimable" };
    const mine = (await storage.get("o:" + a.owner)) || [];
    if (mine.length >= BLD.maxPerOwner) return { ok: false, error: "max_owner" };
    const codes = (await storage.get("cc:" + a.slug)) || {};
    for (const k of Object.keys(codes)) if (codes[k].exp <= now) delete codes[k];
    if (!codes[a.owner] && Object.keys(codes).length >= BLD.claimCodesPerListing) return { ok: false, error: "busy" };
    codes[a.owner] = { code: a.code, at: now, exp: now + BLD.claimTtlMs };
    await storage.put("cc:" + a.slug, codes);
    return { ok: true, code: a.code, exp: codes[a.owner].exp };
  }
  if (op === "claimGet") {
    const codes = (await storage.get("cc:" + a.slug)) || {}; const c = codes[a.owner];
    if (!c) return { ok: true, none: true };
    return { ok: true, code: c.code, exp: c.exp, expired: c.exp <= now };
  }
  if (op === "claim") {
    // Step 3: the claimer showed the claim file and the MCP check passed. One atomic step in the store, so two claims at once cannot both win.
    const cur = await storage.get("l:" + a.slug); if (!cur) return { ok: false, error: "not_found" };
    if (cur.owner !== SEED_OWNER) return { ok: false, error: cur.claimed ? "already_claimed" : "builder_listed" };
    if (cur.claimable !== true) return { ok: false, error: "not_claimable" };
    const codes = (await storage.get("cc:" + a.slug)) || {}, cc = codes[a.owner];
    if (!cc || !a.code || cc.code !== a.code) return { ok: false, error: "no_code" };
    if (cc.exp <= now) return { ok: false, error: "code_expired" };
    const c = a.check || {}; if (c.status !== "working" && c.status !== "auth") return { ok: false, error: "check_failed" };
    const mine = (await storage.get("o:" + a.owner)) || [];
    if (mine.length >= BLD.maxPerOwner) return { ok: false, error: "max_owner" };
    const rec = Object.assign({}, cur, { status: c.status, tools: c.tools || 0, tool_names: c.tool_names || [], transport: c.transport || cur.transport, checked_at: now, updated_at: now, fails: 0, hidden: false, last_reason: "", owner: a.owner, claimed: true, claimed_at: now });
    delete rec.by; delete rec.claimable; delete rec.note; delete rec.norecheck;
    await storage.put("l:" + a.slug, rec);
    mine.push(a.slug); await storage.put("o:" + a.owner, mine);
    await storage.put("o:" + SEED_OWNER, ((await storage.get("o:" + SEED_OWNER)) || []).filter((x) => x !== a.slug));
    await storage.delete("cc:" + a.slug); // every code for this listing is spent
    return { ok: true, slug: a.slug };
  }
  if (op === "remove") {
    const cur = await storage.get("l:" + a.slug);
    if (!cur || cur.owner !== a.owner) return { ok: false, error: "not_owner" };
    if (cur.claimed) await storage.put("tomb:" + a.slug, { at: now }); // a future seed must not bring a removed, claimed listing back
    await storage.delete("l:" + a.slug);
    await storage.put("idx", ((await storage.get("idx")) || []).filter((s) => s !== a.slug));
    await storage.put("o:" + a.owner, ((await storage.get("o:" + a.owner)) || []).filter((s) => s !== a.slug));
    return { ok: true };
  }
  if (op === "due") {
    const idx = (await storage.get("idx")) || []; const all = await getMany(storage, idx.map((s) => "l:" + s));
    return { ok: true, list: all.filter((r) => !r.norecheck && (a.force || now - (r.checked_at || 0) >= BLD.recheckMs)).sort((x, y) => (x.checked_at || 0) - (y.checked_at || 0)).slice(0, a.batch || BLD.recheckBatch).map((r) => ({ slug: r.slug, mcp: r.mcp })) };
  }
  if (op === "recheck") {
    const cur = await storage.get("l:" + a.slug); if (!cur) return { ok: false };
    const c = a.check || {};
    if (c.status === "working" || c.status === "auth") Object.assign(cur, { status: c.status, tools: c.tools || 0, tool_names: c.tool_names || [], transport: c.transport || cur.transport, fails: 0, hidden: false, last_reason: "" });
    else { cur.fails = (cur.fails || 0) + 1; cur.last_reason = c.reason || "No answer"; if (cur.fails >= BLD.failsToHide) cur.hidden = true; }
    cur.checked_at = now; await storage.put("l:" + a.slug, cur);
    return { ok: true, hidden: cur.hidden };
  }
  return { ok: false, error: "unknown op" };
}
export async function builderCall(env, a) {
  if (env && env.STORE) {
    try {
      const stub = env.STORE.get(env.STORE.idFromName(BLD.store));
      const r = await stub.fetch("https://store/builders-op", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(a) });
      return r.json();
    } catch (e) { return { ok: false, error: "store" }; }
  }
  return builderOp(memStorage, a);
}
// Seeds the "Listed by ORKr" apps once per SEED_VERSION. BUILDERS_SEED=0 turns it off (tests). A per-isolate flag keeps it to one store call.
export async function ensureSeed(env) {
  if (seededOnce || (env && env.BUILDERS_SEED === "0")) return;
  const r = await builderCall(env, { op: "seed", version: SEED_VERSION, list: SEED });
  if (r && r.ok) seededOnce = true;
}
// A plan is a founder while it has a visible listing, Working or Needs sign-in. The discount applies once per plan: once a founder
// subscription has started (trial or paid), the plan is marked founder_discount_used, and a later checkout does not get it again.
export async function founderState(env, owner) {
  const r = await builderCall(env, { op: "founder", owner });
  return { eligible: !!(r && r.founder), used: !!(r && r.used) };
}
export async function isFounder(env, owner) { const s = await founderState(env, owner); return s.eligible && !s.used; }
export async function founderDiscountUsed(env, owner) { return builderCall(env, { op: "founderUsed", owner }); }

// ---------- input checks ----------
function privateHost(h) {
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (v4) return true; // no IP literals at all
  if (h.startsWith("[")) return true;
  return false;
}
export function builderUrlCheck(raw, label, testLoopback) {
  if (typeof raw !== "string" || !raw.trim()) return { ok: false, error: `Add the ${label}.` };
  if (raw.length > 300) return { ok: false, error: `The ${label} is too long.` };
  let u; try { u = new URL(raw.trim()); } catch (e) { return { ok: false, error: `The ${label} is not a web address. It should start with https://` }; }
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  const loop = testLoopback && (h === "127.0.0.1" || h === "localhost") && u.protocol === "http:";
  if (loop) { u.hash = ""; return { ok: true, url: u.toString(), host: h }; }
  if (u.protocol !== "https:") return { ok: false, error: `The ${label} must start with https://` };
  if (u.username || u.password) return { ok: false, error: `The ${label} cannot hold a user name or password.` };
  if (u.port && u.port !== "443") return { ok: false, error: `The ${label} must use the normal https port.` };
  if (!h || privateHost(h) || /^\d+$/.test(h) || /^0x/i.test(h)) return { ok: false, error: `The ${label} must be a public web address, not an IP address.` };
  if (!h.includes(".") || h === "localhost" || /\.(localhost|local|internal|intranet|lan|home|corp|test|invalid|example)$/.test(h)) return { ok: false, error: `The ${label} must be a public web address.` };
  if (h === "orkr.app" || h.endsWith(".orkr.app") || (h.endsWith(".workers.dev") && h.startsWith("orkr."))) return { ok: false, error: `The ${label} cannot point at ORKr.` };
  u.hash = "";
  return { ok: true, url: u.toString(), host: h };
}
function cleanText(v, label, min, max) {
  const s = String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (/[<>]/.test(s)) return { ok: false, error: `Use plain text in ${label}. Remove the < and > signs.` };
  if (/&(#\d+|#x[0-9a-f]+|[a-z]+);/i.test(s)) return { ok: false, error: `Use plain text in ${label}. Remove the HTML codes.` };
  if (s.length < min) return { ok: false, error: `Add a ${label} of at least ${min} characters.` };
  if (s.length > max) return { ok: false, error: `Keep the ${label} to ${max} characters or fewer.` };
  return { ok: true, value: s };
}
export function validateListing(f, testLoopback) {
  const name = cleanText(f.name, "app name", 2, 60); if (!name.ok) return name;
  const desc = cleanText(f.desc, "one-line description", 10, 140); if (!desc.ok) return desc;
  const site = builderUrlCheck(f.site, "site URL", testLoopback); if (!site.ok) return site;
  const mcp = builderUrlCheck(f.mcp, "MCP URL", testLoopback); if (!mcp.ok) return mcp;
  const category = BLD.categories.includes(f.category) ? f.category : null; if (!category) return { ok: false, error: "Pick a category." };
  return { ok: true, rec: { name: name.value, desc: desc.value, site: site.url, mcp: mcp.url, category } };
}
export function slugify(s) { return String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48).replace(/-+$/, "") || "app"; }

// ---------- the MCP check ----------
const quiet = (pr) => { try { if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} };
// Only whole SSE blocks (ended by a blank line) are parsed, so a half-arrived message is never skipped.
const whole = (buf) => { const i = Math.max(buf.lastIndexOf("\n\n"), buf.lastIndexOf("\r\n\r\n")); return i < 0 ? "" : buf.slice(0, i); };
const INIT = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "ORKr directory check", version: "1.0" } } };
async function readCapped(res, signal) {
  if (!res.body) return "";
  const rd = res.body.getReader(), dec = new TextDecoder(); let out = "", n = 0;
  try { for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > BLD.maxBody) break; out += dec.decode(value, { stream: true }); } } finally { quiet(rd.cancel()) }
  return out;
}
function sseMessages(text) {
  const out = [];
  for (const block of text.split(/\r?\n\r?\n/)) {
    let ev = "message", data = [];
    for (const line of block.split(/\r?\n/)) { if (line.startsWith("event:")) ev = line.slice(6).trim(); else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, "")); }
    if (data.length) out.push({ event: ev, data: data.join("\n") });
  }
  return out;
}
function pick(obj, id) { const arr = Array.isArray(obj) ? obj : [obj]; return arr.find((m) => m && m.id === id) || null; }
// Read a streamable HTTP response (JSON or an SSE stream) until the reply with this id arrives.
async function readReply(res, id) {
  const ct = (res.headers.get("Content-Type") || "").toLowerCase();
  if (ct.includes("text/event-stream")) {
    if (!res.body) return null;
    const rd = res.body.getReader(), dec = new TextDecoder(); let buf = "", n = 0;
    try {
      for (;;) {
        const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > BLD.maxBody) break;
        buf += dec.decode(value, { stream: true });
        for (const m of sseMessages(whole(buf))) { try { const j = pick(JSON.parse(m.data), id); if (j) return j; } catch (e) {} }
      }
    } finally { quiet(rd.cancel()) }
    return null;
  }
  const t = await readCapped(res); try { return pick(JSON.parse(t), id); } catch (e) { return null; }
}
async function authProof(url, res, f, signal) {
  const wa = res.headers.get("WWW-Authenticate") || "";
  if (/bearer/i.test(wa) || /resource_metadata/i.test(wa)) return true;
  try {
    const u = new URL(url); const prm = u.origin + "/.well-known/oauth-protected-resource" + (u.pathname !== "/" ? u.pathname.replace(/\/$/, "") : "");
    const r = await f(prm, { headers: { Accept: "application/json" }, redirect: "manual", signal });
    if (r.status === 200) { const j = JSON.parse(await readCapped(r)); return !!(j && j.resource); }
  } catch (e) {}
  return false;
}
function names(tools) { return (tools || []).slice(0, 30).map((t) => String((t && t.name) || "").replace(/[^\w.\-:/ ]/g, "").slice(0, 60)).filter(Boolean); }
const H_POST = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
async function streamable(url, f, signal) {
  const r1 = await f(url, { method: "POST", headers: H_POST, body: JSON.stringify(INIT), redirect: "manual", signal });
  if (r1.status === 401 || r1.status === 403) return (await authProof(url, r1, f, signal)) ? { status: "auth", transport: "streamable-http" } : { status: "rejected", reason: "That address asked for a sign-in but did not say how. MCP servers that use sign-in send OAuth details (a WWW-Authenticate header)." };
  if (r1.status >= 300 && r1.status < 400) return { status: "rejected", reason: "That address redirects somewhere else. Paste the final MCP address." };
  if (r1.status === 404 || r1.status === 405 || r1.status === 406) { if (r1.body) quiet(r1.body.cancel()); return { fallback: true, code: r1.status }; }
  if (r1.status !== 200) { if (r1.body) quiet(r1.body.cancel()); return { status: "rejected", reason: `That address answered with an error (HTTP ${r1.status}), not an MCP reply.` }; }
  const init = await readReply(r1, 1);
  if (!init || !init.result || (!init.result.protocolVersion && !init.result.serverInfo)) return { fallback: true, notMcp: true };
  const sid = r1.headers.get("Mcp-Session-Id"), pv = String(init.result.protocolVersion || INIT.params.protocolVersion);
  const h = Object.assign({}, H_POST, { "MCP-Protocol-Version": pv }, sid ? { "Mcp-Session-Id": sid } : {});
  try { const n = await f(url, { method: "POST", headers: h, body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }), redirect: "manual", signal }); if (n.body) quiet(n.body.cancel()); } catch (e) { if (signal.aborted) throw e; }
  const r2 = await f(url, { method: "POST", headers: h, body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }), redirect: "manual", signal });
  if (r2.status === 401 || r2.status === 403) return { status: "auth", transport: "streamable-http" };
  if (r2.status !== 200) return { status: "rejected", reason: `The MCP server started but tools/list failed (HTTP ${r2.status}).` };
  const tl = await readReply(r2, 2);
  const tools = tl && tl.result && Array.isArray(tl.result.tools) ? tl.result.tools : null;
  if (!tools) return { status: "rejected", reason: "The MCP server started but did not answer tools/list." };
  if (!tools.length) return { status: "rejected", reason: "The MCP server answered, but it lists no tools. Add at least one tool, then try again." };
  return { status: "working", tools: tools.length, tool_names: names(tools), transport: "streamable-http" };
}
// Older HTTP+SSE transport: GET opens a stream that names a POST endpoint; replies come back on the stream.
async function sseTransport(url, f, signal) {
  const g = await f(url, { method: "GET", headers: { Accept: "text/event-stream" }, redirect: "manual", signal });
  if (g.status === 401 || g.status === 403) return (await authProof(url, g, f, signal)) ? { status: "auth", transport: "sse" } : null;
  if (g.status !== 200 || !(g.headers.get("Content-Type") || "").includes("text/event-stream") || !g.body) { if (g.body) quiet(g.body.cancel()); return null; }
  const rd = g.body.getReader(), dec = new TextDecoder(); let buf = "", seen = 0, endpoint = null;
  const next = async (want) => {
    for (;;) {
      const msgs = sseMessages(whole(buf));
      for (; seen < msgs.length; seen++) { const m = msgs[seen]; if (want === "endpoint" && m.event === "endpoint") { seen++; return m.data.trim(); } if (want !== "endpoint") { try { const j = pick(JSON.parse(m.data), want); if (j) { seen++; return j; } } catch (e) {} } }
      const { done, value } = await rd.read(); if (done) return null; buf += dec.decode(value, { stream: true }); if (buf.length > BLD.maxBody) return null;
    }
  };
  try {
    const ep = await next("endpoint"); if (!ep) return null;
    try { endpoint = new URL(ep, url); } catch (e) { return null; }
    if (endpoint.origin !== new URL(url).origin) return { status: "rejected", reason: "The MCP server's message address is on another site, so ORKr did not follow it." };
    const post = async (body) => { const r = await f(endpoint.toString(), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), redirect: "manual", signal }); if (r.body) quiet(r.body.cancel()); return r.status; };
    await post(INIT); const init = await next(1);
    if (!init || !init.result) return null;
    await post({ jsonrpc: "2.0", method: "notifications/initialized" });
    await post({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }); const tl = await next(2);
    const tools = tl && tl.result && Array.isArray(tl.result.tools) ? tl.result.tools : null;
    if (!tools) return { status: "rejected", reason: "The MCP server started but did not answer tools/list." };
    if (!tools.length) return { status: "rejected", reason: "The MCP server answered, but it lists no tools. Add at least one tool, then try again." };
    return { status: "working", tools: tools.length, tool_names: names(tools), transport: "sse" };
  } finally { quiet(rd.cancel()) }
}
export async function checkMcp(url, opts = {}) {
  const f = opts.fetch || fetch, ac = new AbortController(), timer = setTimeout(() => ac.abort(), opts.timeoutMs || BLD.timeoutMs);
  try {
    const s = await streamable(url, f, ac.signal);
    if (!s.fallback) return s;
    const o = await sseTransport(url, f, ac.signal);
    if (o) return o;
    if (s.notMcp) return { status: "rejected", reason: "That address answered, but not as an MCP server. ORKr sent an MCP initialize request and got no MCP reply." };
    return { status: "rejected", reason: `No MCP server answered at that address (HTTP ${s.code}). Check the exact MCP URL, often ending in /mcp.` };
  } catch (e) {
    if (ac.signal.aborted) return { status: "rejected", reason: `That address did not answer within ${Math.round((opts.timeoutMs || BLD.timeoutMs) / 1000)} seconds.` };
    return { status: "rejected", reason: "ORKr could not reach that address. Check the URL and that the server is online." };
  } finally { clearTimeout(timer); }
}

// ---------- the claim file ----------
export const claimHosts = (r) => { const out = []; for (const u of [r.mcp, r.site]) { try { const h = new URL(u).hostname.toLowerCase().replace(/\.$/, ""); if (h && !out.includes(h)) out.push(h); } catch (e) {} } return out; };
export const claimUrl = (host) => `https://${host}${BLD.claimFile}`;
export function newClaimCode() { const b = new Uint8Array(12); crypto.getRandomValues(b); return "orkr-claim-" + Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(""); }
// Fetch https://<host>/.well-known/orkr-claim.txt: 8 second limit, 4 KB read cap, redirects only inside the same host. Returns { host, url, state, ... }.
export async function readClaimFile(host, code, opts = {}) {
  const f = opts.fetch || fetch, url = claimUrl(host), ac = new AbortController(), timer = setTimeout(() => ac.abort(), opts.timeoutMs || BLD.timeoutMs);
  try {
    let cur = url;
    for (let hop = 0; hop < 3; hop++) {
      const res = await f(cur, { headers: { Accept: "text/plain, */*;q=0.5", "User-Agent": "ORKr claim check" }, redirect: "manual", signal: ac.signal });
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        if (res.body) quiet(res.body.cancel());
        let nx = null; try { nx = new URL(res.headers.get("location") || "", cur); } catch (e) {}
        if (!nx || nx.protocol !== "https:" || nx.hostname.toLowerCase().replace(/\.$/, "") !== host || (nx.port && nx.port !== "443")) return { host, url, state: "redirect" };
        cur = nx.toString(); continue;
      }
      if (res.status !== 200) { if (res.body) quiet(res.body.cancel()); return { host, url, state: "status", code: res.status }; }
      let text = "", n = 0;
      if (res.body) { const rd = res.body.getReader(), dec = new TextDecoder(); try { for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > BLD.claimFileMax) break; text += dec.decode(value, { stream: true }); } } finally { quiet(rd.cancel()); } }
      const tokens = text.replace(/^\uFEFF/, "").split(/\s+/).filter(Boolean);
      return { host, url, state: tokens.includes(code) ? "match" : "wrong" };
    }
    return { host, url, state: "redirect" };
  } catch (e) { return { host, url, state: ac.signal.aborted ? "timeout" : "unreachable" }; }
  finally { clearTimeout(timer); }
}
// One plain sentence from the results of reading the file on each accepted host.
export function claimFileReason(results) {
  const w = results.find((x) => x.state === "wrong");
  if (w) return `ORKr found a file at ${w.url}, but it does not contain your claim code. Copy the code exactly as shown, then verify again.`;
  const why = (x) => x.state === "redirect" ? "sent ORKr to another address, and the file must be served at the address itself" : x.state === "status" ? `answered with HTTP ${x.code}` : x.state === "timeout" ? "did not answer within 8 seconds" : "could not be reached";
  return `ORKr could not read the claim file. ${results.map((x) => `${x.url} ${why(x)}.`).join(" ")} Publish your code at one of those addresses, then verify again.`;
}

// ---------- pages ----------
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const jl = (o) => '<script type="application/ld+json">' + JSON.stringify(o).replace(/</g, "\\u003c") + "</script>";
const SITE = "https://orkr.app";
const fmtDate = (ms) => new Date(ms || Date.now()).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "America/Los_Angeles" });
const CSS = `.b-badge{display:inline-block;font-size:13px;font-weight:600;border-radius:999px;padding:2px 10px;border:1px solid var(--line);margin:0 6px 6px 0}
.b-ok{color:#0b6b2f;background:#e6f6ec;border-color:#9fd7b2}.b-auth{color:#7a4b00;background:#fff4dc;border-color:#f0cf87}.b-off{color:#7a1020;background:#fde8eb;border-color:#f0a3ae}
@media (prefers-color-scheme:dark){.b-ok{color:#9ff0bb;background:#0f2a1a;border-color:#2e6b44}.b-auth{color:#ffd88a;background:#2e2410;border-color:#6b5420}.b-off{color:#ffb3bd;background:#3a1218;border-color:#7a2c38}}
.b-snip{color:var(--text);display:block;margin:8px 0;padding:10px 12px;border:1px solid var(--line);border-radius:8px;overflow-x:auto;font-size:13px;line-height:1.5;white-space:pre-wrap;word-break:break-all;user-select:all;-webkit-user-select:all}
.b-prev{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:10px 0}.b-prev img{display:block;height:40px;width:auto;max-width:100%}.b-prev .on-dark{background:#0b1220;padding:8px;border-radius:10px}.b-prev .on-light{background:#fff;padding:8px;border-radius:10px;border:1px solid #d7deea}
.b-orkr{color:#1a3fa0;background:#e8efff;border-color:#b5c8f5}
@media (prefers-color-scheme:dark){.b-orkr{color:#c4d4ff;background:#14203f;border-color:#3a5599}}
.b-list{list-style:none;padding:0;margin:0}.b-list li{border-top:1px solid var(--line);padding:14px 0}.b-list li:first-child{border-top:0}
.b-list h3{margin:0 0 4px;font-size:18px}.b-list p{margin:4px 0}
.b-form label{display:block;font-weight:600;margin:14px 0 6px}.b-form .hint{display:block;font-weight:400;color:var(--muted);font-size:14px;margin-top:2px}
.b-form input[type=text],.b-form input[type=url],.b-form select{width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:11px 14px;border:1px solid var(--line-strong,var(--line));border-radius:12px;background:var(--field,var(--surface));color:var(--text)}
.b-form button,.b-form button[type=submit],a.b-btn{font:inherit;font-weight:600;font-size:16px;padding:12px 22px;border-radius:999px;border:1px solid #1A56DB;background:#1A56DB;color:#fff!important;text-decoration:none!important;cursor:pointer;margin-top:18px;display:inline-block}
.b-row a.b-btn{margin-top:0}
a.b-btn:hover,a.b-btn:focus-visible,a.b-btn:visited{color:#fff!important;text-decoration:none!important;background:#1648b8;border-color:#1648b8}
.b-form button[type=submit]:hover{background:#1648b8;border-color:#1648b8}
a.b-btn.b-sec,a.b-btn.b-sec:hover,a.b-btn.b-sec:focus-visible,a.b-btn.b-sec:visited{background:transparent!important;color:var(--text)!important;border-color:var(--line-strong,var(--line))}
.b-form button.b-danger,.b-form button[type=submit].b-danger,.b-form button.b-danger:hover{background:transparent!important;color:#b00020!important;border-color:#b00020}@media (prefers-color-scheme:dark){.b-form button,.b-form button[type=submit],a.b-btn{background:#1A56DB;border-color:#1A56DB}.b-form button.b-danger,.b-form button[type=submit].b-danger,.b-form button.b-danger:hover{background:transparent!important;color:#ff8a8a!important;border-color:#ff8a8a}}
.b-msg{border-radius:12px;padding:12px 14px;margin:0 0 16px;border:1px solid var(--line)}.b-msg p{margin:0}.b-msg p+p{margin-top:8px}.b-err{border-color:#b00020}.b-good{border-color:#2e8b57}
.b-snip.b-json{white-space:pre;word-break:normal;overflow-x:auto}
.b-snip.b-cmd{white-space:pre-wrap;word-break:normal;overflow-wrap:normal}
.b-code{font-family:ui-monospace,Menlo,monospace;font-size:14px;word-break:break-all;background:var(--field,var(--surface));border:1px solid var(--line);border-radius:8px;padding:6px 8px;display:block}
.b-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.b-check{display:flex;gap:8px;align-items:flex-start;font-weight:400!important}
.b-tools{columns:2;font-size:14px}@media (max-width:520px){.b-tools{columns:1}}`;
function shell({ title, desc, path, body, ld = [], noindex = false, ac = false }) {
  const url = SITE + path;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#EEF3FF" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#0A0B0D" media="(prefers-color-scheme: dark)">
<link rel="icon" href="/favicon.ico?v=2" sizes="any"><link rel="icon" href="/favicon.png?v=2" type="image/png" sizes="32x32"><link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2" sizes="180x180">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><meta name="robots" content="${noindex ? "noindex, nofollow" : "index, follow"}"><link rel="canonical" href="${url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="ORKr"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${SITE}/learn/new-builders-list-your-mcp/og.png"><meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/learn/learn.css"><style>${CSS}</style>${ac ? '<link rel="stylesheet" href="/app-connector.css?v=geminifix1215">' : ""}
${ld.map(jl).join("\n")}
<script defer data-domain="orkr.app" src="https://plausible.io/js/script.manual.js"></script><script defer src="/plausible-orkr.js"></script>
<script src="/theme.js"></script>${ac ? '<script defer src="/app-connector.js?v=geminifix1215"></script>' : ""}</head><body class="learn">
<header class="top"><a class="brand" href="/" aria-label="ORKr home"><img class="logo" src="/orkr-logo.svg" width="22" height="22" alt="">ORKESTRATE</a><span class="lr-links"><a class="ghost small btnlink" href="/learn/">Learn</a><a class="ghost small btnlink" href="/">Open ORKr</a></span></header>
<main class="wrap article">${body}</main>
<footer class="foot"><p class="wl-learn"><a href="/">Open the ORKr web app</a>. It works in any browser. <a href="/pricing/">Pricing</a>. <a href="/builders/">MCP Directory</a>. <a href="/waitlist">Get the iPhone app when it's out</a>.</p><p>ORKr is an independent tool, not made by or affiliated with xAI, Anthropic, Google, or any AI provider. Apps in the MCP Directory are listed by their builders or by ORKr. ORKr checks that each MCP server answers, not what it does, and does not endorse them.</p></footer>
</body></html>`;
}
const HDR = (status = 200, cache = "no-store") => ({ status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": cache, "X-Frame-Options": "DENY", "Referrer-Policy": "strict-origin-when-cross-origin", "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'self'; script-src 'self' https://plausible.io; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://plausible.io; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" } });
const html = (s, status, cache) => new Response(s, HDR(status, cache));
const redirect = (loc, status = 303) => new Response(null, { status, headers: { Location: loc, "Cache-Control": "no-store" } });
function badge(r) {
  if (r.hidden) return `<span class="b-badge b-off">Hidden: stopped answering</span>`;
  if (r.status === "working") return `<span class="b-badge b-ok">MCP working, ${r.tools} tool${r.tools === 1 ? "" : "s"}</span>`;
  return `<span class="b-badge b-auth">MCP needs sign-in</span>`;
}
const byOrkr = (r) => r.by === "orkr" ? `<span class="b-badge b-orkr">Listed by ORKr</span>` : "";
const crumbs = (items) => `<nav class="crumbs" aria-label="Breadcrumb">${items.map(([n, h]) => h ? `<a href="${h}">${esc(n)}</a>` : `<span>${esc(n)}</span>`).join(' <span aria-hidden="true">/</span> ')}</nav>`;
const bcLd = (items) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items.map(([n, u], i) => ({ "@type": "ListItem", position: i + 1, name: n, item: u })) });

function directoryPage(list) {
  const cats = BLD.categories.filter((c) => list.some((r) => r.category === c));
  const sections = cats.map((c) => `<section class="card l-sec"><h2>${esc(c)}</h2><ul class="b-list">${list.filter((r) => r.category === c).sort((a, b) => (a.rank == null ? 1e6 : a.rank) - (b.rank == null ? 1e6 : b.rank) || a.name.localeCompare(b.name)).map((r) =>
    `<li><h3><a href="/builders/${esc(r.slug)}/">${esc(r.name)}</a></h3><p>${esc(r.desc)}</p><p>${badge(r)}${byOrkr(r)}<span class="d small">Checked ${esc(fmtDate(r.checked_at))}</span></p></li>`).join("")}</ul></section>`).join("\n");
  const empty = `<section class="card l-sec"><h2>Listings appear here as they pass the check</h2><p>Builders list their own apps, and ORKr lists apps from their public docs. Each one shows here once ORKr has checked that its MCP server answers.</p><p>Built an app with an MCP server? <a href="/builders/list/">List it here</a>.</p></section>`;
  const body = `${crumbs([["ORKr", "/"], ["MCP Directory", null]])}<h1>Apps with an MCP your AI agents can use</h1>
<div class="l-answer" role="note" aria-label="Short answer"><p><strong>Short answer:</strong> This is ORKr's MCP Directory. Each app here has an MCP server that ORKr checked: it either answered with its tools, or asked for sign-in the way a real connector should. Add one to Grok or Claude as a custom connector, and your agent can use its tools on the tasks you set in ORKr.</p></div>
<p class="lead">Builders list their own apps, and ORKr lists apps from their own public docs. Those are marked Listed by ORKr. ORKr checks each MCP server when it is listed and rechecks it about once a week. Apps that stop answering are hidden until they work again.</p>
<p class="b-row"><a class="b-btn" href="/builders/list/">List your app</a><a class="b-btn b-sec" href="/learn/mcp-directory-apps-your-ai-agents-can-use/">How the MCP Directory works</a></p>
${list.length ? sections : empty}
<section class="card l-sec"><h2>Founder offer for builders</h2><p>List an app with a working MCP server and get 50% off ORKr for 12 months, monthly or yearly. The discount is applied at checkout for the plan that listed the app, once per plan. An app listed by ORKr gets the offer once its builder claims the listing. See <a href="/learn/new-builders-list-your-mcp/">how it works</a> and <a href="/pricing/">pricing</a>.</p></section>`;
  const ld = [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "ORKr MCP Directory", url: SITE + "/builders/", description: "Apps with a checked MCP server that AI agents like Grok and Claude can connect to.",
    mainEntity: { "@type": "ItemList", numberOfItems: list.length, itemListElement: list.map((r, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}/builders/${r.slug}/`, name: r.name })) } }, bcLd([["ORKr", SITE + "/"], ["MCP Directory", SITE + "/builders/"]])];
  return shell({ title: "MCP Directory: apps with an MCP server | ORKr", desc: "Apps with an MCP server that ORKr checked, ready to connect to Grok or Claude as a custom connector. Listed by their builders or by ORKr.", path: "/builders/", body, ld });
}
// App Connector (all users): data for Help Me Connect on listing pages. signin_by is who asks for approval when the connector is added
// (signin_btn is the button to tap there, when known). ask is a test question for the agent. agents: set grok, claude or gemini to false to hide it.
// Listings without an entry: Google hosts get the Google heads-up, listings whose check asked for sign-in get a general one, and the test question is general.
const AC = {
 "orkr": {
  "signin_by": "ORKr",
  "signin_btn": "Approve",
  "ask": "What are my ORKr goals?"
 },
 "google-calendar": {
  "signin_by": "Google",
  "signin_btn": "Allow",
  "ask": "What's on my Google Calendar today?"
 },
 "gemini-notebook": {
  "signin_by": "Google",
  "signin_btn": "Allow",
  "ask": "List my notebooks."
 },
 "gemini-platform": {
  "signin_by": "Google",
  "signin_btn": "Allow",
  "ask": "Count the tokens in this sentence: Hello from ORKr."
 },
 "stripe": {
  "ask": "What were my Stripe payments this week?"
 },
 "cloudflare": {
  "ask": "List my Cloudflare accounts."
 },
 "github": {
  "ask": "List my GitHub repos."
 },
 "x": {
  "ask": "Show my latest X posts."
 },
 "notion": {
  "ask": "Find my most recent Notion page."
 },
 "linear": {
  "ask": "What Linear issues are assigned to me?"
 },
 "asana": {
  "ask": "What Asana tasks are due this week?"
 },
 "clickup": {
  "ask": "What ClickUp tasks are due this week?"
 },
 "monday": {
  "ask": "List my monday.com boards."
 },
 "airtable": {
  "ask": "List my Airtable bases."
 },
 "calendly": {
  "ask": "What Calendly meetings do I have this week?"
 },
 "granola": {
  "ask": "Sum up my last meeting from Granola."
 },
 "fireflies": {
  "ask": "Sum up my last meeting from Fireflies."
 },
 "dropbox": {
  "ask": "List the newest files in my Dropbox."
 },
 "hubspot": {
  "ask": "Show my newest HubSpot contacts."
 },
 "canva": {
  "ask": "List my recent Canva designs."
 },
 "figma": {
  "ask": "List my recent Figma files."
 },
 "miro": {
  "ask": "List my Miro boards."
 },
 "beehiiv": {
  "ask": "How many beehiiv subscribers do I have?"
 },
 "golfkit": {
  "ask": "Find golf courses in Irvine, California with GolfKit."
 },
 "discgolfapi": {
  "ask": "Find disc golf courses near Portland, Oregon."
 },
 "exa": {
  "ask": "Search the web with Exa for today's top AI news."
 },
 "webskan": {
  "ask": "Use Webskan to scan example.com."
 }
};
const claudeLink = (r) => "https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=" + encodeURIComponent(r.name) + "&connectorUrl=" + encodeURIComponent(r.mcp);
function acData(r) {
  const x = AC[r.slug] || {};
  let host = ""; try { host = new URL(r.mcp).hostname; } catch (e) { host = ""; }
  const google = /(^|\.)(googleapis|google)\.com$/.test(host);
  const signin_by = x.signin_by !== undefined ? x.signin_by : google ? "Google" : r.status === "auth" ? r.name : "";
  const signin_btn = x.signin_btn !== undefined ? x.signin_btn : signin_by === "Google" ? "Allow" : "";
  const agents = Object.assign({ grok: true, claude: true, gemini: true }, x.agents || {});
  return { slug: r.slug, name: r.name, mcp: r.mcp, signin_by, signin_btn, ask: x.ask || ("What can you do with " + r.name + "?"), claude: claudeLink(r), agents };
}
const AC_PLUG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2v6M15 2v6M6 8h12v3a6 6 0 0 1-12 0V8zM12 17v5"/></svg>';
function connectSteps(r) {
  const claudeGo = claudeLink(r);
  const signIn = r.status === "auth" ? `<p>This app asks you to sign in when you add it. Your agent opens its sign-in page, and you approve it there.</p>` : "";
  return `<section class="card l-sec" aria-labelledby="connect-h" data-hmc="${esc(JSON.stringify(acData(r)))}"><button type="button" class="hmc-lead">${AC_PLUG}Help Me Connect</button><p class="hmc-cap">Connect ${esc(r.name)} to your agent with App Connector. One big button at a time.</p><div class="hmc-or">Or follow the steps yourself</div><h2 id="connect-h">How to connect ${esc(r.name)} to your agent</h2>
<p>Server URL:</p><code class="b-code">${esc(r.mcp)}</code>${signIn}
<h3>Grok</h3><ol><li>Copy the Server URL above.</li><li>In the Grok Bot app, tap Add Connectors, scroll to the bottom, then tap Custom Connector.</li><li>Paste the Server URL. If it asks for a name, use ${esc(r.name)}.</li><li>Tap Add Connector.</li></ol>
<h3>Claude</h3><ol><li><a href="${esc(claudeGo)}" target="_blank" rel="noopener noreferrer">Open Claude with the name and Server URL filled in</a>.</li><li>Tap Add, then Connect.</li><li>If Claude asks you to sign in, open the link again after you are signed in.</li></ol>
<p>These are the same steps ORKr uses to connect Grok and Claude to itself. Then set your agent on a task in ORKr, and it can use ${esc(r.name)}'s tools while it works.</p></section>`;
}
const BADGE_W = 236, BADGE_H = 40;
function geminiCliSection(r) {
  if (r.gemini_cli !== true || r.by !== "orkr") return "";
  const cfg = JSON.stringify({ mcpServers: { orkr: { httpUrl: "https://orkr.app/mcp" } } }, null, 2);
  return `<section class="card l-sec" id="gemini-cli"><h2>Use Gemini CLI with ORKr</h2><p>Gemini CLI can connect to outside MCP servers, so you can add ORKr to it. Then Gemini CLI can read your goals, get its next task, report status and add notes.</p>
<ol><li>Open your Gemini CLI settings file, <code>~/.gemini/settings.json</code> for all your projects, or <code>.gemini/settings.json</code> in a project.</li><li>Add ORKr under <code>mcpServers</code>, using <code>httpUrl</code> for a streamable HTTP server:</li></ol>
<pre class="b-snip b-json"><code>${esc(cfg)}</code></pre>
<p>Or run this command, which adds the same entry to your settings file:</p><pre class="b-snip b-cmd"><code>gemini mcp add --transport http orkr https://orkr.app/mcp</code></pre>
<p>Do not put your ORKr key or token in this file. If Gemini CLI asks you to sign in to ORKr, follow its sign-in prompt.</p><p>Setup details: <a href="https://geminicli.com/docs/tools/mcp-server/" target="_blank" rel="noopener noreferrer">Gemini CLI MCP docs</a></p></section>`;
}
function badgeSnippet(slug) {
  const o = SITE;
  return `<a href="${o}/builders/${slug}/"><picture><source media="(prefers-color-scheme: dark)" srcset="${o}/badge/listed-dark.svg"><img src="${o}/badge/listed-light.svg" alt="Listed on ORKr MCP Directory" width="${BADGE_W}" height="${BADGE_H}"></picture></a>`;
}
function badgeSection(r) {
  const o = SITE;
  return `<section class="card l-sec" id="badge"><h2>Add the badge to your site</h2><p>Tell visitors that ${esc(r.name)} is in the ORKr MCP Directory. Copy this HTML and paste it into your page. It links to this listing and switches to the dark badge on dark screens.</p><div class="b-prev"><span class="on-light"><img src="/badge/listed-light.svg" alt="Light badge: Listed on ORKr MCP Directory" width="${BADGE_W}" height="${BADGE_H}"></span><span class="on-dark"><img src="/badge/listed-dark.svg" alt="Dark badge: Listed on ORKr MCP Directory" width="${BADGE_W}" height="${BADGE_H}"></span></div><pre class="b-snip"><code>${esc(badgeSnippet(r.slug))}</code></pre><p class="d small">Click the box to select all of it. Want one fixed look? Use <code>${o}/badge/listed-light.svg</code> or <code>${o}/badge/listed-dark.svg</code> by itself. The badge says the app is listed. It does not mean ORKr endorses it.</p></section>`;
}
function claimSection(r) {
  const hosts = claimHosts(r).map((h) => `<code>${esc(h)}</code>`).join(" or ");
  return `<section class="card l-sec" id="claim"><h2>Is this your app?</h2><p>Claim this listing to edit it, remove it, or keep it up to date yourself. You show that you control the app's website, so the claim takes a few minutes. You need an ORKr plan in this browser, and the free plan works.</p><ol><li>Tap Claim this listing to get a one-time claim code.</li><li>Publish the code as a plain text file at <code>/.well-known/orkr-claim.txt</code> on ${hosts}. Either one works.</li><li>Tap Verify. ORKr reads the file, checks the MCP server at <code>${esc(r.mcp)}</code> again, and then the listing is yours.</li></ol><p>A claimed listing counts as one of your ${BLD.maxPerOwner} apps. It also gives your plan the founder offer: 50% off ORKr for 12 months, once per plan.</p><form class="b-form" method="post" action="/builders/${esc(r.slug)}/claim/"><button type="submit" class="b-btn">Claim this listing</button></form></section>`;
}
function claimPage(r, rec, err, notice) {
  const errMsg = err ? `<div class="b-msg b-err" role="alert"><p><strong>Not claimed.</strong> ${esc(err)}</p></div>` : "";
  const note = notice ? `<div class="b-msg b-good" role="status"><p>${esc(notice)}</p></div>` : "";
  const urls = claimHosts(r).map((h) => `<li><code>${esc(claimUrl(h))}</code></li>`).join("");
  const have = rec && rec.code && !rec.expired;
  const exp = rec && rec.exp ? fmtDate(rec.exp) : "";
  const stale = rec && rec.code && rec.expired ? `<div class="b-msg b-err" role="alert"><p><strong>Your claim code expired.</strong> Tap Get a new code, publish the new code, then verify.</p></div>` : "";
  const steps = have ? `<section class="card l-sec"><h2>1. Your claim code</h2><p>This code belongs to your ORKr plan and to ${esc(r.name)}. It works until ${esc(exp)}.</p><pre class="b-snip"><code>${esc(rec.code)}</code></pre></section>
<section class="card l-sec"><h2>2. Publish it</h2><p>Make a plain text file that contains the code. Put it at one of these addresses. Either one works.</p><ul>${urls}</ul><p class="d small">The address must answer with the file itself. A redirect to a different site does not count. You can delete the file once the listing is yours.</p></section>
<section class="card l-sec"><h2>3. Verify</h2><p>ORKr reads the file, checks the MCP server at <code>${esc(r.mcp)}</code> again, and then moves the listing to your plan.</p><form class="b-form" method="post" action="/builders/${esc(r.slug)}/verify/"><button type="submit" class="b-btn">Verify</button></form></section>` : "";
  const fresh = `<section class="card l-sec"><h2>${have ? "Need a different code?" : "Get a claim code"}</h2><p>${have ? "A new code replaces this one, and the old code stops working." : "ORKr gives you a one-time code. You publish it on the app's website to show it is yours."}</p><form class="b-form" method="post" action="/builders/${esc(r.slug)}/claim/"><button type="submit" class="b-btn b-sec">${have ? "Get a new code" : "Claim this listing"}</button></form></section>`;
  const body = `${crumbs([["ORKr", "/"], ["MCP Directory", "/builders/"], [r.name, `/builders/${r.slug}/`], ["Claim", null]])}<h1>Claim ${esc(r.name)}</h1>${note}${errMsg}${stale}${steps}${fresh}<p><a href="/builders/${esc(r.slug)}/">Back to the listing</a></p>`;
  return shell({ title: `Claim ${r.name} | ORKr MCP Directory`, desc: "Claim this listing.", path: `/builders/${r.slug}/claim/`, body, noindex: true });
}
function listingPage(r, viewerIsOwner, flash, claimErr, fUsed) {
  const tools = r.tool_names && r.tool_names.length ? `<h3>Tools it listed</h3><ul class="b-tools">${r.tool_names.map((t) => `<li><code>${esc(t)}</code></li>`).join("")}</ul>` : "";
  const owner = viewerIsOwner ? `<section class="card l-sec"><h2>Your listing</h2>${r.hidden ? `<p>This listing is hidden because its MCP server stopped answering (${esc(r.last_reason || "no answer")}). Fix the server, then open Edit and save to check it again.</p>` : `<p>This box is shown to you, the builder, and not to visitors.</p>`}<p class="b-row"><a class="b-btn" href="/builders/${esc(r.slug)}/edit/">Edit or remove</a><a class="b-btn b-sec" href="/builders/list/">Your listings</a></p></section>` : "";
  const msg = flash === "new" ? `<div class="b-msg b-good" role="status"><p><strong>Your app is listed.</strong> Its MCP server passed the check. The founder offer is on for your ORKr plan: 50% off for 12 months, applied at checkout.</p></div>`
    : flash === "saved" ? `<div class="b-msg b-good" role="status"><p><strong>Saved and checked again.</strong></p></div>`
    : flash === "claimed" ? `<div class="b-msg b-good" role="status"><p><strong>You claimed ${esc(r.name)}.</strong> ORKr found your claim file and the MCP server answered. It is your listing now, and you can edit or remove it. You can delete the claim file. ${fUsed ? "Your plan has already used the founder offer." : "The founder offer is on for your ORKr plan: 50% off for 12 months, applied at checkout."}</p></div>` : "";
  const claimMsg = claimErr ? `<div class="b-msg b-err" role="alert"><p><strong>Not claimed.</strong> ${esc(claimErr)}</p></div>` : "";
  const isO = r.by === "orkr", ownMcp = r.slug === "orkr";
  const docs = isO && r.docs ? `<p>Setup details: <a href="${esc(r.docs)}" target="_blank" rel="noopener noreferrer">${esc(ownMcp ? "ORKr guides" : r.name + "'s MCP docs")}</a></p>` : "";
  const note = r.note ? `<p>${esc(r.note)}</p>` : "";
  const provenance = ownMcp ? "Listed by ORKr. This is ORKr's own MCP server. ORKr checked that it either answers with its tools or asks for sign-in."
    : isO ? `Listed by ORKr from ${esc(r.name)}'s public docs. ${esc(r.name)} did not submit this listing, and ORKr is not affiliated with ${esc(r.name)}. ORKr checked that the MCP server answers.`
    : "Listed by its builder. ORKr checked that the MCP server either answers with its tools or asks for sign-in.";
  const body = `${crumbs([["ORKr", "/"], ["MCP Directory", "/builders/"], [r.name, null]])}${msg}${claimMsg}<h1>${esc(r.name)}</h1>
<div class="l-answer" role="note" aria-label="Short answer"><p><strong>Short answer:</strong> ${esc(r.desc)}</p></div>
<p>${badge(r)}${byOrkr(r)}<span class="b-badge">${esc(r.category)}</span></p>
<p class="meta d">MCP checked <time datetime="${new Date(r.checked_at || Date.now()).toISOString().slice(0, 10)}">${esc(fmtDate(r.checked_at))}</time></p>
${owner}
<section class="card l-sec"><h2>About this app</h2><p>Site: <a href="${esc(r.site)}" target="_blank" rel="noopener noreferrer${visible(r) ? "" : " nofollow ugc"}">${esc(r.site.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</a></p>${tools}${docs}${note}<p class="d small">${provenance} It did not review what the tools do. Connect apps you trust.</p></section>
${r.claimable && r.by === "orkr" && !viewerIsOwner ? claimSection(r) : ""}
${connectSteps(r)}
${geminiCliSection(r)}
${badgeSection(r)}
<nav class="card l-related" aria-labelledby="related-h"><h2 id="related-h">Related</h2><ul><li><a href="/builders/">All apps in the MCP Directory</a></li><li><a href="/learn/mcp-directory-apps-your-ai-agents-can-use/">The MCP Directory: apps your AI agents can use</a></li><li><a href="/learn/new-builders-list-your-mcp/">New builders: list your MCP and get found</a></li><li><a href="/pricing/">ORKr pricing and features</a></li></ul></nav>`;
  const ld = [{ "@context": "https://schema.org", "@type": "SoftwareApplication", name: r.name, description: r.desc, url: r.site, applicationCategory: SCHEMA_CAT[r.category] || "UtilitiesApplication", operatingSystem: "Web", sameAs: [r.site], mainEntityOfPage: `${SITE}/builders/${r.slug}/` },
    bcLd([["ORKr", SITE + "/"], ["MCP Directory", SITE + "/builders/"], [r.name, `${SITE}/builders/${r.slug}/`]])];
  return shell({ title: `${r.name}: MCP for AI agents | ORKr MCP Directory`.slice(0, 90), desc: `${r.desc} Connect it to Grok or Claude as a custom connector.`.slice(0, 300), path: `/builders/${r.slug}/`, body, ld, noindex: !!r.hidden, ac: true });
}
function formHtml(action, v, submit, extra = "") {
  const opt = BLD.categories.map((c) => `<option${v.category === c ? " selected" : ""}>${esc(c)}</option>`).join("");
  return `<form class="b-form" method="post" action="${action}" novalidate>
<label for="b-name">App name</label><input id="b-name" name="name" type="text" maxlength="60" required value="${esc(v.name)}" autocomplete="off">
<label for="b-desc">One-line description <span class="hint">Plain text, up to 140 characters. Say what your app does for someone's agent.</span></label><input id="b-desc" name="desc" type="text" maxlength="140" required value="${esc(v.desc)}" autocomplete="off">
<label for="b-site">Site URL <span class="hint">Starts with https://</span></label><input id="b-site" name="site" type="url" maxlength="300" required value="${esc(v.site)}" inputmode="url" placeholder="https://">
<label for="b-mcp">MCP URL <span class="hint">The streamable HTTP or SSE address of your MCP server, often ending in /mcp. Starts with https://</span></label><input id="b-mcp" name="mcp" type="url" maxlength="300" required value="${esc(v.mcp)}" inputmode="url" placeholder="https://">
<label for="b-cat">Category</label><select id="b-cat" name="category" required><option value="">Pick one</option>${opt}</select>
${extra}<button type="submit">${esc(submit)}</button>
<p class="d small">When you tap ${esc(submit)}, ORKr sends your MCP server an initialize request and a tools/list request, and waits up to 8 seconds. Nothing else is called.</p></form>`;
}
function listPage(plan, mine, founder, v, err, flash, used = false) {
  const head = `${crumbs([["ORKr", "/"], ["MCP Directory", "/builders/"], ["List your app", null]])}<h1>List your app in the MCP Directory</h1>`;
  if (!plan) return shell({ title: "List your app | ORKr MCP Directory", desc: "List an app with an MCP server in ORKr's MCP Directory.", path: "/builders/list/", noindex: true,
    body: `${head}<div class="b-msg" role="status"><p><strong>Start your ORKr plan, then come back.</strong> Listing an app needs an ORKr plan in this browser, so you can edit or remove your listing later and get the founder offer. Starting a plan is free and takes one tap, no card.</p></div><p class="b-row"><a class="b-btn" href="/">Start a plan in ORKr</a><a class="b-btn b-sec" href="/builders/">See the directory</a></p><p>After your plan is started, come back to this page.</p>` });
  const flashMsg = flash === "removed" ? `<div class="b-msg b-good" role="status"><p><strong>Your listing was removed.</strong></p></div>` : "";
  const errMsg = err ? `<div class="b-msg b-err" role="alert"><p><strong>Not listed.</strong> ${esc(err)}</p></div>` : "";
  const mineHtml = mine.length ? `<section class="card l-sec"><h2>Your listings</h2><ul class="b-list">${mine.map((r) => `<li><h3><a href="/builders/${esc(r.slug)}/">${esc(r.name)}</a></h3><p>${badge(r)}</p><p><a href="/builders/${esc(r.slug)}/edit/">Edit or remove</a></p></li>`).join("")}</ul></section>` : "";
  const fo = founder && used ? `<div class="b-msg"><p><strong>Founder offer: already used on this plan.</strong> Your listed ${listedNames(mine)} gave this plan the founder discount once. It does not apply to a new checkout, including after a cancel.</p></div>`
    : founder ? `<div class="b-msg b-good"><p><strong>Founder offer: on, from your listed ${listedNames(mine)}.</strong> ${err ? "That is from the app you listed earlier, not from this submission. " : ""}50% off ORKr for 12 months is applied at checkout for this plan, once.</p></div>` : `<p class="lead">List an app with a working MCP server and your ORKr plan gets the founder offer: 50% off for 12 months, monthly or yearly.</p>`;
  const form = mine.length >= BLD.maxPerOwner ? `<p>You have listed ${BLD.maxPerOwner} apps, the most a plan can list. Remove one to list another.</p>` : `<section class="card l-sec"><h2>Add an app</h2>${formHtml("/builders/list/", v || {}, "Check and list")}</section>`;
  return shell({ title: "List your app | ORKr MCP Directory", desc: "List an app with an MCP server in ORKr's MCP Directory.", path: "/builders/list/", noindex: true, body: `${head}${flashMsg}${errMsg}${fo}${form}${mineHtml}` });
}
function editPage(r, v, err) {
  const errMsg = err ? `<div class="b-msg b-err" role="alert"><p><strong>Not saved.</strong> ${esc(err)}</p></div>` : "";
  const body = `${crumbs([["ORKr", "/"], ["MCP Directory", "/builders/"], [r.name, `/builders/${r.slug}/`], ["Edit", null]])}<h1>Edit ${esc(r.name)}</h1>${errMsg}
<section class="card l-sec"><h2>Change your listing</h2><p>Saving checks your MCP server again.</p>${formHtml(`/builders/${esc(r.slug)}/edit/`, v || r, "Check and save")}</section>
<section class="card l-sec"><h2>Remove your listing</h2><p>This takes ${esc(r.name)} out of the directory. If you have no other listing, the founder offer no longer applies to a new checkout.</p>
<form class="b-form" method="post" action="/builders/${esc(r.slug)}/remove/"><label class="b-check"><input type="checkbox" name="confirm" value="yes" required> Yes, remove this listing</label><button type="submit" class="b-danger">Remove listing</button></form></section>`;
  return shell({ title: `Edit ${r.name} | ORKr MCP Directory`, desc: "Edit your listing.", path: `/builders/${r.slug}/edit/`, body, noindex: true });
}

// ---------- routes ----------
function sameSite(req) {
  const o = req.headers.get("Origin"); const self = new URL(req.url).origin;
  if (o) return o === self;
  const sf = req.headers.get("Sec-Fetch-Site"); return !sf || sf === "same-origin";
}
const listedNames = (mine) => { const n = mine.filter(visible).map((r) => r.name); return n.length === 1 ? `app ${n[0]}` : `apps ${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`; };
async function formFields(req) {
  const ct = req.headers.get("Content-Type") || "";
  const t = (await req.text()).slice(0, 8000);
  if (ct.includes("application/x-www-form-urlencoded")) { const p = new URLSearchParams(t); return Object.fromEntries(["name", "desc", "site", "mcp", "category", "confirm"].map((k) => [k, (p.get(k) || "").slice(0, 400)])); }
  return {};
}
export function isBuilderRoute(route) { return route === "/builders" || route.startsWith("/builders/"); }
// h: { planFromCookie(req, env), ownerId(plan), clientIp(req), track(req, env, name, props) }
export async function builderRoute(req, env, url, h) {
  const p = url.pathname, testLoop = env && env.BUILDERS_TEST_LOOPBACK === "1";
  const check = (u) => checkMcp(u, { fetch: h.fetch });
  await ensureSeed(env);
  if (p === "/builders/sitemap.xml") {
    const list = ((await builderCall(env, { op: "list" })).list) || [];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>${SITE}/builders/</loc></url>\n${list.map((r) => `<url><loc>${SITE}/builders/${esc(r.slug)}/</loc><lastmod>${new Date(r.updated_at || r.created_at).toISOString().slice(0, 10)}</lastmod></url>`).join("\n")}\n</urlset>\n`;
    return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
  }
  const isGet = req.method === "GET" || req.method === "HEAD";
  if (isGet && !p.endsWith("/")) return redirect(p + "/" + url.search, 301);
  const parts = p.split("/").filter(Boolean); // ["builders", slug?, action?]
  if (parts.length > 3) return html(shell({ title: "Not found | ORKr", desc: "Not found", path: p, noindex: true, body: "<h1>Page not found</h1><p><a href=\"/builders/\">See the MCP Directory</a>.</p>" }), 404);
  if (!isGet && !sameSite(req)) return html(shell({ title: "Not allowed | ORKr", desc: "Not allowed", path: p, noindex: true, body: "<h1>This form must be sent from ORKr</h1>" }), 403);
  if (!isGet && req.method !== "POST") return new Response("method not allowed", { status: 405 });
  const plan = await h.planFromCookie(req, env);
  const owner = plan ? await h.ownerId(plan) : null;
  if (parts.length === 1) {
    if (!isGet) return new Response("method not allowed", { status: 405 });
    const list = ((await builderCall(env, { op: "list" })).list) || [];
    return html(directoryPage(list), 200, "public, max-age=120");
  }
  if (parts[1] === "list" && parts.length === 2) {
    const mine = owner ? ((await builderCall(env, { op: "mine", owner })).list || []) : [];
    const founder = mine.some(visible); const fUsed = owner ? !!((await builderCall(env, { op: "founder", owner })).used) : false;
    if (isGet) return html(listPage(plan, mine, founder, null, null, url.searchParams.get("removed") ? "removed" : null, fUsed));
    if (!plan) return html(listPage(null, [], false), 401);
    const f = await formFields(req);
    const v = validateListing(f, testLoop);
    if (!v.ok) return html(listPage(plan, mine, founder, f, v.error, null, fUsed), 422);
    if (mine.length >= BLD.maxPerOwner) return html(listPage(plan, mine, founder, f, `One plan can list up to ${BLD.maxPerOwner} apps.`, null, fUsed), 409);
    const rl = await builderCall(env, { op: "rate", owner, ip: await h.clientIp(req) });
    if (!rl.ok) return html(listPage(plan, mine, founder, f, `Too many tries. Wait about ${Math.ceil((rl.retryAfter || 60) / 60)} minutes and try again.`, null, fUsed), 429);
    const c = await check(v.rec.mcp);
    if (c.status !== "working" && c.status !== "auth") { await h.track(req, env, "builder_rejected", {}); return html(listPage(plan, mine, founder, f, c.reason, null, fUsed), 422); }
    const rec = Object.assign(v.rec, { status: c.status, tools: c.tools || 0, tool_names: c.tool_names || [], transport: c.transport, checked_at: Date.now() });
    const s = await builderCall(env, { op: "save", owner, rec, base: slugify(v.rec.name) });
    if (!s.ok) return html(listPage(plan, mine, founder, f, s.error === "dup_mcp" ? "That MCP URL is already listed by another builder. If it is yours, contact ORKr support." : s.error === "max_all" ? "The directory is full for now. Try again later." : `One plan can list up to ${BLD.maxPerOwner} apps.`, null, fUsed), 409);
    await h.track(req, env, "builder_listed", { status: c.status });
    return redirect(`/builders/${s.slug}/?listed=1`);
  }
  const slug = parts[1];
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return html(shell({ title: "Not found | ORKr", desc: "Not found", path: p, noindex: true, body: "<h1>Page not found</h1><p><a href=\"/builders/\">See the MCP Directory</a>.</p>" }), 404);
  const r = (await builderCall(env, { op: "get", slug })).rec;
  const mineR = r && owner && r.owner === owner;
  const nf = () => html(shell({ title: "Not found | ORKr MCP Directory", desc: "This listing is not in the directory.", path: p, noindex: true, body: `${crumbs([["ORKr", "/"], ["MCP Directory", "/builders/"], ["Not found", null]])}<h1>That app is not in the directory</h1><p>It may have been removed by its builder, or hidden because its MCP server stopped answering.</p><p><a class="b-btn" href="/builders/">See the MCP Directory</a></p>` }), 404);
  if (!r || (!visible(r) && !mineR)) return nf();
  if (parts.length === 2) {
    if (!isGet) return new Response("method not allowed", { status: 405 });
    const flash = url.searchParams.get("listed") ? "new" : url.searchParams.get("saved") ? "saved" : url.searchParams.get("claimed") && mineR && r.claimed ? "claimed" : null;
    const used = flash === "claimed" ? !!((await builderCall(env, { op: "founder", owner })).used) : false;
    return html(listingPage(r, mineR, flash, null, used), 200, mineR ? "no-store" : "public, max-age=120");
  }
  if ((parts[2] === "claim" || parts[2] === "verify") && parts.length === 3) {
    const verify = parts[2] === "verify";
    const refuse = (msg, status) => html(listingPage(r, false, null, msg), status);
    const preflight = async () => {
      if (!plan) return refuse("Sign in to claim this listing. Open ORKr in this browser and start a free plan, with no card, then come back and tap Claim this listing.", 401);
      if (mineR) return refuse("You already own this listing.", 409);
      if (r.owner !== SEED_OWNER) return refuse(r.claimed ? "This listing has already been claimed." : "This listing belongs to the builder who listed it, so it cannot be claimed.", 409);
      if (r.claimable !== true || r.by !== "orkr") return refuse("This listing cannot be claimed. It is listed by ORKr from the app's public docs.", 403);
      const mine = (await builderCall(env, { op: "mine", owner })).list || [];
      if (mine.length >= BLD.maxPerOwner) return refuse(`One plan can list up to ${BLD.maxPerOwner} apps. Remove one, then claim this listing.`, 409);
      return null;
    };
    if (isGet) {
      if (verify) return redirect(`/builders/${slug}/claim/`);
      // A signed in plan with a live code gets its steps back; everyone else goes to the claim box.
      if (plan && r.claimable === true && r.by === "orkr" && !mineR) { const g = await builderCall(env, { op: "claimGet", owner, slug }); if (g.code) return html(claimPage(r, g), 200, "no-store"); }
      return redirect(`/builders/${slug}/#claim`);
    }
    const pre = await preflight(); if (pre) return pre;
    if (!verify) {
      // Step 1: hand out a one-time code. Nothing about the listing changes.
      const rl = await builderCall(env, { op: "rate", owner, ip: await h.clientIp(req) });
      if (!rl.ok) return refuse(`Too many tries. Wait about ${Math.ceil((rl.retryAfter || 60) / 60)} minutes and try again.`, 429);
      const cc = await builderCall(env, { op: "claimCode", owner, slug, code: newClaimCode() });
      if (!cc.ok) return refuse(cc.error === "busy" ? "Many people asked to claim this listing at once. Try again in a little while." : "This listing could not be claimed.", cc.error === "busy" ? 429 : 409);
      await h.track(req, env, "builder_claim_code", {});
      return html(claimPage(r, cc), 200, "no-store");
    }
    // Step 3: verify. The plan must hold a live code for this listing.
    const g = await builderCall(env, { op: "claimGet", owner, slug });
    if (g.none) return html(claimPage(r, null, "You have no claim code for this listing yet. Tap Claim this listing to get one."), 409, "no-store");
    if (g.expired) return html(claimPage(r, g), 409, "no-store");
    const rl = await builderCall(env, { op: "rate", owner, ip: await h.clientIp(req), kind: "verify" });
    if (!rl.ok) return html(claimPage(r, g, `Too many tries. Wait about ${Math.ceil((rl.retryAfter || 60) / 60)} minutes and try again.`), 429, "no-store");
    const files = await Promise.all(claimHosts(r).map((hst) => readClaimFile(hst, g.code, { fetch: h.fetch })));
    if (!files.some((x) => x.state === "match")) { await h.track(req, env, "builder_claim_nofile", {}); return html(claimPage(r, g, claimFileReason(files) + " The listing was not claimed."), 422, "no-store"); }
    const c = await check(r.mcp);
    if (c.status !== "working" && c.status !== "auth") { await h.track(req, env, "builder_claim_rejected", {}); return html(claimPage(r, g, `The claim file is in place, but the MCP check failed. ${c.reason} The listing was not claimed.`), 422, "no-store"); }
    const cl = await builderCall(env, { op: "claim", owner, slug, code: g.code, check: { status: c.status, tools: c.tools || 0, tool_names: c.tool_names || [], transport: c.transport } });
    if (!cl.ok) {
      const why = { already_claimed: "This listing has already been claimed.", builder_listed: "This listing belongs to the builder who listed it, so it cannot be claimed.", not_claimable: "This listing cannot be claimed. It is listed by ORKr from the app's public docs.", max_owner: `One plan can list up to ${BLD.maxPerOwner} apps. Remove one, then claim this listing.`, check_failed: "The MCP check did not pass. The listing was not claimed.", no_code: "Your claim code is no longer valid. Get a new code and try again.", code_expired: "Your claim code expired. Get a new code and try again." };
      const st = cl.error === "not_claimable" ? 403 : 409;
      return cl.error === "no_code" || cl.error === "code_expired" ? html(claimPage(r, null, why[cl.error]), st, "no-store") : refuse(why[cl.error] || "This listing could not be claimed.", st);
    }
    await h.track(req, env, "builder_claimed", { status: c.status });
    return redirect(`/builders/${slug}/?claimed=1`);
  }
  if (!mineR) return nf();
  if (parts[2] === "edit") {
    if (isGet) return html(editPage(r));
    const f = await formFields(req);
    const v = validateListing(f, testLoop); if (!v.ok) return html(editPage(r, f, v.error), 422);
    const rl = await builderCall(env, { op: "rate", owner, ip: await h.clientIp(req) });
    if (!rl.ok) return html(editPage(r, f, `Too many tries. Wait about ${Math.ceil((rl.retryAfter || 60) / 60)} minutes and try again.`), 429);
    const c = await check(v.rec.mcp);
    if (c.status !== "working" && c.status !== "auth") return html(editPage(r, f, c.reason + " Your listing was not changed."), 422);
    const sv = await builderCall(env, { op: "save", owner, slug, rec: Object.assign(v.rec, { status: c.status, tools: c.tools || 0, tool_names: c.tool_names || [], transport: c.transport, checked_at: Date.now() }) });
    if (!sv.ok) return html(editPage(r, f, sv.error === "dup_mcp" ? "That MCP URL is already listed by another builder. Your listing was not changed." : "Your listing was not changed."), 409);
    return redirect(`/builders/${slug}/?saved=1`);
  }
  if (parts[2] === "remove" && req.method === "POST") {
    const f = await formFields(req);
    if (f.confirm !== "yes") return html(editPage(r, null, "Tick the box to confirm removal."), 422);
    await builderCall(env, { op: "remove", owner, slug });
    await h.track(req, env, "builder_removed", {});
    return redirect("/builders/list/?removed=1");
  }
  return nf();
}
// Cron: recheck a small batch of listings that were last checked over a week ago.
export async function builderRecheck(env, opts = {}) {
  await ensureSeed(env);
  const due = ((await builderCall(env, { op: "due", batch: BLD.recheckBatch, force: !!opts.force })).list) || [];
  const out = [];
  for (const d of due) { const c = await checkMcp(d.mcp, { fetch: opts.fetch }); const r = await builderCall(env, { op: "recheck", slug: d.slug, check: c }); out.push({ slug: d.slug, status: c.status, hidden: !!(r && r.hidden) }); }
  return out;
}
