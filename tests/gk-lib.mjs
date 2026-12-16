// Local helper for probing GolfKit. Reads the key from its file, never prints it. Logs every call to work/golfkit-spend.csv.
import fs from "node:fs";
const KEY = fs.readFileSync("/workspace/golfkit/.secrets/api.key", "utf8").trim();
const LEDGER = new URL("../work/golfkit-spend.csv", import.meta.url).pathname;
export async function gk(tool, body, note = "") {
  const res = await fetch("https://api.golfkit.dev/v1/tools/" + tool, { method: "POST", headers: { Authorization: "Bearer " + KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  let j = null; try { j = await res.json(); } catch (e) {}
  const micros = j && j.usage ? Number(j.usage.costMicros) || 0 : 0;
  if (!fs.existsSync(LEDGER)) fs.writeFileSync(LEDGER, "time,tool,status,micros,balance_micros,note\n");
  fs.appendFileSync(LEDGER, [new Date().toISOString(), tool, res.status, micros, j && j.usage && j.usage.balanceMicros != null ? j.usage.balanceMicros : "", JSON.stringify(note)].join(",") + "\n");
  return { status: res.status, data: j && j.data, usage: j && j.usage, error: j && j.error, raw: j };
}
export const shape = (v, d = 0) => v == null ? v : Array.isArray(v) ? (v.length ? [shape(v[0], d + 1), "x" + v.length] : []) : typeof v === "object" ? (d > 3 ? "{...}" : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x, d + 1)]))) : typeof v === "string" ? v.slice(0, 40) : v;
