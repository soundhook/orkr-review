// X image, 1080x1350, from the local preview (no GolfKit spend when the cache is warm).
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright@1.63.0-alpha-2026-08-31/node_modules/playwright/index.mjs";
const OUT = "/workspace/orkr-review/next-push-1212-golf-planner/screenshots/";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const p = await b.newPage({ viewport: { width: 360, height: 450 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await p.goto("http://127.0.0.1:18977/golf/first-round/oak-creek/"); await p.waitForSelector("body[data-ready='1']");
await p.screenshot({ path: OUT + "x-phone-1080x1350-top.png" });
// Hero: hole 6 has full white tee distances, hazards, the long iron badge and a wind badge. The driver carry is left empty (the owner has not given one).
await p.evaluate(() => { const el = document.getElementById("hole-6"); window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 64); });
await p.screenshot({ path: OUT + "x-phone-1080x1350-hole6.png" });
await p.evaluate(() => { const el = document.getElementById("wind-h"); window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 64); });
await p.screenshot({ path: OUT + "x-phone-1080x1350-wind.png" });
await b.close();
