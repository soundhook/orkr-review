/* Golf Organizer page (all users). Course search and plans come from /api/golf/* (GolfKit and Open-Meteo, fetched on the server).
   The round tracker saves to localStorage after every tap, so it survives reloads and dead zones. Course data kept on this phone is dropped after 24 hours.
   Nothing here sends anything unless the person taps "Send my round to ORKr", which adds one note to their own ORKr goal. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const LONG = 190; // rule of thumb shown on the page
  const DAY = 24 * 3600 * 1000;
  const CLUBS = ["Dr", "3w", "Hy", "3i", "4i", "5i", "6i", "7i", "8i", "9i", "PW", "GW", "SW", "LW"];
  const LONG_CLUBS = new Set(["Hy", "3i", "4i", "5i"]);
  const BALLS = ["Pro V1", "Pro V1x", "TP5", "Chrome Soft"];
  const EXAMPLE = { id: "2562", name: "Oak Creek Golf Club", city: "Irvine", state: "CA", tee: "White", g: "M" };
  const PREFS = "orkr.golf.prefs.v2", PLAN = "orkr.golf.plan24h.v2:", ROUND = "orkr.golf.round.v2:";
  let D = null, player = null, key = null, R = null, cur = 1, carry = null, ball = "", sel = null, tees = [], teePick = null, seq = 0, lastQ = "", lastStep = "";

  // ---------- this phone's saved choices (not course data) ----------
  const validCarry = (n) => Number.isInteger(n) && n >= 100 && n <= 400 ? n : null;
  const cleanBall = (s) => String(s || "").replace(/<[^>]*>/g, "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
  function prefs() { try { const p = JSON.parse(localStorage.getItem(PREFS)); return p && typeof p === "object" ? p : {}; } catch (e) { return {}; } }
  const pad2 = (n) => String(n).padStart(2, "0");
  const dateFor = (off) => { const d = new Date(); d.setDate(d.getDate() + off); return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); };
  // The day is saved as a calendar date, so a round planned for tomorrow is "Today" tomorrow and the same round is found again.
  function dayFromDate(s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) return 0; for (let i = 0; i <= 3; i++) if (dateFor(i) === s) return i; return 0; }
  function savePrefs() {
    const p = { teeDate: dateFor(parseInt($("day-in").value, 10) || 0), id: sel && sel.id, name: sel && sel.name, city: sel && sel.city, state: sel && sel.state, tee: teePick && teePick.name, g: teePick && teePick.g, index: $("idx-in").value, carry, ball, hour: $("hour-in").value };
    try { localStorage.setItem(PREFS, JSON.stringify(p)); } catch (e) {}
  }
  // Course data kept on this phone for at most 24 hours (GolfKit terms). Older copies and old formats are removed on every visit.
  function purge() {
    try {
      for (const k of Object.keys(localStorage)) {
        if (!k.startsWith("orkr.golf.plan24h.")) continue;
        let c = null; try { c = JSON.parse(localStorage.getItem(k)); } catch (e) {}
        if (!k.startsWith(PLAN) || !c || !(Date.now() - c.at < DAY)) localStorage.removeItem(k);
      }
    } catch (e) {}
  }
  const track = (n, p) => { try { if (window.plausible) window.plausible(n, p ? { props: p } : undefined); } catch (e) {} };

  // ---------- helpers for the plan text ----------
  const side = (s) => s === "center" ? "in the middle" : s;
  const yd = (n) => n + " yd";
  const hz = (x) => (x.kind === "water" ? (x.penalty ? x.penalty + " stake water" : "water") : "bunker") + " " + side(x.side) + " " + x.reach + " to " + x.carry;
  const N = () => D.holes.length;
  const hourLab = (hr) => (hr % 12 || 12) + " " + (hr < 12 ? "AM" : "PM");
  function teeWhen() {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})/.exec(player.teeTime || ""); if (!m) return "";
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + ", " + hourLab(Number(m[4])) + (player.tz ? " " + player.tz : "");
  }
  const teeLabel = (t) => t.name + (t.g === "F" && tees.some((x) => x.g === "M" && x.name.toLowerCase() === t.name.toLowerCase()) ? " (women)" : t.g === "F" ? " (women)" : "");

  function holePlan(h) {
    const out = [], drive = carry, w = h.white, tn = player.tee.toLowerCase();
    if (!w) {
      out.push("No " + tn + " tee box is mapped here, so there are no distances from your tee. Scorecard: " + yd(h.yards) + ".");
      const m = [];
      if (h.mapped.bunkers) m.push(h.mapped.bunkers + " bunker" + (h.mapped.bunkers > 1 ? "s" : ""));
      if (h.mapped.water) m.push(h.mapped.water + " water");
      out.push(m.length ? "Mapped on the hole: " + m.join(" and ") + ". Look at the hole sign on the tee." : "No hazards mapped on this hole.");
      return { lines: out, left: null };
    }
    const hzs = h.hazards || [], nearGreen = hzs.filter((x) => x.carry >= w.front - 25);
    let left = null;
    if (h.par === 3) {
      out.push("Center " + yd(w.center) + ", front " + w.front + ", back " + w.back + ".");
      out.push(nearGreen.length ? "Around the green: " + nearGreen.map(hz).join("; ") + "." : "No mapped hazards around the green.");
      left = w.center;
    } else {
      if (drive) {
        const zone = hzs.filter((x) => x.reach <= drive + 15 && x.carry >= drive - 45 && x.carry < w.front - 25);
        if (w.front <= drive + 10) out.push("Front of the green is " + yd(w.front) + ", inside a " + drive + " yd drive. Decide on the tee: go for it or lay back.");
        if (zone.some((x) => x.side === "center" || x.kind === "water")) {
          const z = zone.find((x) => x.side === "center" || x.kind === "water");
          out.push("Off the tee: " + hz(z) + " sits in driver range. Stop short of " + z.reach + " or carry " + z.carry + ".");
        } else if (zone.length) {
          const L = zone.filter((x) => x.side === "left").length, Rr = zone.filter((x) => x.side === "right").length;
          out.push("Off the tee: " + zone.map(hz).join("; ") + " in the landing area. " + (L > Rr ? "Favor the right side." : Rr > L ? "Favor the left side." : "Pick a line between them."));
        } else out.push("Off the tee: no mapped hazards in the landing area for a " + drive + " yd drive.");
      }
      if (!drive) { out.push("Center " + yd(w.center) + " from the tee, front " + w.front + ", back " + w.back + "."); if (nearGreen.length) out.push("Around the green: " + nearGreen.map(hz).join("; ") + "."); }
      else {
        left = Math.max(0, w.center - drive);
        if (h.par === 4) out.push("About " + yd(left) + " left to the center (center " + w.center + " from the tee).");
        else out.push(left <= 250 ? "About " + yd(left) + " left to the center in two. Reachable if the drive finds the short grass." : "About " + yd(left) + " left after the drive. Lay up to a number you like.");
        if (nearGreen.length) out.push("Around the green: " + nearGreen.map(hz).join("; ") + ".");
      }
    }
    const water = hzs.filter((x) => x.kind === "water" && !nearGreen.includes(x));
    if (water.length && h.par !== 3) out.push("Water on the hole: " + water.map(hz).join("; ") + ".");
    return { lines: out, left };
  }
  const windWord = (m) => m ? (m === "into" ? "Into the wind" : m === "down" ? "Downwind" : "Wind " + m) : null;
  const windTip = (m) => m === "into" ? "Club up and keep it lower." : m === "down" ? "Less club. It will run." : m ? "Aim off a little and let it ride the wind." : "";

  // ---------- plan rendering ----------
  function renderHead() {
    if (!D) return;
    const c = D.course, parts = [player.tee + " tees"];
    if (player.index != null) parts.push("Index " + player.index);
    if (carry) parts.push("Driver carry " + carry + " yd");
    if (ball) parts.push("Ball: " + ball);
    parts.push(teeWhen());
    $("plan-head").innerHTML = "<h2>" + esc(c.name) + "</h2><p class=\"g-small g-muted\">" + esc(c.city + (c.state ? ", " + c.state : "")) + "</p><p class=\"g-headline\" id=\"head-line\">" + esc(parts.filter(Boolean).join(" · ")) + "</p>";
  }
  function renderCourse() {
    const c = D.course, t = D.tee, hc = D.handicap, strokes = D.holes.filter((h) => h.strokes).map((h) => h.n);
    $("course-box").innerHTML = [
      ["Course", esc(c.name), esc(c.city + (c.state ? ", " + c.state : "") + (c.access ? " · " + c.access : ""))],
      [esc(t.name) + " tees", "Par " + t.par, t.yards + " yd" + (t.outYards != null && N() > 9 ? " · out " + t.outYards + ", in " + t.inYards : "")],
      ["Rating / slope", t.rating + " / " + t.slope, "from GolfKit"],
      ["Course handicap", hc ? hc.course : "Add your index", hc ? "from index " + hc.index : "in You and your round"],
      ["Strokes", hc ? (strokes.join(", ") || "none") : "Add your index", hc ? "holes where you get a stroke" : "to see them"]
    ].map((r) => '<div class="g-stat"><span>' + r[0] + "</span><b>" + r[1] + "</b><span>" + r[2] + "</span></div>").join("");
    $("player-box").innerHTML = [
      ["Tees", player.tee], ["Handicap index", player.index == null ? "not entered" : player.index],
      ["Tee time", teeWhen()], ["Ball", ball || "not entered"],
      ["Score to beat", player.target.total + (N() > 9 ? " (" + player.target.front + " front, " + player.target.back + " back)" : "") + ", " + player.target.basis]
    ].map((r) => "<li><b>" + esc(r[0]) + ":</b> " + esc(r[1]) + "</li>").join("");
    const lt = (iso) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    $("fetched").textContent = "Course data fetched " + lt(D.fetchedAt) + (D.windAt ? ". Wind fetched " + new Date(D.windAt).toLocaleString("en-US", { hour: "numeric", minute: "2-digit" }) + "." : ".") + " Times shown in your phone's time zone.";
  }
  function renderWind() {
    const W = D.wind;
    if (!W) { $("wind-box").innerHTML = '<p class="g-muted">Wind is not available right now. Check again closer to the tee time.</p>'; return; }
    const card = (d) => { const a = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(d / 45) % 8]; return a + " (" + d + "°)"; };
    $("wind-box").innerHTML = '<p class="g-small">Front nine marked for ' + (W.front ? hourLab(W.front.hour) : "the tee time") + (N() > 9 ? ", back nine for " + (W.back ? hourLab(W.back.hour) : "two hours later") : "") + ". Local time at the course" + (W.tz ? " (" + esc(W.tz) + ")" : "") + '. Wind at 10 m, <a href="https://open-meteo.com" rel="noopener">weather data by Open-Meteo.com</a>.</p>' +
      '<table class="g-wtable"><thead><tr><th>Time</th><th>Wind</th><th>From</th><th>Gusts</th></tr></thead><tbody>' +
      W.hours.map((x) => '<tr class="' + ((W.front && x.hour === W.front.hour) || (W.back && x.hour === W.back.hour) ? "now" : "") + '"><td>' + hourLab(x.hour) + "</td><td>" + x.speed + " mph</td><td>" + card(x.dir) + "</td><td>" + x.gust + " mph</td></tr>").join("") + "</tbody></table>";
  }
  function renderHoles() {
    const longs = [];
    $("holes-box").innerHTML = D.holes.map((h) => {
      const p = holePlan(h), isLong = p.left != null && p.left >= LONG && (h.par !== 5 || p.left <= 250);
      if (isLong) longs.push(h);
      const wm = h.wind && (h.wind.approach && h.par !== 3 && h.wind.approach !== h.wind.tee ? windWord(h.wind.tee) + " off the tee, " + (windWord(h.wind.approach) || "").toLowerCase() + " on the approach" : windWord(h.wind.tee));
      return '<article class="g-hole" id="hole-' + h.n + '"><div class="g-hh"><span class="g-hn">' + h.n + '</span><span class="g-hm">Par ' + h.par + " · " + (h.white ? h.white.center + " yd from the " + player.tee.toLowerCase() + " box" : h.yards + " yd card") + " · handicap " + h.si + "</span>" +
        (h.strokes ? '<span class="g-dot">Stroke' + (h.strokes > 1 ? "s " + h.strokes : "") + "</span>" : "") + (isLong ? '<span class="g-li">Long iron</span>' : "") + (wm ? '<span class="g-wm">' + esc(wm) + "</span>" : "") + "</div><ul>" +
        p.lines.map((l) => "<li>" + esc(l) + "</li>").join("") + (wm ? "<li>" + esc(windTip(h.wind.approach && h.par !== 3 ? h.wind.approach : h.wind.tee)) + "</li>" : "") + "</ul></article>";
    }).join("");
    if (!carry) { $("longiron-box").innerHTML = '<div class="g-callout" id="carry-empty">Add your driver carry to see long iron holes. Enter it in "Driver carry, yd" near the top.</div>'; }
    else $("longiron-box").innerHTML = '<div class="g-callout"><b>Long iron holes:</b> ' + (longs.length ? longs.map((h) => "hole " + h.n + " (about " + Math.max(0, h.white.center - carry) + " yd in" + (h.par === 5 ? ", in two" : "") + ")").join(", ") : "none from the mapped tee boxes") + ". Based on your driver carry of " + carry + " yd.</div>";
  }

  // ---------- round tracker ----------
  const blank = () => ({ v: 1, holes: {}, cur: 1, updated: null, ball: ball || "" });
  function load() {
    try { const r = JSON.parse(localStorage.getItem(key)); if (r && r.v === 1 && r.holes) return r; } catch (e) {}
    // A round started on the first version of this page (Oak Creek, white tees) carries over.
    if (sel && sel.id === EXAMPLE.id && teePick && teePick.name === "White") { try { const r = JSON.parse(localStorage.getItem("orkr.golf.round.v1:oak-creek:" + player.teeTime.slice(0, 10))); if (r && r.v === 1 && r.holes) return r; } catch (e) {} }
    return blank();
  }
  function save() { R.updated = new Date().toISOString(); R.ball = ball || ""; try { localStorage.setItem(key, JSON.stringify(R)); return true; } catch (e) { $("tr-msg") && ($("tr-msg").textContent = "Could not save on this phone. Storage may be blocked."); return false; } }
  const H = (n) => R.holes[n] || (R.holes[n] = {});
  const par = (n) => D.holes.find((h) => h.n === n).par;
  function totals() {
    let f = 0, b = 0, fp = 0, bp = 0, fn = 0, bn = 0;
    for (const h of D.holes) { const s = R.holes[h.n] && R.holes[h.n].score; if (!s) continue; if (h.n <= 9) { f += s; fp += h.par; fn++; } else { b += s; bp += h.par; bn++; } }
    return { f, b, t: f + b, fp, bp, fn, bn };
  }
  function scoreBar() {
    const t = totals(), T = player.target, nine = N() <= 9;
    const cell = (lab, s, n, tgt, parSum, holes) => { const pace = n ? Math.round(tgt * parSum / holes) : 0, diff = s - pace; return '<div class="' + (n ? (diff <= 0 ? "ahead" : "behind") : "") + '"><span>' + lab + " vs " + tgt + "</span><b>" + (n ? s : "0") + "</b><span>" + (n ? n + " hole" + (n > 1 ? "s" : "") + (diff ? ", " + Math.abs(diff) + (diff < 0 ? " under" : " over") + " pace" : ", on pace") : "not started") + "</span></div>"; };
    const outPar = D.tee.outPar ?? D.tee.par, inPar = D.tee.inPar ?? 0, allPar = D.tee.par;
    if (nine) return '<div class="g-score one" id="scorebar">' + cell("Round", t.t, t.fn + t.bn, T.total, t.fp + t.bp, allPar) + "</div>";
    return '<div class="g-score" id="scorebar">' + cell("Front", t.f, t.fn, T.front, t.fp, outPar) + cell("Back", t.b, t.bn, T.back, t.bp, inPar) + cell("Total", t.t, t.fn + t.bn, T.total, t.fp + t.bp, outPar + inPar) + "</div>";
  }
  function btns(field, opts, val, cls) { return '<div class="g-btns" role="group">' + opts.map((o) => { const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return '<button type="button" data-f="' + field + '" data-v="' + esc(v) + '" aria-pressed="' + (String(val) === String(v)) + '"' + (cls && cls(v) ? ' class="' + cls(v) + '"' : "") + ">" + esc(l) + "</button>"; }).join("") + "</div>"; }
  function renderTracker(focus) {
    const n = cur, h = D.holes.find((x) => x.n === n), e = H(n), p = h.par;
    const scores = []; for (let s = Math.max(1, p - 2); s <= p + 4; s++) scores.push(s);
    $("tracker-box").innerHTML = scoreBar() +
      '<div class="g-strip" role="tablist" aria-label="Holes">' + D.holes.map((x) => '<button type="button" data-hole="' + x.n + '" class="' + (x.n === n ? "cur" : R.holes[x.n] && R.holes[x.n].score ? "done" : "") + '" aria-label="Hole ' + x.n + '">' + x.n + "</button>").join("") + "</div>" +
      '<h3 id="tr-hole">Hole ' + n + " · par " + p + (h.white ? " · " + h.white.center + " yd" : "") + "</h3>" +
      '<div class="g-row"><span class="g-lab">Score</span>' + btns("score", scores, e.score) + "</div>" +
      '<div class="g-row"><span class="g-lab">Fairway</span>' + btns("fw", p === 3 ? [["na", "n/a par 3"]] : [["hit", "Hit"], ["left", "Left"], ["right", "Right"]], p === 3 ? "na" : e.fw) + "</div>" +
      '<div class="g-row"><span class="g-lab">Green in regulation</span>' + btns("gir", [["yes", "Yes"], ["short", "Short"], ["long", "Long"], ["left", "Left"], ["right", "Right"]], e.gir) + "</div>" +
      '<div class="g-row"><span class="g-lab">Approach club</span>' + btns("club", CLUBS, e.club, (v) => LONG_CLUBS.has(v) ? "long" : "") + "</div>" +
      '<div class="g-row"><span class="g-lab">Putts</span>' + btns("putts", [0, 1, 2, 3, 4], e.putts) + "</div>" +
      '<div class="g-row"><span class="g-lab">Penalty strokes</span>' + btns("pen", [0, 1, 2], e.pen == null ? "" : e.pen) + "</div>" +
      '<div class="g-row"><label for="tr-note">Note (optional)</label><textarea id="tr-note" maxlength="300" placeholder="Anything to remember">' + esc(e.note || "") + "</textarea></div>" +
      '<div class="g-nav"><button type="button" class="g-act" data-go="-1"' + (n === 1 ? " disabled" : "") + ">Back</button><button type=\"button\" class=\"g-act primary\" data-go=\"1\">" + (n === N() ? "Round summary" : "Next hole") + "</button></div>" +
      '<p class="g-msg" id="tr-msg" role="status" aria-live="polite"></p>' +
      '<h3>Round summary</h3><div class="g-sum" id="tr-sum">' + esc(summaryText()) + "</div>" +
      '<h3>For UGP</h3><div class="g-sum" id="tr-ugp">' + esc(ugpText()) + "</div>" +
      '<div class="g-acts"><button type="button" class="g-act primary" id="tr-send">Send my round to ORKr</button><button type="button" class="g-act" id="tr-copy">Copy my round</button><button type="button" class="g-act" id="tr-clear">Clear round</button></div><div id="tr-goal"></div><p class="g-msg" id="tr-send-msg" role="status" aria-live="polite"></p>';
    if (focus) { const el = $("tr-hole"); if (el) el.scrollIntoView({ block: "nearest" }); }
  }
  const where = () => D.course.name;
  function summaryText() {
    const t = totals(), played = D.holes.filter((h) => R.holes[h.n] && R.holes[h.n].score);
    if (!played.length) return "No holes entered yet.";
    const fwH = played.filter((h) => h.par !== 3), fwHit = fwH.filter((h) => R.holes[h.n].fw === "hit").length;
    const gir = played.filter((h) => R.holes[h.n].gir === "yes").length, putts = played.reduce((s, h) => s + (R.holes[h.n].putts || 0), 0), pen = played.reduce((s, h) => s + (R.holes[h.n].pen || 0), 0);
    const three = played.filter((h) => (R.holes[h.n].putts || 0) >= 3).map((h) => h.n);
    const T = player.target, nine = N() <= 9;
    const lines = [where() + ", " + player.tee + " tees, " + player.teeTime.slice(0, 10)];
    if (ball) lines.push("Ball: " + ball);
    lines.push(nine ? "Total " + t.t + " (target " + T.total + ") after " + played.length + " holes" : "Front " + (t.fn ? t.f : "0") + " (target " + T.front + "), back " + (t.bn ? t.b : "0") + " (target " + T.back + "), total " + t.t + " (target " + T.total + ") after " + played.length + " holes",
      "Fairways " + fwHit + " of " + fwH.length + ", greens " + gir + " of " + played.length + ", putts " + putts + ", penalty strokes " + pen);
    if (three.length) lines.push("Three putts: hole " + three.join(", "));
    const notes = played.filter((h) => R.holes[h.n].note).map((h) => "Hole " + h.n + ": " + R.holes[h.n].note);
    if (notes.length) lines.push("Notes:", ...notes);
    return lines.join("\n");
  }
  function ugpText() {
    const played = D.holes.filter((h) => R.holes[h.n] && R.holes[h.n].score);
    if (!played.length) return "Fills in as you play: long iron approaches, misses by direction, and three putts to work on with the TrackMan.";
    const out = [];
    const li = played.filter((h) => LONG_CLUBS.has(R.holes[h.n].club));
    if (li.length) { const hit = li.filter((h) => R.holes[h.n].gir === "yes").length; out.push("Long iron approaches: " + hit + " of " + li.length + " greens (" + li.map((h) => "hole " + h.n + " " + R.holes[h.n].club + " " + (R.holes[h.n].gir || "?")).join(", ") + ")"); }
    const miss = {}; played.forEach((h) => { const g = R.holes[h.n].gir; if (g && g !== "yes") miss[g] = (miss[g] || 0) + 1; });
    const mk = Object.keys(miss).sort((a, b) => miss[b] - miss[a]); if (mk.length) out.push("Approach misses: " + mk.map((k) => miss[k] + " " + k).join(", "));
    const fw = {}; played.forEach((h) => { const f = R.holes[h.n].fw; if (f === "left" || f === "right") fw[f] = (fw[f] || 0) + 1; });
    if (fw.left || fw.right) out.push("Drives missed: " + (fw.left || 0) + " left, " + (fw.right || 0) + " right");
    const three = played.filter((h) => (R.holes[h.n].putts || 0) >= 3).length; if (three) out.push("Three putts: " + three);
    return out.length ? out.join("\n") : "Nothing flagged yet.";
  }
  function roundText() { return "Golf Organizer: my round at " + where() + (ball ? "\nBall: " + ball : "") + "\n\n" + summaryText() + "\n\nFor UGP\n" + ugpText(); }
  async function copyRound(msgEl) {
    const t = roundText();
    try { await navigator.clipboard.writeText(t); msgEl.textContent = "Copied. Paste it anywhere you like."; track("golf_copy"); }
    catch (e) { msgEl.innerHTML = 'Copy is blocked here. Select the text below and copy it.<textarea readonly style="margin-top:6px">' + esc(t) + "</textarea>"; }
  }
  function goals() { try { const s = JSON.parse(localStorage.getItem("orkr.ritual.v1")); return (s && Array.isArray(s.goals) ? s.goals : []).filter((g) => g && g.id && g.text && !g.archived && !g.deleted).map((g) => ({ id: g.id, text: g.text })); } catch (e) { return []; } }
  async function sendRound() {
    const msg = $("tr-send-msg"), box = $("tr-goal");
    if (!D.holes.some((h) => R.holes[h.n] && R.holes[h.n].score)) { msg.textContent = "Enter at least one hole first."; return; }
    msg.textContent = "Checking your ORKr sign in...";
    let signed = false;
    try { const r = await fetch("/api/plan/touch", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" }); const j = await r.json(); signed = !!(j && j.plan); } catch (e) { signed = false; }
    if (!signed) { msg.innerHTML = 'You are not signed in to ORKr on this browser. <a href="/">Open ORKr</a> to start a plan, or copy your round instead.'; box.innerHTML = '<div class="g-acts"><button type="button" class="g-act" id="tr-copy2">Copy my round</button></div>'; return; }
    const gs = goals(), pick = $("tr-goal-pick");
    if (gs.length > 1 && !pick) { box.innerHTML = '<div class="g-row"><label for="tr-goal-pick">Add it to which goal?</label><select id="tr-goal-pick">' + gs.map((g) => '<option value="' + esc(g.id) + '"' + (/golf/i.test(g.text) ? " selected" : "") + ">" + esc(g.text) + "</option>").join("") + '<option value="">Not under a goal</option></select></div><div class="g-acts"><button type="button" class="g-act primary" id="tr-send-go">Send</button></div>'; msg.textContent = ""; return; }
    const goal_id = pick ? pick.value : gs.length === 1 ? gs[0].id : "";
    msg.textContent = "Sending...";
    try {
      const r = await fetch("/api/plan/golf-round", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "Round at " + where() + " " + player.teeTime.slice(0, 10), text: roundText(), goal_id }) });
      const j = await r.json();
      if (r.ok && j.ok) { msg.innerHTML = 'Sent. It is a note on your goal in ORKr. <a href="/">Open ORKr</a>'; box.innerHTML = ""; track("golf_send"); }
      else msg.textContent = (j && j.error) || "Could not send. Your round is still saved here.";
    } catch (e) { msg.textContent = "No connection. Your round is still saved here. Try again later."; }
  }
  function onTap(ev) {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.pick) return pickCourse(JSON.parse(b.dataset.pick));
    if (b.dataset.tee) { const [name, g] = b.dataset.tee.split("|"); teePick = { name, g }; renderTees(); savePrefs(); return; }
    if (b.dataset.ball != null && b.closest("#ball-chips")) { $("ball-in").value = b.dataset.ball; setBall(b.dataset.ball); return; }
    if (b.id === "go") return makePlan();
    if (!D || !R) return;
    if (b.dataset.hole) { cur = Number(b.dataset.hole); R.cur = cur; save(); renderTracker(true); return; }
    if (b.dataset.go) { const n = cur + Number(b.dataset.go); if (n >= 1 && n <= N()) { cur = n; R.cur = cur; save(); renderTracker(true); } else if (n > N()) $("tr-sum").scrollIntoView({ block: "center" }); return; }
    if (b.dataset.f) {
      const e = H(cur), f = b.dataset.f, raw = b.dataset.v, v = ["score", "putts", "pen"].includes(f) ? Number(raw) : raw;
      e[f] = e[f] === v ? (f === "fw" && raw === "na" ? v : undefined) : v;
      if (par(cur) === 3) e.fw = "na";
      save(); renderTracker(false); return;
    }
    if (b.id === "tr-copy" || b.id === "tr-copy2") return copyRound($("tr-send-msg"));
    if (b.id === "tr-send" || b.id === "tr-send-go") return sendRound();
    if (b.id === "tr-clear") { if (confirm("Clear every hole in this round?")) { R = blank(); cur = 1; save(); renderTracker(true); } }
  }
  function refreshBallViews() {
    const chips = $("ball-chips"); if (chips) chips.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.ball.toLowerCase() === ball.toLowerCase())));
    if (!D) return;
    renderHead(); const pb = $("player-box"); if (pb) renderCourse();
    if (R) { save(); const s = $("tr-sum"); if (s) s.textContent = summaryText(); }
  }
  function setBall(v) { ball = cleanBall(v); savePrefs(); refreshBallViews(); }
  function renderCarry() { const el = $("carry-in"); if (el && document.activeElement !== el) el.value = carry == null ? "" : String(carry); const note = $("carry-note"); if (note) note.textContent = carry ? "Saved on this phone. Long iron holes use " + carry + " yd." : "No number yet. Add your driver carry to see long iron holes."; }
  function onInput(ev) {
    const id = ev.target.id;
    if (id === "carry-in") {
      const raw = ev.target.value.trim(), n = raw === "" ? null : parseInt(raw, 10);
      carry = raw === "" ? null : validCarry(n); savePrefs();
      const note = $("carry-note"); if (note) note.textContent = raw && !carry ? "Enter a carry between 100 and 400 yards." : carry ? "Saved on this phone. Long iron holes use " + carry + " yd." : "No number yet. Add your driver carry to see long iron holes.";
      if (D) { renderHoles(); renderHead(); }
    } else if (id === "ball-in") setBall(ev.target.value);
    else if (id === "idx-in" || id === "hour-in" || id === "day-in") savePrefs();
    else if (id === "tr-note" && R) { H(cur).note = ev.target.value.slice(0, 300); save(); const s = $("tr-sum"); if (s) s.textContent = summaryText(); }
  }

  // ---------- course search and plan loading ----------
  const say = (id, t) => { const el = $(id); if (el) el.textContent = t || ""; };
  async function getJson(u) { const r = await fetch(u, { credentials: "same-origin" }); return r.json(); }
  async function search(ev) {
    ev.preventDefault();
    const q = $("q").value.trim(); lastQ = q;
    $("results").innerHTML = "";
    if (q.length < 2) { say("q-msg", "Type at least two letters of the course name."); return; }
    say("q-msg", "Searching..."); $("q-go").disabled = true;
    let j = null;
    try { j = await getJson("/api/golf/search?q=" + encodeURIComponent(q)); } catch (e) { j = null; }
    $("q-go").disabled = false;
    if (q !== lastQ) return;
    if (!j) { say("q-msg", "No connection. Try again when you have signal."); return; }
    track("golf_search");
    if (j.status !== "ready") { say("q-msg", j.message || "No courses matched. Try a shorter name, or add the city."); return; }
    say("q-msg", j.results.length === 1 ? "1 course found. Tap it." : j.results.length + " courses found. Tap yours.");
    $("results").innerHTML = j.results.map((c) => '<li><button type="button" class="g-res" data-pick="' + esc(JSON.stringify({ id: c.id, name: c.name, city: c.city, state: c.state })) + '"' + (c.geo ? "" : " disabled") + '><b>' + esc(c.name) + "</b><span>" + esc([c.city, c.state].filter(Boolean).join(", ") + (c.access ? " · " + c.access : "") + (c.geo ? "" : " · no hole map yet")) + "</span></button></li>").join("");
  }
  function showSel() { $("course-sel").innerHTML = sel ? "Selected: <b>" + esc(sel.name) + "</b>" + (sel.city ? ", " + esc(sel.city + (sel.state ? ", " + sel.state : "")) : "") : ""; }
  function renderTees() {
    const box = $("tee-box");
    if (!tees.length) { box.innerHTML = '<span class="g-muted g-small">' + (sel ? "Loading tees..." : "Pick a course first.") + "</span>"; return; }
    box.innerHTML = tees.map((t) => '<button type="button" data-tee="' + esc(t.name + "|" + t.g) + '" aria-pressed="' + (!!teePick && teePick.name === t.name && teePick.g === t.g) + '">' + esc(teeLabel(t)) + "</button>").join("");
  }
  async function loadMeta(pre, tries) {
    const my = ++seq;
    say("plan-msg", tries ? "Loading the course..." : ""); tees = []; renderTees();
    let j = null;
    try { j = await getJson("/api/golf/course/" + sel.id); } catch (e) { j = null; }
    if (my !== seq) return false;
    const noTees = () => { $("tee-box").innerHTML = '<span class="g-muted g-small">Tees are not available right now.</span>'; };
    if (!j) { say("plan-msg", "No connection. Try again when you have signal."); noTees(); return false; }
    if (j.status === "busy" && (tries || 0) < 8) { say("plan-msg", "Loading the course..."); await new Promise((r) => setTimeout(r, 3000)); return my === seq ? loadMeta(pre, (tries || 0) + 1) : false; }
    if (j.status !== "ready") { say("plan-msg", j.message || "Course data is not available right now."); noTees(); return false; }
    sel.name = j.course.name; sel.city = j.course.city; sel.state = j.course.state; showSel();
    tees = j.tees.map((t) => ({ name: t.name, g: t.gender })).sort((x, y) => (x.g === y.g ? 0 : x.g === "M" ? -1 : 1)); // men's sets first, women's after
    const want = pre && pre.tee ? tees.find((t) => t.name.toLowerCase() === String(pre.tee).toLowerCase() && t.g === (pre.g || "M")) : null;
    teePick = want ? { name: want.name, g: want.g } : (sel.id === EXAMPLE.id && tees.find((t) => t.name === EXAMPLE.tee && t.g === EXAMPLE.g)) ? { name: EXAMPLE.tee, g: EXAMPLE.g } : null;
    renderTees(); savePrefs();
    if (!teePick) say("plan-msg", "Pick your tee, then tap Make my plan.");
    return true;
  }
  async function pickCourse(c) {
    $("results").innerHTML = ""; say("q-msg", "");
    sel = { id: String(c.id), name: c.name, city: c.city, state: c.state }; teePick = null; showSel(); track("golf_pick");
    await loadMeta(null, 0);
  }
  function showMsg(t) { say("plan-msg", t); }
  async function makePlan(tries) {
    if (!sel) { showMsg("Search for your course first."); return; }
    if (!teePick) { showMsg("Pick your tee first."); return; }
    const idxRaw = $("idx-in").value.trim(), idx = idxRaw === "" ? null : Number(idxRaw);
    if (idx != null && !(idx >= -10 && idx <= 54)) { showMsg("Enter a handicap index between -10 and 54, or leave it blank."); return; }
    const hour = parseInt($("hour-in").value, 10), day = parseInt($("day-in").value, 10);
    const q = "tee=" + encodeURIComponent(teePick.name) + "&g=" + teePick.g + (idx != null ? "&index=" + idx : "") + "&day=" + day + "&hour=" + hour;
    const my = ++seq; savePrefs();
    if (!tries) lastStep = "";
    showMsg(tries ? "Building the plan for this course" + (lastStep === "tee" ? ", step 2 of 2: reading your tee." : lastStep === "wait" ? ". Someone else just asked for it, so this will be quick." : ", step 1 of 2: mapping the holes.") + " A new course takes about a minute to load. After that it loads right away for everyone for a day." : "Making your plan...");
    $("go").disabled = true;
    let j = null;
    try { j = await getJson("/api/golf/plan/" + sel.id + "?" + q); } catch (e) { j = null; }
    if (my !== seq) return;
    if (j && j.status === "busy" && (tries || 0) < 30) { lastStep = j.step || ""; await new Promise((r) => setTimeout(r, (j.retry || 0) * 1000)); if (my === seq) { $("go").disabled = false; return makePlan((tries || 0) + 1); } return; }
    $("go").disabled = false;
    const PK = PLAN + sel.id;
    if (!j || j.status !== "ready") {
      // Offline, or the day's course lookups are used up: this phone's own copy of the same course and tee, kept no longer than 24 hours (GolfKit terms).
      let c = null; try { c = JSON.parse(localStorage.getItem(PK)); } catch (e) {}
      if (c && Date.now() - c.at < DAY && c.d && c.d.status === "ready" && c.d.player.tee === teePick.name && c.d.player.gender === teePick.g) { j = c.d; j.offline = true; }
      else { try { localStorage.removeItem(PK); } catch (e) {} showMsg(j ? (j.message || "Course data is not available right now. Try again in a little while.") : "No connection, and there is no saved copy of this course on this phone."); return; }
    } else { try { localStorage.setItem(PK, JSON.stringify({ at: Date.parse(j.fetchedAt) || Date.now(), d: j })); } catch (e) {} }
    track("golf_plan");
    show(j);
  }
  function show(j) {
    D = j; player = j.player; showMsg("");
    key = ROUND + sel.id + ":" + teePick.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + teePick.g + ":" + player.teeTime.slice(0, 10);
    R = load(); cur = Math.min(R.cur || 1, N());
    if (R.ball && !ball) { ball = R.ball; $("ball-in").value = ball; }
    $("plan").hidden = false;
    renderHead(); renderCourse(); renderWind(); renderHoles(); renderTracker(false); renderCarry(); refreshBallViews();
    if (D.offline) $("fetched").textContent += " Showing the copy saved on this phone (no connection).";
    document.body.dataset.ready = "1";
  }

  async function init() {
    purge();
    const hs = $("hour-in"); hs.innerHTML = ""; for (let h = 5; h <= 19; h++) { const o = document.createElement("option"); o.value = String(h); o.textContent = hourLab(h); hs.appendChild(o); }
    $("ball-chips").innerHTML = BALLS.map((b) => '<button type="button" data-ball="' + esc(b) + '" aria-pressed="false">' + esc(b) + "</button>").join("");
    const p = prefs(), param = new URLSearchParams(location.search).get("course");
    carry = validCarry(parseInt(p.carry, 10));
    if (carry == null) { try { carry = validCarry(parseInt(localStorage.getItem("orkr.golf.carry.v1:oak-creek"), 10)); } catch (e) {} }
    ball = cleanBall(p.ball); $("ball-in").value = ball;
    $("idx-in").value = p.index != null && p.index !== "" && Number.isFinite(Number(p.index)) ? String(p.index) : "";
    $("hour-in").value = /^\d+$/.test(String(p.hour)) && Number(p.hour) >= 5 && Number(p.hour) <= 19 ? String(p.hour) : "9";
    $("day-in").value = String(dayFromDate(p.teeDate)); renderCarry(); refreshBallViews();
    let pre = null;
    if (param === "oak-creek" || (!param && !p.id) ) { sel = { id: EXAMPLE.id, name: EXAMPLE.name, city: EXAMPLE.city, state: EXAMPLE.state }; pre = { tee: p.id === EXAMPLE.id && p.tee ? p.tee : EXAMPLE.tee, g: p.id === EXAMPLE.id && p.g ? p.g : EXAMPLE.g }; }
    else if (param && /^[0-9]{1,8}$/.test(param)) { sel = { id: param, name: "", city: "", state: "" }; pre = p.id === param ? { tee: p.tee, g: p.g } : null; }
    else if (p.id) { sel = { id: String(p.id), name: p.name || "", city: p.city || "", state: p.state || "" }; pre = { tee: p.tee, g: p.g }; }
    showSel();
    if (sel) {
      const ok = await loadMeta(pre, 0);
      if (ok && teePick) makePlan(0);
      else if (!ok) { // No signal (or today's lookups are used up): this phone's own copy of the course, if it is under 24 hours old.
        let c = null; try { c = JSON.parse(localStorage.getItem(PLAN + sel.id)); } catch (e) {}
        if (c && Date.now() - c.at < DAY && c.d && c.d.status === "ready") { teePick = { name: c.d.player.tee, g: c.d.player.gender }; tees = [teePick]; renderTees(); makePlan(0); }
      }
    }
  }
  document.addEventListener("click", onTap); document.addEventListener("input", onInput); document.addEventListener("change", onInput);
  $("q-form").addEventListener("submit", search);
  init();
})();
