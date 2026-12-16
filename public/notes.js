/* ORKr ideas notes. Plain localStorage, works in the browser (window.OrkrNotes) and in Node (tests). */
(function (root) {
  "use strict";
  const KEY = "orkr.notes.v1";
  const newId = () => "note-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  function cleanTags(t) {
    const arr = Array.isArray(t) ? t : String(t || "").split(/[,\s]+/);
    return [...new Set(arr.map((x) => String(x).trim().toLowerCase().replace(/^#+/, "").replace(/[^a-z0-9-]/g, "")).filter(Boolean))].slice(0, 8);
  }
  function createNotesStore(storage, key) {
    key = key || KEY;
    const read = () => { try { const v = JSON.parse(storage.getItem(key)); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
    const write = (list) => { storage.setItem(key, JSON.stringify(list)); return list; };
    const sort = (list) => list.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.updated_at).localeCompare(String(a.updated_at)));
    return {
      key,
      list(filter) {
        let l = read();
        if (filter && filter.tag) l = l.filter((n) => (n.tags || []).includes(filter.tag));
        if (filter && filter.planId) l = l.filter((n) => n.planId === filter.planId);
        return sort(l);
      },
      get(id) { return read().find((n) => n.id === id) || null; },
      add(input) {
        const body = String((input && input.body) || "").trim();
        if (!body) throw new Error("EMPTY_NOTE");
        const now = new Date().toISOString();
        const note = { id: newId(), title: String(input.title || "").trim().slice(0, 120), body: body.slice(0, 50000), tags: cleanTags(input.tags), pinned: !!input.pinned,
          planId: input.planId || null, planTitle: input.planId ? String(input.planTitle || "").slice(0, 200) : "", created_at: now, updated_at: now };
        // An agent's note (from sync) also keeps text and the fields the Plan list reads, so a suggested task shows there.
        if (input.source === "agent") {
          note.source = "agent"; note.text = note.body; note.as_task = input.as_task === true;
          ["from", "at", "goal_id", "needed_by"].forEach((k) => { if (typeof input[k] === "string" && input[k]) note[k] = input[k].slice(0, k === "needed_by" ? 40 : 200); });
          if (input.urgent === true) note.urgent = true; if (input.top3 === true) note.top3 = true;
        }
        write([note, ...read()]);
        return note;
      },
      update(id, patch) {
        const list = read(); const n = list.find((x) => x.id === id); if (!n) return null;
        if ("body" in patch) { const b = String(patch.body || "").trim(); if (!b) throw new Error("EMPTY_NOTE"); n.body = b.slice(0, 50000); }
        if ("title" in patch) n.title = String(patch.title || "").trim().slice(0, 120);
        if ("tags" in patch) n.tags = cleanTags(patch.tags);
        if ("pinned" in patch) n.pinned = !!patch.pinned;
        if ("planId" in patch) { n.planId = patch.planId || null; n.planTitle = patch.planId ? String(patch.planTitle || n.planTitle || "").slice(0, 200) : ""; }
        n.updated_at = new Date().toISOString();
        write(list); return n;
      },
      togglePin(id) { const n = this.get(id); return n ? this.update(id, { pinned: !n.pinned }) : null; },
      remove(id) { const list = read(); const next = list.filter((n) => n.id !== id); write(next); return next.length < list.length; },
      tags() { return [...new Set(read().flatMap((n) => n.tags || []))].sort(); }
    };
  }
  const API = { createNotesStore, cleanTags, KEY };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.OrkrNotes = API;
})(typeof window !== "undefined" ? window : globalThis);
