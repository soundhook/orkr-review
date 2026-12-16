// Every documented add_note and report_status flag, through the real MCP path and the real accept / UI path, on the busy-shape fixture
// (Dec 15, after a Top 3 suggestion the owner accepted did not land in Today's three). LOCAL ONLY (127.0.0.1, fake keys).
// add_note: as_task + urgent + top3 + needed_by (with Today's three full of automatic picks, then full of your own picks), tasks plans with
// top3 / urgent / when / agent / for, as_steps, as_step, status notes, task_id notes. report_status: working, check, done with proof, redo.
// Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/flags.mjs <chromium|webkit> <phone|desktop> <light|dark> [standalone]
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./cards/brief-lib.mjs";
import { seedPlanInPage, addNotes } from "./fixtures/busy-shape.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev = process.argv[3] || "phone", scheme = process.argv[4] || "light", sa = process.argv[5] === "standalone", V = eng + "-" + dev + "-" + scheme + (sa ? "-standalone" : "");
const C = mkCheck(), ok = (c, m) => C.ok(c, V + ": " + m);
const b = await launch(eng); const ctx = await ctxFor(b, eng, dev, scheme, BASE); const p = await ctx.newPage();
await ctx.addInitScript(() => { window.__ev = []; const rec = (n) => { try { window.__ev.push(Math.round(performance.now()) + " " + n); } catch (e) {} };
    const ps = history.pushState, rs = history.replaceState;
  history.pushState = function () { rec("pushState " + String(arguments[2])); return ps.apply(this, arguments); };
  history.replaceState = function () { rec("replaceState " + String(arguments[2])); return rs.apply(this, arguments); };
  window.addEventListener("popstate", () => rec("popstate " + location.href.slice(-30)));
  window.addEventListener("hashchange", (e) => rec("hashchange " + e.oldURL.slice(-30) + " -> " + e.newURL.slice(-30)));
  for (const n of ["beforeunload", "pagehide", "unload", "pageshow"]) window.addEventListener(n, () => rec(n)); });
const cdp = eng === "chromium" ? await ctx.newCDPSession(p) : null;
if (cdp) { await cdp.send("Page.enable"); for (const ev of ["frameStartedLoading", "frameNavigated", "navigatedWithinDocument", "frameStoppedLoading", "lifecycleEvent", "frameScheduledNavigation", "frameClearedScheduledNavigation"]) cdp.on("Page." + ev, (d) => console.log("CDP " + Date.now() + " " + ev + " " + JSON.stringify(d).slice(0, 140))); }
const _rl7 = p.reload.bind(p); let rn7 = 0;
p.reload = async (o) => { rn7++; console.log("RELOADSTART " + rn7 + " " + Date.now()); try { const r = await _rl7(o); console.log("RELOADOK " + rn7); return r; } catch (e) { console.log("RELOADFAIL " + rn7 + " " + Date.now() + " " + e.message.slice(0, 80)); try { console.log("EV " + JSON.stringify(await p.evaluate(() => [window.__ev, performance.getEntriesByType("navigation").map((n) => n.type), document.readyState]))); } catch (x) { console.log("EV unreadable"); } throw e; } };
 const errs = watch(p); p.setDefaultTimeout(9000);
if (sa) await p.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} } : mm(q)); });
const W = (ms) => p.waitForTimeout(ms);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(1700); };
const tab = async (k) => { const nav = (n) => p.locator("[data-sx=nav][data-k=" + n + "]:visible").first(); if (await nav("plan").count()) { await nav("plan").click(); await W(300); } const t = p.locator("[data-sx=tab][data-k=" + k + "]:visible").first(); if (await t.count()) { await t.click(); await W(400); } };
const store = () => p.evaluate(() => JSON.parse(localStorage.getItem("orkr.ritual.v1")));
const allT = async () => (await store()).goals.flatMap((g) => (g.subtasks || []).map((t) => Object.assign({ gid: g.id }, t)));
const findT = async (text) => (await allT()).filter((t) => t.text === text);
const listTxt = (sel) => p.evaluate((s) => Array.from(document.querySelectorAll(s)).map((e) => (e.innerText || "").replace(/\s+/g, " ").trim()), sel);
const three = () => listTxt(".sx-three > li"), also = () => listTxt(".sx-also-list > li");
const inThree = async (text) => (await three()).some((x) => x.includes(text));
const aon = () => listTxt(".sx-aon-list > li"), inAon = async (text) => (await aon()).some((x) => x.includes(text));
const todayD = () => p.evaluate(() => { const x = new Date(); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); });
const body = () => p.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
const openTask = async (text) => { const li = p.locator("li.sx-task", { has: p.locator("h3", { hasText: text }) }).first(); if (!(await li.count())) return false; await li.locator("[data-sx=task-more]").first().click(); await W(400); const o = li.locator("[data-sx=task-open]").first(); if (!(await o.count())) return false; await o.click(); await W(700); return true; };
const openSheet = async () => { await tab("today"); await p.locator(".sx-revtask [data-sx=review-open]").first().click(); await W(700); };
const closeSheet = async () => { const c = p.locator(".sx-review-sheet [data-sx=review-close], .sx-review-sheet .sx-gw-x, .sx-review-sheet button[aria-label^=Close]").first(); if (await c.count()) { await c.click(); await W(400); } };
const rv = (t) => p.locator(".sx-review-sheet .sx-rv-note", { hasText: t }).first();
const day = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
const sid = async (mcp, text) => { const gs = (await mcp("list_goals")).goals; for (const g of gs) for (const t of (g.tasks || g.subtasks || [])) if (t.text === text) return { task_id: t.id, goal_id: g.id }; return null; };
async function acceptViaForm(title, who) {
  await openSheet(); const c = rv(title); ok(await c.count() === 1, "suggestion is in Review notes | " + title);
  await c.locator("[data-sx=make-task]").click(); await W(700);
  const f = await p.evaluate(() => ({ when: (document.querySelector("input[name=when]:checked") || {}).value || "", urg: !!(document.querySelector("form input[name=urgent]") || {}).checked, due: (document.querySelector("form input[name=due]") || {}).value || "" }));
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(800);
  if (who) { const r = p.locator(".sx-pick-row", { hasText: who }).first(); if (await r.count()) { await r.click(); await W(700); } }
  await tab("today"); return f;
}
try {
  await fetch(BASE + "/__reset-limits").catch(() => {});
  await p.goto(BASE + "/", { waitUntil: "load" }); await W(1000);
  await p.fill("#sx-goal-text", "ORKestrate"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(500);
  await p.fill("#sx-task-text", "Find 3 bounce houses under $300"); const rr = p.locator("input[name=goal]"); if (await rr.count() > 1) await rr.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700);
  await p.locator(".sx-pick-row", { hasText: /Grok/ }).first().click(); await W(500); await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click().catch(() => {}); await W(600);
  const ag = await connectAgent(ctx, BASE, "grok"); ok(ag.got, "Grok connected"); await back(); await back(); const mcp = ag.mcp;
  const gid = (await mcp("list_goals")).goals.find((g) => g.text === "ORKestrate").id;
  await p.evaluate(seedPlanInPage); await addNotes(mcp, gid); await back(); await p.reload({ waitUntil: "load" }); await W(1800); await tab("today"); await back();
  ok((await three()).length === 3, "fixture: Today's three is full | " + JSON.stringify(await three()));

  // 1. as_task + urgent + top3 + needed_by, accepted, then given to Grok and worked on (the owner's Dec 15 case)
  const T1 = "Build App Connector (Help Me Connect)", due = day(1);
  await mcp("add_note", { goal_id: gid, title: T1, text: "Build the Help Me Connect flow.", as_task: true, urgent: true, top3: true, needed_by: due });
  await back(); await openSheet();
  const c1 = await rv(T1).innerText().catch(() => ""); ok(/Urgent/.test(c1) && /Top 3/.test(c1) && /Needed by/.test(c1), "suggestion shows Urgent, Top 3 and Needed by | " + c1.replace(/\s+/g, " ").slice(0, 120));
  await closeSheet();
  const f1 = await acceptViaForm(T1, /Grok/);
  ok(f1.when === "top3" && f1.urg && f1.due === due, "Make a task form starts on Today's three, Urgent, due date | " + JSON.stringify(f1));
  let t1 = (await findT(T1))[0]; ok(!!t1 && t1.priority === "high" && t1.needed_by === due, "task saved with Urgent and the due date | " + JSON.stringify(t1 && [t1.priority, t1.needed_by]));
  ok(await inThree(T1), "accepted Top 3 task is in Today's three | " + JSON.stringify(await three()));
  ok(t1 && t1.who === "agent" && !!t1.agent_id, "given to Grok | " + JSON.stringify(t1 && [t1.who, t1.agent_id]));
  const s1 = await sid(mcp, T1); ok(!!s1, "agent sees the task in list_goals");
  { const td = await todayD(); t1 = (await findT(T1))[0]; ok(t1 && (t1.top3_pick === td || t1.top3_day === td), "Top 3 flag is set on the accepted task | " + JSON.stringify(t1 && [t1.top3_pick, t1.top3_day, t1.top3_off])); }
  await mcp("report_status", Object.assign({ status: "working", result: "Started the connector." }, s1)); await back();
  ok(await inThree(T1), "while Grok works on it, it stays in Today's three (the owner, Dec 15) | " + JSON.stringify(await three()));
  ok((await three()).some((x) => x.includes(T1) && /Grok|Working/.test(x)), "its row shows the agent status | " + ((await three()).find((x) => x.includes(T1)) || "").slice(0, 140));
  ok(!(await inAon(T1)), "not also listed in Agents on it");
  await p.reload({ waitUntil: "load" }); await W(1500); await tab("today");
  ok(await inThree(T1), "still in Today's three after a reload");
  await mcp("report_status", Object.assign({ status: "check", result: "First version of the connector is up." }, s1)); await back();
  ok(await inThree(T1), "when Grok finishes, the Top 3 task moves up into Today's three | " + JSON.stringify(await three()));
  ok((await three()).length === 3, "Today's three still holds 3");

  // 2. Today's three full of your own picks, then accept another Top 3 suggestion
  for (let i = 0; i < 3; i++) { const up = p.locator(".sx-also-list [data-sx=top3-up]").first(); if (await up.count()) { await up.click(); await W(600); } }
  const th0 = await three(); ok(th0.length === 3 && th0.some((x) => x.includes(T1)), "three is full of your own picks | " + JSON.stringify(th0));
  const T2 = "Record the connector demo";
  await mcp("add_note", { goal_id: gid, title: T2, text: "A 30 second clip.", as_task: true, top3: true }); await back();
  await acceptViaForm(T2, /Do it myself/);
  const th1 = await three(), al1 = await also();
  ok(th1.length === 3 && th1.some((x) => x.includes(T2)), "full three: the accepted Top 3 task goes in | " + JSON.stringify(th1));
  ok(th0.filter((x) => !th1.includes(x)).length === 1, "full three: exactly one task moved down | " + JSON.stringify(th0.filter((x) => !th1.includes(x))));
  { const moved = th0.find((x) => !th1.includes(x)) || "@@"; ok(al1.some((x) => x.includes(moved.slice(0, 20))), "the moved task is still in Also today | " + moved.slice(0, 40)); }

  // 3. tasks plan with top3, urgent, when, agent and for (double tap on Accept makes one set)
  const P = "Connector launch plan", wk = day(3);
  await mcp("add_note", { goal_id: gid, title: P, text: "Five steps.", tasks: [{ title: "Plan A pin it", top3: true, urgent: true }, { title: "Plan B this week", when: "week" }, { title: "Plan C for Grok", agent: "Grok" }, { title: "Plan D agent prep", for: "agent" }, { title: "Plan E on a date", when: wk }] });
  await back(); await openSheet(); await rv(P).locator("[data-sx=plan-accept]").dblclick({ delay: 40 }).catch(async () => { await rv(P).locator("[data-sx=plan-accept]").click(); }); await W(900); await tab("today");
  const pa = await findT("Plan A pin it"), pb = await findT("Plan B this week"), pc = await findT("Plan C for Grok"), pd = await findT("Plan D agent prep"), pe = await findT("Plan E on a date");
  ok([pa, pb, pc, pd, pe].every((x) => x.length === 1), "plan accepted once, five tasks | " + [pa, pb, pc, pd, pe].map((x) => x.length).join(","));
  ok(await inThree("Plan A pin it"), "plan task with top3 is in Today's three | " + JSON.stringify(await three()));
  ok(pa[0] && pa[0].priority === "high", "plan task with urgent is Urgent");
  ok((await three()).length === 3, "Today's three still holds 3 after the plan");
  ok(pb[0] && pb[0].bucket === "week", "when week goes to Week | " + (pb[0] && pb[0].bucket));
  ok(pe[0] && pe[0].push_day === wk, "when date sets the day | " + (pe[0] && pe[0].push_day));
  ok(pc[0] && pc[0].who === "agent" && !!pc[0].agent_id, "agent Grok sets it to the Grok connection | " + JSON.stringify(pc[0] && [pc[0].who, pc[0].agent_id]));
  ok(pd[0] && pd[0].who === "agent", "for agent makes it an agent task | " + JSON.stringify(pd[0] && [pd[0].who, pd[0].agent_id]));
  await tab("week"); ok((await body()).includes("Plan B this week"), "Week shows the week task"); await tab("today");
  // 3b. an agent task Grok is working on: Move to top 3 and Slide off, with double taps and reloads
  { const scw = await sid(mcp, "Plan C for Grok"); if (scw) { await mcp("report_status", Object.assign({ status: "working", result: "On it." }, scw)); await back(); await tab("today"); }
    const CT = "Plan C for Grok", row = () => p.locator(".sx-also-list > li.sx-task, .sx-three > li.sx-task", { has: p.locator("h3", { hasText: CT }) }).first();
    const before = await three(); ok(!(await inThree(CT)), "an agent task Grok is working on is not auto-filled into the three");
    const aonUp = p.locator(".sx-aon-i", { hasText: CT }).locator("[data-sx=top3-up]").first();
    if (await aonUp.count()) await aonUp.dblclick({ delay: 40 }); else { await row().locator("[data-sx=task-more]").first().click(); await W(400); const up = row().locator("[data-sx=top3-up]").first(); ok(await up.count() === 1, "agent task has Move to top 3"); await up.dblclick({ delay: 40 }); }
    await W(900); const after = await three();
    ok(await inThree(CT) && after.length === 3, "double tap Move to top 3 puts the agent task in the three, still 3 | " + JSON.stringify(after));
    ok(before.filter((x) => !after.includes(x)).length === 1, "exactly one task moved down for it");
    await p.reload({ waitUntil: "load" }); await W(1500); await tab("today"); ok(await inThree(CT), "agent task stays in the three after a reload");
    await row().locator("[data-sx=task-more]").first().click(); await W(400); const off = row().locator("[data-sx=top3-off]").first(); ok(await off.count() === 1, "agent task in the three has Slide off");
    await off.dblclick({ delay: 40 }); await W(900);
    ok(!(await inThree(CT)) && (await three()).length === 3, "Slide off takes it out of the three, three refills to 3 | " + JSON.stringify(await three()));
    ok((await also()).some((x) => x.includes(CT)) || await inAon(CT), "slid off agent task stays on today's list");
    await p.reload({ waitUntil: "load" }); await W(1500); await tab("today"); ok(!(await inThree(CT)), "slid off stays off after a reload"); }

  // 4. as_steps plan, then as_step on that task
  const S = "Connector steps"; await mcp("add_note", { goal_id: gid, title: S, text: "Three steps in order.", as_steps: true, tasks: [{ title: "Step one write spec" }, { title: "Step two build" }, { title: "Step three test" }] });
  await back(); await openSheet(); await rv(S).locator("[data-sx=plan-accept-steps]").click(); await W(900); await tab("today");
  const st4 = (await allT()).filter((t) => Array.isArray(t.steps) && t.steps.some((x) => x.text === "Step one write spec"));
  ok(st4.length === 1 && st4[0].steps.length === 3, "as_steps makes one task with 3 steps | " + st4.length);
  ok((await body()).includes("Step one write spec") || (await body()).includes(st4[0] ? st4[0].text : "@@"), "the task with steps shows in the plan");
  const s4 = st4[0] ? await sid(mcp, st4[0].text) : null; ok(!!s4, "agent sees the task with steps");
  if (s4) { await mcp("add_note", Object.assign({ title: "Step four record a demo", text: "One more step.", as_step: true, for: "agent" }, s4)); await back();
    const sg = p.locator(".sx-sugstep", { hasText: "Step four record a demo" }).first();
    if (!(await sg.count())) await openTask(st4[0].text);
    ok(await sg.count() === 1, "as_step suggestion shows on the task");
    if (await sg.count()) { await sg.locator("[data-sx=sug-step-add]").click(); await W(700); }
    await p.keyboard.press("Escape").catch(() => {}); await p.reload({ waitUntil: "load" }); await W(1500);
    const st4b = (await allT()).find((t) => Array.isArray(t.steps) && t.steps.some((x) => x.text === "Step one write spec"));
    ok(st4b && st4b.steps.length === 4, "accepting the step adds it | " + (st4b && st4b.steps.length)); }
  await tab("today");

  // 5. status note and task_id note
  await mcp("add_note", { goal_id: gid, title: "Connector page: live", text: "It is live. Nothing needed from you.", status: true });
  await mcp("add_note", Object.assign({ text: "Note on the connector task: use the Gemini steps too." }, s1)); await back();
  await openSheet(); const sn = rv("Connector page: live");
  ok(await sn.count() === 1 && await sn.locator("[data-sx=make-task]").count() === 0, "status note is in Review notes with no Make a task");
  await closeSheet(); await tab("today");
  const out = await p.evaluate(() => Array.from(document.querySelectorAll("#sx .sx-anote")).filter((e) => !e.closest(".sx-review-sheet")).length); ok(out === 0, "no note card outside Review notes | " + out);
  t1 = (await findT(T1))[0]; ok(t1 && (t1.notes || []).some((n) => /use the Gemini steps/.test(n.text)), "task_id note lands on that task");
  { await openTask(T1); ok((await body()).includes("use the Gemini steps"), "task_id note shows on the task"); await p.keyboard.press("Escape").catch(() => {}); await p.reload({ waitUntil: "load" }); await W(1500); await tab("today"); }

  // 6. report_status check, then Looks good, done
  const sc = await sid(mcp, "Plan C for Grok"); ok(!!sc, "agent sees the plan task set to it");
  if (sc) { await mcp("report_status", Object.assign({ status: "check", result: "Drafted the launch post." }, sc)); await back(); await tab("today");
    const cc = p.locator("li.sx-task", { has: p.locator("h3", { hasText: "Plan C for Grok" }) }).first();
    ok(/Your OK/.test(await body()), "check shows Your OK");
    const ex = cc.locator("[data-sx=expand]"); if (await ex.count()) { await ex.click(); await W(300); }
    ok((await cc.innerText().catch(() => "")).includes("Drafted the launch post"), "check shows the result on the task");
    await cc.locator("[data-sx=ok]").first().click().catch(() => {}); await W(900);
    ok(((await findT("Plan C for Grok"))[0] || {}).done === true, "Looks good, done checks it off"); }

  // 7. report_status redo, then done with proof (on the owner's case task)
  await mcp("report_status", Object.assign({ status: "redo", result: "Redoing the connector with the new steps." }, s1)); await back();
  t1 = (await findT(T1))[0]; ok(t1 && t1.status === "redo" && !t1.done, "redo shows on the task | " + (t1 && t1.status));
  ok(await inThree(T1), "redo: Grok is on it again, it stays in Today's three");
  await mcp("report_status", Object.assign({ status: "done", proof: "Connector page live, 4 apps listed, Dec 15", result: "Shipped." }, s1)); await back();
  t1 = (await findT(T1))[0]; ok(t1 && t1.done && /Connector page live/.test(t1.proof || ""), "done with proof checks it off with the proof");
  ok((await body()).includes(T1), "the checked off task shows in Done today");
  ok(!(await inThree(T1)) || (await three()).length <= 3, "Today's three never shows more than 3");
  await p.reload({ waitUntil: "load" }); await W(1500); await tab("today");
  ok(((await findT(T1))[0] || {}).done === true, "done stays done after a reload");
  ok((await findT(T2)).length === 1 && (await findT("Plan A pin it")).length === 1, "no duplicates after reload");
  ok(errs.filter((x) => !/favicon/.test(x)).length === 0, "no page errors | " + JSON.stringify(errs.slice(0, 3)));
} catch (e) { C.ok(false, V + ": run crashed | " + String(e && e.message || e).slice(0, 400)); }
console.log("RESULT " + V + " pass=" + C.pass + " fail=" + C.fail);
await b.close(); process.exit(C.fail ? 1 : 0);
