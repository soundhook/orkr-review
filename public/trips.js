/* ORKr Trips: a trip agent team, the Price Buster checklist, and a savings tracker.
   A trip is a normal ORKr plan with plan.trip attached, so roster, pulse, While You Sleep,
   reminders, and export all work for trips too. Local only. Agents research and draft;
   the person books and pays. Nothing here buys, books, or holds anything. */
(function (root, factory) {
  const S = typeof module === "object" && module.exports ? require("./engine.js") : root.OrkrEngine;
  const api = factory(S);
  if (typeof module === "object" && module.exports) module.exports = api; else root.OrkrTrips = api;
})(typeof self !== "undefined" ? self : this, function (S) {
  "use strict";
  const DAY = 86400000;
  const PRIORITIES = { cheapest: "Cheapest", comfort: "Comfort", points: "Use points", kids: "Kid friendly" };
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseYmd = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "")); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const money = (n) => (n == null || isNaN(n) ? "" : (n < 0 ? "-" : "") + "$" + Math.abs(Math.round(n)).toLocaleString("en-US"));
  const fmtDay = (s, year) => { const d = parseYmd(s); return d ? d.toLocaleDateString("en-US", year ? { month: "short", day: "numeric", year: "numeric" } : { month: "short", day: "numeric" }) : ""; };
  const list = (arr, joiner) => (arr.length <= 1 ? arr.join("") : arr.length === 2 ? `${arr[0]} ${joiner} ${arr[1]}` : `${arr.slice(0, -1).join(", ")}, ${joiner} ${arr[arr.length - 1]}`);

  // ---------- trip input ----------
  function parseAirports(s) {
    return [...new Set(String(s || "").toUpperCase().split(/[^A-Z]+/).filter((x) => /^[A-Z]{3}$/.test(x)))].slice(0, 6);
  }
  function normalizeTrip(input) {
    input = input || {};
    const who = input.who || {};
    const w = input.window || {};
    const from = parseYmd(w.from) ? w.from : "", to = parseYmd(w.to) ? w.to : "";
    const t = {
      goal: String(input.goal || "").trim().replace(/\s+/g, " ").slice(0, 160),
      destination: input.notSure ? "" : String(input.destination || "").trim().replace(/\s+/g, " ").slice(0, 80),
      who: { adults: Math.max(1, Math.min(12, parseInt(who.adults, 10) || 1)), kids: Math.max(0, Math.min(10, parseInt(who.kids, 10) || 0)), ages: String(who.ages || "").trim().slice(0, 40) },
      window: { from, to: from && to && to < from ? from : to, nights: Math.max(1, Math.min(60, parseInt(w.nights, 10) || 0)) || null },
      budget: Number(String(input.budget == null ? "" : input.budget).replace(/[$,\s]/g, "")) > 0 ? Math.round(Number(String(input.budget).replace(/[$,\s]/g, ""))) : null,
      airports: Array.isArray(input.airports) ? parseAirports(input.airports.join(" ")) : parseAirports(input.airports),
      priorities: (input.priorities || []).filter((p) => PRIORITIES[p]),
      packing: !!input.packing,
      staySorted: !!input.staySorted,
      template: input.template || null
    };
    if (t.who.kids && !t.priorities.includes("kids") && input.autoKids !== false) t.priorities.push("kids");
    return t;
  }
  // Plain-language pieces used in prompts and on the page. Never leaves a [placeholder].
  function txt(t) {
    const dest = t.destination || "not sure yet";
    const ad = `${t.who.adults} ${t.who.adults === 1 ? "adult" : "adults"}`;
    const kd = t.who.kids ? ` and ${t.who.kids} ${t.who.kids === 1 ? "kid" : "kids"}${t.who.ages ? ` (ages ${t.who.ages})` : ""}` : "";
    const who = ad + kd;
    const sameYear = t.window.from && t.window.to && t.window.from.slice(0, 4) === t.window.to.slice(0, 4);
    const when = t.window.from && t.window.to ? `flexible between ${fmtDay(t.window.from, !sameYear)} and ${fmtDay(t.window.to, true)}`
      : t.window.from ? `flexible, from ${fmtDay(t.window.from, true)}` : "flexible, dates open";
    const nights = t.window.nights ? `about ${t.window.nights} ${t.window.nights === 1 ? "night" : "nights"}` : "length open";
    const budget = t.budget ? `${money(t.budget)} total` : "no set budget yet";
    const airports = t.airports.length ? list(t.airports, "or") : "my nearest airports (ask me which)";
    const prio = t.priorities.length ? t.priorities.map((p) => PRIORITIES[p].toLowerCase()).join(", ") : "good value";
    const pax = t.who.adults + t.who.kids;
    return { dest, destOr: t.destination || "a few destinations that fit", who, when, nights, budget, airports, prio, pax, travelers: `${pax} ${pax === 1 ? "traveler" : "travelers"}` };
  }
  function tripLine(t) { const x = txt(t); return `${t.destination || "destination not decided"}, ${x.who}, ${x.when}, ${x.nights}, ${x.budget}, from ${x.airports}`; }

  // ---------- the trip agent team ----------
  const RULES = [
    "Research and draft only. Never book, buy, hold, or check out anything. I book and pay myself.",
    "Never ask for card numbers, passport numbers, logins, or one-time codes.",
    "Use airline and hotel sites and booking sites I know. If a deal looks far too good or a site is unfamiliar, flag it instead of recommending it.",
    "Give total prices with taxes and fees, and say when you checked. Prices change, so never promise a fare will hold or drop.",
    "If something is unclear, ask me one short question instead of guessing."
  ];
  function header(goal, t, name) {
    const x = txt(t);
    return [`You are my ${name}.`, `Trip goal: "${goal}"`, `Destination: ${x.dest}`, `Who is going: ${x.who}`, `Dates: ${x.when}, ${x.nights}`,
      `Budget: ${x.budget}`, `Home airports: ${x.airports}`, `What matters most: ${x.prio}`].join("\n");
  }
  function starter(goal, t, name, job, how, format) {
    return [header(goal, t, name), "", "Your job:", ...job.map((j) => "- " + j), "", "How to work:", ...how.map((h) => "- " + h), "", "Rules:", ...RULES.map((r) => "- " + r), "", "Format: " + format].join("\n");
  }
  const R = (name, cadence, trigger, text) => ({ name, cadence, trigger_type: trigger, prompt_template: text });
  const has = (t, p) => t.priorities.includes(p);

  const ROLES = {
    trip_coordinator: {
      name: "Trip Planner", kind: "visibility", priority: 1, sleep: "brief", line: "Keeps the checklist, budget, and next steps.", handoff: "sets the trip brief",
      safety: "Keep confirmation numbers, card details, and passport numbers out of the chat. Store them in your Vault.",
      purpose: () => "Keeps one trip checklist and the budget, tells you the next 3 steps, and writes your morning brief.",
      why: (t) => ["every trip needs one place that knows what is booked and what is next", t.budget ? `it keeps the trip inside ${money(t.budget)}` : "it helps you set a budget"],
      job: (t) => ["Keep one trip checklist using these phases: Dream, Dates, Flights, Stay, Extras, Booked, Packed, Go.",
        "Track the budget: what is booked, what is left, and what each remaining piece will likely cost.",
        "Each update: what moved, the next 3 actions, and any deadline in the next 7 days, like a free cancellation window or a check-in time.",
        "Pull what the other agents found into one short plan."],
      how: (t) => ["Ask what I have already booked before you suggest anything.", "Break tasks into steps of 15 to 30 minutes.", "When something is over budget, suggest the cheapest fix first."].concat(has(t, "kids") ? ["Plan around the kids: shorter travel days, early starts, and downtime."] : []),
      format: "Short headers and bullets. Under 150 words unless I ask for more.",
      routines: (g, t) => [R("Trip status", "Mon and Thu at 8:00 AM", "schedule", `Trip status for "${g}": what is booked, what is left, budget used versus ${txt(t).budget}, and the next 3 actions. Under 120 words.`),
        R("Deadline check", "Daily at 8:00 AM", "schedule", "List any trip deadline in the next 7 days: free cancellation windows, price holds, payment due dates, and check-in times. If there are none, say so in one line.")],
      first: (g, t) => { const x = txt(t); return t.destination
        ? `Here is my trip: ${tripLine(t)}. Give me a one-page plan: the best part of my window to go, a rough total for flights, stay, car, and food, where we should be based, and the first 5 steps in order.`
        : `Here is my trip: ${tripLine(t)}. I am not sure where to go yet. Suggest 3 destinations that fit ${x.who} and ${x.budget}, with a rough total for each and the best time in my window to go. Then list the first 5 steps in order.`; }
    },
    date_scout: {
      name: "Date Scout", kind: "action", priority: 2, sleep: "dates", line: "Finds cheaper dates and nearby airports.", handoff: "finds the best dates",
      safety: "Double-check every fare on the airline or booking site before you rely on it. Prices change by the hour.",
      purpose: () => "Finds the cheapest dates in your window and checks nearby airports on both ends.",
      why: (t) => ["flexible dates are one of the most reliable ways to pay less", t.airports.length > 1 ? `you can fly from ${list(t.airports, "or")}` : "nearby airports can be cheaper"],
      job: () => ["Use flexible-date tools, like the Google Flights date grid and price graph, to find the cheapest date pairs in my window.",
        "Compare all airports within a reasonable drive on both ends, and add parking, rideshare, or gas to the total.",
        "Point out shoulder-season dates (just before or after peak) and midweek departures that cost less.",
        "Flag school holidays, big events, or weather that change prices or plans."],
      how: () => ["Show results as a short table: dates, airports, lowest total fare, and the tradeoff.", "Always compare against my first-choice dates so I can see the savings.", "Say when you checked."],
      format: "A table of the top 3 date and airport combinations, then one recommendation. Under 150 words.",
      routines: (g, t) => [R("Date and airport scan", "Mondays at 7:00 AM", "schedule", `For "${g}": check my window (${txt(t).when}) from ${txt(t).airports}. List the 3 cheapest date pairs and airports, the total for ${txt(t).travelers}, and the change since last week.`)],
      first: (g, t) => { const x = txt(t); return `Find the 3 cheapest round-trip date pairs for ${x.travelers} from ${x.airports} to ${x.destOr}, ${x.when}, ${x.nights}. Include nearby airports on both ends and add ground costs. Show how much each saves compared with the most expensive of the three.`; }
    },
    fare_watcher: {
      name: "Fare Watcher", kind: "visibility", priority: 3, sleep: "fares", line: "Checks fares overnight and alerts you.", handoff: "flags fare drops",
      safety: "Alerts only. It should never book, hold, or enter payment details for you.",
      purpose: () => "Watches your saved routes and tells you when a fare drops or it is a good time to book.",
      why: () => ["fare alerts mean you hear about drops without checking every day", "it covers the 24-hour window after you book"],
      job: () => ["Track fares for my top 2 or 3 date pairs and airports.",
        "Each check: lowest total fare, the change since the last check, and how it compares with recent weeks (use the Google Flights price history when it is shown).",
        "Before I book, compare Google Flights with the airline's own site for the same flight.",
        "After I book: under the US DOT 24-hour rule, many US bookings made 7+ days out can be canceled for a full refund within 24 hours. Keep checking that day and tell me if the fare drops."],
      how: () => ["Tell me exactly which alerts to turn on in Google Flights or the airline's app.", "Use BOOK, WAIT, or WATCH with one reason.", "Never promise where a fare will go."],
      format: "Under 120 words.",
      routines: (g, t) => [R("Overnight fare check", "Nightly, or at 6:00 AM", "schedule", `Check fares for "${g}" from ${txt(t).airports} for my saved date pairs. Give the lowest total, the change since last check, and BOOK, WAIT, or WATCH with one reason.`),
        R("Booking-day watch", "Twice in the 24 hours after you book", "event", "I just booked a flight. Check the same flight's fare twice in the next 24 hours. If it drops and my booking qualifies for free cancellation, tell me the new price so I can cancel and rebook myself.")],
      first: (g, t) => `Set up fare tracking with me. List the exact routes, dates, and airports to track in Google Flights for ${txt(t).travelers}, and the airline sites to check by hand. Then give me today's lowest total fare for each as my starting price.`
    },
    stay_hunter: {
      name: "Stay Hunter", kind: "action", priority: 4, sleep: "stays", line: "Finds stays with the real total price.", handoff: "shortlists stays",
      safety: "Book on the hotel's own site or a booking site you know. Never pay a host by wire transfer, gift card, or a link outside the platform.",
      purpose: () => "Shortlists hotels and rentals that fit, with the real total after taxes and fees.",
      why: (t) => ["the stay is usually the biggest cost after flights", has(t, "kids") ? "it checks family rooms, kitchens, and pools" : "it compares the total after fees, not the teaser price"],
      job: (t) => ["Find 3 to 5 stays that fit who is going and the budget.",
        "Show the total with taxes and resort or cleaning fees, the cancellation policy, and the location tradeoff.",
        "Compare the hotel's or host's own site with booking sites for the same dates.",
        "Prefer free cancellation when prices are close, and recheck weekly for drops."].concat(has(t, "kids") ? ["Check family rooms, kitchens, cribs, and pools."] : []).concat(has(t, "comfort") ? ["Weigh reviews and comfort, not just price."] : []),
      how: () => ["Lead with the total for the whole stay.", "Say what you would give up with each cheaper option."],
      format: "A short table, then one pick and why. Under 150 words.",
      routines: (g, t) => [R("Stay price check", "Wednesdays at 7:00 AM", "schedule", `For "${g}": recheck my shortlisted stays and 2 new options. Total with fees, cancellation policy, and any drop since last week.`)],
      first: (g, t) => { const x = txt(t); return `Shortlist 3 stays in ${x.destOr} for ${x.who}, ${x.nights} in my window, that keep the whole trip within ${x.budget}. For each: total with fees, cancellation policy, and why it fits.`; }
    },
    deals_checker: {
      name: "Deal & Points Checker", kind: "action", priority: 5, sleep: "deals", line: "Checks points, card perks, and bundles.", handoff: "finds points and perks",
      safety: "Share program names and balances only. Never share card numbers, logins, or one-time codes.",
      purpose: () => "Checks whether points, card perks, or a bundle beat paying cash.",
      why: (t) => [has(t, "points") ? "you want to use points" : "points and card perks are easy to forget", "bundles sometimes beat booking each piece"],
      job: () => ["Compare cash versus points for flights and stays, using a value per point.",
        "Check perks I may already have: free checked bags, travel credits, companion fares, elite benefits, and trip insurance.",
        "Price bundles (flight plus hotel plus car) against booking each piece separately.",
        "Look for legit discounts, like memberships, warehouse club travel, and card travel portals, and note the catch."],
      how: () => ["I will tell you my points balances and the names of my cards.", "Show the math for each recommendation."],
      format: "A short list: piece of the trip, cash price, points option, best choice. Under 150 words.",
      routines: (g) => [R("Points and perks check", "Sundays at 6:00 PM", "schedule", `For "${g}": anything new on points, card perks, or bundles that beats what I have planned? Show the math. Under 120 words.`)],
      first: () => "Ask me for my points balances and the names of my travel cards (names only). Then tell me which parts of this trip to pay with points, which with cash, and whether a bundle is worth pricing."
    },
    itinerary_builder: {
      name: "Itinerary Builder", kind: "action", priority: 6, sleep: "itinerary", line: "Builds the day-by-day plan.", handoff: "drafts the days",
      safety: "Check opening hours, prices, and bookings on official sites before you go.",
      purpose: () => "Turns the trip into a day-by-day plan and flags what to book ahead.",
      why: () => ["it shows what needs booking ahead", "it keeps daily costs inside the budget"],
      job: (t) => ["Draft a day-by-day plan with a relaxed pace that fits who is going.",
        "Mark what needs booking ahead (tours, restaurants, rental car) and what can wait.",
        "Group activities by area to cut driving time.",
        "Keep a rough daily cost so the budget holds."].concat(has(t, "kids") ? ["Leave room for naps, early dinners, and pool time."] : []),
      how: () => ["Mix free and paid activities.", "Give one backup idea for bad weather."],
      format: "Day by day bullets. Under 200 words.",
      routines: (g) => [R("Itinerary refresh", "Fridays at 6:00 PM", "schedule", `Update the day-by-day plan for "${g}" with anything we booked this week, and list what still needs booking ahead.`)],
      first: (g, t) => { const x = txt(t); return `Draft a plan for ${x.destOr}, ${x.nights}, for ${x.who}: one main activity a day, free and low-cost options, and anything that should be booked ahead.`; }
    },
    packing_docs: {
      name: "Packing & Docs Helper", kind: "action", priority: 7, sleep: "prep", line: "Packing list, IDs, and check-in times.", handoff: "checks docs and bags",
      safety: "Never send photos or numbers of passports or IDs. Check entry rules on the official government site.",
      purpose: () => "Builds the packing list and checks IDs, documents, and check-in times.",
      why: (t) => [t.who.kids ? "packing for kids is a lot to remember" : "it catches missing documents early", "it reminds you about online check-in"],
      job: () => ["Build a packing list from the forecast, the activities, and who is going.",
        "List the IDs and documents each traveler needs, and point me to the official government site to confirm entry rules.",
        "Remind me about online check-in and baggage rules for my airline.",
        "Keep a short day-before checklist."],
      how: () => ["Tell me what to confirm on official sites. Do not ask me to send documents."],
      format: "A checklist grouped by person or bag.",
      routines: () => [R("Pre-trip check", "7 days and 1 day before you leave", "event", "Run my pre-trip check: documents, online check-in time, bags, chargers, medicines, and anything still unbooked.")],
      first: () => "Make a packing list and a documents checklist for this trip. Tell me what to confirm on official sites."
    }
  };
  const ROLE_IDS = Object.keys(ROLES);

  function tripAgent(plan, roleId, t) {
    t = t || plan.trip; const r = ROLES[roleId], g = plan.goal.statement;
    return {
      id: roleId + "-" + Math.random().toString(36).slice(2, 8), role_id: roleId, role: r.name, kind: r.kind,
      purpose: r.purpose(t), why: r.why(t), priority: r.priority,
      starter_prompt: starter(g, t, r.name, r.job(t), r.how(t), r.format),
      suggested_routines: r.routines(g, t), required_connections: [{ id: "web", label: "Web search", have: true }],
      first_task: r.first(g, t), status: "suggested", notes: ""
    };
  }

  // ---------- generate a trip plan ----------
  function goalFor(t) { return t.goal || (t.destination ? `Plan a trip to ${t.destination}` : "Plan a trip (destination open)"); }
  function generateTripPlan(input, now) {
    now = now ? new Date(now) : new Date();
    const t = normalizeTrip(input);
    const capacity = S.CAPACITY[input.capacity] ? input.capacity : "medium";
    const platform = S.PLATFORMS[input.platform] ? input.platform : "grok";
    const start = parseYmd(t.window.from), days = start ? (start - now) / DAY : 60;
    const horizon = days < 14 ? "days" : days < 90 ? "weeks" : "months";
    const goal = goalFor(t);
    const success = `Booked and ready to go${t.budget ? ` within ${money(t.budget)}` : ""}, with money saved along the way`;
    const ids = ROLE_IDS.filter((r) => (r !== "packing_docs" || t.packing) && (r !== "stay_hunter" || !t.staySorted));
    const iso = now.toISOString();
    const plan = {
      id: "plan-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), version: 1, kind: "trip",
      goal: { statement: goal, horizon, work_types: ["research", "ops"], inferred_work_types: [], other_work: "", available_tools: ["web"], capacity, success_criteria: success, domain: "trip", platform, status: "active", created_at: iso },
      workstreams: ["Dates and airports", "Fares and booking", t.staySorted ? "Staying with family or friends" : "Where to stay", "Points, perks, and bundles", "Day-by-day plan"].concat(t.packing ? ["Packing and documents"] : []),
      agents: [], scores: {}, created_at: iso, updated_at: iso,
      progress: { target: null, unit: "", direction: "up", start: null, log: [], milestones: [] },
      trip: Object.assign(t, { done: {}, items: defaultItems(t), depart: t.window.from || null })
    };
    plan.trip_line = tripLine(t);
    plan.agents = ids.map((r) => tripAgent(plan, r, t));
    return plan;
  }
  function defaultItems(t) {
    return [{ id: "flights", label: "Flights", kind: "flight" }].concat(t.staySorted ? [] : [{ id: "stay", label: "Stay", kind: "stay" }], [{ id: "car", label: "Rental car", kind: "car" }])
      .map((x) => Object.assign(x, { first: null, booked: null, booked_at: null }));
  }

  // ---------- quick-start trip templates (dates are relative to today) ----------
  function templates(now) {
    now = now ? new Date(now) : new Date();
    const y = now.getFullYear(), summer = now.getMonth() >= 5 ? y + 1 : y;
    const plus = (n) => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));
    const holidayYear = now.getMonth() === 11 && now.getDate() > 20 ? y + 1 : y;
    return [
      { id: "hawaii", label: "Plan a family trip to Hawaii", goal: "Plan a family trip to Hawaii", destination: "Hawaii (Maui or Oahu)", who: { adults: 2, kids: 2, ages: "6 and 9" },
        window: { from: `${summer}-06-12`, to: `${summer}-08-01`, nights: 7 }, budget: 6500, airports: "LAX, LGB, SNA", priorities: ["cheapest", "kids", "points"], packing: true },
      { id: "hawaii-may", hidden: true, label: "Go to Hawaii in May or June", goal: "Go to Hawaii in May or June", destination: "Hawaii (Maui or Oahu)", who: { adults: 2, kids: 2, ages: "6 and 9" },
        window: { from: `${now.getMonth() >= 4 ? y + 1 : y}-05-01`, to: `${now.getMonth() >= 4 ? y + 1 : y}-06-30`, nights: 7 }, budget: 6500, airports: "LAX, LGB, SNA", priorities: ["cheapest", "kids", "points"], packing: true },
      { id: "weekend", label: "Weekend getaway", goal: "Plan a weekend getaway", destination: "", notSure: true, who: { adults: 2, kids: 0 },
        window: { from: plus(14), to: plus(60), nights: 2 }, budget: 900, airports: "LAX, BUR", priorities: ["cheapest", "comfort"], packing: false },
      { id: "holidays", label: "Visit family for the holidays", goal: "Visit family for the holidays", destination: "Chicago", who: { adults: 2, kids: 1, ages: "4" },
        window: { from: `${holidayYear}-12-18`, to: `${holidayYear + 1}-01-03`, nights: 6 }, budget: 1800, airports: "LAX, BUR, ONT", priorities: ["cheapest", "points", "kids"], packing: true, staySorted: true }
    ];
  }

  // ---------- Price Buster checklist ----------
  const PHASES = [
    { id: "dream", name: "Dream", blurb: "Pick where and roughly when." },
    { id: "dates", name: "Dates", blurb: "Find the cheapest window." },
    { id: "flights", name: "Flights", blurb: "Watch fares, then book." },
    { id: "stay", name: "Stay", blurb: "Shortlist and book the stay." },
    { id: "extras", name: "Extras", blurb: "Points, perks, bundles, and the plan." },
    { id: "booked", name: "Booked", blurb: "Confirmations saved, still watching." },
    { id: "packed", name: "Packed", blurb: "Documents and bags." },
    { id: "go", name: "Go", blurb: "Enjoy it and log what you saved." }
  ];
  // tactic: true marks a money-saving move (worth more points). Only legit tactics belong here.
  const ITEMS = [
    { id: "d1", phase: "dream", agent: "trip_coordinator", title: "Pick 2 or 3 options", action: "Ask your Trip Planner for options that fit who is going, with a rough total for each." },
    { id: "d2", phase: "dream", agent: "trip_coordinator", title: "Set a real budget", action: "Write down a total you are comfortable with for flights, stay, car, and food, plus a 10% buffer." },
    { id: "d3", phase: "dream", agent: "date_scout", tactic: true, title: "Check shoulder season", action: "Ask when shoulder season is for your destination, just before or after peak. Prices are often lower and crowds smaller." },
    { id: "t1", phase: "dates", agent: "date_scout", tactic: true, title: "Use the cheapest-days calendar", action: "In Google Flights, open the date grid or price graph for your route and note the 3 cheapest date pairs in your window." },
    { id: "t2", phase: "dates", agent: "date_scout", tactic: true, title: "Check nearby airports", action: "Compare every airport within a reasonable drive on both ends. Add parking or rideshare before you decide." },
    { id: "t3", phase: "dates", agent: "date_scout", tactic: true, title: "Shift a day or two", action: "See what you save by leaving a day earlier or later, or flying midweek." },
    { id: "f1", phase: "flights", agent: "fare_watcher", tactic: true, title: "Turn on fare alerts", action: "Turn on price tracking in Google Flights, and in the airline's app if it has one, for your top 2 date pairs." },
    { id: "f2", phase: "flights", agent: "fare_watcher", title: "Log the first price you see", action: "Add today's best fare to the savings tracker so you can see what you save." },
    { id: "f3", phase: "flights", agent: "fare_watcher", tactic: true, title: "Compare with the airline's own site", action: "Open the same flight on the airline's site before you book. Prices can differ, and booking direct can make changes easier." },
    { id: "f4", phase: "flights", agent: "fare_watcher", tactic: true, title: "Know the 24-hour rule", action: "Under the US DOT 24-hour rule, many US bookings made 7+ days out can be canceled for a full refund within 24 hours, or held without paying, depending on the airline. Check the airline's policy when you book. If the fare drops in that window, cancel and rebook." },
    { id: "s1", phase: "stay", agent: "stay_hunter", title: "Shortlist 3 stays", action: "Ask for 3 options with the total after taxes and fees, the cancellation policy, and the location tradeoff." },
    { id: "s2", phase: "stay", agent: "stay_hunter", tactic: true, title: "Check the hotel's own site", action: "Compare the hotel's own site with booking sites for the same dates. Direct rates can match or beat them and may add perks." },
    { id: "s3", phase: "stay", agent: "stay_hunter", tactic: true, title: "Prefer free cancellation", action: "When prices are close, pick a refundable rate so you can rebook if the price drops. Recheck weekly." },
    { id: "e1", phase: "extras", agent: "deals_checker", tactic: true, title: "Check points and card perks", action: "List your points balances and card travel perks, like free bags and credits. Ask whether points or cash is better for each piece." },
    { id: "e2", phase: "extras", agent: "deals_checker", tactic: true, title: "Price a bundle", action: "Compare a flight plus hotel (plus car) bundle with booking each piece. Keep whichever total is lower." },
    { id: "e3", phase: "extras", agent: "itinerary_builder", title: "Draft the day-by-day plan", action: "Get a relaxed day-by-day plan and a list of what to book ahead." },
    { id: "b1", phase: "booked", agent: "trip_coordinator", title: "Book it yourself", action: "You book and pay on the airline's or hotel's site, or a booking site you know. Log the booked price in the savings tracker." },
    { id: "b2", phase: "booked", agent: "trip_coordinator", title: "Save confirmations in the Vault", action: "Keep confirmation numbers in your ORKr Vault, not in agent chats." },
    { id: "b3", phase: "booked", agent: "fare_watcher", tactic: true, title: "Keep watching after you book", action: "Have the Fare Watcher recheck during the 24-hour window, and recheck refundable stays weekly. Rebook if the price drops." },
    { id: "p1", phase: "packed", agent: "packing_docs", title: "Check IDs and documents", action: "Confirm IDs and any entry rules on official government sites." },
    { id: "p2", phase: "packed", agent: "packing_docs", title: "Make the packing list", action: "Get a list based on the forecast and what you are doing." },
    { id: "p3", phase: "packed", agent: "trip_coordinator", title: "Set check-in reminders", action: "Add online check-in to your reminders, usually 24 hours before the flight." },
    { id: "g1", phase: "go", agent: "trip_coordinator", title: "Use the morning brief on travel days", action: "Read the Trip Planner's brief: flight status, weather, and the plan for the day." },
    { id: "g2", phase: "go", agent: "trip_coordinator", title: "Log the final prices", action: "Fill in what you paid so your total saved is final." }
  ];
  const POINTS = (it) => (it.tactic ? 15 : 10);
  const LEVELS = [[0, "Daydreamer"], [10, "Deal Seeker"], [35, "Fare Hawk"], [65, "Price Buster"], [100, "Trip Boss"]];
  function helperFor(plan, roleId) {
    const a = plan.agents.find((x) => x.role_id === roleId) || plan.agents.find((x) => x.role_id === "trip_coordinator") || plan.agents[0];
    return a ? { id: a.id, role_id: a.role_id, name: a.role } : { id: null, role_id: roleId, name: ROLES[roleId].name };
  }
  function checklist(plan) {
    const t = plan.trip, done = t.done || {};
    const items = ITEMS.filter((it) => !(t.staySorted && it.phase === "stay")).map((it) => Object.assign({}, it, { points: POINTS(it), done: !!done[it.id], helper: helperFor(plan, it.agent) }));
    const phases = PHASES.filter((p) => items.some((i) => i.phase === p.id)).map((p) => {
      const its = items.filter((i) => i.phase === p.id), n = its.filter((i) => i.done).length;
      return Object.assign({}, p, { items: its, done: n, total: its.length, complete: n === its.length });
    });
    const max = items.reduce((s, i) => s + i.points, 0), pts = items.filter((i) => i.done).reduce((s, i) => s + i.points, 0);
    const pct = Math.round((pts / max) * 100);
    const level = LEVELS.filter(([m]) => pct >= m).pop()[1];
    const current = phases.find((p) => !p.complete) || null;
    return { phases, items, points: pts, max, pct, level, current, stamps: phases.filter((p) => p.complete).length, tactics: items.filter((i) => i.tactic) };
  }
  function toggleItem(plan, id, on, now) {
    const before = checklist(plan), it = before.items.find((i) => i.id === id); if (!it) return null;
    plan.trip.done = plan.trip.done || {};
    if (on) plan.trip.done[id] = (now ? new Date(now) : new Date()).toISOString(); else delete plan.trip.done[id];
    const after = checklist(plan), ph = after.phases.find((p) => p.id === it.phase);
    return { item: it, points: on ? it.points : -it.points, stamped: !!(on && ph.complete && !before.phases.find((p) => p.id === it.phase).complete), phase: ph, levelUp: after.level !== before.level && on ? after.level : null };
  }

  // ---------- savings tracker ----------
  const num = (v) => { if (v === "" || v == null) return null; const n = Number(String(v).replace(/[$,\s]/g, "")); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; };
  function items(plan) { return plan.trip.items || (plan.trip.items = []); }
  function addItem(plan, label, kind) {
    const l = String(label || "").trim().slice(0, 40); if (!l) return null;
    const it = { id: "i" + Math.random().toString(36).slice(2, 8), label: l, kind: kind || "other", first: null, booked: null, booked_at: null };
    items(plan).push(it); return it;
  }
  function removeItem(plan, id) { plan.trip.items = items(plan).filter((x) => x.id !== id); }
  function setFirst(plan, id, v) { const it = items(plan).find((x) => x.id === id); if (it) it.first = num(v); return it; }
  function book(plan, id, price, now) {
    const it = items(plan).find((x) => x.id === id); const p = num(price); if (!it || p == null) return null;
    it.booked = p; it.booked_at = (now ? new Date(now) : new Date()).toISOString();
    if (it.first == null) it.first = p;
    return { item: it, saved: it.first - it.booked };
  }
  function unbook(plan, id) { const it = items(plan).find((x) => x.id === id); if (it) { it.booked = null; it.booked_at = null; } return it; }
  // Math is shared with the other packs (tracker.js, "savings" mode).
  const TR = typeof module === "object" && module.exports ? require("./tracker.js") : self.OrkrTracker;
  function savings(plan) { return TR.summarize({ mode: "savings", items: items(plan), target: plan.trip.budget || null }); }

  // ---------- trip milestones for Reminders / .ics ----------
  function milestones(plan, now) {
    now = now ? new Date(now) : new Date();
    const t = plan.trip, out = [], dest = t.destination || "your trip", key = (k) => `${plan.id}:trip:${k}`;
    const at = (d, h, m) => { const x = new Date(d); x.setHours(h, m || 0, 0, 0); return x; };
    const loc = (d) => `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const anyBooked = items(plan).some((x) => x.kind === "flight" && x.booked != null);
    if (!anyBooked) {
      const mon = new Date(now); mon.setDate(mon.getDate() + ((8 - mon.getDay()) % 7 || 7));
      out.push({ sourceKey: key("fares"), title: `Check fares: ${dest}`, when: loc(at(mon, 8)), repeat: "weekly", minutes: 10, details: "Read the Fare Watcher's update. Log any better price in the savings tracker." });
    }
    items(plan).forEach((x) => {
      if (x.kind !== "flight" || !x.booked_at) return;
      const b = new Date(x.booked_at), close = new Date(b.getTime() + DAY - 60 * 60000);
      const dep = parseYmd(t.depart);
      if (close > now && (!dep || dep - b >= 7 * DAY)) out.push({ sourceKey: key(`cancel:${x.id}`), title: `Cancellation window closes soon: ${x.label}`, when: loc(close), repeat: "none", minutes: 60,
        details: "If your booking qualifies for the US DOT 24-hour rule, this is your last hour to cancel for a full refund. Check the fare once more first." });
    });
    const dep = parseYmd(t.depart);
    if (dep && dep > now) {
      const minus = (n, h) => at(new Date(dep.getFullYear(), dep.getMonth(), dep.getDate() - n), h);
      if (minus(7, 19) > now) out.push({ sourceKey: key("docs"), title: `Check documents and start packing: ${dest}`, when: loc(minus(7, 19)), repeat: "none", minutes: 30, details: "IDs, entry rules on official sites, and the packing list." });
      if (minus(1, 9) > now) out.push({ sourceKey: key("checkin"), title: `Online check-in: ${dest}`, when: loc(minus(1, 9)), repeat: "none", minutes: 15, details: "Online check-in usually opens 24 hours before the flight. Check your airline's time." });
      out.push({ sourceKey: key("go"), title: `Trip day: ${dest}`, when: loc(at(dep, 6)), repeat: "none", minutes: 60, details: "Read the Trip Planner's morning brief. Have a great trip." });
    }
    return out;
  }

  // ---------- While You Sleep: trip overnight routines (plug into the combined builder) ----------
  const sleepIntro = (role, g, plan) => `You are my ${role}. Goal: ${g}.${plan && plan.trip_line ? ` Trip: ${plan.trip_line}.` : ""}`;
  Object.assign(S.SLEEP, {
    fares: { name: "Overnight Fare Check", cadence: "Nightly, or at 6 AM", inc: "Fare changes and any drop worth acting on", text: (g, s, role, plan) => `${sleepIntro(role, g, plan)}

Overnight task:
Check current fares for my saved routes and date pairs, on Google Flights and on the airlines' own sites.

Return:
- Lowest total fare for each date pair and airport, and when you checked
- Change since the last check
- BOOK, WAIT, or WATCH, with one reason

If you cannot check live prices, say so and tell me exactly what to look up. Keep it under 120 words.` },
    dates: { name: "Overnight Date and Airport Scan", cadence: "2 or 3 nights a week", inc: "Cheaper dates or airports found", text: (g, s, role, plan) => `${sleepIntro(role, g, plan)}

Overnight task:
Scan my date window and nearby airports on both ends for cheaper combinations, including shoulder-season and midweek dates.

Return:
- The 3 cheapest date and airport combinations, with totals including ground costs
- How each compares with my first-choice dates
- One recommendation

Keep it under 120 words. Say when you checked.` },
    stays: { name: "Overnight Stay Scan", cadence: "2 or 3 nights a week", inc: "Stay prices and new options", text: (g, s, role, plan) => `${sleepIntro(role, g, plan)}

Overnight task:
Recheck my shortlisted stays and look for up to 2 new ones that fit.

Return:
- Total price with taxes and fees for each, and any change
- Cancellation policy for each
- One pick and why

Keep it under 120 words. Flag any site or deal that looks suspicious.` },
    itinerary: { name: "Overnight Itinerary Prep", cadence: "2 nights a week", inc: "Plan updates and what to book ahead", text: (g, s, role, plan) => `${sleepIntro(role, g, plan)}

Overnight task:
Update the day-by-day plan with anything booked or decided since last time.

Return:
- Changes to the plan, by day
- What still needs booking ahead, with the latest sensible date to book
- A rough daily cost check against the budget

Keep it under 120 words.` },
    deals: { name: "Points and Perks Check", cadence: "Weekly, Sunday night", inc: "Points or perks worth using", text: (g, s, role, plan) => `${sleepIntro(role, g, plan)}

Overnight task:
Check whether points, card perks, or a bundle now beat paying cash for any part of this trip.

Return:
- Each piece of the trip: cash price, points option, best choice
- Any perk I am not using yet
- One action for this week

Show the math. Keep it under 120 words.` }
  });
  Object.assign(S.SLEEP_FOR_ROLE, { trip_coordinator: "brief", date_scout: "dates", fare_watcher: "fares", stay_hunter: "stays", deals_checker: "deals", itinerary_builder: "itinerary", packing_docs: "prep" });
  Object.assign(S.SLEEP_STEP, { fares: (n) => `Ensure the ${n} has checked tonight's fares`, dates: (n) => `Ensure the ${n} has scanned dates and airports`, stays: (n) => `Ensure the ${n} has rechecked stays`, deals: (n) => `Ensure the ${n} has checked points and perks`, itinerary: (n) => `Ensure the ${n} has updated the day-by-day plan` });
  ROLE_IDS.forEach((r) => { S.HANDOFF[r] = ROLES[r].handoff; S.ROLE_LINE[r] = ROLES[r].line; S.AGENT_SAFETY[r] = ROLES[r].safety; });

  // ---------- export ----------
  function markdown(plan) {
    const t = plan.trip, x = txt(t), c = checklist(plan), sv = savings(plan), L = [];
    L.push("## Trip", `- **Destination:** ${x.dest}`, `- **Who is going:** ${x.who}`, `- **Dates:** ${x.when}, ${x.nights}`, `- **Budget:** ${x.budget}`, `- **Home airports:** ${x.airports}`, `- **What matters most:** ${x.prio}`,
      "", "_Your agents research and draft. You book and pay yourself. ORKr never buys anything._", "");
    L.push(`## Price Buster checklist (${c.points} of ${c.max} points, ${c.level})`);
    c.phases.forEach((p) => { L.push("", `### ${p.name}${p.complete ? " (stamped)" : ""}`); p.items.forEach((i) => L.push(`- [${i.done ? "x" : " "}] **${i.title}**${i.tactic ? " (money saver)" : ""}: ${i.action} _Helper: ${i.helper.name}._`)); });
    L.push("", "## Savings tracker", "", "| Item | First price seen | Booked price | Saved |", "| --- | --- | --- | --- |");
    items(plan).forEach((i) => L.push(`| ${i.label} | ${i.first != null ? money(i.first) : "-"} | ${i.booked != null ? money(i.booked) : "not booked"} | ${i.booked != null && i.first != null ? money(i.first - i.booked) : "-"} |`));
    L.push("", `**Total saved:** ${money(sv.saved)}. **Booked so far:** ${money(sv.spent)}${sv.budget ? ` of ${money(sv.budget)} budget` : ""}.`);
    return L;
  }

  S.registerPack({
    id: "trip", roleIds: ROLE_IDS, end: "You book & pay",
    roleName: (r) => (ROLES[r] ? ROLES[r].name : r),
    agentFor: (plan, roleId) => tripAgent(plan, roleId),
    // Templates and featured chips pass { pack: "trip", trip: {...} } through S.generatePlan.
    generate: (input) => generateTripPlan(Object.assign({}, input.trip || input, { goal: input.goal || (input.trip && input.trip.goal), capacity: input.capacity, platform: input.platform })),
    markdown,
    safety: () => ["Your agents research and draft. You book and pay yourself, on sites you trust. ORKr never buys anything.",
      "Watch for fake travel deal sites: prices far below everyone else, countdown pressure, a web address you do not recognize, or a request to pay by wire, gift card, or crypto. Book on the airline's or hotel's own site, or a booking site you already know.",
      "Keep passport numbers and confirmation codes out of agent chats. Store them in your Vault instead."]
  });

  return { PRIORITIES, ROLES, ROLE_IDS, PHASES, ITEMS, LEVELS, normalizeTrip, txt, tripLine, generateTripPlan, templates, checklist, toggleItem, addItem, removeItem, setFirst, book, unbook, savings, milestones, markdown, money, parseAirports, fmtDay, ymd };
});
