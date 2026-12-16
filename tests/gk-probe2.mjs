import { gk, shape } from "./gk-lib.mjs";
const s = await gk("search_courses", { query: "Lakeside Golf Club Irvine", limit: 1 }, "probe terms");
console.log(JSON.stringify(s.data.terms).slice(0, 1500));
for (const id of ["2562", "2586", "5776"]) {
  const r = await gk("list_tees", { courseId: id }, "probe list_tees " + id);
  console.log("== list_tees", id, r.status, r.usage && r.usage.costMicros); console.log(JSON.stringify(r.data && Object.fromEntries(Object.entries(r.data).filter(([k]) => k !== "terms"))).slice(0, 900));
}
