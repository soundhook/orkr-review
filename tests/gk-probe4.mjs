import { gk } from "./gk-lib.mjs";
const rad = (d) => d * Math.PI / 180;
const hav = (a, b) => { const R = 6371000, dl = rad(b.latitude - a.latitude), dn = rad(b.longitude - a.longitude); const x = Math.sin(dl / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)) / 0.9144; };
function centroid(geom) { const ring = geom.type === "Polygon" ? geom.coordinates[0] : geom.coordinates[0][0]; const pts = ring.slice(0, -1); return { longitude: pts.reduce((s, p) => s + p[0], 0) / pts.length, latitude: pts.reduce((s, p) => s + p[1], 0) / pts.length }; }
for (const [id, tee, holes] of [["2562", "White", [1, 2, 3, 7]], ["2586", "White", [1, 4]]]) {
  for (const n of holes) {
    const [h, b] = await Promise.all([gk("get_hole", { courseId: id, hole: n, tee, gender: "M" }, "probe4"), gk("get_tee_boxes", { courseId: id, hole: n }, "probe4")]);
    const feats = b.data.features.features; const box = feats.find((f) => (f.properties.teeSets || []).some((t) => String(t).toLowerCase() === tee.toLowerCase()));
    const bc = box && centroid(box.geometry); const ht = h.data.tee; const g = h.data.green;
    const gd = bc && await gk("get_green_distances", { courseId: id, hole: n, latitude: bc.latitude, longitude: bc.longitude }, "probe4");
    const gd2 = await gk("get_green_distances", { courseId: id, hole: n, latitude: ht.latitude, longitude: ht.longitude }, "probe4 holetee");
    console.log(id, "hole", n, "tee->box centroid yd", bc ? Math.round(hav(ht, bc)) : "nobox", "| boxes", feats.length, "| API(box)", gd && JSON.stringify(gd.data.green), "| API(holetee)", JSON.stringify(gd2.data.green), "| local", Math.round(hav(ht, g.front)), Math.round(hav(ht, g.center)), Math.round(hav(ht, g.back)), "| scorecard yds", h.data.yards, "measured", h.data.measuredYards);
  }
}
