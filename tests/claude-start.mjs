// Claude start (Dec 16, all users), LOCAL ONLY, busy-shape busy plan.
// A not started task set to Claude (no wake link) shows "Claude starts when you open it." and one big "Open Claude to start"
// button that opens https://claude.ai/new?q=Get%20my%20next%20ORKr%20task%20and%20do%20it. A Grok task whose connection has a wake link keeps "Grok up next" and shows no button.
// Also: double tap opens no duplicate, reload keeps it, the task sheet shows it, once Claude is working it goes away, no dashes, no sideways scroll.
// Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/claude-start.mjs <chromium|webkit> <phone|desktop|desktop1440> <light|dark> [standalone]
import fs from "node:fs";
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./cards/brief-lib.mjs";
import { seedPlanInPage, addNotes } from "./fixtures/busy-shape.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev = process.argv[3] || "phone", scheme = process.argv[4] || "light", sa = process.argv[5] === "standalone";
const V = eng + "-" + dev + "-" + scheme + (sa ? "-standalone" : "");
const OUT = new URL("../shots-claude/", import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const C = mkCheck(), ok = C.ok;
const b = await launch(eng); const ctx = await ctxFor(b, eng, dev === "desktop1440" ? "desktop" : dev, scheme, BASE);
if (dev === "desktop1440") { /* viewport set per page below */ }
const p = await ctx.newPage(); if (dev === "desktop1440") await p.setViewportSize({ width: 1440, height: 900 });
await p.addInitScript((s) => { try { localStorage.setItem("orkr.theme", s); } catch (e) {} }, scheme); // time-of-day theme: pin Light or Dark so each scheme is really tested at night
const errs = watch(p); p.setDefaultTimeout(9000);
if (sa) await p.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, onchange: null, dispatchEvent() { return false; } } : mm(q)); });
const W = (ms) => p.waitForTimeout(ms);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(1700); };
const tab = async (k) => { const nav = (n) => p.locator("[data-sx=nav][data-k=" + n + "]:visible").first(); if (await nav("plan").count()) { await nav("plan").click(); await W(400); } const t = p.locator("[data-sx=tab][data-k=" + k + "]:visible").first(); if (await t.count()) { await t.click(); await W(500); } };
const CT = "Go Through Entire ORKR.APP for bugs", GT = "Check the launch page links";
const card = (T) => p.locator(".sx-task").filter({ has: p.locator(".sx-ttl", { hasText: new RegExp("^" + T.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$") }) }).first();
const lsAll = () => p.evaluate(() => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); const out = []; for (const g of j.goals) for (const t of g.subtasks) out.push({ g: g.id, id: t.id, text: t.text, who: t.who, agent_id: t.agent_id, status: t.status, done: !!t.done }); return out; });
async function addTask(T) {
  if (!(await p.locator("#sx-task-text").isVisible().catch(() => false))) { await p.locator("[data-sx=add-open]").first().click(); await W(400); }
  await p.fill("#sx-task-text", T); const gr = p.locator("input[name=goal]"); if (await gr.count() > 1) await gr.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(900);
}
async function setAgent(T, re) {
  const c = card(T); await c.scrollIntoViewIfNeeded();
  if (!(await p.locator(".sx-pick-row").count())) { const sb = c.locator("button", { hasText: /^Set an agent$/ }).first(); if (await sb.count()) { await sb.click(); await W(700); } else { await c.locator("[data-sx=task-more]").first().click(); await W(400); const s2 = p.locator(".sx-more-i", { hasText: /Set an agent/ }).first(); if (await s2.count()) { await s2.click(); await W(700); } } }
  const rows = p.locator(".sx-pick-row"); const n = await rows.count(); const names = [];
  for (let i = 0; i < n; i++) names.push((await rows.nth(i).innerText()).replace(/\n+/g, " / "));
  console.log("PICK ROWS for " + T + ": " + JSON.stringify(names));
  const r = rows.filter({ hasText: re }).first(); await r.scrollIntoViewIfNeeded(); await r.click(); await W(900);
}
try {
  await fetch(BASE + "/__reset-limits");
  await p.goto(BASE + "/", { waitUntil: "load" }); await W(1000);
  await p.fill("#sx-goal-text", "ORKestrate"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(500);
  await p.fill("#sx-task-text", "Find 3 bounce houses under $300"); const r0 = p.locator("input[name=goal]"); if (await r0.count() > 1) await r0.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700);
  await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await W(500); await p.locator("button[data-sx=grok-go], button[data-sx=grok-close]").first().click(); await W(600);
  const grok = await connectAgent(ctx, BASE, "grok"); ok(grok.got, "Grok connected");
  await p.evaluate(() => fetch("/api/plan/pair", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: "{}" })); // open the 10 minute pairing window, as Connect Claude does
  const claude = await connectAgent(ctx, BASE, "claude"); ok(claude.got, "Claude connected");
  await back(); await back();
  const gid = (await grok.mcp("list_goals")).goals.find((g) => g.text === "ORKestrate").id;
  const nt = await p.evaluate(seedPlanInPage); ok(nt >= 17, "busy-shape plan has 17+ tasks | " + nt);
  await addNotes(grok.mcp, gid); await back(); await back();
  // Grok registers a wake link (as Grok Bot does itself). Claude has none.
  const lg = await grok.mcp("list_goals"); const offer = lg && lg.orkr_wake;
  ok(!!(offer && offer.code), "Grok got a wake offer code");
  if (offer && offer.code) { const rr = await (await fetch(BASE + "/api/agent/wake-register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: offer.code, url: "https://example.com/orkr-wake-test" }) })).json(); ok(rr && rr.registered === true, "Grok wake link registered | " + JSON.stringify({ registered: rr.registered, host: rr.host })); }
  await p.reload({ waitUntil: "load" }); await W(1800); await tab("today"); await back();
  const agents = await p.evaluate(async () => (await (await fetch("/api/plan/touch", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).json()).agents);
  console.log("AGENTS " + JSON.stringify(agents.map((a) => ({ id: a.id, agent: a.agent, name: a.name, enabled: a.enabled, wake: !!a.wake }))));
  ok(agents.some((a) => a.agent === "grok" && a.wake) && agents.some((a) => a.agent === "claude" && !a.wake), "agents list: Grok has a wake link, Claude has none");

  await addTask(CT); await setAgent(CT, /Claude/);
  await addTask(GT); await setAgent(GT, /Grok/);
  await p.reload({ waitUntil: "load" }); await W(2000); await tab("today"); await back();
  const L = await lsAll(); const ct = L.filter((x) => x.text === CT), gt = L.filter((x) => x.text === GT);
  console.log("TASKS " + JSON.stringify({ ct, gt }));
  ok(ct.length === 1 && ct[0].who === "agent", "Claude task added once and set to an agent");
  ok(gt.length === 1 && gt[0].who === "agent", "Grok task added once and set to an agent");

  const cc = card(CT), gc = card(GT);
  await cc.scrollIntoViewIfNeeded(); await W(300);
  const ctext = (await cc.innerText()).replace(/\n+/g, " | ");
  ok(/Claude up next/.test(ctext), "Claude task pill still says Claude up next | " + ctext.slice(0, 200));
  ok((await cc.locator(".sx-cstart-p").count()) === 1 && (await cc.locator(".sx-cstart-p").innerText()) === "Claude starts when you open it.", "Claude task shows 'Claude starts when you open it.'");
  const btn = cc.locator("a.sx-cstart-go");
  ok((await btn.count()) === 1 && (await btn.evaluate((e) => { const c = e.cloneNode(true); c.querySelectorAll(".sx-sr").forEach((x) => x.remove()); return c.textContent.trim(); })) === "Open Claude to start", "Claude task shows one big 'Open Claude to start' button");
  const href = await btn.getAttribute("href"); ok(href === "https://claude.ai/new?q=Get%20my%20next%20ORKr%20task%20and%20do%20it", "button opens Claude with the prompt filled in | " + href);
  ok((await btn.getAttribute("target")) === "_blank", "button opens in a new tab");
  const bb = await btn.boundingBox(); ok(bb && bb.height >= 44, "button is big (44px or taller) | " + (bb && Math.round(bb.height)));
  const gtext = (await gc.innerText()).replace(/\n+/g, " | ");
  ok(/Grok up next/.test(gtext), "Grok task with a wake link says Grok up next | " + gtext.slice(0, 200));
  ok((await gc.locator(".sx-cstart").count()) === 0, "Grok task with a wake link shows no start button");
  ok(!/[\u2013\u2014]/.test(await cc.locator(".sx-cstart").innerText()), "no em or en dash in the new text");
  ok(!/ready for your OK|Check it/.test(ctext), "no 'ready for your OK' or 'Check it'");
  const sw = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); ok(sw <= 1, "no sideways scroll | " + sw);
  if (sa) { const top = await p.evaluate(() => { const h = document.querySelector("#sx header, #sx .sx-top"); return h ? h.getBoundingClientRect().top : -1; }); ok(top >= 0, "Home Screen: header not under the notch | " + top); }
  await cc.scrollIntoViewIfNeeded(); await W(300);
  await p.screenshot({ path: OUT + "row-" + V + ".png" });

  // the link really opens a new tab to Claude (the outside request is blocked by the local test harness)
  const popP = ctx.waitForEvent("page", { timeout: 6000 }).catch(() => null);
  await btn.click(); const pop = await popP; await W(600);
  ok(!!pop, "tap opens Claude in a new tab"); if (pop) { console.log("POPUP " + pop.url()); await pop.close().catch(() => {}); }
  await p.bringToFront();
  const after = cc.locator(".sx-cstart-after"); ok((await after.count()) === 1 && (await after.isVisible()) && /paste and send/.test(await after.innerText()), "after the tap: backup line says paste and send | " + (await after.innerText().catch(() => "")));
  await p.screenshot({ path: OUT + "after-tap-" + V + ".png" });
  // double tap: no duplicate block, task unchanged
  const q = await btn.boundingBox(); const pop2 = []; const onp = (pg) => pop2.push(pg); ctx.on("page", onp);
  await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await W(1200); ctx.off("page", onp);
  for (const pg of pop2) await pg.close().catch(() => {});
  await p.bringToFront();
  ok((await card(CT).locator(".sx-cstart").count()) === 1, "double tap: still one start block");
  ok((await lsAll()).filter((x) => x.text === CT).length === 1, "double tap: task still there once");
  // reload mid-action
  await p.reload({ waitUntil: "load" }); await W(2000); await tab("today"); await back();
  ok((await card(CT).locator("a.sx-cstart-go").count()) === 1, "reload: Claude start button still shows once");
  ok((await card(GT).locator(".sx-cstart").count()) === 0, "reload: Grok task still has no start button");
  // task sheet
  await card(CT).locator(".sx-ttl").click(); await W(800);
  const sheet = p.locator(".sx-task-sheet");
  ok((await sheet.locator("a.sx-cstart-go").count()) === 1, "task sheet: Open Claude to start shows");
  await sheet.locator("a.sx-cstart-go").scrollIntoViewIfNeeded().catch(() => {}); await W(300);
  await p.screenshot({ path: OUT + "sheet-" + V + ".png" });
  await sheet.locator("[data-sx=task-close]").first().click(); await W(600);
  // Claude starts working: the block goes away
  const id = ct[0]; await claude.mcp("get_next_task", { task_id: id.id, goal_id: id.g }).catch(() => {});
  await claude.mcp("report_status", { task_id: id.id, goal_id: id.g, status: "working", result: "Going through every screen." }); await back(); await back();
  const wt = (await card(CT).innerText()).replace(/\n+/g, " | ");
  ok(/working/i.test(wt) && (await card(CT).locator(".sx-cstart").count()) === 0, "Claude working: no start button | " + wt.slice(0, 160));
  await claude.mcp("report_status", { task_id: id.id, goal_id: id.g, status: "check", result: "Went through every screen. Found 2 small bugs and fixed both." }); await back(); await back();
  const ft = (await card(CT).innerText()).replace(/\n+/g, " | ");
  ok(/Claude finished\. Your OK\./.test(ft) && (await card(CT).locator(".sx-cstart").count()) === 0, "Claude finished: 'Claude finished. Your OK.' and no start button | " + ft.slice(0, 200));
  const bg = await p.evaluate(() => getComputedStyle(document.body).backgroundColor); const lum = (bg.match(/\d+/g) || [0, 0, 0]).slice(0, 3).map(Number).reduce((a, b) => a + b, 0); ok(scheme === "dark" ? lum < 200 : lum > 500, "theme is " + scheme + " | body " + bg);
  ok(errs.length === 0, "no page errors | " + errs.slice(0, 3).join(" / "));
} catch (e) { ok(false, "exception " + (e && e.stack || e)); }
console.log("RESULT " + V + " " + C.pass + " pass " + C.fail + " fail");
await b.close(); process.exit(C.fail ? 1 : 0);
