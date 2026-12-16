/* App Connector (all users). MCP Directory listing pages: Help Me Connect opens a guide, one step at a time, one big button per step.
   Data comes from the connect card's data-hmc blob (name, Server URL, sign-in, test question, Claude fill-in link, agents).
   Copy and open happen in the same tap, so the browser allows the new tab. Grok's own form can't be filled from ORKr, so Grok gets
   the link on the clipboard and the name to type. Claude opens with the name and link already filled in.
   Add a task to try it: leaves a short same-origin note in localStorage and opens ORKr, which adds the task once (key: listing + agent). */
(function () {
  "use strict";
  var card = document.querySelector("[data-hmc]"); if (!card) return;
  var L; try { L = JSON.parse(card.getAttribute("data-hmc")); } catch (e) { return; }
  if (!L || !L.name || !L.mcp) return;
  var lead = card.querySelector(".hmc-lead"); if (!lead) return;
  var AG = { grok: { n: "Grok", av: "G", page: "https://grok.com/connectors" }, claude: { n: "Claude", av: "C", page: L.claude }, gemini: { n: "Gemini", av: "G", page: "https://gemini.google.com/customize/connectors" } };
  var ok3 = L.agents || {}; var ORDER = ["grok", "claude", "gemini"].filter(function (k) { return ok3[k] !== false; });
  var SKEY = "orkr.appconnector.flow." + L.slug, TRY = "orkr.appconnector.try";
  var phone = function () { return (window.matchMedia && matchMedia("(pointer:coarse)").matches) || innerWidth < 700; };
  var V = function () { return phone() ? "Tap" : "Click"; };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var I = {
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    chev: '<svg class="hmc-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    open: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'
  };
  // Flow state survives a reload or a close in this tab, so Help Me Connect picks up where the person left off.
  var S = { step: "pick", agent: "", added: false, copied: false, fix: false, copyFail: false, busy: false, t0: 0, seen: false, ok: false };
  try { var sv = JSON.parse(sessionStorage.getItem(SKEY) || "null"); if (sv && sv.step && (sv.step === "pick" || AG[sv.agent])) { S.step = sv.step; S.agent = sv.agent || ""; S.added = !!sv.added; S.copied = !!sv.copied; S.t0 = +sv.t0 || 0; S.seen = !!sv.seen; S.ok = !!sv.ok; } } catch (e) { /* private mode */ }
  function keep() { try { sessionStorage.setItem(SKEY, JSON.stringify({ step: S.step, agent: S.agent, added: S.added, copied: S.copied, t0: S.t0, seen: S.seen, ok: S.ok })); } catch (e) { /* private mode */ } }
  function hasPlan() { try { var j = JSON.parse(localStorage.getItem("orkr.ritual.v1") || "null"); return !!(j && Array.isArray(j.goals) && j.goals.length); } catch (e) { return false; } }
  // Copy without waiting: the new tab has to open inside the same tap.
  function copy(text) {
    var done = false;
    try {
      var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:-9999px;font-size:16px;opacity:0";
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length); done = document.execCommand("copy"); document.body.removeChild(ta);
    } catch (e) { done = false; }
    if (navigator.clipboard && window.isSecureContext) { try { navigator.clipboard.writeText(text).then(null, function () {}); done = true; } catch (e) { /* older browser */ } }
    return done;
  }
  // ORKr's own listing: open ORKr's 10 minute Approve window, the same one Connect Grok or Connect Claude opens in the app.
  function openPair() {
    if (L.slug !== "orkr" || !hasPlan() || !window.fetch) return;
    var o = { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: "{}" };
    try { fetch("/api/plan/start", o).then(function (r) { if (r.ok) return fetch("/api/plan/pair", o); }).catch(function () {}); } catch (e) { /* offline */ }
  }
  // ORKr's own listing: ORKr sees the connection itself (/api/plan/agents), so success is confirmed, not self-reported.
  // seen = the agent was approved for this plan since the flow began; ok = the agent has called ORKr since then.
  var VT = null, vOn = 0;
  function isOrkr() { return L.slug === "orkr" && hasPlan(); }
  function verifyOrkr() {
    if (!isOrkr() || !window.fetch || !root || !S.t0 || (S.step !== "add" && S.step !== "test")) return;
    var want = S.agent === "gemini" ? "other" : S.agent;
    fetch("/api/plan/agents", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store", body: "{}" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !Array.isArray(j.agents) || !root) return;
      var seen = false, ok = false;
      j.agents.forEach(function (g) { if (!g || g.agent !== want) return; if (g.approved_at >= S.t0 - 60000) seen = true; if (g.last_call_at && g.last_call_at >= S.t0) { seen = true; ok = true; } });
      if (seen !== S.seen || ok !== S.ok) { S.seen = seen; S.ok = ok; keep(); paint(false); }
      else { var c = root.querySelector('[data-hmc-act="check"]'); if (c) c.textContent = "Check again"; }
    }, function () {});
  }
  function watch(on) {
    if (VT) { clearInterval(VT); VT = null; }
    if (!on) return;
    vOn = Date.now();
    VT = setInterval(function () { if (Date.now() - vOn > 10 * 60000) return watch(false); if (document.visibilityState === "visible") verifyOrkr(); }, 5000);
    verifyOrkr();
  }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") verifyOrkr(); });
  window.addEventListener("focus", verifyOrkr);
  function openTab(url) { var w = null; try { w = window.open(url, "_blank", "noopener"); } catch (e) { w = null; } return w; }
  var root = null, lastFocus = null, paintAt = 0;
  // Buttons that a quick second tap could land on after the first tap redraws the step under the finger.
  var GUARD = { pick: 1, go: 1, next: 1, copyq: 1, worked: 1, task: 1, copypage: 1 , check: 1};
  function heads() {
    if (!L.signin_by) return "";
    var t = L.signin_btn ? esc(L.signin_by) + " will ask you to approve. " + V() + "&nbsp;" + esc(L.signin_btn) + "." : esc(L.signin_by) + " will ask you to sign in and approve.";
    return '<div class="hmc-heads">' + I.info + "<span>" + t + "</span></div>";
  }
  function okLine(t) { return '<div class="hmc-ok" role="status">' + I.check + "<span>" + t + "</span></div>"; }
  var NAMES = { 1: "Pick your agent", 2: "Add it", 3: "Try it", 4: "Done" };
  function frame(n, body, foot) {
    var p = ""; for (var i = 1; i <= 4; i++) p += '<i class="' + (i <= n ? "on" : "") + '"></i>';
    return '<div class="hmc-ov" data-hmc-act="scrim"><div class="hmc-sh" role="dialog" aria-modal="true" aria-labelledby="hmc-h" tabindex="-1">' + (phone() ? '<div class="hmc-grab" aria-hidden="true"></div>' : "") +
      '<div class="hmc-top"><p class="hmc-ttl">App Connector: <span>' + esc(L.name) + '</span></p><button type="button" class="hmc-x" data-hmc-act="close" aria-label="Close App Connector">' + I.x + "</button></div>" +
      '<div class="hmc-prog" aria-hidden="true">' + p + '</div><p class="hmc-stp">Step ' + n + " of 4 · " + NAMES[n] + "</p>" + body +
      '<div class="hmc-foot">' + (foot == null ? '<button type="button" class="hmc-lnk" data-hmc-act="back">Back</button><span></span>' : foot) + "</div></div></div>";
  }
  function view() {
    var a = AG[S.agent] || AG.grok, an = a.n, v = V(), vl = v.toLowerCase(), b;
    if (S.step === "pick" || !AG[S.agent]) {
      var sub = { grok: "Grok Bot app", claude: "Claude app or claude.ai", gemini: "Personal Google account in the US" };
      b = '<h2 class="hmc-h" id="hmc-h" tabindex="-1">Which agent do you use?</h2><p class="hmc-sub">Pick one, and you see just the steps for it.</p><ul class="hmc-ag">' +
        ORDER.map(function (k, i) { return '<li><button type="button" class="hmc-agb' + (i === 0 ? " hmc-pref" : "") + '" data-hmc-act="pick" data-a="' + k + '"><span class="hmc-av ' + k + '" aria-hidden="true">' + AG[k].av + '</span><span class="hmc-agt"><b>' + AG[k].n + "</b><span>" + sub[k] + "</span></span>" + I.chev + "</button></li>"; }).join("") + "</ul>";
      return frame(1, b, "<span></span><span></span>");
    }
    if (S.step === "add") {
      var h = '<h2 class="hmc-h" id="hmc-h" tabindex="-1">Add ' + esc(L.name) + " to " + an + "</h2>";
      var fail = S.copyFail ? '<div class="hmc-fail"><p>The copy did not go through. Press and hold the link to copy it.</p><code>' + esc(L.mcp) + "</code></div>" : "";
      var again = S.added ? '<button type="button" class="hmc-lnk blue" data-hmc-act="go">' + (S.agent === "claude" ? "Open Claude again" : S.agent === "grok" ? "Copy the link again" : "Copy and open again") + "</button>" : "<span></span>";
      var foot = '<button type="button" class="hmc-lnk" data-hmc-act="back">Back</button>' + again;
      var big = S.added ? '<button type="button" class="hmc-big hmc-go" data-hmc-act="next">' + I.check + "I added it</button>" : "";
      if (L.slug === "orkr" && !hasPlan()) {
        b = h + '<p class="hmc-sub">ORKr connects ' + an + " to the plan in this browser. You don't have one here yet. It takes one task.</p>" +
          '<a class="hmc-big" href="/" data-hmc-act="openorkr">Open ORKr</a><p class="hmc-then">Then in ORKr:</p>' +
          '<ol class="hmc-ol"><li>Add one task.</li><li>' + v + " Set an agent, then Connect " + an + ".</li></ol>" +
          '<p class="hmc-note">Already have a plan in another browser? Open ORKr there and connect from there.</p>';
        return frame(2, b, '<button type="button" class="hmc-lnk" data-hmc-act="back">Back</button><span></span>');
      }
      if (false) {
        b = h + '<p class="hmc-sub">Gemini custom apps work on a computer. Open this page on your computer to finish.</p>' +
          (S.copied ? okLine("Page link copied. Open it on your computer.") : "") + '<button type="button" class="hmc-big" data-hmc-act="copypage">' + I.copy + "Copy this page's link</button>" +
          '<p class="hmc-note">Works with a personal Google account in the US, on a computer.</p>';
        return frame(2, b, '<button type="button" class="hmc-lnk" data-hmc-act="back">Back</button><span></span>');
      }
      if (S.agent === "claude") {
        b = h + (S.added ? okLine(S.seen ? "ORKr sees Claude connected." : "Claude opened in a new tab with the name and link filled in.") : '<p class="hmc-sub">The name and link go in for you. Nothing to paste.</p>') +
          (big || '<button type="button" class="hmc-big" data-hmc-act="go">' + I.open + "Open Claude with it filled in</button>") +
          '<p class="hmc-then">Then in Claude:</p><ol class="hmc-ol"><li>' + v + " Add.</li><li>" + v + " Connect.</li></ol>" + heads() +
          '<p class="hmc-note">Claude asked you to sign in? Sign in, then come back and ' + vl + " the button again.</p>";
      } else if (S.agent === "gemini") {
        b = h + (S.added ? okLine(S.seen ? "ORKr sees Gemini connected." : "Link copied. Gemini opened in a new tab.") : '<p class="hmc-sub">One button copies the link and opens Gemini. Then you paste it.</p>') + fail +
          (big || '<button type="button" class="hmc-big" data-hmc-act="go">' + I.open + "Copy the link and open Gemini</button>") +
          '<p class="hmc-then">Then in Gemini:</p><ol class="hmc-ol"><li>' + v + " + Custom at the top right, next to Search.</li><li>Paste the link. If it asks for a name, use this one:</li></ol>" +
          '<div class="hmc-name"><span>' + esc(L.name) + '</span><button type="button" class="hmc-mini" data-hmc-act="copyname">Copy name</button></div><ol class="hmc-ol hmc-ol4" style="counter-reset:s 2"><li>Follow the steps on screen to connect.</li></ol>' + heads() +
          '<p class="hmc-note">Not on the Connectors page? ' + v + " Customize in the left menu, then Connectors. Needs a personal Google account in the US.</p>";
      } else {
        b = h + (S.added ? okLine(S.seen ? "ORKr sees Grok connected." : "Link copied.") : '<p class="hmc-sub">One button copies the link. Then you paste it in the Grok Bot app.</p>') + fail +
          (big || '<button type="button" class="hmc-big" data-hmc-act="go">' + I.copy + "Copy the link</button>") +
          '<p class="hmc-then">Then in the Grok Bot app:</p><ol class="hmc-ol"><li>' + v + " Add Connectors, scroll to the bottom, then " + vl + " Custom Connector.</li><li>Paste the link. If it asks for a name, use this one:</li></ol>" +
          '<div class="hmc-name"><span>' + esc(L.name) + '</span><button type="button" class="hmc-mini" data-hmc-act="copyname">Copy name</button></div><ol class="hmc-ol hmc-ol4" style="counter-reset:s 2"><li>Follow the steps on screen to connect.</li></ol>' + heads();

      }
      return frame(2, b, foot);
    }
    if (S.step === "test") {
      var vo = isOrkr() && S.t0;
      b = '<h2 class="hmc-h" id="hmc-h" tabindex="-1">Try it in ' + an + '</h2><p class="hmc-sub">Ask ' + an + " this. " + (vo ? "ORKr sees the question come in and confirms it here.</p>" : "If it answers using " + esc(L.name) + ", you are connected.</p>") +
        (S.copied ? okLine("Copied. Paste it in " + an + " and send it.") : "") + '<div class="hmc-q">' + esc(L.ask) + "</div>";
      if (!S.copied) b += '<button type="button" class="hmc-big" data-hmc-act="copyq">' + I.copy + "Copy test question</button>";
      else if (vo && !S.ok) {
        b += '<p class="hmc-note" role="status" style="margin-bottom:12px">Waiting for ' + an + " to ask ORKr. This checks by itself when you come back here.</p>" +
          '<button type="button" class="hmc-big" data-hmc-act="check">Check again</button>';
        if (S.fix) b += '<div class="hmc-fix" role="status"><b>Most common fix</b>Start a new chat in ' + an + " and ask again. Still nothing? Go Back and add it again, then " + vl + " Approve in ORKr.</div>";
      } else if (vo) {
        b = b.replace('<div class="hmc-q">', okLine(an + " read your ORKr plan. It works.") + '<div class="hmc-q">');
        b += '<button type="button" class="hmc-big hmc-go" data-hmc-act="worked">' + I.check + "Finish</button>";
      } else {
        b += '<button type="button" class="hmc-big hmc-go" data-hmc-act="worked">' + I.check + "It worked</button>";
        if (S.fix) b += '<div class="hmc-fix" role="status"><b>Most common fix</b>Start a new chat in ' + an + " and ask again. Still nothing? Go Back and add it again." + (S.agent === "gemini" ? " Make sure you are signed in with a personal Google account." : "") + "</div>";
      }
      return frame(3, b, '<button type="button" class="hmc-lnk" data-hmc-act="back">Back</button>' + (S.copied && !S.fix && !(vo && S.ok) ? '<button type="button" class="hmc-lnk blue" data-hmc-act="fix">Didn\'t work?</button>' : "<span></span>"));
    }
    var tt = "Try " + L.name + " with " + an, plan = hasPlan();
    b = '<div class="hmc-c"><div class="hmc-done" aria-hidden="true">' + I.check + '</div><h2 class="hmc-h" id="hmc-h" tabindex="-1">' + esc(L.name) + " is connected to " + an + '.</h2><p class="hmc-sub">' + an + " can now use it on the tasks you set in ORKr.</p></div>" +
      (plan ? '<button type="button" class="hmc-big" data-hmc-act="task"' + (S.busy ? " disabled" : "") + ">" + I.plus + (S.busy ? "Adding it" : "Add a task to try it") + '</button><p class="hmc-note hmc-c">Adds &ldquo;' + esc(tt) + "&rdquo; to Today.</p>"
        : '<a class="hmc-big" href="/" data-hmc-act="openorkr">Open ORKr</a><p class="hmc-note hmc-c">Plan your tasks and set ' + an + " on them.</p>");
    return frame(4, b, '<span></span><button type="button" class="hmc-lnk" data-hmc-act="close">Close</button>');
  }
  function paint(focusHead) {
    if (!root) return;
    root.className = "hmc-root" + (phone() ? " hmc-ph" : "");
    root.innerHTML = view(); paintAt = Date.now();
    if (isOrkr() && S.t0 && (S.step === "add" || S.step === "test")) { if (!VT) watch(true); } else if (VT) watch(false);
    var h = root.querySelector("#hmc-h"); if (focusHead && h) { try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); } }
  }
  function openSheet() {
    if (root) return;
    lastFocus = document.activeElement; root = document.createElement("div"); document.body.appendChild(root);
    document.documentElement.classList.add("hmc-lock"); paint(true);
  }
  function closeSheet() {
    if (!root) return;
    if (S.step === "done") { S = { step: "pick", agent: "", added: false, copied: false, fix: false, copyFail: false, busy: false }; try { sessionStorage.removeItem(SKEY); } catch (e) { /* private mode */ } }
    watch(false); root.remove(); root = null; document.documentElement.classList.remove("hmc-lock");
    try { (lastFocus && lastFocus.focus ? lastFocus : lead).focus({ preventScroll: true }); } catch (e) { /* gone */ }
  }
  function go(step) { S.step = step; S.fix = false; S.copyFail = false; if (step !== "test") S.copied = false; if (step === "pick") { S.added = false; } keep(); paint(true); }
  lead.addEventListener("click", function () { openSheet(); });
  document.addEventListener("keydown", function (e) {
    if (!root) return;
    if (e.key === "Escape") { e.preventDefault(); closeSheet(); return; }
    if (e.key === "Tab") { var f = root.querySelectorAll("button:not([disabled]),a[href]"); if (!f.length) return; var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
  });
  document.addEventListener("mousedown", function (e) { if (root && root.contains(e.target) && e.detail > 1 && !e.target.closest(".hmc-q,.hmc-name span,.hmc-fail code")) e.preventDefault(); });
  document.addEventListener("click", function (e) {
    if (!root || !root.contains(e.target)) return;
    var el = e.target.closest("[data-hmc-act]"); if (!el) return;
    var act = el.getAttribute("data-hmc-act");
    if (act === "scrim") { if (e.target === el && Date.now() - paintAt >= 450) closeSheet(); return; } // a double tap must not close the sheet when the new step is shorter
    if (act === "openorkr") return; // a real link
    // A quick second tap lands on whatever the first tap drew under the finger. Big buttons ignore taps within 450 ms of a redraw.
    if (GUARD[act] && Date.now() - paintAt < 450) { e.preventDefault(); return; }
    if (act === "close") return closeSheet();
    if (act === "pick") { S.agent = el.getAttribute("data-a"); S.added = false; S.t0 = L.slug === "orkr" ? Date.now() : 0; S.seen = false; S.ok = false; openPair(); return go("add"); }
    if (act === "back") { if (S.step === "add") return go("pick"); if (S.step === "test") { S.added = true; return go("add"); } return go("pick"); }
    if (act === "go") {
      var a = AG[S.agent]; if (!a) return;
      var copied = S.agent === "claude" ? true : copy(L.mcp);
      if (S.agent !== "grok") openTab(S.agent === "claude" ? L.claude : a.page); // grok.com/connectors opens a plain chat (Dec 15), so Grok copies only
      openPair();
      S.added = true; S.copyFail = !copied; keep(); return paint(false);
    }
    if (act === "copyname") { copy(L.name); el.textContent = "Copied"; return; }
    if (act === "copypage") { copy(location.origin + location.pathname); openPair(); S.copied = true; keep(); return paint(false); }
    if (act === "next") return go("test");
    if (act === "copyq") { copy(L.ask); S.copied = true; keep(); return paint(false); }
    if (act === "check") { verifyOrkr(); el.textContent = "Checking"; return; }
    if (act === "fix") { S.fix = true; return paint(false); }
    if (act === "worked") return go("done");
    if (act === "task") {
      if (S.busy) return; S.busy = true; paint(false);
      var an = (AG[S.agent] || AG.grok).n;
      try { localStorage.setItem(TRY, JSON.stringify({ key: "ac:" + L.slug + ":" + (S.agent || "grok"), text: "Try " + L.name + " with " + an, at: Date.now() })); } catch (e) { S.busy = false; return paint(false); }
      S = { step: "pick", agent: "", added: false, copied: false, fix: false, copyFail: false, busy: true }; try { sessionStorage.removeItem(SKEY); } catch (e) { /* private mode */ }
      location.href = "/?view=plan";
    }
  });
  window.addEventListener("resize", function () { if (root) { var ph = phone(); if (ph !== root.classList.contains("hmc-ph")) paint(false); } });
  window.addEventListener("pageshow", function (e) { if (e.persisted && S.busy) { S.busy = false; if (root) paint(false); } });
})();
