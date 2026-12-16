/* ORKr voice task (all users). Turns what a person said into a task line, notes, a due day and an Urgent flag.
   Runs only in the browser. No audio is kept and nothing is sent anywhere by this file. The speech itself is turned
   into text by the phone or browser (Apple on iPhone and Mac Safari, Google in Chrome). No ORKr or xAI key is used. */
(function (root) {
  "use strict";
  const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const MON_RX = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
  const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fourteen: 14, thirty: 30 };
  const ORDW = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, "twenty-first": 21, "twenty first": 21, "twenty-second": 22, "twenty second": 22, "twenty-third": 23, "twenty third": 23, "twenty-fourth": 24, "twenty fourth": 24, "twenty-fifth": 25, "twenty fifth": 25, "twenty-sixth": 26, "twenty sixth": 26, "twenty-seventh": 27, "twenty seventh": 27, "twenty-eighth": 28, "twenty eighth": 28, "twenty-ninth": 29, "twenty ninth": 29, thirtieth: 30, "thirty-first": 31, "thirty first": 31 };
  const ORD_RX = "(" + Object.keys(ORDW).sort((a, b) => b.length - a.length).map((k) => k.replace(" ", "[ -]")).join("|") + ")";
  const LEAD = "(?:by|on|due|due on|due by|before|until|till|for|no later than)";
  const TOD = "(?:\\s+(?:morning|afternoon|evening|night))?";
  const p2 = (n) => String(n).padStart(2, "0");
  const iso = (d) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  const noon = (now) => { const d = new Date(now == null ? Date.now() : now); d.setHours(12, 0, 0, 0); return d; };
  const plus = (now, n) => { const d = noon(now); d.setDate(d.getDate() + n); return d; };
  const monIdx = (s) => MONTHS.findIndex((m) => m.startsWith(String(s).toLowerCase().replace(".", "").slice(0, 3)));
  const num = (s) => { s = String(s).toLowerCase(); return /^\d+$/.test(s) ? parseInt(s, 10) : NUMW[s] || 0; };
  const ordDay = (s) => { s = String(s).toLowerCase().replace(/\s+/g, " "); if (/^\d/.test(s)) return parseInt(s, 10); return ORDW[s] || ORDW[s.replace("-", " ")] || 0; };
  // A month and day with no year means the next time that day comes (today counts).
  function monthDay(now, m, day, year) {
    const t = noon(now); if (m < 0 || !day || day > 31) return null;
    let d = new Date(year || t.getFullYear(), m, day, 12); if (d.getMonth() !== m) return null;
    if (!year && d < t) d = new Date(t.getFullYear() + 1, m, day, 12);
    return d;
  }
  // "Friday" means the next Friday from today (today if it is Friday). "next Friday" skips to the following week
  // only when the coming Friday is still in this same Monday to Sunday week.
  function weekday(now, name, mod) {
    const t = noon(now), want = DAYS.indexOf(name.toLowerCase().replace(/s$/, "")), have = t.getDay();
    let n = (want - have + 7) % 7;
    if (mod === "next") { if (n === 0) n = 7; const mon = (have + 6) % 7; if (mon + n <= 6) n += 7; }
    return plus(now, n);
  }
  // Each rule: a pattern (matched case-insensitively) and a function that returns a Date or null.
  // `anywhere` rules can sit mid-sentence. The others must sit after a lead word (by, on, due...) or at the end of a sentence.
  const RULES = [
    { rx: "(?:the\\s+)?day\\s+after\\s+tomorrow", fn: (n) => plus(n, 2), anywhere: true },
    { rx: "tomorrow(?:\\s+(?:morning|afternoon|evening|night))?", fn: (n) => plus(n, 1), anywhere: true },
    { rx: "(?:today|tonight|this\\s+(?:morning|afternoon|evening)|(?:the\\s+)?end\\s+of\\s+(?:the\\s+)?day|eod)(?!')", fn: (n) => plus(n, 0), anywhere: true },
    { rx: "(?:the\\s+)?end\\s+of\\s+(?:the\\s+|this\\s+)?week", fn: (n) => { const h = noon(n).getDay(); return plus(n, h === 6 ? 1 : h === 0 ? 0 : 5 - h); }, anywhere: true },
    { rx: "next\\s+week", fn: (n) => { const h = noon(n).getDay(); return plus(n, ((8 - h) % 7) || 7); }, anywhere: true },
    { rx: "in\\s+(\\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|fourteen|thirty)\\s+(days?|weeks?)", fn: (n, m) => { const k = num(m[1]); return k ? plus(n, /^w/i.test(m[2]) ? k * 7 : k) : null; }, anywhere: true },
    { rx: "(?:(?:" + "monday|tuesday|wednesday|thursday|friday|saturday|sunday" + "),?\\s+)?" + MON_RX + "\\s+(\\d{1,2}|" + ORD_RX + ")(?:st|nd|rd|th)?(?:,?\\s+(20\\d\\d))?(?![\\d:])", fn: (n, m) => monthDay(n, monIdx(m[1]), ordDay(m[2]), m[4] ? +m[4] : 0), anywhere: true },
    { rx: "(?:the\\s+)?(\\d{1,2}|" + ORD_RX + ")(?:st|nd|rd|th)?\\s+of\\s+" + MON_RX + "(?:,?\\s+(20\\d\\d))?", fn: (n, m) => monthDay(n, monIdx(m[3]), ordDay(m[1]), m[4] ? +m[4] : 0), anywhere: true },
    { rx: "(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?(?![\\d/])", fn: (n, m) => { const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : 0; return monthDay(n, +m[1] - 1, +m[2], y); }, anywhere: true },
    { rx: "(this\\s+coming|this|next|coming)\\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)" + TOD, fn: (n, m) => weekday(n, m[2], /next/i.test(m[1]) && !/coming/i.test(m[1]) ? "next" : ""), anywhere: true },
    { rx: "(monday|tuesday|wednesday|thursday|friday|saturday|sunday)" + TOD, fn: (n, m) => weekday(n, m[1], ""), anywhere: false },
    { rx: "the\\s+(\\d{1,2}|" + ORD_RX + ")(?:st|nd|rd|th)?", fn: (n, m) => { const t = noon(n), d = ordDay(m[1]); if (!d || d > 31) return null; let x = monthDay(n, t.getMonth(), d, t.getFullYear()); if (!x || x < t) { const nm = new Date(t.getFullYear(), t.getMonth() + 1, 1, 12); x = monthDay(n, nm.getMonth(), d, nm.getFullYear()); } return x; }, anywhere: false, needLead: true }
  ];
  function findDue(text, now) {
    for (const r of RULES) {
      // Lead word (optional), the phrase, then a word edge.
      const re = new RegExp("(^|[\\s,(])((?:" + LEAD + "\\s+)?)(" + r.rx + ")(?=$|[\\s.,!?;:)])", "ig");
      let m;
      while ((m = re.exec(text))) {
        const lead = m[2], start = m.index + m[1].length, end = start + m[2].length + m[3].length;
        if (r.needLead && !lead) continue;
        if (!r.anywhere && !lead) { const after = text.slice(end); if (!/^\s*($|[.!?;,])/.test(after)) continue; }
        const inner = new RegExp("^" + r.rx + "$", "i").exec(m[3]);
        const d = inner && r.fn(now, inner);
        if (d && !isNaN(d)) return { due: iso(d), said: text.slice(start, end).trim(), start, end };
      }
    }
    return null;
  }
  const FILLER = /^(?:(?:um+|uh+|er+|okay|ok|so|alright|all right|hey orkr|orkr|hey)[,.]?\s+)+/i;
  const ASK = /^(?:please\s+)?(?:can you\s+)?(?:remind me to|remind me|i need to|i have to|i've got to|i got to|i gotta|i want to|i should|need to|have to|add a task to|add a task|add task to|add task|new task|a task to|task|to-?do)\s*[:,-]?\s+/i;
  const URG = [/,?\s*\b(?:it'?s|this is|that'?s|it is|mark (?:it|this)(?: as)?|make (?:it|this))\s+(?:really\s+|very\s+|super\s+)?(?:urgent|asap|a priority|high priority)\b[.!]?/i, /\b(?:urgent(?:ly)?|asap|a\.s\.a\.p\.?|as soon as possible|right away|high priority)\b[:,]?/i];
  const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const tidy = (s) => String(s || "").replace(/\s+([,.!?;:])/g, "$1").replace(/([,;:])(?=[.!?]|$)/g, "").replace(/\s{2,}/g, " ").replace(/^[\s,.;:-]+/, "").replace(/(?:\s+(?:by|on|due|before|until|till|for|and|the|this|next))+\s*$/i, "").replace(/(?:\s+(?:by|on|due|before|until|till|for|and))+(?=[.!?,;]\s|[.!?,;]$)/gi, "").replace(/[\s,;:-]+$/, "").replace(/^[,;:]\s*/, "").trim();
  // Where a long single sentence splits into a task and notes. Group 1, when present, starts the notes.
  const SPLIT = [/;\s+/, /,?\s+and also\s+/i, /\.?\s+also[,]?\s+/i, /,?\s+(?:note|notes|details)\s*[:,]\s*/i, /,\s+(?:and\s+)?((?:because|so that|make sure|ask|tell|check|remember)\b)/i, /\s+(?:and\s+)?((?:because|so that|make sure|remember to)\b)/i];
  function parse(raw, now) {
    let text = String(raw || "").replace(/[\u2013\u2014]/g, ", ").replace(/\s+/g, " ").trim();
    const out = { task: "", notes: "", due: "", said: "", urgent: false, heard: text };
    if (!text) return out;
    text = text.replace(FILLER, "").replace(ASK, "");
    for (const u of URG) { const m = u.exec(text); if (m) { out.urgent = true; text = (text.slice(0, m.index) + " " + text.slice(m.index + m[0].length)); break; } }
    const f = findDue(text, now);
    if (f) { out.due = f.due; out.said = f.said; text = text.slice(0, f.start) + " " + text.slice(f.end); }
    if (out.urgent && !out.due) { out.due = iso(noon(now)); out.said = "urgent"; }
    text = tidy(text);
    // First sentence is the task. The rest is notes.
    let parts = text.split(/(?<=[.!?])\s+(?=\S)/), task = tidy(parts.shift() || ""), notes = parts.map(tidy).filter(Boolean);
    if (task.length > 70) {
      for (const sp of SPLIT) { const m = sp.exec(task); if (m && m.index >= 12) { const rest = (m[1] || "") + task.slice(m.index + m[0].length); notes.unshift(cap(tidy(rest))); task = tidy(task.slice(0, m.index)); break; } }
    }
    if (task.length > 150) { const cut = task.lastIndexOf(" ", 140); const at = cut > 40 ? cut : 140; notes.unshift(cap(tidy(task.slice(at)))); task = tidy(task.slice(0, at)); }
    out.task = cap(task.replace(/[.]+$/, ""));
    out.notes = notes.filter(Boolean).map((s) => cap(/[.!?]$/.test(s) ? s : s + ".")).join(" ").slice(0, 50000);
    if (!out.task && out.notes) { out.task = out.notes.slice(0, 150).replace(/[.]+$/, ""); out.notes = ""; }
    return out;
  }
  const api = { parse, findDue };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.OrkrVoice = api;
})(typeof window !== "undefined" ? window : globalThis);
