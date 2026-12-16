import { launch, ctxFor, watch } from "./brief-lib.mjs";
const BASE = "http://127.0.0.1:21914";
const b = await launch("chromium"); const ctx = await ctxFor(b, "chromium", "phone", "light", BASE); const p = await ctx.newPage();
await p.goto(`${BASE}/?template=learn-something`, { waitUntil: "load" }); await p.waitForTimeout(1200);
await p.fill("#sx-lt-topic", "sketch people"); await p.locator("[data-sx=learn-add]").click(); await p.waitForTimeout(2500);
console.log("cookies", (await ctx.cookies()).map(c => c.name));
const ap = await ctx.newPage(); await ap.goto(BASE + "/oauth/authorize?response_type=code&client_id=x&redirect_uri=https://grok.com/connectors/callback&code_challenge=abc&code_challenge_method=S256&state=s", { waitUntil: "load" });
console.log((await ap.evaluate(() => document.body.innerText)).slice(0, 800));
await b.close();
