import fs from "node:fs";
const KEY = fs.readFileSync("/workspace/golfkit/.secrets/api.key", "utf8").trim();
let id = 1; const rpc = async (method, params) => { const r = await fetch("https://api.golfkit.dev/mcp", { method: "POST", headers: { Authorization: "Bearer " + KEY, "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: id++, method, params }) }); const t = await r.text(); try { return JSON.parse(t); } catch (e) { return JSON.parse(t.match(/^data: (.*)$/m)[1]); } };
await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "probe", version: "1" } });
const tl = await rpc("tools/list", {});
for (const t of tl.result.tools) if (!/swing|shot_tracer/.test(t.name)) console.log(t.name, "|", (t.description || "").slice(0, 110).replace(/\n/g, " "));
