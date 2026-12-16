/* ORKr: Apps your agent can connect (all users). A plain list. ORKr never holds these connections or logins.
   A step that needs an app says "Needs: <app>". The user's own bot connects it with the user's yes, does the step,
   and the result comes back on its task in your list, like any other task. Nothing here is ever shown as connected. */
(function () {
  "use strict";
  const APPS = [{"id":"google-calendar","n":"Google Calendar","c":"Calendar","ac":"read-write","u":"See your free time, add events and holds.","ex":"Block three 45 minute practice times on my calendar this week.","g":1,"cl":1,"note":""},{"id":"outlook-calendar","n":"Outlook Calendar","c":"Calendar","ac":"read-write","u":"List, add, move and cancel Outlook events.","ex":"Find two open evenings next week and hold them for the move.","g":1,"cl":1,"note":""},{"id":"calendly","n":"Calendly","c":"Calendar","ac":"read-write","u":"Check open slots and book, cancel or reschedule.","ex":"Book a 30 minute intro call with the tutor before Friday.","g":1,"cl":1,"note":""},{"id":"gmail","n":"Gmail","c":"Email","ac":"read-write","u":"Search and read mail, and write drafts for you to send.","ex":"Find the tee time confirmation email and add the date and course to my notes.","g":1,"cl":1,"note":"Your bot drafts. You send."},{"id":"outlook","n":"Outlook Mail","c":"Email","ac":"read-write","u":"Search and read Outlook mail and contacts, and draft replies.","ex":"Pull every email from the contractor this month into one summary.","g":1,"cl":1,"note":"Your bot drafts. You send."},{"id":"notion","n":"Notion","c":"Notes and tasks","ac":"read-write","u":"Search pages and add or update notes and databases.","ex":"Make a Notion page with my game idea notes and the three best research links.","g":1,"cl":1,"note":""},{"id":"todoist","n":"Todoist","c":"Notes and tasks","ac":"read-write","u":"Create, find and complete tasks and projects.","ex":"Add the 5 packing tasks for the trip to my Todoist with due dates.","g":1,"cl":1,"note":""},{"id":"trello","n":"Trello","c":"Notes and tasks","ac":"read-write","u":"Make boards, move cards, set checklists and due dates.","ex":"Set up a Trello board for the garage cleanout with one card per shelf.","g":1,"cl":1,"note":""},{"id":"readwise","n":"Readwise","c":"Notes and tasks","ac":"read-write","u":"Search your highlights and save articles to read later.","ex":"Find my highlights on habit building and turn them into 5 talking points.","g":1,"cl":1,"note":""},{"id":"google-drive","n":"Google Drive","c":"Files and docs","ac":"read-write","u":"Search, read, create and share files.","ex":"Find last year's tax folder in Drive and list what is missing for this year.","g":1,"cl":1,"note":"Sharing a file needs your yes."},{"id":"google-docs","n":"Google Docs","c":"Files and docs","ac":"read-write","u":"Read, create and edit documents.","ex":"Write a one page game design doc from my idea notes in a new Google Doc.","g":1,"cl":0,"note":""},{"id":"google-sheets","n":"Google Sheets","c":"Files and docs","ac":"read-write","u":"Read, write and add rows to spreadsheets.","ex":"Add this week's golf scores to my scores sheet and show the 5 round average.","g":1,"cl":0,"note":""},{"id":"dropbox","n":"Dropbox","c":"Files and docs","ac":"read-write","u":"Search, organize and act on your Dropbox files.","ex":"Gather the house closing documents from Dropbox into one folder and list them.","g":1,"cl":1,"note":""},{"id":"zoom","n":"Zoom","c":"Meetings","ac":"read","u":"Search meetings and pull transcripts and recaps.","ex":"Pull the action items from Tuesday's family meeting call.","g":1,"cl":1,"note":""},{"id":"fireflies","n":"Fireflies","c":"Meetings","ac":"read","u":"Search meeting transcripts, summaries and action items.","ex":"List every promise I made in this week's calls with a due date.","g":1,"cl":1,"note":""},{"id":"x","n":"X","c":"Social","ac":"read-write","u":"Search posts, read timelines and trends, and post only with your yes.","ex":"Find 10 recent posts about Roblox game ideas and summarize what people liked.","g":1,"cl":0,"note":"Posting always needs your yes."},{"id":"buffer","n":"Buffer","c":"Social","ac":"read-write","u":"Draft, schedule and review social posts.","ex":"Draft 3 posts about my finished game and put them in Buffer as drafts.","g":1,"cl":1,"note":"Publishing needs your yes."},{"id":"reddit","n":"Reddit","c":"Research and learning","ac":"read","u":"Search and read posts, comments and communities.","ex":"Read the top Reddit threads on beginner golf clubs and list the 3 most recommended sets.","g":1,"cl":1,"note":""},{"id":"canva","n":"Canva","c":"Design and media","ac":"read-write","u":"Search, create, fill in and export designs.","ex":"Make a birthday party invite in Canva with the date and address filled in.","g":1,"cl":1,"note":""},{"id":"figma","n":"Figma","c":"Design and media","ac":"read","u":"Read Figma files for diagrams and build details.","ex":"Read the app mockup in Figma and list every screen and button.","g":1,"cl":1,"note":""},{"id":"gamma","n":"Gamma","c":"Design and media","ac":"write","u":"Make slide decks, docs and simple web pages.","ex":"Turn my trip plan into a 6 slide deck for the family.","g":1,"cl":1,"note":""},{"id":"spotify","n":"Spotify","c":"YouTube, video and music","ac":"read","u":"Music and podcast picks based on what you play.","ex":"Find 5 podcasts on starting a small business that fit my taste.","g":0,"cl":1,"note":""},{"id":"github","n":"GitHub","c":"Code and sites","ac":"read-write","u":"Manage repos, issues, pull requests and Actions.","ex":"Open an issue for each bug in my notes and label them by priority.","g":1,"cl":0,"note":""},{"id":"vercel","n":"Vercel","c":"Code and sites","ac":"read-write","u":"Check projects and deployments and debug failed builds.","ex":"Check why last night's site build failed and draft the fix.","g":1,"cl":1,"note":""},{"id":"cloudflare","n":"Cloudflare","c":"Code and sites","ac":"read-write","u":"Work with Workers, storage, DNS and site settings.","ex":"List my Cloudflare sites and flag any with an expiring certificate.","g":1,"cl":1,"note":""},{"id":"stripe","n":"Stripe","c":"Money","ac":"read-write","u":"Look up payments, customers and subscriptions, and make payment links.","ex":"Make a $25 payment link for the bake sale and list who paid this week.","g":1,"cl":1,"note":"Anything that charges or refunds needs your yes."},{"id":"paypal","n":"PayPal","c":"Money","ac":"read-write","u":"Work with invoices, orders, refunds and transactions.","ex":"Send me a list of unpaid PayPal invoices older than 30 days.","g":1,"cl":1,"note":"Refunds and sends need your yes."},{"id":"expedia","n":"Expedia","c":"Travel and events","ac":"read","u":"Search flights and hotels with live prices.","ex":"Find 3 hotel options near the course in Scottsdale for March 12 to 15.","g":0,"cl":1,"note":"Booking happens on Expedia with your yes."},{"id":"wego","n":"Wego","c":"Travel and events","ac":"read","u":"Compare live flights and hotels and get booking links.","ex":"Compare round trip flights to Denver for the long weekend under $400.","g":1,"cl":0,"note":"Booking happens on Wego with your yes."},{"id":"seatgeek","n":"SeatGeek","c":"Travel and events","ac":"read","u":"Search concerts, games and shows, with dates and prices.","ex":"Find 2 seats for a Giants game in May under $60 each.","g":1,"cl":0,"note":"Buying happens on SeatGeek with your yes."},{"id":"instacart","n":"Instacart","c":"Food and shopping","ac":"read-write","u":"Build a grocery cart for delivery.","ex":"Build an Instacart cart for this week's dinners and show me the total.","g":0,"cl":1,"note":"Ordering needs your yes."},{"id":"gopuff","n":"Gopuff","c":"Food and shopping","ac":"read-write","u":"Build a cart, show the total, and order only when you say yes.","ex":"Restock snacks and drinks for game night and show me the cart first.","g":1,"cl":0,"note":"Ordering needs your yes."},{"id":"resy","n":"Resy","c":"Food and shopping","ac":"read-write","u":"Find open tables and book them.","ex":"Find a table for 4 on Saturday around 7 PM near downtown.","g":0,"cl":1,"note":"Booking needs your yes."},{"id":"yelp","n":"Yelp","c":"Food and shopping","ac":"read","u":"Find local services and restaurants with reviews.","ex":"Find 3 well reviewed plumbers near me who work weekends.","g":0,"cl":1,"note":""},{"id":"strava","n":"Strava","c":"Golf, fitness and outdoors","ac":"read","u":"Read your activities and training stats.","ex":"Sum up my runs this month and tell me if I am on pace for the half marathon.","g":1,"cl":1,"note":""},{"id":"alltrails","n":"AllTrails","c":"Golf, fitness and outdoors","ac":"read","u":"Find hikes by place, length and difficulty.","ex":"Find 3 easy hikes under 5 miles within an hour of home for Sunday.","g":0,"cl":1,"note":""},{"id":"pga-play-golf","n":"PGA Play Golf","c":"Golf, fitness and outdoors","ac":"read","u":"Find a golf coach near you.","ex":"Find 2 PGA coaches near me who teach beginners on weekends.","g":0,"cl":1,"note":""},{"id":"wolfram","n":"Wolfram","c":"Research and learning","ac":"read","u":"Computed answers, math, units and data.","ex":"Work out the monthly payment on a $30,000 car loan at 6% for 5 years.","g":1,"cl":1,"note":""},{"id":"golf-intelligence","n":"Golf Intelligence by Stracka","c":"Golf, fitness and outdoors","ac":"read","u":"Golf course data: scorecards, GPS and 3D greens. Search is free.","ex":"Find the scorecards and green layouts for 3 public courses near me and rank them for a beginner.","g":1,"cl":0,"note":""},{"id":"blackbird","n":"Blackbird Concierge","c":"Food and shopping","ac":"read-write","u":"Book restaurant reservations through OpenTable, Resy and SevenRooms.","ex":"Find a table for 4 on Saturday around 7 PM downtown and show me the options before booking.","g":1,"cl":0,"note":"Books only on your yes."},{"id":"vidiq","n":"vidIQ","c":"YouTube, video and music","ac":"read","u":"YouTube creator research.","ex":"Find 10 video ideas for my channel and the search terms behind them.","g":1,"cl":1,"note":""},{"id":"tubealfred","n":"TubeAlfred","c":"YouTube, video and music","ac":"read","u":"YouTube transcripts and comments.","ex":"Pull the transcript of my last video and list the top 5 questions viewers asked in the comments.","g":1,"cl":0,"note":""},{"id":"sonos","n":"Sonos","c":"YouTube, video and music","ac":"write","u":"Play music on your Sonos speakers.","ex":"Play my focus playlist on the office speaker when I start the writing step.","g":1,"cl":1,"note":""},{"id":"runway","n":"Runway","c":"YouTube, video and music","ac":"write","u":"Make images, video and music.","ex":"Make a 10 second video clip for my game trailer from my idea notes.","g":1,"cl":0,"note":""},{"id":"shop","n":"Shop","c":"Food and shopping","ac":"read-write","u":"Build shopping carts.","ex":"Find 3 well reviewed rain jackets under $120 and build a cart for me to check.","g":1,"cl":0,"note":"Buying needs your yes."}];
  const KW = { "google-calendar": "schedule events time holds", "outlook-calendar": "schedule events microsoft", calendly: "booking meeting schedule appointment", gmail: "email mail inbox google", outlook: "email mail inbox microsoft", notion: "notes docs wiki pages", todoist: "todo to-do list tasks", trello: "board cards kanban tasks", readwise: "highlights reading articles books", "google-drive": "files folders storage", "google-docs": "documents writing", "google-sheets": "spreadsheet table scores budget", dropbox: "files folders storage", zoom: "calls video meetings transcript", fireflies: "calls transcript notes", x: "twitter social posts tweets", buffer: "social posts schedule", beehiiv: "newsletter email", reddit: "forum community research", canva: "design invite poster flyer graphics", figma: "design mockup screens", gamma: "slides deck presentation", spotify: "music podcasts songs", github: "code repo issues programming developer", vercel: "website deploy hosting code", cloudflare: "website dns hosting code", stripe: "payments payment link charge sell", paypal: "payments invoices", quickbooks: "accounting invoices bookkeeping taxes", expedia: "flights hotels trip vacation", wego: "flights hotels trip vacation", tripadvisor: "hotels reviews trip vacation", seatgeek: "tickets concerts sports games shows", instacart: "groceries food delivery", gopuff: "groceries snacks delivery", resy: "restaurant dinner reservation table", yelp: "restaurants local services reviews", strava: "running cycling workout fitness exercise", alltrails: "hiking trails outdoors walk", "pga-play-golf": "golf lessons coach course", "golf-intelligence": "golf course courses scorecard gps greens tee", blackbird: "restaurant dinner reservation table opentable resy sevenrooms", vidiq: "youtube video channel creator keywords", tubealfred: "youtube video transcript comments", sonos: "music speaker audio play", runway: "video images music generate create clips", shop: "shopping cart buy products", wolfram: "math calculate numbers science", coursera: "course class study learn school" };
  const CATS = []; APPS.forEach((a) => { if (CATS.indexOf(a.c) < 0) CATS.push(a.c); });
  const S = { q: "", cat: "", open: null, all: false, step: {} };
  const FIRST = 8;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const ini = (n) => { const w = String(n).split(/\s+/).filter(Boolean); return (w.length > 1 ? w[0][0] + w[1][0] : w[0][0]).toUpperCase(); };
  const byId = (id) => APPS.find((a) => a.id === id) || null;
  const byName = (n) => { const k = norm(n); return APPS.find((a) => norm(a.n) === k) || null; };
  const access = (a) => (a.ac === "read" ? "Reads only" : a.ac === "write" ? "Makes things" : "Reads and makes changes");
  const rule = (a) => (a.ac === "read"
    ? `Only read from ${a.n}. Don't change anything there.`
    : `You can draft or add things in ${a.n}, but don't send, post, buy, book, pay, share or delete anything without my yes.`);
  // Ranked: a word in the name beats a keyword or the what-it-does line, which beats the type, which beats the example step.
  function score(a, q) {
    const f = [norm(a.n), norm(KW[a.id] || "") + " " + norm(a.u), norm(a.c), norm(a.ex)], wt = [8, 4, 2, 1];
    let total = 0;
    for (const w of q.split(" ")) {
      const alt = w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w; let best = 0;
      f.forEach((h, i) => { if ((h.indexOf(w) >= 0 || h.indexOf(alt) >= 0) && wt[i] > best) best = wt[i]; });
      if (!best) return 0; total += best;
    }
    return total;
  }
  function matches(a, q) { return (!S.cat || a.c === S.cat) && (!q || score(a, q) > 0); }
  function hitsFor(q) {
    const list = APPS.filter((a) => matches(a, q));
    return q ? list.map((a, i) => ({ a, i, s: score(a, q) })).sort((x, y) => y.s - x.s || x.i - y.i).map((x) => x.a) : list;
  }
  const stepOf = (a) => (Object.prototype.hasOwnProperty.call(S.step, a.id) ? S.step[a.id] : a.ex);
  // The prompt for the user's own bot. It connects the app only with the user's yes, then does the one step.
  function prompt(a, step) {
    step = String(step || "").trim() || a.ex;
    return `I plan my work in ORKr. This step needs ${a.n}.

Step: ${step.replace(/\s+$/, "")}

1. If ${a.n} isn't connected to you yet, show me your connect card for it and wait for my yes. Don't sign in or connect anything without it. If you can't connect ${a.n}, tell me and stop.
2. Then do the step. ${rule(a)}
3. Reply with:
- Result: what you did or drafted
- Needs my OK: anything I must approve (draft it, don't do it)
- Next: the one thing that should happen after this

Keep it under 150 words.`;
  }
  // Copy prompt on a task whose text says "Needs: <app>": put the connect rule first. Any app name works; known apps add their limits.
  function wrap(text, taskText) {
    const m = /\bNeeds:\s*([^.\n]{2,40})/i.exec(String(taskText || "")); if (!m) return text;
    const name = m[1].trim().replace(/[\s,;:]+$/, ""), a = byName(name), n = a ? a.n : name;
    const lim = a ? " " + rule(a) : " Don't send, post, buy, book, pay, share or delete anything without my yes.";
    return `This task needs ${n}. If ${n} isn't connected to you yet, show me your connect card for it and wait for my yes. Don't sign in or connect anything without it. If you can't connect ${n}, tell me and stop.${lim}

${text}`;
  }
  function rowHtml(a) {
    const open = S.open === a.id, pid = "sx-ap-p-" + a.id;
    const where = [a.g ? "Grok Bot" : "", a.cl ? "Claude" : ""].filter(Boolean);
    return `<li class="sx-ap-i${open ? " is-open" : ""}"><button type="button" class="sx-ap-row" data-ap="toggle" data-id="${esc(a.id)}" aria-expanded="${open}" aria-controls="${pid}"><span class="sx-ap-av" aria-hidden="true">${esc(ini(a.n))}</span><span class="sx-ap-t"><b>${esc(a.n)}</b><span>${esc(a.u)}</span></span><i class="sx-ap-chev" aria-hidden="true"></i></button>
      ${open ? `<div class="sx-ap-panel" id="${pid}">
        <p class="sx-ap-meta"><span class="sx-ap-tag">${esc(a.c)}</span><span class="sx-ap-tag">${access(a)}</span></p>
        <p class="sx-ap-needs">Needs: ${esc(a.n)}</p>
        <label class="sx-ap-lbl" for="sx-ap-s-${esc(a.id)}">Your step</label>
        <textarea class="sx-ap-step" id="sx-ap-s-${esc(a.id)}" rows="3" maxlength="200" data-ap-in="step" data-id="${esc(a.id)}">${esc(stepOf(a))}</textarea>
        <p class="sx-ap-hint">Starts with an example. Change it to your own step.</p>
        <div class="sx-ap-acts"><button type="button" class="sx-btn sx-primary sx-mini" data-ap="add" data-id="${esc(a.id)}">Add as a task</button><button type="button" class="sx-btn sx-ghost sx-mini" data-ap="copy" data-id="${esc(a.id)}">Copy prompt</button></div>
        <p class="sx-ap-hint">${where.length ? `Listed in the ${where.join(" and ")} connector catalogs. ` : ""}Check your bot's own list. ${a.note ? esc(a.note) + " " : ""}Your bot asks before it connects. ORKr never holds your logins.</p>
      </div>` : ""}</li>`;
  }
  function resultsHtml() {
    const q = norm(S.q), hits = hitsFor(q), filtered = !!(q || S.cat);
    const shown = filtered || S.all ? hits : hits.slice(0, FIRST);
    if (S.open && !shown.some((a) => a.id === S.open)) { const o = byId(S.open); if (o && hits.indexOf(o) >= 0) shown.push(o); }
    const count = filtered ? `${hits.length} ${hits.length === 1 ? "app" : "apps"}${S.cat ? " in " + esc(S.cat) : ""}${q ? ` for "${esc(S.q.trim())}"` : ""}` : `${APPS.length} apps`;
    const empty = `<div class="sx-ap-empty"><p>No app in this list matches${q ? ` "${esc(S.q.trim())}"` : ""}. Your bot may still have one. Ask it, or try a broader word like games, design or files.</p>${filtered ? `<button type="button" class="sx-btn sx-ghost sx-mini" data-ap="clear">Show all apps</button>` : ""}</div>`;
    return `<p class="sx-ap-count" role="status">${count}</p>${hits.length ? `<ul class="sx-ap-list">${shown.map(rowHtml).join("")}</ul>` : empty}${!filtered && !S.all && hits.length > FIRST ? `<button type="button" class="sx-btn sx-ghost sx-ap-more" data-ap="all">Show all ${hits.length} apps</button>` : ""}`;
  }
  function html() {
    // Keep typing focus when the Agents screen redraws around us.
    const ae = document.activeElement, keep = ae && ae.id && /^sx-ap-/.test(ae.id) ? { id: ae.id, s: ae.selectionStart, e: ae.selectionEnd } : null;
    if (keep) Promise.resolve().then(() => { const n = document.getElementById(keep.id); if (n && n !== document.activeElement) { n.focus({ preventScroll: true }); try { if (keep.s != null) n.setSelectionRange(keep.s, keep.e); } catch (e) { /* select */ } } });
    return `<section class="sx-card sx-ap" id="sx-apps" aria-labelledby="sx-ap-h"><h2 class="sx-cx-h" id="sx-ap-h">Apps your agent can connect</h2>
      <p class="sx-ap-lead">When a step needs an app, your own bot connects it after you say yes, does the step, and the result comes back on its task in your list. ORKr never holds these connections or your logins.</p>
      <div class="sx-ap-tools"><label class="sx-sr" for="sx-ap-q">Search apps</label><input type="search" id="sx-ap-q" class="sx-ap-q" placeholder="Search apps, like calendar or golf" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" data-ap-in="q" value="${esc(S.q)}">
        <label class="sx-sr" for="sx-ap-cat">Category</label><select id="sx-ap-cat" class="sx-ap-cat" data-ap-in="cat"><option value="">All types</option>${CATS.map((c) => `<option value="${esc(c)}"${S.cat === c ? " selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
      <div id="sx-ap-res">${resultsHtml()}</div></section>`;
  }
  const res = () => document.getElementById("sx-ap-res");
  function redraw() { const r = res(); if (r) r.innerHTML = resultsHtml(); }
  const toast = (t) => { if (window.OrkrApp && window.OrkrApp.toast) window.OrkrApp.toast(t); };
  function copy(text, btn) {
    if (window.OrkrApp && window.OrkrApp.copy) return window.OrkrApp.copy(text, btn);
    try { navigator.clipboard.writeText(text); toast("Copied."); } catch (e) { toast("Copy failed. Select the text and copy it."); }
  }
  document.addEventListener("input", (e) => {
    const t = e.target; if (!t || !t.dataset || !t.dataset.apIn) return;
    if (t.dataset.apIn === "q") { S.q = t.value; redraw(); }
    else if (t.dataset.apIn === "step") S.step[t.dataset.id] = t.value;
  });
  document.addEventListener("change", (e) => {
    const t = e.target; if (!t || !t.dataset || t.dataset.apIn !== "cat") return;
    S.cat = t.value; redraw();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target && e.target.id === "sx-ap-q") { e.preventDefault(); e.target.blur(); } });
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-ap]"); if (!b) return;
    const k = b.dataset.ap, a = byId(b.dataset.id);
    if (k === "toggle" && a) { S.open = S.open === a.id ? null : a.id; redraw(); const nb = document.querySelector(`.sx-ap-row[data-id="${a.id}"]`); if (nb) nb.focus({ preventScroll: true }); return; }
    if (k === "all") { S.all = true; redraw(); const l = document.querySelectorAll(".sx-ap-row")[FIRST]; if (l) l.focus({ preventScroll: true }); return; }
    if (k === "clear") { S.q = ""; S.cat = ""; const q = document.getElementById("sx-ap-q"), c = document.getElementById("sx-ap-cat"); if (q) q.value = ""; if (c) c.value = ""; redraw(); if (q) q.focus({ preventScroll: true }); return; }
    if (k === "copy" && a) { copy(prompt(a, stepOf(a)), b); return; }
    if (k === "add" && a) {
      const step = (String(stepOf(a)).trim() || a.ex).replace(/[.\s]+$/, "");
      const text = `${step}. Needs: ${a.n}`;
      const ok = window.OrkrSimple && window.OrkrSimple.addTask && window.OrkrSimple.addTask(text);
      if (!ok) toast("That didn't save. Try again.");
      else { S.open = null; delete S.step[a.id]; }
      return;
    }
  });
  window.OrkrApps = { html, wrap, prompt, apps: APPS, byName };
})();
