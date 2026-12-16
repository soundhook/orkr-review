/* ORKr first-party signup tracking (all users). No third-party analytics. Sends only an event name and a few fixed words
   (plan, step, entry) to ORKr's own /api/track. The campaign tag stays in a first-party cookie that the server reads itself.
   OrkrTrack.ev(name, props) sends one event. OrkrTrack.once(name) sends it once per browser (signup). */
(function (root) {
  "use strict";
  var doc = root.document;
  function apiOk() { var m = doc && doc.querySelector('meta[http-equiv="Content-Security-Policy"]'); return !(m && /connect-src 'none'/.test(m.getAttribute("content") || "")); }
  function ev(name, props) {
    try {
      if (!apiOk() || !root.fetch) return;
      var b = { ev: String(name || "") };
      if (props) for (var k in props) if (k === "plan" || k === "step" || k === "entry" || k === "fp") b[k] = props[k];
      b.path = root.location ? root.location.pathname : "/";
      root.fetch("/api/track", { method: "POST", credentials: "same-origin", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).catch(function () {});
    } catch (e) { /* tracking never breaks the app */ }
  }
  function once(name, props) {
    var key = "orkr.track." + name;
    try { if (root.localStorage.getItem(key) === "1") return false; root.localStorage.setItem(key, "1"); } catch (e) { return false; }
    ev(name, props); return true;
  }
  root.OrkrTrack = { ev: ev, once: once };
})(typeof window !== "undefined" ? window : globalThis);
