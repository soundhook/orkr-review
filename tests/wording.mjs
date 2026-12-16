// Dec 13 Learn wording pass: every edited story renders, has the current words, none of the old words. LOCAL ONLY.
import { launch, ctxFor, watch } from "./brief-lib.mjs";
import fs from "node:fs";
const BASE = process.argv[2] || "http://127.0.0.1:8913"; if (!BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const OUT = "../screenshots/wording"; fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
const PAGES = {
  "2027-goals-break-them-into-weekly-tasks": [/Grok finished\. Your OK\./, /Looks good, done/, /Change this/],
  "goals-for-2027-ideas-pick-three-and-plan-the-first-week": [/Grok finished\. Your OK\./, /Looks good, done/, /Change this/],
  "you-are-the-bottleneck-one-list-for-your-agents": [/Grok finished\. Your OK\./, /No agent yet/, /Grok up next/, /Looks good, done/, /Change this/, /Your OK/],
  "orkr-vs-motion-ai-planner": [/Grok finished\. Your OK\./, /Looks good, done/],
  "orkr-vs-notion-for-managing-ai-agents": [/Grok finished\. Your OK\./, /Looks good, done/],
  "orkr-vs-todoist-for-managing-ai-agents": [/Grok finished\. Your OK\./, /Looks good, done/],
  "ai-goal-planner-your-agents-do-the-groundwork": [/Grok finished\. Your OK\./, /Looks good, done/, /Change this/],
  "grok-bot-task-manager-one-plan-for-every-bot": [/Grok finished\. Your OK\./, /Looks good, done/, /Change this/],
  "how-to-keep-your-new-years-resolutions-with-an-ai-agent-and-a-plan": [/Grok finished\. Your OK\./, /Looks good, done/, /Change this/],
  "how-to-manage-multiple-ai-agents": [/No agent yet/, /Grok up next/, /Grok finished\. Your OK\./, /Looks good, done/, /Change this/],
  "how-to-set-up-an-ai-team-that-works": [/on the task in Today/],
  "less-screen-time-more-irl-with-ai-agents": [/Grok finished\. Your OK\./, /Looks good, done/, /Paste the result/],
  "research-your-family-history-and-draw-the-family-tree": [/on the task in Today/],
  "the-tools-got-cheaper-directing-them-is-the-job": [/Grok finished\. Your OK\./, /Looks good, done/, /Change this/],
  "weekly-review-template-for-your-ai-agents": [/Grok finished\. Your OK\./, /Looks good, done/],
};
const OLD = /Ready for your OK|Ready to check|Check it\b(?! again)|Check it off|Not started|Waiting for the agent|Redo with your note/;
const ENG = (process.env.ENGINES || "chromium,webkit").split(",");
for (const eng of ENG) { const b = await launch(eng);
  for (const [dev, scheme] of [["phone", "light"], ["phone", "dark"], ["desktop", "light"], ["desktop", "dark"]]) {
    const C = eng + "-" + dev + "-" + scheme; const ctx = await ctxFor(b, eng, dev, scheme, BASE); const p = await ctx.newPage(); const errs = watch(p);
    for (const [slug, need] of Object.entries(PAGES)) {
      try {
        const r = await p.goto(BASE + "/learn/" + slug + "/", { waitUntil: "load" }); await p.waitForTimeout(250);
        const d = await p.evaluate(() => ({ t: document.body.innerText, h1: document.querySelector("h1") && document.querySelector("h1").innerText, over: document.documentElement.scrollWidth > innerWidth + 1, html: document.documentElement.outerHTML,
          ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent) }));
        let jl = true; for (const j of d.ld) { try { JSON.parse(j); } catch (e) { jl = false; } }
        const miss = need.filter((re) => !re.test(d.t)).map(String);
        const oldHit = (d.t.match(OLD) || [])[0];
        ok(r.status() === 200 && !!d.h1 && !d.over && jl && miss.length === 0 && !oldHit && !/[\u2014\u2013]/.test(d.t) && !/ritual/i.test(d.t + d.html) && !/\bprep\b/i.test(d.t),
          C + " " + slug + " 200, h1, no sideways scroll, JSON-LD ok, current words " + (miss.length ? "MISSING " + miss : "present") + (oldHit ? " OLD " + oldHit : ""));
        if (slug === "how-to-manage-multiple-ai-agents" || slug === "you-are-the-bottleneck-one-list-for-your-agents") {
          const loc = p.locator("text=/Grok finished\\. Your OK\\./").first(); if (await loc.count()) { await loc.scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + "/" + C + "-" + slug.slice(0, 22) + ".png" }); }
        }
      } catch (e) { ok(false, C + " " + slug + " threw " + e.message.split("\n")[0]); }
    }
    // the new Plan links open the app (Check it tab is gone, so /?view=check is not used any more)
    if (scheme === "light") { for (const [path, re] of [["/?view=plan", /Plan/]]) { const r = await p.goto(BASE + path, { waitUntil: "load" }); await p.waitForTimeout(600); ok(r.status() === 200 && re.test(await p.evaluate(() => document.body.innerText)), C + " " + path + " opens the app on Plan"); } }
    const real = errs.filter((e) => !/cloudflareinsights|beacon|plausible/i.test(e)); ok(real.length === 0, C + " console clean " + real.slice(0, 2).join(";"));
    await ctx.close(); }
  await b.close(); }
// static files
const T = "../public/";
for (const f of ["llms-full.txt", "llms.txt"]) { const s = fs.readFileSync(T + f, "utf8"); ok(!OLD.test(s) && !/[\u2014\u2013]/.test(s) && !/ritual|\bprep\b/i.test(s), f + ": no old words, no dashes, no ritual/prep"); }
const full = fs.readFileSync(T + "llms-full.txt", "utf8"); ok(/two tabs/.test(full) && /Looks good, done/.test(full) && /Grok finished\. Your OK\./.test(full) && !/three tabs/.test(full), "llms-full.txt: two tabs, current wording");
const learn = fs.readdirSync(T + "learn").filter((d) => fs.existsSync(T + "learn/" + d + "/index.html"));
let leftovers = []; for (const d of learn) { const s = fs.readFileSync(T + "learn/" + d + "/index.html", "utf8"); const t = s.replace(/<script[\s\S]*?<\/script>/g, ""); if (/Ready for your OK|Ready to check|Check it<|in Check it|on Check it|view=check/.test(s)) leftovers.push(d); }
ok(leftovers.length === 0, "no Learn page still uses Ready for your OK, Ready to check, the Check it tab or view=check " + leftovers.join(","));
ok(!/Check it/.test(fs.readFileSync(T + "learn/build-your-2027-plan/plan-2027.js", "utf8")), "plan-2027.js: no Check it");
{ const PUBD = (process.env.PUBD || "/workspace/orkr-review/next-push-1213-streak-share/public/"), all = fs.readdirSync(PUBD).filter((f) => /\.(js|html)$/.test(f)); const bad = [];
  for (const f of all) { const t = fs.readFileSync(PUBD + f, "utf8"); if (/ready for your OK|ready to check|Check it<|in Check it|on Check it|Move to Check it/i.test(t.replace(/\/\/.*$/gm, ""))) bad.push(f); }
  ok(bad.length === 0, "app files: no 'ready for your OK' or 'Check it' wording " + bad.join(","));
  const ui = fs.readFileSync(PUBD + "simple-ui.js", "utf8");
  ok(/waiting for your OK in Today/.test(ui) && /" tasks waiting for your OK in Today\."/.test(ui) && /finished\. Your OK\. It is in Today\./.test(ui), "banners and toasts use 'waiting for your OK' and '<agent> finished. Your OK.'");
  ok(!/of 3 checked off/.test(ui), "streak card never says 'of 3 checked off'");
  const wl = ui.split("\n").filter((l) => /waiting for your OK|finished\. Your OK/.test(l)).join(" "); ok(!/[\u2013\u2014]/.test(wl.replace(/\/\/.*$/gm, "")) , "new wording has no dashes"); }
console.log("TOTAL pass=" + pass + " fail=" + fail); process.exit(fail ? 1 : 0);
