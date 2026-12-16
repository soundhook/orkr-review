// Live screenshots after the MCP links deploy. Fresh anonymous browser context only (never the owner's plan). Few page loads.
import fs from "node:fs";
import { launch, ctxFor } from "./cards/brief-lib.mjs";
import { seedPlanInPage } from "./fixtures/busy-shape.mjs";
const BASE = "https://orkr.app";
const OUT = "/workspace/orkr-review/next-push-1214-mcp-links/screenshots/for-owner/";
const RES = "How Beehiiv + ORKr fit, and what to do:\n\n1) Beehiiv has an official MCP: https://mcp.beehiiv.com/mcp. You sign in with your beehiiv account; it's on every plan (help page: https://www.beehiiv.com/support/article/39255979546263-getting-started-with-the-beehiiv-mcp). You can also use the older address https://mcp.beehiiv.com/sse/ or (https://orkr.app/mcp).\n\n2) ORKr can read subscriber counts and posts once it is connected, so a weekly numbers task can report back to you here.\n\n3) Next step: add the connector in your agent, then set a weekly task for it. Details at https://orkr.app/builders.";
const b = await launch("webkit"); const ctx = await ctxFor(b, "webkit", "phone", "dark", BASE);
const p = await ctx.newPage(); p.setDefaultTimeout(15000);
await p.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} } : mm(q)); });
const W = (ms) => p.waitForTimeout(ms);
let reqs = 0; p.on("request", (r) => { if (r.url().startsWith(BASE)) reqs++; });
try {
  await p.goto(BASE + "/", { waitUntil: "load" }); await W(1200);
  await p.fill("#sx-goal-text", "ORKestrate"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(500);
  await p.fill("#sx-task-text", "Find 3 bounce houses under $300"); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(900);
  await p.evaluate(seedPlanInPage);
  await p.evaluate((res) => { const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); const g = j.goals[0];
    g.subtasks.push({ id: "fxmcp", text: "Look into enterprise marketplaces", who: "agent", type: "agent", agent_id: "grok", status: "check", done: false, done_at: null, rounds: [], notes: [{ by: "You", text: "Are there any marketplaces that would be a good place for ORKr to be found?" }], priority: "med", bucket: "today", created_at: new Date().toISOString(), offer_set: true, result: res });
    localStorage.setItem("orkr.ritual.v1", JSON.stringify(j)); }, RES);
  await p.reload({ waitUntil: "load" }); await W(2200);
  const pb = p.locator("[data-sx=nav][data-k=plan]:visible").filter({ has: p.locator(".sx-badge") }).first();
  console.log("badge count " + (await pb.count()) + " badge " + (await pb.locator(".sx-badge").innerText().catch(() => "")));
  if (await pb.count()) { await pb.click(); await W(2200); }
  const sc = await p.evaluate(() => ({ bodyTop: document.body.scrollTop, htmlTop: document.documentElement.scrollTop, winY: scrollY }));
  console.log("SCROLL " + JSON.stringify(sc));
  await p.screenshot({ path: OUT + "live-tabbar-after-badge-tap-webkit-phone-dark-standalone.png" });
  const card = p.locator(".sx-task", { hasText: "Look into enterprise marketplaces" }).first();
  console.log("card " + (await card.count()));
  const info = await card.evaluate((c) => { const dr = c.querySelector(".sx-draft"); return { links: Array.from(dr.querySelectorAll("a")).map((a) => a.getAttribute("href")), mcp: Array.from(dr.querySelectorAll(".sx-mcp")).map((s) => s.querySelector("code").textContent + " | " + (s.querySelector("button") || {}).textContent) }; });
  console.log("INFO " + JSON.stringify(info));
  await card.scrollIntoViewIfNeeded(); await W(400);
  await p.screenshot({ path: OUT + "live-task-mcp-code-copy-webkit-phone-dark-standalone.png" });
  const sa = card.locator("[data-sx=expand]").first(); if (await sa.count()) { await sa.click(); await W(500); }
  await card.scrollIntoViewIfNeeded(); await W(300);
  await p.screenshot({ path: OUT + "live-task-show-all-webkit-phone-dark-standalone.png" });
  console.log("requests " + reqs);
} catch (e) { console.log("ERR " + e.message.slice(0, 300)); await p.screenshot({ path: OUT + "live-error-webkit-phone-dark-standalone.png" }).catch(() => {}); }
await b.close();
