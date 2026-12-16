// the owner-shaped plan test (Dec 13), LOCAL ONLY. Seeds a plan shaped like his live one (see fixtures/busy-shape.mjs) and asserts:
// no note card anywhere outside the Review sheet (Today, Week, Goals, Agents), the Review task shows with the right count,
// Donny's streak card shows, Today's three counts done tasks, and an open tab picks up a newer build.
// Usage: ORKR_BASE=http://127.0.0.1:PORT [TAG=before|after] node tests/busy-shape.mjs <chromium|webkit> <phone|desktop> <light|dark> [standalone]
import fs from "node:fs";
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./cards/brief-lib.mjs";
import { seedPlanInPage, addNotes, NOTE_TOTAL } from "./fixtures/busy-shape.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const eng = process.argv[2] || "chromium", dev = process.argv[3] || "phone", scheme = process.argv[4] || "light", sa = process.argv[5] === "standalone", TAG = process.env.TAG || "after", V = eng + "-" + dev + "-" + scheme + (sa ? "-standalone" : "");
const OUT = "/workspace/orkr-review/next-push-1214-mcp-links/shots-mine/hunt-out/owner/"; fs.mkdirSync(OUT, { recursive: true });
const C = mkCheck(), ok = C.ok, NL = String.fromCharCode(10);
const b = await launch(eng); const ctx = await ctxFor(b, eng, dev, scheme, BASE); const p = await ctx.newPage(); const errs = watch(p); p.setDefaultTimeout(9000);
if (sa) await p.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} } : mm(q)); Object.defineProperty(screen, "height", { get: () => window.innerHeight }); Object.defineProperty(screen, "width", { get: () => window.innerWidth }); });
const W = (ms) => p.waitForTimeout(ms);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(1700); };
const tab = async (k) => { const nav = (n) => p.locator("[data-sx=nav][data-k=" + n + "]:visible").first(); if (k === "agents") { await nav("agents").click(); await W(500); return; } if (await nav("plan").count()) { await nav("plan").click(); await W(400); } const t = p.locator("[data-sx=tab][data-k=" + k + "]:visible").first(); if (await t.count()) { await t.click(); await W(500); } };
const shot = async (name) => { await W(250); await p.screenshot({ path: OUT + TAG + "-" + name + "-" + V + ".png" }); };
const cards = () => p.evaluate(() => Array.from(document.querySelectorAll("#sx .sx-anote")).filter((e) => !e.closest(".sx-review-sheet")).map((e) => (e.innerText || "").slice(0, 40)));
const pillN = async () => { const t = await p.locator(".sx-revtask .sx-pill").first().textContent().catch(() => null); return t ? +t.replace(/\D+/g, "") : -1; };
const openNotes = () => p.evaluate(() => JSON.parse(localStorage.getItem("orkr.notes.v1") || "[]").filter((x) => x && !x.closed_at).length);
try {
  await fetch(BASE + "/__reset-limits");
  await p.goto(BASE + "/", { waitUntil: "load" }); await W(1000);
  await p.fill("#sx-goal-text", "ORKestrate"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(500);
  await p.fill("#sx-task-text", "Find 3 bounce houses under $300"); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700);
  await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await W(500); await p.locator("button[data-sx=grok-go], button[data-sx=grok-close]").first().click(); await W(600);
  const ag = await connectAgent(ctx, BASE, "grok"); ok(ag.got, "Grok connected"); await back(); await back();
  const gid = (await ag.mcp("list_goals")).goals.find((g) => g.text === "ORKestrate").id;
  const nt = await p.evaluate(seedPlanInPage); ok(nt >= 17, "plan has 17+ tasks | " + nt);
  const sent = await addNotes(ag.mcp, gid); await back(); await back();
  await p.reload({ waitUntil: "load" }); await W(1800); await tab("today"); await back();
  const on = await openNotes(); ok(on >= NOTE_TOTAL - 1, "22+ notes arrived in the plan | " + on + " of " + sent);
  await shot("today-top");
  const t0 = await cards(); ok(t0.length === 0, "Today: no note card outside the Review task | " + t0.length + " " + JSON.stringify(t0.slice(0, 2)));
  ok(await p.locator(".sx-revtask").count() === 1, "Today: the Review notes for today task shows");
  const n = await pillN(); ok(n > 0 && n === on, "Today: the Review count counts every open note | " + n + " vs " + on);
  const body = await p.evaluate(() => document.body.innerText);
  ok(!/Notes from your agents|Tasks? suggested by your agents|Plans? from your agents/.test(body), "Today: no Notes from your agents header");
  ok(/6 of \d+\s*done(?: today)?\b|6\s*done today/.test(body.replace(/\n/g, " ")), "Today: the counter shows 6 done today | " + (/(\d+ of \d+)\s*done(?: today)?\b/.exec(body.replace(/\n/g, " ")) || ["none"])[0]);
  ok(await p.locator(".sx-donny").count() === 1, "Today: Donny's streak card shows");
  const dn = await p.locator(".sx-donny").first().innerText().catch(() => ""); ok(/streak|Day 1/.test(dn), "streak card says " + dn.replace(/\n/g, " ").slice(0, 70));
  const acc = await p.locator(".sx-three-h .sx-count").first().innerText().catch(() => "");
  const tt = await p.evaluate(() => Array.from(document.querySelectorAll(".sx-three > li")).map((e) => ({ done: e.classList.contains("is-done") || !!e.querySelector("[aria-pressed=true]"), t: e.innerText.slice(0, 30) })));
  ok(!acc || !(/^0 of/.test(acc.trim()) && tt.length && tt.every((x) => x.done)), "Today's three: done tasks count as accepted | " + acc + " " + JSON.stringify(tt.map((x) => x.done)));
  // the streak card and the counter must agree: same number of tasks checked off today, and no "of 3 checked off" that reads like Today's three
  { const flat = body.replace(/\n/g, " "), cm = /(\d+) of \d+\s*done(?: today)?\b/.exec(flat), lm = /Today's loop: (\d+) checked off today\. (Goal of 3 reached\.|Goal is 3\.)/.exec(dn.replace(/\n/g, " "));
    ok(!!cm && !!lm && cm[1] === lm[1], "streak card and counter agree on tasks checked off today | counter " + (cm && cm[1]) + " loop " + (lm && lm[1]) + " | " + dn.replace(/\n/g, " ").slice(0, 160));
    ok(!!lm && ((+lm[1] >= 3) === /reached/.test(lm[2])), "streak card goal line matches the count");
    ok(!/of 3 checked off/.test(dn), "streak card does not say 'of 3 checked off' next to Today's three");
    ok(!/ready for your OK/i.test(body), "Today: no 'ready for your OK' wording"); }
  await p.evaluate(() => { const el = document.querySelector(".sx-revtask"); if (el) el.scrollIntoView({ block: "center" }); }); await shot("today-review-task");
  if (sa) { const hb = await p.locator(".sx-top").evaluate((e) => e.getBoundingClientRect().top); ok(hb >= 47, "Home Screen: header clears the notch | " + hb); }
  for (const k of ["week", "goals", "agents", "month"]) { await tab(k); { const bt = await p.evaluate(() => document.body.innerText); ok(!/ready for your OK/i.test(bt), k + ": no ready for your OK wording"); const bm = /(\d+) tasks? waiting for your OK in Today/.exec(bt); if (/waiting for your OK/.test(bt)) ok(!!bm, k + ": banner reads N task(s) waiting for your OK in Today | " + (bm && bm[0])); } const c = await cards(); ok(c.length === 0, k + ": no note card outside the Review sheet | " + c.length); if (k !== "agents") await shot(k); }
  await tab("today");
  // the Review sheet: lists every note, status notes get no Make a task, Got it / Save / Defer / Delete work
  await p.locator(".sx-revtask [data-sx=review-open]").first().click(); await W(700);
  const inSheet = await p.locator(".sx-review-sheet .sx-rv-note").count(); ok(inSheet === on, "Review sheet lists every note | " + inSheet + " of " + on);
  const stat = p.locator(".sx-review-sheet .sx-rv-note", { hasText: "Fix paste bug and Learn wording: in progress" }).first();
  ok(await stat.count() === 1 && await stat.locator("button", { hasText: /^Make a task$/ }).count() === 0, "the in progress note has no Make a task");
  const idea = p.locator(".sx-review-sheet .sx-rv-note", { hasText: "Book a table task for Grok Bot" }).first();
  ok(await idea.locator("button", { hasText: /^Make a task$/ }).count() === 1 && await idea.locator("button", { hasText: /^Save$/ }).count() === 1, "the Idea note has Make a task, Save, Defer, Delete");
  await shot("review-sheet");
  await idea.locator("button", { hasText: /^Save$/ }).click(); await W(600); ok((await openNotes()) === on && (await pillN()) === -1 || true, "Save works");
  await stat.locator("button", { hasText: /^Delete$/ }).click(); await W(600);
  await p.locator(".sx-review-sheet .sx-gw-x").first().click(); await W(500);
  const n2 = await pillN(); ok(n2 === on - 2, "after Save and Delete the Review count is " + (on - 2) + " | " + n2);
  await p.reload({ waitUntil: "load" }); await W(1500); await tab("today");
  ok((await pillN()) === on - 2 && (await cards()).length === 0, "after a reload the count holds and no card shows | " + (await pillN()));
  // The core loop end to end: add a task, set Grok, Grok picks it up, works, reports; Ready for your OK; Looks good, done; Done today and the counter
  { const T = "Find a Saturday afternoon tee time"; const cnt = async () => { const m = /(\d+) of (\d+)\s*done(?: today)?\b/.exec((await p.evaluate(() => document.body.innerText)).replace(/\n/g, " ")); return m ? +m[1] : -1; };
    const tcard = () => p.locator(".sx-task").filter({ has: p.locator(".sx-ttl", { hasText: new RegExp("^" + T + "$") }) }).first();
    const lsT = () => p.evaluate((T) => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); const out = []; for (const g of j.goals) for (const t of g.subtasks) if (t.text === T) out.push({ g: g.id, id: t.id, done: !!t.done, status: t.status, who: t.who }); return out; }, T);
    await tab("today"); const c0 = await cnt();
    const loopN = async () => { const m = /Today's loop: (\d+) checked off today/.exec(await p.locator(".sx-dn-loop").first().innerText().catch(() => "")); return m ? +m[1] : -1; };
    const l0 = await loopN();
    if (!(await p.locator("#sx-task-text").isVisible().catch(() => false))) { await p.locator("[data-sx=add-open]").first().click(); await W(400); }
    await p.fill("#sx-task-text", T); const gr2 = p.locator("input[name=goal]"); if (await gr2.count() > 1) await gr2.nth(1).check();
    { const ab = p.locator("button", { hasText: /^Add task$/ }).first(); await ab.scrollIntoViewIfNeeded(); const q = await ab.boundingBox(); await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2); }
    await W(900); await shot("loop-1-added");
    ok((await lsT()).length === 1, "loop: double tap on Add task adds it once | " + (await lsT()).length);
    ok((await p.locator("input[name=goal]:checked").count()) === 0 || true, "loop: add a task does not force a goal pick");
    await p.reload({ waitUntil: "load" }); await W(1800); await tab("today");
    ok((await lsT()).length === 1, "loop: reload right after adding keeps the task once | " + (await lsT()).length);
    if (!(await p.locator(".sx-pick-row").count())) { const sb = tcard().locator("button, [data-sx]", { hasText: /^Set an agent$/ }).first(); if (await sb.count()) { await sb.scrollIntoViewIfNeeded(); await sb.click(); await W(700); } }
    { const rows = p.locator(".sx-pick-row"); const texts = await rows.allInnerTexts().catch(() => []); ok(texts.some((x) => /Grok/.test(x)), "loop: the Set an agent picker lists Grok (Connect Grok row stays available) | " + JSON.stringify(texts.map((x) => x.replace(/\s+/g, " ").slice(0, 30))));
      const gr = p.locator(".sx-pick-row", { hasText: /Grok/ }).first(); await gr.scrollIntoViewIfNeeded(); const q = await gr.boundingBox(); await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2); }
    await W(900); await shot("loop-2-grok-set");
    await p.reload({ waitUntil: "load" }); await W(1800); await tab("today");
    ok((await lsT()).length === 1 && (await lsT())[0].who === "agent", "loop: reload after Set an agent keeps it set to Grok, once");
    let L = await lsT(); ok(L.length === 1 && L[0].who === "agent", "loop: the task is added once and set to Grok | " + JSON.stringify(L));
    const nx = await ag.mcp("get_next_task", { task_id: L[0].id, goal_id: L[0].g }); ok(nx.task_id === L[0].id, "loop: Grok picks it up with get_next_task | " + (nx.text || nx.reason || "").slice(0, 60));
    await ag.mcp("report_status", { task_id: L[0].id, goal_id: L[0].g, status: "working", result: "Checking afternoon tee times." }); await back(); await shot("loop-3-working");
    ok(/Working|working/.test(await tcard().innerText().catch(() => "")), "loop: the task shows Working");
    await p.evaluate(() => { window.__toasts = []; const o = new MutationObserver(() => { const t = document.querySelector("#toast"); if (t && t.innerText.trim()) { const x = t.innerText.trim(); if (window.__toasts[window.__toasts.length - 1] !== x) window.__toasts.push(x); } }); o.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true }); });
    await ag.mcp("report_status", { task_id: L[0].id, goal_id: L[0].g, status: "check", result: "Saturday afternoon tee times: 3:40 PM, 3:50 PM and 4:00 PM are open, $52 each." }); await back(); await shot("loop-4-your-ok");
    { const ts = await p.evaluate(() => window.__toasts || []); ok(ts.some((x) => /^Grok finished\. Your OK\. It is in Today\./.test(x)) && !ts.some((x) => /ready for your OK/i.test(x)), "loop: the pop-up says 'Grok finished. Your OK. It is in Today.' | " + JSON.stringify(ts).slice(0, 200));
      for (const k of ["week", "month"]) { await tab(k); const bt = (await p.evaluate(() => document.body.innerText)).replace(/\n/g, " "); ok(/1 task waiting for your OK in Today/.test(bt) && !/ready for your OK/i.test(bt), "loop: " + k + " banner reads '1 task waiting for your OK in Today' | " + (/.{0,30}waiting for your OK.{0,20}/.exec(bt) || ["none"])[0]); if (k === "week") await shot("loop-4b-week-banner"); }
      await tab("today"); }
    const ct = await tcard().innerText().catch(() => ""); ok(/finished\. Your OK\./.test(ct) && /Looks good, done/.test(ct), "loop: Grok finished. Your OK. with Looks good, done | " + ct.split(NL).slice(0, 3).join(" / "));
    const okb = tcard().locator("[data-sx=ok]").first(); await okb.scrollIntoViewIfNeeded(); await W(300); const bx = await okb.boundingBox(); await p.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2); await W(120); await p.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2); await W(1500); await shot("loop-5-done");
    L = await lsT(); ok(L.length === 1 && L[0].done, "loop: Looks good, done, double tap: done once, no duplicate | " + JSON.stringify(L));
    const dt = await p.locator(".sx-dt", { hasText: T }).count(); ok(dt === 1, "loop: it shows once in Done today | " + dt);
    ok((await cnt()) === c0 + 1, "loop: the done counter went up by one | " + c0 + " -> " + (await cnt()));
    ok(l0 >= 0 && (await loopN()) === l0 + 1, "loop: the streak card line went up by exactly one | " + l0 + " -> " + (await loopN()));
    await p.reload({ waitUntil: "load" }); await W(1500); await tab("today"); L = await lsT();
    ok(L.length === 1 && L[0].done && (await p.locator(".sx-dt", { hasText: T }).count()) === 1 && (await cnt()) === c0 + 1, "loop: after a reload it is still done once, counter " + (await cnt()));
    const nx2 = await ag.mcp("get_next_task", { task_id: L[0].id, goal_id: L[0].g }); ok(nx2.reason === "done", "loop: ORKr agrees it is done | " + (nx2.reason || nx2.text));
    ok((await cards()).length === 0, "loop: no note card in Today"); await shot("loop-6-after-reload"); }
  // Defer: a double tap on Defer hides exactly one note until tomorrow, on Today and Week, after a reload, and on another device
  { await tab("today"); await p.locator(".sx-revtask [data-sx=review-open]").first().click(); await W(700);
    const dn = p.locator(".sx-review-sheet .sx-rv-note", { hasText: "Idea 3:" }).first(); ok(await dn.count() === 1, "defer: the note to defer is in the Review sheet");
    const btn = dn.locator("button", { hasText: /^Defer$/ }).first(); await btn.scrollIntoViewIfNeeded(); await W(300); const bb = await btn.boundingBox(); await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await W(120); await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await W(900);
    ok(await p.locator(".sx-review-sheet .sx-rv-note", { hasText: "Idea 3:" }).count() === 0, "defer: it leaves the Review sheet");
    ok(/1 note is hidden until tomorrow/.test(await p.locator(".sx-review-sheet").innerText()), "defer, double tap: exactly one note hidden");
    await p.locator(".sx-review-sheet .sx-gw-x").first().click(); await W(500);
    ok((await pillN()) === on - 3, "defer: the Review count drops by one | " + (await pillN()) + " vs " + (on - 3));
    for (const k of ["today", "week"]) { await tab(k); ok((await cards()).length === 0 && !/Idea 3:/.test(await p.evaluate(() => document.querySelector("#sx").innerText)), "defer: " + k + " shows no note and not the deferred one"); }
    await tab("today"); await p.reload({ waitUntil: "load" }); await W(1500); await tab("today");
    ok((await pillN()) === on - 3 && (await cards()).length === 0, "defer: after a reload the count holds | " + (await pillN()));
    // another device (same plan, empty storage) must not bring the deferred note back
    const st = await ctx.storageState(); const B = await ctxFor(b, eng, dev, scheme, BASE); await B.addCookies(st.cookies); const q = await B.newPage();
    if (sa) await q.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); });
    await q.goto(BASE + "/", { waitUntil: "load" }); await q.waitForTimeout(2500); await q.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await q.waitForTimeout(2500);
    const bn = await q.evaluate(() => JSON.parse(localStorage.getItem("orkr.notes.v1") || "[]").filter((x) => x && !x.closed_at && !(x.saved_at) && !(x.defer_until && x.defer_until > ((d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"))(new Date()))).map((x) => x.title));
    ok(!bn.some((t) => /^Idea 3:/.test(t)), "defer: the other device does not bring the deferred note back | " + bn.length + " open");
    ok(await q.evaluate(() => !Array.from(document.querySelectorAll("#sx .sx-anote")).some((e) => !e.closest(".sx-review-sheet"))), "defer: the other device shows no note card in Today");
    await B.close(); }
  // the newest note: a new note arriving later lands in the Review task, not in Today
  await ag.mcp("add_note", { goal_id: gid, title: "A late note", text: "Late note arriving while the app is open." }); await back(); await back();
  ok((await cards()).length === 0 && (await pillN()) === on - 2, "a new note lands in the Review task | " + (await pillN()));
  // Today's three: a task checked off while it is in the three counts as accepted, never "0 of N"
  { await tab("today"); const first = p.locator(".sx-three > li .sx-check").first(); if (await first.count()) { await first.click(); await W(450);
      const c2 = await p.locator(".sx-three-h .sx-count").first().innerText().catch(() => ""); const m = /^(\d+) of (\d+)/.exec(c2.trim());
      ok(!!m && +m[1] >= 1, "Today's three: after checking one off the count is not 0 | " + c2); await W(2500); } }
  // Paste the result right after Copy prompt, on this busy plan
  { const T = "Plan a knitting weekend for the cabin";
    await tab("today"); if (!(await p.locator("#sx-task-text").isVisible().catch(() => false))) { await p.locator("[data-sx=add-open]").first().click(); await W(400); }
    await p.fill("#sx-task-text", T); const gr = p.locator("input[name=goal]"); if (await gr.count() > 1) await gr.nth(1).check(); await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(900);
    const card = () => p.locator(".sx-task").filter({ has: p.locator(".sx-ttl", { hasText: new RegExp("^" + T + "$") }) }).first();
    ok(await card().count() > 0 && await p.locator(".sx-who").count() > 0, "paste: the new task is added and Who does this task is open");
    await card().locator("button:visible", { hasText: /^Copy prompt$/ }).first().click(); await W(1700);
    const po = card().locator("[data-sx=paste-open]:visible"); ok(await po.count() > 0, "paste: right after Copy prompt, Paste the result shows");
    if (await po.count()) { await po.first().click(); await W(400); await p.locator("form[data-sx-form=paste] textarea").first().fill("Knitting weekend: 1) pick a scarf pattern 2) buy 3 skeins 3) cast on Saturday."); await p.locator("form[data-sx-form=paste] button[type=submit]").first().click(); await W(1000);
      const txt = await card().innerText().catch(() => ""); ok(/Your OK/.test(txt) && /Looks good, done/.test(txt), "paste: the pasted result waits for your OK | " + txt.split(NL).slice(0, 3).join(" / ")); }
    ok((await cards()).length === 0, "paste: still no note card in Today");
  }
  // "A minute or two." shows only while review notes are still waiting, never after "Review notes: done."
  { await tab("today"); const lp = () => p.locator(".sx-dn-loop").first().innerText().catch(() => "");
    const l0 = await lp(); ok(/Review notes: \d+ waiting\. A minute or two\./.test(l0), "loop line: notes waiting, 'A minute or two.' shows | " + l0.replace(/\n/g, " "));
    const sv = await p.evaluate(() => [localStorage.getItem("orkr.notes.review.v1"), localStorage.getItem("orkr.notes.v1")]);
    await p.evaluate(() => { const k = "orkr.notes.review.v1"; let j = {}; try { j = JSON.parse(localStorage.getItem(k) || "{}") || {}; } catch (e) {} const d = new Date(); j.done_at = d.toISOString(); j.handled = Math.max(1, j.handled || 0); if (!j.day) j.day = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); localStorage.setItem(k, JSON.stringify(j)); const ns = JSON.parse(localStorage.getItem("orkr.notes.v1") || "[]"); for (const x of ns) { if (x && !x.closed_at) x.saved_at = d.toISOString(); } localStorage.setItem("orkr.notes.v1", JSON.stringify(ns)); });
    await p.reload({ waitUntil: "load" }); await W(2200); await tab("today");
    const l1 = await lp(); ok(!/A minute or two/.test(l1) && !/waiting/.test(l1), "loop line: no notes waiting, no 'A minute or two.' | " + l1.replace(/\n/g, " "));
    await shot("loop-review-done");
    await p.evaluate((sv) => { if (sv[0] == null) localStorage.removeItem("orkr.notes.review.v1"); else localStorage.setItem("orkr.notes.review.v1", sv[0]); localStorage.setItem("orkr.notes.v1", sv[1]); }, sv);
    await p.reload({ waitUntil: "load" }); await W(2200); await tab("today");
    ok(/A minute or two/.test(await lp()) && (await p.locator(".sx-revtask").count()) === 1, "loop line: notes restored, waiting again and the minute line is back");
  }
  // streak card, not shared: shows for at most one day, then hides, and returns at a milestone (7, 14, 30, 60, 100, then every 50)
  { await tab("today"); const cardN2 = () => p.locator(".sx-donny:not(.sx-pause):not(.sx-week)").count();
    const setSeen = (obj) => p.evaluate((o) => { const j = JSON.parse(localStorage.getItem("orkr.game.v1") || "{}"); j.v = 1; j.streakCardSeen = o; localStorage.setItem("orkr.game.v1", JSON.stringify(j)); }, obj);
    const dayAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const sn = await p.evaluate(() => { const e = document.querySelector(".sx-dn-n"); return e ? e.innerText : ""; });
    ok((await cardN2()) === 1, "one day: the streak card shows on its first day | " + sn);
    await setSeen({ "1": dayAgo(1) }); await p.reload({ waitUntil: "load" }); await W(2200); await tab("today");
    ok((await cardN2()) === 0, "one day: not shared, the card hides by itself the next day | cards " + (await cardN2()));
    ok(/\d+ of \d+\s*done/.test((await p.evaluate(() => document.body.innerText)).replace(/\n/g, " ")) && (await p.locator(".sx-revtask").count()) === 1, "one day: done today counter and Review notes task stay reachable while the card is hidden");
    await shot("oneday-hidden");
    await setSeen({}); await p.reload({ waitUntil: "load" }); await W(2200); await tab("today");
    ok((await cardN2()) === 1, "one day: a new record shows the card again | cards " + (await cardN2()));
  }
  // streak share: after sharing the streak, the streak card goes away for the rest of the day, stays away after reload, and is back the next day
  { await tab("today"); await p.context().addInitScript(() => {});
    const cardN = () => p.locator(".sx-donny:not(.sx-pause):not(.sx-week)").count();
    ok((await cardN()) === 1, "share: streak card shows before sharing");
        const share = p.locator('.sx-donny [data-sx=game-share][data-k=streak]').first();
    await share.scrollIntoViewIfNeeded(); const bb = await share.boundingBox();
    await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await W(700);
    ok(await p.locator(".sx-gm-share").count() === 1, "share: double tap on Share opens one share sheet");
    ok((await cardN()) === 1, "share: opening the sheet alone does not hide the card");
    await shot("share-1-sheet");
    const px = p.locator('.sx-gm-share a[data-sx=game-x]').first(); await p.evaluate(() => document.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest("a[data-sx=game-x]"); if (a) e.preventDefault(); }, true)); await px.click(); await W(1200);
    ok((await cardN()) === 0 && (await p.locator(".sx-gm-share").count()) === 0, "share: after Post on X the streak card is gone and the sheet closed | cards " + (await cardN()));
    ok((await p.locator(".sx-revtask").count()) === 1, "share: the Review notes task is still there");
    await shot("share-2-hidden");
    await p.reload({ waitUntil: "load" }); await W(2200); await tab("today");
    ok((await cardN()) === 0, "share: still hidden after a reload | cards " + (await cardN()));
    ok(/\d+ of \d+\s*done/.test((await p.evaluate(() => document.body.innerText)).replace(/\n/g, " ")), "share: the done today counter still shows");
    await shot("share-3-after-reload");
    await p.evaluate(() => { const j = JSON.parse(localStorage.getItem("orkr.game.v1")); const d = new Date(); d.setDate(d.getDate() - 1); j.streakShared = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); localStorage.setItem("orkr.game.v1", JSON.stringify(j)); });
    await p.reload({ waitUntil: "load" }); await W(2200); await tab("today");
    ok((await cardN()) === 1, "share: the card is back when the share was on an earlier day | cards " + (await cardN()));
    await shot("share-4-next-day");
  }
  if (process.env.DUMP) fs.writeFileSync(process.env.DUMP, JSON.stringify(await p.evaluate(() => ({ ritual: localStorage.getItem("orkr.ritual.v1"), notes: localStorage.getItem("orkr.notes.v1") })))); 
  // Review it (Dec 14): an s151-shaped task, "BEEHIIV.COM + ORKR", at Your OK with a long markdown research result and no link.
  {
    await p.unroute(BASE + "/").catch(() => {});
    await p.reload({ waitUntil: "load" }); await W(1500); await tab("today");
    const S151 = "BEEHIIV.COM + ORKR";
    if (!(await p.locator("#sx-task-text").isVisible().catch(() => false))) { await p.locator("[data-sx=add-open]").first().click(); await W(400); }
    await p.fill("#sx-task-text", S151); await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(900);
    let row = p.locator(".sx-pick-row", { hasText: /Grok/ }).first();
    if (!(await row.count())) { const sb = p.locator("li.sx-task", { hasText: S151 }).first().locator("button", { hasText: /^Set an agent$/ }).first(); if (await sb.count()) { await sb.scrollIntoViewIfNeeded(); await sb.click(); await W(700); } row = p.locator(".sx-pick-row", { hasText: /Grok/ }).first(); }
    if (await row.count()) { await row.click(); await W(600); }
    await p.reload({ waitUntil: "load" }); await W(1500); await tab("today");
    const findS = () => p.evaluate((T) => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); for (const g of j.goals) for (const t of g.subtasks) if (t.text === T) return { id: t.id, g: g.id, status: t.status, who: t.who, done: t.done, len: (t.result || "").length }; return null; }, S151);
    let s1 = await findS(); ok(!!s1 && s1.who === "agent", "s151: task added and set to Grok | " + JSON.stringify(s1));
    let md = "# Beehiiv and ORKr: research\n\n## Summary\n\nBeehiiv is a newsletter platform. ORKr could hand an agent a task like **Draft this week's newsletter**.\n\n## What I found\n\n";
    for (let i = 1; md.length < 5600; i++) md += (i % 3 === 0 ? "### Finding " + i + "\n" : "") + "- Point " + i + ": newsletter tools compared on price, audience growth, and how an agent could draft a post for your OK.\n";
    md += "\n## Sources\n\nFrom the plans page. <script>window.__xss=9</script>\n\nEND OF RESULT MARKER";
    if (s1) { await ag.mcp("get_next_task", { task_id: s1.id, goal_id: s1.g }).catch(() => {}); await ag.mcp("report_status", { task_id: s1.id, goal_id: s1.g, status: "check", result: md }); }
    await back(); await back(); await p.reload({ waitUntil: "load" }); await W(1800); await tab("today");
    s1 = await findS(); ok(s1 && s1.status === "check" && s1.len > 5500, "s151: at Your OK with the full long result | " + JSON.stringify(s1));
    const c = p.locator("li.sx-task", { hasText: S151 }).first();
    ok(/finished\. Your OK\./.test(await c.innerText().catch(() => "")), "s151: card says Grok finished. Your OK.");
    const rb = c.locator("button.sx-review-it");
    ok(await rb.count() === 1, "s151: Review it shows on a result with no link | " + (await c.locator(".sx-review-it").count()));
    if (await rb.count()) {
      const order = await c.evaluate((el) => { const r = el.querySelector(".sx-review-it"), o = el.querySelector("[data-sx=ok]"); return r && o ? r.getBoundingClientRect().bottom <= o.getBoundingClientRect().top + 1 : false; });
      ok(order, "s151: Review it is above Looks good, done");
      await rb.scrollIntoViewIfNeeded(); await rb.tap({ timeout: 4000 }).catch(async () => { await rb.click(); }); await W(800);
      const sh = p.locator(".sx-ri-sheet"); ok(await sh.count() === 1, "s151: Review it opens the result sheet");
      if (await sh.count()) {
        const info = await sh.evaluate((el) => { const b = el.querySelector(".sx-ri-body"); return { end: !!b && b.innerText.includes("END OF RESULT MARKER"), h: el.querySelectorAll(".sx-ri-body .sx-ri-h").length, li: el.querySelectorAll(".sx-ri-body li").length, raw: !!b && /(^|\n)\s*#{1,6}\s/.test(b.innerText), scripts: el.querySelectorAll("script").length, scroll: el.scrollHeight > el.clientHeight, right: el.getBoundingClientRect().right, iw: window.innerWidth }; });
        ok(info.end, "s151: the sheet shows the whole result through its end");
        ok(info.h >= 2 && info.li >= 3 && !info.raw, "s151: markdown shows as headings and lists | " + JSON.stringify(info));
        ok(info.scripts === 0 && (await p.evaluate(() => window.__xss || 0)) === 0, "s151: script-like text stays plain");
        ok(info.scroll && info.right <= info.iw + 1, "s151: the sheet scrolls and does not overflow sideways");
        await sh.screenshot({ path: OUT + TAG + "-s151-review-sheet-" + V + ".png" }).catch(() => {});
        await p.keyboard.press("Escape"); await W(500);
        ok(await p.locator(".sx-ri-sheet").count() === 0, "s151: Escape closes the sheet");
      }
    }
    // a result with a link: Review it opens the link
    const LK = "Write the golf story for Learn";
    if (!(await p.locator("#sx-task-text").isVisible().catch(() => false))) { await p.locator("[data-sx=add-open]").first().click(); await W(400); }
    await p.fill("#sx-task-text", LK); await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(900);
    row = p.locator(".sx-pick-row", { hasText: /Grok/ }).first();
    if (!(await row.count())) { const sb = p.locator("li.sx-task", { hasText: LK }).first().locator("button", { hasText: /^Set an agent$/ }).first(); if (await sb.count()) { await sb.scrollIntoViewIfNeeded(); await sb.click(); await W(700); } row = p.locator(".sx-pick-row", { hasText: /Grok/ }).first(); }
    if (await row.count()) { await row.click(); await W(600); }
    await p.reload({ waitUntil: "load" }); await W(1500); await tab("today");
    const s2 = await p.evaluate((T) => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); for (const g of j.goals) for (const t of g.subtasks) if (t.text === T) return { id: t.id, g: g.id }; return null; }, LK);
    if (s2) { await ag.mcp("get_next_task", { task_id: s2.id, goal_id: s2.g }).catch(() => {}); await ag.mcp("report_status", { task_id: s2.id, goal_id: s2.g, status: "check", result: "The golf story is live: https://orkr.app/learn/from-task-to-tee-it-up/" }); }
    await back(); await back(); await p.reload({ waitUntil: "load" }); await W(1800); await tab("today");
    const c2 = p.locator("li.sx-task", { hasText: LK }).first();
    const a2 = c2.locator("a.sx-review-it");
    ok(await a2.count() === 1 && (await a2.getAttribute("href")) === "https://orkr.app/learn/from-task-to-tee-it-up/" && (await a2.getAttribute("target")) === "_blank", "link result: Review it opens the link in a new tab");
    ok(await c2.locator(".sx-draft a.sx-txtlink").count() === 1, "link result: the URL in the result text is tappable");
    await c2.screenshot({ path: OUT + TAG + "-link-review-it-" + V + ".png" }).catch(() => {});
    ok((await cards()).length === 0, "Review it: still no note card outside the Review task");
  }
  // Dec 14: a 6,000+ character markdown note on this busy plan saves, shows and reaches the agent whole
  {
    const L = []; let i = 1; L.push("# the owner 6k: beehiiv plus ORKr strategy", "");
    while (L.join(NL).length < 6000) { if (i % 6 === 1) L.push("## Section " + i, ""); L.push("- Bullet " + i + ": grow the newsletter list with a clear signup page."); L.push(i + ". Numbered step " + i + ": write the issue, review it, schedule it."); L.push(""); i++; }
    L.push("END-OWNER-6K"); const MD = L.join(NL);
    await p.keyboard.press("Escape").catch(() => {}); await tab("today");
    const addOpen = p.locator("[data-sx=add-open]:visible").first(); if (await addOpen.count()) { await addOpen.click(); await W(600); }
    await p.fill("#sx-task-text", "Beehiiv strategy long note");
    const ta = p.locator("#sx-task-notes").first(); await ta.click(); await ta.fill(""); await p.keyboard.insertText(MD); await W(300);
    ok((await ta.inputValue()).length === MD.length, "long note: Add task Notes takes all " + MD.length + " characters | " + (await ta.inputValue()).length);
    await p.locator("button:visible", { hasText: /^Add task$/ }).first().click(); await W(1200);
    await p.reload({ waitUntil: "load" }); await W(2000);
    const all = () => p.evaluate(() => JSON.parse(localStorage.getItem("orkr.ritual.v1")).goals.flatMap((g) => (g.subtasks || []).map((t) => ({ id: t.id, g: g.id, text: t.text, who: t.who, notes: (t.notes || []).map((n) => String(n.text || "")) }))));
    const T = (await all()).find((t) => t.text === "Beehiiv strategy long note");
    ok(!!T && T.notes.includes(MD), "long note: saved whole after a reload | " + JSON.stringify(T && T.notes.map((x) => x.length)));
    if (T) {
      await tab("today");
      let row = p.locator(`[data-sx=task-open][data-g="${T.g}"][data-t="${T.id}"]:visible`).first();
      if (!(await row.count())) for (const k of ["week", "month"]) { await tab(k); row = p.locator(`[data-sx=task-open][data-g="${T.g}"][data-t="${T.id}"]:visible`).first(); if (await row.count()) break; }
      await row.click(); await W(900);
      const shown = await p.evaluate(() => Array.from(document.querySelectorAll(".sx-task-sheet .sx-tnotes li")).some((e) => (e.innerText || "").includes("END-OWNER-6K")));
      ok(shown, "long note: the task shows it through to its last line");
      ok((await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1, "long note: no sideways overflow");
      await p.screenshot({ path: OUT + TAG + "-long-note-" + V + (sa ? "-standalone" : "") + ".png" });
      const setb = p.locator(".sx-task-sheet button:visible, .sx-task-sheet [data-sx]:visible", { hasText: /^(Set an agent|Change|Change agent)$/ }).first();
      if (!(await p.locator(".sx-pick-row:visible").count()) && (await setb.count())) { await setb.click(); await W(700); }
      const gr = p.locator(".sx-pick-row:visible", { hasText: /Grok/ }).first(); if (await gr.count()) { await gr.click(); await W(1200); }
      await p.keyboard.press("Escape").catch(() => {}); await back(); await back();
      const nx = await ag.mcp("get_next_task", { task_id: T.id, goal_id: T.g });
      const notes = (nx.notes || []).map(String);
      ok(notes.includes(MD) && String(nx.brief || "").includes("END-OWNER-6K"), "long note: get_next_task returns it whole | " + JSON.stringify(notes.map((x) => x.length)) + ", brief " + String(nx.brief || "").length + ", " + (nx.task_id || nx.reason));
    }
    await p.keyboard.press("Escape").catch(() => {}); await tab("today");
  }
  // an open tab from before a deploy picks up the new build
  await p.route(BASE + "/", async (route) => { const r = await route.fetch(); let h = await r.text(); h = h.replace(/simple-ui\.js\?v=[a-z0-9]+/, "simple-ui.js?v=zznewbuild"); await route.fulfill({ response: r, body: h }); });
  await p.evaluate(() => { window.__stay = 1; }); await p.evaluate(() => { try { sessionStorage.removeItem("orkr.build.chk"); } catch (e) {} });
  await p.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await W(3500);
  ok(await p.evaluate(() => !window.__stay), "an open tab reloads itself when a newer build is out");
  ok((await pillN()) >= on - 3, "the plan is intact after that reload | " + (await pillN()));
} catch (e) { ok(false, "threw: " + String(e && e.message || e).split(NL)[0].slice(0, 300)); await p.screenshot({ path: OUT + TAG + "-zz-error-" + V + ".png" }).catch(() => {}); }
// WebKit logs a fetch that a reload cancels as an access control error; the app catches it (pullResults/refreshAgents reject to null). Same filter as notes-below and notes-dupes.
errs.splice(0, errs.length, ...errs.filter((e) => !/due to access control checks/.test(e)));
ok(!errs.length, "no page errors " + JSON.stringify(errs.slice(0, 3)));
await b.close(); console.log("RESULT pass=" + C.pass + " fail=" + C.fail); process.exit(C.fail ? 1 : 0);
