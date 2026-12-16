/* Owner-only waitlist count and list. Uses the owner's signed-in browser, the ORKr key this browser already saved for sync,
   or a key typed here. The key is held in memory for this tab, sent only to this site in an Authorization header, never logged. */
(function () {
  "use strict";
  var $ = function (i) { return document.getElementById(i); };
  var key = "";
  try { key = localStorage.getItem("orkr.sync.key") || ""; } catch (e) { key = ""; }
  function get(path, k) {
    var h = {}; if (k) h.Authorization = "Bearer " + k;
    return fetch(path, { headers: h, credentials: "same-origin", cache: "no-store" });
  }
  function show(j) {
    $("wa-key").hidden = true; $("wa-data").hidden = false;
    var ml = j.mail || {}; $("wa-status").textContent = "Signed in as the owner. Owner emails: " + (ml.sent || 0) + " sent, " + (ml.failed || 0) + " failed" + (ml.lastError ? " (last: " + ml.lastError + ")" : "") + ".";
    $("wa-count").textContent = String(j.count); $("wa-24").textContent = String(j.last24h); $("wa-7").textContent = String(j.last7d); $("wa-land").textContent = String(j.from_landing);
    var tb = $("wa-rows"); tb.textContent = "";
    (j.recent || []).forEach(function (r) {
      var tr = document.createElement("tr");
      [r.email, r.name || "", new Date(r.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })].forEach(function (v) { var td = document.createElement("td"); td.textContent = v; tr.appendChild(td); });
      tb.appendChild(tr);
    });
  }
  function ask(msg) { $("wa-key").hidden = false; $("wa-data").hidden = true; $("wa-status").textContent = msg; }
  function load(k) {
    return get("/api/waitlist/admin", k).then(function (r) {
      if (r.status === 200) return r.json().then(function (j) { key = k; show(j); return true; });
      return false;
    }).catch(function () { return false; });
  }
  load(key).then(function (ok) {
    if (ok) return;
    return load("").then(function (ok2) { if (!ok2) ask("Sign in to see the list."); });
  });
  $("wa-key").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var k = $("wa-key-in").value.trim(); $("wa-key-msg").textContent = "";
    if (!k) { $("wa-key-msg").textContent = "Enter your key."; return; }
    load(k).then(function (ok) { $("wa-key-in").value = ""; if (!ok) $("wa-key-msg").textContent = "That key was not accepted."; });
  });
  $("wa-csv").addEventListener("click", function () {
    get("/api/waitlist/export", key).then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) {
      if (!b) return; var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "orkr-waitlist.csv"; document.body.appendChild(a); a.click(); a.remove();
    });
  });
})();
