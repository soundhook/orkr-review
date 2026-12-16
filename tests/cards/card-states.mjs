// Card states e2e, LOCAL ONLY: the s99 card (sent back to Grok, then Grok working), one decision per card, and Top 3 with Agents on it.
// Before shots load the same state with the pre-rework simple-ui.js and simple.css (work/*.before-fix7.*) in a second tab.
// Usage: ORKR_BASE=http://127.0.0.1:PORT node tests/card-states.mjs <chromium|webkit> <phone|desktop> <light|dark>
import fs from "node:fs";
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./brief-lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev = process.argv[3] || "phone", scheme = process.argv[4] || "light";
const ROOT = "/workspace/orkr-review/next-push-1212-handoff-brief/", OUT = "/workspace/orkr-review/next-push-1212-golf-icon/tests/cards/out/", V = eng + "-" + dev + "-" + scheme;
fs.mkdirSync(OUT, { recursive: true });
const C = mkCheck(), ok = C.ok;
const b = await launch(eng); const ctx = await ctxFor(b, eng, dev, scheme, BASE);
const p = await ctx.newPage(); const errs = watch(p);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await p.waitForTimeout(1800); };
const card = (text) => p.locator(".sx-task", { hasText: text }).first();
const shotAt = async (pg, name, sel) => { const el = sel ? pg.locator(sel).first() : null; if (el && await el.count()) { await el.scrollIntoViewIfNeeded(); await pg.evaluate(() => window.scrollBy(0, -120)); } await pg.waitForTimeout(300); await pg.screenshot({ path: OUT + name + "-" + V + ".png" }); };
const OLDJS = fs.readFileSync(ROOT + "work/simple-ui.before-fix7.js", "utf8"), OLDCSS = fs.readFileSync(ROOT + "work/simple.before-fix7.css", "utf8");
const before = async (name, text) => {
  const q = await ctx.newPage();
  await q.route(/\/simple-ui\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: "application/javascript", body: OLDJS }));
  await q.route(/\/simple\.css(\?|$)/, (r) => r.fulfill({ status: 200, contentType: "text/css", body: OLDCSS }));
  await q.goto(BASE + "/", { waitUntil: "load" }); await q.waitForTimeout(1500); const tt = q.locator("[data-sx=tab][data-k=today]").first(); if (await tt.count()) { await tt.click(); await q.waitForTimeout(500); }
  await shotAt(q, "before-" + name, '.sx-task:has-text("' + text + '")'); await q.close();
};
const TASK = "Bug: dated agent tasks auto-start early";
try {
await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForTimeout(1000);
await p.fill("#sx-goal-text", "ORKestrate"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await p.waitForTimeout(500);
await p.fill("#sx-task-text", TASK); await p.locator("input[name=goal]").nth(1).check(); await p.locator("button", { hasText: /^Add task$/ }).first().click(); await p.waitForTimeout(700);
await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await p.waitForTimeout(600); await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click(); await p.waitForTimeout(600);
const ag = await connectAgent(ctx, BASE, "grok"); ok(ag.got, "Grok connected"); await back();
const lg = await ag.mcp("list_goals"); const goal = lg.goals.find((g) => g.text === "ORKestrate");
const nx = await ag.mcp("get_next_task"); const tid = nx.task_id; ok(!!tid && nx.text === TASK, "Grok gets the task");
const banned = /Set an agent|Copy prompt|Paste the result|\bRedo\b|Move to top 3|Schedule/;
// 1) agent set, working, not flagged: Also today, state line, no buttons
await ag.mcp("report_status", { task_id: tid, goal_id: goal.id, status: "working", result: "Reading the hold code in get_next_task." }); await back();
let c = await card(TASK).innerText();
ok(/Grok working, updated \d/.test(c) && /Reading the hold code/.test(c) && !banned.test(c) && !(await card(TASK).locator(".sx-btn").count()), "working card: Grok working, updated <time>, last line, no buttons | " + c.split(String.fromCharCode(10)).join(" / ").slice(0, 160));
ok(!(await p.locator(".sx-three .sx-task", { hasText: TASK }).count()), "a working agent task is not in Top 3");
await shotAt(p, "after-01-working", '.sx-task:has-text("' + TASK + '")');
// 2) flag it for Top 3 from the ... menu: it shows in Agents on it, Top 3 reads well when empty
await card(TASK).locator("[data-sx=task-more]").click(); await p.waitForTimeout(300);
await shotAt(p, "after-02-more-menu", '.sx-task:has-text("' + TASK + '")');
await card(TASK).locator("[data-sx=top3-up]").click(); await p.waitForTimeout(800);
const aon = p.locator(".sx-aon"); ok(await aon.count() === 1 && /Agents on it/.test(await aon.innerText()) && (await aon.innerText()).includes(TASK) && /Grok working, updated/.test(await aon.innerText()) && !(await aon.locator("button.sx-btn").count()), "flagged working task shows in Agents on it, no buttons");
ok(/Nothing needs you right now/.test(await p.evaluate(() => document.body.innerText)), "empty Top 3 reads: Nothing needs you right now");
await shotAt(p, "after-03-agents-on-it", ".sx-aon");
await before("03-agents-on-it", TASK);
// 3) check with a link: moves into Top 3 by itself, one state line, two buttons
await ag.mcp("report_status", { task_id: tid, goal_id: goal.id, status: "check", result: "Fixed: dated agent tasks wait for their day. Demo clip: /workspace/orkr-review/out/hold-demo.mp4" }); await back();
ok(await p.locator(".sx-three .sx-task", { hasText: TASK }).count() === 1 && !(await p.locator(".sx-aon").count()), "check moves the flagged task into Top 3 by itself");
c = await card(TASK).innerText();
ok(/Grok finished\. Your OK\./.test(c) && (await card(TASK).locator(".sx-btn").count()) === 3 && /Schedule it/.test(c) && /Looks good, done/.test(c) && /Change this/.test(c) && !banned.test(c.replace("Schedule it", "")) && !(await card(TASK).locator("textarea").count()) && !/Check it off|Make a task|\/workspace\//.test(c) && /hold-demo\.mp4/.test(c), "review card: one line, exactly three buttons (Looks good, done, Schedule it, Change this), no reply field, no raw path | " + (await card(TASK).locator(".sx-btn").allInnerTexts()).join(",") + " | " + c.split(String.fromCharCode(10)).join(" / ").slice(0, 220));
await shotAt(p, "after-04-review", '.sx-task:has-text("' + TASK + '")');
await before("04-review", TASK);
// 4) Change this, send: Sent back to Grok, waiting, no button
await card(TASK).locator("[data-sx=review-change]").click(); await p.waitForTimeout(400); { const cc = await card(TASK).innerText(); ok(await card(TASK).locator("textarea").count() === 1 && /Send/.test(cc) && /Make a task from this instead/.test(cc) && !/Looks good, done/.test(cc), "Change this opens the reply field with Send, and Make a task shows only now"); await shotAt(p, "after-04b-change-this", '.sx-task:has-text("' + TASK + '")'); }
await card(TASK).locator("textarea").fill("Also hold it when the you step before it is not done. 1) check the you step 2) check the date"); await card(TASK).locator(".sx-reply-go").click(); await p.waitForTimeout(1200); await back();
c = await p.locator(".sx-aon").innerText().catch(() => "");
ok(/Sent back to Grok, waiting for it to pick up/.test(c) && !banned.test(c.replace("Sent back", "")) && !(await p.locator(".sx-aon .sx-btn").count()), "sent back (flagged, so in Agents on it): one line, no button | " + c.split(String.fromCharCode(10)).join(" / ").slice(0, 160));
const all = await ag.mcp("list_goals"); const extra = all.goals.flatMap((g) => g.tasks || []).filter((t) => /hold it when/i.test(t.text)); ok(!extra.length, "the reply did not become a task");
await shotAt(p, "after-05-sent-back", ".sx-aon");
await before("05-sent-back", TASK);
// 5) agent picks it up: Redo clears, Grok working, updated <time>, back in Agents on it
await ag.mcp("get_next_task", { task_id: tid, goal_id: goal.id });
await ag.mcp("report_status", { task_id: tid, goal_id: goal.id, status: "working", result: "Adding the you step check." }); await back();
const at = await p.locator(".sx-aon").innerText().catch(() => "");
ok(at.includes(TASK) && /Grok working, updated \d/.test(at) && /Adding the you step check/.test(at) && !/Redo|Sent back/.test(at), "after pick up: Agents on it shows Grok working, updated <time> and the last line | " + at.split(String.fromCharCode(10)).join(" / ").slice(0, 160));
await shotAt(p, "after-06-picked-up", ".sx-aon");
await before("06-picked-up", TASK);
// 6) agent asks: moves into Top 3
await ag.mcp("ask_user", { task_id: tid, goal_id: goal.id, question: "Hold agent steps on weekends too?", options: ["Yes", "No"] }); await back();
ok(await p.locator(".sx-three .sx-task", { hasText: TASK }).count() === 1 && /Grok asks\. Your move\./.test(await card(TASK).innerText()), "a question moves it into Top 3: Grok asks. Your move.");
await shotAt(p, "after-07-asks", '.sx-task:has-text("' + TASK + '")');
const txt = await p.evaluate(() => document.body.innerText); ok(!/[\u2013\u2014]/.test(txt), "no em or en dashes");
ok(errs.length === 0, "no page errors " + errs.join(" | ").slice(0, 200));
} catch (e) { ok(false, "exception: " + String(e && e.message || e).slice(0, 400)); await p.screenshot({ path: OUT + "FAIL-" + V + ".png" }).catch(() => {}); }
console.log("RESULT " + V + " pass " + C.pass + " fail " + C.fail);
await b.close(); process.exit(C.fail ? 1 : 0);
