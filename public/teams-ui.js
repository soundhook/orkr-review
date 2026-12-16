/* ORKr teams UI: featured starter goals on the hero, the week-by-week timeline view, and the shared money
   tracker for team packs (garage earnings, streaming monthly savings). Loaded after trips-ui.js. Local only. */
(function () {
  "use strict";
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const S = window.OrkrEngine, TL = window.OrkrTimeline, TR = window.OrkrTracker;
  const app = () => window.OrkrApp, P = () => app().plan;
  const save = () => app().persist(true);
  const rerender = () => { const y = window.scrollY; app().renderPlan(); window.scrollTo(0, y); };
  const fmtMetric = (v, unit) => (unit === "$" ? TR.money(v) : unit === "%" ? `${v}%` : `${Number(v).toLocaleString("en-US")} ${unit}`);

  // ---------- timeline view ----------
  function timelineHtml(plan) {
    const t = TL.timelineFor(plan); if (!t) return "";
    return `
      <section class="card timeline" id="timeline">
        <span class="label">Timeline</span>
        <h2 style="margin:6px 0 2px">Week by week</h2>
        <p class="hint-muted" style="margin-top:0">Each phase has one number to watch. Log it when you have it.</p>
        <ol class="tl">${t.phases.map((p) => `
          <li class="tl-phase${p.id === t.current ? " now" : ""}${p.metric.hit ? " hit" : ""}">
            <details ${p.id === t.current ? "open" : ""}>
              <summary><span class="tl-dot" aria-hidden="true"></span><span class="tl-h"><b>${esc(p.name)}</b><span class="d">${esc(p.when)}</span></span>
                <span class="tl-m">${p.metric.hit ? "Hit" : p.metric.value != null ? `${p.metric.pct}%` : ""}</span></summary>
              <div class="tl-metric">
                <div class="row-between"><span><span class="label">Success metric</span><br><b>${esc(p.metric.label)}</b>: target ${esc(fmtMetric(p.metric.target, p.metric.unit))}</span>
                  <label class="mini tl-log">Now<input type="number" min="0" step="any" inputmode="decimal" data-tl="${esc(p.id)}" value="${p.metric.value != null ? p.metric.value : ""}" aria-label="${esc(p.metric.label)} now"></label></div>
                ${p.metric.value != null ? `<div class="bar"><i style="width:${p.metric.pct}%"></i></div><span class="d">${esc(fmtMetric(p.metric.value, p.metric.unit))} of ${esc(fmtMetric(p.metric.target, p.metric.unit))}</span>` : ""}
              </div>
              <ul class="tl-steps">${p.steps.map((s) => `
                <li><span class="tl-when">${esc(s.when)}</span><div><p>${esc(s.action)}</p>
                  <div class="tl-tags"><span class="tag agent-tag">${esc(s.agent)}</span><span class="tag tool-tag tool-${esc(s.tool)}" title="${esc(s.toolTip)}">${esc(s.toolLabel)}</span></div>
                  <span class="d small">Good fit: ${esc(s.toolLabel)}, ${esc(s.toolTip)}.</span></div></li>`).join("")}</ul>
            </details>
          </li>`).join("")}</ol>
        <p class="d small" style="margin-top:12px">${esc(t.note)}</p>
      </section>`;
  }

  // ---------- money tracker for packs (earnings, monthly) ----------
  function trackerHtml(plan) {
    const tr = plan.team && plan.team.tracker; if (!tr) return "";
    const M = TR.MODES[tr.mode], sm = TR.summarize(tr);
    if (tr.mode === "monthly") {
      return `
      <section class="card savings" id="pack-tracker">
        <span class="label">${esc(M.label)}</span>
        <div class="sv-top"><div><span class="sv-big">${TR.money(sm.saved, true)}</span><span class="d">saved a month, about ${TR.money(sm.yearly)} a year</span></div>
          <div class="sv-side">${TR.money(sm.before, true)} before<br><b>${TR.money(sm.now, true)}</b> a month now</div></div>
        ${sm.target ? `<div class="bar" role="img" aria-label="${sm.pct}% of the ${TR.money(sm.target)} a month goal"><i style="width:${sm.pct}%"></i></div><span class="d">${sm.pct}% of your ${TR.money(sm.target)} a month goal</span>` : ""}
        <ul class="sv-list">${tr.items.map((i) => `
          <li data-item="${esc(i.id)}"><div class="row-between"><b>${esc(i.label)}</b><button type="button" class="link-btn" data-k="del" data-id="${esc(i.id)}">Remove</button></div>
            <div class="grid2"><label class="mini">Monthly price<input type="number" min="0" step="0.01" inputmode="decimal" data-k="a" data-id="${esc(i.id)}" value="${i.first != null ? i.first : ""}" placeholder="$"></label>
              <div class="mini">Plan<div class="seg st3">${Object.entries(TR.STATUS).map(([k, v]) => `<label><input type="radio" name="st-${esc(i.id)}" data-k="status" data-id="${esc(i.id)}" value="${k}" ${i.status === k ? "checked" : ""}><span>${v}</span></label>`).join("")}</div></div></div></li>`).join("")}</ul>
        <div class="add-row" style="margin-top:12px"><input type="text" id="pk-new" maxlength="40" placeholder="Add a service" aria-label="New service"><button type="button" class="ghost" data-k="add">Add</button></div>
        <p class="d small" style="margin-top:10px">Rotate counts as half saved, since you pay for it about half the months. You subscribe and cancel yourself, on each service's own site or app.</p>
      </section>`;
    }
    return `
      <section class="card savings" id="pack-tracker">
        <span class="label">${esc(M.label)}</span>
        <div class="sv-top"><div><span class="sv-big">${TR.money(sm.earned)}</span><span class="d">earned${sm.target ? ` of ${TR.money(sm.target)}` : ""}${sm.aboveEstimate ? `, ${TR.money(sm.aboveEstimate)} ${sm.aboveEstimate > 0 ? "above" : "below"} estimates` : ""}</span></div>
          <div class="sv-side"><b>${sm.sold}</b> of ${sm.count} sold</div></div>
        ${sm.target ? `<div class="bar" role="img" aria-label="${sm.pct}% of the earnings goal"><i style="width:${sm.pct}%"></i></div><span class="d">${sm.pct}% of your goal${sm.pending ? ` · ${TR.money(sm.pending)} more listed` : ""}</span>` : ""}
        <ul class="sv-list">${tr.items.map((i) => `
          <li class="${i.booked != null ? "booked" : ""}" data-item="${esc(i.id)}">
            <div class="row-between"><b>${esc(i.label)}</b>${i.booked != null ? `<span class="stamp">Sold</span>` : `<button type="button" class="link-btn" data-k="del" data-id="${esc(i.id)}">Remove</button>`}</div>
            <div class="grid2"><label class="mini">${esc(M.a)}<input type="number" min="0" step="1" inputmode="decimal" data-k="a" data-id="${esc(i.id)}" value="${i.first != null ? i.first : ""}" placeholder="$"></label>
              ${i.booked != null ? `<div class="mini">${esc(M.b)}<div class="sv-paid">${TR.money(i.booked)} <button type="button" class="link-btn" data-k="undo" data-id="${esc(i.id)}">Undo</button></div></div>` : `<label class="mini">${esc(M.b)}<input type="number" min="0" step="1" inputmode="decimal" data-pk-b="${esc(i.id)}" placeholder="$"></label>`}</div>
            ${i.booked == null ? `<button type="button" class="ghost small" data-k="done" data-id="${esc(i.id)}" style="margin-top:8px">Mark sold</button>` : ""}
          </li>`).join("")}</ul>
        <div class="add-row" style="margin-top:12px"><input type="text" id="pk-new" maxlength="40" placeholder="Add an item" aria-label="New item"><button type="button" class="ghost" data-k="add">Add</button></div>
        <p class="d small" style="margin-top:10px">Estimated value comes from your Item Pricer's sold-listing comps. Meet buyers in public and take payment safely.</p>
      </section>`;
  }
  function onClick(e) {
    const el = e.target.closest("#pack-tracker [data-k]"); if (!el || el.tagName === "INPUT") return;
    const plan = P(); const tr = plan && plan.team && plan.team.tracker; if (!tr) return;
    const k = el.dataset.k, id = el.dataset.id;
    if (k === "add") { if (!TR.add(tr, $("#pk-new").value)) return; save(); return rerender(); }
    if (k === "del") { TR.remove(tr, id); save(); return rerender(); }
    if (k === "undo") { TR.undo(tr, id); save(); return rerender(); }
    if (k === "done") {
      const inp = $(`[data-pk-b="${id}"]`), r = TR.complete(tr, id, inp ? inp.value : "");
      if (!r) { app().toast("Enter the sold price first"); return; }
      save(); rerender();
      const sm = TR.summarize(tr);
      if (window.OrkrTripsUI) window.OrkrTripsUI.celebrate(`${r.item.label} sold!`, `Total earned: ${TR.money(sm.earned)}`);
    }
  }
  function onChange(e) {
    const el = e.target, plan = P(); if (!plan) return;
    if (el.dataset && el.dataset.tl) { TL.logMetric(plan, el.dataset.tl, el.value); save(); return rerender(); }
    const tr = plan.team && plan.team.tracker; if (!tr || !el.closest || !el.closest("#pack-tracker")) return;
    if (el.dataset.k === "a") { TR.setA(tr, el.dataset.id, el.value); save(); return rerender(); }
    if (el.dataset.k === "status") { TR.setStatus(tr, el.dataset.id, el.value); save(); return rerender(); }
  }

  // ---------- featured starter goals on the hero ----------
  function featuredChips() {
    const host = $("#templates"); if (!host || !S.FEATURED) return;
    const feat = S.FEATURED.map((f) => `<button type="button" class="chip featured" data-feat="${esc(f.id)}">${f.pack === "trip" ? `<span aria-hidden="true">✈</span> ` : ""}${esc(f.label)}</button>`).join("");
    // Keep the older templates (and the trip templates) under "More ideas".
    const more = $$("#templates .chip").map((c) => c.outerHTML).join("");
    host.innerHTML = feat;
    host.insertAdjacentHTML("afterend", `<details class="more-ideas" id="more-ideas"><summary>More ideas</summary><div class="chips examples" id="more-templates">${more}</div></details>`);
  }
  function onFeatured(e) {
    const b = e.target.closest("[data-feat]"); if (!b) return;
    const f = S.FEATURED.find((x) => x.id === b.dataset.feat); if (!f) return;
    if (f.pack === "trip") { window.OrkrTripsUI.showSetup(); window.OrkrTripsUI.fillTemplate(f.trip); return; }
    $("#goal").value = f.goal; $("#success").value = f.success || ""; $("#goal-err").classList.add("hidden");
    if (f.horizon) { const r = $(`input[name=horizon][value=${f.horizon}]`); if (r) r.checked = true; }
    $("#goal").dataset.product = f.product || "";
    $$("#templates .chip, #more-templates .chip").forEach((c) => c.classList.toggle("picked", c === b));
    $("#goal").dispatchEvent(new Event("blur"));
  }
  function init() {
    // The old template chips live in #templates; app.js and trips-ui.js bound their clicks on the elements or the
    // container, so move them with their listeners by re-binding through delegation on the new container.
    const tp = $("#templates");
    if (tp) {
      const old = $$("#templates .chip");
      featuredChips();
      const more = $("#more-templates"); more.innerHTML = ""; old.forEach((c) => more.appendChild(c)); // keeps their own listeners
      more.addEventListener("click", (e) => { const b = e.target.closest("[data-main-trip]"); if (b) { window.OrkrTripsUI.showSetup(); window.OrkrTripsUI.fillTemplate(b.dataset.mainTrip); } });
      tp.addEventListener("click", onFeatured);
    }
    const goal = $("#goal");
    if (goal) goal.addEventListener("input", () => { const f = S.FEATURED.find((x) => x.goal === goal.value); goal.dataset.product = f && f.product ? f.product : ""; });
    $("#output").addEventListener("click", onClick);
    $("#output").addEventListener("change", onChange);
    // Learn articles link here with ?start=<template id> to pre-fill the matching goal.
    const m = /[?&]start=([a-z0-9-]+)/.exec(location.search);
    if (m) setTimeout(() => startFrom(m[1]), 0);
  }
  function startFrom(id) {
    const feat = $(`[data-feat="${id}"]`);
    if (feat) { feat.click(); if ((S.FEATURED.find((f) => f.id === id) || {}).pack !== "trip") scrollToGoal(); return; }
    const old = $(`#more-templates [data-tpl="${id}"]`);
    if (old) { $("#more-ideas").open = true; old.click(); scrollToGoal(); }
  }
  function scrollToGoal() { const el = $("#goal"); if (!el) return; const f = el.closest("fieldset"); window.scrollTo(0, f.getBoundingClientRect().top + scrollY - 70); if (app().toast) app().toast("Template filled in. Review it, then set up your agents."); }
  window.OrkrTeamsUI = { timelineHtml, trackerHtml };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
