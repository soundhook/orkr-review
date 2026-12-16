import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright@1.63.0-alpha-2026-08-31/node_modules/playwright/index.mjs";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" }); const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
p.on("pageerror", (e) => console.log("PAGEERR", String(e))); p.on("console", (m) => console.log("CONSOLE", m.type(), m.text().slice(0, 200)));
p.on("requestfailed", (q) => console.log("FAILED", q.url().slice(0,100), q.failure() && q.failure().errorText)); p.on("response", (r) => { if (/api\/golf/.test(r.url())) console.log("RESP", r.status(), r.url().slice(0, 120)); });
await p.goto(process.argv[2] + "/golf/organizer/"); await p.waitForTimeout(8000); console.log("URL", p.url(), (await p.content()).length);
console.log(JSON.stringify(await p.evaluate(() => ({ t: document.body.innerText.slice(0, 200), q: !!document.getElementById("q"), h: document.documentElement.outerHTML.length, ready: document.body.dataset.ready, hc: [...document.head.children].map((e) => e.tagName).join(",").slice(-120), hl: document.head.innerHTML.length, ct: document.contentType, loc: location.href }))));
await b.close();
