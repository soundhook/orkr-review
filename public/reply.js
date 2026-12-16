/* ORKr: Check it reply helpers. Plain functions, no storage, no network.
   parseItems(text): the numbered items in an agent's result, each with its heading line and the lines under it.
   readReply(reply): does a reply name numbered items ("Do 2, 5 and 8", "items 2 and 5", "3") or is it free text?
   planReply(reply, result): both together, so the app knows which tasks to make and which numbers had no item. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.OrkrReply = api;
})(typeof self !== "undefined" ? self : this, function () {
  const START = /^ {0,3}(?:#{1,6}\s*)?(?:[-*+]\s+)?(?:\*\*|__)?\s*(?:(?:idea|item|option|task|step|suggestion|number|no\.?|#)\s*)?(\d{1,2})\s*(?:[.):]|\s[-\u2013\u2014]\s|(?=\*\*|__))\s*(.*)$/i;
  const STOP = /^ {0,3}(?:#{1,6}\s+(?!\d)|-{3,}\s*$|\*{3,}\s*$|_{3,}\s*$)/;
  function cleanInline(s) {
    return String(s || "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/`+/g, "").replace(/\s+/g, " ").trim();
  }
  // The heading line becomes the task title: bold text if the line opens with it, else the line. Trailing colon or period dropped.
  function titleOf(rest) {
    let s = String(rest || "").trim();
    const bold = /^(?:\*\*|__)(.+?)(?:\*\*|__)/.exec(s);
    if (bold) s = bold[1];
    s = cleanInline(s).replace(/^(?:\*\*|__)+|(?:\*\*|__)+$/g, "").replace(/[\s:.\-\u2013\u2014]+$/, "").trim();
    if (s.length > 100) {
      const cut = /^(.{12,100}?)(?::\s|\s[-\u2013\u2014]\s)/.exec(s);
      if (cut) s = cut[1].trim();
      else { s = s.slice(0, 100); const sp = s.lastIndexOf(" "); if (sp > 50) s = s.slice(0, sp); s = s.replace(/[\s,;:.\-\u2013\u2014]+$/, ""); }
    }
    return s;
  }
  function parseItems(text) {
    const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n"), items = [], seen = new Set();
    let cur = null;
    const close = () => {
      if (!cur) return;
      const body = cur.body.map((x) => x.trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
      let title = cur.title;
      if (!title) { const first = cur.body.map((x) => x.trim()).find(Boolean); title = titleOf(first || ""); }
      if (title && !seen.has(cur.n)) { seen.add(cur.n); items.push({ n: cur.n, title, body }); }
      cur = null;
    };
    for (const line of lines) {
      const m = START.exec(line);
      if (m && !STOP.test(line)) {
        close(); cur = { n: Number(m[1]), title: titleOf(m[2]), body: [] };
        // "**Title** - the rest": the rest of the heading line is kept as the first line of the task's context.
        const b = /^(?:\*\*|__)(.+?)(?:\*\*|__)\s*[:.\-\u2013\u2014]?\s*(.*)$/.exec(String(m[2] || "").trim());
        if (b && b[2]) cur.body.push(cleanInline(b[2]));
        continue;
      }
      if (STOP.test(line)) { close(); continue; }
      if (cur) cur.body.push(line);
    }
    close();
    // One-line lists (all users): "Here are three: 1. Bandon Dunes 8:10am 2. Pacific Dunes 3. Old Macdonald" has no item at a line
    // start. When nothing was found above, take numbers that count up from 1 inside the text, each followed by ". " or ") ".
    if (!items.length) {
      const flat = String(text || "").replace(/\s+/g, " "), re = /(?:^|\s)(\d{1,2})[.)]\s+(?=\S)/g, hits = [];
      let m;
      while ((m = re.exec(flat))) { if (Number(m[1]) === hits.length + 1) hits.push({ n: hits.length + 1, start: m.index, at: m.index + m[0].length }); }
      if (hits.length >= 2) hits.forEach((h, i) => {
        const seg = flat.slice(h.at, i + 1 < hits.length ? hits[i + 1].start : flat.length).trim(), title = titleOf(seg);
        if (title) items.push({ n: h.n, title, body: "" });
      });
    }
    return items;
  }
  const FILLER = /\b(?:looks?|good|nice|love|perfect|cool|awesome|sounds|ahead|please|pls|plz|do|does|go|going|with|only|just|start|take|run|try|pick|choose|let'?s|lets|and|then|also|the|these|those|ideas?|items?|options?|numbers?|nos?|number|on|for|me|want|next|first|ok|okay|yes|yep|great|thanks|thank|you|now|them|ones?|from|list|all|of|to|through|thru)\b/gi;
  function readReply(reply) {
    const text = String(reply || "").trim();
    if (!text) return { kind: "empty", nums: [] };
    const nums = [], seen = new Set();
    const re = /(?<![\d.\/:$])(\d{1,2})(?:\s*(?:-|\u2013|to|through|thru)\s*(\d{1,2}))?(?![\d%\/:])/gi;
    let m;
    while ((m = re.exec(text))) {
      const a = Number(m[1]), b = m[2] != null ? Number(m[2]) : a;
      if (a < 1 || b < a || b - a > 30) continue;
      for (let n = a; n <= b; n++) if (!seen.has(n)) { seen.add(n); nums.push(n); }
    }
    if (!nums.length) return { kind: "text", nums: [] };
    // Only numbers and small filler words: a list of items. Anything else ("make 5 shorter", "3 sentences") is free text.
    const rest = text.replace(/\d{1,2}/g, " ").replace(FILLER, " ").replace(/[\s,;&+\/#.\-\u2013\u2014:()!]+/g, "");
    return rest ? { kind: "text", nums: [] } : { kind: "numbers", nums };
  }
  function planReply(reply, result) {
    const r = readReply(reply);
    if (r.kind !== "numbers") return { kind: r.kind, picks: [], missing: [] };
    const items = parseItems(result), by = new Map(items.map((x) => [x.n, x]));
    const picks = [], missing = [];
    r.nums.forEach((n) => { if (by.has(n)) picks.push(by.get(n)); else missing.push(n); });
    return { kind: "numbers", picks, missing, found: items.length };
  }
  return { parseItems, readReply, planReply };
});
