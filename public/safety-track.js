/* ORKr Safe setup track: a short, Learn-style guided path with check-offs. Set up your first agent, give the
   smallest access, approve before anything sends or spends, keep passwords and 2FA in your hands, and check the
   work. Works with any AI tool. Local only: localStorage "orkr.track.v1". Pure logic works in Node for tests. */
(function (root) {
  "use strict";
  const KEY = "orkr.track.v1";
  const ANY = "Works in Grok, InstaClaw, Claude, Muse, Gemini or any AI tool.";
  const LESSONS = [
    { id: "setup", title: "Set up your first agent", why: "One agent with saved instructions, one small first task.",
      checks: ["Pick the AI tool you already use", "Paste the starter prompt as the agent's instructions", "Send a low-stakes first task, like a short summary"],
      rule: "You are my agent for one goal. Work only on what I ask. Draft first and wait for my OK before anything goes out." },
    { id: "access", title: "Give the smallest access", why: "Connect only what the task needs, read-only first.",
      checks: ["Start with no connected accounts, or read-only access", "Connect one account at a time, only when a task needs it", "Remove access you stop using"],
      rule: "Use only the access I've given you. If a task needs more, tell me what you'd need and why. Never work around a missing connection." },
    { id: "approve", title: "Approve before it sends or spends", why: "Agents draft. You send, post, book and pay.",
      checks: ["Tell every agent: drafts only, nothing goes out without your OK", "Keep spending in your hands: you pay, and set limits where you pay", "Read every draft before you send or post it"],
      rule: "Draft only. Never send, post, book, buy or pay without my explicit OK on that exact item. Show me the draft first." },
    { id: "secrets", title: "Keep passwords and 2FA in your hands", why: "No passwords, card numbers or codes in any chat.",
      checks: ["Never paste passwords or card numbers into a chat", "Type 2FA codes only into the real sign-in page yourself", "If an agent asks for a code or password, stop and check"],
      rule: "Never ask me for passwords, card numbers or 2FA codes. If a step needs one, stop and tell me what I should do myself." },
    { id: "check", title: "Check your agent's work", why: "Trust, then verify. Fast agents can be confidently wrong.",
      checks: ["Ask for sources and spot-check one fact", "Watch for made-up numbers, names or links", "Mark it: Came back right, or Redo with a clear Fix prompt"],
      rule: "For every fact, give the source link. Mark anything you're unsure of as unsure. Never invent numbers, names or links." }
  ];
  const BADGE = "Safe Orkestrator";
  function fresh() { return { v: 1, done: {} }; }
  function load(raw) { let s = raw; if (typeof raw === "string") { try { s = JSON.parse(raw); } catch (e) { s = null; } } return s && typeof s.done === "object" && s.done ? s : fresh(); }
  const key = (l, i) => `${l}:${i}`;
  function toggle(s, lid, i, now) { const k = key(lid, i); if (s.done[k]) delete s.done[k]; else s.done[k] = new Date(now || Date.now()).toISOString(); return !!s.done[k]; }
  function lessonDone(s, l) { return l.checks.every((_, i) => s.done[key(l.id, i)]); }
  function progress(s) {
    const total = LESSONS.reduce((n, l) => n + l.checks.length, 0), checks = Object.keys(s.done).filter((k) => LESSONS.some((l) => k.startsWith(`${l.id}:`))).length;
    const lessons = LESSONS.filter((l) => lessonDone(s, l)).length;
    return { checks, total, lessons, of: LESSONS.length, pct: Math.round((checks / total) * 100), complete: lessons === LESSONS.length, next: LESSONS.find((l) => !lessonDone(s, l)) || null };
  }
  function rulesPrompt() { return ["My rules for every agent (paste into its instructions):", ...LESSONS.map((l, i) => `${i + 1}. ${l.rule}`), "", ANY].join("\n"); }
  const API = { KEY, LESSONS, BADGE, ANY, fresh, load, toggle, lessonDone, progress, rulesPrompt };
  if (typeof module !== "undefined" && module.exports) { module.exports = API; return; }
  root.OrkrTrack = API;

  // ---------- UI: a small home card under Your Team ----------
  const $ = (q) => document.querySelector(q);
  const esc = (x) => String(x == null ? "" : x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let st = load(localStorage.getItem(KEY)); const ui = { open: null, fresh: null };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* blocked */ } };
  const icon = (id, z, cls) => (root.OrkrProjectsUI ? root.OrkrProjectsUI.orkIcon(id, z, cls) : "");
  function render() {
    const host = $("#safe-track"); if (!host) return;
    const show = $("#output").classList.contains("hidden") && !document.body.classList.contains("first-run");
    host.classList.toggle("hidden", !show); if (!show) { host.innerHTML = ""; return; }
    const pr = progress(st), open = ui.open || (pr.next ? pr.next.id : null);
    const tick = `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><path d="M6 11.7 10.3 15.8 18 7.6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const mark = (n, done, pop) => `<span class="trk-mark${done ? " is-done" : ""}${pop ? " pop" : ""}" aria-hidden="true">${done ? tick : n}</span>`;
    host.innerHTML = `
      <div class="row-between"><div><h2 class="sec-h" style="margin:0">${pr.complete ? `${icon("done", 22, ui.fresh === "all" ? "pop" : "")} ${BADGE}` : "🛡️ Safe start"}</h2></div>
        <span class="trk-ring" style="--p:${pr.pct}" role="img" aria-label="${pr.lessons} of ${pr.of} rules done"><b>${pr.lessons}/${pr.of}</b></span></div>
      <p class="d small trk-sub">${pr.complete ? "Your helpers draft · You decide ✓" : `${pr.checks} of ${pr.total} steps · Any AI tool`}</p>
      <ol class="trk-list">${LESSONS.map((l, n) => { const done = lessonDone(st, l), isOpen = open === l.id; return `
        <li class="${done ? "done" : ""}${isOpen ? " open" : ""}"><button type="button" class="trk-h" data-trk="open" data-l="${l.id}" aria-expanded="${isOpen}"${done ? ` aria-label="${esc(l.title)}, done"` : ""}>${mark(n + 1, done, done && ui.fresh === l.id)}<span class="trk-title"><b>${esc(l.title)}</b></span></button>
          ${isOpen ? `<div class="trk-body"><ul>${l.checks.map((c, i) => `<li><label class="check"><input type="checkbox" data-trk="check" data-l="${l.id}" data-i="${i}" ${st.done[key(l.id, i)] ? "checked" : ""}> ${esc(c)}</label></li>`).join("")}</ul>
            <button type="button" class="ghost small" data-trk="copy" data-l="${l.id}" title="${esc(l.rule)}">📋 Copy rule</button></div>` : ""}</li>`; }).join("")}</ol>
      <button type="button" class="linkish small" data-trk="copy-all">📋 Copy all 5 rules</button>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    const r = $("#ritual") || $("#saved"); if (!$("#safe-track")) (r || $("#intro")).insertAdjacentHTML("afterend", `<section id="safe-track" class="card safe-track hidden" aria-label="Safe setup track"></section>`);
    const host = $("#safe-track");
    host.addEventListener("click", (e) => {
      const b = e.target.closest("[data-trk]"); if (!b || b.dataset.trk === "check") return;
      const A = root.OrkrApp, l = LESSONS.find((x) => x.id === b.dataset.l);
      if (b.dataset.trk === "open") { ui.open = b.getAttribute("aria-expanded") === "true" ? "none" : l.id; return render(); } // closes the open lesson on the first tap, also the one opened for you
      if (b.dataset.trk === "copy") return A.copy(l.rule, b);
      if (b.dataset.trk === "copy-all") return A.copy(rulesPrompt(), b);
    });
    host.addEventListener("change", (e) => {
      const b = e.target; if (b.dataset.trk !== "check") return;
      const l = LESSONS.find((x) => x.id === b.dataset.l), before = progress(st).complete;
      toggle(st, l.id, +b.dataset.i); save();
      const done = lessonDone(st, l), pr = progress(st);
      ui.fresh = pr.complete && !before ? "all" : done ? l.id : null;
      if (done && b.checked) { ui.open = pr.next ? pr.next.id : null; if (pr.complete && root.OrkrTripsUI && root.OrkrTripsUI.celebrate) root.OrkrTripsUI.celebrate(`You're a ${BADGE}!`, "All 5 lessons checked off", ["#1f2a44", "#0f766e", "#15803d", "#1d4ed8", "#93c5fd", "#5eead4"]);
        else root.OrkrApp.toast(pr.complete ? `${BADGE}: every lesson done` : `Lesson done: ${l.title}. ${pr.lessons} of ${pr.of}`); }
      render();
    });
    setTimeout(render, 0);
    new MutationObserver(render).observe($("#output"), { attributes: true, attributeFilter: ["class"] });
    new MutationObserver(render).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  });
  root.OrkrTrackUI = { render };
})(typeof window !== "undefined" ? window : globalThis);
