/* ORKr feature views: Start safe guide, Ideas notes, Reminders, Private vault.
   Loaded after app.js. Everything stays in this browser. Vault contents never reach exports, reminders, or notes. */
(function () {
  "use strict";
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const S = window.OrkrEngine, N = window.OrkrNotes, R = window.OrkrReminders, V = window.OrkrVault;
  const app = () => window.OrkrApp;
  const toast = (m) => app().toast(m);
  const notes = N.createNotesStore(localStorage);
  const rem = R.createRemindersStore(localStorage);
  const lockParam = /[?&]vaultLockMs=(\d+)/.exec(location.search);
  const vault = V.createVault({ storage: localStorage, autoLockMs: lockParam ? Math.max(1000, +lockParam[1]) : 5 * 60 * 1000, onLock: onVaultLock });
  const TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ""; } })();
  const NOTIFY_KEY = "orkr.notify.v1";

  let view = null;                 // which sheet is open
  const ui = { noteEdit: null, noteTag: null, noteLink: null, remEdit: null, remDraft: null, shown: new Set(), vaultEdit: null, vaultErr: "", vaultFails: 0, vaultWaitUntil: 0, busy: false };

  // ---------- sheet (full-screen panel) ----------
  function open(v, opts) {
    view = v; Object.assign(ui, opts || {});
    render(); const el = $("#sheet"); el.classList.remove("hidden"); el.scrollTop = 0; document.body.style.overflow = "hidden";
    const f = $("[data-autofocus]", el); if (f && !matchMedia("(pointer:coarse)").matches) f.focus();
  }
  function close() { view = null; ui.shown.clear(); $("#sheet").classList.add("hidden"); $("#sheet").innerHTML = ""; document.body.style.overflow = ""; refreshBadges(); const p = app().plan; if (p && !$("#output").classList.contains("hidden")) app().renderPlan(); }
  function render() {
    if (!view) return;
    const html = { safety: safetyView, notes: notesView, reminders: remindersView, vault: vaultView }[view]();
    const y = $("#sheet").scrollTop;
    $("#sheet").innerHTML = `<div class="wrap"><div class="row-between sheet-top"><span class="label">${esc({ safety: "Start safe", notes: "Ideas notes", reminders: "Reminders", vault: "Private vault" }[view])}</span><button type="button" class="ghost small" data-f="close">Close</button></div>${html}</div>`;
    $("#sheet").scrollTop = y;
  }

  // ---------- 1) Start safe ----------
  const SAFETY = [
    ["Keep secrets out of chats", "Never paste passwords, card numbers, Social Security numbers, or 2FA codes into an AI chat. A helpful agent never needs them. If a chat or site asks for one, stop there."],
    ["Start small", "Begin with low-stakes jobs like summaries, lists, and first drafts. Build trust before you hand over anything that matters."],
    ["Agents draft, you approve", "Set things up so agents prepare and you decide. Nothing gets sent, posted, booked, or bought until you say yes."],
    ["Double-check facts and numbers", "AI can sound confident and still be wrong. Check important facts, quotes, prices, and math against a source you trust."],
    ["Watch for scams and fake AI sites", "Use the official app, or a web address you typed yourself. Be wary of ads, texts, or emails with urgent AI deals, or links that ask you to log in or pay."],
    ["Know what gets saved", "Most AI tools keep your chats for a while. Look in the privacy settings to see what is kept, and turn off training or memory if you prefer and the option is offered."],
    ["Give the least access needed", "When an agent asks to connect your email, calendar, or files, pick read-only or the smallest option that works. You can remove access later in that account's settings."],
    ["Keep a person in charge of big decisions", "For money, health, and legal matters, use AI to prepare questions and notes, then decide with a qualified professional."],
    ["Protect kids and family", "Leave out children's names, schools, photos, and locations, and other people's private details. Share only what you would be fine with a stranger reading."]
  ];
  function safetyView() {
    return `
      <h1 class="sheet-h">Start safe</h1>
      <p class="lead">Feeling a little unsure about AI is normal. You stay in control, and a few simple habits go a long way. Here is how to begin with confidence.</p>
      <ol class="safe-list">${SAFETY.map(([t, b], i) => `<li class="card safe"><span class="num">${i + 1}</span><div><h3>${esc(t)}</h3><p>${esc(b)}</p></div></li>`).join("")}</ol>
      <section class="card">
        <h2>Your first safe week</h2>
        <ol class="steps">
          <li><b>Day 1:</b> ask an agent to summarize something public, like an article or a recipe.</li>
          <li><b>Days 2 and 3:</b> have it draft a message or a plan. You edit it and send it yourself.</li>
          <li><b>End of week:</b> note what it got right and wrong, then decide what to hand over next.</li>
        </ol>
      </section>
      <div class="callout"><b>Truly sensitive passwords</b> belong in a dedicated password manager, like the one built into your phone or a well-known app. ORKr's private vault is for small private notes on this device.</div>
      <p class="fine left">These are general tips to help you feel in control. They are not legal, medical, or security advice, and no tool can promise perfect safety.</p>
      <button type="button" class="primary big" data-f="close">Got it, let's go</button>`;
  }

  // ---------- 2) Ideas notes ----------
  function planOptions(selected) {
    const cur = app().plan, list = app().savedPlans();
    const opts = [];
    if (cur && !list.some((p) => p.id === cur.id)) opts.push([cur.id, cur.goal.statement + " (current)"]);
    list.forEach((p) => opts.push([p.id, p.goal.statement]));
    return `<option value="">No plan</option>` + opts.map(([id, t]) => `<option value="${esc(id)}" ${id === selected ? "selected" : ""}>${esc(t.length > 48 ? t.slice(0, 47) + "…" : t)}</option>`).join("");
  }
  function planTitle(id) { const cur = app().plan; if (cur && cur.id === id) return cur.goal.statement; const p = app().savedPlans().find((x) => x.id === id); return p ? p.goal.statement : ""; }
  function notesView() {
    const editing = ui.noteEdit ? notes.get(ui.noteEdit) : null;
    const tags = notes.tags();
    const list = notes.list(ui.noteTag ? { tag: ui.noteTag } : null);
    const n = editing || { title: "", body: "", tags: [], pinned: false, planId: ui.noteLink || "" };
    return `
      <h1 class="sheet-h">Ideas notes</h1>
      <p class="lead">Catch ideas before they slip away. Notes stay on this device. You can link one to a plan and include it when you export that plan.</p>
      <section class="card" id="note-form">
        <h2>${editing ? "Edit note" : "New note"}</h2>
        <input type="text" id="n-title" maxlength="120" placeholder="Title (optional)" value="${esc(n.title)}">
        <textarea id="n-body" rows="4" maxlength="50000" placeholder="Your idea" data-autofocus>${esc(n.body)}</textarea>
        <input type="text" id="n-tags" maxlength="120" placeholder="Tags, like video, launch" value="${esc((n.tags || []).join(", "))}">
        <div class="form-row">
          <label class="mini">Link to plan<select class="plat" id="n-plan">${planOptions(n.planId)}</select></label>
          <label class="check"><input type="checkbox" id="n-pin" ${n.pinned ? "checked" : ""}> Pin to top</label>
        </div>
        <p class="err hidden" id="n-err">Write a few words first.</p>
        <div class="actions"><button type="button" class="primary" data-f="note-save">${editing ? "Save note" : "Add note"}</button>${editing ? `<button type="button" class="ghost" data-f="note-cancel">Cancel</button>` : ""}</div>
      </section>
      ${tags.length ? `<div class="chips toggle filter"><button type="button" class="chip" data-f="note-tag" data-tag="" aria-pressed="${!ui.noteTag}">All</button>${tags.map((t) => `<button type="button" class="chip" data-f="note-tag" data-tag="${esc(t)}" aria-pressed="${ui.noteTag === t}">#${esc(t)}</button>`).join("")}</div>` : ""}
      <ul class="note-list">${list.length ? list.map((x) => `
        <li class="card note ${x.pinned ? "pinned" : ""}" data-id="${esc(x.id)}">
          <div class="row-between"><h3>${x.pinned ? `<span class="pin-dot" aria-label="Pinned"></span>` : ""}${esc(x.title || x.body.split("\n")[0].slice(0, 60))}</h3><span class="d">${esc(new Date(x.updated_at).toLocaleDateString())}</span></div>
          ${x.title ? `<p>${esc(x.body)}</p>` : x.body.includes("\n") || x.body.length > 60 ? `<p>${esc(x.body)}</p>` : ""}
          <div class="row tags">${(x.tags || []).map((t) => `<span class="tag">#${esc(t)}</span>`).join("")}${x.planId ? `<span class="tag plan">Plan: ${esc((planTitle(x.planId) || x.planTitle || "removed").slice(0, 40))}</span>` : ""}</div>
          <div class="row note-actions"><button type="button" class="ghost small" data-f="note-pin" data-id="${esc(x.id)}">${x.pinned ? "Unpin" : "Pin"}</button><button type="button" class="ghost small" data-f="note-edit" data-id="${esc(x.id)}">Edit</button><button type="button" class="ghost small danger" data-f="note-del" data-id="${esc(x.id)}">Delete</button></div>
        </li>`).join("") : `<li class="empty">${ui.noteTag ? "No notes with that tag." : "No notes yet. Your first idea goes above."}</li>`}</ul>`;
  }
  function saveNote() {
    const body = $("#n-body").value, planId = $("#n-plan").value;
    const data = { title: $("#n-title").value, body, tags: $("#n-tags").value, pinned: $("#n-pin").checked, planId, planTitle: planId ? planTitle(planId) : "" };
    if (!body.trim()) { $("#n-err").classList.remove("hidden"); return; }
    if (ui.noteEdit) { notes.update(ui.noteEdit, data); toast("Note saved"); } else { notes.add(data); toast("Note added"); }
    ui.noteEdit = null; render();
  }

  // ---------- 3) Reminders ----------
  const fmtWhen = (s) => { const d = R.parseLocal(s); return d ? d.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : s; };
  const BADGE = { overdue: ["Overdue", "overdue"], soon: ["Due soon", "soon"], done: ["Done", "done"], upcoming: ["", ""] };
  function linkOptions(sel) {
    const out = [`<option value="">No link</option>`];
    const cur = app().plan, plans = app().savedPlans().slice();
    if (cur && !plans.some((p) => p.id === cur.id)) plans.unshift(cur);
    const v = (l) => esc(JSON.stringify(l)), isSel = (l) => sel && sel.type === l.type && sel.id === l.id ? "selected" : "";
    const short = (t) => (t.length > 44 ? t.slice(0, 43) + "…" : t);
    if (plans.length) out.push(`<optgroup label="Plans">${plans.map((p) => { const l = { type: "plan", id: p.id, label: p.goal.statement }; return `<option value="${v(l)}" ${isSel(l)}>${esc(short(l.label))}</option>`; }).join("")}</optgroup>`);
    const tasks = plans.flatMap((p) => p.agents.map((a) => ({ type: "task", id: a.id, label: `${a.role} first task`, planId: p.id })));
    if (tasks.length) out.push(`<optgroup label="Tasks">${tasks.map((l) => `<option value="${v(l)}" ${isSel(l)}>${esc(short(l.label))}</option>`).join("")}</optgroup>`);
    const ns = notes.list();
    if (ns.length) out.push(`<optgroup label="Notes">${ns.map((x) => { const l = { type: "note", id: x.id, label: x.title || x.body.slice(0, 50) }; return `<option value="${v(l)}" ${isSel(l)}>${esc(short(l.label))}</option>`; }).join("")}</optgroup>`);
    return out.join("");
  }
  function defaultWhen() { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return R.toLocal(d); }
  function remindersView() {
    const editing = ui.remEdit ? rem.get(ui.remEdit) : null;
    const r = editing || ui.remDraft || { title: "", when: defaultWhen(), repeat: "none", details: "", link: null };
    const list = rem.list(), c = rem.counts();
    const nOn = localStorage.getItem(NOTIFY_KEY) === "on" && "Notification" in window && Notification.permission === "granted";
    return `
      <h1 class="sheet-h">Reminders</h1>
      <p class="lead">Small nudges keep a plan moving. Add each one to the calendar you already use, or keep it here.</p>
      ${c.overdue || c.soon ? `<p class="due-summary">${c.overdue ? `<span class="badge-due overdue">${c.overdue} overdue</span>` : ""}${c.soon ? `<span class="badge-due soon">${c.soon} due soon</span>` : ""}</p>` : ""}
      <section class="card" id="rem-form">
        <h2>${editing ? "Edit reminder" : ui.remDraft ? "Review suggested reminder" : "New reminder"}</h2>
        <input type="text" id="r-title" maxlength="160" placeholder="What to do" value="${esc(r.title)}" data-autofocus>
        <div class="form-row">
          <label class="mini grow">Date and time<input type="datetime-local" id="r-when" value="${esc(r.when)}"></label>
          <label class="mini">Repeat<select class="plat" id="r-repeat">${Object.entries(R.REPEATS).map(([k, v]) => `<option value="${k}" ${k === r.repeat ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>
        </div>
        <label class="mini">Link to<select class="plat" id="r-link">${linkOptions(r.link)}</select></label>
        <textarea id="r-details" rows="2" maxlength="1000" placeholder="Details (optional). Never put passwords or codes here.">${esc(r.details || "")}</textarea>
        <p class="err hidden" id="r-err"></p>
        <div class="actions"><button type="button" class="primary" data-f="rem-save">${editing ? "Save reminder" : ui.remDraft ? "Accept reminder" : "Add reminder"}</button>${editing || ui.remDraft ? `<button type="button" class="ghost" data-f="rem-cancel">Cancel</button>` : ""}</div>
      </section>
      <div class="row-between list-head"><h2 style="margin:0">Your reminders <span class="sub">${list.length}</span></h2>${list.length ? `<button type="button" class="ghost small" data-f="ics-all">Download all (.ics)</button>` : ""}</div>
      <ul class="rem-list">${list.length ? list.map((x) => { const st = R.status(x); const [bt, bc] = BADGE[st]; return `
        <li class="card rem ${bc}" data-id="${esc(x.id)}">
          <div class="row-between"><h3>${esc(x.title)}</h3>${bt ? `<span class="badge-due ${bc}">${bt}</span>` : ""}</div>
          <p class="when">${esc(fmtWhen(x.when))}${x.repeat !== "none" ? ` · ${esc(R.REPEATS[x.repeat])}` : ""}</p>
          ${x.link ? `<p class="d">Linked ${esc(x.link.type)}: ${esc(x.link.label)}</p>` : ""}
          <div class="row cal"><span class="label">Add to calendar</span>
            <button type="button" class="ghost small" data-f="ics-one" data-id="${esc(x.id)}">.ics file</button>
            <a class="ghost small btnlink" href="${esc(R.googleUrl(x, TZ))}" target="_blank" rel="noopener noreferrer">Google</a>
            <a class="ghost small btnlink" href="${esc(R.outlookUrl(x))}" target="_blank" rel="noopener noreferrer">Outlook</a></div>
          ${x.repeat !== "none" ? `<p class="d small">The Outlook link adds one event. Use the .ics file to keep it repeating.</p>` : ""}
          <div class="row note-actions">${x.done ? `<button type="button" class="ghost small" data-f="rem-reopen" data-id="${esc(x.id)}">Reopen</button>` : `<button type="button" class="ghost small" data-f="rem-done" data-id="${esc(x.id)}">${x.repeat === "none" ? "Mark done" : "Done, next one"}</button>`}<button type="button" class="ghost small" data-f="rem-edit" data-id="${esc(x.id)}">Edit</button><button type="button" class="ghost small danger" data-f="rem-del" data-id="${esc(x.id)}">Delete</button></div>
        </li>`; }).join("") : `<li class="empty">No reminders yet. Add one above, or accept the suggestions on your plan.</li>`}</ul>
      <section class="card">
        <h2>Browser notifications</h2>
        <p class="hint-muted" style="margin-top:0">Optional. ORKr can show a notification when a reminder is due, but only while this page is open. For reliable alerts, add reminders to your calendar. On iPhone, notifications only work if ORKr is added to your Home Screen.</p>
        ${"Notification" in window ? nOn ? `<button type="button" class="ghost" data-f="notify-off">Turn off notifications</button>` : `<button type="button" class="ghost" data-f="notify-on">Turn on notifications</button>` : `<p class="d">This browser does not support notifications.</p>`}
      </section>
      <section class="card soon">
        <span class="soon-tag">Coming soon</span>
        <h2>Calendar sync (two-way, with accounts)</h2>
        <p class="hint-muted" style="margin-top:0">Today, Add to calendar sends a copy. Changes you make in your calendar do not come back to ORKr. Two-way sync needs accounts and a server, so it is not built yet.</p>
      </section>`;
  }
  function readRemForm() {
    let link = null; try { link = $("#r-link").value ? JSON.parse($("#r-link").value) : null; } catch (e) { link = null; }
    return { title: $("#r-title").value, when: $("#r-when").value, repeat: $("#r-repeat").value, details: $("#r-details").value, link };
  }
  function saveRem() {
    const d = readRemForm(), err = $("#r-err");
    if (!d.title.trim()) { err.textContent = "Give the reminder a short title."; err.classList.remove("hidden"); return; }
    if (!R.parseLocal(d.when)) { err.textContent = "Pick a date and time."; err.classList.remove("hidden"); return; }
    if (ui.remEdit) { rem.update(ui.remEdit, d); toast("Reminder saved"); }
    else { if (ui.remDraft) { d.sourceKey = ui.remDraft.sourceKey; d.minutes = ui.remDraft.minutes; } rem.add(d); toast("Reminder added"); }
    ui.remEdit = null; ui.remDraft = null; render(); refreshBadges();
  }
  function download(name, text, type) {
    const blob = new Blob([text], { type }), url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  const slug = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "reminder";

  // Plan view card: suggestions the person accepts, edits, or skips.
  function pendingSuggestions(plan) {
    const skipped = plan.skipped_reminders || [];
    return R.suggestForPlan(plan, S).filter((s) => !rem.hasSource(s.sourceKey) && !skipped.includes(s.sourceKey));
  }
  function planRemindersCard(plan) {
    const pend = pendingSuggestions(plan);
    const mine = rem.list().filter((r) => r.sourceKey && r.sourceKey.startsWith(plan.id + ":"));
    return `
      <section class="card" id="plan-reminders">
        <div class="row-between"><h2 style="margin:0">Reminders</h2><button type="button" class="ghost small" data-f="open-reminders">Open reminders</button></div>
        <p class="hint-muted">${mine.length ? `${mine.length} added from this plan. ` : ""}${pend.length ? "Suggested from your plan. Accept, edit, or skip each one." : "All suggestions handled."}</p>
        ${pend.length ? `<ul class="sugg">${pend.map((s) => `
          <li data-key="${esc(s.sourceKey)}"><div><span class="kind">${esc(s.kind)}</span><b>${esc(s.title)}</b><span class="d">${esc(fmtWhen(s.when))}${s.repeat !== "none" ? ` · ${esc(R.REPEATS[s.repeat])}` : ""}</span></div>
          <div class="row"><button type="button" class="primary small" data-f="sug-accept" data-key="${esc(s.sourceKey)}">Accept</button><button type="button" class="ghost small" data-f="sug-edit" data-key="${esc(s.sourceKey)}">Edit</button><button type="button" class="ghost small danger" data-f="sug-skip" data-key="${esc(s.sourceKey)}">Skip</button></div></li>`).join("")}</ul>
          ${pend.length > 1 ? `<button type="button" class="ghost" data-f="sug-all" style="width:100%;margin-top:10px">Accept all ${pend.length}</button>` : ""}` : ""}
      </section>`;
  }
  function planNotesCard(plan) {
    const linked = notes.list({ planId: plan.id });
    return `
      <section class="card" id="plan-notes">
        <div class="row-between"><h2 style="margin:0">Ideas notes</h2><button type="button" class="ghost small" data-f="note-for-plan">Add a note</button></div>
        ${linked.length ? `<ul class="mini-notes">${linked.map((n) => `<li>${n.pinned ? `<span class="pin-dot" aria-label="Pinned"></span>` : ""}<b>${esc(n.title || n.body.slice(0, 60))}</b>${n.title ? ` <span class="d">${esc(n.body.slice(0, 80))}</span>` : ""}</li>`).join("")}</ul>` : `<p class="hint-muted">No notes linked to this plan yet.</p>`}
      </section>`;
  }
  function safetyCard(plan) {
    const t = S.safetyFor(plan).plan;
    const chk = (plan.goal.safety_checks || []).length;
    return `
      <section class="card safe-card">
        <div class="row-between"><h2 style="margin:0">Start safe</h2><button type="button" class="ghost small" data-f="open-safety">Full guide</button></div>
        ${chk ? `<p class="hint">Safety check: ${chk} of 3 done. Nice.</p>` : ""}
        <ul class="tips">${t.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      </section>`;
  }

  // ---------- 4) Private vault ----------
  function vaultView() {
    const twofa = `<div class="row-between soon-row"><span><b>Two-factor protection (with accounts)</b><br><span class="d">Needs accounts and a server. Not built yet, so it is not switched on.</span></span><span class="soon-tag" style="margin:0">Coming soon</span></div>`;
    const pm = `<p class="callout"><b>For truly sensitive passwords</b>, use a dedicated password manager, like the one built into your phone or a well-known app. This vault suits small private notes you want to keep on this device.</p>`;
    if (!vault.exists()) return `
      <h1 class="sheet-h">Private vault</h1>
      <p class="lead">A locked space on this device for things you do not want shared. It is encrypted with a passcode only you know, and it is never included in exports, reminders, or notes.</p>
      <section class="card">
        <h2>Create your vault</h2>
        <div class="warnbox"><b>If you forget your passcode, nobody can recover it.</b> Not us, not anyone. The vault would have to be erased and started over.</div>
        <label class="mini">Passcode (at least ${V.MIN_PASSCODE} characters)<input type="password" id="v-pass" autocomplete="new-password" data-autofocus></label>
        <label class="mini">Type it again<input type="password" id="v-pass2" autocomplete="new-password"></label>
        <p class="d small">Tip: a short phrase of 4 or more random words is strong and easier to remember.</p>
        <label class="check"><input type="checkbox" id="v-ack"> I understand a forgotten passcode cannot be recovered.</label>
        <p class="err ${ui.vaultErr ? "" : "hidden"}" id="v-err">${esc(ui.vaultErr)}</p>
        <button type="button" class="primary big" data-f="v-create" ${ui.busy ? "disabled" : ""}>${ui.busy ? "Creating…" : "Create vault"}</button>
      </section>
      ${pm}${twofa}`;
    if (!vault.isUnlocked()) {
      const wait = Math.max(0, Math.ceil((ui.vaultWaitUntil - Date.now()) / 1000));
      return `
      <h1 class="sheet-h">Private vault</h1>
      <section class="card locked-card">
        <div class="lock-mark" aria-hidden="true"></div>
        <h2>Your vault is locked</h2>
        <p class="hint-muted" style="margin-top:0">Enter your passcode to open it. It locks again after ${Math.round(vault.autoLockMs / 60000) || 1} ${Math.round(vault.autoLockMs / 60000) === 1 ? "minute" : "minutes"} without activity.</p>
        <input type="password" id="v-unlock" autocomplete="current-password" placeholder="Passcode" data-autofocus>
        <p class="err ${ui.vaultErr ? "" : "hidden"}" id="v-err">${esc(ui.vaultErr)}${wait ? ` Try again in ${wait}s.` : ""}</p>
        <button type="button" class="primary big" data-f="v-unlock" ${ui.busy ? "disabled" : ""}>${ui.busy ? "Unlocking…" : "Unlock"}</button>
      </section>
      <details class="card forgot"><summary>Forgot your passcode?</summary>
        <p class="hint-muted">It cannot be recovered. You can erase the vault and start a new one. Everything in it will be gone for good.</p>
        <button type="button" class="ghost danger" data-f="v-erase">Erase vault</button></details>
      ${pm}${twofa}`;
    }
    const items = vault.list();
    const ed = ui.vaultEdit ? items.find((i) => i.id === ui.vaultEdit) : null;
    return `
      <h1 class="sheet-h">Private vault</h1>
      <div class="row-between unlocked-bar"><span class="open-dot">Unlocked</span><button type="button" class="ghost small" data-f="v-lock">Lock now</button></div>
      <p class="d small">Locks after ${Math.round(vault.autoLockMs / 60000) || 1} ${Math.round(vault.autoLockMs / 60000) === 1 ? "minute" : "minutes"} without activity, and when you close the page.</p>
      <section class="card">
        <h2>${ed ? "Edit item" : "Add an item"}</h2>
        <input type="text" id="vi-title" maxlength="120" placeholder="Title, like Locker combo" value="${esc(ed ? ed.title : "")}" autocomplete="off">
        <textarea id="vi-body" rows="3" maxlength="10000" placeholder="The private part" autocomplete="off" spellcheck="false">${esc(ed ? ed.body : "")}</textarea>
        <div class="actions"><button type="button" class="primary" data-f="vi-save">${ed ? "Save item" : "Add to vault"}</button>${ed ? `<button type="button" class="ghost" data-f="vi-cancel">Cancel</button>` : ""}</div>
      </section>
      <ul class="vault-list">${items.length ? items.map((i) => `
        <li class="card vitem" data-id="${esc(i.id)}">
          <div class="row-between"><h3>${esc(i.title)}</h3><span class="d">${esc(new Date(i.updated_at).toLocaleDateString())}</span></div>
          <pre class="secret ${ui.shown.has(i.id) ? "" : "masked"}">${ui.shown.has(i.id) ? esc(i.body) : "••••••••••"}</pre>
          <div class="row note-actions"><button type="button" class="ghost small" data-f="vi-show" data-id="${esc(i.id)}">${ui.shown.has(i.id) ? "Hide" : "Show"}</button><button type="button" class="ghost small" data-f="vi-copy" data-id="${esc(i.id)}">Copy</button><button type="button" class="ghost small" data-f="vi-edit" data-id="${esc(i.id)}">Edit</button><button type="button" class="ghost small danger" data-f="vi-del" data-id="${esc(i.id)}">Delete</button></div>
        </li>`).join("") : `<li class="empty">Nothing here yet.</li>`}</ul>
      <p class="d small">Copied text stays on your clipboard until you copy something else.</p>
      ${pm}${twofa}`;
  }
  function onVaultLock(reason) {
    ui.shown.clear(); ui.vaultEdit = null;
    if (view === "vault") { render(); if (reason === "inactivity") toast("Vault locked after inactivity"); }
  }
  async function vaultAction(f, b) {
    ui.vaultErr = "";
    if (f === "v-create") {
      const p1 = $("#v-pass").value, p2 = $("#v-pass2").value;
      if (p1.length < V.MIN_PASSCODE) ui.vaultErr = `Use at least ${V.MIN_PASSCODE} characters.`;
      else if (p1 !== p2) ui.vaultErr = "The two passcodes do not match.";
      else if (!$("#v-ack").checked) ui.vaultErr = "Please tick the box to confirm you understand.";
      if (ui.vaultErr) return render();
      ui.busy = true; render();
      try { await vault.create(p1); toast("Vault created and unlocked"); } catch (e) { ui.vaultErr = "Could not create the vault in this browser."; }
      ui.busy = false; return render();
    }
    if (f === "v-unlock") {
      if (Date.now() < ui.vaultWaitUntil) { ui.vaultErr = "Too many tries."; return render(); }
      const p = $("#v-unlock").value; ui.busy = true; render();
      try { await vault.unlock(p); ui.vaultFails = 0; }
      catch (e) { ui.vaultFails++; ui.vaultErr = "That passcode did not work."; if (ui.vaultFails >= 3) ui.vaultWaitUntil = Date.now() + Math.min(30, 2 ** (ui.vaultFails - 2)) * 1000; }
      ui.busy = false; return render();
    }
    if (f === "v-lock") { vault.lock("manual"); toast("Vault locked"); return; }
    if (f === "v-erase") {
      const t = prompt("This permanently deletes everything in the vault. Type ERASE to confirm.");
      if (t === "ERASE") { vault.erase(); ui.vaultFails = 0; ui.vaultWaitUntil = 0; toast("Vault erased"); render(); }
      return;
    }
    if (f === "vi-save") {
      const d = { title: $("#vi-title").value, body: $("#vi-body").value };
      if (!d.title.trim() && !d.body.trim()) return;
      if (ui.vaultEdit) await vault.updateItem(ui.vaultEdit, d); else await vault.addItem(d);
      ui.vaultEdit = null; toast("Saved, encrypted"); return render();
    }
    if (f === "vi-cancel") { ui.vaultEdit = null; return render(); }
    const id = b.dataset.id;
    if (f === "vi-show") { ui.shown.has(id) ? ui.shown.delete(id) : ui.shown.add(id); return render(); }
    if (f === "vi-copy") { const it = vault.list().find((i) => i.id === id); return it && app().copy(it.body, b); }
    if (f === "vi-edit") { ui.vaultEdit = id; render(); $("#sheet").scrollTop = 0; return; }
    if (f === "vi-del") { if (confirm("Delete this item from the vault?")) { await vault.removeItem(id); ui.shown.delete(id); render(); } }
  }

  // ---------- events ----------
  async function onClick(e) {
    const b = e.target.closest("[data-f]"); if (!b) return;
    const f = b.dataset.f, id = b.dataset.id;
    if (f === "close") return close();
    if (f.startsWith("v-") || f.startsWith("vi-")) return vaultAction(f, b);
    if (f === "note-save") return saveNote();
    if (f === "note-cancel") { ui.noteEdit = null; return render(); }
    if (f === "note-edit") { ui.noteEdit = id; render(); $("#sheet").scrollTop = 0; return; }
    if (f === "note-pin") { notes.togglePin(id); return render(); }
    if (f === "note-del") { if (confirm("Delete this note?")) { notes.remove(id); if (ui.noteEdit === id) ui.noteEdit = null; toast("Note deleted"); render(); } return; }
    if (f === "note-tag") { ui.noteTag = b.dataset.tag || null; return render(); }
    if (f === "rem-save") return saveRem();
    if (f === "rem-cancel") { ui.remEdit = null; ui.remDraft = null; return render(); }
    if (f === "rem-edit") { ui.remEdit = id; ui.remDraft = null; render(); $("#sheet").scrollTop = 0; return; }
    if (f === "rem-del") { if (confirm("Delete this reminder?")) { rem.remove(id); render(); refreshBadges(); } return; }
    if (f === "rem-done") { const r = rem.complete(id); toast(r.repeat === "none" ? "Marked done" : `Next one: ${fmtWhen(r.when)}`); render(); return refreshBadges(); }
    if (f === "rem-reopen") { rem.reopen(id); render(); return refreshBadges(); }
    if (f === "ics-one") { const r = rem.get(id); download(`ORKr-${slug(r.title)}.ics`, R.toICS([r]), "text/calendar;charset=utf-8"); return toast("Calendar file ready"); }
    if (f === "ics-all") { download("ORKr-reminders.ics", R.toICS(rem.list().filter((r) => !r.done)), "text/calendar;charset=utf-8"); return toast("Calendar file ready"); }
    if (f === "notify-on") {
      try { const p = await Notification.requestPermission(); if (p === "granted") { localStorage.setItem(NOTIFY_KEY, "on"); toast("Notifications on while ORKr is open"); } else toast("Notifications were not allowed"); } catch (er) { toast("Notifications are not available here"); }
      return render();
    }
    if (f === "notify-off") { localStorage.removeItem(NOTIFY_KEY); toast("Notifications off"); return render(); }
  }
  function onPlanAction(b) {
    const f = b.dataset.f, plan = app().plan;
    if (f === "open-safety") return open("safety");
    if (f === "open-reminders") return open("reminders", { remEdit: null, remDraft: null });
    if (f === "note-for-plan") return open("notes", { noteEdit: null, noteLink: plan.id, noteTag: null });
    const key = b.dataset.key, all = pendingSuggestions(plan), s = all.find((x) => x.sourceKey === key);
    if (f === "sug-accept" && s) { rem.add(s); toast("Reminder added"); }
    else if (f === "sug-all") { all.forEach((x) => rem.add(x)); toast(`${all.length} reminders added`); }
    else if (f === "sug-skip" && s) { plan.skipped_reminders = (plan.skipped_reminders || []).concat(key); app().persist(); }
    else if (f === "sug-edit" && s) return open("reminders", { remEdit: null, remDraft: s });
    refreshBadges(); app().renderPlan();
    const card = $("#plan-reminders"); if (card) card.scrollIntoView({ block: "nearest" });
  }

  // ---------- badges + optional notifications (only while the page is open) ----------
  function refreshBadges() {
    const c = rem.counts(), el = $("#rem-count");
    if (el) { const n = c.overdue + c.soon; el.textContent = n; el.classList.toggle("hidden", !n); el.classList.toggle("overdue", !!c.overdue); }
    const vs = $("#vault-state"); if (vs) vs.textContent = vault.isUnlocked() ? "open" : "";
  }
  function tick() {
    refreshBadges();
    if (localStorage.getItem(NOTIFY_KEY) !== "on" || !("Notification" in window) || Notification.permission !== "granted") return;
    const now = Date.now();
    rem.list().forEach((r) => {
      const d = R.parseLocal(r.when); if (r.done || !d || r.notified_for === r.when) return;
      if (d.getTime() <= now && now - d.getTime() < 15 * 60000) {
        try { new Notification("ORKr reminder", { body: r.title, tag: r.id }); } catch (e) { /* some browsers need a service worker */ }
        rem.markNotified(r.id);
      }
    });
  }

  function init() {
    $("#sheet").addEventListener("click", onClick);
    $$("[data-view]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); open(b.dataset.view, { noteEdit: null, noteLink: null, remEdit: null, remDraft: null, vaultErr: "" }); }));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && view) close();
      if (e.key === "Enter" && view === "vault" && e.target.id === "v-unlock") vaultAction("v-unlock");
    });
    ["pointerdown", "keydown", "input", "scroll"].forEach((ev) => document.addEventListener(ev, () => vault.touch(), { passive: true, capture: true }));
    window.addEventListener("pagehide", () => vault.lock("pagehide"));
    tick(); setInterval(tick, 30000);
    const m = /[?&]view=(safety|notes|reminders|vault)/.exec(location.search); if (m) open(m[1]);
  }
  document.addEventListener("DOMContentLoaded", init);
  window.OrkrFeatures = { open, close, onPlanAction, safetyCard, planRemindersCard, planNotesCard, linkedNotes: (planId) => notes.list({ planId }), refreshBadges, _vault: vault, _notes: notes, _rem: rem };
})();
