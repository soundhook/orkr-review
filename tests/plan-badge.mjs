// Plan badge test (Dec 14), LOCAL ONLY. the owner: "There is a 1 on plan and it doesn't take me anywhere to look at something to do."
// Seeds a plan shaped like his (fixtures/busy-shape.mjs: 17+ tasks, 6 done today, agent notes, goal notes, status notes, suggestions, plans)
// and, per scenario, puts tasks in "Grok finished. Your OK." and/or leaves Review notes waiting.
// Checks: every badge/count on the tab bar and the "waiting for your OK" lines equals the items it points to, and tapping it
// opens Today, brings the first of those items on screen and highlights it, from Today (top and scrolled), Week, Month, Goals, Agents.
// Usage: ORKR_BASE=http://127.0.0.1:PORT [TAG=x] node tests/plan-badge.mjs <chromium|webkit> <phone|desktop> <light|dark> [standalone]
import fs from "node:fs";
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./cards/brief-lib.mjs";
import { seedPlanInPage, addNotes } from "./fixtures/busy-shape.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev = process.argv[3] || "phone", scheme = process.argv[4] || "light", sa = process.argv[5] === "standalone", TAG = process.env.TAG || "after";
const V = eng + "-" + dev + "-" + scheme + (sa ? "-standalone" : "");
const OUT = new URL("../shots-badge/suite/", import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const C = mkCheck(), ok = C.ok;
const b = await launch(eng); const ctx = await ctxFor(b, eng, dev, scheme, BASE); const p = await ctx.newPage(); const errs = watch(p); p.setDefaultTimeout(9000);
if (sa) await p.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} } : mm(q)); Object.defineProperty(screen, "height", { get: () => window.innerHeight }); Object.defineProperty(screen, "width", { get: () => window.innerWidth }); });
const W = (ms) => p.waitForTimeout(ms);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(1500); };
const shot = async (n) => { await p.screenshot({ path: OUT + TAG + "-" + n + "-" + V + ".png" }); };
const planBtn = () => p.locator("[data-sx=nav][data-k=plan]:visible").filter({ has: p.locator(".sx-badge") }).first();
const view = () => p.evaluate(() => document.querySelector("#sx").dataset.view);
const tabTo = async (k) => { if (k === "agents") { await p.locator("[data-sx=nav][data-k=agents]:visible").first().click(); await W(600); return; } if ((await view()) !== "plan") { await p.locator("[data-sx=nav][data-k=plan]:visible").first().click(); await W(500); if ((await view()) !== "plan") { await p.locator("[data-sx=nav][data-k=plan]:visible").first().click(); await W(500); } } await p.locator("[data-sx=tab][data-k=" + k + "]:visible").first().click(); await W(500); };
const scrollBy = async (y) => { await p.evaluate((y) => { window.scrollTo(0, y); const s = document.querySelector("#sx"); if (s) s.scrollTop = y; document.scrollingElement.scrollTop = y; }, y); await W(400); };
// What the plan holds, read from storage: tasks waiting for you (finished for your OK, or asking you something), and Review notes waiting.
const stored = () => p.evaluate(() => {
  const j = JSON.parse(localStorage.getItem("orkr.ritual.v1") || "{}"); const waits = [];
  for (const g of j.goals || []) for (const t of g.subtasks || []) { const ask = t.ask && Array.isArray(t.ask.options) && t.ask.options.length > 1 && !t.done; if (!t.done && t.status !== "done" && (t.status === "check" || ask)) waits.push(g.id + "/" + t.id); }
  const today = new Date().toLocaleDateString("en-CA");
  const notes = JSON.parse(localStorage.getItem("orkr.notes.v1") || "[]").filter((x) => x && !x.closed_at && !x.saved_at && !(x.defer_until && x.defer_until > today)).length;
  return { waits, notes };
});
const badge = () => p.evaluate(() => { const bs = Array.from(document.querySelectorAll(".sx-badge")).filter((x) => !x.hidden); return { n: bs.length ? +bs[0].textContent : 0, all: bs.map((x) => x.textContent), agentsBadge: Array.from(document.querySelectorAll("[data-sx=nav][data-k=agents] .sx-badge")).length }; });
// Items on screen in Today that the badge stands for.
const visibleCounted = () => p.evaluate(() => {
  const scr = document.querySelector(".sx-screen[data-s=plan]"); const j = JSON.parse(localStorage.getItem("orkr.ritual.v1") || "{}"); const waits = new Set();
  for (const g of j.goals || []) for (const t of g.subtasks || []) { const ask = t.ask && Array.isArray(t.ask.options) && t.ask.options.length > 1 && !t.done; if (!t.done && t.status !== "done" && (t.status === "check" || ask)) waits.add(g.id + "/" + t.id); }
  const tasks = Array.from(scr.querySelectorAll(".sx-task[data-key]")).filter((e) => waits.has(e.dataset.key) && e.getClientRects().length).length;
  const rv = Array.from(scr.querySelectorAll(".sx-revtask")).filter((e) => e.getClientRects().length).length;
  const tab = (document.querySelector("[data-sx=tab][aria-selected=true]") || {}).textContent;
  return { tasks, rv, tab, view: document.querySelector("#sx").dataset.view };
});
const landed = () => p.evaluate(() => {
  const hit = document.querySelector(".sx-badge-hit"); if (!hit) return { hit: null };
  const r = hit.getBoundingClientRect(), top = document.querySelector(".sx-top"), dock = document.querySelector(".sx-dock");
  const topB = top && top.getClientRects().length && getComputedStyle(top).position !== "static" ? top.getBoundingClientRect().bottom : (top && top.getClientRects().length ? Math.max(0, top.getBoundingClientRect().bottom) : 0);
  const dockT = dock && dock.getClientRects().length && getComputedStyle(dock).position === "fixed" ? dock.getBoundingClientRect().top : innerHeight;
  return { hit: hit.dataset.key, top: Math.round(r.top), bottom: Math.round(r.bottom), topB: Math.round(topB), dockT: Math.round(dockT), vh: innerHeight, onScreen: r.bottom > topB && r.top < dockT && r.top < innerHeight && r.bottom > 0, tab: (document.querySelector("[data-sx=tab][aria-selected=true]") || {}).textContent, view: document.querySelector("#sx").dataset.view };
});
const settle = async () => { await W(sa || dev === "phone" ? 1900 : 1500); };
async function expectLand(label, waitingOnly) {
  await settle();
  const L = await landed(), s = await stored();
  const wantReview = !waitingOnly && !s.waits.length && s.notes > 0;
  const right = L.hit && (wantReview ? L.hit === "review-notes" : s.waits.includes(L.hit));
  ok(!!right && L.view === "plan" && L.tab === "Today", label + ": opens Today on the item the count stands for | hit " + L.hit + " tab " + L.tab + " view " + L.view);
  ok(!!L.onScreen, label + ": that item is on screen, clear of the header and tab bar | " + JSON.stringify(L));
  return L;
}
async function scenario(name, o) {
  await fetch(BASE + "/__reset-limits");
  await ctx.clearCookies();
  await p.goto(BASE + "/", { waitUntil: "load" }); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await p.reload({ waitUntil: "load" }); await W(1000);
  await p.fill("#sx-goal-text", "ORKestrate"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(500);
  await p.fill("#sx-task-text", "Find 3 bounce houses under $300"); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700);
  await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await W(500); await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click(); await W(600);
  const ag = await connectAgent(ctx, BASE, "grok"); await back(); await back();
  const gid = (await ag.mcp("list_goals")).goals.find((g) => g.text === "ORKestrate").id;
  await p.evaluate(seedPlanInPage);
  if (o.notes) await addNotes(ag.mcp, gid);
  await back(); await back();
  if (o.check) await p.evaluate((two) => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); for (const g of j.goals) for (const t of g.subtasks) { if (t.text === "Practice 50 wedge shots from 80 yards" || (two && t.text === "Plan a knitting project")) { t.who = "agent"; t.type = "agent"; t.agent_id = "grok"; t.status = "check"; t.result = "Fixes done: the hole 8 image now shows the Hole 8, par 4."; } } localStorage.setItem("orkr.ritual.v1", JSON.stringify(j)); }, !!o.two);
  await p.reload({ waitUntil: "load" }); await W(1800);
  const s = await stored(), bd = await badge(), exp = s.waits.length + (o.notes ? 1 : 0);
  ok(bd.n === exp && s.waits.length === (o.check ? (o.two ? 2 : 1) : 0), name + ": Plan badge counts tasks waiting for you plus the Review notes task | badge " + bd.n + " expected " + exp + " (waiting " + s.waits.length + ", notes " + s.notes + ")");
  ok(bd.agentsBadge === 0, name + ": the Agents tab has no badge");
  if (!exp) { await tabTo("today"); await planBtn().click(); await W(800); ok((await landed()).hit == null, name + ": no badge, tapping Plan highlights nothing"); return; }
  // Today list shows every counted item
  await tabTo("today"); await W(300);
  const vc = await visibleCounted(); ok(vc.tasks + vc.rv === bd.n, name + ": on Today, the badge equals the counted items shown | badge " + bd.n + " tasks " + vc.tasks + " review " + vc.rv);
  await shot(name + "-today");
  const starts = [["today-top", async () => { await tabTo("today"); await scrollBy(0); }], ["today-scrolled", async () => { await tabTo("today"); await scrollBy(1500); }], ["week", () => tabTo("week")], ["month", () => tabTo("month")], ["goals", () => tabTo("goals")], ["agents", () => tabTo("agents")]];
  for (const [from, prep] of starts) {
    await prep(); await W(300);
    if (from === "today-scrolled" && name === "check") await shot(name + "-before-tap-scrolled");
    await planBtn().click();
    await expectLand(name + " from " + from, false);
    if (from === "today-scrolled" || from === "week" || from === "goals") await shot(name + "-after-tap-from-" + from);
  }
  // double tap on the Plan tab: still lands on the same item, nothing duplicated
  await tabTo("week"); const pb = planBtn(); await pb.dblclick(); await expectLand(name + " double tap from week", false);
  const vc2 = await visibleCounted(); ok(vc2.tasks === s.waits.length && vc2.rv === (o.notes ? 1 : 0), name + ": after a double tap, no duplicate counted items | " + JSON.stringify(vc2));
  // reload right after the tap: badge unchanged
  await tabTo("month"); await planBtn().click(); await p.reload({ waitUntil: "load" }); await W(1800);
  const bd2 = await badge(); ok(bd2.n === exp, name + ": reload right after tapping Plan keeps the badge | " + bd2.n);
  // "N tasks waiting for your OK in Today" lines on Week, Month and Agents
  if (s.waits.length) {
    for (const from of ["week", "month", "agents"]) {
      await tabTo(from); const line = p.locator(".sx-sugline", { hasText: /waiting for your OK in Today/ }).first();
      const txt = await line.innerText().catch(() => ""); const m = /(\d+) tasks? waiting/.exec(txt);
      ok(!!m && +m[1] === s.waits.length, name + " " + from + ": the line counts the tasks waiting for your OK | " + txt.replace(/\s+/g, " "));
      if (m) { await line.click(); await expectLand(name + " line on " + from, true); }
    }
  } else {
    for (const from of ["week", "agents"]) { await tabTo(from); ok(await p.locator(".sx-sugline", { hasText: /waiting for your OK in Today/ }).count() === 0, name + " " + from + ": no waiting-for-your-OK line when no task waits"); }
  }
}
try {
  await scenario("check", { check: true });
  await scenario("check+notes", { check: true, notes: true });
  await scenario("two-check", { check: true, two: true });
  await scenario("notes", { notes: true });
  await scenario("none", {});
  ok(errs.length === 0, "no page errors | " + errs.slice(0, 3).join(" | "));
} catch (e) { ok(false, "threw " + (e && e.message)); }
console.log("RESULT " + V + " pass " + C.pass + " fail " + C.fail);
await b.close(); process.exit(C.fail ? 1 : 0);
