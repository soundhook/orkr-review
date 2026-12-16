import { launch, ctxFor, watch } from "../../prelaunch-1209/tests/lib.mjs";
const BASE = "http://127.0.0.1:8990";
const b = await launch("chromium"); const ctx = await ctxFor(b, "chromium", "phone", "light", BASE); const p = await ctx.newPage();
await p.goto(`${BASE}/?view=plan`, { waitUntil: "load" }); await p.waitForTimeout(1000);
await p.fill("#sx-goal-text", "Get Friday afternoons back by June"); await p.click("text=Add Task or Goal"); await p.waitForTimeout(800);
console.log("A", (await p.evaluate(() => document.body.innerText)).slice(0, 1500));
console.log("addopen count", await p.locator('[data-sx="add-open"]').count());
await p.goto(`${BASE}/?view=plan`, { waitUntil: "load" }); await p.waitForTimeout(1000);
console.log("B", (await p.evaluate(() => document.body.innerText)).slice(0, 600));
console.log("addopen count", await p.locator('[data-sx="add-open"]').count());
await p.goto(`${BASE}/?view=agents`, { waitUntil: "load" }); await p.waitForTimeout(800);
const cg = p.locator('[data-sx="grok-connect"]'); console.log("grok btns", await cg.count()); if (await cg.count()) { await cg.first().click(); await p.waitForTimeout(600); }
console.log("C", (await p.evaluate(() => document.body.innerText)).slice(0, 1500));
await p.screenshot({ path: "../screenshots/app-probe-agents.png", fullPage: true });
await b.close();
