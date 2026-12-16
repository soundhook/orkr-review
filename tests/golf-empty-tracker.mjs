// Empty tracker screenshot for the video, local preview only.
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright@1.63.0-alpha-2026-08-31/node_modules/playwright/index.mjs";
const OUT = "/workspace/orkr-review/next-push-1212-golf-planner/screenshots/";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await p.goto("http://127.0.0.1:18977/golf/first-round/oak-creek/"); await p.waitForSelector("body[data-ready='1']");
await p.evaluate(() => { const el = document.getElementById("tracker"); window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 70); });
await p.screenshot({ path: OUT + "chromium-phone-tracker-empty.png" });
await b.close();
