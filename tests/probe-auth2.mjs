import { launch, ctxFor } from "./brief-lib.mjs";
const BASE = "http://127.0.0.1:21914"; const mode = process.argv[2];
const b = await launch("chromium"); const ctx = await ctxFor(b, "chromium", "phone", "light", BASE); const p = await ctx.newPage();
if (mode === "learn") { await p.goto(`${BASE}/?template=learn-something`, { waitUntil: "load" }); await p.waitForTimeout(1200);
await p.fill("#sx-lt-topic", "sketch people"); await p.locator("[data-sx=learn-add]").click(); await p.waitForTimeout(2500); }
else { await p.goto(`${BASE}/?view=plan`, { waitUntil: "load" }); await p.waitForTimeout(1200); await p.fill("#sx-goal-text", "Learn to sketch people"); await p.locator("button", { hasText: /^Add Task or Goal$/ }).first().click(); await p.waitForTimeout(2500); }
console.log("cookies", (await ctx.cookies()).map(c => c.name));
const reg = await (await fetch(BASE + "/oauth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_name: "ORKr", redirect_uris: ["https://grok.com/connectors/callback"], token_endpoint_auth_method: "none" }) })).json();
const ap = await ctx.newPage(); await ap.goto(BASE + "/oauth/authorize?" + new URLSearchParams({ response_type: "code", client_id: reg.client_id, redirect_uri: "https://grok.com/connectors/callback", code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", code_challenge_method: "S256", state: "s", scope: "orkr.plan", resource: "https://orkr.app/mcp" }), { waitUntil: "load" });
await ap.waitForTimeout(3000); console.log(ap.url().slice(0,80)); console.log((await ap.evaluate(() => document.body.innerText)).slice(0, 900)); console.log(await ap.evaluate(() => [...document.querySelectorAll("button")].map(b=>b.innerText+"/"+(b.offsetParent?"vis":"hid")).join(", ")));
await b.close();
