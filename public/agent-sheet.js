/* ORKr agent detail sheet. Tap an agent in My agents, the flow diagram, or an agent card.
   Edits wait as a draft ("Pending") until the person copies the updated instructions, pastes them into their
   AI tool, and marks them Applied. Everything is saved in the plan in localStorage. Local only. */
(function () {
  "use strict";
  const S = window.OrkrEngine, O = window.OrkrOps;
  const app = () => window.OrkrApp;
  const $ = (s, el) => (el || document).querySelector(s), $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const FIELD_LABEL = { role: "name", purpose: "role", platform: "platform", status: "status", notes: "notes" };
  let openId = null;
  const plan = () => app().plan;
  const agent = () => plan() && plan().agents.find((a) => a.id === openId);

  function html(p, a) {
    O.ensure(a);
    const d = S.draftView(p, a), st = (a.draft && a.draft.status) || O.status(a), list = p.goal.platforms || [S.platformOf(p, a)];
    const pending = O.hasDraft(a), paste = O.needsPaste(a), copied = pending && a.draft.copied_at;
    const changed = pending ? O.DRAFT_FIELDS.filter((k) => k in a.draft).map((k) => FIELD_LABEL[k]) : [];
    return `
      <div class="sheet-box card agent-sheet" role="document">
        <div class="row-between"><span class="label">Agent ${p.agents.indexOf(a) + 1} of ${p.agents.length}</span><button type="button" class="ghost small" data-as="close">Close</button></div>
        <h2 id="as-title">${esc(d.role)} ${pending ? `<span class="pending-tag">Pending</span>` : ""}</h2>
        <p class="plat-row"><span class="plat-tag p-${d.platform}">${esc(S.PLATFORMS[d.platform].label)}</span><span class="st ${({ not_setup: "none", setup: "setup", active: "active", attention: "attention" })[st]}">${esc(O.STATUS[st])}</span></p>
        <label class="mini">Name<input type="text" id="as-role" maxlength="60" value="${esc(d.role)}"></label>
        <label class="mini">Role<textarea id="as-purpose" rows="2" maxlength="300">${esc(d.purpose)}</textarea></label>
        ${list.length > 1 || d.platform !== list[0] ? `<span class="label">Platform</span>
        <div class="seg as-seg" role="radiogroup" aria-label="Platform">${list.map((k) => `<label><input type="radio" name="as-plat" value="${k}" ${k === d.platform ? "checked" : ""}><span>${esc(S.PLATFORMS[k].label)}</span></label>`).join("")}</div>` : ""}
        <span class="label">Status</span>
        <div class="seg as-seg st4" role="radiogroup" aria-label="Status">${O.STATUS_ORDER.map((k) => `<label><input type="radio" name="as-status" value="${k}" ${k === st ? "checked" : ""}><span>${esc(O.STATUS[k])}</span></label>`).join("")}</div>
        <label class="mini">Notes<textarea id="as-notes" rows="3" maxlength="600" placeholder="What to remember or change">${esc(d.notes)}</textarea></label>
        ${pending ? `
        <div class="draft-box">
          <b>Pending: ${esc(changed.join(", "))}</b>
          <span class="d">${paste ? (copied ? "Pasted it in? Mark it applied." : `Copy the updated instructions and paste them into ${esc(S.PLATFORMS[d.platform].label)}.`) : "No re-paste needed. Apply to update ORKr."}</span>
          ${paste ? `<button type="button" class="${copied ? "ghost" : "primary"} big" data-as="copy">Copy updated instructions</button>` : ""}
          <button type="button" class="${paste && !copied ? "ghost" : "primary"} big" data-as="apply">${paste ? "Mark applied" : "Apply"}</button>
          <button type="button" class="linkish" data-as="discard">Discard changes</button>
        </div>` : `<button type="button" class="primary big" data-as="save">Save as draft</button>`}
        ${window.OrkrHub && window.OrkrHub.mainAgent(p) === a ? `<p class="d small">Main agent: the center of your team map.</p>` : `<button type="button" class="linkish" data-as="main">Make this the main agent</button>`}
        ${a.revisions && a.revisions.length ? `<p class="d small">Applied ${a.revisions.length} ${a.revisions.length === 1 ? "time" : "times"}, last ${esc(new Date(a.applied_at).toLocaleDateString([], { month: "short", day: "numeric" }))}.</p>` : ""}
      </div>`;
  }
  function render() {
    const p = plan(), a = agent(), sh = $("#agent-sheet"); if (!p || !a) return close();
    const y = sh.scrollTop; sh.innerHTML = html(p, a); sh.scrollTop = y;
  }
  function open(id) {
    if (!plan()) return;
    openId = id; const sh = $("#agent-sheet"); sh.classList.remove("hidden"); document.body.style.overflow = "hidden"; render();
    const t = $("#as-role", sh); if (t) t.focus({ preventScroll: true });
  }
  function close() { openId = null; const sh = $("#agent-sheet"); if (!sh) return; sh.classList.add("hidden"); sh.innerHTML = ""; document.body.style.overflow = ""; }
  const read = () => ({
    role: $("#as-role").value, purpose: $("#as-purpose").value, notes: $("#as-notes").value,
    platform: ($("input[name=as-plat]:checked") || {}).value || S.platformOf(plan(), agent()),
    status: ($("input[name=as-status]:checked") || {}).value
  });
  function saveDraft(quiet) {
    const a = agent(); if (!a) return;
    const before = JSON.stringify(a.draft || null);
    O.setDraft(a, read());
    if (JSON.stringify(a.draft || null) === before) { if (!quiet) render(); return; }
    app().persist(true); app().renderPlan(); render();
    if (!quiet) app().toast(O.hasDraft(a) ? "Saved as a draft" : "No changes");
  }
  function onClick(e) {
    const tap = e.target.closest("[data-agent]");
    if (tap && !e.target.closest("#agent-sheet")) { e.preventDefault(); return open(tap.dataset.agent); }
    const b = e.target.closest("[data-as]"); if (!b) { if (e.target.id === "agent-sheet") close(); return; }
    const a = agent(), p = plan(); if (!a) return;
    const k = b.dataset.as;
    if (k === "close") return close();
    if (k === "save") return saveDraft(false);
    if (k === "copy") {
      saveDraft(true);
      app().copy(S.revisedInstructions(p, a), b); a.draft.copied_at = new Date().toISOString(); app().persist(true);
      return setTimeout(() => { app().renderPlan(); render(); }, 450);
    }
    if (k === "apply") { saveDraft(true); const keys = S.applyDraft(p, a); app().persist(true); app().renderPlan(); render(); return app().toast(keys.length ? `Applied: ${a.role} is up to date` : "Nothing to apply"); }
    if (k === "main") { p.hub_main = a.id; app().persist(true); app().renderPlan(); render(); return app().toast(`${a.role} is now your main agent`); }
        if (k === "discard") { delete a.draft; app().persist(true); app().renderPlan(); render(); return app().toast("Changes discarded"); }
  }
  function init() {
    document.body.insertAdjacentHTML("beforeend", `<div id="agent-sheet" class="modal sheet-modal hidden" role="dialog" aria-modal="true" aria-labelledby="as-title"></div>`);
    document.addEventListener("click", onClick);
    // Typing or picking saves the draft quietly, so nothing is lost if the sheet closes.
    $("#agent-sheet").addEventListener("change", () => saveDraft(true));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && openId) close();
      const t = e.target.closest && e.target.closest("[data-agent]");
      if (t && (e.key === "Enter" || e.key === " ") && t.tagName !== "BUTTON") { e.preventDefault(); open(t.dataset.agent); }
    });
  }
  document.addEventListener("DOMContentLoaded", init);
  window.OrkrAgentSheet = { open, close };
})();
