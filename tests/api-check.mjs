// node tests/api-check.mjs <base> <path>  : prints a short summary of one /api/golf response and the day's budget (local test server only).
const [base, p] = process.argv.slice(2); const t = Date.now();
const r = await fetch(base + p); const d = await r.json(); const ms = Date.now() - t;
console.log(p, r.status, ms + "ms", d.status, d.message || "");
if (d.results) console.log(" results", d.results.map((x) => x.id + " " + x.name + " (" + x.city + ")").join(" | "));
if (d.tees) console.log(" tees", d.tees.map((x) => x.name + x.gender).join(","));
if (d.status === "ready" && d.holes) {
  console.log(" ", d.course.name, "|", d.tee.name, "par", d.tee.par, d.tee.yards, "yd", d.tee.rating + "/" + d.tee.slope, JSON.stringify(d.handicap), d.player.teeTime, d.player.tz, JSON.stringify(d.player.target));
  console.log("  holes", d.holes.length, "mapped from tee", d.holes.filter((h) => h.white).length, "strokes on", JSON.stringify(d.holes.filter((h) => h.strokes).map((h) => h.n)), "wind", !!d.wind, "hazard lists", d.holes.filter((h) => h.hazards && h.hazards.length).length);
  const h = d.holes[0]; console.log("  hole1", JSON.stringify({ par: h.par, yards: h.yards, si: h.si, strokes: h.strokes, white: h.white, wind: h.wind, teeDeg: h.teeDeg }));
  if (/latitude|longitude/.test(JSON.stringify(d))) console.log("  LEAK: coordinates in response");
}
const b = await (await fetch(base + "/__budget")).json(); console.log("  budget", JSON.stringify(b.budget));
