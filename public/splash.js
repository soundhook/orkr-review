/* First-visit splash for all users. Sets orkr_splash_seen and never blocks the app. */
(function () {
  var KEY = "orkr_splash_seen";
  var CAP = 2000;
  var html = document.documentElement;
  function classic() {
    try {
      if (/(?:^|[?&])classic=1(?:&|$)/.test(location.search || "")) return true;
      if (localStorage.getItem("orkr.classic") === "1") return true;
    } catch (e) {}
    return false;
  }
  function already() {
    try { return localStorage.getItem(KEY) === "1"; } catch (e) { return true; }
  }
  function mark() {
    try { localStorage.setItem(KEY, "1"); } catch (e) {}
  }
  function reduceOn() {
    try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; }
  }
  function darkOn() {
    try { if (window.OrkrTheme) return window.OrkrTheme.isDark(); } catch (e) {}
    try { return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches); } catch (e) { return false; }
  }
  // First-page version: ?fp=pick|night|steps|possible|base (kept in this browser), else FP_DEFAULT. simple-ui.js reads html[data-fp].
  var FP_DEFAULT = "possible", FP_OK = /^(pick|night|steps|possible|base)$/, fp = null;
  try { var fm = /(?:^|[?&])fp=([a-z]+)(?:&|$)/.exec(location.search || ""); if (fm && FP_OK.test(fm[1])) { fp = fm[1]; localStorage.setItem("orkr.fp", fp); } else fp = localStorage.getItem("orkr.fp"); } catch (e) { fp = null; }
  if (!FP_OK.test(fp || "")) fp = FP_DEFAULT;
  html.setAttribute("data-fp", fp);
  if (classic() || already() || fp !== "base") {
    html.classList.add("sx-splash-skip");
    return;
  }

  var done = false, boot = null, timer = 0, obs = null;
  function dismiss() {
    if (done) return;
    done = true;
    if (timer) { clearTimeout(timer); timer = 0; }
    if (obs) { try { obs.disconnect(); } catch (e) {} obs = null; }
    mark();
    html.classList.add("sx-splash-skip");
    if (boot) {
      var v = boot.querySelector("video");
      if (v) {
        try { v.pause(); } catch (e) {}
        try { v.removeAttribute("src"); v.load(); } catch (e) {}
      }
      if (boot.parentNode) boot.parentNode.removeChild(boot);
    }
  }

  function setup() {
    boot = document.getElementById("sx-boot");
    if (!boot) { mark(); return; }
    if (html.classList.contains("sx-ready") || html.classList.contains("sx-legacy") || !html.classList.contains("o-simple") || html.classList.contains("sx-splash-skip")) {
      dismiss();
      return;
    }
    boot.classList.add("sx-splash-full");
    boot.setAttribute("role", "button");
    boot.setAttribute("aria-label", "Skip");
    boot.setAttribute("tabindex", "0");
    boot.removeAttribute("aria-hidden");
    var still = darkOn() ? "splash-dark.webp" : "splash-light.webp";
    var img = document.createElement("img");
    img.className = "sx-splash-still";
    img.src = still;
    img.alt = "";
    img.setAttribute("aria-hidden", "true");
    boot.appendChild(img);
    if (!reduceOn()) {
      var v = document.createElement("video");
      v.className = "sx-splash-video";
      v.muted = true;
      v.defaultMuted = true;
      v.autoplay = true;
      v.playsInline = true;
      v.setAttribute("muted", "");
      v.setAttribute("autoplay", "");
      v.setAttribute("playsinline", "");
      v.setAttribute("webkit-playsinline", "");
      v.setAttribute("preload", "auto");
      v.setAttribute("poster", still);
      v.setAttribute("aria-hidden", "true");
      v.src = darkOn() ? "splash-dark.mp4" : "splash-light.mp4";
      v.addEventListener("ended", dismiss);
      boot.appendChild(v);
      var play = v.play();
      if (play && play.catch) play.catch(function () {});
    }
    boot.addEventListener("click", dismiss);
    boot.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
        e.preventDefault();
        dismiss();
      }
    });
    obs = new MutationObserver(function () {
      if (html.classList.contains("sx-ready") || html.classList.contains("sx-legacy") || html.classList.contains("sx-splash-skip")) dismiss();
    });
    obs.observe(html, { attributes: true, attributeFilter: ["class"] });
    if (html.classList.contains("sx-ready") || html.classList.contains("sx-legacy") || html.classList.contains("sx-splash-skip")) { dismiss(); return; }
    timer = setTimeout(dismiss, CAP);
  }

  if (document.getElementById("sx-boot")) setup();
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup);
  else setup();
})();
