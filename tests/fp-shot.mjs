
import { createRequire } from "node:module";
const pw = createRequire("/node_modules/")("/node_modules/playwright-core");
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const [eng, dev, scheme, prefix, wait] = process.argv.slice(2);
const port = eng === "webkit" ? 19282 : 19281, BASE = "http://127.0.0.1:" + port;
const b = eng === "webkit" ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const mob = dev === "phone";
const ctx = await b.newContext({ viewport: mob ? { width: 390, height: 844 } : { width: 1440, height: 900 }, colorScheme: scheme, deviceScaleFactor: 2, ...(mob ? { userAgent: UA, isMobile: eng === "chromium", hasTouch: true } : {}) });
await ctx.route(/.*/, (r) => { const u = r.request().url(); if (u.startsWith(BASE + "/") || u.startsWith("data:") || u.startsWith("blob:")) return r.continue(); return r.abort(); });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", e => errs.push(e.message));
const t0 = Date.now(); await p.goto(BASE + "/", { waitUntil: "load" });
await p.waitForTimeout(+(wait || 3000));
await p.screenshot({ path: prefix + "-" + eng + "-" + dev + "-" + scheme + ".png" });
console.log(eng, dev, scheme, "errs", errs.length, errs.slice(0,2).join("|"), "text:", (await p.evaluate(() => document.body.innerText)).slice(0, 600).replace(/\n+/g, " / "));
await b.close();

