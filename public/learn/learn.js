/* ORKr Learn: copy buttons, guide search filter, and the compact glass header. Local only. */
(function () {
  "use strict";
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-copy]"); if (!b) return;
    const pre = document.getElementById(b.dataset.copy); if (!pre) return;
    const done = () => { b.textContent = "Copied"; b.classList.add("done"); setTimeout(() => { b.textContent = "Copy"; b.classList.remove("done"); }, 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(pre.textContent).then(done, () => { select(pre); });
    else select(pre);
  });
  function select(el) { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }

  function canNativeShare() {
    if (typeof navigator.share !== "function") return false;
    const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    const narrow = window.matchMedia && window.matchMedia("(max-width: 1023px)").matches;
    const mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || "");
    return !!(coarse || mobile || (narrow && "ontouchstart" in window));
  }
  function syncShare() {
    const on = canNativeShare();
    document.querySelectorAll(".l-share").forEach((row) => {
      const copy = row.querySelector("[data-share=copy]");
      const share = row.querySelector("[data-share=native]");
      if (copy) copy.hidden = on;
      if (share) share.hidden = !on;
    });
  }
  function fallbackCopy(text, done) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    try { if (document.execCommand("copy")) done(); } catch (e) { /* leave the text selected */ }
    document.body.removeChild(ta);
  }
  document.addEventListener("click", (e) => {
    const native = e.target.closest && e.target.closest("[data-share=native]");
    if (native) {
      const title = native.getAttribute("data-title") || document.title;
      const url = native.getAttribute("data-url") || location.href;
      const text = native.getAttribute("data-text") || title;
      navigator.share({ title, text, url }).catch(() => {});
      return;
    }
    const copy = e.target.closest && e.target.closest("[data-share=copy]");
    if (!copy) return;
    const url = copy.getAttribute("data-url") || location.href;
    const label = copy.querySelector("span") || copy;
    const prev = label.textContent;
    const done = () => {
      label.textContent = "Link copied";
      copy.classList.add("done");
      setTimeout(() => { label.textContent = prev; copy.classList.remove("done"); }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, () => fallbackCopy(url, done));
    else fallbackCopy(url, done);
  });

  const DOTS = '<svg class="o-i" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="6" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.5" fill="currentColor" stroke="none"/></svg>';
  function homeHref() {
    const a = document.querySelector(".top .brand");
    const href = (a && a.getAttribute("href")) || "../";
    return href.endsWith("/") ? href : href.replace(/\/?$/, "/");
  }
  function closeMore() { document.body.classList.remove("o-more-open"); const b = document.querySelector(".o-more-btn"); if (b) b.setAttribute("aria-expanded", "false"); }
  function restoreLearn() {
    const top = document.querySelector(".top"), topR = document.querySelector(".top-r"), panel = document.querySelector("#o-more-panel");
    if (top && topR && topR.parentElement !== top) top.appendChild(topR);
    if (panel) panel.remove();
    const more = document.querySelector(".o-more-btn"); if (more) more.remove();
    closeMore();
  }
  function syncLearnChrome() {
    const top = document.querySelector(".top"); if (!top) return;
    document.body.classList.add("learn");
    const h1 = document.querySelector(".intro h1"); if (h1) h1.classList.add("o-large");
    let t = top.querySelector(".o-bar-title");
    if (!t) {
      t = document.createElement("span");
      t.className = "o-bar-title";
      t.setAttribute("aria-hidden", "true");
      t.textContent = "Learn";
      const brand = top.querySelector(".brand");
      if (brand && brand.nextSibling) top.insertBefore(t, brand.nextSibling);
      else top.appendChild(t);
    }
    let topR = top.querySelector(".top-r") || document.querySelector(".top-r");
    if (!topR) {
      topR = document.createElement("span");
      topR.className = "top-r";
      const existing = Array.from(top.querySelectorAll(":scope > a.ghost, :scope > a.btnlink"));
      existing.forEach((el) => topR.appendChild(el));
      const learnA = Array.from(topR.querySelectorAll("a")).find((a) => /learn/i.test(a.textContent) || /learn/i.test(a.getAttribute("href") || ""));
      if (learnA && !learnA.id) learnA.id = "learn-link";
      if (!topR.querySelector("#learn-link")) {
        const learn = document.createElement("a");
        learn.className = "ghost small btnlink";
        learn.id = "learn-link";
        learn.href = homeHref() + "learn/";
        learn.textContent = "Learn";
        topR.appendChild(learn);
      }
      const plans = document.createElement("a");
      plans.className = "ghost small btnlink";
      plans.id = "my-plans-btn";
      plans.href = homeHref() + "?view=plan";
      plans.textContent = "Planner";
      topR.appendChild(plans);
      top.appendChild(topR);
    } else if (!topR.querySelector("#my-plans-btn")) {
      const plans = document.createElement("a");
      plans.className = "ghost small btnlink";
      plans.id = "my-plans-btn";
      plans.href = homeHref() + "?view=plan";
      plans.textContent = "Planner";
      topR.appendChild(plans);
    }
    const compact = window.matchMedia("(max-width: 1023px)").matches;
    document.body.classList.toggle("o-compact-chrome", compact);
    if (!compact) { restoreLearn(); return; }
    let more = top.querySelector(".o-more-btn");
    if (!more) {
      more = document.createElement("button");
      more.type = "button";
      more.className = "o-icon-btn o-more-btn";
      more.setAttribute("aria-label", "Menu");
      more.setAttribute("aria-haspopup", "true");
      more.setAttribute("data-o", "more");
      more.innerHTML = DOTS;
      top.appendChild(more);
    }
    more.setAttribute("aria-expanded", document.body.classList.contains("o-more-open") ? "true" : "false");
    let panel = document.querySelector("#o-more-panel");
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "o-more-panel";
      panel.className = "o-more-panel o-glass";
      panel.setAttribute("role", "menu");
      panel.setAttribute("aria-label", "Menu");
      document.body.appendChild(panel);
    }
    if (topR.parentElement !== panel) panel.appendChild(topR);
  }
  function onScroll() {
    const y = window.scrollY || 0;
    document.body.classList.toggle("o-scrolled", y > 40);
  }
  document.addEventListener("click", (e) => {
    const more = e.target.closest && e.target.closest("[data-o=more]");
    if (more) { document.body.classList.toggle("o-more-open"); more.setAttribute("aria-expanded", document.body.classList.contains("o-more-open") ? "true" : "false"); return; }
    if (document.body.classList.contains("o-more-open")) setTimeout(closeMore, 0);
  }, true);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", () => { syncLearnChrome(); syncShare(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { syncLearnChrome(); syncShare(); onScroll(); });
  else { syncLearnChrome(); syncShare(); onScroll(); }

  // One soft color per topic tag, the same on every page.
  const TONES = { "Productivity": "blue", "Getting started": "green", "Tools": "slate", "Daily plan": "amber", "Weekly plan": "purple", "Goals": "pink", "New Year": "coral", "Routines": "teal", "Automation": "indigo", "Family": "purple" };
  const ORDER = ["blue", "green", "amber", "purple", "pink", "teal", "coral", "indigo"];
  const toneOf = (t) => TONES[t] || ORDER[Array.from(t).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % ORDER.length];
  document.querySelectorAll(".tag:not(.agent-tag):not(.tool-tag), #l-tags .chip").forEach((el) => { const t = (el.dataset.tag || el.textContent).trim(); if (t) el.dataset.tone = toneOf(t); });

  const q = document.getElementById("l-search"), tags = document.getElementById("l-tags"), cards = Array.from(document.querySelectorAll(".l-card"));
  if (!q || !cards.length) return;
  function filter() {
    const words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
    const on = Array.from(tags.querySelectorAll(".chip[aria-pressed=true]")).map((c) => c.dataset.tag);
    let shown = 0;
    cards.forEach((c) => {
      const okText = words.every((w) => c.dataset.text.includes(w)), okTag = !on.length || on.some((t) => c.dataset.tags.split("|").includes(t));
      c.hidden = !(okText && okTag); if (!c.hidden) shown++;
    });
    document.getElementById("l-none").hidden = shown > 0;
  }
  q.addEventListener("input", filter);
  tags.addEventListener("click", (e) => { const c = e.target.closest(".chip"); if (!c) return; c.setAttribute("aria-pressed", c.getAttribute("aria-pressed") === "true" ? "false" : "true"); filter(); });
})();
