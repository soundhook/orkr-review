/* ORKr goal details, This Week and Today's extras (local only, self-reported). Key orkr.week.v1.
   Goal details: area, date, achievement or habit, ranked whys, next steps, reward, habit days.
   This Week: Big 3, review (wins, % on last week's Big 3, keep/change), recharge picks.
   Today: Daily Big 3 (linked to goals), other tasks (done/delegate/waiting/defer), today's win. */
(function (root) {
  "use strict";
  const KEY = "orkr.week.v1";
  const pad = (n) => String(n).padStart(2, "0");
  const dayKey = (d) => { const x = new Date(d || Date.now()); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
  const weekKey = (d) => { const x = new Date(d || Date.now()); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return dayKey(x); };
  const addDays = (k, n) => { const x = new Date(`${k}T12:00:00`); x.setDate(x.getDate() + n); return dayKey(x); };
  const rid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const clip = (t, n) => String(t == null ? "" : t).replace(/\s+/g, " ").trim().slice(0, n);
  const WHYS = ["Health", "Energy", "Family", "Freedom", "Joy", "Confidence", "Money", "Growth", "Peace", "Fun"];
  const KEEP = ["Big 3 first", "Morning focus", "Overnight tasks", "Check-ins", "Fewer meetings", "Early night"];
  const RECHARGE = { sleep: { e: "😴", l: "Sleep", opts: ["In bed by 10:30", "8 hours", "No screens at night"] }, move: { e: "🚶", l: "Move", opts: ["Walk 20 min", "Gym 3x", "Stretch daily"] }, connect: { e: "💬", l: "Connect", opts: ["Call a friend", "Date night", "Family dinner"] } };
  const STATES = { todo: { e: "○", l: "To do" }, done: { e: "✅", l: "Done" }, delegate: { e: "👥", l: "Delegate" }, wait: { e: "⏳", l: "Waiting" }, defer: { e: "➡️", l: "Defer" } };
  const MAX_BIG = 3, MAX_STEPS = 5, MAX_OTHER = 8;

  function load(raw) {
    let s = null; try { s = typeof raw === "string" ? JSON.parse(raw) : raw; } catch (e) { s = null; }
    if (!s || typeof s !== "object") s = {};
    return { v: 1, meta: s.meta && typeof s.meta === "object" ? s.meta : {}, weeks: s.weeks && typeof s.weeks === "object" ? s.weeks : {}, days: s.days && typeof s.days === "object" ? s.days : {} };
  }
  function meta(s, gid) {
    if (!s.meta[gid]) s.meta[gid] = { area: null, due: "", kind: "achieve", whys: [], steps: [], reward: "", habit: {} };
    const m = s.meta[gid]; m.whys = m.whys || []; m.steps = m.steps || []; m.habit = m.habit || {}; return m;
  }
  const setField = (s, gid, k, v) => { const m = meta(s, gid); if (k === "kind") m.kind = v === "habit" ? "habit" : "achieve"; else if (k === "due") m.due = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ""; else if (k === "reward") m.reward = clip(v, 80); else if (k === "area") m.area = v; return m; };
  // Ranked whys: tap order is the rank, tap again to drop. Max 3.
  function toggleWhy(s, gid, w) { const m = meta(s, gid), i = m.whys.indexOf(w); if (i >= 0) m.whys.splice(i, 1); else if (m.whys.length < 3) m.whys.push(w); return m.whys; }
  function addStep(s, gid, text) { const m = meta(s, gid), t = clip(text, 100); if (!t) throw new Error("EMPTY"); if (m.steps.length >= MAX_STEPS) throw new Error("MAX_STEPS"); const st = { id: rid("s"), text: t, done: false }; m.steps.push(st); return st; }
  function toggleStep(s, gid, sid) { const st = meta(s, gid).steps.find((x) => x.id === sid); if (st) st.done = !st.done; return st; }
  function removeStep(s, gid, sid) { const m = meta(s, gid); m.steps = m.steps.filter((x) => x.id !== sid); }
  function habitToggle(s, gid, dk) { const m = meta(s, gid), k = dk || dayKey(); if (m.habit[k]) delete m.habit[k]; else m.habit[k] = 1; return !!m.habit[k]; }
  function habitStreak(s, gid, now) { const m = meta(s, gid); let k = dayKey(now), n = 0; if (!m.habit[k]) k = addDays(k, -1); while (m.habit[k]) { n++; k = addDays(k, -1); } return n; }
  // Grid: the last `weeks` weeks, Monday first, each day { k, on, future, today }.
  function habitGrid(s, gid, now, weeks) { const m = meta(s, gid), t = dayKey(now), start = addDays(weekKey(now), -7 * ((weeks || 4) - 1)), out = [];
    for (let w = 0; w < (weeks || 4); w++) { const row = []; for (let d = 0; d < 7; d++) { const k = addDays(start, w * 7 + d); row.push({ k, on: !!m.habit[k], future: k > t, today: k === t }); } out.push(row); } return out; }
  // Achievement progress: next steps + the goal's tasks (self-reported).
  function progress(s, g) { const m = meta(s, g.id), subs = (g.subtasks || []); const total = m.steps.length + subs.length, done = m.steps.filter((x) => x.done).length + subs.filter((x) => x.done).length; return { done, total, pct: total ? Math.round((done / total) * 100) : 0 }; }
  function nextStep(s, gid) { const st = meta(s, gid).steps.find((x) => !x.done); return st ? st.text : ""; }

  const week = (s, wk) => { const k = wk || weekKey(); if (!s.weeks[k]) s.weeks[k] = { big3: [], wins: "", keep: [], change: [], recharge: {} }; return s.weeks[k]; };
  const day = (s, dk) => { const k = dk || dayKey(); if (!s.days[k]) s.days[k] = { big3: [], other: [], win: "" }; return s.days[k]; };
  function addBig(list, text, gid) { const t = clip(text, 120); if (!t) throw new Error("EMPTY"); if (list.length >= MAX_BIG) throw new Error("MAX_BIG"); const it = { id: rid("b"), text: t, gid: gid || null, state: "todo", pct: 0 }; list.push(it); return it; }
  const addWeekBig = (s, text, gid, now) => addBig(week(s, weekKey(now)).big3, text, gid);
  const addDayBig = (s, text, gid, now) => addBig(day(s, dayKey(now)).big3, text, gid);
  function addOther(s, text, now) { const d = day(s, dayKey(now)), t = clip(text, 120); if (!t) throw new Error("EMPTY"); if (d.other.length >= MAX_OTHER) throw new Error("MAX_OTHER"); const it = { id: rid("o"), text: t, state: "todo" }; d.other.push(it); return it; }
  function findItem(s, id) { for (const k of Object.keys(s.days)) { const d = s.days[k]; const it = d.big3.concat(d.other).find((x) => x.id === id); if (it) return it; } for (const k of Object.keys(s.weeks)) { const it = s.weeks[k].big3.find((x) => x.id === id); if (it) return it; } return null; }
  function setState(s, id, st) { const it = findItem(s, id); if (!it || !STATES[st]) return null; it.state = it.state === st && st !== "todo" ? "todo" : st; if (it.pct != null && it.state === "done") it.pct = 100; return it; }
  function removeItem(s, id) { Object.values(s.days).forEach((d) => { d.big3 = d.big3.filter((x) => x.id !== id); d.other = d.other.filter((x) => x.id !== id); }); Object.values(s.weeks).forEach((w) => { w.big3 = w.big3.filter((x) => x.id !== id); }); }
  // Deferred tasks roll to today (not done, not already here).
  function rollDeferred(s, now) { const t = dayKey(now), d = day(s, t); let n = 0;
    Object.keys(s.days).filter((k) => k < t).forEach((k) => s.days[k].other.forEach((x) => { if (x.state === "defer" && !x.rolled && d.other.length < MAX_OTHER) { x.rolled = true; d.other.push({ id: rid("o"), text: x.text, state: "todo" }); n++; } })); return n; }
  // Weekly review: last week's Big 3 with % sliders.
  const lastWeek = (s, now) => { const k = addDays(weekKey(now), -7); return s.weeks[k] ? s.weeks[k] : null; };
  function setPct(s, id, pct) { const it = findItem(s, id); if (!it) return null; it.pct = Math.max(0, Math.min(100, Math.round(+pct || 0))); if (it.pct === 100) it.state = "done"; return it; }
  function toggleKeep(s, label, now) { const w = week(s, weekKey(now)); if (w.keep.includes(label)) { w.keep = w.keep.filter((x) => x !== label); w.change.push(label); } else if (w.change.includes(label)) w.change = w.change.filter((x) => x !== label); else w.keep.push(label); return w.keep.includes(label) ? "keep" : w.change.includes(label) ? "change" : null; }
  function pickRecharge(s, cat, opt, now) { const w = week(s, weekKey(now)); if (!RECHARGE[cat]) return null; w.recharge[cat] = w.recharge[cat] === opt ? null : opt; return w.recharge[cat]; }
  // "More done": tasks your team finished this week (from the goal tasks you marked done).
  function teamDoneThisWeek(goals, now) { const wk = weekKey(now); let n = 0, me = 0; (goals || []).forEach((g) => (g.subtasks || []).forEach((t) => { if (t.done && t.done_at && weekKey(t.done_at) === wk) { if (t.who === "agent") n++; else me++; } })); return { team: n, me }; }
  function prune(s, now) { const cut = addDays(dayKey(now), -70); Object.keys(s.days).forEach((k) => { if (k < cut) delete s.days[k]; }); Object.keys(s.weeks).forEach((k) => { if (k < cut) delete s.weeks[k]; }); }

  const API = { KEY, WHYS, KEEP, RECHARGE, STATES, MAX_BIG, dayKey, weekKey, addDays, load, meta, setField, toggleWhy, addStep, toggleStep, removeStep, habitToggle, habitStreak, habitGrid, progress, nextStep,
    week, day, addWeekBig, addDayBig, addOther, findItem, setState, removeItem, rollDeferred, lastWeek, setPct, toggleKeep, pickRecharge, teamDoneThisWeek, prune };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  root.OrkrWeek = API;
})(typeof window !== "undefined" ? window : globalThis);
