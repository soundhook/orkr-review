// General Claude task (Dec 16, all users), LOCAL ONLY, busy-shape busy plan with 2+ Claude connections (one stale, one enabled).
// A task set to "Claude" in general must reach a real enabled Claude connection: plain get_next_task returns it, and report_status claims it.
// Also: Can take tasks off on every Claude connection shows the plain reason and a one-tap Turn on, never a bare "Claude up next".
// Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/claude-general.mjs <chromium|webkit> <phone|desktop> <light|dark> [standalone]
import fs from "node:fs";
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./cards/brief-lib.mjs";
import { seedPlanInPage, addNotes } from "./fixtures/busy-shape.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev = process.argv[3] || "phone", scheme = process.argv[4] || "light", sa = process.argv[5] === "standalone";
const V = eng + "-" + dev + "-" + scheme + (sa ? "-standalone" : "");
const OUT = new URL("../shots-claude/", import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const C = mkCheck(), ok = C.ok;
const b = await launch(eng); const ctx = await ctxFor(b, eng, dev, scheme, BASE);
const p = await ctx.newPage(); const errs = watch(p); p.setDefaultTimeout(9000);
await p.addInitScript((s) => { try { localStorage.setItem("orkr.theme", s); } catch (e) {} }, scheme);
if (sa) await p.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); });
const W = (ms) => p.waitForTimeout(ms);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(1700); };
const tab = async (k) => { const nav = (n) => p.locator("[data-sx=nav][data-k=" + n + "]:visible").first(); if (await nav("plan").count()) { await nav("plan").click(); await W(400); } const t = p.locator("[data-sx=tab][data-k=" + k + "]:visible").first(); if (await t.count()) { await t.click(); await W(500); } };
const card = (T) => p.locator(".sx-task").filter({ has: p.locator(".sx-ttl", { hasText: T }) }).first();
const txt = async (T) => (await card(T).innerText().catch(() => "")).replace(/\n+/g, " | ");
const lsT = (T) => p.evaluate((T) => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); for (const g of j.goals) for (const t of g.subtasks) if (t.text === T) return { g: g.id, id: t.id, who: t.who, agent_id: t.agent_id, status: t.status, done: !!t.done }; return null; }, T);
const agents = () => p.evaluate(async () => (await (await fetch("/api/plan/touch", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).json()).agents);
const pair = () => p.evaluate(() => fetch("/api/plan/pair", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: "{}" }));
const enable = (id, on) => p.evaluate(([id, on]) => fetch("/api/plan/enable", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ grant: id, on }) }).then((r) => r.status), [id, on]);
async function addTask(T) {
  if (!(await p.locator("#sx-task-text").isVisible().catch(() => false))) { await p.locator("[data-sx=add-open]").first().click(); await W(400); }
  await p.fill("#sx-task-text", T); const gr = p.locator("input[name=goal]"); if (await gr.count() > 1) await gr.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(900);
  await p.keyboard.press("Escape").catch(() => {});
}
// Makes the task "set to Claude in general" on this browser and on ORKr, the state the owner's task was in.
async function makeGeneral(T) {
  await p.evaluate((T) => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); for (const g of j.goals) for (const t of g.subtasks) if (t.text === T) { t.who = "agent"; t.agent_id = "claude"; t.status = "assigned"; } localStorage.setItem("orkr.ritual.v1", JSON.stringify(j)); }, T);
  const x = await lsT(T);
  const code = await p.evaluate((x) => fetch("/api/handoff", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ op: "set", goal: { id: x.g, text: "ORKestrate" }, task: { id: x.id, text: x.text || "", agent_id: "claude", status: "assigned" } }) }).then((r) => r.status), Object.assign({ text: T }, x));
  return code;
}
const A = "Go Through Entire ORKR.APP for bugs", B = "Claude general task two";
try {
  await fetch(BASE + "/__reset-limits");
  await p.goto(BASE + "/", { waitUntil: "load" }); await W(1000);
  await p.fill("#sx-goal-text", "ORKestrate"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(500);
  await p.fill("#sx-task-text", "Find 3 bounce houses under $300"); const r0 = p.locator("input[name=goal]"); if (await r0.count() > 1) await r0.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700);
  await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await W(500);
  console.log("PAIR", await p.evaluate(() => fetch("/api/plan/pair", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: "{}" }).then(async (r) => r.status + " " + (await r.text())))); const grok = await connectAgent(ctx, BASE, "grok");
  await pair(); const c1 = await connectAgent(ctx, BASE, "claude"); ok(c1.got, "Claude connection 1 (older)");
  await pair(); const c2 = await connectAgent(ctx, BASE, "claude"); ok(c2.got, "Claude connection 2 (newer)");
  await back(); await back();
  const gid = (await c1.mcp("list_goals")).goals.find((g) => g.text === "ORKestrate").id;
  const nt = await p.evaluate(seedPlanInPage); ok(nt >= 17, "busy-shape plan has 17+ tasks | " + nt);
  await addNotes(c1.mcp, gid);
  await c2.mcp("get_next_task").catch(() => {});
  await p.reload({ waitUntil: "load" }); await W(2000); await tab("today"); await back();
  let ag = await agents(); const cl = ag.filter((a) => a.agent === "claude");
  console.log("AGENTS " + JSON.stringify(ag.map((a) => ({ id: a.id, agent: a.agent, enabled: a.enabled, wake: !!a.wake, checkin: a.checkin_at }))));
  ok(cl.length >= 2, "2 or more Claude connections | " + cl.length);

  // 1. general Claude task, two Claude connections, at least one enabled
  await addTask(A);
  const hc = await makeGeneral(A); ok(hc === 200, "task set to Claude in general on ORKr | " + hc);
  await p.reload({ waitUntil: "load" }); await W(2000); await tab("today"); await back();
  let L = await lsT(A); console.log("A " + JSON.stringify(L));
  ok(L && L.agent_id === "claude", "with 2 Claude connections and no wake link, the task stays set to Claude in general | " + (L && L.agent_id));
  const t1 = await txt(A);
  ok((await card(A).locator("a.sx-cstart-go").count()) === 1, "general Claude task shows Open Claude to start | " + t1.slice(0, 220));
  await card(A).scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + "general-" + V + ".png" });
  const nx = await c2.mcp("get_next_task");
  ok(nx && ((nx.task && nx.task.id === L.id) || nx.task_id === L.id), "plain get_next_task from the newer Claude connection returns the general Claude task | " + JSON.stringify(nx).slice(0, 200));
  const nxg = await grok.mcp("get_next_task");
  ok(!(nxg && ((nxg.task && nxg.task.id === L.id) || nxg.task_id === L.id)), "Grok does not get a task set to Claude in general");
  const byid = await c1.mcp("get_next_task", { task_id: L.id, goal_id: L.g });
  ok(byid && ((byid.task && byid.task.id === L.id) || byid.task_id === L.id), "get_next_task with the task_id from the older Claude connection returns it too | " + JSON.stringify(byid).slice(0, 160));
  const rp = await c2.mcp("report_status", { task_id: L.id, goal_id: L.g, status: "working", result: "Starting the bug sweep." });
  ok(rp && !rp.error, "the newer Claude connection can claim it with report_status working | " + JSON.stringify(rp).slice(0, 200));
  const other = await c1.mcp("report_status", { task_id: L.id, goal_id: L.g, status: "working", result: "Me too." });
  console.log("OTHER " + JSON.stringify(other).slice(0, 200));
  await back(); await back();
  L = await lsT(A); console.log("A after claim " + JSON.stringify(L));
  ok(L && /^g_/.test(L.agent_id || ""), "after the claim the task belongs to that Claude connection | " + (L && L.agent_id));
  const w = await txt(A); ok(/working/i.test(w) && (await card(A).locator(".sx-cstart").count()) === 0, "claimed task shows working and no start button | " + w.slice(0, 160));
  // reload keeps the claim (a later set from the page does not give it back to general)
  await p.reload({ waitUntil: "load" }); await W(2000); await tab("today"); await back();
  const rp2 = await c2.mcp("report_status", { task_id: L.id, goal_id: L.g, status: "check", result: "Went through every screen. Two small bugs fixed." });
  ok(rp2 && !rp2.error, "the claiming Claude connection can finish it | " + JSON.stringify(rp2).slice(0, 160));
  await back(); await back();
  const f = await txt(A); ok(/Claude finished\. Your OK\./.test(f), "finished shows Claude finished. Your OK. | " + f.slice(0, 160));

  // 2. Can take tasks off on every Claude connection
  ag = await agents(); for (const a of ag.filter((a) => a.agent === "claude")) await enable(a.id, false);
  await addTask(B); await makeGeneral(B);
  await p.reload({ waitUntil: "load" }); await W(2000); await tab("today"); await back();
  ag = await agents(); ok(ag.filter((a) => a.agent === "claude").every((a) => a.enabled !== true), "every Claude connection has Can take tasks off");
  const t2 = await txt(B); console.log("B " + t2);
  ok(!/Claude up next/.test(t2), "Can take tasks off: no bare Claude up next | " + t2.slice(0, 220));
  ok(/Can take tasks is off/.test(t2), "Can take tasks off: the plain reason shows | " + t2.slice(0, 220));
  const on = card(B).locator("button", { hasText: /^Turn on for / });
  ok((await on.count()) === 1, "Can take tasks off: one-tap Turn on shows");
  const off = await c2.mcp("get_next_task"); ok(!(off && off.task), "Can take tasks off: Claude gets no task | " + JSON.stringify(off).slice(0, 140));
  await card(B).scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + "off-" + V + ".png" });
  if (await on.count()) { const q = await on.boundingBox(); await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await W(2000); }
  await back(); await back();
  ag = await agents(); ok(ag.filter((a) => a.agent === "claude" && a.enabled === true).length >= 1, "double tap on Turn on turns Can take tasks on");
  const t3 = await txt(B); ok((await card(B).locator("a.sx-cstart-go").count()) === 1, "after Turn on: Open Claude to start shows | " + t3.slice(0, 200));
  const LB = await lsT(B);
  const nx2 = await c2.mcp("get_next_task"); const nx3 = nx2 && (nx2.task || nx2.task_id) ? nx2 : await c1.mcp("get_next_task");
  ok(nx3 && ((nx3.task && nx3.task.id === LB.id) || nx3.task_id === LB.id), "after Turn on: Claude gets the general task | " + JSON.stringify(nx3).slice(0, 160));
  ok(errs.length === 0, "no page errors | " + errs.slice(0, 3).join(" / "));
} catch (e) { ok(false, "exception " + (e && e.stack || e)); }
console.log("RESULT " + V + " " + C.pass + " pass " + C.fail + " fail");
await b.close(); process.exit(C.fail ? 1 : 0);
