import { gk } from "./gk-lib.mjs";
for (const q of ["Example Town WA golf", "Skamania", "municipal golf course Hood River OR", "Willow Springs nine hole"]) {
  const r = await gk("search_courses", { query: q, limit: 6 }, "probe5 " + q);
  console.log("==", q, (r.data.results || []).map((c) => c.id + " " + c.name + " (" + c.city + " " + c.state + ") geo=" + c.holeGeometryAvailable).join(" | ") || r.data.next);
}
