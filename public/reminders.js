/* ORKr reminders: localStorage CRUD, plan suggestions, and calendar export (.ics, Google, Outlook web).
   Browser (window.OrkrReminders) and Node (tests). Reminders can link to a plan, a task, or a note. Never to the vault. */
(function (root) {
  "use strict";
  const KEY = "orkr.reminders.v1";
  const REPEATS = { none: "Does not repeat", daily: "Daily", weekly: "Weekly", monthly: "Monthly" };
  const LINK_TYPES = ["plan", "task", "note"];   // vault is deliberately not linkable
  const newId = () => "rem-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const pad = (n) => String(n).padStart(2, "0");

  // ---------- dates: reminders keep local wall-clock time "YYYY-MM-DDTHH:MM" ----------
  function parseLocal(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(s || ""));
    if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], 0, 0);
    return isNaN(d) ? null : d;
  }
  const toLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  function addMonthsClamped(d, n) {
    const day = d.getDate(); const x = new Date(d.getFullYear(), d.getMonth() + n, 1, d.getHours(), d.getMinutes());
    const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); x.setDate(Math.min(day, last)); return x;
  }
  function step(d, repeat) {
    if (repeat === "daily") return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, d.getHours(), d.getMinutes());
    if (repeat === "weekly") return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7, d.getHours(), d.getMinutes());
    if (repeat === "monthly") return addMonthsClamped(d, 1);
    return null;
  }
  // due within the next 24h = "soon"; in the past and not done = "overdue"
  function status(r, now) {
    now = now || new Date();
    if (r.done) return "done";
    const d = parseLocal(r.when); if (!d) return "upcoming";
    const diff = d - now;
    if (diff < 0) return "overdue";
    if (diff <= 24 * 3600 * 1000) return "soon";
    return "upcoming";
  }

  function cleanLink(l) {
    if (!l || !LINK_TYPES.includes(l.type) || !l.id) return null;
    return { type: l.type, id: String(l.id).slice(0, 80), label: String(l.label || "").slice(0, 200), planId: l.planId ? String(l.planId).slice(0, 80) : undefined };
  }
  function cleanInput(input, base) {
    const out = Object.assign({}, base);
    if ("title" in input) { const t = String(input.title || "").trim(); if (!t) throw new Error("EMPTY_TITLE"); out.title = t.slice(0, 160); }
    if ("when" in input) { if (!parseLocal(input.when)) throw new Error("BAD_DATE"); out.when = toLocal(parseLocal(input.when)); }
    if ("repeat" in input) out.repeat = REPEATS[input.repeat] ? input.repeat : "none";
    if ("details" in input) out.details = String(input.details || "").slice(0, 1000);
    if ("minutes" in input) out.minutes = Math.max(5, Math.min(480, parseInt(input.minutes, 10) || 30));
    if ("link" in input) { if (input.link && input.link.type && !LINK_TYPES.includes(input.link.type)) throw new Error("BAD_LINK"); out.link = cleanLink(input.link); }
    if ("sourceKey" in input) out.sourceKey = input.sourceKey ? String(input.sourceKey).slice(0, 160) : null;
    return out;
  }

  function createRemindersStore(storage, key) {
    key = key || KEY;
    const read = () => { try { const v = JSON.parse(storage.getItem(key)); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
    const write = (l) => { storage.setItem(key, JSON.stringify(l)); return l; };
    return {
      key,
      list() { return read().sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || String(a.when).localeCompare(String(b.when))); },
      get(id) { return read().find((r) => r.id === id) || null; },
      add(input) {
        if (!input || !("title" in input) || !("when" in input)) throw new Error("MISSING_FIELDS");
        const now = new Date().toISOString();
        const r = cleanInput(Object.assign({ repeat: "none", details: "", minutes: 30, link: null, sourceKey: null }, input),
          { id: newId(), done: false, created_at: now, updated_at: now, notified_for: null });
        write([...read(), r]); return r;
      },
      update(id, patch) {
        const list = read(); const i = list.findIndex((r) => r.id === id); if (i < 0) return null;
        const r = cleanInput(patch, list[i]);
        if ("when" in patch) { r.done = false; r.notified_for = null; }
        r.updated_at = new Date().toISOString(); list[i] = r; write(list); return r;
      },
      // One-off: marked done. Repeating: moves to the next date after now.
      complete(id, now) {
        now = now || new Date();
        const list = read(); const r = list.find((x) => x.id === id); if (!r) return null;
        if (r.repeat === "none") r.done = true;
        else { let d = parseLocal(r.when); do { d = step(d, r.repeat); } while (d <= now); r.when = toLocal(d); r.notified_for = null; }
        r.updated_at = new Date().toISOString(); write(list); return r;
      },
      reopen(id) { const list = read(); const r = list.find((x) => x.id === id); if (!r) return null; r.done = false; write(list); return r; },
      markNotified(id) { const list = read(); const r = list.find((x) => x.id === id); if (r) { r.notified_for = r.when; write(list); } return r; },
      remove(id) { const l = read(); const n = l.filter((r) => r.id !== id); write(n); return n.length < l.length; },
      hasSource(k) { return read().some((r) => r.sourceKey === k); },
      counts(now) { const c = { overdue: 0, soon: 0 }; read().forEach((r) => { const s = status(r, now); if (s in c) c[s]++; }); return c; }
    };
  }

  // ---------- suggestions from a plan ----------
  const HORIZON_STEP_DAYS = { days: 2, weeks: 14, months: 28, ongoing: 28 };
  function atTime(d, h, m) { return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m || 0); }
  function suggestForPlan(plan, engine, now) {
    now = now || new Date();
    const out = [], g = plan.goal, planLink = { type: "plan", id: plan.id, label: g.statement };
    // weekly check-in: next Monday at 9:00
    const mon = new Date(now); mon.setDate(now.getDate() + (((8 - now.getDay()) % 7) || 7));
    out.push({ sourceKey: `${plan.id}:checkin`, kind: "Weekly check-in", title: `Weekly check-in: ${g.statement}`, when: toLocal(atTime(mon, 9)), repeat: "weekly", minutes: 15,
      details: "Update your numbers, note what is stuck, and decide one next step for each agent.", link: planLink });
    // first tasks, one per day in setup order, starting tomorrow at 9:00
    plan.agents.forEach((a, i) => {
      const d = new Date(now); d.setDate(now.getDate() + 1 + i);
      out.push({ sourceKey: `${plan.id}:first:${a.role_id}`, kind: "First task", title: `First task: ${a.role}`, when: toLocal(atTime(d, 9)), repeat: "none", minutes: 30,
        details: a.first_task, link: { type: "task", id: a.id, label: `${a.role} first task`, planId: plan.id } });
    });
    // phase milestones, spaced by the time frame
    const phases = engine && engine.phasesFor ? engine.phasesFor(plan) : [];
    const stepDays = HORIZON_STEP_DAYS[g.horizon] || 14;
    phases.slice(1).forEach((p, i) => {
      const d = new Date(now); d.setDate(now.getDate() + stepDays * (i + 1));
      out.push({ sourceKey: `${plan.id}:phase:${p.n}`, kind: "Milestone", title: `Milestone check: ${p.name}`, when: toLocal(atTime(d, 9)), repeat: "none", minutes: 20,
        details: `Are you ready to move to "${p.name}"? ${p.changes || ""}`.trim(), link: planLink });
    });
    return out;
  }

  // ---------- calendar export ----------
  const icsEscape = (s) => String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  // Fold lines at 75 octets (UTF-8), never splitting a character. Continuation lines start with one space.
  function fold(line) {
    const out = []; let cur = "", bytes = 0, limit = 75;
    for (const ch of line) {
      const b = new TextEncoder().encode(ch).length;
      if (bytes + b > limit) { out.push(cur); cur = " "; bytes = 1; limit = 75; }
      cur += ch; bytes += b;
    }
    out.push(cur); return out.join("\r\n");
  }
  const icsLocal = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  const icsUtc = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const RRULE = { daily: "FREQ=DAILY", weekly: "FREQ=WEEKLY", monthly: "FREQ=MONTHLY" };
  function linkText(r) { return r.link ? `\n\nLinked ${r.link.type}: ${r.link.label}` : ""; }
  function veventLines(r, stamp) {
    const start = parseLocal(r.when); const end = new Date(start.getTime() + (r.minutes || 30) * 60000);
    const L = ["BEGIN:VEVENT", `UID:${r.id}@orkr.app`, `DTSTAMP:${icsUtc(stamp)}`,
      // Floating local time: the event stays at the same wall-clock time in the person's calendar, across DST.
      `DTSTART:${icsLocal(start)}`, `DTEND:${icsLocal(end)}`, `SUMMARY:${icsEscape(r.title)}`];
    const desc = (r.details || "") + linkText(r) + "\n\nFrom ORKr (orkr.app)";
    L.push(`DESCRIPTION:${icsEscape(desc.trim())}`);
    if (RRULE[r.repeat]) L.push(`RRULE:${RRULE[r.repeat]}`);
    L.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEscape(r.title)}`, "TRIGGER:-PT10M", "END:VALARM", "END:VEVENT");
    return L;
  }
  function toICS(reminders, stamp) {
    stamp = stamp || new Date();
    const list = Array.isArray(reminders) ? reminders : [reminders];
    const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ORKr//Reminders 1.0//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:ORKr reminders"];
    list.filter((r) => parseLocal(r.when)).forEach((r) => L.push(...veventLines(r, stamp)));
    L.push("END:VCALENDAR");
    return L.map(fold).join("\r\n") + "\r\n";
  }
  function googleUrl(r, tz) {
    const s = parseLocal(r.when), e = new Date(s.getTime() + (r.minutes || 30) * 60000);
    const p = new URLSearchParams({ action: "TEMPLATE", text: r.title, dates: `${icsLocal(s)}/${icsLocal(e)}`, details: ((r.details || "") + linkText(r)).trim() });
    if (tz) p.set("ctz", tz);
    if (RRULE[r.repeat]) p.set("recur", `RRULE:${RRULE[r.repeat]}`);
    return "https://calendar.google.com/calendar/render?" + p.toString();
  }
  // Outlook on the web compose link. It does not accept a repeat rule, so repeats need the .ics file.
  function outlookUrl(r) {
    const s = parseLocal(r.when), e = new Date(s.getTime() + (r.minutes || 30) * 60000);
    const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
    const p = new URLSearchParams({ path: "/calendar/action/compose", rru: "addevent", subject: r.title, startdt: iso(s), enddt: iso(e), body: ((r.details || "") + linkText(r)).trim() });
    return "https://outlook.live.com/calendar/0/deeplink/compose?" + p.toString();
  }

  const API = { createRemindersStore, suggestForPlan, toICS, googleUrl, outlookUrl, status, parseLocal, toLocal, icsEscape, fold, REPEATS, LINK_TYPES, KEY };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.OrkrReminders = API;
})(typeof window !== "undefined" ? window : globalThis);
