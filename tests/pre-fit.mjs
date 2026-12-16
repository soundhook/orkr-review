// No prompt box scrolls on phone (webkit + chromium, iPhone UA, 390). LOCALHOST only.
import { launch, ctxFor } from "../../prelaunch-1209/tests/lib.mjs";
const BASE = "http://127.0.0.1:21914"; let bad = 0;
for (const eng of ["webkit", "chromium"]) { const b = await launch(eng); const ctx = await ctxFor(b, eng, "phone", "light", BASE); const p = await ctx.newPage();
  await p.goto(`${BASE}/learn/learn-a-skill-in-30-days-with-an-ai-agent-and-a-plan/`, { waitUntil: "load" });
  const r = await p.evaluate(() => [...document.querySelectorAll(".l-prompt pre")].map(x => [x.scrollHeight, x.clientHeight, x.scrollWidth, x.clientWidth]));
  const sc = r.filter(([sh, ch, sw, cw]) => sh > ch + 1 || sw > cw + 1); bad += sc.length; console.log(eng, r.length, "prompts", JSON.stringify(r), sc.length ? "SCROLLS" : "OK");
  await b.close(); }
console.log(bad ? "PREFIT FAIL" : "PREFIT PASS");
