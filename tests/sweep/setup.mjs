// Sweep Dec 14 shared setup, LOCAL ONLY (127.0.0.1, fake keys). Builds a plan shaped like the owner's live one:
// 4 goals, 18+ tasks (Today, Also today, Week, Month, a repeat, Done today incl. agent check-offs), 25 agent notes over several days,
// notes on tasks that already exist, and both Grok and Claude connected through the real OAuth + MCP path.
import fs from "node:fs";
import { launch, ctxFor, watch, connectAgent, mkCheck } from "../cards/brief-lib.mjs";
import { seedPlanInPage, addNotes } from "../fixtures/busy-shape.mjs";
export { launch, ctxFor, watch, connectAgent, mkCheck };
export const OUTDIR = "/workspace/orkr-review/next-push-1214-mcp-links/shots-mine/";
export async function boot({ eng = "chromium", dev = "phone", scheme = "light", sa = false, BASE }) {
  if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
  const b = await launch(eng); const ctx = await ctxFor(b, eng, dev, scheme, BASE); const p = await ctx.newPage(); const errs = watch(p); p.setDefaultTimeout(9000);
  if (sa) await p.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} } : mm(q)); Object.defineProperty(screen, "height", { get: () => window.innerHeight }); Object.defineProperty(screen, "width", { get: () => window.innerWidth }); });
  const W = (ms) => p.waitForTimeout(ms);
  const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(1700); };
  const tab = async (k) => { const nav = (n) => p.locator("[data-sx=nav][data-k=" + n + "]:visible").first(); if (k === "agents") { await nav("agents").click(); await W(500); return; } if (await nav("plan").count()) { await nav("plan").click(); await W(400); } const t = p.locator("[data-sx=tab][data-k=" + k + "]:visible").first(); if (await t.count()) { await t.click(); await W(500); } };
  const reload = async () => { await p.reload({ waitUntil: "load" }); await W(1800); await tab("today"); };
  const dbl = async (loc, gap = 120) => { await loc.scrollIntoViewIfNeeded({ timeout: 4000 }); await loc.evaluate((e) => e.scrollIntoView({ block: "center" })); await W(150); const box = await loc.boundingBox(); const x = box.x + box.width / 2, y = box.y + box.height / 2; await p.mouse.click(x, y); await W(gap); await p.mouse.click(x, y); await W(800); };
  const tasks = () => p.evaluate(() => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1") || "{}"); return (j.goals || []).flatMap((g) => (g.subtasks || []).map((t) => ({ gid: g.id, goal: g.text, id: t.id, text: t.text, who: t.who, agent_id: t.agent_id || "", done: !!t.done, status: t.status || "", bucket: t.bucket || "", rep_of: t.rep_of || "", from_note: t.from_note || "", result: t.result || "" }))); });
  const notes = () => p.evaluate(() => JSON.parse(localStorage.getItem("orkr.notes.v1") || "[]").filter((x) => x && !x.closed_at));
  const body = () => p.evaluate(() => document.body.innerText.replace(/\n/g, " "));
  await fetch(BASE + "/__reset-limits");
  await p.goto(BASE + "/", { waitUntil: "load" }); await W(1000);
  await p.fill("#sx-goal-text", "ORKestrate"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(500);
  await p.fill("#sx-task-text", "Find 3 bounce houses under $300"); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700);
  await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await W(500); await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click(); await W(600);
  const grok = await connectAgent(ctx, BASE, "grok"); await back();
  if (!(await p.locator("#sx-task-text").isVisible().catch(() => false))) { await p.locator("[data-sx=add-open]").first().click(); await W(400); }
  await p.fill("#sx-task-text", "Draft the weekly golf practice plan"); const r2 = p.locator("input[name=goal]"); if (await r2.count() > 1) await r2.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700);
  await p.locator(".sx-pick-row", { hasText: /Claude bot/ }).first().click(); await W(600); await p.locator("a.sx-cw-go").first().click(); await W(400);
  const claude = await connectAgent(ctx, BASE, "claude"); await back(); await back();
  const lg = await grok.mcp("list_goals"); const gid = lg.goals.find((g) => g.text === "ORKestrate").id;
  const nt = await p.evaluate(seedPlanInPage);
  const sent = await addNotes(grok.mcp, gid); await back(); await back();
  await reload();
  return { b, ctx, p, errs, W, back, tab, reload, dbl, tasks, notes, body, grok, claude, gid, nt, sent };
}
