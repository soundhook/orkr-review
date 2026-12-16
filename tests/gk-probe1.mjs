import { gk, shape } from "./gk-lib.mjs";
for (const q of ["Lakeside Golf Club Irvine", "Rustic Canyon", "the trip Dunes", "Rustik Canon", "zzzqxv"]) {
  const r = await gk("search_courses", { query: q, limit: 5 }, "probe search " + q);
  console.log("==", q, r.status, "cost", r.usage && r.usage.costMicros, JSON.stringify(r.error || "").slice(0, 200));
  const d = r.data; if (d) { console.log(JSON.stringify(shape(d)).slice(0, 700)); const list = d.courses || d.results || (Array.isArray(d) ? d : []); for (const c of list.slice(0, 5)) console.log(" -", JSON.stringify(c).slice(0, 300)); }
}
