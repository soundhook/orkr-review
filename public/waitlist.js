/* ORKr waitlist forms (landing card and /waitlist). One email field, optional name, Join. Sends nothing but what the person typed. */
(function () {
  "use strict";
  var KEY = "orkr.waitlist.v1";
  function joined() { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } }
  function remember(on) { try { if (on) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch (e) { /* private mode */ } }
  function msg(card, text) { var m = card.querySelector(".wl-msg"); if (m) m.textContent = text || ""; }
  function done(card, on) { card.classList.toggle("is-done", !!on); if (on) { var t = card.querySelector(".wl-done-t"); if (t) { t.setAttribute("tabindex", "-1"); try { t.focus({ preventScroll: true }); } catch (e) { /* old browser */ } } } }
  function bind(card) {
    var form = card.querySelector("form.wl-form");
    if (!form || form.__wl) return; form.__wl = true;
    if (joined()) done(card, true);
    var btn = form.querySelector(".wl-btn"), email = form.querySelector('input[type="email"]');
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      msg(card, "");
      var v = (email.value || "").trim();
      if (!v || v.indexOf("@") < 1 || v.lastIndexOf(".") < v.indexOf("@")) { msg(card, "That email does not look right. Check it and try again."); email.setAttribute("aria-invalid", "true"); email.focus(); return; }
      email.removeAttribute("aria-invalid");
      var nameEl = form.querySelector('input[name="name"]'), hp = form.querySelector('input[name="wl_site"]');
      btn.disabled = true; var old = btn.textContent; btn.textContent = "Joining";
      fetch("/api/waitlist", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ email: v, name: nameEl ? nameEl.value : "", website: hp ? hp.value : "", src: card.getAttribute("data-src") || "page" }) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, body: j }; }); })
        .then(function (o) {
          btn.disabled = false; btn.textContent = old;
          if (o.status === 200 && o.body && o.body.ok) { remember(true); form.reset(); done(card, true); return; }
          if (o.status === 400) { msg(card, "That email does not look right. Check it and try again."); email.setAttribute("aria-invalid", "true"); email.focus(); return; }
          if (o.status === 429) { msg(card, "Too many tries from this network. Please try again in a while."); return; }
          msg(card, "Something went wrong. Please try again.");
        })
        .catch(function () { btn.disabled = false; btn.textContent = old; msg(card, "Could not reach ORKr. Check your connection and try again."); });
    });
    var again = card.querySelector("[data-wl-again]");
    if (again) again.addEventListener("click", function () { done(card, false); remember(false); email.focus(); });
  }
  function bindRemove(rf) {
    if (rf.__wl) return; rf.__wl = true;
    rf.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var i = rf.querySelector("input[type=email]"), v = (i.value || "").trim(), out = rf.querySelector(".wl-rm-msg");
      if (!v || v.indexOf("@") < 1) { out.textContent = "Enter the email you used."; return; }
      fetch("/api/waitlist/remove", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ email: v }) })
        .then(function (r) { if (r.status === 200) { out.textContent = "Done. If that email was on the list, it is removed."; remember(false); i.value = ""; } else if (r.status === 429) out.textContent = "Too many tries. Please try again in a while."; else out.textContent = "Could not remove it. Please try again."; })
        .catch(function () { out.textContent = "Could not reach ORKr. Try again."; });
    });
  }
  function bindAccess() {
    var link = document.getElementById("wl-access-link"), form = document.getElementById("wl-access");
    if (!link || !form) return;
    var unlocked = false, code = document.getElementById("wl-access-code"), msg = document.getElementById("wl-access-msg");
    fetch("/api/access", { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) {
      if (j && j.unlocked) { unlocked = true; link.textContent = "Open the app"; }
    }).catch(function () { /* stays Have access? */ });
    link.addEventListener("click", function () {
      if (unlocked) { location.assign("/"); return; }
      var open = form.hidden; form.hidden = !open; link.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) code.focus();
    });
    form.addEventListener("submit", function (ev) {
      ev.preventDefault(); msg.textContent = "";
      var v = code.value; if (!v) { msg.textContent = "Enter your access code."; code.focus(); return; }
      var btn = form.querySelector(".wl-btn"); btn.disabled = true;
      fetch("/api/access", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ code: v }) })
        .then(function (r) {
          btn.disabled = false;
          if (r.status === 200) { code.value = ""; location.assign("/"); return; }
          code.value = "";
          msg.textContent = r.status === 401 ? "That code did not work." : r.status === 429 ? "Too many tries. Please try again later." : r.status === 503 ? "Access is not set up yet." : "Something went wrong. Please try again.";
          code.focus();
        })
        .catch(function () { btn.disabled = false; msg.textContent = "Could not reach ORKr. Try again."; });
    });
  }
  function init() { bindAccess(); var cards = document.querySelectorAll(".wl-card[data-wl]"); for (var i = 0; i < cards.length; i++) bind(cards[i]); var rs = document.querySelectorAll("form.wl-remove-form"); for (var j = 0; j < rs.length; j++) bindRemove(rs[j]); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
