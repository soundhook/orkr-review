import { pw, UA, launch } from "file:///workspace/orkr-review/prelaunch-1209/tests/lib.mjs";
const BASE = process.env.ORKR_BASE; if (!BASE.startsWith("http://127.0.0.1:")) throw 0;
const out = [];
for (const [eng, w] of [["chromium",320],["chromium",375],["webkit",390],["chromium",430]]) {
  const b = await launch(eng); const c = await b.newContext({ viewport:{width:w,height:800}, deviceScaleFactor:2, isMobile: eng==="chromium", hasTouch:true, userAgent: UA }); const p = await c.newPage();
  await p.goto(BASE+"/",{waitUntil:"load"}); await p.waitForTimeout(800);
  await p.locator("[data-sx=example]:visible").first().click(); await p.waitForTimeout(900);
  const m = await p.evaluate(() => { const L=document.querySelector("#sx .sx-legend"); if(!L) return null; const x=L.querySelector(".sx-lg-x"); const lh=parseFloat(getComputedStyle(x).lineHeight)||18; const items=[...L.querySelectorAll(".sx-lg-i")].map(e=>Math.round(e.getBoundingClientRect().height)); return { lh: Math.round(L.getBoundingClientRect().height), gotH: Math.round(x.getBoundingClientRect().height), gotTextH: (()=>{const r=document.createRange(); r.selectNodeContents(x); return r.getClientRects().length})(), items, over: L.scrollWidth>L.clientWidth+1 }; });
  out.push(eng+" "+w+" "+JSON.stringify(m));
  await (await p.$("#sx .sx-legend"))?.screenshot({ path: "/workspace/orkr-review/next-push-1213-streak-share/tests/hunt-out/legend-"+(process.env.TAG||"x")+"-"+eng+"-"+w+".png" });
  await b.close();
}
console.log(out.join("\n"));