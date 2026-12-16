// Mon Dec 14 Learn story: learn a skill in 30 days with an AI agent and a plan. LOCALHOST only.
import { launch, ctxFor, watch } from "../../prelaunch-1209/tests/lib.mjs";
import fs from "node:fs";
const BASE = process.argv[2] || "http://127.0.0.1:21914", OUT = "../screenshots";
if (!BASE.startsWith("http://127.0.0.1:")) throw new Error("localhost only");
const S = "learn-a-skill-in-30-days-with-an-ai-agent-and-a-plan";
const H1 = "Learn a skill in 30 days with an AI agent and a plan";
const ENGINES = (process.env.ENGINES || "chromium,webkit").split(",");
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
for (const eng of ENGINES) { const b = await launch(eng);
  for (const [dev, scheme] of [["phone", "light"], ["phone", "dark"], ["desktop", "light"], ["desktop", "dark"]]) {
    const C = `${eng}-${dev}-${scheme}`; const ctx = await ctxFor(b, eng, dev, scheme, BASE); const p = await ctx.newPage(); const errs = watch(p);
    try {
      const r = await p.goto(`${BASE}/learn/${S}/?v=1`, { waitUntil: "load" }); await p.waitForTimeout(500);
      const d = await p.evaluate(() => ({ title: document.title, h1: document.querySelector("h1")?.innerText, robots: document.querySelector('meta[name=robots]')?.content,
        canon: document.querySelector('link[rel=canonical]')?.href, banner: !!document.querySelector(".draft-banner"), txt: document.body.innerText,
        desc: document.querySelector('meta[name=description]')?.content, html: document.documentElement.outerHTML, over: document.documentElement.scrollWidth > innerWidth + 1,
        steps: document.querySelectorAll(".l-step").length, og: document.querySelector('meta[property="og:image"]')?.content, ua: navigator.userAgent, w: innerWidth,
        heads: [...document.querySelectorAll(".l-step h2, .l-step h3")].map(h => h.innerText),
        firstp: document.querySelector("main p")?.innerText || "", hrefs: [...document.querySelectorAll("a[href]")].map(a => a.getAttribute("href")) }));
      const kw = "learn a skill in 30 days";
      if (dev === "phone") ok(/iPhone/.test(d.ua) && d.w === 390, `${C} iPhone Safari UA, 390 wide`);
      ok(r.status() === 200 && d.h1 === H1 && d.steps === 7, `${C} 200, h1, 7 steps (${d.steps})`);
      ok(d.title.length > 0 && d.title.length <= 60 && H1.length <= 70, `${C} title ${JSON.stringify(d.title)}`);
      ok(d.robots === "index, follow" && !d.banner && !/DRAFT|Not published/.test(d.txt) && d.canon === `https://orkr.app/learn/${S}/`, `${C} index,follow; no DRAFT banner; canonical`);
      ok(!/[—–]/.test(d.txt + d.html) && !/ritual/i.test(d.txt + d.html) && !/facebook|zuckerberg/i.test(d.html) && !/\bMeta\b/.test(d.txt) && !/prep/i.test(d.txt + d.html), `${C} no em/en dash, no ritual, no prep, no Meta/Facebook/Zuckerberg`);
      ok(!/Check it(?! off)/.test(d.txt) && !/Ready for your OK|Not started|Waiting for (Grok|Claude)|Move ahead|No thanks|Change it first/.test(d.txt) && /finished\. Your OK\./.test(d.txt) && /Looks good, done/.test(d.txt) && /Change this/.test(d.txt) && /Learn something new/.test(d.txt) && /What do you want to learn\?/.test(d.txt) && /About how much time a week/.test(d.txt) && /Where are you starting/.test(d.txt) && /Brand new or Some experience/.test(d.txt) && /Create my plan/.test(d.txt) && /Map out how to sketch people/.test(d.txt) && /Done when \(optional\)/.test(d.txt) && /Plan it myself instead/.test(d.txt) && /Your agent suggested these steps/.test(d.txt) && /Tap Skip on any step you do not want, then tap Add all/.test(d.txt) && !/Add this step/.test(d.txt) && /Agent, not set yet/.test(d.txt) && /Can take tasks/.test(d.txt) && /Copy prompt/.test(d.txt) && /Paste the result/.test(d.txt) && /Move to top 3/.test(d.txt) && /Also today/.test(d.txt) && /Today's three/.test(d.txt) && /free day off/.test(d.txt) && /Schedule it/.test(d.txt) && /Every week/.test(d.txt) && /Done today/.test(d.txt) && /tap the circle/.test(d.txt), `${C} live UI words only (Learn something flow, suggested steps, review card, Today's three, streak free day off, Schedule it), no stale Move ahead / Ready for your OK / Check it tab`);
      ok(!/\[[^\]\n]+\]\(/.test(d.txt), `${C} no raw markdown links`);
      ok(!d.over, `${C} no sideways scroll`);
      const lab = await p.evaluate(() => [...document.querySelectorAll("main .l-step")].map(li => li.innerText));
      ok(lab.length === 7 && lab.every(t => /Time:/.test(t) && /Who:/.test(t) && /Needs:/.test(t) && /Checkpoint:/.test(t)), `${C} every step has Time, Who, Needs, Checkpoint`);
      const pr = await p.evaluate(() => [...document.querySelectorAll("main .l-step")].map(li => !!li.querySelector("[data-copy], pre, .l-prompt, .prompt")));
      ok(pr.every(Boolean), `${C} every step has a prompt ${JSON.stringify(pr)}`);
      const stepKw = d.heads.some(h => h.toLowerCase().includes(kw));
      ok(d.desc.toLowerCase().includes(kw) && d.firstp.toLowerCase().includes(kw) && stepKw && d.title.toLowerCase().includes(kw), `${C} keyword in title, desc, first para, step heading`);
      ok(/example below is made up/.test(d.txt) && /made up for this guide/.test(d.txt) && /Carmen/.test(d.txt) && /Wes/.test(d.txt) && !/Rosa|landscap|Dana|pet shop|pet supply|Theo|Priya|\bPat\b|\bSam\b|Nadia|Omar|Spanish|piano/i.test(d.txt), `${C} example marked made up, new names`);
      ok(/try ORKr's 7-day free trial/.test(d.txt) && /\$9\.99 a month or \$99\.99 a year/.test(d.txt), `${C} trial invitation and price`);
      ok(/where do I start\?/.test(d.txt) && /learn something new without getting overwhelmed/.test(d.txt) && /after week one/.test(d.txt) && /nothing slips/.test(d.txt) && /full-time job/.test(d.txt) && /nights and weekends/.test(d.txt) && /30 minutes after work/.test(d.txt) && /time back/i.test(d.txt) && /2027/.test(d.txt) && !/get (your )?first users|app distribution/i.test(d.txt) && /Short answer:/.test(d.txt) && /Questions people ask/.test(d.txt) && /Related guides/.test(d.txt) && !/fix it in the morning/.test(d.txt), `${C} self-learner words, moonlighter words, time back theme, 2027, AI-search blocks, no first-users angle`);
      const bad = []; for (const h of new Set(d.hrefs)) { if (h.startsWith("mailto")) continue; if (/^https:\/\/x\.com\/intent\/post\?/.test(h)) continue; if (h.startsWith("#")) continue;
        const u = new URL(h, `${BASE}/learn/${S}/`); if (/^https?:/.test(h) && !/^https:\/\/orkr\.app\//.test(h) && !h.startsWith(BASE)) { bad.push("EXTERNAL " + h); continue; }
        const rr = await p.request.get(BASE + u.pathname + u.search); if (rr.status() !== 200) bad.push(h + " " + rr.status()); }
      ok(bad.length === 0, `${C} all links resolve ${JSON.stringify([...new Set(d.hrefs)].filter(h => !/^(mailto|https:\/\/x\.com)/.test(h)))} ${bad.join(",")}`);
      const og = await p.request.get(d.og.replace("https://orkr.app", BASE)); ok(og.status() === 200 && /image\/png/.test(og.headers()["content-type"] || ""), `${C} og.png 200`);
      const btn = p.locator("[data-copy]").first(); if (await btn.count()) { await btn.click(); await p.waitForTimeout(200); }
      await p.evaluate(() => window.scrollTo(0, 0));
      await p.screenshot({ path: `${OUT}/${C}-story-top.png` }); await p.screenshot({ path: `${OUT}/${C}-story-full.png`, fullPage: true }).catch(() => p.screenshot({ path: `${OUT}/${C}-story-full.png`, fullPage: true, scale: "css" }));
      await p.goto(`${BASE}/learn/`, { waitUntil: "load" }); await p.waitForTimeout(400);
      const i = await p.evaluate(() => ({ cards: [...document.querySelectorAll("#l-cards .l-card h2 a")].map(a => a.getAttribute("href")), drafts: document.querySelectorAll(".draft-tag").length, robots: document.querySelector('meta[name=robots]')?.content, over: document.documentElement.scrollWidth > innerWidth + 1 }));
      ok(i.cards.length === 30 && i.cards[0] === S + "/" && i.drafts === 0 && i.robots === "index, follow" && !i.over, `${C} index ${i.cards.length} cards, new card first, no drafts`);
      if (dev === "phone" && scheme === "light") { await p.fill("#l-search", "30 days"); await p.waitForTimeout(300); const vis = await p.evaluate(() => [...document.querySelectorAll("#l-cards .l-card")].filter(c => !c.hidden && c.offsetParent).map(c => c.querySelector("h2 a").getAttribute("href"))); ok(vis.includes(S + "/"), `${C} search "30 days" shows ${JSON.stringify(vis)}`); }
      await p.screenshot({ path: `${OUT}/${C}-index.png`, fullPage: true });
    } catch (e) { ok(false, `${C} threw ${e.message.split("\n")[0]}`); }
    const real = errs.filter(e => !/cloudflareinsights|beacon|plausible/i.test(e)); ok(real.length === 0, `${C} console clean ${real.join(";")}`);
    ok(ctx.blocked.every(u => /cloudflareinsights|plausible\.io/.test(u)), `${C} blocked external only plausible: ${[...new Set(ctx.blocked)].slice(0, 3)}`);
    await ctx.close(); }
  await b.close(); }
const T = "../public";
const body = fs.readFileSync(`${T}/learn/${S}/index.html`, "utf8"); ok(!/[\u2014\u2013]|ritual|prep|facebook|zuckerberg/i.test(body) && !/\bMeta\b/.test(body), "story file: no dash/ritual/prep/Meta/Facebook/Zuckerberg");
const nl = fs.readFileSync(`${T}/llms.txt`, "utf8").split("\n").find(l => l.includes(S)) || ""; ok(nl && !/[\u2014\u2013]|ritual|prep|facebook|zuckerberg|\bMeta\b/i.test(nl), "llms.txt new line clean");
const sm = fs.readFileSync(`${T}/sitemap.xml`, "utf8"), lsm = fs.readFileSync(`${T}/learn/sitemap.xml`, "utf8");
ok(sm.includes(`/learn/${S}/</loc><lastmod>2026-12-14`) && lsm.includes(`/learn/${S}/</loc><lastmod>2026-12-14`), "sitemaps include new story with lastmod 2026-12-14");
console.log(`TOTAL pass=${pass} fail=${fail}`);
