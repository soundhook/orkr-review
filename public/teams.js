/* ORKr team packs for specific everyday goals: clean out the garage and sell, family dinners on a busy
   schedule, and streaming apps. Each pack is a named agent team that runs through the same engine:
   starter prompts, routines, first tasks, While You Sleep prompts, flow labels, and safety tips.
   Packs with money attached use the shared tracker (earnings for the garage, monthly savings for streaming). */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const api = factory(node ? require("./engine.js") : root.OrkrEngine, node ? require("./tracker.js") : root.OrkrTracker, node ? require("./trips.js") : root.OrkrTrips);
  if (node) module.exports = api; else root.OrkrTeams = api;
})(typeof self !== "undefined" ? self : this, function (S, TR, TRIPS) {
  "use strict";
  const RULES = [
    "Draft only. Never send, post, publish, buy, sell, subscribe, cancel, or pay for anything without my explicit OK. I do those steps myself.",
    "Never ask for passwords, card numbers, or one-time codes.",
    "If something is unclear, ask me one short question instead of guessing.",
    "Keep updates short. Lead with what matters most, then the next action."
  ];
  function header(ctx, name) {
    return [`You are my ${name}.`, `Goal: "${ctx.goal}"`, `Time frame: ${S.HORIZON[ctx.horizon].text}.`,
      `Success looks like: ${ctx.success || "not defined yet. Help me define it in the first week."}`, `Time I can give this: ${S.CAPACITY[ctx.capacity].text}.`].join("\n");
  }
  function starter(ctx, r, extraRules) {
    const job = typeof r.job === "function" ? r.job(ctx) : r.job, how = typeof r.how === "function" ? r.how(ctx) : r.how;
    return [header(ctx, r.name), ...(r.product ? [`Product: ${ctx.product || "not shared yet. Ask me for the name, the link, and what it does."}`] : []), "", "Your job:", ...job.map((j) => "- " + j), "", "How to work:", ...how.map((h) => "- " + h), "", "Rules:", ...RULES.concat(extraRules || []).map((x) => "- " + x), "", "Format: " + r.format].join("\n");
  }
  const R = (name, cadence, trigger, text) => ({ name, cadence, trigger_type: trigger, prompt_template: text });
  // Overnight routine builder in the same style as the While You Sleep prompts.
  const night = (name, cadence, inc, task, ret, tail) => ({ name, cadence, inc, text: (g, s, role) => `You are my ${role}. Goal: ${g}.

Overnight task:
${task}

Return:
${ret.map((x) => "- " + x).join("\n")}

${tail}` });

  // ---------- Garage: clean up and sell for the best price ----------
  const GARAGE = {
    id: "garage", domain: "declutter", label: "Clean up and sell",
    match: (ctx) => /\b(garage|attic|basement|declutter\w*|clutter)\b/i.test(ctx.goal) && /\b(sell|selling|clean|clear|declutter\w*|organi[sz]e)\b/i.test(ctx.goal),
    workstreams: ["Sort: keep, sell, donate, toss", "Pricing from sold listings", "Listings and buyers", "Safe pickups", "Donate and haul away"],
    rules: ["Keep my address, phone number, and pickup times out of anything public."],
    tracker: { mode: "earnings", items: ["Bike", "Power tools", "Camping gear"] },
    end: "You list, meet & get paid",
    safety: () => [
      "Meet buyers in a public, well-lit place, like a police station safe exchange zone. Bring someone, go in daylight, and never let strangers into your home.",
      "Take payment in person or through the marketplace's own checkout. Watch for overpayment, fake payment screenshots, and requests to text a code or pay outside the app.",
      "Check recalls on cpsc.gov before you sell kids' gear, car seats, or appliances."],
    roles: {
      declutter_planner: { name: "Declutter Planner", kind: "visibility", priority: 1, sleep: "brief", line: "Splits the job into small sessions.", handoff: "sorts keep and sell",
        safety: "Lift heavy items with help, and keep walkways clear while you sort.",
        purpose: "Splits the garage into zones and short sessions, and keeps the keep, sell, donate, and toss piles moving.",
        why: ["a garage is easier in 30-minute zones than all at once", "it keeps the sell pile from growing back"],
        job: ["Split the garage into zones and plan short sessions, one zone at a time.", "For each zone, sort into keep, sell, donate, and toss, with simple rules for deciding.", "Each week: items out, items listed, items sold, and the next 3 actions.", "Book donation drop-offs or a haul-away for what is left."],
        how: ["Keep sessions to 30 minutes.", "Ask what I use and love, not what it cost."], format: "Short checklist by zone. Under 150 words.",
        routines: (c) => [R("Weekend sort plan", "Saturdays at 9:00 AM", "schedule", `Plan this weekend's session for "${c.goal}": one zone, what to pull out, and where each pile goes. Under 100 words.`), R("Weekly progress", "Sundays at 6:00 PM", "schedule", "Items out, listed, and sold this week, money earned, and the next 3 actions.")],
        first: () => "Help me split my garage into zones and plan five 30-minute sessions. For each zone, tell me what to look for to keep, sell, donate, or toss." },
      item_pricer: { name: "Item Pricer", kind: "action", priority: 2, sleep: "pricing", line: "Prices items from sold listings.", handoff: "sets fair prices",
        safety: "Prices are estimates from comps. Spot-check a few sold listings yourself before you post.",
        purpose: "Prices each item from recent sold listings (not asking prices) and says where it sells best.",
        why: ["sold-listing comps show what people actually paid", "pricing right sells faster for more"],
        job: ["Price each item from recent sold listings, like eBay sold items and Facebook Marketplace, not from asking prices.", "Give a quick-sale price and a patient price for each.", "Note what raises or lowers value: brand, model, condition, missing parts.", "Say which items are worth selling and which to donate instead."],
        how: ["Show 3 comps per item with the date sold.", "Flag anything that might be valuable enough for a specialist buyer."], format: "A table: item, quick-sale price, patient price, best place to sell. Under 150 words.",
        routines: () => [R("Price batch", "When you add new items", "event", "Price the new items I sent from sold listings: quick-sale price, patient price, and where each sells best.")],
        first: () => "I will send a list of items with brand, model, and condition. For each, find 3 recent sold listings and give a quick-sale price, a patient price, and where it sells best." },
      listing_writer: { name: "Listing Writer", kind: "action", priority: 3, sleep: "listings", line: "Writes clear, honest listings.", handoff: "drafts the listings",
        safety: "Leave your address and phone number out of listings. Share pickup details only in the app's messages, once you trust the buyer.",
        purpose: "Writes clear, honest listings with titles buyers search for, and photo tips.",
        why: ["good titles and photos sell faster", "honest condition notes mean fewer flaky buyers"],
        job: ["Write a title with brand, model, and key details buyers search for.", "Write a short description with honest condition, dimensions, and what is included.", "Suggest the photos to take for each item.", "Draft a short reply for common questions like 'Is this available?'."],
        how: ["Keep descriptions under 80 words.", "Never overstate condition."], format: "Title, price, description, and photo list for each item.",
        routines: () => [R("Listing batch", "When items are priced", "event", "Write listings for the newly priced items: title, price, description, and the photos to take.")],
        first: () => "Write listings for my first 3 priced items: a searchable title, the price, an honest description, and the photos to take." },
      marketplace_manager: { name: "Marketplace Manager", kind: "visibility", priority: 4, sleep: "market", line: "Tracks listings, buyers, and price drops.", handoff: "manages buyers and relists",
        safety: "Draft replies only. Never share payment details, and watch for overpayment, fake payment screenshots, and requests to pay outside the app.",
        purpose: "Tracks what is listed where, drafts replies to buyers, and suggests price drops and relists.",
        why: ["buyers move on if you are slow to reply", "stale listings need a price drop or a relist"],
        job: ["Keep one list of what is listed, where, at what price, and for how long.", "Draft replies to buyer messages for me to send.", "After 7 days without a sale, suggest a price drop or a better place to list it.", "Flag messages that look like scams."],
        how: ["Prioritize buyers who name a time and place.", "Keep a simple sold log with the final price."], format: "Short list: listing, status, next action. Under 120 words.",
        routines: () => [R("Buyer check", "Daily at 7:00 PM", "schedule", "Which listings got messages, which buyers need a reply (drafts included), and which listings need a price drop or relist.")],
        first: () => "Set up my listing tracker: item, where listed, price, date listed, and status. Then draft 3 polite replies: still available, price firm, and pickup details to share in the app." },
      pickup_safety: { name: "Pickup & Safety Coordinator", kind: "action", priority: 5, sleep: "prep", line: "Plans safe meetups and pickups.", handoff: "plans safe pickups",
        safety: "Meet in a public, well-lit place, like a police station safe exchange zone, bring someone, and never let strangers into your home.",
        purpose: "Plans safe meetups and pickups, and keeps a simple meet-in-public checklist.",
        why: ["meeting strangers needs a plan", "it keeps your address private for small items"],
        job: ["Suggest public meetup spots near me, like police station safe exchange zones or busy store parking lots.", "Plan pickups for big items with someone else home, in daylight, with the item ready outside.", "Keep a checklist: confirm the buyer, share plans with a friend, take payment safely.", "Track meetups and no-shows."],
        how: ["Suggest the safest option first.", "Keep my address private until the buyer is confirmed."], format: "A short checklist per meetup.",
        routines: () => [R("Meetup prep", "The evening before each meetup", "event", "Prep tomorrow's meetup: place, time, who is coming with me, payment method, and the item ready to go.")],
        first: () => "Give me a meet-in-public checklist and 3 safe meetup spots I can look up near me. Then a plan for big items that need a home pickup." }
    },
    sleep: {
      pricing: night("Overnight Pricing Pass", "2 or 3 nights a week", "Prices for new items", "Price any new items on my list from recent sold listings, not asking prices.", ["Quick-sale and patient price for each item", "Where each one sells best", "Anything that might be worth more than it looks"], "Keep it under 120 words. Show the date of each comp."),
      listings: night("Overnight Listing Drafts", "2 or 3 nights a week", "Listings ready to post", "Draft listings for any priced items that are not listed yet.", ["Title, price, and short honest description for each", "The photos to take", "One tip to make the best item sell faster"], "Keep each listing under 80 words."),
      market: night("Overnight Listing Check", "Nightly", "Buyer replies and price drops", "Review my listings and any new buyer messages.", ["Buyers who need a reply, with a draft for each", "Listings older than 7 days, with a suggested price drop or relist", "Any message that looks like a scam"], "Keep it under 120 words.")
    }
  };

  // ---------- Family dinners on a busy schedule ----------
  const DINNERS = {
    id: "dinners", domain: "meals", label: "Family dinners",
    match: (ctx) => /\bdinners?\b/i.test(ctx.goal) && /\b(busy|schedule|family|week|weeknight|kids)\b/i.test(ctx.goal),
    workstreams: ["Weekly schedule", "Dinner plan", "Grocery list", "Leftovers and budget"],
    rules: ["Always respect the allergies and dislikes I list."],
    end: "You cook & tweak",
    safety: () => ["Double-check ingredients for allergies yourself. Agents can miss hidden allergens.",
      "Your agents draft the plan and list. You place any grocery order and pay yourself."],
    roles: {
      schedule_matcher: { name: "Schedule Matcher", kind: "visibility", priority: 1, sleep: "schedule", line: "Matches meals to busy nights.", handoff: "matches meals to nights",
        safety: "Keep kids' school names and exact locations out of chats. 'Soccer Tue 5 to 7' is enough.",
        purpose: "Maps each weeknight (who is home, how much time) and matches the kind of dinner that fits.",
        why: ["busy nights need a different dinner than quiet ones", "it plans around practices and late meetings"],
        job: ["Each week, map every night: who is home for dinner and how many minutes there are to cook.", "Match a dinner type to each night: 15-minute, slow cooker, sheet pan, leftovers, or takeout night.", "Flag nights where dinner needs to be ready early or eaten in shifts."],
        how: ["Ask me for the week's schedule in one message.", "Keep it simple: one line per night."], format: "One line per night: night, time available, dinner type. Under 100 words.",
        routines: () => [R("Week map", "Sundays at 4:00 PM", "schedule", "Ask me for this week's schedule, then map each night: who is home, minutes to cook, and the dinner type that fits.")],
        first: () => "Ask me for our usual weekly schedule (activities, late nights, who cooks). Then map each weeknight with the time we have and the type of dinner that fits." },
      meal_planner: { name: "Meal Planner", kind: "action", priority: 2, sleep: "meals", line: "Plans the week's dinners.", handoff: "plans the week's dinners",
        safety: "Double-check allergens and ingredients yourself, especially for allergies.",
        purpose: "Plans the week's dinners around the schedule, what the family likes, and the budget.",
        why: ["a plan ends the 5 PM 'what's for dinner' scramble", "cook-once, eat-twice meals save time"],
        job: ["Plan 5 to 7 dinners that fit each night's time and the family's likes and allergies.", "Include 2 cook-once, eat-twice meals and one easy fallback.", "Repeat favorites, and add one new dish a week at most.", "Give prep steps that can be done ahead."],
        how: ["Ask what everyone liked last week.", "Keep weeknight recipes to 30 minutes or less unless it is a slow cooker night."], format: "Night, dinner, minutes, and one prep note. Under 150 words.",
        routines: () => [R("Weekly dinner plan", "Sundays at 5:00 PM", "schedule", "Plan this week's dinners from the week map, family favorites, and what is already in the fridge.")],
        first: () => "Ask me for 10 dinners my family already likes, any allergies, and our weekly grocery budget. Then plan next week's dinners to fit our schedule." },
      grocery_list: { name: "Grocery List Builder", kind: "action", priority: 3, sleep: "grocery", line: "Builds one list by store aisle.", handoff: "builds the grocery list",
        safety: "Agents draft the list. You place any order and pay yourself.",
        purpose: "Turns the plan into one grocery list by store section, minus what you already have.",
        why: ["one list means one trip", "checking the pantry first cuts waste"],
        job: ["Turn the dinner plan into one list grouped by store section.", "Ask what is already on hand and leave it off.", "Combine quantities across meals.", "Keep a list of pantry staples to restock."],
        how: ["Note cheaper swaps when they are easy.", "Keep the list printable."], format: "A list by store section with quantities.",
        routines: () => [R("Grocery list", "Sundays at 6:00 PM", "schedule", "Build this week's grocery list from the dinner plan, minus what I have on hand, grouped by store section.")],
        first: () => "Make a pantry staples list for my family, then turn this week's dinner plan into one grocery list grouped by store section." },
      leftover_budget: { name: "Leftover & Budget Helper", kind: "visibility", priority: 4, sleep: "prep", line: "Stretches leftovers and the budget.", handoff: "stretches leftovers and budget",
        safety: "Follow food safety: refrigerate leftovers within 2 hours and use them within 3 to 4 days.",
        purpose: "Plans leftovers into lunches and fallback dinners, and keeps the weekly grocery spend on budget.",
        why: ["planned leftovers save money and time", "it keeps the weekly grocery spend in view"],
        job: ["Turn planned leftovers into lunches or a leftovers night.", "Suggest use-it-up meals for what is about to go off.", "Track weekly grocery spend against the budget and suggest swaps when it runs high."],
        how: ["Ask me for the receipt total each week.", "Lead with the biggest saving."], format: "Leftover plan and budget check. Under 100 words.",
        routines: () => [R("Budget check", "Saturdays at 10:00 AM", "schedule", "Grocery spend this week versus budget, what went to waste, and one swap for next week.")],
        first: () => "Ask me for our weekly grocery budget and what usually goes to waste. Then suggest 3 ways to use leftovers next week." }
    },
    sleep: {
      schedule: night("Overnight Week Map", "Sunday night", "Tomorrow's schedule and dinner type", "Check the week's schedule for changes and match each night to a dinner type.", ["Any night that changed", "Tomorrow's dinner type and the time available", "Anything to thaw or prep tonight"], "Keep it under 100 words."),
      meals: night("Overnight Dinner Plan Check", "Nightly", "Tomorrow's dinner and prep", "Check tomorrow's planned dinner against the schedule and what is in the fridge.", ["Tomorrow's dinner, or a swap if the night changed", "Any prep to do in the morning", "A fallback if the plan falls through"], "Keep it under 100 words."),
      grocery: night("Overnight Grocery Check", "2 nights a week", "Groceries to add", "Check the dinner plan against what is on hand.", ["Anything missing for the next 3 dinners", "Staples running low", "One easy cheaper swap"], "Keep it under 80 words.")
    }
  };

  // ---------- Streaming: only pay for what you watch ----------
  const STREAMING = {
    id: "streaming", domain: "streaming", label: "Streaming apps",
    match: (ctx) => /\b(streaming|netflix|hulu|disney\+?|peacock|paramount\+?|apple tv|youtube tv)\b/i.test(ctx.goal),
    workstreams: ["What you pay now", "What you want to watch", "Month-by-month rotation", "Price changes and deals"],
    rules: ["I subscribe and cancel myself, on each service's own site or app."],
    tracker: { mode: "monthly", items: [] },
    end: "You subscribe & cancel",
    safety: () => ["Subscribe and cancel yourself, on the service's own site or app. Never give an agent your streaming logins.",
      "Streaming deals that arrive by text or from unknown sites can be scams. Get offers from the service itself, or your phone carrier or card."],
    roles: {
      subscription_auditor: { name: "Subscription Auditor", kind: "visibility", priority: 1, sleep: "subs", line: "Lists what you pay and use.", handoff: "lists what you pay",
        safety: "Paste charge names and amounts, not logins or full statements.",
        purpose: "Lists every streaming service you pay for, the price, renewal date, and when you last used it.",
        why: ["most people pay for at least one service they forgot", "bundles through a carrier or card are easy to double up"],
        job: ["List every streaming charge I paste in: service, plan, monthly price, and renewal date.", "Ask when each was last used.", "Spot duplicates, like a service I also get through a bundle, my phone carrier, or a card perk.", "Show the total monthly and yearly cost."],
        how: ["Sort by cost per hour watched, worst first.", "Ask before assuming a service is unused."], format: "A table: service, price, renewal date, last used, verdict. Under 150 words.",
        routines: () => [R("Monthly audit", "1st of each month at 8:00 AM", "schedule", "Review this month's streaming charges I paste in. Total, anything new, any price change, and anything unused for 30 days.")],
        first: () => "I will paste last month's streaming charges (names and amounts only). List each service, the monthly price, and the renewal date, and total it up. Then ask me when I last watched each one." },
      watchlist_curator: { name: "Watchlist Curator", kind: "action", priority: 2, sleep: "watchlist", line: "Maps your shows to services.", handoff: "maps shows to services",
        safety: "Check where a show streams on the service itself. Availability changes month to month.",
        purpose: "Keeps one watchlist for the household and maps each show or game to the service that has it.",
        why: ["you only need the services that carry what you watch", "new seasons and live sports set the timing"],
        job: ["Keep one household watchlist: shows, movies, and live sports.", "Map each one to the service that carries it, and note the release or season dates.", "Group the list by service so it is clear which months each one is needed.", "Suggest free options when they exist, like library apps or free ad-supported services."],
        how: ["Ask each person for their top 3.", "Say when you are not sure where something streams."], format: "Watchlist grouped by service, with dates. Under 150 words.",
        routines: () => [R("Watchlist refresh", "Sundays at 7:00 PM", "schedule", "Update our watchlist with new seasons, releases, and games in the next 2 months, and the service for each.")],
        first: () => "Ask each person in my household for the top 3 things they want to watch in the next 3 months. Map each to the service that carries it, with dates." },
      rotation_planner: { name: "Rotation Planner", kind: "action", priority: 3, sleep: "rotation", line: "Plans which service each month.", handoff: "plans the monthly rotation",
        safety: "You subscribe and cancel yourself. Set a reminder 2 days before each renewal.",
        purpose: "Plans a month-by-month rotation: subscribe, watch what you wanted, cancel before it renews.",
        why: ["one or two services at a time can cover a whole watchlist", "canceling before renewal is where the savings are"],
        job: ["Plan which 1 or 2 services to have each month, based on the watchlist and dates.", "For each month: when to subscribe, what to watch, and the date to cancel before it renews.", "Compare ad-supported, monthly, and annual plans for services we keep all year.", "List the reminders I should set for subscribe and cancel dates."],
        how: ["Keep any service the household uses every week.", "Show the monthly cost of the plan versus now."], format: "Month by month: services, what to watch, subscribe date, cancel date. Under 150 words.",
        routines: () => [R("Next month's rotation", "25th of each month at 7:00 PM", "schedule", "Plan next month's rotation: what to subscribe to, what to cancel, and the dates. Show the cost versus this month.")],
        first: () => "Using my subscriptions and our watchlist, plan the next 3 months of streaming: which services each month, when to subscribe and cancel, and the monthly cost versus what I pay now." },
      price_watcher: { name: "Price Watcher", kind: "visibility", priority: 4, sleep: "prices", line: "Flags price hikes and deals.", handoff: "flags price changes",
        safety: "Promos from unknown sites or texts can be scams. Take deals from the service itself, or your carrier or card.",
        purpose: "Watches for price increases, returning-subscriber offers, and bundles that beat what you pay.",
        why: ["streaming prices change often", "returning-subscriber and bundle offers can cut the cost"],
        job: ["Watch for announced price increases on my services.", "Look for legit offers: returning-subscriber deals, annual plans, ad-supported tiers, and bundles through my carrier or card.", "Say what each offer would save per year and the catch."],
        how: ["Only cite the service's own site or a reputable news source.", "Never promise a deal will last."], format: "Short list: service, change or offer, yearly impact. Under 100 words.",
        routines: () => [R("Price check", "Mondays at 8:00 AM", "schedule", "Any price changes or legit offers for my streaming services this week? Yearly impact and the catch for each.")],
        first: () => "For each service I pay for, check the current plans and prices on the service's own site, and any bundle I might already get through my phone carrier or cards. Tell me the cheapest way to keep what we watch." }
    },
    sleep: {
      subs: night("Overnight Subscription Check", "Weekly", "Renewals coming up", "Check my streaming list for renewals in the next 7 days and anything unused.", ["Renewals coming up, with dates and prices", "Services unused in the last 30 days", "One thing to cancel or keep, and why"], "Keep it under 100 words."),
      watchlist: night("Overnight Watchlist Update", "Weekly", "New releases worth timing", "Check for new seasons, releases, and games on our watchlist.", ["What is new or coming in the next 30 days, and where", "Anything that changes which service we need next month"], "Keep it under 100 words."),
      rotation: night("Overnight Rotation Check", "Weekly", "Subscribe and cancel dates", "Check this month's rotation against today's date.", ["Any subscribe or cancel date in the next 7 days", "Whether we finished what we subscribed for", "The plan for next month"], "Keep it under 100 words."),
      prices: night("Overnight Price Watch", "Weekly", "Price changes and offers", "Check my streaming services for price changes and legit offers.", ["Any price change, with the date it starts", "Offers worth taking, with the yearly saving and the catch"], "Keep it under 100 words.")
    }
  };


  // ---------- Launch an app and get paid subscribers (sample: SoundHook, fake numbers only) ----------
  const prod = (c) => (c.product ? c.product.split(",")[0].trim() : "my app");
  const LAUNCH = {
    id: "launch", domain: "app", label: "Launch and paid subscribers",
    match: (ctx) => /\blaunch\b/i.test(ctx.goal) && /\b(app|tool|product|site)\b/i.test(ctx.goal) && /\b(paid|subscribers?|paying)\b/i.test(ctx.goal),
    workstreams: ["Build in public", "Demo clips", "Communities and creators", "SEO and learn pages", "Analytics, waitlist, and pricing"],
    rules: ["No spam, bots, fake accounts, or fake reviews. Follow each community's rules. I post and send everything myself."],
    end: "You post, send & ship",
    safety: () => ["Your agents draft posts, clips, and outreach. You post and send them yourself. No spam, bots, fake accounts, or fake reviews.",
      "Read each community's rules before you post (Product Hunt, Hacker News, Reddit), and disclose that you built the app.",
      "Use privacy-friendly analytics, collect only what you need, and say so in a short privacy note. Keep payment keys out of chats."],
    roles: {
      launch_coordinator: { product: true, name: "Launch Coordinator", kind: "visibility", priority: 1, sleep: "brief", line: "Runs the week-by-week launch plan.", handoff: "runs the launch plan",
        safety: "Keep API keys, payment keys, and passwords out of the chat.",
        purpose: "Runs the week-by-week launch timeline, keeps the next 3 actions clear, and tracks each phase's success metric.",
        why: ["a launch has many small steps in a set order", "each phase needs one number to watch"],
        job: (c) => [`Keep the launch timeline for ${prod(c)}: Pre-launch, Launch week, Weeks 2 to 4, Months 2 to 3, then the paid tier.`, "Each update: what shipped, the next 3 actions, and the phase metric versus its target.", "Say when a phase is done and what changes in the next one.", "Protect build time: suggest what to drop when the list gets long."],
        how: () => ["Ask me for this week's numbers instead of guessing.", "Keep tasks to 30 minutes or less."], format: "Short headers and bullets. Under 150 words.",
        routines: (c) => [R("Launch status", "Mon and Thu at 8:00 AM", "schedule", `Status for "${c.goal}": shipped, next 3 actions, and this phase's metric versus target. Under 120 words.`)],
        first: (c) => `Here is my product: ${c.product || "my app (I will tell you the name, link, and what it does)"}. Build my launch timeline with dates from today: Pre-launch, Launch week, Weeks 2 to 4, Months 2 to 3, and the paid tier, with one success metric per phase.` },
      demo_clips: { product: true, name: "Demo Clip Producer", kind: "action", priority: 2, sleep: "clips", line: "Scripts short demo clips you post.", handoff: "scripts demo clips",
        safety: "You record and post the clips yourself. Use only sounds and music you have the rights to.",
        purpose: "Scripts short demo clips and build-in-public posts that you record and post yourself.",
        why: ["a 15-second demo shows the app faster than any description", "building in public brings early users along"],
        job: (c) => [`Script 15 to 30 second demo clips for ${prod(c)}: the hook in the first 2 seconds, one feature, and a clear call to try it.`, "Draft build-in-public posts: what I shipped, what I learned, and one question for readers.", "Suggest which clip fits X, TikTok, YouTube Shorts, or Instagram, and the best caption for each.", "Turn user feedback into new clip ideas."],
        how: () => ["Give a shot list I can record in 10 minutes.", "No fake testimonials or made-up numbers."], format: "Hook, shot list, caption, and where to post. Under 150 words.",
        routines: () => [R("Clip batch", "Tuesdays and Fridays at 9:00 AM", "schedule", "Script 2 demo clips and 1 build-in-public post for this week. I will record and post them.")],
        first: (c) => `Script 3 demo clips for ${prod(c)}, 15 to 30 seconds each, with a hook, a shot list, and a caption. I will record and post them myself.` },
      community_outreach: { product: true, name: "Community & Creator Outreach", kind: "action", priority: 3, sleep: "community", line: "Drafts launch posts and creator notes.", handoff: "drafts posts and outreach",
        safety: "Follow each community's rules, disclose that you built it, and send every message yourself. No mass messages.",
        purpose: "Drafts launch posts for Product Hunt, Hacker News, and Reddit (following each one's rules) and personal notes to creators you send yourself.",
        why: ["the right communities bring the first 100 users", "creators who use your app are your best demo"],
        job: (c) => ["Find the communities where people who would use the app already talk, and summarize each one's self-promotion rules.", `Draft a Product Hunt listing, a Show HN post, and Reddit posts for ${prod(c)} that follow each community's rules.`, "Draft short, personal notes to 10 creators who could use the app, each mentioning their own work.", "Draft replies to comments and feedback for me to post."],
        how: () => ["Lead with what the app does for the reader.", "Never suggest fake accounts, vote rings, or paid reviews."], format: "Ready-to-edit drafts, one per community or creator.",
        routines: () => [R("Outreach batch", "Wednesdays at 10:00 AM", "schedule", "Draft 5 personal creator notes and replies to this week's comments. I will send and post them myself.")],
        first: (c) => `List 8 communities and 10 creators who fit ${prod(c)}, with each community's rules on self-promotion. Then draft one personal note to the best creator fit.` },
      seo_pages: { product: true, name: "SEO & Learn Pages Writer", kind: "action", priority: 4, sleep: "seo", line: "Writes how-to pages people search for.", handoff: "writes learn pages",
        safety: "Write original pages. No copied content, keyword stuffing, or fake reviews.",
        purpose: "Writes helpful learn pages and how-tos that answer what people search for, so users keep finding the app.",
        why: ["search brings steady users after launch week", "learn pages double as help docs"],
        job: (c) => [`Find 10 searches people make that ${prod(c)} answers, like how-tos and comparisons.`, "Draft one learn page a week: a clear answer, steps, and an example made with the app.", "Write titles and descriptions for each page.", "Suggest internal links between pages."],
        how: () => ["Answer the question in the first 2 sentences.", "Keep pages useful even for people who never sign up."], format: "Title, description, outline, and draft. Under 600 words per page.",
        routines: () => [R("Learn page", "Thursdays at 9:00 AM", "schedule", "Draft this week's learn page from the topic list, with a title and description.")],
        first: (c) => `List 10 search topics ${prod(c)} can answer, ranked by how likely they bring users. Then outline the first learn page.` },
      growth_analyst: { product: true, name: "Growth & Pricing Analyst", kind: "visibility", priority: 5, sleep: "metrics", line: "Tracks users, activation, and pricing.", handoff: "tracks signups and pricing",
        safety: "Use privacy-friendly analytics and collect only what you need. Keep payment keys out of chats.",
        purpose: "Tracks users and activation with privacy-friendly analytics, and runs the waitlist-then-paid pricing test.",
        why: ["each phase has one number to watch", "a waitlist tests demand before you charge"],
        job: () => ["Set up a short metrics list: visitors, users, activation (made a first clip), return rate, waitlist signups, and paid subscribers.", "Each week: the numbers, the change, and one experiment to try.", "Plan the pricing test: a paid-tier waitlist first, then a small paid tier with a payments tool like Stripe.", "Flag when a phase metric is hit and the next phase can start."],
        how: () => ["Use privacy-friendly analytics that do not track people across sites.", "Ask me for numbers I have not shared. Never invent them."], format: "A small table of metrics with the change, then one recommendation. Under 120 words.",
        routines: () => [R("Weekly numbers", "Mondays at 9:00 AM", "schedule", "Ask me for this week's numbers. Show the change, the phase metric versus target, and one experiment for this week.")],
        first: (c) => `Help me pick the 6 numbers to track for ${prod(c)}, a privacy-friendly analytics setup, and a target for each launch phase.` }
    },
    sleep: {
      clips: night("Overnight Clip Ideas", "2 or 3 nights a week", "Demo clips ready to record", "Turn recent feedback, trends, and new features into demo clip ideas.", ["2 clip scripts with a hook and a shot list", "1 build-in-public post draft", "Where each one fits best"], "Keep it under 150 words. I record and post them myself."),
      community: night("Overnight Community Scan", "Nightly", "Threads and creators worth a reply", "Scan the communities on my list for threads where the app genuinely helps, and new creators who fit.", ["Up to 3 threads, each with a short, rule-following reply draft", "Up to 3 creators, with a personal note draft", "Any community rule I should know"], "Keep it under 150 words. I post and send everything myself."),
      seo: night("Overnight Learn Page Prep", "2 nights a week", "Learn page progress", "Pick the next learn page topic and draft or improve it.", ["The topic and why it should bring users", "A title, description, and outline", "One internal link to add"], "Keep it under 120 words.")
    }
  };

  const PACKS = [GARAGE, DINNERS, STREAMING, LAUNCH];
  function ctxFrom(input) { const n = S.normalize(input); return { goal: n.goal, success: n.success, horizon: n.horizon, capacity: n.capacity, platform: n.platform, product: String(input.product || "").trim().slice(0, 200) }; }
  function agentFor(pk, plan, roleId) {
    const r = pk.roles[roleId], ctx = { goal: plan.goal.statement, success: plan.goal.success_criteria, horizon: plan.goal.horizon, capacity: plan.goal.capacity, product: (plan.team && plan.team.product) || "" };
    return { id: roleId + "-" + Math.random().toString(36).slice(2, 8), role_id: roleId, role: r.name, kind: r.kind, purpose: r.purpose, why: r.why.slice(), priority: r.priority,
      starter_prompt: starter(ctx, r, pk.rules), suggested_routines: r.routines(ctx), required_connections: [{ id: "web", label: "Web search", have: true }],
      first_task: r.first(ctx), status: "suggested", notes: "" };
  }
  function generate(pk, input) {
    const ctx = ctxFrom(input); if (!ctx.goal) throw new Error("Goal is required");
    const now = new Date().toISOString(), ids = Object.keys(pk.roles);
    const target = pk.tracker ? (/\$\s?([\d,]+)/.exec(ctx.success) || [])[1] : null;
    const plan = {
      id: "plan-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), version: 1, kind: "team",
      goal: { statement: ctx.goal, horizon: ctx.horizon, work_types: [], inferred_work_types: [], other_work: "", available_tools: ["web"], capacity: ctx.capacity, success_criteria: ctx.success, domain: pk.domain, platform: ctx.platform, status: "active", created_at: now },
      workstreams: pk.workstreams.slice(), agents: [], scores: {}, created_at: now, updated_at: now,
      team: { pack: pk.id, product: ctx.product || "" }
    };
    if (pk.tracker) {
      plan.team.tracker = TR.create(pk.tracker.mode, { target: target ? target.replace(/,/g, "") : null, items: pk.tracker.items.map((l) => ({ label: l })) });
      plan.progress = { target: null, unit: "", direction: "up", start: null, log: [], milestones: [] };
    }
    plan.agents = ids.map((r) => agentFor(pk, plan, r));
    return plan;
  }
  PACKS.forEach((pk) => {
    Object.entries(pk.sleep).forEach(([k, v]) => { S.SLEEP[k] = v; });
    Object.entries(pk.roles).forEach(([id, r]) => {
      S.SLEEP_FOR_ROLE[id] = r.sleep; S.HANDOFF[id] = r.handoff; S.ROLE_LINE[id] = r.line; S.AGENT_SAFETY[id] = r.safety;
    });
    S.registerPack({
      id: pk.id, roleIds: Object.keys(pk.roles), end: pk.end, match: pk.match,
      roleName: (r) => (pk.roles[r] ? pk.roles[r].name : r),
      agentFor: (plan, r) => agentFor(pk, plan, r),
      generate: (input) => generate(pk, input),
      safety: pk.safety,
      markdown: (plan) => (plan.team && plan.team.tracker ? TR.markdown(plan.team.tracker) : [])
    });
  });
  // Extra overnight steps for the old single-agent master prompt (kept in the engine API).
  ["pricing", "listings", "market", "schedule", "meals", "grocery", "subs", "watchlist", "rotation", "prices"].forEach((k) => { S.SLEEP_STEP[k] = (n) => `Ensure the ${n} has finished tonight's ${S.SLEEP[k].name.replace(/^Overnight /, "").toLowerCase()}`; });

  // ---------- Featured starter goals (hero chips, in Johnny's order) ----------
  const tripTpl = (id) => TRIPS.templates().find((t) => t.id === id);
  const FEATURED = [
    { id: "golf-better", label: "Get better at golf", goal: "Get better at golf", success: "Lower my handicap by 3 strokes this season", horizon: "months" },
    { id: "hawaii-may", label: "Go to Hawaii in May or June", pack: "trip", trip: "hawaii-may", get goal() { return tripTpl("hawaii-may").goal; } },
    { id: "lose20", label: "Lose 20 pounds", goal: "Lose 20 pounds at a safe, steady pace", success: "20 pounds lost with habits I can keep", horizon: "months" },
    { id: "first-app", label: "Build my first app", goal: "Build my first app", success: "A working app that 10 friends use", horizon: "months" },
    { id: "launch-paid", label: "Launch my app and get paid subscribers", goal: "Launch my app and get paid subscribers", success: "First 100 users, then 10 paid subscribers", horizon: "months", pack: "launch",
      product: "SoundHook.xyz, a free browser app that turns sounds into on-beat clips, built with Grok" },
    { id: "garage", label: "Clean up my garage and sell items for the best price", goal: "Clean up my garage and sell items for the best price", success: "Garage cleared and $1,000 earned from sales", horizon: "weeks", pack: "garage" },
    { id: "dinners", label: "Help me plan dinners for our family's busy schedule", goal: "Help me plan dinners for our family's busy schedule", success: "Dinner planned every weeknight, with 1 grocery trip a week", horizon: "ongoing", pack: "dinners" },
    { id: "streaming", label: "Help me figure out which streaming apps I need", goal: "Help me figure out which streaming apps I need", success: "Pay only for what we watch and save $30 a month", horizon: "ongoing", pack: "streaming" }
  ];
  // Turn a featured entry into engine input (trip entries expand to the full trip template).
  function featuredInput(f) { return f.pack === "trip" ? Object.assign({ pack: "trip", goal: f.goal, trip: tripTpl(f.trip) }) : Object.assign({}, f); }
  S.FEATURED = FEATURED; S.featuredInput = featuredInput;
  return { PACKS, GARAGE, DINNERS, STREAMING, FEATURED, featuredInput, generate, agentFor };
});
