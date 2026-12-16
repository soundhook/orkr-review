// Back closes the open sheet (all users). Phones swipe back or press Back to dismiss a sheet or the menu; without this, Back
// left ORKr instead. When a sheet or the menu opens, ORKr adds one history step; Back closes the sheet through its own Close
// button, so every close rule (focus, unsaved edits) is the same as tapping X. Closing any other way removes that step again.
(function () {
  if (!window.history || typeof history.pushState !== "function") return;
  let pushed = false, skip = 0, opener = null, lastOut = null;
  // Dec 14 sweep (all users, desktop): taking our own step back made the browser put the page back where it was when the sheet opened,
  // which undid a scroll done on close (Make a task from Review notes opens the form at the top, and it ended up off screen). Keep the page where it is.
  let keepAt = null;
  const holdScroll = () => { const k = keepAt; keepAt = null; if (!k) return; const put = () => { if (window.scrollX !== k.x || window.scrollY !== k.y) window.scrollTo(k.x, k.y); }; put(); requestAnimationFrame(put); setTimeout(put, 60); };
  // Keyboard users: remember what opened a sheet, and put focus back there when the sheet closes and focus fell to the page.
  document.addEventListener("focusin", (e) => { const t = e.target; if (t && t.closest && !t.closest("[role=dialog]")) lastOut = t; }, true);
  // Any open dialog: ORKr's sheets and menu, and the older full guide sheet (#sheet).
  const top = () => { const ms = [...document.querySelectorAll("[role=dialog][aria-modal=true]")].filter((m) => m.getClientRects().length && getComputedStyle(m).display !== "none" && getComputedStyle(m).visibility !== "hidden" && m.children.length); return ms[ms.length - 1] || null; };
  const sync = () => {
    const m = top();
    if (m && !pushed) { opener = lastOut; try { history.pushState(history.state, "", location.href); pushed = true; } catch (e) { /* old browser */ } }
    else if (!m && pushed) { pushed = false; skip++; keepAt = { x: window.scrollX, y: window.scrollY }; history.back(); refocus(); }
  };
  const refocus = () => { const o = opener; opener = null; const a = document.activeElement;
    if (o && o.isConnected && o.getClientRects().length && (!a || a === document.body || a === document.documentElement)) { try { o.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } };
  window.addEventListener("popstate", () => {
    if (skip) { skip--; holdScroll(); return; }
    if (!pushed) return; pushed = false;
    const m = top(); if (!m) return;
    const x = m.querySelector('.sx-gw-x, [data-sx=menu-close][aria-label^="Close"], [aria-label^="Close"]') || [...m.querySelectorAll("button")].find((b) => /^close$/i.test(b.textContent.trim()));
    if (x) x.click(); else document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    if (!top()) refocus();
    setTimeout(() => { if (top() && !pushed) sync(); }, 0); // a sheet that asked to keep unsaved edits stays open: give Back its step again
  });
  let q = false; const later = () => { if (q) return; q = true; setTimeout(() => { q = false; sync(); }, 0); };
  const start = () => { if (!document.body) return setTimeout(start, 200);
    new MutationObserver(later).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    new MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ["class", "hidden", "open", "style"], childList: true, subtree: true }); sync(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
