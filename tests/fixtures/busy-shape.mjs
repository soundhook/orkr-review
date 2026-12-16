// Fixture shaped like the owner's live plan (Dec 13): synthetic text, real shapes. LOCAL ONLY. No secrets, no real data.
// Shapes copied from what the app stores: orkr.ritual.v1 goals with subtasks (me / agent, done by you or by an agent with proof,
// a task with steps), and orkr.notes.v1 notes that agents add with add_note (plain notes with goal_id and no as_task, status
// notes like "... : in progress" / "... : live", suggestions with as_task, plans with tasks). 17 tasks, 6 done today, 22+ notes.
export const GOALS = ["ORKestrate", "Get better at golf", "Run a small shop", "Learn something new"];
export const NOTES = {
  plain: 14, // plain notes with goal_id and no as_task, long text like Grok's ideas
  status: 4, // "<what>: in progress" / ": live" / "numbers are in"
  suggest: 3, // as_task true
  plans: 2, // tasks[]
};
export const NOTE_TOTAL = NOTES.plain + NOTES.status + NOTES.suggest + NOTES.plans + 2; // + the two notes seen in his Safari video
export const LONG = "From @bot's Dec 12 post (https://x.com/bot/status/2131832930519711874): Grok Bot can now see live restaurant availability and book reservations. ORKr doesn't need its own restaurant MCP for this. The idea is a ready-made ORKr task like \"Book dinner Saturday for 2 near Example City, 7 PM, under $$\" that a connected Grok Bot picks up, finds open tables, and reports back options. the owner taps \"Looks good, done\" or \"Change this\", and the booking happens in Grok Bot after his OK.";
// Adds goals, tasks and done tasks to the stored plan (goal "ORKestrate" must already exist with a task). Runs inside the page.
export function seedPlanInPage() {
  const j = JSON.parse(localStorage.getItem("orkr.ritual.v1")); const base = j.goals[0]; const now = new Date(), iso = now.toISOString();
  const d = (n) => { const x = new Date(now); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  const goals = [base]; for (const t of ["Get better at golf", "Run a small shop", "Learn something new"]) { const g = JSON.parse(JSON.stringify(base)); g.id = "g-fx-" + goals.length; g.text = t; g.subtasks = []; j.goals.push(g); goals.push(g); }
  const mk = (i, text, extra) => Object.assign({ id: "fx" + i, text, who: "me", type: "me", agent_id: null, status: "assigned", done: false, done_at: null, rounds: [], notes: [], priority: "med", bucket: "today", created_at: iso, offer_set: true }, extra || {});
  const open = [[0, "Reply to the golf trip email", { priority: "high" }], [1, "Book a practice session", { bucket: "week", needed_by: d(1) }], [1, "Practice 50 wedge shots from 80 yards"], [2, "Pay the shop insurance", { priority: "high" }],
    [2, "Call the supplier about Monday", { bucket: "today" }], [2, "Quote a storage job", { bucket: "week" }], [0, "Draft the Product Hunt blurb", { bucket: "week" }], [0, "Update the ORKr pricing page", { bucket: "month" }],
    [3, "Plan a knitting project"], [3, "Pick the first Learn lesson", { bucket: "week" }], [1, "Order range balls"]];
  open.forEach((x, i) => goals[x[0]].subtasks.push(mk(i, x[1], x[2])));
  const done = [[0, "Check the SoundHook GitHub issues", {}], [1, "Send the tee time to a friend", {}], [2, "Clean up the demo folder", {}],
    [0, "Find 3 bounce houses under $200", { who: "agent", agent_id: "grok", done_by: "Grok", proof: "Three options found: Jump OC $179, Bounce Bros $189, Party Hop $195." }],
    [0, "Compare two Stripe payout settings", { who: "agent", agent_id: "grok", done_by: "Grok", proof: "Compared payout schedules; daily is available on his plan." }],
    [3, "Read the Learn page on compound interest", {}]];
  done.forEach((x, i) => goals[x[0]].subtasks.push(mk(100 + i, x[1], Object.assign({ done: true, status: "done", done_at: iso, done_by: "you" }, x[2]))));
  // a task with steps, mid-way
  goals[0].subtasks.push(mk(200, "Golf week plan", { who: "agent", agent_id: "grok", steps: [{ id: "st1", text: "Review practice notes", who: "agent", done: true }, { id: "st2", text: "Write the weekly plan", who: "agent", done: false }], step: 1 }));
  localStorage.setItem("orkr.ritual.v1", JSON.stringify(j));
  return goals.reduce((n, g) => n + g.subtasks.length, 0);
}
// Notes through the real path (add_note over MCP), same fields Grok sends.
export async function addNotes(mcp, gid) {
  const out = [];
  out.push(await mcp("add_note", { goal_id: gid, title: "Idea: Book a table task for Grok Bot", text: LONG }));
  out.push(await mcp("add_note", { goal_id: gid, title: "Fix paste bug and Learn wording: in progress", text: "the owner approved \"Fix and push\" at 7:09 AM PT. Working on it now: (1) paste the result stays hidden after Add task and Copy prompt, (2) Learn stories and llms files still say Ready for your OK and Check it. No agent task exists for this work yet, so this is a note on the goal." }));
  for (let i = 1; i <= NOTES.plain; i++) out.push(await mcp("add_note", { goal_id: gid, title: "Idea " + i + ": " + ["Weekly review card", "Tee time helper", "Storage quote template", "Range session log", "Launch tweet draft"][i % 5], text: "Idea " + i + ". " + LONG.slice(0, 160 + i * 10) }));
  for (const s of ["Paste fix and Learn wording: live", "Weekly numbers are in", "Golf Organizer clip: in progress", "Pricing page copy: in progress"]) out.push(await mcp("add_note", { goal_id: gid, title: s, text: s + ". Nothing needed from you." }));
  for (let i = 1; i <= NOTES.suggest; i++) out.push(await mcp("add_note", { goal_id: gid, title: "Task: Follow up idea " + i, text: "Follow up idea " + i + " for launch week.", as_task: true }));
  out.push(await mcp("add_note", { goal_id: gid, title: "Holiday plan", text: "Two steps for the holidays.", tasks: [{ title: "Buy gifts for the family" }, { title: "Book the golf trip tee times", for: "agent" }] }));
  out.push(await mcp("add_note", { goal_id: gid, title: "Launch plan", text: "Two steps for launch.", tasks: [{ title: "Post the launch thread" }, { title: "Email the waitlist" }] }));
  return out.filter((x) => x && x.ok).length;
}
