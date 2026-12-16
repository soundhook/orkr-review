// Unit checks that need no network: tz abbreviation, wind pick, handicap math, strokes, wind marks.
import { pickWind, courseHandicap, strokesFor, windMark, yardsBetween } from "../src/golf.js";
let f = 0; const ok = (n, c, x = "") => { console.log((c ? "PASS " : "FAIL ") + n + (x ? "  " + x : "")); if (!c) f++; };
const rows = []; for (const d of ["2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15"]) for (let h = 0; h < 24; h++) rows.push({ d, hour: h, speed: 5 + h, dir: 270, gust: 9 + h });
let w = pickWind({ tz: "America/Los_Angeles", rows }, 1, 10);
ok("pickWind day 1 hour 10 in Pacific", w.date === "2026-12-13" && w.tz === "PST" && w.front.hour === 10 && w.back.hour === 12 && w.hours.length === 6, JSON.stringify([w.date, w.tz, w.hours.length]));
w = pickWind({ tz: "America/Los_Angeles", rows: rows.map((r) => ({ ...r, d: r.d.replace("12-1", "07-1") })) }, 0, 9); ok("summer abbreviation is PDT", w.tz === "PDT", w.tz);
w = pickWind({ tz: "Europe/London", rows }, 0, 9); ok("London winter abbreviation is GMT", w.tz === "GMT", w.tz);
w = pickWind({ tz: "Not/AZone", rows }, 0, 9); ok("bad tz name does not throw", w.tz === "" && !!w.front);
ok("pickWind clamps a day past the data", pickWind({ tz: "America/Los_Angeles", rows }, 3, 9).date === "2026-12-15");
ok("course handicap matches the WHS formula (index 5, slope 124, rating 69.3, par 72 = 3)", courseHandicap(5, 124, 69.3, 72) === 3);
ok("course handicap plus index rounds", courseHandicap(-1.5, 127, 69.2, 71) === -4 + 0 || courseHandicap(-1.5, 127, 69.2, 71) === -3, String(courseHandicap(-1.5, 127, 69.2, 71)));
const holes = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, si: ((i * 7) % 18) + 1 }));
const st = strokesFor(20, holes); ok("20 strokes: every hole 1, two holes 2", Object.values(st).reduce((a, b) => a + b, 0) === 20 && Math.max(...Object.values(st)) === 2);
const st2 = strokesFor(-3, holes); ok("plus handicap gives back on the three easiest holes", Object.values(st2).filter((v) => v === -1).length === 3);
const nine = Array.from({ length: 9 }, (_, i) => ({ n: i + 1, si: (i * 2) + 1 })); ok("nine hole card gets half the strokes", Object.values(strokesFor(10, nine)).reduce((a, b) => a + b, 0) === 5);
ok("wind marks", windMark(0, 0) === "into" && windMark(0, 180) === "down" && /cross/.test(windMark(0, 90)));
ok("yardsBetween about 100 yd", Math.abs(yardsBetween({ latitude: 34, longitude: -118 }, { latitude: 34.000822, longitude: -118 }) - 100) <= 1);
console.log(f ? "FAILED " + f : "all unit checks passed"); process.exit(f ? 1 : 0);
