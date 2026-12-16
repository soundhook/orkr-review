// Regression: right after Add task + Copy prompt, "Paste the result" must show (no extra tap on Set an agent). LOCAL ONLY (127.0.0.1, fake keys).
// Usage: node paste-after-copy.mjs [engine phone|desktop light|dark ...]  default: matrix chromium+webkit x phone+desktop x light+dark, two real tasks each.
import { launch, ctxFor, watch } from "./brief-lib.mjs";
const BASE = process.env.BASE || "http://127.0.0.1:8913"; if (!BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
const OUT = process.env.OUT || "../screenshots/paste-fix"; 
const TASKS = [
  { text: "Plan a knitting project", result: "Knitting plan: 1) Pick a scarf pattern. 2) Buy 3 skeins of wool. 3) Cast on this weekend." },
  { text: "Set up a Stripe test product", result: "Stripe test product steps: 1) Open the Products page in test mode. 2) Add a product named Test Plan. 3) Set a price of 9 dollars a month." },
];
const only = process.argv[2] ? [[process.argv[2], process.argv[3], process.argv[4]]] : [];
const combos = only.length ? only : ["chromium", "webkit"].flatMap((e) => ["phone", "desktop"].flatMap((d) => ["light", "dark"].map((s) => [e, d, s])));
const fs = await import("node:fs"); fs.mkdirSync(OUT, { recursive: true });
for (const [eng, dev, scheme] of combos) {
  const tag = eng + "-" + dev + "-" + scheme; const b = await launch(eng); const ctx = await ctxFor(b, eng, dev, scheme, BASE); const p = await ctx.newPage(); const errs = watch(p); p.setDefaultTimeout(8000);
  const sleep = (ms) => p.waitForTimeout(ms);
  const card = (text) => p.locator(".sx-task").filter({ has: p.locator(".sx-ttl", { hasText: new RegExp("^" + text + "$") }) }).first();
  const addTask = async (text) => { const open = p.locator('[data-sx="add-open"]'); if (!(await p.locator("#sx-task-text").isVisible().catch(() => false)) && await open.count()) { await open.first().click(); await sleep(400); }
    await p.fill("#sx-task-text", text); const gr = p.locator("input[name=goal]"); if (await gr.count() > 1) await gr.nth(1).check(); await p.locator("button", { hasText: /^Add task$/ }).first().click(); await sleep(800); };
  try {
    await p.goto(BASE + "/?view=plan", { waitUntil: "load" }); await sleep(1200);
    await p.fill("#sx-goal-text", "Get my projects moving"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await sleep(900);
    const tt = p.locator("[role=tab]", { hasText: /^Today$/ }).first(); if (await tt.count()) { await tt.click(); await sleep(400); }
    let n = 0;
    for (const T of TASKS) {
      n++; const L = tag + " / " + T.text + ": ";
      await addTask(T.text); const c = card(T.text);
      ok(await c.count() > 0, L + "task added");
      ok(await p.locator(".sx-who").count() > 0, L + "Who does this task? panel is open right after Add task (the bug case)");
      ok(await c.locator('[data-sx="paste-open"]:visible').count() === 0, L + "before Copy prompt there is no Paste the result");
      await c.locator('button:visible', { hasText: /^Copy prompt$/ }).first().click(); await sleep(1700);
      const po = card(T.text).locator('[data-sx="paste-open"]:visible');
      ok(await po.count() > 0, L + "right after Copy prompt, Paste the result shows (no Set an agent tap)");
      await p.screenshot({ path: OUT + "/" + tag + "-" + n + "-after-copy.png" });
      if (await po.count()) {
        await po.first().click(); await sleep(400);
        ok(await p.locator("form[data-sx-form=paste] textarea").count() > 0, L + "Paste form opens");
        await p.locator("form[data-sx-form=paste] textarea").first().fill(T.result);
        await p.screenshot({ path: OUT + "/" + tag + "-" + n + "-paste-form.png" });
        await p.locator("form[data-sx-form=paste] button[type=submit]").first().click(); await sleep(1000);
        const txt = await card(T.text).innerText().catch(() => "");
        ok(/Your OK/.test(txt) && /Looks good, done/.test(txt), L + "pasted result waits for your OK | " + txt.split("\n").slice(0, 4).join(" / "));
        await p.screenshot({ path: OUT + "/" + tag + "-" + n + "-saved.png" });
      }
    }
    ok(errs.length === 0, tag + ": no page errors " + errs.join(" | ")); ok(ctx.blocked.filter((u) => !/plausible\.io/.test(u)).length === 0, tag + ": no outside requests (Plausible is blocked on purpose) " + ctx.blocked.join(","));
  } catch (e) { ok(false, tag + " threw " + String(e.message).split("\n").slice(0, 4).join(" | ")); await p.screenshot({ path: OUT + "/zz-fail-" + tag + ".png" }).catch(() => {}); }
  await b.close();
}
console.log("RESULT pass=" + pass + " fail=" + fail); process.exit(fail ? 1 : 0);
