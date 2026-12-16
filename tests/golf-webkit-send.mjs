// WebKit signed-in Send my round, local only. WebKit refuses the Secure __Host- plan cookie on http://127.0.0.1, so this runs on
// http://localhost against a no-GolfKit server, with the plan loaded from the phone's 24h copy (the same path as a dead zone). No GolfKit spend.
// Usage: node tests/golf-webkit-send.mjs <plan-json-fixture> [base]
import { webkit } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
const plan = JSON.parse(fs.readFileSync(process.argv[2], "utf8")); const BASE = process.argv[3] || "http://localhost:18979";
const OUT = "/workspace/orkr-review/next-push-1212-golf-planner/screenshots/";
const res = []; const ok = (n, c, x = "") => res.push((c ? "PASS " : "FAIL ") + n + (x ? "  " + x : ""));
const b = await webkit.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true });
await ctx.addInitScript((s) => { if (!localStorage.getItem("seeded")) { localStorage.setItem("orkr.golf.plan24h.v1:oak-creek", s); localStorage.setItem("seeded", "1"); } }, JSON.stringify({ at: Date.now(), d: plan }));
const p = await ctx.newPage(); await p.goto(BASE + "/golf/first-round/oak-creek/"); await p.waitForSelector("body[data-ready='1']", { timeout: 15000 });
ok("webkit plan from phone copy", /copy saved on this phone/.test(await p.locator("#fetched").innerText()));
await p.locator('#tracker-box button[data-f="score"][data-v="4"]').click(); await p.locator('#tracker-box button[data-f="putts"][data-v="2"]').click();
const st = await p.evaluate(async () => { const r = await fetch("/api/plan/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }); localStorage.setItem("orkr.ritual.v1", JSON.stringify({ goals: [{ id: "g-launch", text: "Launch ORKr" }, { id: "g-golf", text: "Get better at golf" }] })); return r.status; });
ok("webkit local plan started", st === 200, "cookies " + (await ctx.cookies()).map((c) => c.name).join(","));
await p.click("#tr-send"); await p.waitForSelector("#tr-goal-pick", { timeout: 10000 }).catch(() => {});
ok("webkit golf goal preselected", (await p.locator("#tr-goal-pick").inputValue().catch(() => "")) === "g-golf");
await p.click("#tr-send-go", { timeout: 10000 }).catch(() => {}); await p.waitForFunction(() => /Sent\./.test(document.getElementById("tr-send-msg").innerText), null, { timeout: 10000 }).catch(() => {});
ok("webkit send to ORKr", /Sent\./.test(await p.locator("#tr-send-msg").innerText()));
const ev = await p.evaluate(async () => (await fetch("/api/plan/results", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).json());
ok("webkit note landed on the golf goal", (ev.events || []).some((e) => e.type === "note" && e.goal_id === "g-golf"));
await p.locator("#tr-send-msg").scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + "webkit-phone-sent.png" });
await b.close(); console.log(res.join("\n"));
