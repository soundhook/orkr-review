/* ORKr backup: Export all your ORKr data as one JSON file and Import it in another browser (or a new preview link).
   Data lives in this browser's localStorage only. The vault is never exported. Works in Node for tests. */
(function (root) {
  "use strict";
  const KEYS = ["orkr.plans.v1", "orkr.notes.v1", "orkr.reminders.v1", "orkr.ui.v1", "orkr.notify.v1", "orkr.ritual.v1", "orkr.track.v1", "orkr.week.v1"];   // never orkr.vault.v1
  const read = (st, k) => { try { return JSON.parse(st.getItem(k)); } catch (e) { return null; } };
  function make(storage, now) {
    const data = {};
    KEYS.forEach((k) => { const v = read(storage, k); if (v != null) data[k] = v; });
    return { app: "ORKr", kind: "backup", format: 1, exported_at: new Date(now || Date.now()).toISOString(), note: "Your ORKr plans, Today's Work goals, goal details, weekly plans, Safe setup track, notes, reminders and settings. The vault is not included.", data };
  }
  const byId = (a, b) => { const m = new Map(); (a || []).forEach((x) => x && m.set(x.id, x)); (b || []).forEach((x) => x && m.set(x.id, x)); return [...m.values()]; };
  // Merge: imported items win by id; nothing else is deleted. Returns counts.
  function apply(storage, obj) {
    if (!obj || obj.app !== "ORKr" || obj.kind !== "backup" || typeof obj.data !== "object") throw new Error("NOT_AN_ORKR_BACKUP");
    const d = obj.data, out = { plans: 0, notes: 0, reminders: 0 };
    if ("orkr.vault.v1" in d) delete d["orkr.vault.v1"];
    [["orkr.plans.v1", "plans"], ["orkr.notes.v1", "notes"], ["orkr.reminders.v1", "reminders"]].forEach(([k, n]) => {
      if (!Array.isArray(d[k])) return;
      storage.setItem(k, JSON.stringify(byId(read(storage, k), d[k]))); out[n] = d[k].length;
    });
    if (d["orkr.ui.v1"] && typeof d["orkr.ui.v1"] === "object") {
      const cur = read(storage, "orkr.ui.v1") || {}, inc = d["orkr.ui.v1"];
      const merged = Object.assign({}, cur, inc, { unlocked: Object.assign({}, cur.unlocked, inc.unlocked), announced: Object.assign({}, cur.announced, inc.announced) });
      storage.setItem("orkr.ui.v1", JSON.stringify(merged));
    }
    // Today's Work: goals merge by id, imported wins.
    if (d["orkr.ritual.v1"] && Array.isArray(d["orkr.ritual.v1"].goals)) {
      const cur = read(storage, "orkr.ritual.v1") || { v: 1, goals: [], dismissed: { day: null, keys: [] } };
      cur.goals = byId(cur.goals, d["orkr.ritual.v1"].goals); storage.setItem("orkr.ritual.v1", JSON.stringify(cur)); out.goals = d["orkr.ritual.v1"].goals.length;
    }
    // Safe setup track: check-offs merge, nothing is unchecked by an import.
    if (d["orkr.track.v1"] && d["orkr.track.v1"].done) {
      const cur = read(storage, "orkr.track.v1") || { v: 1, done: {} };
      cur.done = Object.assign({}, cur.done || {}, d["orkr.track.v1"].done); storage.setItem("orkr.track.v1", JSON.stringify(cur));
    }
    // Goal details, This Week and Today extras: merge by goal / week / day, imported wins.
    if (d["orkr.week.v1"] && typeof d["orkr.week.v1"] === "object") {
      const cur = read(storage, "orkr.week.v1") || {}, inc = d["orkr.week.v1"];
      storage.setItem("orkr.week.v1", JSON.stringify({ v: 1, meta: Object.assign({}, cur.meta, inc.meta), weeks: Object.assign({}, cur.weeks, inc.weeks), days: Object.assign({}, cur.days, inc.days) }));
    }
    if (d["orkr.notify.v1"] != null) storage.setItem("orkr.notify.v1", JSON.stringify(d["orkr.notify.v1"]));
    return out;
  }
  function initUI() {
    const list = document.getElementById("saved-list"); if (!list || document.getElementById("backup-box")) return;
    list.insertAdjacentHTML("afterend", `<div class="backup-box" id="backup-box"><span class="label">Your data</span>
      <p class="d small">Saved only in this browser. To move it to another browser or a new preview link, export it here and import it there. The vault is never exported.</p>
      <div class="row"><button type="button" class="ghost small" id="bk-export">Export JSON</button><label class="ghost small btnlink bk-import">Import JSON<input type="file" id="bk-file" accept="application/json,.json" hidden></label></div></div>`);
    document.getElementById("bk-export").addEventListener("click", () => {
      const txt = JSON.stringify(make(localStorage), null, 2), b = new Blob([txt], { type: "application/json" }), u = URL.createObjectURL(b), a = document.createElement("a");
      a.href = u; a.download = `orkr-backup-${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
    });
    document.getElementById("bk-file").addEventListener("change", async (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      try {
        const r = apply(localStorage, JSON.parse(await f.text()));
        if (window.OrkrApp) window.OrkrApp.toast(`Imported ${r.plans} plans, ${r.notes} notes, ${r.reminders} reminders`);
        setTimeout(() => location.reload(), 900);
      } catch (err) { if (window.OrkrApp) window.OrkrApp.toast("That file isn't an ORKr backup"); }
      e.target.value = "";
    });
  }
  const API = { KEYS, make, apply };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else { root.OrkrBackup = API; document.addEventListener("DOMContentLoaded", initUI); }
})(typeof window !== "undefined" ? window : globalThis);
