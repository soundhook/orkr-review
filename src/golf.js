/* Golf Organizer (all users; public page /golf/organizer/). The person searches for a course, picks a tee, and gets a hole by hole plan.
   GolfKit is fetched here on the server with env.GOLFKIT_API_KEY (a Worker secret, never sent to the browser or logged).
   GolfKit terms: real-time display to the end user only, no cache beyond 24 hours. Every GolfKit record lives in the "orkr-golf"
   store object for at most CACHE_MS (23 hours) and is deleted on the first read after that (and by the daily cron sweep).
   Nothing from GolfKit is logged. Costs are bounded three ways: a daily call budget that counts searches and course builds
   (GOLF_DAILY_CALLS), a per IP limit on searches and on new course builds, and the 23 hour cache, so a course that was built
   once is free for everyone until it expires. Calls are reserved up front and unused calls are handed back.
   Three cached records per course so a second tee costs far less than a first one:
     m:<courseId>            course name, place, tee list (get_course, list_tees)
     g:<courseId>            hole geometry shared by every tee: green points, tee box points, bearings (list_holes, get_hole, get_tee_boxes)
     p:<courseId>:<tee>      one tee set: rating, slope, scorecard, hazards from that tee (get_tee_rating, get_tee_scorecard, get_hazard_distances)
   Green distances are computed here from the mapped points (checked against get_green_distances, within a yard), which saves a call per hole.
   Handicap strokes are computed here from the scorecard's stroke index and the World Handicap System formula, applied when the answer is built,
   so a different handicap index never costs a GolfKit call. Wind comes from Open-Meteo (cached WIND_MS). This module never calls a model API.
   Nothing here books, buys, sends, or posts. */
export const GOLF = { name: "orkr-golf", api: "https://api.golfkit.dev/v1/tools/", CACHE_MS: 23 * 3600 * 1000, WIND_MS: 55 * 60 * 1000, LEASE_MS: 90 * 1000,
  DAILY_CALLS: 500, DAILY_WIND: 300, PARALLEL: 6, RESERVE: { search: 1, meta: 2, geo: 40, plan: 22 },
  SEARCH_IP: { max: 15, ms: 10 * 60 * 1000 }, BUILD_IP: { max: 8, ms: 60 * 60 * 1000 }, EXAMPLE: { id: "2562", tee: "White", gender: "M", index: 3.3, day: 1, hour: 9 } };

// The example course. Old links and the first page load use it. Everything about it is still fetched live.
export const GOLF_ALIASES = { "oak-creek": GOLF.EXAMPLE.id };
export const isGolfRoute = (route) => route.startsWith("/api/golf/");

const memStore = new Map();
function memoryStorage() {
  return {
    async get(k) { return memStore.has(k) ? JSON.parse(JSON.stringify(memStore.get(k))) : undefined; },
    async put(k, v) { memStore.set(k, JSON.parse(JSON.stringify(v))); },
    async delete(k) { memStore.delete(k); },
    async list() { return new Map(memStore); }
  };
}
export function resetGolfForTests() { memStore.clear(); }
const ptDay = (now) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(now));
const ttlOf = (k) => (k[0] === "w" ? GOLF.WIND_MS : k[0] === "r" ? GOLF.BUILD_IP.ms : GOLF.CACHE_MS);
const KEY_RE = /^[mgpw]:[a-z0-9:-]{1,70}$/;

// The store object's side. Every read of cached GolfKit data drops anything older than its limit.
export async function golfOp(storage, a) {
  const now = Number(a.now) || Date.now();
  if (a.op === "read") {
    const out = {};
    for (const k of Array.isArray(a.keys) ? a.keys.slice(0, 6) : []) {
      if (!KEY_RE.test(k)) continue;
      const rec = await storage.get(k);
      if (rec && now - rec.at < ttlOf(k)) out[k] = rec; else if (rec) await storage.delete(k);
    }
    return { ok: true, recs: out };
  }
  if (a.op === "lease") {
    const k = "lease:" + String(a.key || "").slice(0, 80), l = await storage.get(k);
    if (l && now - l < GOLF.LEASE_MS) return { ok: false };
    await storage.put(k, now); return { ok: true };
  }
  if (a.op === "release") { await storage.delete("lease:" + String(a.key || "").slice(0, 80)); return { ok: true }; }
  if (a.op === "take") {
    const day = ptDay(now), field = a.kind === "wind" ? "wind" : "calls";
    let b = (await storage.get("budget")) || {}; if (b.day !== day) b = { day, calls: 0, wind: 0, micros: 0, refreshes: 0, searches: 0 };
    const n = Math.max(1, Number(a.n) || 1), cap = Math.max(0, Number(a.cap) || 0);
    if (b[field] + n > cap) return { ok: false, used: b[field], cap };
    b[field] += n; if (a.kind === "search") b.searches = (b.searches || 0) + 1; else if (field === "calls") b.refreshes++;
    await storage.put("budget", b);
    return { ok: true, used: b[field], cap };
  }
  if (a.op === "spend") {
    const b = (await storage.get("budget")) || { day: ptDay(now), calls: 0, wind: 0, micros: 0, refreshes: 0, searches: 0 };
    if (b.day !== ptDay(now)) return { ok: true };
    b.micros += Math.max(0, Number(a.micros) || 0); b.calls = Math.max(0, b.calls - Math.max(0, Number(a.refund) || 0));
    if (a.balance != null) b.balance = a.balance; await storage.put("budget", b); return { ok: true };
  }
  if (a.op === "limit") { // per client limiter: at most max in ms. The key is a hash, never an address.
    if (!/^[a-z]:[a-f0-9]{16}$/.test(a.key || "")) return { ok: false };
    const k = "r:" + a.key, r = await storage.get(k), ms = Math.max(1000, Number(a.ms) || 60000), max = Math.max(1, Number(a.max) || 1);
    if (!r || now - r.at >= ms) { await storage.put(k, { at: now, n: 1 }); return { ok: true }; }
    if (r.n >= max) return { ok: false, retry: Math.ceil((r.at + ms - now) / 1000) };
    r.n++; await storage.put(k, r); return { ok: true };
  }
  if (a.op === "put") { if (!KEY_RE.test(a.key || "")) return { error: "bad key" }; await storage.put(a.key, a.rec); return { ok: true }; }
  if (a.op === "status") { const b = (await storage.get("budget")) || null; return { ok: true, budget: b && b.day === ptDay(now) ? b : null }; }
  if (a.op === "sweep") {
    const all = await storage.list(); let n = 0;
    for (const [k, v] of all) {
      const ttl = KEY_RE.test(k) ? ttlOf(k) : /^r:/.test(k) ? GOLF.BUILD_IP.ms : /^lease:/.test(k) ? GOLF.LEASE_MS : null;
      const at = v && typeof v === "object" ? v.at : v;
      if (ttl && typeof at === "number" && now - at >= ttl) { await storage.delete(k); n++; }
    }
    return { ok: true, removed: n };
  }
  return { error: "unknown op" };
}
export async function golfRun(env, body) {
  if (env && env.STORE) {
    const s = env.STORE.get(env.STORE.idFromName(GOLF.name));
    const r = await s.fetch("https://store/golf-op", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return r.json();
  }
  return golfOp(memoryStorage(), body);
}
export const golfSweep = (env) => golfRun(env, { op: "sweep" }).catch(() => null);

// Geometry helpers. Coordinates stay on the server; the page only gets bearings in degrees and yards.
const rad = (d) => d * Math.PI / 180;
function bearing(a, b) {
  const y = Math.sin(rad(b.longitude - a.longitude)) * Math.cos(rad(b.latitude));
  const x = Math.cos(rad(a.latitude)) * Math.sin(rad(b.latitude)) - Math.sin(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.cos(rad(b.longitude - a.longitude));
  return Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360);
}
export function yardsBetween(a, b) {
  const dl = rad(b.latitude - a.latitude), dn = rad(b.longitude - a.longitude);
  const x = Math.sin(dl / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dn / 2) ** 2;
  return Math.round(2 * 6371000 * Math.asin(Math.sqrt(x)) / 0.9144);
}
function centroid(geom) {
  const ring = geom && geom.type === "Polygon" ? geom.coordinates[0] : geom && geom.type === "MultiPolygon" ? geom.coordinates[0][0] : null;
  if (!ring || !ring.length) return null;
  const pts = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
  return { latitude: pts.reduce((s, p) => s + p[1], 0) / pts.length, longitude: pts.reduce((s, p) => s + p[0], 0) / pts.length };
}
const pt = (p) => p && Number.isFinite(p.latitude) && Number.isFinite(p.longitude) ? { latitude: p.latitude, longitude: p.longitude } : null;
// Into: the shot heads within 45 degrees of where the wind comes from. Down: within 45 degrees of where it blows to. Else cross.
export function windMark(shotDeg, windFromDeg) {
  if (shotDeg == null || windFromDeg == null) return null;
  const d = Math.abs(((shotDeg - windFromDeg + 540) % 360) - 180); // 0 = shot points straight at the wind source
  if (d <= 45) return "into";
  if (d >= 135) return "down";
  const rel = ((windFromDeg - shotDeg + 360) % 360); // wind source to the shot's right (0..180) or left
  return rel < 180 ? "cross from the right" : "cross from the left";
}

// World Handicap System: Index x Slope / 113 + (Course Rating - Par), rounded. Strokes go to the lowest stroke index holes first.
export function courseHandicap(index, slope, rating, par) { return Math.round(index * slope / 113 + (rating - par)); }
export function strokesFor(ch, holes) {
  const n = holes.length, out = {}; if (!n) return out;
  const eff = n === 18 ? ch : Math.round(ch * n / 18); // a nine hole card gets half the strokes
  const order = holes.slice().sort((a, b) => (a.si || 99) - (b.si || 99) || a.n - b.n);
  if (eff >= 0) { const base = Math.floor(eff / n), extra = eff % n; order.forEach((h, i) => { out[h.n] = base + (i < extra ? 1 : 0); }); }
  else { const give = Math.min(n, -eff); order.slice(n - give).forEach((h) => { out[h.n] = -1; }); }
  return out;
}

const newTally = () => ({ calls: 0, micros: 0, balance: null, errors: [], last: 0 });
async function gk(env, tool, body, tally) {
  let res, j = null;
  try { res = await fetch(GOLF.api + tool, { method: "POST", headers: { Authorization: "Bearer " + env.GOLFKIT_API_KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
  catch (e) { tally.calls++; tally.errors.push(tool + " net"); return null; }
  tally.calls++; tally.last = res.status;
  try { j = await res.json(); } catch (e) { j = null; }
  if (j && j.usage) { tally.micros += Number(j.usage.costMicros) || 0; if (j.usage.balanceMicros != null) tally.balance = j.usage.balanceMicros; }
  if (!res.ok || !j) { tally.errors.push(tool + " " + res.status); return null; }
  return j.data || j;
}
async function inBatches(items, fn) { const out = []; for (let i = 0; i < items.length; i += GOLF.PARALLEL) out.push(...await Promise.all(items.slice(i, i + GOLF.PARALLEL).map(fn))); return out; }

const teeSlug = (name, g) => (String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 36) || "tee") + "-" + String(g).toLowerCase();

async function fetchMeta(env, id) {
  const tally = newTally();
  const [course, tees] = await Promise.all([gk(env, "get_course", { courseId: id }, tally), gk(env, "list_tees", { courseId: id }, tally)]);
  if (!course || !course.name) return { error: tally.last === 404 || tally.last === 400 ? "notfound" : "unavailable", tally };
  const list = tees && Array.isArray(tees.tees) ? tees.tees.filter((t) => t && typeof t.name === "string" && (t.gender === "M" || t.gender === "F")).slice(0, 24).map((t) => ({ name: t.name.slice(0, 40), gender: t.gender })) : [];
  return { tally, rec: { course: { id, name: String(course.name).slice(0, 90), city: course.city || "", state: course.state || "", access: course.access || "", geo: course.holeGeometryAvailable !== false,
    holes: course.holes || null, repeated: !!(course.nineHoleCardRepeated || (tees && tees.nineHoleCardRepeated)), location: pt(course) }, tees: list } };
}

async function fetchGeo(env, id) {
  const tally = newTally();
  const list = await gk(env, "list_holes", { courseId: id }, tally);
  const mapped = list && Array.isArray(list.holes) ? list.holes.filter((h) => Number.isInteger(h.number) && h.number >= 1 && h.number <= 18) : [];
  if (!mapped.length) return { error: tally.last === 404 || tally.last === 400 ? "notfound" : "nogeo", tally };
  const holes = await inBatches(mapped, async (m) => {
    const n = m.number, [hole, boxes] = await Promise.all([gk(env, "get_hole", { courseId: id, hole: n }, tally), gk(env, "get_tee_boxes", { courseId: id, hole: n }, tally)]);
    const feats = boxes && boxes.features && Array.isArray(boxes.features.features) ? boxes.features.features : [];
    const line = hole && Array.isArray(hole.centerline) && hole.centerline.length >= 2 ? hole.centerline : null, g = hole && hole.green;
    const cov = m.coverage || {};
    return { n, teeDeg: line ? bearing(line[0], line[1]) : null, appDeg: line ? bearing(line[line.length - 2], line[line.length - 1]) : null, depth: g ? g.depthYards ?? null : null,
      green: g ? { front: pt(g.front), center: pt(g.center), back: pt(g.back) } : null,
      boxes: feats.map((f) => ({ sets: f.properties && Array.isArray(f.properties.teeSets) ? f.properties.teeSets.map((t) => String(t).toLowerCase()) : [], c: centroid(f.geometry) })).filter((b) => b.c && b.sets.length),
      mapped: { bunkers: cov.mappedBunkers ?? null, water: cov.mappedWater ?? null } };
  });
  if (tally.errors.length > 3) return { error: "unavailable", tally };
  return { tally, rec: { holes } };
}

async function fetchPlan(env, id, tee, gender, geo) {
  const tally = newTally(), T = { courseId: id, tee, gender };
  const [rating, card] = await Promise.all([gk(env, "get_tee_rating", T, tally), gk(env, "get_tee_scorecard", T, tally)]);
  if (!card || !Array.isArray(card.holes) || !card.holes.length) return { error: tally.last === 404 || tally.last === 400 ? "notfound" : "unavailable", tally };
  const byN = new Map(geo.holes.map((h) => [h.n, h])), P = Math.max(...geo.holes.map((h) => h.n));
  const phys = (n) => byN.has(n) ? n : ((n - 1) % P) + 1;
  const boxFor = (n) => { const g = byN.get(phys(n)); return g ? g.boxes.find((b) => b.sets.includes(tee.toLowerCase())) || null : null; };
  const need = [...new Set(card.holes.filter((h) => boxFor(h.number)).map((h) => phys(h.number)))];
  const hz = new Map();
  await inBatches(need, async (n) => {
    const c = boxFor(n).c, r = await gk(env, "get_hazard_distances", { courseId: id, hole: n, latitude: c.latitude, longitude: c.longitude }, tally);
    if (r && Array.isArray(r.hazards)) hz.set(n, r.hazards.map((x) => ({ kind: x.kind, penalty: x.penalty || null, side: x.side, reach: x.reachYards, carry: x.carryYards })));
  });
  if (tally.errors.length > 3) return { error: "unavailable", tally };
  const t = card.totals || {};
  const holes = card.holes.map((h) => {
    const g = byN.get(phys(h.number)), b = boxFor(h.number), G = g && g.green;
    const white = b && G && G.front && G.center && G.back ? { front: yardsBetween(b.c, G.front), center: yardsBetween(b.c, G.center), back: yardsBetween(b.c, G.back) } : null;
    return { n: h.number, par: h.par, yards: h.yards, si: h.strokeIndex, white, hazards: white ? hz.get(phys(h.number)) || [] : null };
  });
  return { tally, rec: { tee: { name: tee, gender, par: t.par, yards: t.yards, outPar: t.outPar, inPar: t.inPar, outYards: t.outYards, inYards: t.inYards, rating: rating && rating.courseRating, slope: rating && rating.slopeRating }, holes } };
}

async function fetchWindRows(location) {
  const u = "https://api.open-meteo.com/v1/forecast?latitude=" + location.latitude + "&longitude=" + location.longitude + "&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=mph&timezone=auto&forecast_days=4";
  const res = await fetch(u); if (!res.ok) return null;
  const j = await res.json(); const H = j && j.hourly; if (!H || !Array.isArray(H.time)) return null;
  return { tz: String(j.timezone || "").slice(0, 40), rows: H.time.map((t, i) => ({ d: t.slice(0, 10), hour: Number(t.slice(11, 13)), speed: Math.round(H.wind_speed_10m[i]), dir: Math.round(H.wind_direction_10m[i]), gust: Math.round(H.wind_gusts_10m[i]) })) };
}
export function pickWind(w, day, hour) {
  if (!w || !Array.isArray(w.rows) || !w.rows.length) return null;
  const dates = [...new Set(w.rows.map((r) => r.d))], date = dates[Math.min(day, dates.length - 1)];
  let abbr = ""; try { abbr = (new Intl.DateTimeFormat("en-US", { timeZone: w.tz, timeZoneName: "short" }).formatToParts(new Date(date + "T12:00:00Z")).find((x) => x.type === "timeZoneName") || {}).value || ""; } catch (e) { abbr = ""; }
  const hours = w.rows.filter((r) => r.d === date).map(({ hour: h, speed, dir, gust }) => ({ hour: h, speed, dir, gust }));
  return { date, tz: abbr.slice(0, 8), hours: hours.filter((x) => x.hour >= hour - 1 && x.hour <= hour + 4), front: hours.find((x) => x.hour === hour) || null, back: hours.find((x) => x.hour === hour + 2) || null, source: "Open-Meteo", sourceUrl: "https://open-meteo.com", height: "10 m" };
}

const jsonRes = (obj, status = 200, cache = "no-store") => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", "Cache-Control": cache } });
const SOURCES = ["GolfKit", "OpenStreetMap", "Open-Meteo"];
const hashIp = async (req, tag) => { const b = new TextEncoder().encode("golf-ip:" + (req.headers.get("CF-Connecting-IP") || "local")); const h = await crypto.subtle.digest("SHA-256", b); return tag + ":" + [...new Uint8Array(h)].slice(0, 8).map((x) => x.toString(16).padStart(2, "0")).join(""); };
const capOf = (env) => Number(env && env.GOLF_DAILY_CALLS) || GOLF.DAILY_CALLS;
const MSG = { budget: "Course lookups are used up for today. Courses already loaded still work. New ones come back after midnight Pacific.", slow: "You are going fast. Wait a few minutes and try again.", unavailable: "Course data is not available right now. Try again in a little while.", nogeo: "This course has no hole map yet, so ORKr cannot build a hole by hole plan for it.", notfound: "That course was not found. Search again." };
const fail = (status, extra) => jsonRes({ ok: true, status, message: MSG[status] || "", sources: SOURCES, ...extra }, 200, status === "budget" ? "public, max-age=300" : "no-store");

// One cached record: read it, or build it once (lease), under the daily budget and the client's build limit.
async function ensure(env, req, key, got, reserve, build, ctx) {
  if (got[key]) return { rec: got[key] };
  if (!env || !env.GOLFKIT_API_KEY) return { fail: fail("unavailable") };
  const now = Date.now();
  const lim = await golfRun(env, { op: "limit", key: ctx.ipBuild, max: Number(env && env.GOLF_BUILD_PER_IP) || GOLF.BUILD_IP.max, ms: GOLF.BUILD_IP.ms, now });
  if (!lim.ok) return { fail: fail("slow", { retry: lim.retry || 600 }) };
  const lease = await golfRun(env, { op: "lease", key, now });
  if (!lease.ok) return { fail: jsonRes({ ok: true, status: "busy", retry: 4, step: "wait", sources: SOURCES }) };
  try {
    const take = await golfRun(env, { op: "take", n: reserve, cap: capOf(env), now });
    if (!take.ok) return { fail: fail("budget") };
    const built = await build();
    await golfRun(env, { op: "spend", micros: built.tally.micros, balance: built.tally.balance, refund: Math.max(0, reserve - built.tally.calls), now });
    if (built.error) return { fail: fail(built.error === "notfound" ? "notfound" : built.error === "nogeo" ? "nogeo" : "unavailable") };
    const rec = { at: now, data: built.rec, calls: built.tally.calls, micros: built.tally.micros };
    await golfRun(env, { op: "put", key, rec });
    return { rec, built: true };
  } finally { await golfRun(env, { op: "release", key }); }
}
const publicCourse = (m) => ({ id: m.course.id, name: m.course.name, city: m.course.city, state: m.course.state, access: m.course.access, geo: m.course.geo });
const resolveId = (s) => GOLF_ALIASES[s] || (/^[0-9]{1,8}$/.test(s) ? s : null);

export async function golfRoute(req, env, route, ctx) {
  if (req.method !== "GET") return jsonRes({ error: "method not allowed" }, 405);
  const url = new URL(req.url, "https://orkr.app");
  const now = Date.now();
  if (route === "/api/golf/search") {
    const q = (url.searchParams.get("q") || "").normalize("NFKC").replace(/[^\p{L}\p{N} .,'&-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
    if (q.length < 2) return jsonRes({ ok: true, status: "short", results: [], message: "Type at least two letters of the course name." });
    if (!env || !env.GOLFKIT_API_KEY) return fail("unavailable", { results: [] });
    const lim = await golfRun(env, { op: "limit", key: await hashIp(req, "s"), max: Number(env && env.GOLF_SEARCH_PER_IP) || GOLF.SEARCH_IP.max, ms: GOLF.SEARCH_IP.ms, now });
    if (!lim.ok) return fail("slow", { results: [], retry: lim.retry || 600 });
    const take = await golfRun(env, { op: "take", kind: "search", n: GOLF.RESERVE.search, cap: capOf(env), now });
    if (!take.ok) return fail("budget", { results: [] });
    const tally = newTally(), r = await gk(env, "search_courses", { query: q, limit: 6 }, tally);
    await golfRun(env, { op: "spend", micros: tally.micros, balance: tally.balance, refund: 0, now });
    if (!r) return fail(tally.last === 429 ? "slow" : "unavailable", { results: [] });
    const results = (Array.isArray(r.results) ? r.results : []).slice(0, 6).filter((c) => c && /^[0-9]{1,8}$/.test(String(c.id))).map((c) => ({ id: String(c.id), name: String(c.name || "").slice(0, 90), city: c.city || "", state: c.state || "", access: c.access || "", geo: c.holeGeometryAvailable !== false }));
    return jsonRes({ ok: true, status: results.length ? "ready" : "none", results, sources: SOURCES, message: results.length ? "" : "No courses matched. Try a shorter name, or add the city." });
  }
  const mc = /^\/api\/golf\/course\/([a-z0-9-]{1,60})$/.exec(route), mp = /^\/api\/golf\/plan\/([a-z0-9-]{1,60})$/.exec(route);
  if (!mc && !mp) return jsonRes({ error: "not found" }, 404);
  const id = resolveId((mc || mp)[1]);
  if (!id) return jsonRes({ error: "not found" }, 404);
  const c = { ipBuild: await hashIp(req, "b") };
  const mKey = "m:" + id;
  let { recs } = await golfRun(env, { op: "read", keys: [mKey], now });
  const m = await ensure(env, req, mKey, recs, GOLF.RESERVE.meta, () => fetchMeta(env, id), c);
  if (m.fail) return m.fail;
  const meta = m.rec;
  if (!meta.data.course.geo) return fail("nogeo", { course: publicCourse(meta.data) });
  if (mc) return jsonRes({ ok: true, status: "ready", course: publicCourse(meta.data), tees: meta.data.tees, fetchedAt: new Date(meta.at).toISOString(), sources: SOURCES }, 200, "private, max-age=60");

  // Plan: tee, handicap index, driver carry (page only), and when the round starts.
  const p = url.searchParams, d = GOLF.EXAMPLE, isEx = id === d.id;
  const teeName = (p.get("tee") || (isEx ? d.tee : "")).slice(0, 40), gender = (p.get("g") || "M").toUpperCase() === "F" ? "F" : "M";
  const tee = meta.data.tees.find((t) => t.name.toLowerCase() === teeName.toLowerCase() && t.gender === gender);
  if (!tee) return jsonRes({ ok: true, status: "badtee", message: "Pick a tee from the list for this course.", course: publicCourse(meta.data), tees: meta.data.tees, sources: SOURCES });
  const rawIdx = p.get("index"), idx = rawIdx == null || rawIdx === "" ? (isEx && p.get("tee") == null ? d.index : null) : Number(rawIdx);
  const index = idx != null && Number.isFinite(idx) && idx >= -10 && idx <= 54 ? Math.round(idx * 10) / 10 : null;
  const day = Math.min(3, Math.max(0, parseInt(p.get("day"), 10) || (isEx && p.get("day") == null ? d.day : 0))), hr = parseInt(p.get("hour"), 10);
  const hour = Number.isInteger(hr) && hr >= 5 && hr <= 19 ? hr : d.hour;
  const gKey = "g:" + id, pKey = "p:" + id + ":" + teeSlug(tee.name, tee.gender), wKey = "w:" + id;
  ({ recs } = await golfRun(env, { op: "read", keys: [gKey, pKey, wKey], now }));
  // GolfKit answers about one call a second, so a new course is built over two requests (holes, then your tee) to stay well inside any proxy timeout.
  const g = await ensure(env, req, gKey, recs, GOLF.RESERVE.geo, () => fetchGeo(env, id), c);
  if (g.fail) return g.fail;
  if (g.built && !recs[pKey]) return jsonRes({ ok: true, status: "busy", retry: 0, step: "tee", sources: SOURCES });
  const pl = await ensure(env, req, pKey, recs, GOLF.RESERVE.plan, () => fetchPlan(env, id, tee.name, tee.gender, g.rec.data), c);
  if (pl.fail) return pl.fail;
  let wind = recs[wKey] || null;
  if (!wind && meta.data.course.location) {
    const lease = await golfRun(env, { op: "lease", key: wKey, now });
    if (lease.ok) {
      try {
        const take = await golfRun(env, { op: "take", kind: "wind", n: 1, cap: Number(env && env.GOLF_DAILY_WIND) || GOLF.DAILY_WIND, now });
        if (take.ok) { const w = await fetchWindRows(meta.data.course.location).catch(() => null); if (w) { wind = { at: now, data: w }; await golfRun(env, { op: "put", key: wKey, rec: wind }); } }
      } finally { await golfRun(env, { op: "release", key: wKey }); }
    }
  }
  const W = pickWind(wind && wind.data, day, hour), geoBy = new Map(g.rec.data.holes.map((h) => [h.n, h])), P = Math.max(...g.rec.data.holes.map((h) => h.n));
  const T = pl.rec.data.tee, card = pl.rec.data.holes;
  const ch = index != null && T.slope && T.rating != null && T.par ? courseHandicap(index, T.slope, T.rating, T.par) : null;
  const str = ch != null ? strokesFor(ch, card.map((h) => ({ n: h.n, si: h.si }))) : {};
  const holes = card.map((h) => {
    const gh = geoBy.get(geoBy.has(h.n) ? h.n : ((h.n - 1) % P) + 1) || {};
    const w = W ? (h.n <= 9 ? W.front : W.back) : null;
    const tdeg = gh.teeDeg ?? null, adeg = gh.appDeg ?? null;
    return { n: h.n, par: h.par, yards: h.yards, si: h.si, strokes: Math.max(0, str[h.n] || 0), giveBack: (str[h.n] || 0) < 0, teeDeg: tdeg, appDeg: adeg, depth: gh.depth ?? null, white: h.white, hazards: h.hazards,
      mapped: gh.mapped || { bunkers: null, water: null }, wind: w ? { tee: h.par === 3 ? windMark(adeg ?? tdeg, w.dir) : windMark(tdeg, w.dir), approach: windMark(adeg, w.dir) } : null };
  });
  const par = T.par, tgtTotal = ch != null ? par + ch : par, outPar = T.outPar ?? par, tgtFront = ch != null ? outPar + Math.round(ch / 2) : outPar;
  const at = Math.min(meta.at, g.rec.at, pl.rec.at), pad = (n) => String(n).padStart(2, "0");
  const out = { ok: true, status: "ready", sources: SOURCES, course: publicCourse(meta.data), tee: T, handicap: ch != null ? { index, course: ch, playing: ch } : null,
    player: { tee: tee.name, gender: tee.gender, index, day, hour, teeTime: (W ? W.date : ptDay(now + day * 86400000)) + "T" + pad(hour) + ":00", tz: W ? W.tz : "", target: { front: tgtFront, back: tgtTotal - tgtFront, total: tgtTotal, basis: ch != null ? "par plus course handicap" : "par" } },
    holes, wind: W, fetchedAt: new Date(at).toISOString(), windAt: wind ? new Date(wind.at).toISOString() : null,
    attribution: { golfkit: "Course data from GolfKit", osm: "© OpenStreetMap contributors", osmLicense: "https://www.openstreetmap.org/copyright", weather: "Weather data by Open-Meteo.com" } };
  return jsonRes(out, 200, "private, max-age=60");
}
