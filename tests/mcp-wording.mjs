// MCP wording (Dec 13): report_status, tools/list, the server instructions and the consent page use the app's words, not "Check it". LOCAL ONLY.
import { launch, ctxFor, watch, connectAgent, mkCheck } from "./cards/brief-lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE || !BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const C = mkCheck(), ok = C.ok, OLD = /Check it\b(?!,)|Today's Work/;
const b = await launch("chromium"); const ctx = await ctxFor(b, "chromium", "phone", "light", BASE); const p = await ctx.newPage(); const errs = watch(p);
const W = (ms) => p.waitForTimeout(ms);
try {
  await p.goto(BASE + "/", { waitUntil: "load" }); await W(1000);
  await p.fill("#sx-goal-text", "Get organized"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await W(500);
  await p.fill("#sx-task-text", "Find 3 bounce houses under $200"); const r = p.locator("input[name=goal]"); if (await r.count() > 1) await r.nth(1).check();
  await p.locator("button", { hasText: /^Add task$/ }).first().click(); await W(700);
  await p.locator(".sx-pick-row", { hasText: /Grok bot/ }).first().click(); await W(500); await p.locator("button", { hasText: /^Copy and open Grok/ }).first().click(); await W(600);
  const cp = await ctx.newPage(); const reg = await (await fetch(BASE + "/oauth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_name: "ORKr", redirect_uris: ["https://grok.com/connectors/callback"], token_endpoint_auth_method: "none" }) })).json();
  await cp.goto(BASE + "/oauth/authorize?" + new URLSearchParams({ response_type: "code", client_id: reg.client_id, redirect_uri: "https://grok.com/connectors/callback", code_challenge: "x".repeat(43), code_challenge_method: "S256", state: "s", scope: "orkr.plan", resource: "https://orkr.app/mcp" }), { waitUntil: "load" });
  const ct = await cp.evaluate(() => document.body.innerText); await cp.close();
  ok(!OLD.test(ct) && /Looks good, done/.test(ct) && /Ask you a short question/.test(ct), "consent page: no Check it, says Looks good, done and lists ask_user");
  const ag = await connectAgent(ctx, BASE, "grok"); ok(ag.got, "Grok connected");
  await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(2500);
  const init = await ag.rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "grok", version: "1" } });
  const ins = JSON.stringify(init.result || init); ok(!OLD.test(ins), "server instructions: no Check it");
  const tl = await ag.rpc("tools/list", {}); const tools = (tl.result || {}).tools || [];
  ok(tools.length === 5, "five tools: " + tools.map((x) => x.name).join(","));
  const bad = tools.filter((x) => OLD.test(JSON.stringify(x))).map((x) => x.name); ok(!bad.length, "tool descriptions: no Check it " + bad.join(","));
  const rs = tools.find((x) => x.name === "report_status"); ok(/finished\. Your OK\./.test(rs.description) && /Looks good, done/.test(rs.description), "report_status description uses finished. Your OK. and Looks good, done");
  const nt = await ag.mcp("get_next_task"); const lg = await ag.mcp("list_goals"); const gid = lg.goals[0].id;
  const rep = await ag.mcp("report_status", { task_id: nt.task_id, goal_id: gid, status: "check", result: "Three bounce houses under $200: Jump OC $179, Bounce Bros $189, Party Hop $195." });
  ok(!OLD.test(rep.note || "") && /finished\. Your OK\./.test(rep.note || "") && /Looks good, done/.test(rep.note || ""), "report_status check note: " + rep.note);
  const again = await ag.mcp("get_next_task", { task_id: nt.task_id, goal_id: gid });
  ok(again.reason === "waiting_for_review" && !OLD.test(again.message || "") && /Looks good, done/.test(again.message || ""), "waiting_for_review message: " + again.message);
  await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await W(2500);
  const body = await p.evaluate(() => document.body.innerText); ok(/finished\. Your OK\./.test(body) && /Looks good, done/.test(body), "the app shows the same words on the task");
} catch (e) { ok(false, "threw: " + String(e && e.message || e).split("\n")[0].slice(0, 300)); }
ok(!errs.length, "no page errors " + JSON.stringify(errs.slice(0, 2)));
await b.close(); console.log("RESULT pass=" + C.pass + " fail=" + C.fail); process.exit(C.fail ? 1 : 0);
