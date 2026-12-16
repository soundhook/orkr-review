// Shared setup for the Review notes tests: a busy plan like the owner's (16 tasks, 22 agent notes across days). LOCAL ONLY (127.0.0.1), fake keys.
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./brief-lib.mjs";
export { launch, ctxFor, watch, connectAgent, mkCheck };
export const TASKS = ["Post the demo on X from @orkrapp", "Play a round and log notes in the tracker", "Reply to 3 builders on X", "Check the Search Console queries", "Write tomorrow's Learn story brief", "Review the Golf Organizer icon on my iPhone", "Pick a directory to submit ORKr to", "Test the first page on Safari", "Book the Rustic Canyon twilight tee time", "Speed stick ladder at home", "Long irons at the range", "Draft the Product Hunt tagline", "Answer the Stripe test email", "Plan the golf trip", "Send the weekly review to the team", "Update the pricing page screenshot"];
export function helpers(p, BASE) {
  const sleep = (ms) => p.waitForTimeout(ms);
  const txt = async () => (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, " | ");
  const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await sleep(1700); };
  const todayTab = async () => { await p.locator("[role=tab]", { hasText: /^Today$/ }).first().click().catch(() => {}); await sleep(450); };
  const tasks = async () => p.evaluate(() => { const out = []; for (let i = 0; i < localStorage.length; i++) { try { const j = JSON.parse(localStorage.getItem(localStorage.key(i))); if (j && Array.isArray(j.goals)) j.goals.forEach((g) => (g.subtasks || []).forEach((t) => out.push({ gid: g.id, id: t.id, text: t.text, who: t.who, agent_id: t.agent_id || "", from_note: t.from_note || "", plan_ref: t.plan_ref || "", notes: (t.notes || []).map((n) => n.text), result: t.result || "", status: t.status || "", needed_by: t.needed_by || "", priority: t.priority || "", done: !!t.done }))); } catch (e) {} } return out; });
  const notesLS = async () => p.evaluate(() => { try { return JSON.parse(localStorage.getItem("orkr.notes.v1") || "[]"); } catch (e) { return []; } });
  const mutate = async (fn) => { await p.evaluate((src) => { const f = new Function("j", "return (" + src + ")(j)"); for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); try { const j = JSON.parse(localStorage.getItem(k)); if (j && Array.isArray(j.goals)) { f(j); localStorage.setItem(k, JSON.stringify(j)); } } catch (e) {} } }, fn.toString()); };
  const addTask = async (t, gi = 1) => { if (!(await p.locator("#sx-task-text").isVisible().catch(() => false))) { await p.locator("[data-sx=add-open]").first().click(); await sleep(300); } await p.fill("#sx-task-text", t); await p.locator("input[name=goal]").nth(gi).check(); await p.locator("button", { hasText: /^Add task$/ }).first().click(); await sleep(550); };
  const api = async (path, body) => p.evaluate(async ([u, b2]) => { const r = await fetch(u, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify(b2 || {}) }); return { status: r.status, j: await r.json().catch(() => null) }; }, [path, body]);
  const pill = async () => { const t = await p.locator(".sx-revtask .sx-pill").first().textContent().catch(() => null); return t ? +t.replace(/\D+/g, "") : 0; };
  const badge = async () => { const t = await p.locator(".sx-badge").first().evaluate((e) => (e.hidden ? "0" : e.textContent)).catch(() => "0"); return +t || 0; };
  const sheetOpen = async () => { if (!(await p.locator(".sx-review-sheet").count())) { await p.locator(".sx-revtask [data-sx=review-open]").first().click(); await sleep(600); } };
  const sheetClose = async () => { if (await p.locator(".sx-review-sheet").count()) { await p.locator(".sx-review-sheet .sx-gw-x").first().click(); await sleep(450); } };
  const card = (t) => p.locator(".sx-review-sheet .sx-rv-note", { hasText: t });
  const cardBtn = (t, name) => card(t).locator("button", { hasText: new RegExp("^" + name + "$") });
  return { sleep, txt, back, todayTab, tasks, notesLS, mutate, addTask, api, pill, badge, sheetOpen, sheetClose, card, cardBtn };
}
// First-time user: goal, 16 tasks, Grok connected; then an agent sends 22 notes, which are spread over the last 3 days.
export async function busyPlan(ctx, p, BASE, ok) {
  const h = helpers(p, BASE);
  await p.goto(BASE + "/", { waitUntil: "load" }); await h.sleep(1000);
  await p.fill("#sx-goal-text", "ORKestrate"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await h.sleep(500);
  await h.addTask(TASKS[0]); await h.addTask(TASKS[1]);
  await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await h.sleep(500); await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click(); await h.sleep(500);
  const ag = await connectAgent(ctx, BASE, "grok"); ok(ag.got, "Grok connected"); await h.back();
  for (const t of TASKS.slice(2)) await h.addTask(t);
  let calls = 0; const mcp = async (n, a) => { if (++calls % 15 === 0) await fetch(BASE + "/__reset-limits"); return ag.mcp(n, a); };
  const goal = (await mcp("list_goals")).goals.find((g) => g.text === "ORKestrate");
  await h.mutate((j) => { const s = j.goals.flatMap((g) => g.subtasks); const f = s.find((x) => x.text === "Reply to 3 builders on X"); const a = s.find((x) => x.agent_id); if (f) Object.assign(f, { status: "check", result: "Drafted 3 replies. Nothing posted.", who: "agent", agent_id: a ? a.agent_id : "grok" }); });
  await p.reload({ waitUntil: "load" }); await h.sleep(1200); await h.todayTab();
  const base = { badge: await h.badge(), tasks: (await h.tasks()).length };
  const N = [];
  const add = async (args) => { const r = await mcp("add_note", { goal_id: goal.id, ...args }); N.push({ ...args, id: r.inbox_id }); return r; };
  for (let i = 1; i <= 12; i++) await add({ title: "Idea " + i + ": " + ["Book a table task for Grok Bot", "A golf-day template with dinner after", "Weekly review reminder for builders", "Post in AI agent Communities", "A Learn story on directing agents", "Try a 40 minute mobility session Tuesday", "Shorter first page headline", "A Golf Organizer widget idea", "Ask 3 users what they track", "A trip packing list task", "A Stripe test checklist", "A voice task demo video"][i - 1], text: "Note " + i + " from your agent. Worth a look this week." });
  await add({ title: "Paste fix and Learn wording: live", text: "Both fixes went live at 7:42 AM PT." });
  await add({ title: "Fix paste bug and Learn wording: in progress", text: "Working on it now." });
  await add({ title: "Weekly numbers are in", text: "25 searches this week, 3 clicks.", status: true });
  await add({ title: "Task: Warm up with 10 minutes of hip openers", text: "Before the range.", as_task: true, needed_by: "2026-12-15", urgent: true });
  await add({ title: "Task: Clean the wedges", text: "Grooves are full of sand.", as_task: true });
  await add({ title: "Golf weekend", text: "Play, then recap.", tasks: [{ title: "Book the 3 PM tee time" }, { title: "Pack the rangefinder" }] });
  // notes about tasks that already exist (same title in the same goal)
  await add({ title: "Long irons at the range", text: "Hit 30 balls with the 4 iron, then 30 with the 5." });
  await add({ title: "Draft the Product Hunt tagline", text: "Keep it under 60 characters." });
  await add({ title: "Check the wind before the round", text: "Wind is 15 mph at the course on Sunday." });
  await add({ title: "Try the Rustic Canyon back nine", text: "Twilight is cheaper on weekend afternoons." });
  await h.back();
  // spread the notes over the last 3 days, like notes that piled up
  await p.evaluate(() => { const a = JSON.parse(localStorage.getItem("orkr.notes.v1") || "[]"); a.forEach((x, i) => { if (!x.closed_at) x.at = new Date(Date.now() - (i % 3) * 86400000 - i * 60000).toISOString(); }); localStorage.setItem("orkr.notes.v1", JSON.stringify(a)); });
  await p.reload({ waitUntil: "load" }); await h.sleep(1300); await h.todayTab();
  return { h, mcp, goal, N, base };
}
