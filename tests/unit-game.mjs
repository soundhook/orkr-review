// Unit checks: streak rules (free day off weeks Sun to Sat), share text, friend link, and the worker's gentle pause. Node only, no network.
import fs from "node:fs";
import { handleRequest, planStateForTests, planToolForTests } from "../src/worker.js";
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
globalThis.window = {}; globalThis.btoa = (s) => Buffer.from(s, "binary").toString("base64"); globalThis.atob = (s) => Buffer.from(s, "base64").toString("binary");
eval(fs.readFileSync(new URL("../public/gamify.js", import.meta.url), "utf8"));
const G = window.OrkrGame, S = (days, t) => G.streak(days, t);
// 2026-12-13 is a Sunday.
ok(S([], "2026-12-13").n === 0, "no days: 0");
ok(S(["2026-12-13"], "2026-12-13").n === 1, "today only: 1");
ok(S(["2026-12-12"], "2026-12-13").n === 1 && !S(["2026-12-12"], "2026-12-13").activeToday, "yesterday only: alive at 1, not active today");
ok(S(["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"], "2026-12-13").n === 4, "4 days in a row: 4");
// weekend off: Sat 12 and Sun 13 missed, Mon 14 active; Fri 11 active. Sat is in the week of Dec 6, Sun in the week of Dec 13.
let k = S(["2026-12-10", "2026-12-11", "2026-12-14"], "2026-12-14"); ok(k.n === 3 && k.skips.length === 2, "a weekend off keeps the streak (Fri, skip Sat, skip Sun, Mon) | " + JSON.stringify(k));
k = S(["2026-12-07", "2026-12-10"], "2026-12-10"); ok(k.n === 1, "two days missed in one week (Tue, Wed) breaks it | " + k.n);
k = S(["2026-12-08", "2026-12-10"], "2026-12-10"); ok(k.n === 2 && k.skipUsedThisWeek && k.skipDay === "2026-12-09", "one day missed in a week uses the free day off | " + JSON.stringify(k));
k = S(["2026-12-14", "2026-12-16"], "2026-12-17"); ok(k.n === 2 && k.skipUsedThisWeek, "today not yet done, one skip earlier this week: alive | " + JSON.stringify(k));
k = S(["2026-12-14"], "2026-12-17"); ok(k.n === 0 || k.n === 1, "Mon done, Tue+Wed missed (same week): " + k.n); ok(k.n === 0, "two misses in one week ends it");
k = S(["2026-12-13", "2026-12-20"], "2026-12-20"); ok(k.n === 1, "a whole week missed ends it | " + k.n);
ok(S(["2026-12-14"], "2026-12-13").n === 0, "a future day (clock skew) is ignored");
// month and year edges
ok(S(["2026-12-30", "2026-12-31", "2027-01-01"], "2027-01-01").n === 3, "year edge: 3");
ok(S(["2026-11-30", "2026-12-01"], "2026-12-01").n === 2, "month edge: 2");
// 120-day streak
const long = []; for (let i = 0; i < 120; i++) long.push(G.plus("2026-12-13", -i)); ok(S(long, "2026-12-13").n === 120, "120 days: 120");
// share text and links
const tx = G.shareText({ k: "task", t: "Book the dog sitter", n: 3 }); ok(tx === 'I just finished "Book the dog sitter" with @orkrapp. That\'s 3 done today. Check it out here', "task text | " + tx);
ok(/my AI agents did 5 of them/.test(G.shareText({ k: "week", w: 12, a: 5 })), "week text uses agent count");
ok(!/AI agents/.test(G.shareText({ k: "week", w: 4, a: 0 })), "week text with no agent work does not mention agents");
const xi = G.xIntent({ k: "streak", n: 4, w: 9 }); ok(xi.startsWith("https://x.com/intent/post?text=") && xi.includes(encodeURIComponent("https://orkr.app/?utm_source=x&utm_medium=share&utm_campaign=streak")), "X intent with utm");
const fl = G.friendLink({ k: "goal", g: "Knit a scarf", d: 2, total: 6 }); const back = G.readLink(fl.slice(fl.indexOf("#"))); ok(back && back.g === "Knit a scarf" && back.d === 2 && back.total === 6, "friend link round trip");
ok(G.readLink("#d=" + Buffer.from(JSON.stringify({ k: "evil", n: 1 })).toString("base64url")) === null, "friend link rejects unknown kinds");
ok(G.readLink("#d=" + Buffer.from(JSON.stringify({ k: "streak", n: 99999999 })).toString("base64url")).n === 100000, "friend link clamps numbers");
const allTxt = ["task", "learn", "streak", "week", "day", "goal"].map((kk) => G.shareText({ k: kk, t: "x", g: "y", n: 2, w: 2, a: 1, s: 2, d: 1, total: 2 })).join(" ");
ok(!/[\u2013\u2014]|ritual|\bprep\b|first|only/i.test(allTxt), "share text: no dashes, no banned words, no first/only claims");
// worker gentle pause
const env = { APP_KEY: "fake-a", MCP_TOKEN: "fake-m" };
const rs = await handleRequest(new Request("http://127.0.0.1/api/plan/start", { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://127.0.0.1", "Sec-Fetch-Site": "same-origin" }, body: "{}" }), env, { waitUntil() {} });
const sc = rs.headers.get("set-cookie") || ""; const m = /orkr_plan=([^;]+)/.exec(sc) || /([a-z_]+)=([^;]+)/.exec(sc); const raw = m && (m[2] || m[1]); const cookie = sc.split(";")[0];
ok(!!raw, "plan started (cookie)");
const pull = async () => (await handleRequest(new Request("http://127.0.0.1/api/plan/results", { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie, Origin: "http://127.0.0.1", "Sec-Fetch-Site": "same-origin" }, body: "{}" }), env, { waitUntil() {} })).json();
let j = await pull(); ok(j.ok && j.away_ms === 0, "first pull: away 0 | " + JSON.stringify(j).slice(0, 80));
const st = await planStateForTests(cookie.split("=").slice(1).join("="));
ok(st && st.seen_at > 0, "seen_at recorded");
let n1 = await planToolForTests(cookie.split("=").slice(1).join("="), "get_next_task", {}); ok(n1 && n1.reason !== "paused", "fresh: not paused | " + (n1 && n1.reason));
st.seen_at = Date.now() - 6 * 86400000;
let n2 = await planToolForTests(cookie.split("=").slice(1).join("="), "get_next_task", {}); ok(n2 && n2.reason === "paused" && n2.task === null, "6 days away: paused | " + JSON.stringify(n2).slice(0, 120));
st.seen_at = Date.now() - 4 * 86400000; let n3 = await planToolForTests(cookie.split("=").slice(1).join("="), "get_next_task", {}); ok(n3.reason !== "paused", "4 days away: not paused");
st.seen_at = Date.now() - 6 * 86400000; j = await pull(); ok(j.away_ms >= 6 * 86400000 - 5000, "back after 6 days: page is told | " + j.away_ms);
let n4 = await planToolForTests(cookie.split("=").slice(1).join("="), "get_next_task", {}); ok(n4.reason !== "paused", "after the person is back: not paused | " + n4.reason);
console.log("RESULT unit pass=" + pass + " fail=" + fail); process.exit(fail ? 1 : 0);
