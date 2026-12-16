/* ORKr sync bridge (internal). Polls the same-origin server and applies report_status results to
   Today's Work as results on their tasks. Silent for ordinary visitors: it only runs in a browser that
   holds a sync key (opened once with #sync=KEY), on a PREVIEW build, or when asked with ?sync=1.
   Does not claim a live InstaClaw connection. */
(function () {
  "use strict";
  const wantsPrompt = /[?&]sync=1\b|#sync(=|$)/.test(location.search + location.hash);
  let hasKey = false;
  try { hasKey = !!localStorage.getItem("orkr.sync.key"); } catch (e) { /* private mode */ }
  if (!document.querySelector(".preview-badge") && !hasKey && !wantsPrompt) return;

  const $ = (s, el) => (el || document).querySelector(s);
  let connected = false, timer = null;

  function snapshot() {
    const RT = window.OrkrRitual, UI = window.OrkrRitualUI, W = window.OrkrWeek;
    if (!RT) return { goals: [], big3: [], fleet: [], state: null };
    const st = UI && UI.state ? UI.state() : RT.load(localStorage.getItem(RT.KEY));
    const goals = (st && st.goals ? st.goals : []).map((g) => ({
      id: g.id, text: g.text, area: g.area, plan_id: g.plan_id,
      subtasks: (g.subtasks || []).map((t) => ({
        id: t.id, text: t.text, status: t.status, done: !!t.done, who: t.who,
        agent_id: t.agent_id, type: t.type, context: t.context || "", result: t.result || "",
        night: !!t.night, started_at: t.started_at || null
      }))
    }));
    let big3 = [];
    try {
      if (W && W.load) {
        const wk = W.load(localStorage.getItem(W.KEY || "orkr.week.v1"));
        const day = W.big3 && st ? (wk && wk.days && wk.days[W.dayKey ? W.dayKey() : ""]) : null;
        if (wk && wk.weeks) {
          const keys = Object.keys(wk.weeks);
          const cur = keys.sort().slice(-1)[0];
          if (cur && wk.weeks[cur] && Array.isArray(wk.weeks[cur].big3)) big3 = wk.weeks[cur].big3.map((x) => x.text || x);
        }
      }
    } catch (e) { /* ignore week shape */ }
    const fleet = [];
    let wkRaw = null;
    try { wkRaw = JSON.parse(localStorage.getItem("orkr.week.v1") || "null"); } catch (e) { /* none */ }
    return { goals, big3, fleet, state: { ritual: st || null, week: wkRaw } };
  }

  function applyEvents(events) {
    const RT = window.OrkrRitual, UI = window.OrkrRitualUI, N = window.OrkrNotes;
    if (!RT || !events || !events.length) return [];
    const st = UI && UI.state ? UI.state() : RT.load(localStorage.getItem(RT.KEY));
    if (!st) return [];
    const acked = [];
    events.forEach((ev) => {
      if (ev.type === "result" && ev.goal_id && ev.task_id) {
        const t = ev.status === "working"
          ? RT.setStatus(st, ev.goal_id, ev.task_id, "working")
          : RT.setResult(st, ev.goal_id, ev.task_id, ev.result || ev.text || "");
        if (t && ev.status === "redo") RT.setStatus(st, ev.goal_id, ev.task_id, "redo");
        if (t) acked.push(ev.id);
      } else if (ev.type === "note" && N && N.createNotesStore && ev.text) {
        try {
          const notes = N.createNotesStore(localStorage);
          notes.add({ title: ev.title || "From an agent", body: ev.text, planId: ev.goal_id || null, source: "agent", as_task: ev.as_task === true,
            from: ev.from, at: ev.at, goal_id: ev.goal_id, needed_by: ev.needed_by, urgent: ev.urgent === true, top3: ev.top3 === true });
          acked.push(ev.id);
        } catch (e) { /* empty note */ }
      }
    });
    if (acked.length) {
      try { localStorage.setItem(RT.KEY, JSON.stringify(st)); } catch (e) { /* quota */ }
      if (UI && UI.reload) UI.reload();
      else if (UI && UI.renderAll) UI.renderAll();
    }
    return acked;
  }

  // ---- sync key: the API holds real goals, so it needs a key. Stored in this browser only. ----
  const KEYNAME = "orkr.sync.key", SEEDNAME = "orkr.sync.seed";
  function readKey() { try { return localStorage.getItem(KEYNAME) || ""; } catch (e) { return ""; } }
  function saveKey(k) { try { localStorage.setItem(KEYNAME, String(k || "").trim()); } catch (e) { /* private mode */ } }
  function takeFragmentKey() {
    const m = /(?:^|[#&])sync=([^&]+)/.exec(location.hash || "");
    if (!m) return false;
    try { saveKey(decodeURIComponent(m[1])); } catch (e) { /* bad fragment */ }
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { location.hash = ""; }
    return true;
  }
  takeFragmentKey();
  window.addEventListener("hashchange", () => { if (takeFragmentKey()) { const el = $("#orkr-mcp-preview"); if (el) el.innerHTML = ""; tick(); } });
  const authHeaders = (extra) => Object.assign({ Authorization: "Bearer " + readKey() }, extra || {});

  function row(ok, note, locked) {
    let el = $("#orkr-mcp-preview");
    if (!el) {
      const host = document.querySelector(".o-soon-conn");
      el = document.createElement("div");
      el.id = "orkr-mcp-preview";
      el.className = "o-soon-conn is-live";
      el.setAttribute("role", "status");
      if (host && host.parentNode) host.parentNode.insertBefore(el, host);
      else document.body.appendChild(el);
    }
    el.classList.toggle("is-live", !!ok);
    if (locked) {
      if (el.querySelector("input")) return; // keep what the person is typing
      el.style.pointerEvents = "auto";
      el.innerHTML = `<div class="o-soon-conn-text"><span class="o-soon-conn-name">ORKr sync is locked</span><span class="o-soon-conn-note">${locked === "wrong" ? "That key did not work. " : ""}Paste your sync key to connect your agents. It stays in this browser.</span></div><form data-sync-form style="display:flex;gap:6px;flex:none"><input type="password" autocomplete="off" aria-label="Sync key" placeholder="Sync key" style="width:120px;font:500 13px/1 var(--o-font,inherit);padding:7px 9px;border-radius:10px;border:1px solid var(--o-sep,#e6e8ee);background:var(--o-fill,#fff);color:var(--o-text,#1b1d21)"><button type="submit" class="o-soon-pill" style="cursor:pointer">Save</button></form>`;
      const f = el.querySelector("[data-sync-form]");
      f.addEventListener("submit", (ev) => { ev.preventDefault(); const v = f.querySelector("input").value.trim(); if (v) { saveKey(v); el.innerHTML = ""; tick(); } });
      return;
    }
    el.style.pointerEvents = ok ? "auto" : "";
    el.innerHTML = ok
      ? `<div class="o-soon-conn-text"><span class="o-soon-conn-name">ORKr MCP preview</span><span class="o-soon-conn-note">${note || "Test server connected. Results show up on their tasks in your list."}</span></div><span style="display:flex;gap:6px;flex:none"><button type="button" class="o-soon-pill" data-billing-open style="cursor:pointer">Billing</button><span class="o-soon-pill on">Connected</span></span>`
      : `<div class="o-soon-conn-text"><span class="o-soon-conn-name">ORKr MCP preview</span><span class="o-soon-conn-note">Test server unreachable. Nothing is syncing.</span></div><span class="o-soon-pill">Off</span>`;
  }

  function localHasGoals() {
    const RT = window.OrkrRitual;
    try { const st = RT.load(localStorage.getItem(RT.KEY)); return !!(st && st.goals && st.goals.length); } catch (e) { return false; }
  }
  // A plan that was loaded into the store on purpose (seed_id) replaces this browser's copy once.
  // The old copy is kept under orkr.sync.backup.* so nothing is lost.
  function importSeed(remote) {
    const RT = window.OrkrRitual;
    try {
      const stamp = Date.now();
      ["orkr.ritual.v1", "orkr.week.v1"].forEach((k) => { const v = localStorage.getItem(k); if (v) localStorage.setItem("orkr.sync.backup." + stamp + "." + k, v); });
      if (remote.state.ritual) localStorage.setItem(RT.KEY, JSON.stringify(remote.state.ritual));
      if (remote.state.week) localStorage.setItem("orkr.week.v1", JSON.stringify(remote.state.week));
      localStorage.setItem(SEEDNAME, remote.seed_id);
      return true;
    } catch (e) { return false; }
  }

  let busy = false;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      const h = await fetch("/api/health", { headers: { Accept: "application/json" } });
      if (!h.ok) { connected = false; row(false); return; }
      const info = await h.json();
      if (!info || !info.ok) { connected = false; row(false); return; }
      if (!readKey()) { connected = false; row(false, "", true); return; }
      const cur = await fetch("/api/snapshot", { headers: authHeaders({ Accept: "application/json" }) });
      if (cur.status === 401) { connected = false; row(false, "", "wrong"); return; }
      if (!cur.ok) { connected = false; row(false); return; }
      connected = true;
      const remote = await cur.json();
      const note = (remote.store === "durable-object" ? "Connected to your ORKr store. " : "Connected. ");
      row(true, note + (info.inbox ? info.inbox + " result(s) to review." : "Results appear on their tasks in your list."));
      const mySeed = localStorage.getItem(SEEDNAME) || null;
      if (remote.seed_id && remote.seed_id !== mySeed && remote.state && remote.state.ritual) {
        if (importSeed(remote)) { location.reload(); return; }
      }
      const snap = snapshot();
      const body = Object.assign({}, snap, { seed_id: mySeed || remote.seed_id || undefined });
      if (!snap.goals.length && !localHasGoals() && mySeed) body.force = true;
      if (!snap.goals.length && !remote.goals) { /* nothing on either side yet */ }
      const pr = await fetch("/api/snapshot", { method: "POST", headers: authHeaders({ "Content-Type": "application/json" }), body: JSON.stringify(body) });
      if (pr.status === 409) return; // a newer plan is waiting; the next tick imports it
      const box = await fetch("/api/inbox", { headers: authHeaders({ Accept: "application/json" }) });
      if (!box.ok) return;
      const data = await box.json();
      const acked = applyEvents(data.events || []);
      if (acked.length) await fetch("/api/inbox/ack", { method: "POST", headers: authHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ ids: acked }) });
    } catch (e) {
      connected = false;
      row(false);
    } finally { busy = false; }
  }

  document.addEventListener("DOMContentLoaded", () => {
    tick();
    timer = setInterval(tick, 5000);
  });
  window.OrkrMcpPreview = { tick, connected: () => connected };
})();
