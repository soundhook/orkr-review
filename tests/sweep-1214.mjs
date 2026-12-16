// Dec 14 sweep regression tests, LOCAL ONLY (127.0.0.1, fake keys). Plan shaped like the owner's (tests/sweep/setup.mjs: 4 goals, 20 tasks,
// 25 agent notes, Grok and Claude connected through the real OAuth + MCP path).
// 1. A double tap on Make a task (Review notes) must not change the goal: the second tap used to land on a goal option in the form that
//    slid under the finger, so the task silently went under the wrong goal (phone), or on a task in the list, opening its details over the form (desktop).
// 2. A double tap on Got it (the legend) must not open Add a task: the second tap used to land on Add a task as the legend went away.
// 4. Desktop: after Make a task from Review notes the form is on screen (closing the sheet used to scroll the page back to where it was, off the form).
// 3. Desktop: the left rail and the progress panel stay in place when the plan scrolls (they used to scroll away, leaving a dark strip).
// Usage: ORKR_BASE=http://127.0.0.1:PORT TAG=before|after node tests/sweep-1214.mjs <chromium|webkit> <phone|desktop> <light|dark> [standalone]
import fs from "node:fs"; import { boot, mkCheck } from "./sweep/setup.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const [eng = "chromium", dev = "phone", scheme = "light", saa] = process.argv.slice(2); const sa = saa === "standalone", TAG = process.env.TAG || "after";
const V = [eng, dev, scheme, sa ? "standalone" : ""].filter(Boolean).join("-"); const OUT = "/workspace/orkr-review/next-push-1214-mcp-links/shots-mine/" + TAG + "/"; fs.mkdirSync(OUT, { recursive: true });
const C = mkCheck(), ok = C.ok, NL = String.fromCharCode(10);
const S = await boot({ eng, dev, scheme, sa, BASE }); const { p, W, tab, reload, dbl, tasks, notes } = S;
const shot = async (n) => { await W(300); await p.screenshot({ path: OUT + n + "-" + V + ".png" }); };
try {
  ok(S.nt >= 17 && S.sent >= 24, "busy plan seeded | tasks " + S.nt + " notes " + S.sent);
  const goals = await p.evaluate(() => JSON.parse(localStorage.getItem("orkr.ritual.v1")).goals.map((g) => ({ id: g.id, text: g.text })));
  const orkG = goals.find((g) => g.text === "ORKestrate");
  // 2. legend Got it, double tap
  { const gi = p.locator("[data-sx=legend-ok]").first(); ok(await gi.count() === 1, "legend shows with Got it");
    await dbl(gi); await W(500); await shot("2-legend-got-it-double-tap");
    ok(await p.locator("[data-sx=legend-ok]").count() === 0, "Got it: the legend is gone");
    ok(!(await p.locator("#sx-task-text").isVisible().catch(() => false)), "Got it double tap: Add a task did not open under the second tap");
    await reload(); ok(await p.locator("[data-sx=legend-ok]").count() === 0, "Got it: the legend stays gone after a reload"); }
  // 1. Make a task from a note, double tap
  try { await p.locator(".sx-revtask [data-sx=review-open]").first().click(); await W(700);
    const note = p.locator(".sx-review-sheet .sx-rv-note", { hasText: "Idea 3:" }).first(); ok(await note.count() === 1, "Review notes: the Idea 3 note is there");
    const nid = await note.getAttribute("data-note"); const ng = (await notes()).find((x) => x.id === nid); ok(!!ng && ng.goal_id === orkG.id, "the note is on the ORKestrate goal");
    await dbl(note.locator("button", { hasText: /^Make a task$/ })); await W(500); await shot("1-make-task-double-tap");
    ok(await p.locator("#sx-task-text").isVisible(), "Make a task opened the form");
    { const vb = await p.evaluate(() => { const e = document.querySelector("#sx-task-text"), r = e && e.getBoundingClientRect(); return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, y: Math.round(scrollY) } : null; });
      ok(!!vb && vb.top >= 0 && vb.bottom <= vb.vh, "Make a task: the form's Task field is on screen, not scrolled away | " + JSON.stringify(vb)); }
    ok(await p.locator("#sx .sx-task-sheet:visible").count() === 0, "Make a task double tap: no task's details opened under the second tap | " + (await p.locator("#sx .sx-task-sheet:visible").count()));
    const picked = await p.locator("[data-sx-form=task] input[name=goal]:checked").evaluate((e) => e.value).catch(() => null);
    ok(picked === orkG.id, "Make a task double tap: the goal is still the note's goal (ORKestrate) | picked " + JSON.stringify((goals.find((g) => g.id === picked) || { text: picked }).text));
    // a deliberate tap on another goal after the double tap still works
    await W(600); const golf = goals.find((g) => g.text === "Get better at golf");
    await p.locator("[data-sx-form=task] label.sx-goalopt", { hasText: /^Get better at golf$/ }).click(); await W(200);
    ok(await p.locator("[data-sx-form=task] input[name=goal]:checked").evaluate((e) => e.value).catch(() => null) === golf.id, "a real tap on another goal still picks it");
    await p.locator("[data-sx-form=task] label.sx-goalopt", { hasText: /^ORKestrate$/ }).click(); await W(200);
    const ttl = await p.locator("#sx-task-text").inputValue();
    await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(900);
    const made = (await tasks()).filter((t) => t.text === ttl); ok(made.length === 1 && made[0].gid === orkG.id, "the task is made once, under ORKestrate | " + JSON.stringify(made.map((t) => t.goal)));
    ok(!(await notes()).some((x) => x.id === nid), "the note left Review notes");
    await reload(); ok((await tasks()).filter((t) => t.text === ttl).length === 1 && !(await notes()).some((x) => x.id === nid), "after a reload: one task, the note does not come back");
    ok(await p.evaluate(() => Array.from(document.querySelectorAll("#sx .sx-anote")).filter((e) => !e.closest(".sx-review-sheet")).length) === 0, "no note card outside Review notes"); }
  catch (e) { ok(false, "make a task section threw: " + String(e && e.message || e).split(NL)[0].slice(0, 200)); await shot("zz-error-1").catch(() => {}); await reload(); }
  // 3. Desktop: rail and progress panel stay put while the plan scrolls
  if (dev === "desktop") {
    await tab("today"); await p.evaluate(() => window.scrollTo(0, 0)); await W(200);
    const H = await p.evaluate(() => document.scrollingElement.scrollHeight - innerHeight); ok(H > 800, "desktop: the plan is long enough to scroll | " + H);
    await p.evaluate(() => window.scrollTo(0, 1200)); await W(400); await shot("3-desktop-scrolled");
    const r = await p.evaluate(() => { const a = document.querySelector("#sx .sx-rail"), s = document.querySelector("#sx .sx-aside"), ra = a.getBoundingClientRect(), rs = s ? s.getBoundingClientRect() : null; return { y: scrollY, railTop: Math.round(ra.top), railBottom: Math.round(ra.bottom), vh: innerHeight, asideTop: rs ? Math.round(rs.top) : null, asideBottom: rs ? Math.round(rs.bottom) : null }; });
    ok(r.y >= 1100, "desktop: the page scrolled | " + r.y);
    ok(r.railTop === 0 && r.railBottom >= r.vh - 1, "desktop: the left rail stays on screen top to bottom | " + JSON.stringify(r));
    ok(await p.locator("#sx .sx-rail [data-sx=nav][data-k=agents]").isVisible() && (await p.locator("#sx .sx-rail [data-sx=nav][data-k=agents]").boundingBox()).y >= 0, "desktop: Plan and Agents in the rail can still be tapped after scrolling");
    ok(r.asideTop !== null && r.asideTop >= 0 && r.asideTop <= 120, "desktop: the progress panel stays in view | " + JSON.stringify(r));
    await p.evaluate(() => window.scrollTo(0, 0)); await W(300);
    const r0 = await p.evaluate(() => Math.round(document.querySelector("#sx .sx-rail").getBoundingClientRect().top)); ok(r0 === 0, "desktop: back at the top the rail is where it was | " + r0);
  }
} catch (e) { ok(false, "threw: " + String(e && e.message || e).split(NL)[0].slice(0, 300)); await shot("zz-error").catch(() => {}); }
const errs = S.errs.filter((e) => !/due to access control checks/.test(e)); ok(!errs.length, "no page errors " + JSON.stringify(errs.slice(0, 3)));
await S.b.close(); console.log("RESULT pass=" + C.pass + " fail=" + C.fail); process.exit(C.fail ? 1 : 0);
