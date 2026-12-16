import { launch, ctxFor, watch, connectAgent } from "./brief-lib.mjs";
const BASE = "http://127.0.0.1:21914"; const MODE = process.argv[2] || "one-then-all";
const b = await launch("chromium"); const ctx = await ctxFor(b, "chromium", "phone", "light", BASE); const p = await ctx.newPage(); const errs = watch(p); p.setDefaultTimeout(8000);
const W = (ms) => p.waitForTimeout(ms); const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(1600); };
const tab = async (n) => { await p.locator("[role=tab]", { hasText: new RegExp("^" + n + "$") }).first().click(); await W(600); };
await p.goto(`${BASE}/?template=learn-something`, { waitUntil: "load" }); await W(1200);
await p.fill("#sx-lt-topic", "sketch people"); await p.locator("[data-sx=learn-add]").click(); await W(1500);
await p.locator("button:visible", { hasText: /^Set an agent$/ }).first().click(); await W(600); await p.locator("button:visible", { hasText: /^Connect Grok$/ }).first().click(); await W(1200);
const ag = await connectAgent(ctx, BASE, "grok"); await back();
await p.goto(`${BASE}/?view=plan`, { waitUntil: "load" }); await W(1200); await tab("Goals");
await p.locator("button:visible", { hasText: /^Set an agent$/ }).first().click(); await W(600); await p.locator(".sx-pick-row:visible", { hasText: /Grok/ }).first().click(); await W(900);
const nx = await ag.mcp("get_next_task");
await ag.mcp("add_note", { goal_id: nx.goal_id, text: "Week 1.", tasks: ["A one", "B two", "C three", "D four", "E five"].map((t) => ({ title: t, for: "you" })) });
await ag.mcp("report_status", { task_id: nx.task_id, goal_id: nx.goal_id, status: "check", result: "Suggested 5 steps." });
await back(); await p.goto(`${BASE}/?view=plan`, { waitUntil: "load" }); await W(1200); await tab("Goals");
const subs = async () => (await p.evaluate(() => JSON.parse(localStorage.getItem("orkr.ritual.v1")))).goals.find((g) => g.learn).subtasks.map((t) => t.text + (t.done ? "(done)" : ""));
if (MODE === "skip-reload") { await p.locator("[data-sx=learn-step-skip]").first().click(); await W(1500); console.log("after skip:", (await subs()).join(", "), "| all btn:", await p.locator("[data-sx=learn-steps-all]:visible").count()); await p.reload({ waitUntil: "load" }); await W(1500); await tab("Goals"); console.log("after reload, all btn:", await p.locator("[data-sx=learn-steps-all]:visible").first().innerText().catch(() => "none")); await b.close(); process.exit(0); }
if (MODE !== "all") { await p.locator("[data-sx=learn-step-add]").first().click(); await W(1200); console.log("after one:", (await subs()).join(", ")); }
if (MODE === "one-reload-all") { await p.reload({ waitUntil: "load" }); await W(1500); await tab("Goals"); console.log("after reload1:", (await subs()).join(", ")); }
if (MODE === "one-wait-all") { await W(6000); }
if (MODE === "one-skip-all") { await p.locator("[data-sx=learn-step-skip]").first().click(); await W(1200); console.log("after skip:", (await subs()).join(", ")); }
console.log("all button:", await p.locator("[data-sx=learn-steps-all]:visible").first().innerText().catch(() => "none"));
await p.locator("[data-sx=learn-steps-all]").first().click(); await W(300); console.log("toast:", await p.evaluate(() => [...document.querySelectorAll("[role=status], .sx-toast")].map(e => e.innerText).join(" | "))); await W(1500);
console.log(MODE, "after all:", (await subs()).join(", "));
await p.reload({ waitUntil: "load" }); await W(1500); console.log("after reload:", (await subs()).join(", "));
console.log("errs", errs); await b.close();
