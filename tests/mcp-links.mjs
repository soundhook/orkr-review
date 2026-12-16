// MCP connector address test (Dec 14), LOCAL ONLY. Seeds the busy-shape plan and puts the owner's "Look into enterprise marketplaces"
// result (MCP address followed by a period, then a normal help-page URL, long enough for Show all) on a task waiting for his OK.
// Usage: ORKR_BASE=http://127.0.0.1:PORT [TAG=after] node tests/mcp-links.mjs <chromium|webkit> <phone|desktop> <light|dark> [standalone]
import fs from "node:fs";
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./cards/brief-lib.mjs";
import { seedPlanInPage, addNotes } from "./fixtures/busy-shape.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev = process.argv[3] || "phone", scheme = process.argv[4] || "light", sa = process.argv[5] === "standalone", TAG = process.env.TAG || "after";
const V = eng + "-" + dev + "-" + scheme + (sa ? "-standalone" : "");
const TREE = new URL("..", import.meta.url).pathname;
const OUT = TREE + "screenshots/for-owner/"; fs.mkdirSync(OUT, { recursive: true });
const C = mkCheck(), ok = C.ok;
const RES = "How Beehiiv + ORKr fit, and what to do:\n\n1) Beehiiv has an official MCP: https://mcp.beehiiv.com/mcp. You sign in with your beehiiv account; it's on every plan (help page: https://www.beehiiv.com/support/article/39255979546263-getting-started-with-the-beehiiv-mcp). You can also use the older address https://mcp.beehiiv.com/sse/ or (https://orkr.app/mcp).\n\n2) ORKr can read subscriber counts and posts once it is connected, so a weekly numbers task can report back to you here.\n\n3) Next step: add the connector in your agent, then set a weekly task for it. Details at https://orkr.app/builders.";
const b = await launch(eng); const ctx = await ctxFor(b, eng, dev, scheme, BASE);
if (eng === "chromium") { try { await ctx.grantPermissions(["clipboard-read", "clipboard-write"]); } catch (e) {} }
const p = await ctx.newPage(); const errs = watch(p); p.setDefaultTimeout(9000);
const pops = []; ctx.on("page", (np) => { if (np !== p) { pops.push(np); np.on("framenavigated", (f) => console.log("POPNAV " + f.url())); } });
if (sa) await p.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} } : mm(q)); Object.defineProperty(screen, "height", { get: () => window.innerHeight }); Object.defineProperty(screen, "width", { get: () => window.innerWidth }); });
const W = (ms) => p.waitForTimeout(ms);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(1500); };
const shot = async (n) => { await p.screenshot({ path: OUT + TAG + "-" + n + "-" + V + ".png" }); };
const dock = (desk) => p.evaluate((desk) => { if (desk) { const rail = document.querySelector(".sx-rail"); if (!rail) return { vis: false }; const bs = Array.from(rail.querySelectorAll("[data-sx=nav]")).filter((b) => b.getClientRects().length); const shown = bs.filter((b) => { const r = b.getBoundingClientRect(); if (!(r.bottom > 0 && r.top < innerHeight && r.height > 10)) return false; const m = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(m && rail.contains(m)); }); return { vis: getComputedStyle(rail).display !== "none" && bs.length >= 2 && shown.length === bs.length, railTop: Math.round(rail.getBoundingClientRect().top), btns: bs.map((b) => b.textContent.trim()), shown: shown.length, hit: "dock" }; } const d = document.querySelector(".sx-dock"); if (!d) return { vis: false }; const r = d.getBoundingClientRect(), cs = getComputedStyle(d); const btns = Array.from(d.querySelectorAll("button")).map((x) => x.textContent.trim()); const mid = document.elementFromPoint(innerWidth / 2, Math.min(r.top + 20, innerHeight - 1)); return { vis: cs.display !== "none" && cs.visibility !== "hidden" && +cs.opacity > 0.1 && r.height > 20 && r.top < innerHeight && r.bottom > innerHeight - r.height - 2, top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, btns, hit: mid ? (mid.closest(".sx-dock") ? "dock" : String(mid.className)) : null }; }, desk);
const isAfter = TAG !== "before";
try {
  await fetch(BASE + "/__reset-limits"); await ctx.clearCookies();
  await p.goto(BASE + "/", { waitUntil: "load" }); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await p.reload({ waitUntil: "load" }); await W(1000);
  await p.fill("#sx-goal-text", "ORKestrate"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(500);
  await p.fill("#sx-task-text", "Find 3 bounce houses under $300"); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700);
  await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await W(500); await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click(); await W(600);
  const ag = await connectAgent(ctx, BASE, "grok"); await back(); await back();
  const gid = (await ag.mcp("list_goals")).goals.find((g) => g.text === "ORKestrate").id;
  await p.evaluate(seedPlanInPage); await addNotes(ag.mcp, gid); await back(); await back();
  await p.evaluate((res) => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); const g = j.goals[0];
    g.subtasks.push({ id: "fxmcp", text: "Look into enterprise marketplaces", who: "agent", type: "agent", agent_id: "grok", status: "check", done: false, done_at: null, rounds: [], notes: [{ by: "You", text: "Are there any marketplaces that would be a good place for ORKr to be found?" }], priority: "med", bucket: "today", created_at: new Date().toISOString(), offer_set: true, result: res });
    localStorage.setItem("orkr.ritual.v1", JSON.stringify(j)); }, RES);
  await p.reload({ waitUntil: "load" }); await W(1800);
  let card = p.locator(".sx-task", { hasText: "Look into enterprise marketplaces" }).first();
  ok(await card.count() === 1, "the marketplace task shows on Today");
  const pb = p.locator("[data-sx=nav][data-k=plan]:visible").filter({ has: p.locator(".sx-badge") }).first();
  const bn = await pb.locator(".sx-badge").innerText().catch(() => "");
  await pb.click(); await W(2200);
  const d1 = await dock(dev === "desktop"); ok(d1.vis && d1.hit === "dock", "after a Plan badge tap (badge " + bn + "), the bottom tab bar is visible and on top | " + JSON.stringify(d1));
  await shot("tabbar-after-badge-tap");
  { const o = await p.evaluate(() => ({ htmlTop: document.documentElement.scrollTop, bodyTop: document.body.scrollTop, winY: scrollY, vvTop: window.visualViewport ? Math.round(window.visualViewport.offsetTop) : null, vvH: window.visualViewport ? Math.round(window.visualViewport.height) : null, innerH: innerHeight, bodyRectTop: Math.round(document.body.getBoundingClientRect().top), bodyRectBottom: Math.round(document.body.getBoundingClientRect().bottom) })); console.log("SCROLLDBG " + JSON.stringify(o)); if (dev !== "desktop") ok(o.htmlTop === 0 && o.bodyTop === 0 && o.winY === 0 && o.vvTop === 0 && o.bodyRectTop === 0 && o.bodyRectBottom === o.innerH, "after the badge tap the page itself is not scrolled or shifted (only the list scrolls) | " + JSON.stringify(o)); }
  card = p.locator(".sx-task", { hasText: "Look into enterprise marketplaces" }).first();
  const info = await card.evaluate((c) => { const dr = c.querySelector(".sx-draft"); const ri = c.querySelector(".sx-review-it"); return { clamped: !!c.querySelector(".sx-draft.is-clamped"), links: Array.from(dr.querySelectorAll("a")).map((a) => a.getAttribute("href") + " | text: " + a.textContent.replace(" (opens in a new tab)", "")), mcp: Array.from(dr.querySelectorAll(".sx-mcp")).map((s) => s.querySelector("code").textContent + " | btn: " + (s.querySelector("button") || {}).textContent), review: ri ? ri.getAttribute("href") : null }; });
  console.log("INFO " + JSON.stringify(info));
  await card.scrollIntoViewIfNeeded(); await W(300);
  await shot("task-clamped");
  if (isAfter) {
    ok(info.mcp.length === 3, "three MCP addresses shown as code with Copy | " + JSON.stringify(info.mcp));
    ok(info.mcp[0] && info.mcp[0].startsWith("https://mcp.beehiiv.com/mcp |"), "the period after /mcp is not part of the address | " + (info.mcp[0] || ""));
    ok(info.mcp[1] && info.mcp[1].startsWith("https://mcp.beehiiv.com/sse/ |"), "an /sse/ address is treated as MCP | " + (info.mcp[1] || ""));
    ok(info.mcp[2] && info.mcp[2].startsWith("https://orkr.app/mcp |"), "the ) after /mcp is not part of the address | " + (info.mcp[2] || ""));
    ok(!info.links.some((h) => /\/(mcp|sse)\/?$/.test(h.split(" | ")[0])), "no MCP address is a tappable link | " + JSON.stringify(info.links));
    ok(info.links.some((h) => h.startsWith("https://www.beehiiv.com/support/article/")), "the normal help-page link stays a link");
    ok(info.links.some((h) => h.startsWith("https://orkr.app/builders")), "other normal links stay links");
    ok(!info.review || !/\/(mcp|sse)\/?$/.test(info.review), "Review it does not open an MCP address | " + info.review);
  } else {
    ok(info.links.some((h) => h.startsWith("https://mcp.beehiiv.com/mcp")), "BEFORE: the MCP address is a tappable link | " + JSON.stringify(info.links));
  }
  console.log("REVIEWIT " + info.review);
  const sa1 = card.locator("[data-sx=expand]").first();
  ok(info.clamped, "the long result starts clamped with Show all");
  if (await sa1.count()) { await sa1.click(); await W(500); }
  ok(!(await card.locator(".sx-draft.is-clamped").count()), "Show all expands the result");
  await card.scrollIntoViewIfNeeded(); await shot("task-show-all");
  if (dev !== "desktop") { const o2 = await p.evaluate(() => ({ b: document.body.scrollTop, h: document.documentElement.scrollTop })); ok(o2.b === 0 && o2.h === 0, "after Show all and scrolling the task into view, the page behind the list is still at 0 (header and tab bar stay put) | " + JSON.stringify(o2)); }
  if (isAfter) {
    const btn = card.locator("[data-sx=copy-mcp]").first();
    await btn.scrollIntoViewIfNeeded();
    const before = p.url(), pc = pops.length, pages0 = ctx.pages().length;
    await btn.dblclick(); await W(700);
    ok(p.url() === before && pops.length === pc, "double tap on Copy opens nothing | " + p.url() + " popups " + pops.length);
    let clip = null; try { clip = await p.evaluate(() => navigator.clipboard.readText()); } catch (e) { clip = "unreadable: " + e.message.slice(0, 60); }
    console.log("CLIP " + clip);
    if (clip && !clip.startsWith("unreadable") && clip !== "") ok(clip === "https://mcp.beehiiv.com/mcp", "Copy puts exactly the MCP address on the clipboard | " + clip);
    console.log("BTN after double tap: " + (await btn.innerText()));
    await shot("task-after-copy");
    await card.locator(".sx-mcp-a").first().click(); await W(800);
    ok(p.url() === before && pops.length === pc && ctx.pages().length === pages0, "tapping the MCP address opens nothing");
    const tl = await card.locator("a.sx-txtlink").first().getAttribute("target"); ok(tl === "_blank", "normal links still open in a new tab");
  }
  await p.reload({ waitUntil: "load" }); await W(1800);
  const card2 = p.locator(".sx-task", { hasText: "Look into enterprise marketplaces" });
  const n2 = await card2.first().locator(isAfter ? ".sx-mcp" : "a.sx-txtlink").count();
  ok(await card2.count() === 1 && n2 >= 1, "after reload, one marketplace task, rendering kept | " + n2);
  const d2 = await dock(dev === "desktop"); ok(d2.vis, "after reload the tab bar is visible | " + JSON.stringify(d2));
  await p.locator("[data-sx=nav][data-k=agents]:visible").first().click(); await W(700); const d3 = await dock(dev === "desktop"); ok(d3.vis, "on Agents the tab bar is visible");
  await p.locator("[data-sx=nav][data-k=plan]:visible").first().click(); await W(1500); const d4 = await dock(dev === "desktop"); ok(d4.vis, "back on Plan the tab bar is visible");
  ok(errs.length === 0, "no page errors | " + errs.slice(0, 3).join(" | "));
} catch (e) { ok(false, "threw " + (e && e.message)); }
console.log("RESULT " + V + " pass " + C.pass + " fail " + C.fail);
await b.close(); process.exit(C.fail ? 1 : 0);
