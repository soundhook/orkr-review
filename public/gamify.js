/* ORKr game pieces (all users): Donny the smile, the daily streak with one free day off a week, share text and share cards.
   Pure helpers only. simple-ui.js owns the screens. Nothing here sends, posts or calls a server. Real counts only. */
(function () {
  "use strict";
  const p2 = (n) => String(n).padStart(2, "0");
  const dayStr = (ms) => { const x = new Date(ms); return x.getFullYear() + "-" + p2(x.getMonth() + 1) + "-" + p2(x.getDate()); };
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const noon = (d) => new Date(d + "T12:00:00");
  const plus = (d, n) => { const x = noon(d); x.setDate(x.getDate() + n); return dayStr(x.getTime()); };
  // Free day off weeks run Sunday to Saturday, so Saturday and Sunday sit in different weeks: a weekend off keeps the streak.
  const weekOf = (d) => { const x = noon(d); x.setDate(x.getDate() - x.getDay()); return dayStr(x.getTime()); };
  // days: Set or array of YYYY-MM-DD with at least one check-off (or Review notes finished). today: YYYY-MM-DD (the device's day).
  function streak(days, today) {
    const set = new Set(Array.from(days || []).filter((d) => ISO.test(d) && d <= today));
    const activeToday = set.has(today);
    let n = activeToday ? 1 : 0; const used = {}, skips = []; let pend = [];
    const earliest = Array.from(set).sort()[0] || "";
    let d = plus(today, -1);
    for (let i = 0; i < 800 && earliest && d >= earliest; i++, d = plus(d, -1)) {
      if (set.has(d)) { n++; pend.forEach((s) => { used[weekOf(s)] = 1; skips.push(s); }); pend = []; continue; }
      const w = weekOf(d);
      if (used[w] || pend.some((s) => weekOf(s) === w)) break;
      pend.push(d);
    }
    const thisWeek = weekOf(today);
    return { n, activeToday, skips, skipUsedThisWeek: !!used[thisWeek], skipDay: skips.find((s) => weekOf(s) === thisWeek) || "" };
  }
  const clip = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "..." : s; };
  const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
  const SITE = "https://orkr.app";
  const xUrl = (kind) => SITE + "/?utm_source=x&utm_medium=share&utm_campaign=" + encodeURIComponent(kind);
  // First-person post text in the person's own voice. They edit it and post it themselves on X. ORKr never posts.
  function shareText(d) {
    const k = d.k;
    if (k === "task") return "I just finished \"" + clip(d.t, 90) + "\" with @orkrapp." + (d.n > 1 ? " That's " + d.n + " done today." : "") + " Check it out here";
    if (k === "learn") return "I just did a step on \"" + clip(d.g, 60) + "\": " + clip(d.t, 80) + ". Small steps, planned with @orkrapp. Check it out here";
    if (k === "streak") return d.n > 0 ? "Day " + d.n + " of checking things off with @orkrapp." + (d.w ? " " + plural(d.w, "task", "tasks") + " done this week." : "") + " Check it out here" : "Starting a streak of checking things off with @orkrapp. Check it out here";
    if (k === "week") return "This week I finished " + plural(d.w, "task", "tasks") + " with @orkrapp" + (d.a ? ", and my AI agents did " + d.a + " of them for me." : ".") + " Check it out here";
    if (k === "day") return "I checked off everything on today's list with @orkrapp: " + plural(d.n, "task", "tasks") + "." + (d.s > 1 ? " Day " + d.s + " of my streak." : "") + " Check it out here";
    if (k === "goal") return "Working on \"" + clip(d.g, 80) + "\" with @orkrapp. " + d.d + " of " + plural(d.total, "step", "steps") + " done so far. Check it out here";
    return "I am planning my week with @orkrapp. Check it out here";
  }
  function xIntent(d) { return "https://x.com/intent/post?text=" + encodeURIComponent(shareText(d)) + "&url=" + encodeURIComponent(xUrl(d.k)); }
  const b64u = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const unb64u = (s) => decodeURIComponent(escape(atob(String(s).replace(/-/g, "+").replace(/_/g, "/"))));
  // Read-only link for a friend. The card data rides after # so it never reaches a server. No account, no message sent by ORKr.
  function friendLink(d) {
    const o = { k: d.k, n: d.n | 0, w: d.w | 0, a: d.a | 0, s: d.s | 0, d: d.d | 0, total: d.total | 0, g: clip(d.g, 90), t: clip(d.t, 90), day: d.day || "" };
    Object.keys(o).forEach((x) => { if (o[x] === "" || o[x] === 0) delete o[x]; }); o.k = d.k;
    return SITE + "/share/?utm_source=friend&utm_medium=share&utm_campaign=" + encodeURIComponent(d.k) + "#d=" + b64u(JSON.stringify(o));
  }
  function readLink(hash) {
    try { const m = /[#&]d=([A-Za-z0-9_-]{4,2000})/.exec(hash || ""); if (!m) return null; const o = JSON.parse(unb64u(m[1]));
      if (!o || typeof o !== "object" || !/^(task|learn|streak|week|day|goal)$/.test(o.k)) return null;
      const num = (v) => Math.max(0, Math.min(100000, v | 0));
      return { k: o.k, n: num(o.n), w: num(o.w), a: num(o.a), s: num(o.s), d: num(o.d), total: num(o.total), g: clip(o.g, 90), t: clip(o.t, 90), day: ISO.test(o.day || "") ? o.day : "" };
    } catch (e) { return null; }
  }
  // Big number and lines for a card (in app and on the friend page).
  function cardLines(d) {
    if (d.k === "streak") return d.n > 0 ? { big: String(d.n), unit: d.n === 1 ? "day streak" : "day streak", line: d.w ? plural(d.w, "task", "tasks") + " done this week" : "Checking things off every day" } : { big: "Day 1", unit: "", line: "A new streak starts today" };
    if (d.k === "week") return { big: String(d.w), unit: d.w === 1 ? "task done this week" : "tasks done this week", line: d.a ? "AI agents finished " + d.a + " of them" : "Checked off one at a time" };
    if (d.k === "day") return { big: String(d.n), unit: d.n === 1 ? "task, all done today" : "tasks, all done today", line: d.s > 1 ? "Day " + d.s + " of the streak" : "Everything on today's list" };
    if (d.k === "goal") return { big: d.d + "/" + d.total, unit: "steps done", line: clip(d.g, 60) };
    if (d.k === "learn") return { big: "Step done", unit: "", line: clip(d.t, 60), sub: clip(d.g, 60) };
    return { big: "Done", unit: "", line: clip(d.t, 60), sub: d.n > 1 ? d.n + " done today" : "" };
  }
  // A 1200 x 630 card image. Colors from the app (ORKr blue #1A6BFF), Donny drawn as the smile logo.
  function drawCard(canvas, d, dark) {
    const W = 1200, H = 630, c = canvas.getContext("2d"); canvas.width = W; canvas.height = H;
    const F = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, "Segoe UI", Roboto, sans-serif';
    const bg = dark ? "#0A0B0D" : "#F4F6F8", card = dark ? "#15171B" : "#FFFFFF", ink = dark ? "#F3F5F8" : "#0A0B0D", ink2 = dark ? "#B4BAC4" : "#545A66";
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    const r = 36, x0 = 48, y0 = 48, w = W - 96, h = H - 96; c.fillStyle = card; c.beginPath(); c.moveTo(x0 + r, y0); c.arcTo(x0 + w, y0, x0 + w, y0 + h, r); c.arcTo(x0 + w, y0 + h, x0, y0 + h, r); c.arcTo(x0, y0 + h, x0, y0, r); c.arcTo(x0, y0, x0 + w, y0, r); c.closePath(); c.fill();
    donny(c, 230, 315, 130);
    const L = cardLines(d); c.fillStyle = ink; c.textBaseline = "alphabetic";
    let fs = 132; c.font = "700 " + fs + "px " + F; while (c.measureText(L.big).width > 700 && fs > 60) { fs -= 8; c.font = "700 " + fs + "px " + F; }
    c.fillText(L.big, 420, 290);
    c.font = "600 44px " + F; c.fillStyle = ink; if (L.unit) c.fillText(fit(c, L.unit, 700), 420, 360);
    c.font = "400 38px " + F; c.fillStyle = ink2; c.fillText(fit(c, L.line || "", 700), 420, L.unit ? 420 : 370);
    if (L.sub) c.fillText(fit(c, L.sub, 700), 420, L.unit ? 470 : 420);
    c.font = "600 32px " + F; c.fillStyle = "#1A6BFF"; c.fillText("orkr.app", 420, 530);
    c.font = "400 28px " + F; c.fillStyle = ink2; c.fillText("Donny says nice work", 600, 530);
    return canvas;
  }
  function fit(c, s, max) { s = String(s); if (c.measureText(s).width <= max) return s; while (s.length > 1 && c.measureText(s + "...").width > max) s = s.slice(0, -1); return s.trim() + "..."; }
  function donny(c, cx, cy, rad) {
    c.fillStyle = "#1A6BFF"; c.beginPath(); c.arc(cx, cy, rad, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "#FFFFFF"; c.lineWidth = rad * 0.16; c.lineCap = "butt"; c.beginPath(); c.arc(cx, cy, rad * 0.52, 0, Math.PI); c.stroke();
  }
  window.OrkrGame = { streak, weekOf, plus, dayStr, shareText, xIntent, xUrl, friendLink, readLink, cardLines, drawCard, clip };
})();
