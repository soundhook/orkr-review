/* ORKr team hub: a hub-and-spoke map of the agent team. The main agent sits in the center; every other agent is a
   colored bubble on one ring (up to 6) or two rings (7+). Bubbles are real buttons that open the agent sheet.
   The roster list under it is the accessible fallback. Light theme, local only. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api; else root.OrkrHub = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899", "#64748b", "#06b6d4", "#6366f1", "#84cc16", "#f43f5e"];
  const ICONS = {
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    pen: '<path d="M4 20l4-1 11-11-3-3L5 16l-1 4z"/><path d="M14 6l3 3"/>',
    chart: '<path d="M5 20V11M12 20V5M19 20v-7"/>',
    calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    chat: '<path d="M5 6h14v9H10l-4 4v-4H5z"/>',
    tag: '<path d="M4 12l8-8h7v7l-8 8z"/><circle cx="15.5" cy="8.5" r="1.3"/>',
    bolt: '<path d="M13 3L6 13h5l-1 8 7-10h-5z"/>',
    plane: '<path d="M3 13l18-7-7 16-2-7z"/>',
    home: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>',
    star: '<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>',
    hub: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };
  const ICON_RULES = [
    [/research|scout|curat|trend|hunter|audit/i, "search"], [/writ|content|script|listing|clip|copy|seo|editor|producer/i, "pen"],
    [/analy|stats|metric|progress|pricing|growth/i, "chart"], [/schedul|calendar|season|date|itinerar|rotation|meal|planner/i, "calendar"],
    [/outreach|community|market|social|sales|inbox/i, "chat"], [/pric|deal|budget|fare|points|saving|subscription|watch|leftover/i, "tag"],
    [/coach|training|practice|fitness/i, "bolt"], [/trip|stay|packing|travel/i, "plane"], [/declutter|garage|pickup|home|grocer/i, "home"]
  ];
  const BADGE = { grok: "G", claude: "C", instaclaw: "IC", gemini: "Ge", muse: "M", other: "•" };
  const iconFor = (a) => { const t = `${a.role} ${a.role_id}`; const r = ICON_RULES.find(([re]) => re.test(t)); return r ? r[1] : "star"; };
  const svgIcon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[k]}</svg>`;

  // The center: one the person picked, else a coordinator-type agent, else the first.
  function mainAgent(plan) {
    const a = plan.agents;
    const by = (re) => a.find((x) => re.test(x.role_id + " " + x.role));
    return a.find((x) => x.id === plan.hub_main) || by(/coordinat/i) || by(/chief|orchestr|manager/i) || by(/planner|lead/i) || a[0];
  }
  // Positions in % of the square map. Bubbles plus the "+" bubble go on one ring (<=6) or two.
  // Positions in % of the map box. Up to 6 bubbles (incl. "+") sit on one ring on a square map. Bigger teams use
  // two rings on a taller map; these settings were searched offline so no bubble or label overlaps at 324px wide
  // (a 390px phone). total = bubbles on the map, including "Add agent" and any "+N more" bubble.
  const TWO_RING = {
    7: [1.5, 72, 6, 34, 26, 36, 44, 0], 8: [1.5, 72, 6, 34, 26, 42, 44, 0.25], 9: [1.8, 72, 5, 29, 22, 36, 44, 0.5],
    10: [1.5, 72, 6, 34, 26, 42, 44, 0.5], 11: [1.8, 72, 6, 31, 26, 36, 44, 0.25], 12: [1.6, 64, 5, 29, 26, 44, 42, 0],
    13: [1.7, 72, 6, 27, 26, 44, 42, 0.5], 14: [1.8, 72, 6, 31, 26, 38, 40, 0]
  };
  const MAX_BUBBLES = 12; // agents around the hub; more go to "+N more"
  function layout(n) {
    const total = n + 1, pts = [];
    const ring = (count, rx, ry, offset, k) => { for (let i = 0; i < count; i++) { const t = -Math.PI / 2 + offset + (i * 2 * Math.PI) / count; pts.push({ x: 50 + rx * Math.cos(t), y: 50 + ry * Math.sin(t), ring: k }); } };
    if (total <= 6) { ring(total, 37, 35, 0, 1); return { pts, aspect: 1, rings: [[37, 35]], olw: 72 }; }
    const [aspect, olw, inner, irx, iry, orx, ory, off] = TWO_RING[Math.min(total, 14)];
    const outer = total - inner;
    ring(inner, irx, iry, 0, 1); ring(outer, orx, ory, (off * 2 * Math.PI) / outer, 2);
    return { pts, aspect, rings: [[irx, iry], [orx, ory]], olw };
  }
  function html(plan, opt) {
    opt = opt || {};
    const O = opt.ops, S = opt.engine;
    const main = mainAgent(plan); if (!main) return "";
    const all = plan.agents.filter((a) => a !== main), extra = all.length > MAX_BUBBLES ? all.length - (MAX_BUBBLES - 1) : 0;
    const others = extra ? all.slice(0, MAX_BUBBLES - 1) : all;
    const L = layout(others.length + (extra ? 1 : 0)), pts = L.pts, two = L.rings.length > 1;
    const pend = (a) => O && O.hasDraft(a), plat = (a) => (S ? S.platformOf(plan, a) : a.platform) || "grok";
    const label = (a) => (a.role.length > 15 ? a.role.slice(0, 14).trim() + "…" : a.role);
    const status = (a) => (O ? O.STATUS[O.status(a)] : "");
    const bubble = (a, i, p) => {
      const pk = plat(a), c = COLORS[i % COLORS.length], small = two && p.ring === 2;
      const edge = p.x < 20 ? " edge-l" : p.x > 80 ? " edge-r" : "";
      return `<button type="button" class="hub-node${small ? " sm" : ""}${edge}${pend(a) ? " is-pending" : ""}" data-agent="${esc(a.id)}" style="left:${p.x.toFixed(2)}%;top:${p.y.toFixed(2)}%;--c:${c};--d:${(i * 0.07).toFixed(2)}s"
        aria-label="${esc(a.role)}, ${esc(S ? S.PLATFORMS[pk].label : pk)}, ${esc(status(a))}${pend(a) ? ", pending changes" : ""}. Open details." title="${esc(a.role)}">
        <span class="hub-dot">${svgIcon(iconFor(a))}<span class="hub-plat p-${pk}" aria-hidden="true">${BADGE[pk] || "•"}</span>${pend(a) ? `<span class="hub-pend" aria-hidden="true"></span>` : ""}</span>
        <span class="hub-label">${esc(label(a))}</span></button>`;
    };
    const add = pts[pts.length - 1], more = extra ? pts[pts.length - 2] : null;
    const lines = pts.map((p, i) => `<line x1="50" y1="50" x2="${p.x.toFixed(2)}" y2="${p.y.toFixed(2)}" class="${i === pts.length - 1 ? "add" : ""}" style="--d:${(i * 0.18).toFixed(2)}s"/>`).join("");
    const mk = plat(main);
    return `
      <div class="hub${two ? " two" : ""}${L.olw < 72 ? " olw64" : ""}" style="aspect-ratio:1/${L.aspect}" role="group" aria-label="Team map: ${esc(main.role)} in the center with ${all.length} ${all.length === 1 ? "agent" : "agents"}">
        <svg class="hub-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          ${L.rings.map(([rx, ry]) => `<ellipse cx="50" cy="50" rx="${rx}" ry="${ry}" class="hub-ring"/>`).join("")}${lines}</svg>
        <button type="button" class="hub-node hub-main${pend(main) ? " is-pending" : ""}" data-agent="${esc(main.id)}" style="left:50%;top:50%" aria-label="Main agent: ${esc(main.role)}, ${esc(S ? S.PLATFORMS[mk].label : mk)}, ${esc(status(main))}${pend(main) ? ", pending changes" : ""}. Open details.">
          <span class="hub-dot">${svgIcon("hub")}<span class="hub-plat p-${mk}" aria-hidden="true">${BADGE[mk] || "•"}</span>${pend(main) ? `<span class="hub-pend" aria-hidden="true"></span>` : ""}</span>
          <span class="hub-label"><b>${esc(label(main))}</b><span>Main agent</span></span></button>
        ${others.map((a, i) => bubble(a, i, pts[i])).join("")}
        ${more ? `<button type="button" class="hub-node hub-more sm${more.x < 20 ? " edge-l" : more.x > 80 ? " edge-r" : ""}" data-o="hub-more" style="left:${more.x.toFixed(2)}%;top:${more.y.toFixed(2)}%" aria-label="${extra} more agents. Show the full list."><span class="hub-dot"><b>+${extra}</b></span><span class="hub-label">More agents</span></button>` : ""}
        <button type="button" class="hub-node hub-add${two ? " sm" : ""}" data-o="hub-add" style="left:${add.x.toFixed(2)}%;top:${add.y.toFixed(2)}%" aria-label="Add an agent">
          <span class="hub-dot">${svgIcon("plus")}</span><span class="hub-label">Add agent</span></button>
      </div>`;
  }
  return { COLORS, ICONS, TWO_RING, MAX_BUBBLES, iconFor, mainAgent, layout, html };
});
