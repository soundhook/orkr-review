
import fs from "node:fs";
const key = /APP_KEY: "([^"]+)"/.exec(fs.readFileSync("/workspace/orkr-review/next-push-1212-golf-icon/tests/cards/serve-brief.mjs","utf8"))[1];
const B = "http://127.0.0.1:19399";
for (const [ev, fp] of [["hero_view","pick"],["hero_view","pick"],["hero_tap","pick"],["hero_view","possible"],["hero_chip","base"],["signup","pick"],["hero_tap","possible"],["signup","possible"],["hero_view","bogus"]])
  await fetch(B + "/api/track", { method: "POST", headers: { "Content-Type": "application/json", Origin: B }, body: JSON.stringify({ ev, fp, path: "/" }) });
const s = await (await fetch(B + "/api/track/summary?days=1", { headers: { Authorization: "Bearer " + key } })).json();
console.log(JSON.stringify(s.totals)); console.log(JSON.stringify(s.recent.slice(0,2)));
const s2 = await fetch(B + "/api/track/summary?days=1"); console.log("no bearer", s2.status);
