import { gk } from "./gk-lib.mjs";
for (let i = 0; i < 3; i++) { const t = Date.now(); await gk("get_hole", { courseId: "2562", hole: 1 + i }, "latency"); console.log("one call", Date.now() - t, "ms"); }
const t = Date.now(); await Promise.all([4, 5, 6, 7, 8, 9].map((n) => gk("get_hole", { courseId: "2562", hole: n }, "latency"))); console.log("6 parallel", Date.now() - t, "ms");
