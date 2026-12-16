/* ORKr appearance (all users). Auto follows the local time of day: light from 7 AM to 7 PM, dark otherwise.
   A Light or Dark choice made in Menu wins and is kept in this browser (localStorage "orkr.theme").
   The app's dark styles live in prefers-color-scheme media queries; this file switches those queries on or off
   so the look stays exactly the same as before, only the choice of light or dark changes. Loaded in <head>, after the stylesheets. */
(function () {
  var KEY = "orkr.theme", DAY_START = 7, DAY_END = 19, RECHECK_MS = 2 * 60 * 1000;
  var html = document.documentElement;
  var orig = typeof WeakMap === "function" ? new WeakMap() : null;
  var PCS = /prefers-color-scheme/i;
  var current = null;

  function choice() {
    try { var v = localStorage.getItem(KEY); return v === "light" || v === "dark" ? v : "auto"; } catch (e) { return "auto"; }
  }
  function dayNow() { var h = new Date().getHours(); return h >= DAY_START && h < DAY_END; }
  function effective() { var c = choice(); return c === "auto" ? (dayNow() ? "light" : "dark") : c; }

  function fixRules(rules, dark) {
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (r.media && typeof r.media.mediaText === "string") {
        var o = orig && orig.has(r) ? orig.get(r) : r.media.mediaText;
        if (PCS.test(o)) {
          if (orig && !orig.has(r)) orig.set(r, o);
          var wantDark = /dark/i.test(o);
          var on = wantDark ? dark : !dark;
          var next = o.replace(/\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)/gi, on ? "(min-width: 0px)" : "(max-width: 0px)");
          try { if (r.media.mediaText !== next) r.media.mediaText = next; } catch (e) {}
          continue;
        }
      }
      if (r.cssRules && r.cssRules.length && !(typeof CSSKeyframesRule === "function" && r instanceof CSSKeyframesRule)) {
        try { fixRules(r.cssRules, dark); } catch (e) {}
      }
    }
  }
  function fixSheets(dark) {
    var list = document.styleSheets;
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      try { if (s.cssRules) fixRules(s.cssRules, dark); } catch (e) {}
    }
  }
  function fixMediaEls(dark) {
    var els = document.querySelectorAll("source[media*='prefers-color-scheme'], link[media*='prefers-color-scheme']");
    for (var i = 0; i < els.length; i++) {
      var el = els[i], o = el.getAttribute("data-orkr-media") || el.getAttribute("media") || "";
      if (!PCS.test(o)) continue;
      if (!el.hasAttribute("data-orkr-media")) el.setAttribute("data-orkr-media", o);
      var wantDark = /dark/i.test(o), on = wantDark ? dark : !dark;
      el.setAttribute("media", on ? "all" : "not all");
    }
  }
  function fixMeta(theme) {
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    if (!metas.length) return;
    var pick = null, plain = null;
    for (var i = 0; i < metas.length; i++) {
      var m = metas[i].getAttribute("media") || "";
      if (!m) plain = metas[i];
      else if (m.toLowerCase().indexOf(theme) >= 0) pick = metas[i];
    }
    if (pick && plain && plain !== pick) plain.setAttribute("content", pick.getAttribute("content"));
    else if (pick && !plain) { /* only media metas: fine */ }
  }

  function apply(force) {
    var theme = effective(), dark = theme === "dark";
    fixSheets(dark);
    fixMediaEls(dark);
    fixMeta(theme);
    try { html.style.colorScheme = theme; } catch (e) {}
    var changed = current !== theme;
    current = theme;
    html.setAttribute("data-orkr-theme", theme);
    html.setAttribute("data-orkr-theme-choice", choice());
    if ((changed || force) && typeof window.CustomEvent === "function") {
      try { window.dispatchEvent(new CustomEvent("orkr-theme", { detail: { theme: theme, choice: choice() } })); } catch (e) {}
    }
  }

  function setChoice(c) {
    try { if (c === "light" || c === "dark") localStorage.setItem(KEY, c); else localStorage.removeItem(KEY); } catch (e) {}
    apply(true);
  }

  window.OrkrTheme = {
    choice: choice,
    theme: function () { return current || effective(); },
    isDark: function () { return (current || effective()) === "dark"; },
    set: setChoice,
    refresh: function () { apply(false); }
  };

  apply(false);
  // Stylesheets that finish loading after this script, and nodes added later (pictures, sheets).
  document.addEventListener("load", function (e) { var t = e.target; if (t && (t.tagName === "LINK" || t.tagName === "STYLE")) apply(false); }, true);
  if (typeof MutationObserver === "function") {
    var queued = false;
    var mo = new MutationObserver(function () {
      if (queued) return; queued = true;
      setTimeout(function () { queued = false; apply(false); }, 0);
    });
    mo.observe(html, { childList: true, subtree: true });
  }
  document.addEventListener("DOMContentLoaded", function () { apply(false); });
  window.addEventListener("load", function () { apply(false); });
  window.addEventListener("focus", function () { apply(false); });
  window.addEventListener("pageshow", function () { apply(false); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) apply(false); });
  window.addEventListener("storage", function (e) { if (!e || e.key === KEY || e.key === null) apply(false); });
  setInterval(function () { apply(false); }, RECHECK_MS);
})();
