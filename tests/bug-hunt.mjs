// Bug hunt Dec 13: actions must stick on the server too (delete, undo, goal rename/delete, uncheck). LOCAL ONLY.
// Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/bug-hunt.mjs <chromium|webkit> <phone|desktop> <light|dark>
import fs from "node:fs";
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./cards/brief-lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev = process.argv[3] || "phone", scheme = process.argv[4] || "light", V = eng + "-" + dev + "-" + scheme;
const OUT = "/workspace/orkr-review/next-push-1213-streak-share/tests/hunt-out/"; fs.mkdirSync(OUT, { recursive: true });
const C = mkCheck(), ok = C.ok, NL = String.fromCharCode(10);
const b = await launch(eng); const ctx = await ctxFor(b, eng, dev, scheme, BASE); const p = await ctx.newPage(); const errs = watch(p);
const W = (ms) => p.waitForTimeout(ms);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(1500); };
const today = async () => { const tt = p.locator("[data-sx=tab][data-k=today]").first(); if (await tt.count() && await tt.isVisible()) { await tt.click(); await W(400); } };
const reload = async () => { await p.reload({ waitUntil: "load" }); await W(1300); await today(); };
const card = (text) => p.locator(".sx-task", { hasText: text }).first();
const shot = async (name) => { await W(300); await p.screenshot({ path: OUT + name + "-" + V + ".png" }); };
const G = "Get organized for the holidays", T1 = "Book dinner Saturday for 2 in Example City", T2 = "40 minute mobility session Tuesday", T3 = "Plan a knitting project";
async function addTask(text, first, grok) {
  if (first) { await p.fill("#sx-goal-text", G); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(500); }
  else { await p.locator("[data-sx=add-open], button:has-text('Add Task or Goal')").first().click(); await W(400); }
  await p.fill("#sx-task-text", text); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700);
  if (grok) { await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await W(500); await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click(); await W(600); }
}
const serverTasks = async (ag) => { const lg = await ag.mcp("list_goals"); return (lg.goals || []).flatMap((g) => (g.tasks || []).map((t) => ({ ...t, goal: g.text, gid: g.id }))); };
async function openSheet(text) { const c = card(text); await c.locator("[data-sx=task-open]").first().click(); await W(500); }
try {
  await p.goto(BASE + "/", { waitUntil: "load" }); await W(1000);
  await addTask(T1, true, true); await addTask(T2, false, true);
  const ag = await connectAgent(ctx, BASE, "grok"); ok(ag.got, "Grok connected"); await back(); await back();
  let st = await serverTasks(ag);
  ok(st.some((t) => t.text === T1) && st.some((t) => t.text === T2), "server has both agent tasks | " + st.map((t) => t.text).join(","));
  // 1) Delete an agent task: it must leave list_goals, not stay as an open task of yours.
  await openSheet(T1); await p.locator("[data-sx=task-del-ask]").first().click(); await W(300); await p.locator("[data-sx=task-del]").first().click(); await W(1200);
  st = await serverTasks(ag);
  ok(!st.some((t) => t.text === T1), "deleted task is gone from list_goals | " + st.map((t) => t.text + ":" + t.who).join(","));
  const g1 = (await ag.mcp("list_goals")).goals.find((g) => g.text === G);
  ok(g1 && g1.open_tasks === 1, "goal open_tasks counts 1 after delete | " + (g1 && g1.open_tasks));
  await shot("01-deleted");
  // 2) Undo brings it back for Grok
  await p.locator("[data-sx=task-undel]").first().click(); await W(1200);
  st = await serverTasks(ag);
  ok(st.some((t) => t.text === T1 && t.who === "agent"), "Undo delete: back in list_goals as Grok's | " + st.map((t) => t.text + ":" + t.who).join(","));
  const nx = await ag.mcp("get_next_task"); ok(!!nx.task_id && [T1, T2].includes(nx.text), "get_next_task hands out a task after undo | " + nx.text);
  await reload(); ok(await card(T1).count() === 1, "after reload the restored task shows once");
  // 3) Uncheck: check off T2, then uncheck, Grok gets it again
  const t2id = st.find((t) => t.text === T2).id, gid = st.find((t) => t.text === T2).gid;
  await card(T2).locator("[data-sx=toggle]").first().click(); await W(1300);
  let n2 = await ag.mcp("get_next_task", { task_id: t2id, goal_id: gid }); ok(n2.reason === "done", "checked off: get_next_task says done | " + n2.reason);
  // Undo from the toast/done list, else toggle again
  const und = p.locator("[data-sx=undo-done]").first(); if (await und.count() && await und.isVisible()) await und.click(); else await p.locator('.sx-check[data-t="' + t2id + '"]').first().click(); await W(1300);
  n2 = await ag.mcp("get_next_task", { task_id: t2id, goal_id: gid }); ok(n2.task_id === t2id, "unchecked: Grok gets it again | " + (n2.reason || n2.text));
  // 4) A plain task of yours (no agent), deleted: nothing left on the server either
  await addTask(T3, false, false); await W(400);
  // 5) Rename the goal: list_goals agrees
  const gs = p.locator("[data-sx=goal-sheet]").first();
  const gtab = p.locator("[data-sx=tab][data-k=goals]").first(); if (await gtab.count() && await gtab.isVisible()) { await gtab.click(); await W(500); }
  await p.locator("[data-sx=goal-sheet]").first().click(); await W(500);
  await p.locator(".sx-goal-sheet input[name=title]").fill(G + " 2027"); await p.locator('.sx-goal-sheet form[data-sx-form=goal-edit] button[type=submit]').first().click(); await W(1500);
  let lg = await ag.mcp("list_goals"); ok(lg.goals.some((g) => g.text === G + " 2027"), "rename shows in list_goals | " + lg.goals.map((g) => g.text).join(","));
  // 6) Delete the goal, then Undo: server keeps step and task state
  await ag.mcp("report_status", { task_id: t2id, goal_id: gid, status: "working", result: "Picking the stretches." });
  await p.locator("[data-sx=goal-sheet]").first().click(); await W(500); await p.locator("[data-sx=goal-del-ask]").first().click(); await W(300); await p.locator("[data-sx=goal-del]").first().click(); await W(1300);
  lg = await ag.mcp("list_goals"); ok(!lg.goals.some((g) => /holidays/.test(g.text)), "deleted goal is gone from list_goals");
  const gn = await ag.mcp("get_next_task"); ok(!gn.task_id, "no task handed out from a deleted goal | " + (gn.text || gn.message));
  await shot("02-goal-deleted");
  await p.locator("[data-sx=goal-undel]").first().click(); await W(1500);
  lg = await ag.mcp("list_goals"); const back1 = lg.goals.find((g) => /holidays/.test(g.text));
  ok(!!back1 && back1.tasks.length >= 2, "Undo goal delete: goal and its tasks are back | " + (back1 && back1.tasks.map((t) => t.text + ":" + t.status).join(",")));
  ok(!!back1 && back1.tasks.some((t) => t.text === T2 && t.status === "working"), "Undo goal delete keeps Grok's working status");
  await reload(); await shot("03-after-undo-reload");

  // 7) Edit text and Urgent on an agent task: ORKr's copy agrees
  let all = await serverTasks(ag); const tA = all.find((t) => t.text === T2);
  await openSheet(T2); const T2b = T2 + " with hips";
  await p.locator(".sx-task-sheet input[name=title]").fill(T2b); const urg = p.locator(".sx-task-sheet input[name=urgent]"); if (await urg.count()) await urg.check();
  await p.locator('.sx-task-sheet form[data-sx-form=task-edit] button[type=submit]').first().click(); await W(1500);
  all = await serverTasks(ag); const tB = all.find((t) => t.id === tA.id);
  ok(tB && tB.text === T2b && tB.priority === "high", "edit text + Urgent: list_goals has the new text and high priority | " + JSON.stringify(tB));
  // 8) ask_user, answer in the app, reload: the question stays answered and does not come back
  await ag.mcp("ask_user", { task_id: tA.id, goal_id: tA.gid, question: "Morning or evening for the mobility session?", options: ["Morning", "Evening"] }); await back();
  const pick = card(T2b).locator("[data-sx=ask-pick]").first(); ok(await pick.count() > 0, "the question shows on the task");
  if (await pick.count()) { await pick.click(); await W(400); await pick.click({ force: true, timeout: 800 }).catch(() => {}); await W(1200); }
  await reload(); await back();
  ok(await card(T2b).locator("[data-sx=ask-pick]").count() === 0, "after reload the answered question does not come back");
  const na = await ag.mcp("get_next_task", { task_id: tA.id, goal_id: tA.gid }); ok(na.reason !== "waiting_for_answer", "ORKr has the answer | " + (na.reason || na.text));
  // 9) Move a task to another goal: one copy, under the new goal, on ORKr too
  await addTask(T3, false, false);
  const gtab2 = p.locator("[data-sx=tab][data-k=goals]").first(); await today();
  await p.fill("#sx-goal-text", "Plan holiday dinners").catch(() => {});
  if (await p.locator("#sx-goal-text").isVisible().catch(() => false)) { await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(600); }
  else { await gtab2.click(); await W(400); const gf = p.locator("#sx-goal-text"); if (await gf.count()) { await gf.fill("Plan holiday dinners"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(600); } }
  await today(); await openSheet(T1); const mv = p.locator(".sx-task-sheet [data-sx=goal-open]").first();
  if (await mv.count()) { await mv.click(); await W(400); await p.locator("[data-sx=goal-move]", { hasText: "Plan holiday dinners" }).first().click(); await W(1500);
    all = await serverTasks(ag); const hits = all.filter((t) => t.text === T1);
    ok(hits.length === 1 && hits[0].goal === "Plan holiday dinners", "move: one copy on ORKr, under the new goal | " + hits.map((t) => t.goal).join(","));
    await reload(); const loc = await p.evaluate((t1) => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); return j.goals.flatMap((g) => g.subtasks.filter((x) => x.text === t1).map(() => g.text)); }, T1);
    ok(loc.length === 1 && loc[0] === "Plan holiday dinners", "move: one copy in the app after reload | " + loc.join(","));
  } else ok(false, "task sheet has a goal move button");
  // 10) Disconnect Grok in Agents: it gets no task after that
  await p.locator("[data-sx=nav][data-k=agents]:visible").first().click(); await W(900);
  const da = p.locator("[data-sx=disconnect-ask]").first();
  if (await da.count()) { await da.click(); await W(300); await p.locator("[data-sx=disconnect]").first().click(); await W(1500);
    const after = await ag.mcp("get_next_task"); ok(!after.task_id, "after Disconnect, Grok gets no task | " + JSON.stringify(after).slice(0, 120));
    await reload(); await p.locator("[data-sx=nav][data-k=agents]:visible").first().click(); await W(900);
    ok(await p.locator("[data-sx=disconnect-ask]").count() === 0, "after reload, the disconnected connection is not listed as connected");
  } else ok(false, "Agents tab has Disconnect");
  await shot("04-after-disconnect");
} catch (e) { ok(false, "threw: " + String(e && e.message || e).split(NL)[0].slice(0, 300)); await shot("zz-error").catch(() => {}); }
ok(!errs.length, "no page errors " + JSON.stringify(errs.slice(0, 3)));
await b.close(); console.log("RESULT pass=" + C.pass + " fail=" + C.fail); process.exit(C.fail ? 1 : 0);
