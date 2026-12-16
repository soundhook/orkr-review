// Verified connect steps check (Dec 16, 2026). Required by the deploy gate. Usage: node gate/check-verified-links.mjs <tree>
// FAILS when a connect sheet (ORKr app, App Connector, builders connect pages) shows an outside link, or any file shows a
// connect-step instruction, that is not on gate/verified-links.json with proof. Exit 0 PASS, 1 FAIL, 2 could not check.
import fs from "node:fs"; import path from "node:path";
const tree = process.argv[2]; if (!tree || !fs.existsSync(path.join(tree, "public"))) { console.log("CANNOT CHECK: no tree"); process.exit(2); }
const V = JSON.parse(fs.readFileSync(new URL("./verified-links.json", import.meta.url), "utf8"));
const okUrl = [...V.urls.map((u) => u.url_prefix), ...V.not_connect.map((u) => u.url_prefix)];
const okText = V.steps.flatMap((s) => s.texts).sort((a, b) => b.length - a.length);
const OWN = /^https?:\/\/(orkr\.app|www\.orkr\.app|127\.0\.0\.1|localhost)([:/?#]|$)/;
const STEP = /Add Connectors?\b|Custom Connector|\+ Custom\b|connector named|Customize in the left menu|gemini mcp add|mcpServers|grokbot:\/\//;
const URLS = ["public/simple-ui.js", "public/app-connector.js", "public/agent-sheet.js", "src/builders.js"];
const list = (d) => fs.existsSync(path.join(tree, d)) ? fs.readdirSync(path.join(tree, d)).filter((f) => f.endsWith(".js")).map((f) => d + "/" + f) : [];
const STEPS = [...list("public"), ...list("src")];
const bad = []; let urls = 0, steps = 0;
const isComment = (l) => { const t = l.trim(); return t.startsWith("//") || t.startsWith("/*") || t.startsWith("*"); };
for (const f of new Set([...URLS, ...STEPS])) {
  const p = path.join(tree, f); if (!fs.existsSync(p)) continue;
  fs.readFileSync(p, "utf8").split("\n").forEach((line, i) => {
    if (isComment(line)) return;
    const at = f + ":" + (i + 1);
    if (URLS.includes(f)) for (const m of line.matchAll(/https?:\/\/[^\s"'`<>)\\]+/g)) {
      const u = m[0]; if (OWN.test(u)) continue; urls++;
      if (!okUrl.some((x) => u.startsWith(x) || x.startsWith(u))) bad.push("FAIL unproven link " + at + "  " + u.slice(0, 100));
    }
    if (STEPS.includes(f) && STEP.test(line)) {
      let rest = line; for (const t of okText) rest = rest.split(t).join(" ");
      const m = rest.match(STEP); steps++;
      if (m) { const k = m.index; bad.push("FAIL unproven connect step " + at + "  ..." + rest.slice(Math.max(0, k - 70), k + 70).replace(/\s+/g, " ").trim() + "..."); }
    }
  });
}
for (const s of [...V.urls, ...V.steps]) if (!s.proof || !s.proof_date) bad.push("FAIL list entry without proof: " + s.id);
bad.forEach((x) => console.log(x));
console.log("RESULT verified-links " + (bad.length ? "FAIL " + bad.length : "PASS") + " | outside links checked " + urls + ", connect-step lines checked " + steps + " | tree " + tree);
process.exit(bad.length ? 1 : 0);
