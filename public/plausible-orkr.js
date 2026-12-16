/* ORKr page view counter, part 2 of 2 (part 1 is the Plausible script tag in each page's head).
   Plausible sets no cookies and stores nothing on the visitor's device, so no cookie banner is needed.
   This file sends one page view per page load, with a cleaned address: origin + path only, plus the campaign tags Plausible
   already reads (ref, source, utm_*). The part after # and every other query value (session ids, sync codes, typed plans)
   is dropped here, before anything leaves the browser. It never sends what you type.
   If the Plausible script is blocked or offline, this does nothing. ORKr's own counter (orkr-track.js) is separate. */
(function (w) {
  "use strict";
  try {
    if (!w.plausible) w.plausible = function () { (w.plausible.q = w.plausible.q || []).push(arguments); };
    var L = w.location, keep = ["ref", "source", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"], out = [];
    var p = new URLSearchParams(L.search || "");
    keep.forEach(function (k) { var v = p.get(k); if (v) out.push(encodeURIComponent(k) + "=" + encodeURIComponent(v.slice(0, 100))); });
    w.plausible("pageview", { u: L.origin + L.pathname + (out.length ? "?" + out.join("&") : "") });
  } catch (e) { /* counting never breaks the page */ }
})(window);
