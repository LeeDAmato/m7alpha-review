/* Client Studio: Tasks (builder 1, 24 Nov 2026; rebuilt 1 Dec 2026, Lee approved; PANEL_CONTRACT_2026-11-24.md).
   - The Tasks page, as columns on a laptop (tick, Task, Who, Due, Status), grouped by urgency (Late, This week, Later and
     no date), with filter buttons (Waiting on you / With M7Alpha / All open / Done), search, a person filter, "Late only",
     "My tasks" on a personal link, quick add (type, press Enter), dates typed in plain words ("friday", "5 dec"), and
     "Marked done. Undo" for 8 seconds. On a phone (under 900 px) the columns fold into two lines.
   - Our side (signed-in editors): the same table, plus "Internal: only M7Alpha sees this" (jobs.client_sees, filtered in
     the database), "Waiting on the client for N days", repeat, "what it is about" links, our notes and the Review card.
   - setup_39_tasks_plus.sql adds repeat, links, studio_task_set (a client changes date / who / repeat), and task emails.
     Until it has been run, the page works exactly as before: every new feature checks "plus" from the read first.
   - Task cards on the Review page are unchanged (load / render below).
   - Tasks also appear on the Calendar page: a small tick marker and the task name in the day (decorateCalendar, below),
     added to r4_pages.js's calendar from here without editing it.
   - For Home (wired by the lead): M7Tasks.summary(ctx) and M7Tasks.openTask(id). For the menu: M7Tasks.menuCount(ctx).
   - Round 3 (2 Dec 2026, Lee approved; setup_40_tasks_sheet.sql, revised), our side only, never on a client's page:
     * Time taken never includes idle time: a running timer is kept alive by a beat (studio_task_beat) once a minute while
       its row or window is on screen, the tab is visible and someone pressed a key, used the mouse or scrolled in the last
       5 minutes. No beat for 5 minutes = paused at the last beat; the row then asks "Paused after no activity. Add N min?"
       with the figure editable. Every click on our page that saves also counts as a beat.
     * Pieces of work: the sheet (one client, and all clients) shows one line per piece of work with its progress, time,
       first due date, people and worst marker; a click opens its steps in place; "Show every step" gives the flat list.
       "Possible duplicates" (Merge) and "Untouched for 30 days" (Archive): nothing happens without a click.
     * window.M7Yes: "Waiting on your yes", the things that wait only on Lee's final yes (list, open, row, done, drop).
   Every read and write goes through database functions that check the link first. Globals: window.M7Tasks, window.M7Yes.
   Classes start with tk-. Browser keys start with m7r-tk:. */
(function () {
  "use strict";
  const TEAM_NAMES = ["Lee", "Maurice", "M7Alpha"];
  const st = {
    tasks: null, people: [], plus: false, emailsOff: null, team: null, err: null,
    win: null, winRoot: null, winPanel: null, order: [], openWant: null, v40: false, adding: false,
    view: "one", all: null, sheet: false, groupBy: null, clientF: "", addClient: null, addDue: null, tick: null, filter: null, mine: null, q: "", who: "", lateOnly: false,
    sort: { by: "due", dir: 1 }, editing: null, focus: null, undo: null, files: new Map(), internalNew: false,
    // round 3: pieces of work (null = not there yet), "Show every step", open pieces, housekeeping, paused timers, clock skew
    works: null, flat: null, openW: null, house: null, inGroup: false, stale: new Map(), skew: 0,
  };
  const IDLE = 5 * 60 * 1000;          // no activity for 5 minutes = a timer pauses at its last beat
  const PHONE_W = 900;

  // ---------- small helpers ----------
  const skey = (k) => "m7r-tk:" + k;
  const sget = (k, d) => { try { const v = localStorage.getItem(skey(k)); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const sset = (k, v) => { try { if (v == null) localStorage.removeItem(skey(k)); else localStorage.setItem(skey(k), JSON.stringify(v)); } catch (e) {} };
  const pad = (n) => String(n).padStart(2, "0");
  const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today0 = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };
  function dayDiff(d) { return Math.round((new Date(d + "T00:00:00") - today0()) / 864e5); }
  function dueText(d) {
    if (!d) return "";
    const n = dayDiff(d), dt = new Date(d + "T12:00:00");
    if (n === 0) return "Today";
    if (n === 1) return "Tomorrow";
    if (n === -1) return "Yesterday";
    if (n > 1 && n < 7) return dt.toLocaleDateString("en-GB", { weekday: "short" }) + " " + dt.getDate() + " " + dt.toLocaleDateString("en-GB", { month: "short" });
    return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(dt.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
  }
  // "Please answer by Thursday 27 Nov" / "Answer was due Thursday 27 Nov" (the host's own, when it gives one)
  function answerBy(ctx, d) {
    if (!d) return "";
    if (typeof ctx.fmtAnswerBy === "function") { try { const s = ctx.fmtAnswerBy(d); if (s) return s; } catch (e) {} }
    const dt = new Date(d + "T12:00:00");
    const day = dt.toLocaleDateString("en-GB", { weekday: "long" }) + " " + dt.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    return dayDiff(d) < 0 ? "Answer was due " + day : "Please answer by " + day;
  }
  const when = (iso) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const initials = (n) => (n || "?").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const clientName = (ctx) => {
    const c = (ctx.clients || []).find((x) => (x.code || x.link_code) === ctx.code);
    return ctx.clientName || c?.name || "the client";
  };
  const READS = new Set(["studio_tasks", "studio_tasks_team", "get_task_cards", "get_uploads", "get_documents", "get_documents_team", "studio_tasks_all", "studio_internal_overview", "task_file_open",
    "studio_task_beat", "studio_works", "studio_yes_list", "studio_session_tasks"]);
  async function call(ctx, fn, args) {
    if (!READS.has(fn)) { try { cache.clear(); inflight.clear(); } catch (e) {} }
    const r = await ctx.rpc(fn, args);
    if (r && r.error) { const e = new Error(r.error); e.code = r.error; e.data = r; throw e; }
    if (!READS.has(fn)) { try { dispatchEvent(new CustomEvent("m7tasks-saved", { detail: { fn } })); } catch (e) {} }      // [E3] the Sessions page's tasks panel reads again
    return r;
  }
  const say = (ctx, text) => { try { ctx.toast(text); } catch (e) {} };
  // [A5] the small marks on a task whose title opens a document, or a piece / batch on Content
  const DOCI = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 1.8H4.5a1.3 1.3 0 0 0-1.3 1.3v9.8a1.3 1.3 0 0 0 1.3 1.3h7a1.3 1.3 0 0 0 1.3-1.3V5.1Z"/><path d="M9.3 1.8v3.4h3.4M5.8 8.6h4.4M5.8 11h3"/></svg>';
  const PICI = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2.5" width="12" height="11" rx="1.6"/><circle cx="6" cy="6.3" r="1.2"/><path d="m14 10.5-3.2-3.2L4.5 13.5"/></svg>';
  const NAME_FIRST = "Please type your name first, so M7Alpha knows who it's from.";
  const sorry = (ctx, e) => say(ctx, e && e.code === "not_allowed"
    ? "This link no longer opens your tasks. Please ask M7Alpha for your link."
    : e && e.code === "name" ? NAME_FIRST
    : e && e.code === "date" ? "Please pick a date from today on."
    : "That didn't save. Please check your connection and try again.");
  const canSee = (ctx) => !!(ctx.token || ctx.code);
  const typedName = (ctx) => {
    try { const n = typeof ctx.visitorName === "function" ? ctx.visitorName() : ctx.reviewerName; return String(n || "").trim(); } catch (e) { return ""; }
  };
  async function writeArgs(ctx) {
    if (ctx.token) return { p_token: ctx.token };
    let n = typedName(ctx);
    if (!n && typeof ctx.askName === "function") { try { n = String((await ctx.askName()) || "").trim(); } catch (e) { n = ""; } }
    if (!n) { const e = new Error("name"); e.code = "name"; throw e; }
    return { p_token: null, p_name: n };
  }
  async function write(ctx, fn, args) { return call(ctx, fn, Object.assign({ p_client_code: ctx.code }, args, await writeArgs(ctx))); }
  const TICK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.4 3 3 6-6.4"/></svg>';
  const SORTI = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 4.5 6 2l2.5 2.5M3.5 7.5 6 10l2.5-2.5"/></svg>';
  const btn = (ctx, label, cls, onclick, extra = {}) => ctx.h("button", { type: "button", class: "tk-btn " + (cls || ""), onclick, ...extra }, label);
  const phone = () => { try { return window.matchMedia(`(max-width: ${PHONE_W - 0.02}px)`).matches; } catch (e) { return false; } };
  const REPEAT = { "": "Does not repeat", week: "Every week", month: "Every month", quarter: "Every 3 months" };
  const days = (n) => n + (n === 1 ? " day" : " days");

  // ---------- dates typed in plain words: "friday", "tomorrow", "next week", "5 dec", "dec 5", "5/12", "in 3 days" ----------
  const WD = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const MO = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  function parseDay(text, now) {
    const s = String(text || "").trim().toLowerCase().replace(/[,.]/g, " ").replace(/\s+/g, " ").replace(/(\d)(st|nd|rd|th)\b/g, "$1");
    if (!s) return null;
    const t = now ? new Date(now) : new Date(); t.setHours(12, 0, 0, 0);
    const add = (n) => { const d = new Date(t); d.setDate(d.getDate() + n); return isoDay(d); };
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return isNaN(new Date(s + "T12:00:00")) ? null : s;
    if (s === "today" || s === "now") return add(0);
    if (s === "tomorrow" || s === "tmrw" || s === "tmr") return add(1);
    if (s === "next week") return add(((8 - t.getDay()) % 7) || 7);            // next Monday
    if (s === "end of week" || s === "this week") return add((5 - t.getDay() + 7) % 7);
    let m = s.match(/^in (\d{1,3}) (day|days|week|weeks)$/);
    if (m) return add(Number(m[1]) * (m[2].startsWith("week") ? 7 : 1));
    m = s.match(/^(next |this )?([a-z]{3,9})$/);
    if (m) {
      const i = WD.findIndex((w) => w.startsWith(m[2]) && m[2].length >= 3);
      if (i >= 0) { let n = (i - t.getDay() + 7) % 7; if (m[1] === "next ") n = n === 0 ? 7 : n + (n < 7 ? 0 : 0); return add(n); }
    }
    const year = (mo, d, y) => {
      let yy = y ? Number(y.length === 2 ? "20" + y : y) : t.getFullYear();
      let dt = new Date(yy, mo, d, 12);
      if (dt.getMonth() !== mo || dt.getDate() !== d) return null;
      if (!y && (dt - t) / 864e5 < -1) dt = new Date(yy + 1, mo, d, 12);      // "5 jan" in December means next January
      return isoDay(dt);
    };
    m = s.match(/^(\d{1,2}) ([a-z]{3,9})(?: (\d{2,4}))?$/);
    if (m) { const mo = MO.indexOf(m[2].slice(0, 3)); if (mo >= 0) return year(mo, Number(m[1]), m[3]); }
    m = s.match(/^([a-z]{3,9}) (\d{1,2})(?: (\d{2,4}))?$/);
    if (m) { const mo = MO.indexOf(m[1].slice(0, 3)); if (mo >= 0) return year(mo, Number(m[2]), m[3]); }
    m = s.match(/^(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?$/);                 // day/month, as written in Malta
    if (m) return year(Number(m[2]) - 1, Number(m[1]), m[3]);
    return null;
  }

  // ---------- one shape for both views ----------
  // Client rows come from _task_for_visitor; our rows from to_jsonb(jobs). norm() gives the page one shape.
  function normClient(t, ctx) {
    return {
      id: t.id, title: t.title, notes: t.notes || "", done: !!t.done, doneAt: t.done_at || null, due: t.due_on || null,
      who: t.for_me ? "You" : (t.assignee || ""), whoName: t.assignee || "", forClient: !!t.for_client, forMe: !!t.for_me,
      canTick: !!t.can_tick, canEdit: !!(st.plus && (t.can_edit ?? t.can_tick)), repeat: t.repeat_every || "", link: t.link || null,
      comments: t.comments || [], asked: !!t.asked, addedBy: t.added_by || "M7Alpha", createdAt: t.created_at, internal: false,
      mineAdded: !!(ctx.person && t.added_by === ctx.person.name), raw: t,
    };
  }
  function normTeam(t) {
    const done = !!t.done_at, forClient = !!t.for_person;
    return {
      id: t.id, title: t.title, notes: t.notes || "", done, doneAt: t.done_at || null, due: t.due_on || null,
      who: t.assignee || "", whoName: t.assignee || "", forClient, forMe: false, canTick: true, canEdit: true,
      repeat: t.repeat_every || "", link: t.link_kind ? { kind: t.link_kind, id: t.link_id, key: t.link_key } : null,
      comments: t.comments || [], asked: !!t.ask_client_at && !done, addedBy: t.added_by || t.created_by || "", createdAt: t.created_at,
      internal: t.client_sees === false, since: forClient && !done ? (t.moved_to_client_at || t.ask_client_at || t.created_at) : null, raw: t,
      // setup_40, our side only: never in anything a client reads (see _task_for_visitor)
      clientCode: t.client_code || null, clientName: t.client_name || null, clientId: t.client_id || null, clientInternal: !!t.client_internal,
      work: done ? "done" : (t.work_status || ""), startedAt: t.started_at || null, minutes: Number(t.time_minutes || 0), timerAt: t.timer_started_at || null,
      // round 3 (revised setup_40): the timer's last beat, the piece of work, archived
      beatAt: t.timer_last_beat_at || null, beats: "timer_last_beat_at" in t, workId: t.work_id || null, archived: !!t.archived_at, updatedAt: t.updated_at || null,
      // round 7 (setup_41), ours only: the session working on it (its board id and a short name), and when it became Ready
      sessionId: t.session_id || null, sessionName: t.session_name || null, readyAt: t.ready_at || null,
    };
  }
  const teamTasks = () => (st.view === "all" ? ((st.all && st.all.tasks) || []) : ((st.team && st.team.tasks) || []));
  const rows = (ctx) => (ctx.team && !ctx.clientView ? teamTasks().map(normTeam) : (st.tasks || []).map((t) => normClient(t, ctx)));
  // the client a row belongs to (the all-clients sheet mixes them); a ctx whose code is that client's
  const codeOf = (r, ctx) => (r && r.clientCode) || ctx.code;
  function cx(r, ctx) {
    const code = codeOf(r, ctx);
    if (code === ctx.code) return ctx;
    const o = Object.create(ctx); Object.defineProperty(o, "code", { value: code }); return o;
  }
  function peopleFor(r) {
    if (st.view === "all") return ((st.all && st.all.people) || []).filter((p) => (p.client_ids || []).includes(r.clientId));
    return (st.team && st.team.people) || [];
  }
  // round 7 (setup_41): "Ready for you" = the session did its part and the task waits on Lee. Offered only once the
  // database knows it (st.s41: our tasks carry session_id); before that the Status box is exactly as it was.
  const WORK = { "": "Not started", in_progress: "In progress", ready: "Ready for you", done: "Done" };
  const workOpts = (r) => Object.entries(WORK).filter(([v]) => v !== "ready" || st.s41 || (r && r.work === "ready"));
  // the session on a task, as a small label: "Claude · working" / "Astra · needs you" / "… · finished" from the board
  // (window.M7Sessions, r4_tv.js) when it can be read, else the session's name. A click opens its card on Sessions.
  const sessText = (id, name) => { try { if (window.M7Sessions && typeof M7Sessions.info === "function") return M7Sessions.info(id, name); } catch (e) {}
    return { text: name || "Session", state: null }; };
  // [E5, 3 Dec 2026] sessions are the board's owner's only (setup_43; index.html keeps it as TEAM.owner)
  const sessOwner = () => { try { return TEAM.owner === true; } catch (e) { return false; } };
  const openSess = (id) => { try { if (window.M7Sessions && typeof M7Sessions.open === "function") M7Sessions.open(id); } catch (e) {} };
  function sessPill(r, ctx, big) {
    const i = sessText(r.sessionId, r.sessionName);
    return ctx.h("button", { type: "button", class: "tk-sess tk-sess-" + (i.state || "name") + (big ? " tk-sess-big" : ""), "data-sess": r.sessionId, "data-name": r.sessionName || "",
      title: "Open the session" + (r.sessionName ? ": " + r.sessionName : ""), "aria-label": "Open the session: " + i.text,
      onclick: (e) => { e.stopPropagation(); openSess(r.sessionId); } }, i.text);
  }
  addEventListener("m7sessions", () => {          // the board was read again: the labels on the page take its states
    document.querySelectorAll(".tk-sess[data-sess]").forEach((b) => { const i = sessText(b.dataset.sess, b.dataset.name);
      b.textContent = i.text; b.setAttribute("aria-label", "Open the session: " + i.text);
      b.className = "tk-sess tk-sess-" + (i.state || "name") + (b.classList.contains("tk-sess-big") ? " tk-sess-big" : ""); });
  });
  let sessAsked = 0;
  const askSessions = () => { if (Date.now() - sessAsked < 30000) return; sessAsked = Date.now(); try { if (window.M7Sessions && M7Sessions.read) M7Sessions.read(); } catch (e) {} };
  function fmtMin(m) { m = Math.round(Number(m) || 0); if (m <= 0) return ""; const hh = Math.floor(m / 60), mm = m % 60; return hh ? hh + "h" + (mm ? " " + mm + "m" : "") : mm + "m"; }
  function parseMin(t) {          // "1h 30m", "45m", "1.5h", "90", "1:30" -> minutes; "" -> 0; anything else -> null
    const s = String(t || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/minutes?|mins?/g, "m").replace(/hours?|hrs?/g, "h");
    if (!s) return 0;
    let m = s.match(/^(\d{1,2}):(\d{2})$/); if (m) return Number(m[1]) * 60 + Number(m[2]);
    m = s.match(/^(\d+(?:[.,]\d+)?) ?h(?: ?(\d{1,3}) ?m?)?$/); if (m) return Math.round(parseFloat(m[1].replace(",", ".")) * 60) + Number(m[2] || 0);
    m = s.match(/^(\d{1,4}) ?m?$/); if (m) return Number(m[1]);
    return null;
  }
  const dShort = (iso) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");
  // the database's clock, as near as we know it (st.skew from the last beat), so "5 minutes" means the same on both sides
  const nowDb = () => Date.now() + (st.skew || 0);
  // a running timer with no beat for 5 minutes is paused at its last beat (the database refuses a late beat)
  const lastBeat = (r) => new Date(r.beatAt || r.timerAt).getTime();
  const isStale = (r) => !!(r && r.timerAt && (st.stale.has(r.id) || (r.beats && nowDb() - lastBeat(r) > IDLE)));
  // the minutes a person's timer adds: nearest 5, nothing under 3 minutes (setup_40's _timer_minutes, the same rule)
  const roundTimer = (ms) => { const s = ms / 1000; return s < 180 ? 0 : Math.round(s / 300) * 5; };
  const pausedMin = (r) => (st.stale.has(r.id) && st.stale.get(r.id) != null ? st.stale.get(r.id) : roundTimer(lastBeat(r) - new Date(r.timerAt).getTime()));
  // the minutes on a running timer so far: up to now while it is live, up to the last beat once it has paused
  const timerMin = (r) => (r.timerAt ? Math.max(0, Math.floor(((isStale(r) ? lastBeat(r) : nowDb()) - new Date(r.timerAt)) / 60000)) : 0);

  // ---------- the data ----------
  // one read in flight per link: two draws in a row share it instead of asking twice (round 2, item 8)
  // A finished read is reused for 3 seconds too (the menu count and the page ask within a moment of each other); any
  // write forgets them all (call() below), so nothing stale is shown after a change.
  const inflight = new Map();
  function once(key, make) {
    const hit = inflight.get(key);
    if (hit && (!hit.at || Date.now() - hit.at < 3000)) return hit.p;
    const rec = { p: Promise.resolve().then(make), at: 0 };
    inflight.set(key, rec);
    rec.p.then(() => { rec.at = Date.now(); }, () => { if (inflight.get(key) === rec) inflight.delete(key); });
    return rec.p;
  }
  async function loadClient(ctx) {
    const r = await once("c|" + ctx.code + "|" + (ctx.token || ""), () => call(ctx, "studio_tasks", { p_token: ctx.token || null, p_client_code: ctx.code }));
    st.tasks = r.tasks || []; st.people = r.people || []; st.plus = !!r.plus; st.emailsOff = r.emails_off ?? null; st.err = null;
    return r;
  }
  async function loadTeam(ctx) {
    if (st.view === "all") return loadAll(ctx);
    const code = ctx.code;
    const [r, w] = await Promise.all([once("t|" + code, () => call(ctx, "studio_tasks_team", { p_client_code: code })),
      // round 3: this client's pieces of work; not there yet (or failing) = null, and the sheet stays a flat list
      once("w|" + code, () => call(ctx, "studio_works", { p_client_code: code })).then((x) => (x && Array.isArray(x.works) ? x.works : null), () => null)]);
    st.team = r; st.plus = !!r.plus;
    st.sheet = (r.tasks || []).some((t) => "work_status" in t) || !!r.sheet;
    st.s41 = (r.tasks || []).some((t) => "session_id" in t);          // round 7: setup_41 has run
    st.works = st.sheet ? w : null; st.worksCode = code;
    return r;
  }
  async function loadAll(ctx) {          // setup_40: every client's tasks in one sheet (signed-in editors only)
    const r = await once("all", () => call(ctx, "studio_tasks_all", {}));
    st.all = r; st.plus = true; st.sheet = true;
    st.s41 = (r.tasks || []).some((t) => "session_id" in t);          // round 7: setup_41 has run
    return r;
  }
  // the pieces of work the sheet showing now groups by (null = not there yet: the flat list, as before)
  const worksNow = () => (st.view === "all" ? (st.all && Array.isArray(st.all.works) ? st.all.works : null) : st.works);
  const worksOf = (code, ctx) => (worksNow() || []).filter((w) => (w.client_code || ctx.code) === code);
  const workName = (r) => { const w = (worksNow() || []).find((x) => x.id === r.workId); return w ? w.name : ""; };
  const grouped = (ctx) => isTeam(ctx) && st.sheet && Array.isArray(worksNow()) && !flatOn();
  const flatOn = () => { if (st.flat == null) st.flat = !!sget("flat", false); return st.flat; };
  const openSet = () => { if (!st.openW) st.openW = new Set(sget("open-works", []) || []); return st.openW; };
  const saveOpen = () => sset("open-works", [...openSet()].slice(-60));
  const isTeam = (ctx) => !!(ctx.team && !ctx.clientView);
  const reload = (ctx) => (isTeam(ctx) ? loadTeam(ctx) : loadClient(ctx));

  // ---------- filters, groups and sorting ----------
  function filterDefs(ctx) {
    const team = isTeam(ctx);
    return team
      ? [["client", "Waiting on the client", (r) => !r.done && r.forClient], ["ours", "With M7Alpha", (r) => !r.done && !r.forClient],
         ...(st.s41 ? [["ready", "Ready for you", (r) => !r.done && r.work === "ready"]] : []),          // round 7 (setup_41)
         ["internal", "Internal", (r) => !r.done && r.internal], ["open", "All open", (r) => !r.done], ["done", "Done", (r) => r.done]]
      : [["yours", "Waiting on you", (r) => !r.done && r.forClient], ["ours", "With M7Alpha", (r) => !r.done && !r.forClient],
         ["open", "All open", (r) => !r.done], ["done", "Done", (r) => r.done]];
  }
  const mineOn = (ctx) => !isTeam(ctx) && !!ctx.token && !!ctx.person && st.mine !== false;
  const isMine = (r) => r.forMe || r.mineAdded;
  function visible(ctx, all) {
    let list = all;
    if (mineOn(ctx)) list = list.filter(isMine);
    const def = filterDefs(ctx).find((f) => f[0] === st.filter) || filterDefs(ctx)[0];
    list = list.filter(def[2]);
    if (st.q) { const q = st.q.toLowerCase(); list = list.filter((r) => (r.title + " " + r.notes + " " + r.whoName).toLowerCase().includes(q)); }
    if (st.who) list = list.filter((r) => (st.who === "_nobody" ? !r.whoName : r.whoName === st.who));
    if (st.lateOnly) list = list.filter((r) => !r.done && r.due && dayDiff(r.due) < 0);
    if (st.view === "all" && isTeam(ctx) && st.clientF) list = list.filter((r) => r.clientCode === st.clientF);
    return list;
  }
  function sortRows(list) {
    const { by, dir } = st.sort;
    const key = { client: (r) => (r.clientName || "~").toLowerCase(), work: (r) => ["ready", "in_progress", "", "done"].indexOf(r.work),
      started: (r) => r.startedAt || "9999", done: (r) => r.doneAt || "9999", time: (r) => r.minutes + timerMin(r) }[by];
    return list.slice().sort((a, b) => {
      if (key) { const x = key(a), y = key(b); if (x !== y) return x < y ? -dir : dir; }
      if (by === "who") { const x = (a.whoName || "~").toLowerCase(), y = (b.whoName || "~").toLowerCase(); if (x !== y) return x < y ? -dir : dir; }
      const da = a.due || "9999-99-99", db = b.due || "9999-99-99";
      if (da !== db) return da < db ? -dir : dir;
      return String(a.title).localeCompare(String(b.title));
    });
  }
  function groups(list, doneView) {
    const by = st.groupBy;
    if (by && by !== "due") {
      const m = new Map(), label = { client: (r) => r.clientName || "This client", status: (r) => WORK[r.work] || "Not started", person: (r) => r.whoName || "Nobody yet" }[by];
      list.forEach((r) => { const k = label(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
      const SO = ["Ready for you", "In progress", "Not started", "Done"];
      const keys = [...m.keys()].sort((a, b) => (by === "status" ? SO.indexOf(a) - SO.indexOf(b) : a.localeCompare(b)));
      return keys.map((k) => [k, sortRows(m.get(k))]);
    }
    if (doneView) return [["Done", list.slice().sort((a, b) => String(b.doneAt || "").localeCompare(String(a.doneAt || "")))]];
    const late = [], week = [], later = [];
    list.forEach((r) => { const n = r.due ? dayDiff(r.due) : null; (n != null && n < 0 ? late : n != null && n <= 6 ? week : later).push(r); });
    return [["Late", sortRows(late)], ["This week", sortRows(week)], ["Later and no date", sortRows(later)]];
  }
  function status(r) {
    if (r.done) return ["Done", "done"];
    if (!r.due) return ["Open", "open"];
    const n = dayDiff(r.due);
    if (n < 0) return [days(-n) + " late", "late"];
    if (n === 0) return ["Today", "soon"];
    if (n === 1) return ["Tomorrow", "soon"];
    if (n <= 6) return ["In " + days(n), "soon"];
    return ["Open", "open"];
  }

  // ---------- the shared client link: one line, and "I lost my link" ----------
  function needPerson(el, ctx) {
    const h = ctx.h;
    const msg = h("p", { class: "tk-hint", "aria-live": "polite" });
    const box = h("div", { class: "tk-lost", hidden: true });
    const email = h("input", { type: "email", class: "tk-input", placeholder: "Your email address", "aria-label": "Your email address", autocomplete: "email", maxlength: "200" });
    const send = btn(ctx, "Tell M7Alpha", "tk-primary", async () => {
      const v = email.value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { msg.textContent = "Please type your email address."; email.focus(); return; }
      send.disabled = true; msg.textContent = "Sending…";
      try {
        await ctx.rpc("studio_lost_link", { p_client_code: ctx.code, p_email: v });
        box.hidden = true; lost.hidden = true;
        msg.textContent = "Thank you. Ask M7Alpha, we'll send it again.";
      } catch (e) { send.disabled = false; msg.textContent = "That didn't go through. Please ask M7Alpha for your link."; }
    });
    box.append(h("label", { class: "tk-lab", text: "Type the email we have for you. We'll let the team know." }), email, h("div", { class: "tk-row" }, send));
    const lost = h("button", { type: "button", class: "tk-link", text: "I lost my link", onclick: () => { box.hidden = false; lost.hidden = true; email.focus(); } });
    el.replaceChildren(h("div", { class: "tk-page" }, h("div", { class: "tk-box tk-gate" },
      h("p", { class: "tk-gatep", text: "Open your personal link to see this. Lost it? Ask M7Alpha." }), lost, box, msg)));
  }

  // ---------- the page ----------
  // which sheet an element shows ("one" client, or "all"): kept on the element, so two pages never mix
  const useView = (el) => { if (el && el._tkView) st.view = el._tkView; };
  function renderPage(el, ctx) { el._tkView = "one"; st.view = "one"; return renderCommon(el, ctx); }
  function renderAll(el, ctx) {          // our side only: every client's tasks in one sheet
    ctx = ctx || hostCtx();
    if (!ctx || !ctx.team || ctx.clientView) { el.replaceChildren(); return; }
    el._tkView = "all"; st.view = "all"; el.classList.add("tk-allhost");
    return renderCommon(el, ctx);
  }
  const SOON = "This arrives with the next update.";
  const missing = (e) => /could not find|PGRST202|HTTP 404|schema cache/i.test(String((e && (e.message || e.code)) || e));
  // The page can be drawn before the host knows whether we are signed in as the team. When this browser holds a team
  // sign-in (Supabase's sb-...-auth-token) and we are not in "Client view", wait for the host's answer, at most 1.5
  // seconds, before reading anything; after that, behave as before. A client's browser holds no such sign-in, so a
  // client link never waits.
  let teamWait = null, teamKnown = false;
  function maybeTeam() {
    if (teamKnown) return false;
    try { if (sessionStorage.getItem("m7r-clientview") === "1") return false; } catch (e) {}
    try { for (let i = 0; i < localStorage.length; i++) if (/^sb-.+-auth-token$/.test(localStorage.key(i) || "")) return true; } catch (e) {}
    return false;
  }
  function waitForTeam(ctx) {
    if (!teamWait) teamWait = new Promise((done) => {
      const t0 = Date.now();
      const look = () => { if (ctx.team || Date.now() - t0 > 1500) { teamKnown = true; done(); } else setTimeout(look, 50); };
      look();
    });
    return teamWait;
  }
  function renderCommon(el, ctx) {
    const h = ctx.h;
    useView(el);
    if (!isTeam(ctx) && !ctx.team && maybeTeam()) {
      if (!el.querySelector(".tk-page")) el.replaceChildren(h("div", { class: "tk-page" }, h("p", { class: "tk-hint", text: "Loading the tasks…" })));
      waitForTeam(ctx).then(() => { if (el.isConnected) renderCommon(el, ctx); });
      return;
    }
    if (!isTeam(ctx) && !canSee(ctx)) return needPerson(el, ctx);
    if (!el.querySelector(".tk-page")) el.replaceChildren(h("div", { class: "tk-page" }, h("p", { class: "tk-hint", text: isTeam(ctx) ? "Loading the tasks…" : "Loading your tasks…" })));
    el._tkCtx = ctx; el._tkCode = ctx.code; st.el = el;
    // the host redraws its pages often: draw at once from what we already have for this link, then quietly refresh
    const key = (st.view === "all" ? "*all*" : ctx.code) + "|" + (isTeam(ctx) ? "t" : "c"), have = st.key === key && (isTeam(ctx) ? (st.view === "all" ? st.all : st.team) : st.tasks);
    const snap = () => JSON.stringify(isTeam(ctx) ? (st.view === "all" ? st.all : st.team) : [st.tasks, st.people]);
    const before = have ? snap() : null;
    if (have) draw(el, ctx);
    reload(ctx).then(() => {
      useView(el);
      st.key = key;
      const after = snap();
      const typing = el.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (!have || (after !== before && !typing)) draw(el, ctx);
    }, (e) => {
      const off = e.code === "not_allowed" && !isTeam(ctx);
      if (st.view === "all" && missing(e)) {
        el.replaceChildren(h("div", { class: "tk-page" }, h("h1", { class: "tk-h1", text: "All tasks" }), h("div", { class: "tk-box tk-gate" }, h("p", { class: "tk-gatep tk-soon", text: SOON }))));
        return;
      }
      el.replaceChildren(h("div", { class: "tk-page" }, h("div", { class: "tk-box tk-gate" },
        h("p", { class: "tk-gatep", text: off ? "This link no longer opens your tasks. Lost it? Ask M7Alpha." : isTeam(ctx) ? "The tasks didn't load: " + (e.message || e) : "Your tasks didn't load. Please check your connection and try again." }),
        off ? null : btn(ctx, "Try again", "tk-primary", () => renderCommon(el, ctx)))));
    });
  }
  function pickFilter(ctx, all) {
    const defs = filterDefs(ctx);
    if (st.focus) {        // a task opened from Home or the Calendar: the filter that shows it
      const r = all.find((x) => x.id === st.focus);
      if (r) { if (mineOn(ctx) && !isMine(r)) st.mine = false; const f = defs.find((d) => d[2](r)); if (f) return f[0]; }
    }
    if (st.filter && defs.some((d) => d[0] === st.filter)) return st.filter;
    const saved = sget(isTeam(ctx) ? "filter-team" : "filter", null);
    if (saved && defs.some((d) => d[0] === saved)) return saved;
    return isTeam(ctx) ? "ours" : "yours";
  }
  function draw(el, ctx) {
    useView(el);
    const h = ctx.h, team = isTeam(ctx), name = clientName(ctx), all = rows(ctx);
    if (team && st.s41 && sessOwner() && all.some((r) => r.sessionId)) askSessions();          // round 7: the sessions' states for the labels
    st.filter = pickFilter(ctx, all);
    if (st.mine == null) st.mine = sget("mine", true);
    const base = mineOn(ctx) ? all.filter(isMine) : all;
    const defs = filterDefs(ctx);
    const late = all.filter((r) => !r.done && r.due && dayDiff(r.due) < 0).length;
    const openN = all.filter((r) => !r.done).length;

    // the head
    const allView = team && st.view === "all";
    const lede = allView
      ? `${openN} open across ${new Set(all.map((r) => r.clientCode)).size} clients${late ? `, ${late} late` : ""}. Only M7Alpha sees this page.`
      : team
      ? `${openN} open for ${name}${late ? `, ${late} late` : ""}. ${name} sees every task except internal ones, and never our notes.`
      : `${openN} open for ${name}${late ? `, ${late} late` : ""}. Add a task for us, or for someone on your side.`;
    const canWork = team && st.sheet && Array.isArray(worksNow());
    const head = h("div", { class: "tk-head" }, h("div", {}, h("h1", { class: "tk-h1", text: allView ? "All tasks" : "Tasks" }), h("p", { class: "tk-lede", text: lede })),
      (allView || canWork) ? h("div", { class: "tk-row tk-headbtns" },
        canWork ? btn(ctx, "New piece of work", "tk-newwork", () => newWork(el, ctx)) : null,
        (allView || (team && st.sheet)) ? btn(ctx, "Download as a spreadsheet (CSV)", "", () => exportCsv(visible(ctx, all), ctx)) : null) : null);
    // a task opened from Home or the Calendar: the piece of work it is a step of opens, so its row is there
    if (st.focus && grouped(ctx)) { const fr = all.find((x) => x.id === st.focus); if (fr) { openSet().add(fr.workId || "other:" + codeOf(fr, ctx)); } }

    // the filter buttons
    const fbar = h("div", { class: "tk-filters", role: "group", "aria-label": "Show" },
      ...defs.map(([k, label, fn]) => {
        const n = base.filter(fn).length;
        return h("button", { type: "button", class: "tk-fb" + (k === "internal" ? " tk-fb-int" : ""), "aria-pressed": String(st.filter === k), "data-f": k,
          onclick: () => { st.filter = k; st.focus = null; sset(team ? "filter-team" : "filter", k); draw(el, ctx); } }, label + " · " + n);
      }));
    // search, person, late only, my tasks
    const q = h("input", { type: "search", class: "tk-input tk-q", placeholder: "Search tasks", "aria-label": "Search tasks", value: st.q });
    q.addEventListener("input", () => { st.q = q.value.trim(); drawBody(); });
    const names = [...new Set(all.map((r) => r.whoName).filter(Boolean))].sort();
    const who = h("select", { class: "tk-input tk-sel", "aria-label": "Person" },
      h("option", { value: "", text: "Everyone" }), ...names.map((n) => h("option", { value: n, text: n, selected: st.who === n })),
      h("option", { value: "_nobody", text: "Nobody yet", selected: st.who === "_nobody" }));
    who.addEventListener("change", () => { st.who = who.value; drawBody(); });
    const lateBox = h("input", { type: "checkbox", checked: st.lateOnly });
    lateBox.addEventListener("change", () => { st.lateOnly = lateBox.checked; drawBody(); });
    const mineSw = (!team && ctx.token && ctx.person) ? h("span", { class: "tk-seg", role: "group", "aria-label": "Whose tasks" },
      h("button", { type: "button", class: "tk-segb", "aria-pressed": String(mineOn(ctx)), onclick: () => { st.mine = true; sset("mine", true); draw(el, ctx); } }, "My tasks"),
      h("button", { type: "button", class: "tk-segb", "aria-pressed": String(!mineOn(ctx)), onclick: () => { st.mine = false; sset("mine", false); draw(el, ctx); } }, "Everyone's")) : null;
    let clientSel = null, groupSel = null;
    if (allView) {
      const cl = ((st.all && st.all.clients) || []);
      clientSel = h("select", { class: "tk-input tk-sel", "aria-label": "Client" }, h("option", { value: "", text: "Every client" }),
        ...cl.map((c) => h("option", { value: c.code, text: c.name + (c.internal ? " (ours)" : ""), selected: st.clientF === c.code })));
      clientSel.addEventListener("change", () => { st.clientF = clientSel.value; drawBody(); });
    }
    const hasWorks = team && st.sheet && Array.isArray(worksNow());
    if (team && !(hasWorks && !flatOn())) {
      if (st.groupBy == null) st.groupBy = sget(allView ? "group-all" : "group-team", allView ? "client" : "due");
      groupSel = h("select", { class: "tk-input tk-sel", "aria-label": "Group by" },
        ...[["due", "Group by date"], ...(allView ? [["client", "Group by client"]] : []), ["status", "Group by status"], ["person", "Group by person"]]
          .map(([v, l]) => h("option", { value: v, text: l, selected: st.groupBy === v })));
      groupSel.addEventListener("change", () => { st.groupBy = groupSel.value; sset(allView ? "group-all" : "group-team", st.groupBy); drawBody(); });
    }
    // round 3: "Show every step" (today's flat list) beside the grouped view of pieces of work
    let flatBox = null;
    if (hasWorks) {
      flatBox = h("input", { type: "checkbox", checked: flatOn(), class: "tk-flatbox" });
      flatBox.addEventListener("change", () => { st.flat = flatBox.checked; sset("flat", st.flat); draw(el, ctx); });
    }
    const tools = h("div", { class: "tk-tools" }, mineSw, q, clientSel, who, groupSel, h("label", { class: "tk-check" }, lateBox, " Late only"),
      flatBox ? h("label", { class: "tk-check tk-flat" }, flatBox, " Show every step") : null);

    // quick add
    const add = quickAdd(el, ctx);
    const body = h("div", { class: "tk-body" });
    // the housekeeping lists (round 3): possible duplicates and untouched tasks, shown only when asked for
    const house = team && st.sheet ? houseBar(el, ctx, all) : null;
    const drawBody = () => {
      const list = visible(ctx, all);
      const kids = grouped(ctx) ? groupedTable(el, ctx, list, all) : tableFor(el, ctx, list);
      if (team && st.sheet && list.length) {
        const mins = list.reduce((n, r) => n + r.minutes + timerMin(r), 0);
        kids.push(h("p", { class: "tk-totals", role: "status" }, h("b", { text: list.length + (list.length === 1 ? " task" : " tasks") }), " shown · time taken ", h("b", { text: fmtMin(mins) || "0m" })));
      }
      if (team && !st.sheet) kids.unshift(h("p", { class: "tk-small tk-soon", text: "Status, started, completed and time taken: " + SOON }));
      body.replaceChildren(...kids);
    };
    drawBody();

    const extra = [];
    if (team && !allView) extra.push(peopleBox(ctx), eventsBox(ctx, name));
    if (team && el.classList.contains("tk-teamhost")) extra.push(h("button", { type: "button", class: "tk-link", text: "Older jobs list (sections, time taken)", onclick: showOldJobs }));
    if (!team && st.plus && ctx.token && st.emailsOff != null) {
      extra.push(h("p", { class: "tk-small tk-mailpref" }, st.emailsOff ? "Task emails are off for you. " : "We email you the day before a task is due, and a short list on Mondays. ",
        h("button", { type: "button", class: "tk-link", text: st.emailsOff ? "Turn them back on" : "Stop task emails", onclick: async () => {
          try { await call(ctx, "studio_task_emails", { p_token: ctx.token, p_client_code: ctx.code, p_off: !st.emailsOff }); st.emailsOff = !st.emailsOff;
                say(ctx, st.emailsOff ? "Done. No more task emails." : "Task emails are back on."); draw(el, ctx); } catch (e) { sorry(ctx, e); } } })));
    }
    const page = h("div", { class: "tk-page" + (team ? " tk-teamside" : "") + (team && st.sheet ? " tk-sheetpage" : "") + (allView ? " tk-allpage" : "") + (team && st.s41 ? " tk-s41" : "") }, head, add, h("div", { class: "tk-bar" }, fbar, tools), house, body, ...extra.filter(Boolean));
    el.replaceChildren(page);
    if (st.win && !st.win.el.isConnected) { st.win.el = el; st.win.ctx = ctx; }     // the host drew the page afresh
    if (st.focus) {
      const id = st.focus; st.focus = null;
      const row = el.querySelector(`[data-task="${id}"]`);
      if (row) { row.scrollIntoView({ block: "center" }); row.classList.add("tk-flash"); setTimeout(() => row.classList.remove("tk-flash"), 1600); }
      if (st.openWant === id) { st.openWant = null; openWin(id, el, ctx, row && row.querySelector(".tk-name")); }
    } else if (st.win && st.win.el === el) {
      el.querySelectorAll(".tk-task").forEach((x) => x.classList.toggle("open", x.dataset.task === st.win.id));
      renderWin();
    }
  }

  // ---------- the table ----------
  function tableFor(el, ctx, list) {
    const h = ctx.h, doneView = st.filter === "done";
    if (!list.length) {
      st.order = [];
      const empty = st.q || st.who || st.lateOnly ? "No task matches. Try clearing the search."
        : st.filter === "yours" ? "Nothing waits on you right now." : st.filter === "client" ? "Nothing waits on the client right now."
        : st.filter === "ours" ? "Nothing open with M7Alpha right now." : st.filter === "internal" ? "No internal tasks open."
        : st.filter === "ready" ? "Nothing is ready for you right now."
        : st.filter === "done" ? "Nothing done yet." : "No open tasks.";
      return [h("div", { class: "tk-list" }, h("p", { class: "tk-empty", text: empty }))];
    }
    const sortBtn = (by, label) => h("button", { type: "button", class: "tk-sortb", "data-by": by, "aria-pressed": String(st.sort.by === by),
      "aria-label": `Sort by ${label.toLowerCase()}`, onclick: () => { st.sort = { by, dir: st.sort.by === by ? -st.sort.dir : 1 }; draw(el, ctx); } },
      label, h("span", { class: "tk-si", html: SORTI }));
    const headRow = sheetHead(el, ctx, sortBtn);
    const out = [];
    st.order = [];
    groups(list, doneView).forEach(([title, rs]) => {
      if (!rs.length) return;
      rs.forEach((r) => st.order.push(r.id));
      out.push(h("section", { class: "tk-sec", "data-group": title },
        h("div", { class: "tk-sechead" }, h("h2", { text: title }), h("span", { class: "tk-n", text: String(rs.length) })),
        h("div", { class: "tk-list tk-table", role: "table" }, headRow.cloneNode(true), ...rs.map((r) => rowFor(r, el, ctx)))));
    });
    rewireSort(out, el, ctx);
    return out;
  }
  // the cloned heads lose their listeners: wire the sort buttons again
  function rewireSort(nodes, el, ctx) {
    nodes.forEach((s) => s.querySelectorAll(".tk-sortb").forEach((b) => {
      const by = b.dataset.by;
      b.onclick = () => { st.sort = { by, dir: st.sort.by === by ? -st.sort.dir : 1 }; draw(el, ctx); };
    }));
  }
  // the column heads: our sheet's (with Client on the all-clients sheet, but not inside a client's pieces of work), or the client's
  function sheetHead(el, ctx, sortBtn) {
    const h = ctx.h;
    const sheet = isTeam(ctx) && st.sheet, allView = sheet && st.view === "all" && !st.inGroup;
    return sheet
      ? h("div", { class: "tk-thead" + (allView ? " tk-g-all" : " tk-g-sheet"), role: "row" },
          h("span", { class: "tk-c-tick", role: "columnheader" }, h("span", { class: "tk-sr", text: "Done" })),
          h("span", { class: "tk-c-task", role: "columnheader", text: "Task" }),
          allView ? h("span", { class: "tk-c-cl", role: "columnheader" }, sortBtn("client", "Client")) : null,
          h("span", { class: "tk-c-who", role: "columnheader" }, sortBtn("who", "Who")),
          h("span", { class: "tk-c-work", role: "columnheader" }, sortBtn("work", "Status")),
          h("span", { class: "tk-c-due", role: "columnheader" }, sortBtn("due", "Due")),
          h("span", { class: "tk-c-start", role: "columnheader" }, sortBtn("started", "Started")),
          h("span", { class: "tk-c-done", role: "columnheader" }, sortBtn("done", "Completed")),
          h("span", { class: "tk-c-time", role: "columnheader" }, sortBtn("time", "Time taken")))
      : h("div", { class: "tk-thead", role: "row" },
      h("span", { class: "tk-c-tick", role: "columnheader" }, h("span", { class: "tk-sr", text: "Done" })),
      h("span", { class: "tk-c-task", role: "columnheader", text: "Task" }),
      h("span", { class: "tk-c-who", role: "columnheader" }, sortBtn("who", "Who")),
      h("span", { class: "tk-c-due", role: "columnheader" }, sortBtn("due", "Due")),
      h("span", { class: "tk-c-st", role: "columnheader", text: "Status" }));
  }
  function secondLine(r, ctx, el) {
    const h = ctx.h, bits = [];
    // [A5] a task tied to a document, a piece or a batch: its title opens that; "Details" opens the task window (to edit it,
    // or to comment). A client's task whose document they cannot see yet behaves as a plain task.
    const ls = linkState(r, ctx, () => { if (el && el.isConnected && el.querySelector(".tk-page")) draw(el, ctx); });
    if (ls === "open" || ls === "hidden") {
      bits.push(h("span", { class: "tk-go tk-gotext", text: r.link.kind === "document" ? "Opens the document" : r.link.kind === "batch" ? "Opens " + (r.link.key || "the batch") + " on Content" : "Opens the piece on Content" }));
      bits.push(h("button", { type: "button", class: "tk-details", "aria-haspopup": "dialog", "aria-label": "Details of the task: " + r.title, onclick: (e) => { e.stopPropagation(); openWin(r.id, el, ctx, e.currentTarget); } }, "Details"));
      if (ls === "hidden") bits.push(h("span", { class: "tk-tag wait", text: "Not shown to the client yet" }));
    }
    else if (r.notes) bits.push(h("span", { class: "tk-what", text: r.notes.split(/\n/)[0].slice(0, 90) + (r.notes.length > 90 ? "…" : "") }));
    const n = (r.comments || []).filter((c) => isTeam(ctx) || !c.internal).length;
    if (n) bits.push(h("span", { class: "tk-c", text: n + (n === 1 ? " comment" : " comments") }));
    if (r.repeat) bits.push(h("span", { class: "tk-c", text: REPEAT[r.repeat] || "" }));
    if (isTeam(ctx)) {
      if (st.s41 && r.sessionId && sessOwner()) bits.push(sessPill(r, ctx));          // round 7: the session on it ([E5] the board's owner only)
      if (r.workId && !st.inGroup && workName(r)) bits.push(h("span", { class: "tk-tag tk-worktag", text: workName(r) }));
      if (r.archived) bits.push(h("span", { class: "tk-tag", text: "Archived" }));
      if (r.internal) bits.push(h("span", { class: "tk-tag ours", text: "Internal" }));
      if (r.asked) bits.push(h("span", { class: "tk-tag asked", text: "On their Review page" }));
      if (r.since) { const d = Math.max(0, -dayDiff(String(r.since).slice(0, 10))); bits.push(h("span", { class: "tk-tag wait", text: d ? `Waiting on the client for ${days(d)}` : "Given to the client today" })); }
      if (r.raw.added_via === "shared" || r.raw.added_by_person) bits.push(h("span", { class: "tk-small", text: "added by " + r.addedBy + (r.raw.added_via === "shared" ? " (shared link)" : "") }));
    } else if (r.asked) bits.push(h("span", { class: "tk-tag", text: "On your Review page" }));
    if (!bits.length) bits.push(h("span", { class: "tk-what tk-muted", text: r.done ? "Done" + (r.doneAt ? " " + dueText(String(r.doneAt).slice(0, 10)).toLowerCase() : "") : "Open it to comment" }));
    return h("span", { class: "tk-meta" }, ...bits);
  }
  function rowFor(r, el, ctx) {
    const h = ctx.h, isOpen = !!(st.win && st.win.id === r.id);
    const [stText, stCls] = status(r);
    const tick = r.canTick
      ? h("button", { type: "button", class: "tk-tick" + (r.done ? " on" : ""), html: TICK, "aria-label": r.done ? "Mark as not done" : "Mark as done", title: r.done ? "Mark as not done" : "Mark as done",
          onclick: () => setDone(r, !r.done, el, ctx) })
      : h("span", { class: "tk-tick tk-ours" + (r.done ? " on" : ""), html: TICK, title: r.done ? "Done" : "M7Alpha ticks this one" });
    // [A5] a task tied to a document (or a piece, or a batch): the title opens it, with a small mark so a click is no surprise
    const ls = linkState(r, ctx, null), goes = ls === "open" || ls === "hidden", isDoc = goes && r.link.kind === "document";
    const name = goes
      ? h("button", { type: "button", class: "tk-name tk-linked", "aria-label": (isDoc ? "Open the document: " : "Open on Content: ") + r.title, title: isDoc ? "Opens the document" : "Opens Content", onclick: (e) => { e.stopPropagation(); openLink(r, ctx); } },
          h("span", { class: "tk-docmark", "aria-hidden": "true", html: isDoc ? DOCI : PICI }), h("span", { class: "tk-t", text: r.title }))
      : h("button", { type: "button", class: "tk-name", "aria-haspopup": "dialog", onclick: (e) => openWin(r.id, el, ctx, e.currentTarget) },
      h("span", { class: "tk-t", text: r.title }));
    if (isTeam(ctx) && st.sheet) return sheetRow(r, el, ctx, tick, name, isOpen);
    const row = h("div", { class: "tk-task" + (r.done ? " done" : "") + (isOpen ? " open" : "") + (r.internal ? " tk-int" : ""), "data-task": r.id, role: "row" },
      h("div", { class: "tk-line" },
        h("span", { class: "tk-c-tick", role: "cell" }, tick),
        h("span", { class: "tk-c-task", role: "cell" }, name, secondLine(r, ctx, el)),
        h("span", { class: "tk-c-who", role: "cell" }, whoCell(r, el, ctx)),
        h("span", { class: "tk-c-due", role: "cell" }, dueCell(r, el, ctx)),
        h("span", { class: "tk-c-st", role: "cell" }, h("span", { class: "tk-st tk-st-" + stCls, text: stText }))));
    return row;
  }

  // our sheet's row: tick, Task, (Client), Who, Status, Due, Started, Completed, Time taken
  function sheetRow(r, el, ctx, tick, name, isOpen) {
    const h = ctx.h, allView = st.view === "all" && !st.inGroup;
    const late = r.due && !r.done && dayDiff(r.due) < 0;
    return h("div", { class: "tk-task" + (r.done ? " done" : "") + (isOpen ? " open" : "") + (r.internal ? " tk-int" : "") + (isStale(r) ? " tk-ispaused" : ""), "data-task": r.id, role: "row" },
      h("div", { class: "tk-line " + (allView ? "tk-g-all" : "tk-g-sheet") },
        h("span", { class: "tk-c-tick", role: "cell" }, tick),
        h("span", { class: "tk-c-task", role: "cell" }, name, secondLine(r, ctx, el)),
        allView ? h("span", { class: "tk-c-cl", role: "cell" }, h("span", { class: "tk-clname" + (r.clientInternal ? " tk-ours" : ""), text: r.clientName || "" })) : null,
        h("span", { class: "tk-c-who", role: "cell" }, whoCell(r, el, ctx)),
        h("span", { class: "tk-c-work", role: "cell" }, workCell(r, el, ctx)),
        h("span", { class: "tk-c-due", role: "cell" }, dueCell(r, el, ctx), late ? h("span", { class: "tk-latebit", text: days(-dayDiff(r.due)) + " late" }) : null),
        h("span", { class: "tk-c-start", role: "cell" }, h("span", { class: "tk-dim", text: r.startedAt ? dShort(r.startedAt) : "" })),
        h("span", { class: "tk-c-done", role: "cell" }, h("span", { class: "tk-dim", text: r.doneAt ? dShort(r.doneAt) : "" })),
        h("span", { class: "tk-c-time", role: "cell" }, timeCell(r, el, ctx))),
      isStale(r) ? pausedBar(r, el, ctx) : null);
  }
  // a timer with no activity for 5 minutes: "Paused after no activity. Add 25 min?", the figure editable, nothing saved
  // until someone says so (round 3; setup_40 timer 'confirm' / 'discard'). The figure can't be more than start -> last beat.
  function pausedBar(r, el, ctx, big) {
    const h = ctx.h, n = pausedMin(r), since = new Date(lastBeat(r) - (st.skew || 0));
    const inp = h("input", { type: "number", class: "tk-input tk-sm tk-pausein", min: "0", max: String(n), step: "5", value: String(n), "aria-label": "Minutes to add" });
    const addB = btn(ctx, "Add", "tk-primary tk-wsm tk-pauseadd", async () => {
      const v = Number(inp.value);
      if (!Number.isFinite(v) || v < 0 || v > n || Math.round(v) !== v) { say(ctx, `Type a number of minutes from 0 to ${n}.`); inp.focus(); return; }
      addB.disabled = true;
      const ok = await saveField(r, { timer: "confirm", minutes: v }, el, ctx);
      if (ok) { st.stale.delete(r.id); say(ctx, v ? `Added ${fmtMin(v)} to the time taken.` : "Timer cleared. Nothing added."); if (big) renderWin(true); }
      else addB.disabled = false;
    });
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addB.click(); } });
    const drop = h("button", { type: "button", class: "tk-link tk-pausedrop", text: "Throw it away", onclick: async () => {
      if (!(await ctx.confirm(`Throw away the paused timer on “${r.title}”? No time is added.`, "Throw it away"))) return;
      if (await saveField(r, { timer: "discard" }, el, ctx)) { st.stale.delete(r.id); say(ctx, "Timer thrown away. Nothing added."); if (big) renderWin(true); }
    } });
    return h("div", { class: "tk-paused" + (big ? " tk-paused-big" : ""), role: "group", "aria-label": "Paused timer" },
      h("span", { class: "tk-pausetxt" }, h("b", { text: "Paused after no activity" }),
        h("small", { text: " (last active " + since.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) + (dayDiff(isoDay(since)) ? ", " + dShort(since.toISOString()) : "") + "). " })),
      h("label", { class: "tk-pauselab" }, "Add ", inp, " min?"), addB, drop);
  }
  function workCell(r, el, ctx) {
    const h = ctx.h;
    const sel = h("select", { class: "tk-input tk-sm tk-worksel tk-w-" + (r.work || "none"), "aria-label": "Status of " + r.title },
      ...workOpts(r).map(([v, l]) => h("option", { value: v, text: l, selected: r.work === v })));
    sel.addEventListener("change", () => {
      if (sel.value === "done") return setDone(r, true, el, ctx);
      if (r.done) return setDone(r, false, el, ctx).then(() => sel.value === "in_progress" && saveField(r, { work_status: "in_progress" }, el, ctx));
      saveField(r, { work_status: sel.value }, el, ctx);
    });
    return sel;
  }
  // time taken: "1h 30m", tap to type ("45m", "1.5h"); and a start / stop timer kept in the database
  function timeCell(r, el, ctx, big) {
    const h = ctx.h, run = !!r.timerAt;
    let field;
    if (st.editing === r.id + ":time") {
      field = h("input", { type: "text", class: "tk-input tk-sm tk-timein", value: fmtMin(r.minutes), placeholder: "1h 30m", "aria-label": "Time taken" });
      let closed = false;
      const finish = (save) => {
        if (closed) return; closed = true; st.editing = null;
        if (!save) return draw(el, ctx);
        const m = parseMin(field.value);
        if (m == null) { say(ctx, "Type the time like “45m”, “1h 30m” or “1.5h”."); return draw(el, ctx); }
        if (m === r.minutes) return draw(el, ctx);
        saveField(r, { time_minutes: m }, el, ctx);
      };
      field.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); finish(true); } if (e.key === "Escape") finish(false); });
      field.addEventListener("blur", () => finish(true));
      requestAnimationFrame(() => { field.focus(); field.select(); });
    } else {
      field = h("button", { type: "button", class: "tk-cellb tk-timeb", "aria-label": "Time taken " + (fmtMin(r.minutes) || "none") + ". Change it", onclick: () => { st.editing = r.id + ":time"; if (big) renderWin(true); else draw(el, ctx); } },
        h("span", { class: r.minutes ? "tk-tv" : "tk-tv tk-muted", text: fmtMin(r.minutes) || (big ? "Add time" : "–") }));
    }
    const paused = run && isStale(r);
    const tbtn = r.done ? null : paused
      ? h("span", { class: "tk-timer tk-paused-chip", title: "Paused after no activity: add or throw away the minutes below" },
          h("span", { class: "tk-tdot", "aria-hidden": "true" }), h("span", { class: "tk-tlab", text: "Paused" }))
      : h("button", { type: "button", class: "tk-timer" + (run ? " on" : ""), "data-timer": run ? r.timerAt : "", "data-task-timer": r.id,
      "aria-label": run ? "Stop the timer" : "Start the timer", title: run ? "Stop the timer (adds the active time)" : "Start the timer (it counts only while you are active here)",
      onclick: () => saveField(r, { timer: run ? "stop" : "start" }, el, ctx).then((ok) => ok && say(ctx, run
        ? "Timer stopped. The active time is added."
        : "Timer started. It counts only while you are active on this task, and pauses after 5 minutes with no activity.")) },
      h("span", { class: "tk-tdot", "aria-hidden": "true" }), h("span", { class: "tk-tlab", text: run ? fmtMin(Math.max(1, timerMin(r))) || "0m" : (big ? "Start timer" : "") }));
    return h("span", { class: "tk-timecell" }, field, tbtn);
  }
  // the timers on screen count up by themselves, once a minute (a paused one doesn't: it shows "Paused")
  function tickTimers() {
    let paused = false;
    document.querySelectorAll(".tk-timer.on[data-timer]").forEach((b) => {
      const r = currentRows().find((x) => x.id === b.dataset.taskTimer);
      if (r && isStale(r)) { paused = true; return; }
      const m = Math.max(1, Math.floor((nowDb() - new Date(b.dataset.timer)) / 60000)), l = b.querySelector(".tk-tlab");
      if (l) l.textContent = fmtMin(m);
    });
    if (paused) redrawShown();          // a timer just went past 5 minutes with no beat: show its "Paused" line
  }
  // ---------- the beat (round 3): time taken never includes idle time ----------
  // Once a minute, while the tab is visible and someone pressed a key, used the mouse or scrolled in the last 5 minutes,
  // the page tells the database which running timers are on screen (their row, their piece of work's line, or their open
  // window). No beat for 5 minutes and the database pauses the timer at the last beat; a late beat is refused.
  let lastAct = Date.now();
  const ACTS = ["keydown", "pointerdown", "pointermove", "wheel", "scroll", "touchstart"];
  ACTS.forEach((ev) => { try { addEventListener(ev, () => { const was = Date.now() - lastAct > 50000; lastAct = Date.now(); if (was) beatSoon(); }, { passive: true, capture: true }); } catch (e) {} });
  try { document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") beatSoon(); }); } catch (e) {}
  const activeNow = () => { try { return document.visibilityState === "visible" && Date.now() - lastAct < IDLE; } catch (e) { return false; } };
  const currentCtx = () => (st.win && st.win.ctx) || (st.el && st.el.isConnected && st.el._tkCtx) || null;
  function currentRows() { const c = currentCtx(); try { return c && isTeam(c) ? rows(c) : []; } catch (e) { return []; } }
  function beatTargets() {
    const out = new Set();
    currentRows().forEach((r) => {
      if (!r.timerAt || r.done || !r.beats || isStale(r)) return;
      const onScreen = !!document.querySelector(`.tk-task[data-task="${r.id}"]`) || !!(r.workId && document.querySelector(`.tk-work[data-work="${r.workId}"]`))
        || !!(st.win && st.win.id === r.id && st.winRoot);
      if (onScreen) out.add(r.id);
    });
    return [...out];
  }
  let beatT = null, beating = false;
  function beatSoon() { clearTimeout(beatT); beatT = setTimeout(beat, 400); }
  async function beat() {
    if (beating || !activeNow()) return;
    const ctx = currentCtx(); if (!ctx || !isTeam(ctx)) return;
    const ids = beatTargets(); if (!ids.length) return;
    beating = true;
    try {
      const t0 = Date.now(), r = await call(ctx, "studio_task_beat", { p_ids: ids }), t1 = Date.now();
      if (r && r.now) st.skew = new Date(r.now).getTime() - (t0 + t1) / 2;
      const all = (st.view === "all" ? (st.all && st.all.tasks) : (st.team && st.team.tasks)) || [];
      (r.beat || []).forEach((id) => { const t = all.find((x) => x.id === id); if (t) t.timer_last_beat_at = r.now || new Date().toISOString(); });
      let gone = false;
      (r.stale || []).forEach((x) => { st.stale.set(x.id, x.minutes); const t = all.find((y) => y.id === x.id); if (t && x.last_beat) t.timer_last_beat_at = x.last_beat; gone = true; });
      if (gone) redrawShown();
    } catch (e) { /* a missed beat is safe: the timer pauses at the last one */ }
    finally { beating = false; }
  }
  function redrawShown() {
    const el = st.el; if (!el || !el.isConnected || !el._tkCtx) return;
    const typing = el.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (!typing) draw(el, el._tkCtx);
    if (st.win) renderWin();
  }

  // the Who cell: a name, or "Nobody yet"; tap to change (when allowed)
  function whoCell(r, el, ctx) {
    const h = ctx.h, team = isTeam(ctx), editable = !r.done && (team || r.canEdit);
    const label = r.who ? h("span", { class: "tk-who" }, h("i", { class: "tk-av" + (r.forClient ? " cl" : ""), text: initials(r.whoName || r.who) }), h("span", { class: "tk-wn", text: r.who }))
      : h("span", { class: "tk-who tk-muted", text: "Nobody yet" });
    if (!editable) return label;
    if (st.editing === r.id + ":who") {
      const people = team ? peopleFor(r) : st.people;
      const sel = h("select", { class: "tk-input tk-sm", "aria-label": "Who is it for?" },
        h("option", { value: "", text: "Nobody yet" }),
        team ? h("optgroup", { label: "M7Alpha" }, TEAM_NAMES.map((n) => h("option", { value: n, text: n, selected: !r.forClient && r.whoName === n })))
             : h("option", { value: "m7alpha", text: "M7Alpha", selected: !r.forClient && r.whoName === "M7Alpha" }),
        people.length ? h("optgroup", { label: (r.clientName || clientName(ctx)) + (team && r.internal ? " (not for an internal task)" : "") },
          people.map((p) => h("option", { value: p.id, text: (p.me ? p.name + " (you)" : p.name), disabled: team && r.internal, selected: r.raw.for_person === p.id || (!team && r.forClient && r.whoName === p.name) }))) : null);
      const done = (v) => { st.editing = null; if (v === undefined) return draw(el, ctx); saveField(r, { for: v }, el, ctx); };
      sel.addEventListener("change", () => done(sel.value));
      sel.addEventListener("blur", () => setTimeout(() => { if (st.editing === r.id + ":who") done(undefined); }, 120));
      sel.addEventListener("keydown", (e) => { if (e.key === "Escape") done(undefined); });
      requestAnimationFrame(() => sel.focus());
      return sel;
    }
    return h("button", { type: "button", class: "tk-cellb", "aria-label": (r.who ? "For " + r.who : "Nobody yet") + ". Change who it is for", onclick: () => { st.editing = r.id + ":who"; draw(el, ctx); } }, label);
  }
  // the Due cell: a date, or "Add a date"; a click opens the calendar box (which also takes "friday", "5 dec")
  function dueCell(r, el, ctx) {
    const h = ctx.h, team = isTeam(ctx), editable = !r.done && (team || r.canEdit);
    const late = r.due && !r.done && dayDiff(r.due) < 0;
    const label = r.due ? h("span", { class: "tk-due" + (late ? " late" : ""), text: dueText(r.due) }) : h("span", { class: "tk-due tk-muted", text: editable ? "Add a date" : "No date" });
    if (!editable) return label;
    return h("button", { type: "button", class: "tk-cellb tk-dueb", "aria-haspopup": "dialog", "aria-label": (r.due ? "Due " + dueText(r.due) : "No date") + ". Change the date",
      onclick: (e) => datePicker(e.currentTarget, r.due, (d) => { if ((d || null) !== (r.due || null)) saveField(r, { due_on: d || "" }, el, ctx); }, ctx) }, label);
  }

  // ---------- the calendar box (like Asana's): a month grid, today marked, the chosen day lit, typed dates, Clear ----------
  let dpOpen = null;
  function datePicker(anchor, value, onPick, ctx) {
    if (dpOpen) dpOpen.close(false);
    const h = ctx.h, today = isoDay(new Date());
    let sel = value || null, view = new Date((value || today) + "T12:00:00"); view.setDate(1);
    let focusDay = value || today;
    const box = h("div", { class: "tk-dp", role: "dialog", "aria-modal": "false", "aria-label": "Pick a due date" });
    const inp = h("input", { type: "text", class: "tk-input tk-sm tk-dpin", placeholder: "Type a date: friday, 5 dec…", "aria-label": "Type a date", value: value ? dueText(value) : "" });
    const hint = h("span", { class: "tk-datehint", "aria-live": "polite" });
    const mon = h("b", { class: "tk-dpmon", "aria-live": "polite" });
    const grid = h("div", { class: "tk-dpgrid", role: "grid" });
    const done = (d) => { close(true); onPick(d); };
    const move = (n) => { view.setMonth(view.getMonth() + n); paint(); };
    const nav = h("div", { class: "tk-dpnav" },
      h("button", { type: "button", class: "tk-dpar", "aria-label": "Month before", onclick: () => move(-1) }, "‹"), mon,
      h("button", { type: "button", class: "tk-dpar", "aria-label": "Next month", onclick: () => move(1) }, "›"));
    function paint() {
      mon.textContent = view.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
      const start = new Date(view); start.setDate(1 - ((view.getDay() + 6) % 7));
      const cells = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => h("span", { class: "tk-dph", role: "columnheader", text: d }));
      for (let i = 0; i < 42; i++) {
        const d = new Date(start); d.setDate(start.getDate() + i); const k = isoDay(d);
        cells.push(h("button", { type: "button", class: "tk-dpd" + (d.getMonth() !== view.getMonth() ? " out" : "") + (k === today ? " today" : "") + (k === sel ? " on" : ""),
          "data-day": k, tabindex: k === focusDay ? "0" : "-1", "aria-label": d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) + (k === today ? ", today" : ""),
          "aria-pressed": String(k === sel), onclick: () => done(k) }, String(d.getDate())));
      }
      grid.replaceChildren(...cells);
    }
    grid.addEventListener("keydown", (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (step) {
        e.preventDefault();
        const d = new Date(focusDay + "T12:00:00"); d.setDate(d.getDate() + step); focusDay = isoDay(d);
        if (d.getMonth() !== view.getMonth() || d.getFullYear() !== view.getFullYear()) { view = new Date(d); view.setDate(1); }
        paint(); grid.querySelector(`[data-day="${focusDay}"]`)?.focus();
      } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); const k = document.activeElement?.dataset?.day; if (k) done(k); }
    });
    inp.addEventListener("input", () => {
      const d = parseDay(inp.value);
      hint.textContent = inp.value.trim() ? (d ? "→ " + new Date(d + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) + " (Enter)" : "Try “friday” or “5 dec”") : "";
      if (d) { sel = d; focusDay = d; view = new Date(d + "T12:00:00"); view.setDate(1); paint(); }
    });
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); const v = inp.value.trim(); if (!v) return done(null); const d = parseDay(v); if (d) done(d); else hint.textContent = "Try “friday” or “5 dec”"; }
      if (e.key === "ArrowDown") { e.preventDefault(); grid.querySelector(`[data-day="${focusDay}"]`)?.focus(); }
    });
    const foot = h("div", { class: "tk-dpfoot" },
      h("button", { type: "button", class: "tk-link", text: "Today", onclick: () => done(today) }),
      h("button", { type: "button", class: "tk-link", text: "Clear", onclick: () => done(null) }));
    box.append(inp, hint, nav, grid, foot);
    paint();
    const phoneDp = phone() && window.matchMedia("(max-width: 640px)").matches;
    const shade = phoneDp ? h("div", { class: "tk-dpshade", onclick: () => close(false) }) : null;
    if (shade) document.body.append(shade);
    document.body.append(box);
    if (phoneDp) box.classList.add("tk-dp-sheet");
    else {
      const a = anchor.getBoundingClientRect(), bw = box.offsetWidth, bh = box.offsetHeight;
      let left = Math.min(Math.max(8, a.left), window.innerWidth - bw - 8), top = a.bottom + 6;
      if (top + bh > window.innerHeight - 8) top = Math.max(8, a.top - bh - 6);
      box.style.left = left + "px"; box.style.top = top + "px";
    }
    const outside = (e) => { if (!box.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) close(false); };
    document.addEventListener("mousedown", outside, true);     // the click that opened it is already over, so it is not caught
    const esc = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(false); } };    // wherever the focus is
    document.addEventListener("keydown", esc, true);
    function close(picked) {
      document.removeEventListener("mousedown", outside, true); document.removeEventListener("keydown", esc, true);
      box.remove(); if (shade) shade.remove();
      if (dpOpen && dpOpen.box === box) dpOpen = null;
      if (!picked) { try { anchor.focus(); } catch (e) {} }
    }
    dpOpen = { box, close };
    requestAnimationFrame(() => (value ? grid.querySelector(".tk-dpd.on") : inp)?.focus());
    return dpOpen;
  }
  // round 7 (setup_41): take the session off a task (studio_task_session, p_clear). The session itself is not touched.
  async function detachSess(r, el, ctx) {
    if (!(await ctx.confirm(`Take the session off “${r.title}”? The session carries on; this task just stops showing it.`, "Take it off"))) return false;
    try {
      await call(ctx, "studio_task_session", { p_task: r.id, p_clear: true });
      await reload(ctx); draw(el, ctx); renderWin(true);
      say(ctx, "The session is no longer shown on this task.");
      return true;
    } catch (e) { say(ctx, "That didn't save: " + (e.message || e)); return false; }
  }
  // ---------- [E3, Lee 3 Dec 2026] what the Sessions page's tasks panel needs (r4_tv.js): reads and the two saves above ----------
  // the tasks that have a session, and every open task (studio_session_tasks, setup_41). null = it could not be read.
  async function sessTasks() {
    const ctx = hostCtx(); if (!ctx || !isTeam(ctx)) return null;
    try { const d = await call(ctx, "studio_session_tasks", { p_open: true }); return d && d.v === 41 ? { tasks: d.tasks || [], open: d.open || [] } : null; } catch (e) { return null; }
  }
  async function sessAttach(t, sessionId, name) {          // the same save as the card's "Attach a task": a task not started becomes In progress
    const ctx = hostCtx(); if (!ctx || !isTeam(ctx)) return false;
    try { await call(ctx, "studio_task_session", { p_task: t.id, p_session: sessionId, p_name: name, p_status: t.status === "not_started" ? "in_progress" : null }); return true; }
    catch (e) { sorry(ctx, e); return false; }
  }
  async function sessDetach(t, quiet) {          // the same words and the same save as the task window's "Take it off"
    const ctx = hostCtx(); if (!ctx || !isTeam(ctx)) return false;
    if (!quiet && !(await ctx.confirm(`Take the session off “${t.title}”? The session carries on; this task just stops showing it.`, "Take it off"))) return false;
    try { await call(ctx, "studio_task_session", { p_task: t.id, p_clear: true }); if (!quiet) say(ctx, "The session is no longer shown on this task."); return true; }
    catch (e) { sorry(ctx, e); return false; }
  }
  // any client's task, opened by the rules of the all-clients sheet: its document, its pieces on Content, else its window
  async function openAny(id) {
    const ctx = hostCtx(); if (!ctx || !isTeam(ctx)) return openTaskWin(id);
    try {
      const d = await once("all", () => call(ctx, "studio_tasks_all", {}));
      const t = ((d && d.tasks) || []).find((x) => x.id === id), r = t ? normTeam(t) : null;
      if (!r || !r.link || !r.link.kind) return openTaskWin(id);
      return await openLink(r, ctx);
    } catch (e) { return openTaskWin(id); }
  }
  async function saveField(r, patch, el, ctx) {
    useView(el);
    try {
      if (isTeam(ctx)) {
        // round 3: a click on our page is activity, so a running timer that is still live gets a beat with this save
        if (r.timerAt && r.beats && !("beat" in patch)) patch = Object.assign({ beat: true }, patch);
        const res = await call(ctx, "studio_task_team_save", { p_client_code: codeOf(r, ctx), p_id: r.id, p_patch: patch });
        if (res && res.task) Object.assign(r.raw, res.task);
        await loadTeam(ctx);
      } else {
        if (!st.plus) { say(ctx, "Please ask M7Alpha to change this one."); return draw(el, ctx); }
        const res = await write(ctx, "studio_task_set", { p_job: r.id, p_patch: patch });
        const i = st.tasks.findIndex((t) => t.id === r.id); if (i >= 0 && res.task) st.tasks[i] = res.task;
      }
      draw(el, ctx);
      return true;
    } catch (e) {
      if (e.code === "internal_for_client") say(ctx, "An internal task can't be for someone on the client's side. Untick Internal first, or pick one of us.");
      else if (e.code === "stale") { st.stale.set(r.id, e.data && e.data.minutes != null ? e.data.minutes : null); if (e.data && e.data.last_beat) r.raw.timer_last_beat_at = e.data.last_beat;
        say(ctx, "This timer paused after 5 minutes with no activity. Check the minutes, then add them."); }
      else if (e.code === "time_cap") say(ctx, `That's more than the timer counted. Type ${e.data && e.data.minutes != null ? e.data.minutes : "fewer"} minutes or less.`);
      else if (e.code === "work") say(ctx, "That piece of work belongs to another client.");
      else if (isTeam(ctx)) say(ctx, "That didn't save: " + (e.message || e));
      else sorry(ctx, e);
      draw(el, ctx);
      return false;
    }
  }

  // ---------- quick add: type a task, press Enter ----------
  function quickAdd(el, ctx) {
    const h = ctx.h, team = isTeam(ctx);
    const inp = h("input", { type: "text", class: "tk-input tk-qadd", placeholder: "Add a task, then press Enter", "aria-label": "Add a task, then press Enter", maxlength: "300" });
    const internal = team ? h("input", { type: "checkbox", checked: st.internalNew }) : null;
    if (internal) internal.addEventListener("change", () => { st.internalNew = internal.checked; });
    inp.addEventListener("keydown", async (e) => {
      if (e.key !== "Enter" || !inp.value.trim()) return;
      e.preventDefault(); useView(el);
      const title = inp.value.trim(); inp.disabled = true;
      try {
        if (team) {
          const code = st.view === "all" ? (st.addClient || "") : ctx.code;
          if (!code) { inp.disabled = false; say(ctx, "Pick the client first."); return; }
          // [setup_40] a task added to the "Internal" row is always internal (the database makes it so): say it as it is
          const toOurs = st.view === "all" && ((st.all && st.all.clients) || []).some((c) => c.code === code && c.internal);
          const intNew = st.internalNew || toOurs;
          const patch = { title, client_sees: !intNew }; if (st.addDue) patch.due_on = st.addDue;
          const r = await call(ctx, "studio_task_team_save", { p_client_code: code, p_id: null, p_patch: patch });
          st.addDue = null;
          await loadTeam(ctx);
          if (r && r.task && st.filter === "client") st.filter = intNew ? "internal" : "ours";
          say(ctx, intNew ? "Added, internal: only M7Alpha sees it." : "Added. Set the date and who it is for on its row.");
        } else {
          // for whom: "With M7Alpha" adds for us; "Waiting on you" adds for you (personal link); else nobody yet
          const forWho = st.filter === "ours" ? "m7alpha" : st.filter === "yours" && ctx.token && ctx.person ? (st.people.find((p) => p.me)?.id || "") : "";
          const r = await write(ctx, "studio_task_add", { p_title: title, p_notes: null, p_for: forWho, p_due: st.addDue || null });
          st.addDue = null;
          if (!r.again) st.tasks.push(r.task);
          if (r.task && !filterDefs(ctx).find((f) => f[0] === st.filter)[2](normClient(r.task, ctx))) st.filter = "open";
          say(ctx, st.plus ? "Added. M7Alpha can see it now. Set the date on its row." : "Added. M7Alpha can see it now.");
        }
        st.adding = false; draw(el, ctx);
        el.querySelector(".tk-qadd")?.focus();
      } catch (err) { inp.disabled = false; if (team) say(ctx, "That task didn't save: " + (err.message || err)); else sorry(ctx, err); }
    });
    const more = !team ? h("button", { type: "button", class: "tk-link", text: st.adding ? "Hide details" : "Add with details", onclick: () => { st.adding = !st.adding; draw(el, ctx); } }) : null;
    const dueB = (team || st.plus) ? h("button", { type: "button", class: "tk-btn tk-wsm tk-adddue", "aria-haspopup": "dialog", text: st.addDue ? "Due " + dueText(st.addDue) : "Due date",
      onclick: (e) => datePicker(e.currentTarget, st.addDue, (d) => { st.addDue = d; e.target.closest(".tk-adddue").textContent = d ? "Due " + dueText(d) : "Due date"; inp.focus(); }, ctx) }) : null;
    let pick = null;
    if (team && st.view === "all") {
      const cl = (st.all && st.all.clients) || [];
      if (!st.addClient) st.addClient = sget("add-client", null) || (cl.find((c) => c.internal) || cl[0] || {}).code || null;
      pick = h("select", { class: "tk-input tk-sm tk-addcl", "aria-label": "Which client" }, ...cl.map((c) => h("option", { value: c.code, text: c.name, selected: c.code === st.addClient })));
      pick.addEventListener("change", () => { st.addClient = pick.value; sset("add-client", pick.value); });
    }
    return h("div", { class: "tk-box tk-tadd" }, h("div", { class: "tk-addrow" }, inp, pick, dueB, internal ? h("label", { class: "tk-check tk-intbox" }, internal, " Internal: only M7Alpha sees this") : more),
      st.adding && !team ? addForm(el, ctx) : null);
  }
  function addForm(el, ctx) {
    const h = ctx.h;
    const title = h("input", { type: "text", class: "tk-input", placeholder: "What needs doing? e.g. Send the new price list", "aria-label": "The task", maxlength: "300" });
    const notes = h("textarea", { class: "tk-input", rows: "3", placeholder: "Anything else we should know (optional)", "aria-label": "Details", maxlength: "5000" });
    const who = h("select", { class: "tk-input", "aria-label": "Who is it for?" },
      h("option", { value: "m7alpha", text: "M7Alpha" }),
      st.people.map((p) => h("option", { value: p.id, text: p.me ? p.name + " (you)" : p.name })));
    const due = h("input", { type: "date", class: "tk-input", "aria-label": "Due date" });
    const msg = h("p", { class: "tk-hint", "aria-live": "polite" });
    const save = btn(ctx, "Add the task", "tk-primary", async () => {
      if (!title.value.trim()) { msg.textContent = "Please write the task."; title.focus(); return; }
      save.disabled = true; msg.textContent = "Saving…";
      try {
        const r = await write(ctx, "studio_task_add", { p_title: title.value.trim(), p_notes: notes.value.trim() || null, p_for: who.value, p_due: due.value || null });
        if (!r.again) st.tasks.push(r.task);
        st.adding = false; st.filter = "open"; say(ctx, "Added. M7Alpha can see it now."); draw(el, ctx);
      } catch (e) { save.disabled = false; msg.textContent = e.code === "title" ? "Please write the task." : e.code === "date" ? "Please pick a date from today on." : e.code === "name" ? NAME_FIRST : "That didn't save. Please check your connection and try again."; }
    });
    return h("div", { class: "tk-add" },
      h("label", { class: "tk-lab", text: "The task" }), title,
      h("label", { class: "tk-lab", text: "Details" }), notes,
      h("div", { class: "tk-two" }, h("label", { class: "tk-lab" }, "Who is it for?", who), h("label", { class: "tk-lab" }, "Due date", due)),
      h("div", { class: "tk-row" }, save, btn(ctx, "Cancel", "", () => { st.adding = false; draw(el, ctx); })), msg);
  }

  // ---------- ticking done, with Undo ----------
  async function setDone(r, done, el, ctx, quiet) {
    useView(el);
    try {
      if (isTeam(ctx)) { await call(ctx, "studio_task_team_save", { p_client_code: codeOf(r, ctx), p_id: r.id, p_patch: Object.assign({ done }, done && r.timerAt && r.beats ? { beat: true } : {}) }); st.stale.delete(r.id); await loadTeam(ctx); }
      else { const res = await write(ctx, "studio_task_done", { p_job: r.id, p_done: done }); if (r.repeat || !res.task) await loadClient(ctx); else { const i = st.tasks.findIndex((t) => t.id === r.id); if (i >= 0) st.tasks[i] = res.task; } }
      draw(el, ctx); try { if (!isTeam(ctx)) ctx.refresh(); } catch (e) {}
      if (done && !quiet) showUndo(r, el, ctx);
      else if (!done && !quiet) say(ctx, "Marked as not done.");
    } catch (e) { if (isTeam(ctx)) say(ctx, "That didn't save: " + (e.message || e)); else sorry(ctx, e); }
  }
  function showUndo(r, el, ctx) {
    const h = ctx.h;
    if (st.undo) { clearTimeout(st.undo.t); st.undo.box.remove(); }
    const box = h("div", { class: "tk-undo", role: "status", "aria-live": "polite" },
      h("span", { text: (r.repeat ? "Marked done. The next one is added. " : "Marked done. ") }),
      h("button", { type: "button", class: "tk-undob", text: "Undo", onclick: () => { clearTimeout(st.undo.t); box.remove(); st.undo = null; setDone(r, false, el, ctx, true).then(() => say(ctx, "Undone. It's open again.")); } }));
    document.body.append(box);
    st.undo = { box, t: setTimeout(() => { box.remove(); st.undo = null; }, 8000) };
  }

  // ---------- an opened task: a window in the middle of the page (round 2, 2 Dec 2026) ----------
  // Like the full review card on Content: the page behind is dimmed and does not scroll, a rounded panel, a close
  // button, Esc or a click outside closes it, Tab stays inside, and focus goes back to the row. On a phone it is a
  // full-height sheet. Previous / Next walk through the tasks as the list shows them (st.order).
  function grow(ta) {            // the description and our notes grow with their text, up to 60% of the window, then scroll
    if (!ta || !ta.isConnected) return;
    const max = Math.max(160, Math.round(window.innerHeight * 0.6));
    ta.style.height = "auto";
    const want = ta.scrollHeight + 2;
    ta.style.height = Math.min(want, max) + "px";
    ta.style.overflowY = want > max ? "auto" : "hidden";
  }
  const growing = (ta) => { ta.addEventListener("input", () => grow(ta)); requestAnimationFrame(() => grow(ta)); return ta; };
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]):not(.dc-hide), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function openWin(id, el, ctx, from) {
    const fresh = !st.win;
    st.win = { id, el, ctx, from: from || (st.win && st.win.from) || document.activeElement, scroll: 0 };
    if (!st.winRoot) {
      const h = ctx.h;
      const dim = h("div", { class: "tk-win-dim", onclick: () => closeWin() });
      const panel = h("div", { class: "tk-win", role: "dialog", "aria-modal": "true", "aria-labelledby": "tk-win-title", tabindex: "-1" });
      const root = h("div", { class: "tk-win-root" }, dim, panel);
      root.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeWin(); return; }
        if (e.key !== "Tab") return;
        const f = [...panel.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement);
        if (!f.length) { e.preventDefault(); panel.focus(); return; }
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      });
      document.body.append(root);
      document.documentElement.classList.add("tk-win-lock");
      st.winRoot = root; st.winPanel = panel;
    }
    renderWin(true);
    if (fresh) requestAnimationFrame(() => { try { st.winPanel.focus({ preventScroll: true }); } catch (e) {} });
    try { (st.order ? el.querySelectorAll(".tk-task") : []).forEach((x) => x.classList.toggle("open", x.dataset.task === id)); } catch (e) {}
  }
  function closeWin() {
    if (!st.winRoot) return;
    const w = st.win; st.win = null;
    st.winRoot.remove(); st.winRoot = null; st.winPanel = null;
    document.documentElement.classList.remove("tk-win-lock");
    if (!w) return;
    w.el.querySelectorAll(".tk-task.open").forEach((x) => x.classList.remove("open"));
    const back = w.el.querySelector(`[data-task="${w.id}"] .tk-name`) || (w.from && w.from.isConnected ? w.from : null);
    if (back) { try { back.focus({ preventScroll: false }); } catch (e) {} }
  }
  function stepWin(d) {
    if (!st.win) return;
    const order = st.order || [], i = order.indexOf(st.win.id), j = i + d;
    if (i < 0 || j < 0 || j >= order.length) return;
    st.win.id = order[j]; st.win.scroll = 0;
    renderWin(true);
    try { st.win.el.querySelectorAll(".tk-task").forEach((x) => x.classList.toggle("open", x.dataset.task === st.win.id)); } catch (e) {}
  }
  // Redraws the window from the data the page has now. Not while someone is typing in it, unless asked (force).
  function renderWin(force) {
    const w = st.win; if (!w || !st.winPanel) return;
    useView(w.el);
    const panel = st.winPanel, ctx = w.ctx, el = w.el, h = ctx.h, team = isTeam(ctx);
    const typing = panel.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (typing && !force) return;
    const r = rows(ctx).find((x) => x.id === w.id);
    if (!r) { closeWin(); return; }
    const body0 = panel.querySelector(".tk-wbody"); if (body0) w.scroll = body0.scrollTop;
    const order = st.order || [], i = order.indexOf(r.id);
    const [stText, stCls] = status(r);
    const editTitle = team && !r.done;

    // the head: status, title, Previous / Next, close
    const title = editTitle
      ? (() => { const t = h("input", { type: "text", class: "tk-wtitle tk-wtitle-in", id: "tk-win-title", value: r.title, maxlength: "300", "aria-label": "Task title" });
          const save = () => { const v = t.value.trim(); if (v && v !== r.title) saveField(r, { title: v }, el, ctx); else t.value = r.title; };
          t.addEventListener("change", save); t.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); t.blur(); } });
          return t; })()
      : h("h2", { class: "tk-wtitle", id: "tk-win-title", text: r.title });
    const chips = h("div", { class: "tk-wchips" }, r.clientName && st.view === "all" ? h("span", { class: "tk-tag", text: r.clientName }) : null, h("span", { class: "tk-st tk-st-" + stCls, text: stText }),
      team && r.internal ? h("span", { class: "tk-tag ours", text: "Internal" }) : null,
      team && st.s41 && r.work === "ready" ? h("span", { class: "tk-tag tk-readytag", text: "Ready for you" }) : null,
      r.asked ? h("span", { class: "tk-tag asked", text: team ? "On their Review page" : "On your Review page" }) : null,
      team && r.since ? (() => { const d = Math.max(0, -dayDiff(String(r.since).slice(0, 10))); return h("span", { class: "tk-tag wait", text: d ? `Waiting on the client for ${days(d)}` : "Given to the client today" }); })() : null);
    const nav = h("div", { class: "tk-wnav" },
      h("button", { type: "button", class: "tk-btn tk-wsm", disabled: i <= 0, onclick: () => stepWin(-1), "aria-label": "Previous task" }, "‹ Previous"),
      i >= 0 ? h("span", { class: "tk-wcount", "aria-live": "polite", text: `${i + 1} of ${order.length}` }) : null,
      h("button", { type: "button", class: "tk-btn tk-wsm", disabled: i < 0 || i >= order.length - 1, onclick: () => stepWin(1), "aria-label": "Next task" }, "Next ›"),
      h("button", { type: "button", class: "tk-wx", "aria-label": "Close", title: "Close (Esc)", onclick: () => closeWin(), html: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>' }));
    const head = h("header", { class: "tk-whead" }, h("div", { class: "tk-whl" }, chips, title), nav);

    // the main column: description, what it is about, files, comments
    let desc;
    if (team) {
      const ta = growing(h("textarea", { class: "tk-input tk-desc", rows: "2", "aria-label": "Description",
        placeholder: r.internal ? "Description (only M7Alpha sees this)" : "Description, as the client will read it" }));
      ta.value = r.notes || "";
      ta.addEventListener("change", () => saveField(r, { notes: ta.value }, el, ctx).then((ok) => ok && say(ctx, "Saved")));
      desc = h("section", { class: "tk-wsec" }, h("h3", { class: "tk-wh3", text: "Description" }), ta);
    } else {
      desc = r.notes ? h("section", { class: "tk-wsec" }, h("h3", { class: "tk-wh3", text: "Description" }), h("p", { class: "tk-desc-text", text: r.notes })) : null;
    }
    const about = (r.link || (team && st.plus && st.view !== "all")) ? h("section", { class: "tk-wsec" }, h("h3", { class: "tk-wh3", text: "About" }),
      r.link ? h("div", { class: "tk-row" }, btn(ctx, r.link.kind === "document" ? "Open the document" : (r.link.kind === "batch" ? "Open " + (r.link.key || "it") + " on Content" : "Open it on Content"), "", () => { closeWin(); openLink(r, ctx); })) : null,
      team && st.plus && st.view !== "all" ? linkPicker(r, el, ctx).querySelector("select") : null) : null;
    const main = h("div", { class: "tk-wmain" }, desc, about, filesSection(r, el, ctx), commentsSection(r, el, ctx));

    // the side column: who, due, repeat, internal and our notes, the Review card, done
    const side = h("aside", { class: "tk-wside", "aria-label": "Task details" }, ...sideFields(r, el, ctx));

    const body = h("div", { class: "tk-wbody" }, h("div", { class: "tk-wsplit" }, main, side));
    panel.classList.toggle("tk-win-int", !!(team && r.internal));
    panel.replaceChildren(head, body);
    body.scrollTop = w.scroll || 0;
  }
  function sideFields(r, el, ctx) {
    const h = ctx.h, team = isTeam(ctx), t = r.raw, name = r.clientName || clientName(ctx), editable = !r.done && (team || r.canEdit), out = [];
    const field = (label, ...kids) => h("div", { class: "tk-wf" }, h("span", { class: "tk-wl", text: label }), ...kids);
    // who
    if (editable) {
      const people = team ? peopleFor(r) : st.people;
      const sel = h("select", { class: "tk-input tk-sm tk-wsel", "aria-label": "Who is it for?" },
        h("option", { value: "", text: "Nobody yet" }),
        team ? h("optgroup", { label: "M7Alpha" }, TEAM_NAMES.map((n) => h("option", { value: n, text: n, selected: !r.forClient && r.whoName === n })))
             : h("option", { value: "m7alpha", text: "M7Alpha", selected: !r.forClient && r.whoName === "M7Alpha" }),
        people.length ? h("optgroup", { label: name + (team && r.internal ? " (not for an internal task)" : "") },
          people.map((p) => h("option", { value: p.id, text: p.me ? p.name + " (you)" : p.name, disabled: team && r.internal, selected: t.for_person === p.id || (!team && r.forClient && r.whoName === p.name) }))) : null);
      sel.addEventListener("change", () => saveField(r, { for: sel.value }, el, ctx));
      out.push(field("Who", sel));
    } else out.push(field("Who", h("span", { class: "tk-wv", text: r.who || "Nobody yet" })));
    // due date: the calendar box
    if (editable) {
      const late = r.due && dayDiff(r.due) < 0;
      out.push(field("Due", h("button", { type: "button", class: "tk-input tk-sm tk-wsel tk-dueb tk-wdate" + (late ? " late" : ""), "aria-haspopup": "dialog",
        onclick: (e) => datePicker(e.currentTarget, r.due, (d) => { if ((d || null) !== (r.due || null)) saveField(r, { due_on: d || "" }, el, ctx); }, ctx) },
        r.due ? dueText(r.due) + (late ? " · " + days(-dayDiff(r.due)) + " late" : "") : "Add a date")));
    } else out.push(field("Due", h("span", { class: "tk-wv", text: r.due ? dueText(r.due) : "No date" })));
    // our sheet: status, started, completed, time taken and the timer (setup_40)
    if (team && st.sheet) {
      out.push(field("Status", workCell(r, el, ctx)));
      // round 7 (setup_41): which session is on it, a link to its card, and taking it off
      if (st.s41 && sessOwner()) {          // [E5] the board's owner only
        out.push(r.sessionId
          ? field("Session", h("div", { class: "tk-wsess" }, sessPill(r, ctx, true),
              h("button", { type: "button", class: "tk-link tk-sessopen", text: "Open the session", onclick: () => openSess(r.sessionId) }),
              !r.done ? h("button", { type: "button", class: "tk-link tk-sessoff", text: "Take it off", onclick: () => detachSess(r, el, ctx) }) : null))
          : field("Session", h("span", { class: "tk-wv tk-muted", text: "No session on this task" })));
      }
      const dt = (iso) => { if (!iso) return ""; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
      const started = h("input", { type: "datetime-local", class: "tk-input tk-sm tk-wsel", "aria-label": "Work started", value: dt(r.startedAt) });
      started.addEventListener("change", () => saveField(r, { started_at: started.value ? new Date(started.value).toISOString() : "" }, el, ctx));
      out.push(field("Started", started));
      if (r.done) {
        const fin = h("input", { type: "datetime-local", class: "tk-input tk-sm tk-wsel", "aria-label": "Completed", value: dt(r.doneAt) });
        fin.addEventListener("change", () => { if (fin.value) saveField(r, { done_at: new Date(fin.value).toISOString() }, el, ctx); });
        out.push(field("Completed", fin));
      }
      out.push(field("Time taken", timeCell(r, el, ctx, true), isStale(r) ? pausedBar(r, el, ctx, true) : null,
        r.beats ? h("small", { class: "tk-small tk-activenote", text: "Active time only: the timer pauses after 5 minutes with no activity." }) : null));
      if (r.startedAt && r.doneAt) {
        const d = Math.max(0, Math.round((new Date(r.doneAt) - new Date(r.startedAt)) / 864e5));
        out.push(h("p", { class: "tk-small tk-openfor", text: `Open for ${d ? days(d) : "less than a day"} (started to completed). Not time taken.` }));
      }
      // round 3: the piece of work this task is a step of; changing it moves the task
      if (Array.isArray(worksNow())) {
        const ws = worksOf(codeOf(r, ctx), ctx).filter((w) => w.state === "open" || w.id === r.workId);
        const sel = h("select", { class: "tk-input tk-sm tk-wsel tk-worksel2", "aria-label": "Piece of work" },
          h("option", { value: "", text: "None (Other tasks)", selected: !r.workId }), ...ws.map((w) => h("option", { value: w.id, text: w.name + (w.state === "done" ? " (finished)" : ""), selected: r.workId === w.id })));
        sel.addEventListener("change", () => saveField(r, { work_id: sel.value }, el, ctx).then((ok) => ok && say(ctx, sel.value ? "Moved to “" + sel.selectedOptions[0].text + "”." : "Moved to Other tasks.")));
        out.push(field("Piece of work", sel));
      }
    } else if (team) out.push(h("p", { class: "tk-small tk-soon", text: "Status, started, completed and time taken: " + SOON }));
    // repeat
    if (editable && (team ? st.plus : r.canEdit)) {
      const sel = h("select", { class: "tk-input tk-sm tk-wsel", "aria-label": "Repeat" }, Object.entries(REPEAT).map(([v, l]) => h("option", { value: v, text: l, selected: (r.repeat || "") === v })));
      sel.addEventListener("change", () => saveField(r, { repeat_every: sel.value }, el, ctx));
      out.push(field("Repeat", sel));
    } else if (r.repeat) out.push(field("Repeat", h("span", { class: "tk-wv", text: REPEAT[r.repeat] })));
    // ours: internal, our notes, the Review card
    if (team) {
      const internal = h("input", { type: "checkbox", checked: r.internal, disabled: r.clientInternal, title: r.clientInternal ? "Every task on Internal is internal" : null });
      internal.addEventListener("change", () => {
        if (internal.checked && t.for_person) { internal.checked = false; say(ctx, "This task is for someone on the client's side. Pick one of us first, then make it internal."); return; }
        saveField(r, { client_sees: !internal.checked }, el, ctx).then((ok) => ok && say(ctx, internal.checked ? "Internal now: only M7Alpha sees it." : `${name} can see it now.`));
      });
      out.push(h("label", { class: "tk-check tk-intline" }, internal, " Internal: only M7Alpha sees this"));
      const tnote = growing(h("textarea", { class: "tk-input tk-desc tk-tnote", rows: "2", placeholder: "Our own notes, never shown to the client", "aria-label": "Our notes" }));
      tnote.value = t.team_note || "";
      tnote.addEventListener("change", () => saveField(r, { team_note: tnote.value }, el, ctx).then((ok) => ok && say(ctx, "Saved")));
      out.push(h("div", { class: "tk-ourbox" }, h("span", { class: "tk-wl", text: "Our notes (never shown to the client)" }), tnote));
      if (!r.done && !r.internal && t.for_person) {
        out.push(t.ask_client_at
          ? btn(ctx, "Take off their Review page", "tk-wfull", async () => {
              if (!(await ctx.confirm(`Take “${r.title}” off ${name}'s Review page? It stays on their Tasks page.`, "Take it off"))) return;
              try { await call(ctx, "studio_task_unask", { p_id: r.id }); await loadTeam(ctx); draw(el, ctx); } catch (e) { say(ctx, "That didn't save: " + e.message); }
            })
          : btn(ctx, "Put on their Review page", "tk-primary tk-wfull", async () => {
              const by = r.due ? " Answer by " + dueText(r.due) + "." : "";
              if (!(await ctx.confirm(`${name} will see this. Put “${r.title}” on their Review page as a card for ${r.whoName}?${by}`, "Put it on"))) return;
              try { await call(ctx, "ask_client", { p_kind: "task", p_id: r.id, p_answer_by: r.due || null }); await loadTeam(ctx); draw(el, ctx);
                    say(ctx, `On ${name}'s Review page now. Their session will give you a reminder to send.`); }
              catch (e) { say(ctx, "That didn't save: " + e.message); }
            }));
      } else if (!r.done && !r.internal) out.push(h("p", { class: "tk-small", text: `To put it on ${name}'s Review page, pick one of their people under Who.` }));
    }
    if (r.canTick) out.push(btn(ctx, r.done ? "Mark as not done" : "Done", (r.done ? "" : "tk-primary ") + "tk-wfull tk-wdone", () => setDone(r, !r.done, el, ctx)));
    else if (!r.done) out.push(h("p", { class: "tk-small", text: "M7Alpha ticks this one when it's done." }));
    if (team && !r.done) out.push(h("p", { class: "tk-small tk-evid", text: "Before you tick it: a team-only comment saying what was done and what you checked, and the time taken." }));
    out.push(h("p", { class: "tk-small", text: "Added by " + (r.addedBy || "M7Alpha") + (r.createdAt ? " · " + when(r.createdAt) : "") + (r.doneAt ? " · done " + when(r.doneAt) : "") }));
    return out;
  }

  // files on the task: the list (name, who sent it, when; Open), and an obvious place to attach more
  function filesSection(r, el, ctx) {
    const h = ctx.h, team = isTeam(ctx);
    const list = h("ul", { class: "tk-flist" });
    const paint = (files) => {
      list.replaceChildren(...(files && files.length ? files.map((f) => h("li", { class: "tk-file" },
        h("span", { class: "tk-fi", "aria-hidden": "true", html: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M4 1.8h5.2L12.5 5v9.2H4z"/><path d="M9 1.8V5h3.5"/></svg>' }),
        h("span", { class: "tk-fn" }, h("b", { text: f.file_name }),
          h("small", { text: [f.team ? (f.name || "M7Alpha") + " (M7Alpha)" : (f.name || "The client"), f.sent_at ? when(f.sent_at) : null, f.size ? mbText(f.size) : null].filter(Boolean).join(" · ") })),
        st.v40 && f.can_open ? h("button", { type: "button", class: "tk-btn tk-wsm", onclick: (e) => openFile(f, cx(r, ctx), e.currentTarget) }, "Open")
          : (team && f.dropbox_path ? h("small", { class: "tk-fdbx", title: f.dropbox_path, text: "In Dropbox" }) : null)))
        : [h("li", { class: "tk-fnone", text: "No files on this task yet." })]));
    };
    const c2 = cx(r, ctx);
    const load = () => Promise.resolve().then(() => ctx.rpc("get_uploads", { p_token: team ? null : (ctx.token || null), p_client_code: c2.code, p_job: r.id }))
      .then((d) => { if (d && !d.error) { const was = st.v40; st.v40 = d.v === 40; st.files.set(r.id, d.uploads || []); paint(d.uploads || []);
        if (was !== st.v40 && st.win && st.win.id === r.id) renderWin(); } }).catch(() => {});
    paint(st.files.get(r.id));
    load();
    // attaching
    let attach = null;
    const note = (text) => h("p", { class: "tk-fnote", text });
    try {
      if (window.M7Docs && typeof window.M7Docs.dropButton === "function") {
        if (!team) {
          const z = window.M7Docs.dropButton(ctx, { jobId: r.id, big: true, label: "Choose files", after: load });
          if (z) attach = h("div", { class: "tk-attach" }, z, note("M7Alpha gets them straight away."));
        } else if (st.v40) {
          const z = window.M7Docs.dropButton(c2, { jobId: r.id, team: true, big: true, label: "Choose files", after: load });
          if (z) attach = h("div", { class: "tk-attach" + (r.internal ? " tk-attach-int" : "") }, z,
            note(r.internal ? "Only M7Alpha sees this file." : "The client will see this file."));
        } else attach = note("Attaching from our side arrives with the next update.");
      }
    } catch (e) { attach = null; }
    return h("section", { class: "tk-wsec tk-files" }, h("h3", { class: "tk-wh3", text: "Files" }), list, attach);
  }
  const mbText = (n) => (n >= 1048576 ? (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
  // opening a file: the database checks the link and the task, then Storage gives a signed address for 60 seconds
  async function openFile(f, ctx, b) {
    const team = isTeam(ctx);
    const win = window.open("", "_blank");          // opened now, while it is still the click, then pointed at the file
    try {
      if (b) b.disabled = true;
      const r = await call(ctx, "task_file_open", { p_token: team ? null : (ctx.token || null), p_client_code: ctx.code, p_upload: f.id, p_name: team ? null : (typedName(ctx) || null) });
      const base = String(ctx.mediaUrl ? ctx.mediaUrl("x") : "").split("/storage/v1/")[0];
      const key = ctx.storageKey || "";
      const res = await fetch(`${base}/storage/v1/object/sign/${r.bucket}/${r.path.split("/").map(encodeURIComponent).join("/")}`, {
        method: "POST", headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 60 }) });
      const j = await res.json().catch(() => null);
      const url = j && (j.signedURL || j.signedUrl);
      if (!res.ok || !url) throw new Error("sign");
      const full = /^https?:/.test(url) ? url : `${base}/storage/v1${url.startsWith("/") ? "" : "/"}${url}`;
      if (win) { try { win.opener = null; } catch (e) {} win.location.href = full; } else window.location.href = full;
    } catch (e) {
      try { if (win) win.close(); } catch (x) {}
      say(ctx, e && e.code === "gone" ? "This file is no longer here. Ask M7Alpha for it." : "That file didn't open. Please try again.");
    } finally { if (b) b.disabled = false; }
  }

  // comments, and the reply box
  function commentsSection(r, el, ctx) {
    const h = ctx.h, team = isTeam(ctx);
    const list = h("div", { class: "tk-cs" }, (r.comments || []).filter((c) => team || !c.internal).map((c) => h("div", { class: "tk-cm" + (c.internal ? " int" : "") },
      h("i", { class: "tk-av" + (TEAM_NAMES.includes(c.author) ? "" : " cl"), text: initials(c.author) }),
      h("div", {}, h("div", { class: "tk-cmh" }, h("b", { text: c.author }), h("small", { text: when(c.created_at) }),
        c.internal ? h("span", { class: "tk-tag ours", text: "Team only" }) : null, team && c.via === "shared" ? h("span", { class: "tk-small", text: "shared link" }) : null),
        h("p", { text: c.body })))));
    const ta = growing(h("textarea", { class: "tk-input tk-reply", rows: "2", placeholder: team ? "Write a comment" : "Write a comment for M7Alpha", "aria-label": "Write a comment", maxlength: "5000" }));
    ta.value = sget("draft:" + r.id, "") || "";
    ta.addEventListener("input", () => sset("draft:" + r.id, ta.value || null));
    const teamOnly = team ? h("input", { type: "checkbox", checked: r.internal, disabled: r.internal }) : null;
    const send = btn(ctx, team ? "Comment" : "Send", "tk-primary", async () => {
      const body = ta.value.trim(); if (!body) { ta.focus(); return; }
      send.disabled = true;
      try {
        if (team) { await call(ctx, "studio_task_team_comment", { p_id: r.id, p_body: body, p_internal: !!(teamOnly && teamOnly.checked) || r.internal }); sset("draft:" + r.id, null); await loadTeam(ctx); }
        else { const res = await write(ctx, "studio_task_comment", { p_job: r.id, p_body: body }); (r.raw.comments ||= []).push(res.comment); sset("draft:" + r.id, null); say(ctx, "Sent. M7Alpha has your comment."); }
        ta.value = ""; ta.blur(); draw(el, ctx); renderWin(true);
      } catch (e) { send.disabled = false; if (team) say(ctx, "That comment didn't save: " + (e.message || e)); else sorry(ctx, e); }
    });
    const n = list.children.length;
    return h("section", { class: "tk-wsec" }, h("h3", { class: "tk-wh3", text: n ? `Comments (${n})` : "Comments" }), list, ta,
      h("div", { class: "tk-row" }, send, team ? (r.internal ? h("span", { class: "tk-small", text: "Comments on an internal task are team only." }) : h("label", { class: "tk-check" }, teamOnly, " Team only")) : null));
  }

  // what the task is about: a batch on Content, one piece, or a document
  function linkPicker(r, el, ctx) {
    const h = ctx.h, o = (st.team && st.team.link_options) || {}, cur = r.link ? (r.link.kind === "batch" ? "batch:" + r.link.key : r.link.kind + ":" + r.link.id) : "";
    const sel = h("select", { class: "tk-input tk-sm tk-linksel", "aria-label": "What it is about" },
      h("option", { value: "", text: "Not linked" }),
      (o.batches || []).length ? h("optgroup", { label: "A batch on Content" }, o.batches.map((b) => h("option", { value: "batch:" + b, text: b, selected: cur === "batch:" + b }))) : null,
      (o.items || []).length ? h("optgroup", { label: "One piece" }, o.items.map((i) => h("option", { value: "item:" + i.id, text: (i.title || "Untitled") + (i.task ? " · " + i.task : ""), selected: cur === "item:" + i.id }))) : null,
      (o.documents || []).length ? h("optgroup", { label: "A document" }, o.documents.map((d) => h("option", { value: "document:" + d.id, text: d.title + (d.shared ? "" : " (not shared yet)"), selected: cur === "document:" + d.id }))) : null);
    sel.addEventListener("change", () => {
      const v = sel.value, i = v.indexOf(":"), k = v.slice(0, i), x = v.slice(i + 1);
      const patch = !v ? { link_kind: "" } : k === "batch" ? { link_kind: "batch", link_key: x } : { link_kind: k, link_id: x };
      saveField(r, patch, el, ctx).then((ok) => ok && say(ctx, v ? "Linked. It ticks itself when the client answers." : "Link taken off."));
    });
    return h("label", { class: "tk-lab tk-inline" }, "About", sel);
  }
  // opening what a task points at
  // [A5, Lee 2 Dec 2026] which documents can open: one read per client and side (the same read the reader uses), kept 60 s.
  // A client's own read holds only the documents shown to them; ours holds every one, with shared_at / hidden_at.
  const DOCS = new Map();
  function docIndex(ctx, code) {
    code = code || ctx.code;
    const team = isTeam(ctx), key = (team ? "t|" : "c|") + code + "|" + (ctx.token || "");
    const hit = DOCS.get(key);
    if (hit && Date.now() - hit.at < 60000) return hit.p;
    const p = Promise.resolve().then(() => (team ? ctx.rpc("get_documents_team", { p_client_code: code }) : ctx.rpc("get_documents", { p_token: ctx.token || null, p_client_code: code })))
      .then((d) => new Map(((d && d.documents) || []).map((x) => [x.id, { doc: x, shown: team ? !!(x.shared_at && !x.hidden_at) : true }])), () => new Map());
    const rec = { at: Date.now(), p, map: null }; DOCS.set(key, rec);
    p.then((m) => { rec.map = m; });
    return p;
  }
  // what a task's link does now: "open" (a click opens it), "hidden" (ours: it opens, but the client can't see it yet),
  // "plain" (a client's task whose document they can't see: it behaves as a plain task, no mark), or null (no link)
  function linkState(r, ctx, redraw) {
    const l = r.link; if (!l || !l.kind) return null;
    if (l.kind !== "document") return "open";
    const team = isTeam(ctx), code = codeOf(r, ctx) || ctx.code, key = (team ? "t|" : "c|") + code + "|" + (ctx.token || "");
    const rec = DOCS.get(key);
    if (!rec || !rec.map) {
      const p = docIndex(ctx, code);
      if (redraw && !(rec && rec.waiting)) { const x = DOCS.get(key); x.waiting = true; p.then(() => { try { redraw(); } catch (e) {} }); }
      return team ? "open" : "plain";
    }
    const i = rec.map.get(l.id);
    if (team) return i && !i.shown ? "hidden" : "open";
    return i ? "open" : "plain";
  }
  // [join-up C3] after that page change: choose the batch on the review wall (kept 2 minutes, this tab only)
  const WANTK = "m7r-tk-want";
  (function resumeWant() {
    let w = null; try { w = JSON.parse(sessionStorage.getItem(WANTK) || "null"); } catch (e) { w = null; }
    if (!w) return;
    if (Date.now() - (w.at || 0) > 120000 || w.kind !== "batch") { try { sessionStorage.removeItem(WANTK); } catch (e) {} return; }
    let n = 0;
    const t = setInterval(() => {
      n++;
      if (n > 120) { clearInterval(t); try { sessionStorage.removeItem(WANTK); } catch (e) {} return; }
      try {
        const TV = window.R4TV;
        if (typeof S === "undefined" || S.code !== w.code || !TV || !TV.on || !TV.on()) return;
        const ids = TV.batchIds ? TV.batchIds(w.key) : [];
        if (!ids.length && n < 40) return;            // the review wall's pieces are still loading
        clearInterval(t); sessionStorage.removeItem(WANTK);
        TV.content(ids.length ? { ids, idsLabel: w.key || "This task's pieces", idsFrom: w.from || "Chosen task" } : { stage: "all" });      // [D3b] the label says where it came from
      } catch (e) {}
    }, 500);
  })();
  // [join-up C3] the Internal workspace (?ws=internal) shows no client's Content or cards: from there every client is "another"
  const onWorkspace = () => { try { return new URLSearchParams(location.search).get("ws") === "internal"; } catch (e) { return false; } };
  async function openLink(r, ctx) {
    const l = r.link; if (!l) return;
    const R4 = window.R4;
    try {
      // [A6, Lee 2 Dec 2026] "it should automatically send them to the review page with the right filters on": our team goes to
      // its own Content (the review wall) with exactly those pieces chosen (a "<batch> · N" line, switched on, in the Stage
      // filter; "All stages" widens it), or that one piece's card open. A client goes to Content with the task's own filter
      // on (the "Task" line), or that piece's card open.
      const TV = window.R4TV;
      // [D3b, 3 Dec 2026] where the press came from, for the label over the chosen pieces: the page in the address (Tasks or Home)
      const from = (() => { try { const pg = new URLSearchParams(location.search).get("page"); return pg === "tasks" ? "From Tasks" : (!pg || pg === "home") ? "From Home" : "Chosen task"; } catch (e) { return "Chosen task"; } })();
      let sameClient = false; try { sameClient = (codeOf(r, ctx) || ctx.code) === S.code && !onWorkspace(); } catch (e) {}
      // [join-up C3, 2 Dec 2026] the all-clients sheet: a piece or a batch of ANOTHER client opens that client's Content with
      // the same full page change the client switcher makes (teamGo); a batch is chosen there once the review wall is up
      if (isTeam(ctx) && !sameClient && (l.kind === "item" || l.kind === "batch") && codeOf(r, ctx)) {
        const code = codeOf(r, ctx);
        try { sessionStorage.setItem(WANTK, JSON.stringify({ code, kind: l.kind, id: l.id || null, key: l.key || null, from: onWorkspace() ? "From all clients' tasks" : from, at: Date.now() })); } catch (e) {}
        try { closeWin(); } catch (e) {}
        location.search = "?c=" + encodeURIComponent(code) + "&page=content" + (l.kind === "item" ? "&open=" + encodeURIComponent(l.id) : "");
        return;
      }
      if (isTeam(ctx) && TV && TV.on && TV.on() && sameClient && (l.kind === "item" || l.kind === "batch")) {
        try { closeWin(); } catch (e) {}
        if (l.kind === "item") { TV.content({ stage: "all" }); setTimeout(() => { try { TV.open(l.id); } catch (e) {} }, 400); return; }
        const ids = TV.batchIds ? TV.batchIds(l.key) : [];
        if (ids.length) return TV.content({ ids, idsLabel: l.key || "This task's pieces", idsFrom: from });
        return TV.content({ stage: "all" });
      }
      if (l.kind === "item") { try { closeWin(); } catch (e) {} if (R4 && typeof R4.go === "function") return R4.go("content", { open: l.id }); return ctx.open("review"); }
      if (l.kind === "batch") {
        try { closeWin(); } catch (e) {}
        let row = null; try { row = (window.R4D && R4D.rows ? R4D.rows() : []).find((x) => x.title === l.key || x.key === l.key); } catch (e) {}
        if (R4 && typeof R4.go === "function") return R4.go("content", row ? { row: row.key } : {});
        return ctx.open("review");
      }
      if (l.kind === "document") {
        // [A5, Lee 2 Dec 2026] "the task should open the document itself": the same large card Zenco's and Numri's plans open
        // in (R4C, with its walkthrough and its answer) when the document is a card on this client's page; otherwise its reader
        const code = codeOf(r, ctx) || ctx.code;
        const idx = await docIndex(ctx, code);
        const info = idx.get(l.id) || null, doc = info ? info.doc : null;
        if (isTeam(ctx) && info && !info.shown) say(ctx, "Not shown to the client yet.");
        let sameClient = false; try { sameClient = code === S.code && !onWorkspace(); } catch (e) {}
        if (sameClient && window.R4C && typeof R4C.open === "function" && window.R4D) {
          const pid = "pc-document-" + l.id;
          try { if (R4D.ready) await R4D.ready(); } catch (e) {}
          let p = null; try { p = R4D.piece(pid); } catch (e) {}
          if (p) { try { closeWin(); } catch (e) {} R4C.open(pid, { rowKey: R4D.rowOf(pid) }); return; }
        }
        if (doc && window.M7Docs && typeof M7Docs.openReader === "function") {
          try { closeWin(); } catch (e) {}
          try { return await M7Docs.openReader(doc, Object.assign({}, ctx, { code })); }
          catch (e) { console.warn("M7Tasks document reader", e); }          // the reader could not draw it: the Documents page instead
        }
        if (R4 && typeof R4.go === "function") return R4.go("docs");
        return ctx.open("docs");
      }
    } catch (e) { say(ctx, "That didn't open. Please try again."); }
  }

  // ---------- round 3: pieces of work (our side only) ----------
  // One line per piece of work: its progress ("3 of 5 steps done"), total active time, the first open due date, who is
  // on it and its worst marker. A click opens its steps (the sheet's own rows) in place. Tasks in no piece of work sit
  // under "Other tasks", per client. Filters, search, sorting and the totals work on the steps, as in the flat list.
  const CHEV = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 3.5 4.5 4.5L6 12.5"/></svg>';
  function worstOf(steps) {
    const open = steps.filter((r) => !r.done);
    if (!open.length) return steps.length ? ["All done", "done"] : ["No steps yet", "open"];
    const dated = open.filter((r) => r.due).sort((a, b) => String(a.due).localeCompare(String(b.due)));
    if (!dated.length) return ["Open", "open"];
    const s = status(dated[0]);
    return s[1] === "open" ? ["On track", "open"] : s;
  }
  const rank = (p) => ({ late: 0, soon: 1, open: 2, done: 3 })[worstOf(p.steps)[1]] ?? 2;
  function groupedTable(el, ctx, list, all) {
    const h = ctx.h, allView = st.view === "all";
    const def = filterDefs(ctx).find((f) => f[0] === st.filter) || filterDefs(ctx)[0];
    const narrowing = !!(st.q || st.who || st.lateOnly), q = (st.q || "").toLowerCase(), shownIds = new Set(list.map((r) => r.id));
    const clientsList = allView ? ((st.all && st.all.clients) || []).filter((c) => !st.clientF || c.code === st.clientF) : [{ code: ctx.code, name: clientName(ctx) }];
    const sortBtn = (by, label) => h("button", { type: "button", class: "tk-sortb", "data-by": by, "aria-pressed": String(st.sort.by === by), "aria-label": `Sort by ${label.toLowerCase()}` }, label, h("span", { class: "tk-si", html: SORTI }));
    st.order = []; st.inGroup = true;
    const out = [];
    try {
      const headRow = sheetHead(el, ctx, sortBtn);
      for (const c of clientsList) {
        const mine = all.filter((r) => codeOf(r, ctx) === c.code), ws = worksOf(c.code, ctx), wid = new Set(ws.map((w) => w.id));
        const pieces = ws.map((w) => {
          const steps = mine.filter((r) => r.workId === w.id);
          const shown = q && w.name.toLowerCase().includes(q) ? steps.filter(def[2]) : steps.filter((r) => shownIds.has(r.id));
          return { w, steps, shown };
        }).filter((p) => p.shown.length || (!narrowing && p.w.state === "open" && !["done", "client", "internal", "yours"].includes(st.filter) && !p.steps.some((r) => !r.done)))
          .sort((a, b) => rank(a) - rank(b) || String(a.steps.filter((r) => !r.done && r.due).map((r) => r.due).sort()[0] || "9999").localeCompare(String(b.steps.filter((r) => !r.done && r.due).map((r) => r.due).sort()[0] || "9999")) || (a.w.sort - b.w.sort));
        const otherAll = mine.filter((r) => !r.workId || !wid.has(r.workId));
        const other = { w: null, steps: otherAll, shown: otherAll.filter((r) => shownIds.has(r.id)) };
        const lines = pieces.map((p) => workRow(p, c, el, ctx, headRow, false));
        if (other.shown.length) lines.push(workRow(other, c, el, ctx, headRow, true));
        if (!lines.length) continue;
        out.push(h("section", { class: "tk-sec tk-worksec", "data-group": allView ? c.name : "Pieces of work", "data-client": c.code },
          h("div", { class: "tk-sechead" }, h("h2", { text: allView ? c.name + (c.internal ? " (ours)" : "") : "Pieces of work" }), h("span", { class: "tk-n", text: String(lines.length) })),
          h("div", { class: "tk-list tk-works", role: "list" }, ...lines)));
      }
    } finally { st.inGroup = false; }
    if (!out.length) {
      const empty = narrowing ? "No task matches. Try clearing the search." : st.filter === "done" ? "Nothing done yet." : "Nothing here right now. Add a piece of work, or a task above.";
      return [h("div", { class: "tk-list" }, h("p", { class: "tk-empty", text: empty }))];
    }
    rewireSort(out, el, ctx);
    return out;
  }
  function workRow(p, c, el, ctx, headRow, other) {
    const h = ctx.h, key = other ? "other:" + c.code : p.w.id, open = openSet().has(key);
    const steps = p.steps, openSteps = steps.filter((r) => !r.done), doneN = steps.length - openSteps.length;
    const mins = steps.reduce((n, r) => n + r.minutes + timerMin(r), 0);
    const firstDue = openSteps.map((r) => r.due).filter(Boolean).sort()[0] || null;
    const people = [...new Set(openSteps.map((r) => r.whoName).filter(Boolean))];
    const worst = worstOf(steps), name = other ? "Other tasks" : p.w.name;
    const toggle = () => { const s = openSet(); if (s.has(key)) s.delete(key); else s.add(key); saveOpen(); draw(el, ctx); };
    const prog = steps.length ? `${doneN} of ${steps.length} ${steps.length === 1 ? "step" : "steps"} done` : "No steps yet";
    const timerOn = steps.some((r) => r.timerAt && !r.done && !isStale(r)), paused = steps.some((r) => !r.done && isStale(r));
    const line = h("div", { class: "tk-wline tk-g-work" },
      h("span", { class: "tk-c-tick" }, h("button", { type: "button", class: "tk-wexp", "aria-expanded": String(open), "aria-label": (open ? "Close " : "Open ") + name, onclick: toggle, html: CHEV })),
      h("span", { class: "tk-c-task tk-c-wname" },
        h("button", { type: "button", class: "tk-wname", "aria-expanded": String(open), onclick: toggle }, h("span", { class: "tk-wt", text: name }),
          p.w && p.w.state === "done" ? h("span", { class: "tk-tag", text: "Finished" }) : null),
        h("span", { class: "tk-wprog" }, h("span", { class: "tk-wbar", "aria-hidden": "true" }, h("i", { style: `width:${steps.length ? Math.round((doneN / steps.length) * 100) : 0}%` })),
          h("span", { class: "tk-wpt", text: prog }), timerOn ? h("span", { class: "tk-wtimer", text: "Timer on" }) : null, paused ? h("span", { class: "tk-wtimer tk-wpaused", text: "Timer paused" }) : null)),
      h("span", { class: "tk-c-who" }, people.length ? h("span", { class: "tk-wpeople", title: people.join(", "), "aria-label": "On it: " + people.join(", ") },
        ...people.slice(0, 3).map((n) => h("i", { class: "tk-av", text: initials(n) })), people.length > 3 ? h("small", { text: "+" + (people.length - 3) }) : null) : h("span", { class: "tk-who tk-muted", text: "Nobody yet" })),
      h("span", { class: "tk-c-work" }, h("span", { class: "tk-st tk-st-" + worst[1], text: worst[0] })),
      h("span", { class: "tk-c-due" }, firstDue ? h("span", { class: "tk-due" + (dayDiff(firstDue) < 0 ? " late" : ""), text: dueText(firstDue) }) : h("span", { class: "tk-due tk-muted", text: "No date" })),
      h("span", { class: "tk-c-wmore" }, other ? null : workMenu(p.w, c, el, ctx)),
      h("span", { class: "tk-c-time" }, h("span", { class: mins ? "tk-tv" : "tk-tv tk-muted", text: fmtMin(mins) || "–", title: "Active time on its steps" })));
    const box = h("div", { class: "tk-work" + (open ? " open" : "") + (other ? " tk-other" : "") + (p.w && p.w.state === "done" ? " tk-wdone" : ""), role: "listitem",
      "data-work": other ? null : p.w.id, "data-other": other ? c.code : null }, line);
    if (open) {
      const rs = sortRows(p.shown);
      rs.forEach((r) => st.order.push(r.id));
      box.append(h("div", { class: "tk-wsteps tk-table", role: "table", "aria-label": "Steps of " + name }, rs.length ? headRow.cloneNode(true) : null, ...rs.map((r) => rowFor(r, el, ctx)),
        p.steps.length > rs.length ? h("p", { class: "tk-small tk-whidden", text: `${p.steps.length - rs.length} more ${p.steps.length - rs.length === 1 ? "step is" : "steps are"} not shown with this filter.` }) : null,
        stepAdd(p.w, c, el, ctx)));
    }
    return box;
  }
  // quick add inside a piece of work: a new step (in "Other tasks": a task in no piece of work)
  function stepAdd(w, c, el, ctx) {
    const h = ctx.h, key = w ? w.id : "other:" + c.code;
    const inp = h("input", { type: "text", class: "tk-input tk-sm tk-stepadd", "data-add": key, placeholder: w ? "Add a step, then press Enter" : "Add a task, then press Enter", "aria-label": w ? "Add a step to " + w.name : "Add a task", maxlength: "300" });
    inp.addEventListener("keydown", async (e) => {
      if (e.key !== "Enter" || !inp.value.trim()) return;
      e.preventDefault(); inp.disabled = true;
      try {
        const patch = { title: inp.value.trim(), client_sees: true }; if (w) patch.work_id = w.id;
        await call(ctx, "studio_task_team_save", { p_client_code: c.code, p_id: null, p_patch: patch });
        await loadTeam(ctx);
        say(ctx, w ? "Step added to “" + w.name + "”." : "Task added.");
        draw(el, ctx);
        el.querySelector(`.tk-stepadd[data-add="${key}"]`)?.focus();
      } catch (err) { inp.disabled = false; say(ctx, "That step didn't save: " + (err.message || err)); }
    });
    return h("div", { class: "tk-stepaddrow" }, inp);
  }
  // a piece of work's own menu: rename, due date, finished / open again, remove (its steps stay)
  function workMenu(w, c, el, ctx) {
    const h = ctx.h;
    const sel = h("select", { class: "tk-input tk-sm tk-wmenu", "aria-label": "More for " + w.name },
      h("option", { value: "", text: "More…" }), h("option", { value: "rename", text: "Rename…" }), h("option", { value: "due", text: w.due_on ? "Change its date…" : "Give it a date…" }),
      h("option", { value: w.state === "done" ? "open" : "done", text: w.state === "done" ? "Open it again" : "Mark it finished" }), h("option", { value: "remove", text: "Remove it (its steps stay)" }));
    sel.addEventListener("change", async () => {
      const v = sel.value; sel.value = "";
      if (v === "rename") { const a = await askText(ctx, { title: "Rename the piece of work", label: "Its name", value: w.name, ok: "Save", single: true, max: 120 }); if (a) workSave(w, c, { name: a.text }, el, ctx, "Renamed."); }
      else if (v === "due") datePicker(sel, w.due_on, (d) => workSave(w, c, { due_on: d || "" }, el, ctx, d ? "Date set." : "Date taken off."), ctx);
      else if (v === "done") { const left = worksStepsOpen(w, ctx); if (!left || await ctx.confirm(`“${w.name}” still has ${left} open ${left === 1 ? "step" : "steps"}. Mark it finished anyway?`, "Mark it finished")) workSave(w, c, { state: "done" }, el, ctx, "Marked finished."); }
      else if (v === "open") workSave(w, c, { state: "open" }, el, ctx, "Open again.");
      else if (v === "remove") { if (await ctx.confirm(`Remove “${w.name}”? Its steps stay, under “Other tasks”.`, "Remove it")) workSave(w, c, { remove: true }, el, ctx, "Removed. Its steps are under Other tasks."); }
    });
    return sel;
  }
  const worksStepsOpen = (w, ctx) => rows(ctx).filter((r) => r.workId === w.id && !r.done).length;
  async function workSave(w, c, patch, el, ctx, msg) {
    try { const r = await call(ctx, "studio_work_save", { p_client_code: c.code, p_id: w ? w.id : null, p_patch: patch }); await loadTeam(ctx); draw(el, ctx); if (msg) say(ctx, msg); return r; }
    catch (e) { say(ctx, e.code === "name" ? "Give it a name of 1 to 120 characters." : "That didn't save: " + (e.message || e)); return null; }
  }
  async function newWork(el, ctx) {
    useView(el);
    const allView = st.view === "all", cl = allView ? ((st.all && st.all.clients) || []) : null;
    const a = await askText(ctx, { title: "New piece of work", label: "What is it? For example: December posts, Welcome emails, Meta ads round 2", ok: "Add it", single: true, max: 120,
      choose: allView ? { label: "Which client", value: st.addClient || (cl.find((x) => x.internal) || cl[0] || {}).code, options: cl.map((x) => [x.code, x.name]) } : null });
    if (!a) return;
    const code = allView ? a.choice : ctx.code;
    const r = await workSave(null, { code }, { name: a.text }, el, ctx, "Added. Open it and add its steps.");
    if (r && r.work) { openSet().add(r.work.id); saveOpen(); draw(el, ctx); el.querySelector(`.tk-stepadd[data-add="${r.work.id}"]`)?.focus(); }
  }

  // ---------- round 3: a small question window (a line or a few, Save / Cancel), for names, proof and reasons ----------
  function askText(ctx, o) {
    const h = ctx.h, before = document.activeElement;
    return new Promise((done) => {
      const fieldEl = o.single ? h("input", { type: "text", class: "tk-input tk-askin", value: o.value || "", maxlength: String(o.max || 300), "aria-labelledby": "tk-ask-lab" })
        : h("textarea", { class: "tk-input tk-askin", rows: "3", maxlength: String(o.max || 2000), "aria-labelledby": "tk-ask-lab", placeholder: o.placeholder || "" });
      if (!o.single && o.value) fieldEl.value = o.value;
      const pick = o.choose ? h("select", { class: "tk-input tk-sm tk-askpick", "aria-label": o.choose.label }, ...o.choose.options.map(([v, l]) => h("option", { value: v, text: l, selected: v === o.choose.value }))) : null;
      const msg = h("p", { class: "tk-hint tk-askmsg", role: "alert" });
      const close = (val) => { root.remove(); document.removeEventListener("keydown", key, true); try { before && before.focus && before.focus(); } catch (e) {} done(val); };
      const save = btn(ctx, o.ok || "Save", "tk-primary", () => {
        const t = fieldEl.value.trim();
        if (t.length < (o.min || 1)) { msg.textContent = o.need || "Please write something first."; fieldEl.focus(); return; }
        close({ text: t, choice: pick ? pick.value : null });
      });
      const key = (e) => {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(null); }
        else if (e.key === "Enter" && o.single && document.activeElement === fieldEl) { e.preventDefault(); save.click(); }
        else if (e.key === "Tab") { const f = [...panel.querySelectorAll(FOCUSABLE)]; if (!f.length) return; const a = f[0], z = f[f.length - 1];
          if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
      };
      const panel = h("div", { class: "tk-ask", role: "dialog", "aria-modal": "true", "aria-labelledby": "tk-ask-title" },
        h("h2", { class: "tk-asktitle", id: "tk-ask-title", text: o.title }), o.note ? h("p", { class: "tk-asknote", text: o.note }) : null,
        pick ? h("label", { class: "tk-lab" }, o.choose.label, pick) : null,
        h("label", { class: "tk-lab", id: "tk-ask-lab", text: o.label }), fieldEl, msg,
        h("div", { class: "tk-row tk-askbtns" }, save, btn(ctx, "Cancel", "", () => close(null))));
      const root = h("div", { class: "tk-ask-root" }, h("div", { class: "tk-ask-dim", onclick: () => close(null) }), panel);
      document.body.append(root);
      document.addEventListener("keydown", key, true);
      requestAnimationFrame(() => { fieldEl.focus(); if (o.single) fieldEl.select(); });
    });
  }

  // ---------- round 3: housekeeping, editors only, never automatic ----------
  // "Possible duplicates": open tasks of the same client with very similar titles (the same words, mostly), shown in pairs
  // with Merge (keeps comments, files and time). "Untouched for 30 days": open tasks nobody changed or commented on in 30
  // days, with Archive. Nothing merges or archives without a click and a yes.
  const STOPW = new Set(["the", "and", "for", "with", "from", "into", "our", "your", "their", "new", "about", "this", "that"]);
  const toks = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length >= 3 && !STOPW.has(w));
  function similar(a, b) {
    const A = new Set(toks(a)), B = new Set(toks(b)); if (!A.size || !B.size) return false;
    let n = 0; A.forEach((w) => { if (B.has(w)) n++; });
    return (n >= 2 && n / (A.size + B.size - n) >= 0.6) || (A.size === B.size && n === A.size);
  }
  function dupPairs(all, ctx) {
    const open = all.filter((r) => !r.done), out = [];
    for (let i = 0; i < open.length && out.length < 30; i++) for (let j = i + 1; j < open.length && out.length < 30; j++) {
      const a = open[i], b = open[j];
      if (codeOf(a, ctx) === codeOf(b, ctx) && similar(a.title, b.title)) out.push([a, b]);
    }
    return out;
  }
  const untouched = (all) => all.filter((r) => !r.done && !r.timerAt && (r.updatedAt || r.createdAt) && Date.now() - new Date(r.updatedAt || r.createdAt) > 30 * 864e5)
    .sort((a, b) => String(a.updatedAt || a.createdAt).localeCompare(String(b.updatedAt || b.createdAt)));
  function houseBar(el, ctx, all) {
    const h = ctx.h, pairs = dupPairs(all, ctx), old = untouched(all);
    if (!pairs.length && !old.length && !st.house) return null;
    const tb = (k, label, n) => h("button", { type: "button", class: "tk-fb tk-housebtn", "aria-pressed": String(st.house === k), "aria-expanded": String(st.house === k), disabled: !n && st.house !== k,
      onclick: () => { st.house = st.house === k ? null : k; draw(el, ctx); } }, label + " · " + n);
    const bar = h("div", { class: "tk-house", role: "group", "aria-label": "Tidy up" }, h("span", { class: "tk-housek", text: "Tidy up:" }),
      tb("dups", "Possible duplicates", pairs.length), tb("old", "Untouched for 30 days", old.length));
    if (st.house === "dups") bar.append(h("div", { class: "tk-box tk-housebox" },
      h("p", { class: "tk-small", text: "Tasks of the same client with very similar names. Merging keeps the one you choose, with the other's comments, files and time; the other goes. Nothing happens until you choose." }),
      pairs.length ? h("ul", { class: "tk-houselist" }, ...pairs.map(([a, b]) => h("li", { class: "tk-houseitem", "data-pair": a.id + "|" + b.id },
        h("span", { class: "tk-housetxt" }, h("small", { text: (a.clientName || clientName(ctx)) }), h("b", { text: "“" + a.title + "”" }), h("span", { class: "tk-small", text: " and " }), h("b", { text: "“" + b.title + "”" })),
        h("span", { class: "tk-row" }, btn(ctx, "Keep the first", "tk-wsm tk-keep1", () => merge(a, b, el, ctx)), btn(ctx, "Keep the second", "tk-wsm tk-keep2", () => merge(b, a, el, ctx))))))
        : h("p", { class: "tk-small", text: "No possible duplicates right now." })));
    if (st.house === "old") bar.append(h("div", { class: "tk-box tk-housebox" },
      h("p", { class: "tk-small", text: "Open tasks nobody has changed or commented on in 30 days. Archiving closes one (it shows as done) and takes it off this sheet's open lists. Nothing happens until you click." }),
      old.length ? h("ul", { class: "tk-houselist" }, ...old.map((r) => h("li", { class: "tk-houseitem", "data-old": r.id },
        h("span", { class: "tk-housetxt" }, h("small", { text: (r.clientName || clientName(ctx)) + " · last change " + dShort(r.updatedAt || r.createdAt) }), h("b", { text: r.title })),
        h("span", { class: "tk-row" }, btn(ctx, "Open", "tk-wsm", () => openWin(r.id, el, ctx)), btn(ctx, "Archive", "tk-wsm tk-archive", () => archive(r, el, ctx))))))
        : h("p", { class: "tk-small", text: "Nothing untouched for 30 days." })));
    return bar;
  }
  async function merge(keep, drop, el, ctx) {
    if (!(await ctx.confirm(`Keep “${keep.title}” and fold “${drop.title}” into it? Its comments, files and time move to “${keep.title}”, and “${drop.title}” is removed.`, "Merge them"))) return;
    try { await call(ctx, "studio_task_merge", { p_keep: keep.id, p_drop: drop.id }); await loadTeam(ctx); draw(el, ctx); say(ctx, `Merged. Everything is on “${keep.title}” now.`); }
    catch (e) { say(ctx, e.code === "timer" ? "Stop the timer on these tasks first." : "That didn't merge: " + (e.message || e)); }
  }
  async function archive(r, el, ctx) {
    const seen = !r.internal && !r.clientInternal;
    if (!(await ctx.confirm(`Archive “${r.title}”? It is closed and leaves the open lists.` + (seen ? ` ${r.clientName || clientName(ctx)} can see this task: it shows as done on their Tasks page.` : ""), "Archive it"))) return;
    if (await saveField(r, { archive: true }, el, ctx)) say(ctx, "Archived. Find it under Done.");
  }

  // ---------- the shown rows as a spreadsheet file (CSV), for our side ----------
  function exportCsv(list, ctx) {
    const q = (v) => { const x = String(v == null ? "" : v); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    const head = ["Client", "Piece of work", "Task", "Who", "Status", "Due", "Started", "Completed", "Time taken (minutes)", "Internal", "Description"];
    const lines = [head.join(",")].concat(list.map((r) => [r.clientName || clientName(ctx), workName(r), r.title, r.whoName, WORK[r.work] || "", r.due || "",
      r.startedAt ? String(r.startedAt).slice(0, 16).replace("T", " ") : "", r.doneAt ? String(r.doneAt).slice(0, 16).replace("T", " ") : "",
      r.minutes + timerMin(r), r.internal ? "yes" : "no", r.notes].map(q).join(",")));
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "tasks " + isoDay(new Date()) + ".csv";
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    say(ctx, `Downloaded ${list.length} ${list.length === 1 ? "task" : "tasks"}.`);
    return lines;
  }

  // ---------- our side's boxes ----------
  function peopleBox(ctx) {
    const h = ctx.h, people = (st.team && st.team.people) || [];
    return h("div", { class: "tk-box tk-people" },
      h("b", { text: "People with a personal link" }),
      people.length ? h("ul", {}, people.map((p) => h("li", {},
        h("i", { class: "tk-av cl", text: initials(p.name) }), h("span", { class: "tk-pn", text: p.name }),
        h("small", { text: (p.link_on ? "link on" : "link off") + " · " + (p.last_seen_at ? "last seen " + when(p.last_seen_at) : "not opened yet") + (p.emails_off ? " · task emails off" : "") }))))
        : h("p", { class: "tk-hint", text: "Nobody yet. Add someone with panel_tasks_admin.py person-add, then print their link with person-link." }));
  }
  function eventsBox(ctx, name) {
    const h = ctx.h, ev = (st.team && st.team.events) || [];
    if (!ev.length) return null;
    return h("div", { class: "tk-box tk-events" }, h("b", { text: "Latest from " + name }),
      h("ul", {}, ev.slice(0, 6).map((e) => h("li", {}, h("small", { text: when(e.created_at) }), " ", e.summary || e.kind))));
  }

  // ---------- task cards on the Review page (unchanged) ----------
  async function loadCards(ctx) {
    if (!canSee(ctx)) return [];
    try { const r = await call(ctx, "get_task_cards", { p_token: ctx.token || null, p_client_code: ctx.code }); return r.cards || []; }
    catch (e) { return []; }
  }
  function renderCard(card, el, ctx) {
    const h = ctx.h, t = card.data || {}, late = card.answer_by && dayDiff(card.answer_by) < 0;
    const ta = h("textarea", { class: "tk-input", rows: "3", placeholder: "Reply to M7Alpha", "aria-label": "Reply to M7Alpha", maxlength: "5000" });
    ta.value = sget("draft:" + card.id, "") || "";
    ta.addEventListener("input", () => sset("draft:" + card.id, ta.value || null));
    const msg = h("p", { class: "tk-hint", "aria-live": "polite" });
    const list = h("div", { class: "tk-cs" });
    const drawComments = () => list.replaceChildren(...(t.comments || []).slice(-4).map((c) => h("div", { class: "tk-cm" },
      h("i", { class: "tk-av" + (TEAM_NAMES.includes(c.author) ? "" : " cl"), text: initials(c.author) }),
      h("div", {}, h("div", { class: "tk-cmh" }, h("b", { text: c.author }), h("small", { text: when(c.created_at) })), h("p", { text: c.body })))));
    drawComments();
    const reply = btn(ctx, "Send reply", "", async () => {
      const body = ta.value.trim(); if (!body) { ta.focus(); return; }
      reply.disabled = true; msg.textContent = "Sending…";
      try {
        const r = await write(ctx, "studio_task_comment", { p_job: card.id, p_body: body });
        (t.comments ||= []).push(r.comment); ta.value = ""; sset("draft:" + card.id, null); drawComments();
        msg.textContent = "Sent. M7Alpha has your reply."; reply.disabled = false;
      } catch (e) { reply.disabled = false; msg.textContent = ""; sorry(ctx, e); }
    });
    const done = btn(ctx, "Done", "tk-primary tk-done", async () => {
      if (!(await ctx.confirm(`Mark “${card.title}” as done? It leaves your Review page and shows as done on Tasks.`, "Yes, it's done"))) return;
      done.disabled = true;
      try {
        const extra = ta.value.trim();
        if (extra) { await write(ctx, "studio_task_comment", { p_job: card.id, p_body: extra }); sset("draft:" + card.id, null); }
        await write(ctx, "studio_task_done", { p_job: card.id, p_done: true });
        say(ctx, "Done. Thank you!"); try { ctx.refresh(); } catch (e) {}
      } catch (e) { done.disabled = false; sorry(ctx, e); }
    });
    let attach = null;
    try { if (window.M7Docs && typeof window.M7Docs.dropButton === "function") attach = window.M7Docs.dropButton(ctx, { jobId: card.id }); } catch (e) { attach = null; }
    el.classList.add("tk-cardhost");
    el.replaceChildren(h("article", { class: "tk-card", "data-task": card.id },
      h("div", { class: "tk-eyebrow" }, h("span", { class: "tk-dot" }), t.for_me ? "A task for you" : "A task for " + (t.assignee || "your team")),
      h("h2", { class: "tk-ctitle", text: card.title }),
      card.note ? h("p", { class: "tk-notes", text: card.note }) : null,
      card.answer_by ? h("p", { class: "tk-by" + (late ? " late" : ""), text: answerBy(ctx, card.answer_by) }) : null,
      (t.comments || []).length ? h("div", { class: "tk-sub", text: "Messages" }) : null, list,
      ta, h("div", { class: "tk-row" }, reply, attach, h("span", { class: "tk-sp" }), done), msg,
      h("button", { type: "button", class: "tk-link", text: "See all your tasks", onclick: () => { try { ctx.open("tasks"); } catch (e) {} } })));
  }

  // ---------- for Home, the menu and the Calendar ----------
  const hostCtx = () => { try { return typeof PCTX !== "undefined" ? PCTX : null; } catch (e) { return null; } };   // the page's own ctx (index.html)
  const cache = new Map();          // one read per client link and view, kept 60 seconds
  function readFor(ctx, fresh) {
    const key = (ctx.code || "") + "|" + (isTeam(ctx) ? "t" : "c") + "|" + (ctx.token ? "u" : "s");
    const hit = cache.get(key);
    if (!fresh && hit && Date.now() - hit.at < 60000) return hit.p;
    const p = Promise.resolve().then(() => isTeam(ctx)
      ? once("t|" + ctx.code, () => call(ctx, "studio_tasks_team", { p_client_code: ctx.code })).then((r) => (r.tasks || []).map(normTeam))
      : once("c|" + ctx.code + "|" + (ctx.token || ""), () => call(ctx, "studio_tasks", { p_token: ctx.token || null, p_client_code: ctx.code })).then((r) => (r.tasks || []).map((t) => normClient(t, ctx))));
    cache.set(key, { at: Date.now(), p });
    p.catch(() => cache.delete(key));
    return p;
  }
  // Client-safe fields only (the same on our side, plus "internal" so Home can mark them)
  const safe = (r, team) => Object.assign({ id: r.id, title: r.title, due_on: r.due, assignee: r.whoName || null, for_client: r.forClient, for_me: r.forMe,
    done: r.done, link: r.link || null, status: status(r)[0] }, team ? { internal: r.internal } : {});
  function summary(ctx) {
    ctx = ctx || hostCtx();
    if (!ctx || (!ctx.code)) return Promise.resolve({ late: [], soon: [], withUs: [], waitingOnClient: [] });
    const team = isTeam(ctx);
    return readFor(ctx).then((list) => {
      const open = list.filter((r) => !r.done), byDue = (a, b) => String(a.due || "9999").localeCompare(String(b.due || "9999"));
      return {
        late: open.filter((r) => r.due && dayDiff(r.due) < 0).sort(byDue).map((r) => safe(r, team)),
        soon: open.filter((r) => r.due && dayDiff(r.due) >= 0 && dayDiff(r.due) <= 6).sort(byDue).map((r) => safe(r, team)),
        withUs: open.filter((r) => !r.forClient).sort(byDue).map((r) => safe(r, team)),
        waitingOnClient: open.filter((r) => r.forClient).sort(byDue).map((r) => safe(r, team)),
      };
    // [9 Dec 2026, second check] a failed read says so (failed: true), so the Calendar does not claim nothing is due
    }, () => ({ late: [], soon: [], withUs: [], waitingOnClient: [], failed: true }));
  }
  // The number on the menu: a client sees the open tasks waiting on them; our team view, the open tasks with us
  function menuCount(ctx) {
    ctx = ctx || hostCtx();
    if (!ctx || !ctx.code) return Promise.resolve(0);
    const go = () => { const team = isTeam(ctx); return readFor(ctx).then((list) => list.filter((r) => !r.done && (team ? !r.forClient : r.forClient)).length, () => 0); };
    return !isTeam(ctx) && maybeTeam() ? waitForTeam(ctx).then(go) : go();      // as the page: no client read when the team is about to sign in
  }
  // [A5] Home's task lists (and the Calendar) call openTask: a task tied to something that can open opens it straight away;
  // { details: true } (or a task that can't open anything) opens the task window as before
  function openTask(id, opts) {
    const ctx = hostCtx();
    if ((opts && opts.details) || !ctx || !ctx.code) return openTaskWin(id);
    readFor(ctx).then((list) => {
      const r = (list || []).find((x) => x.id === id);
      if (!r || !r.link || !r.link.kind) return openTaskWin(id);
      if (r.link.kind !== "document") return openLink(r, ctx);
      return docIndex(ctx, codeOf(r, ctx)).then(() => { const ls = linkState(r, ctx, null); return ls === "open" || ls === "hidden" ? openLink(r, ctx) : openTaskWin(id); });
    }, () => openTaskWin(id));
  }
  function openTaskWin(id) {
    st.focus = id; st.openWant = id;
    const ctx = hostCtx();
    // our side, and the task is not on the page showing now (any client, from the Internal workspace): the window opens
    // over whatever page is showing, from the all-clients read (setup_40)
    if (st.el && st.el.isConnected) useView(st.el);
    const shown = st.el && st.el.isConnected && rows(st.el._tkCtx || ctx || {}).some((x) => x.id === id);
    if (ctx && ctx.team && !ctx.clientView && !shown) {
      const was = st.view; st.view = "all";
      loadAll(ctx).then(() => {
        st.focus = null; st.openWant = null;
        const host = document.createElement("div");           // not on the page: it only keeps the list order for Previous / Next
        host._tkCtx = ctx; host._tkView = "all"; draw(host, ctx);
        if (!rows(ctx).some((x) => x.id === id)) { st.view = was; return say(ctx, "That task isn't there any more."); }
        st.order = rows(ctx).map((x) => x.id);
        openWin(id, host, ctx, document.activeElement);
      }, () => {
        st.view = was;
        try { if (window.R4 && typeof window.R4.go === "function") { window.R4.go("tasks"); return; } } catch (e) {}
        try { ctx.open("tasks"); } catch (e) {}
      });
      return;
    }
    if (st.el && st.el.isConnected && st.el.querySelector(".tk-page") && st.el._tkCtx) { renderCommon(st.el, st.el._tkCtx); return; }   // Tasks already showing (one client or all)
    try { if (window.R4 && typeof window.R4.go === "function") { window.R4.go("tasks"); return; } } catch (e) {}
    try { if (ctx) ctx.open("tasks"); } catch (e) {}
  }
  // the Internal workspace's overview (setup_40); null when the database doesn't have it yet
  function overview(ctx) {
    ctx = ctx || hostCtx();
    if (!ctx || !ctx.team || ctx.clientView) return Promise.resolve(null);
    return Promise.resolve().then(() => ctx.rpc("studio_internal_overview", {})).then((r) => (r && !r.error ? r : null), () => null);
  }
  function setFilter(name) { st.filter = name === "ours" || name === "yours" || name === "open" || name === "done" || name === "client" || name === "internal" || name === "ready" ? name : null; }

  // ---------- tasks on the Calendar page (r4_pages.js draws it; we add a small marker per task, without editing it) ----------
  const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const monday = (d) => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const plusDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  function calDates(root) {
    const label = (root.querySelector(".r4p-calmon")?.textContent || "").trim();
    const grid = root.querySelector(".r4p-cal"), week = root.querySelector(".r4p-week");
    if (grid) {
      const m = label.toLowerCase().match(/^([a-z]+) (\d{4})$/); if (!m) return null;
      const mo = MONTHS.indexOf(m[1]); if (mo < 0) return null;
      const start = monday(new Date(Number(m[2]), mo, 1, 12)), cells = [...grid.querySelectorAll(":scope > .r4p-day")];
      const out = cells.map((c, i) => ({ c, d: plusDays(start, i) }));
      if (out.some(({ c, d }) => parseInt(c.querySelector(".r4p-dn")?.textContent || "", 10) !== d.getDate())) return null;     // not the layout we know: add nothing
      return out;
    }
    if (week) {
      const m = label.toLowerCase().match(/(\d{1,2}) ([a-z]+) (\d{4})$/); if (!m) return null;
      const mo = MONTHS.findIndex((x) => x.startsWith(m[2].slice(0, 3))); if (mo < 0) return null;
      const end = new Date(Number(m[3]), mo, Number(m[1]), 12), start = plusDays(end, -6);
      const cols = [...week.querySelectorAll(":scope > .r4p-wcol")];
      const out = cols.map((c, i) => ({ c, d: plusDays(start, i) }));
      if (out.length !== 7 || out.some(({ c, d }) => parseInt(c.querySelector(".r4p-wh b")?.textContent || "", 10) !== d.getDate())) return null;
      return out;
    }
    return null;
  }
  const calRoot = () => document.querySelector(".r4p-calendar") || document.querySelector(".r4p-cal")?.parentElement || document.querySelector(".r4p-week")?.parentElement;
  const calGrid = (root) => root && (root.querySelector(".r4p-cal") || root.querySelector(".r4p-week"));
  function decorateCalendar() {
    const ctx = hostCtx(); if (!ctx || !ctx.code) return;
    const root0 = calRoot(), grid0 = calGrid(root0);
    if (!grid0 || grid0._tkDone) return;                       // this drawing of the calendar already has its tasks
    readFor(ctx).then((list) => {
      // look again now: the calendar may have been drawn afresh while the tasks were loading
      const root = calRoot(), grid = calGrid(root);
      if (!grid || grid._tkDone) return;
      const cells = calDates(root); if (!cells) return;
      const team = isTeam(ctx), h = ctx.h;
      const byDay = new Map(); list.filter((r) => r.due && !r.done).forEach((r) => { if (!byDay.has(r.due)) byDay.set(r.due, []); byDay.get(r.due).push(r); });
      grid._tkDone = true;
      cells.forEach(({ c, d }) => {
        c.querySelectorAll(":scope > .tk-calev").forEach((n) => n.remove());
        (byDay.get(isoDay(d)) || []).forEach((r) => {
          const late = dayDiff(r.due) < 0;
          c.append(h("button", { type: "button", class: "tk-calev" + (late ? " late" : "") + (r.internal ? " int" : ""), "data-task": r.id,
            title: "Task: " + r.title + (r.whoName ? " · " + r.whoName : "") + (team && r.internal ? " · Internal" : ""),
            "aria-label": "Task: " + r.title + (late ? ", late" : "") + ". Open it",
            onclick: (e) => { e.stopPropagation(); openTask(r.id); } },
            h("span", { class: "tk-calt", html: TICK }), h("span", { class: "tk-caln", text: r.title })));
        });
      });
      if (!root.querySelector(".tk-calkey") && list.some((r) => r.due && !r.done)) {
        const leg = root.querySelector(".r4p-legend");
        if (leg) leg.prepend(h("span", { class: "tk-calkey" }, h("span", { class: "tk-calt", html: TICK }), "Task"));
      }
    }, () => {
      // [9 Dec 2026, second check] the tasks could not be read: say so in the key (hidden with the tasks when Content is chosen)
      const root = calRoot(); if (!root || root.querySelector(".tk-calfail")) return;
      const leg = root.querySelector(".r4p-legend");
      if (leg) leg.prepend(ctx.h("span", { class: "tk-calkey tk-calfail", role: "status", text: "Tasks could not be read just now. Reload the page to try again." }));
    });
  }
  let calT = null;
  function watchCalendar() {
    try {
      new MutationObserver(() => { clearTimeout(calT); calT = setTimeout(() => { if (document.querySelector(".r4p-cal, .r4p-week")) decorateCalendar(); }, 60); })
        .observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watchCalendar); else watchCalendar();

  // ---------- our side's Tasks in the team frame ----------
  // The team frame (r4_tv.js) opens "Tasks" as index.html's older Jobs page (renderJobs). That page is wrapped here, the
  // way r4_tv.js wraps renderApp: signed in as the team (not in Client view), Tasks is this page. The older Jobs list
  // (sections, time taken) stays one click away ("Older jobs list"), for this browser tab.
  const OLDKEY = "m7r-tk:oldjobs";
  const oldJobs = () => { try { return sessionStorage.getItem(OLDKEY) === "1"; } catch (e) { return false; } };
  function hookTeamPage() {
    let fn; try { fn = renderJobs; } catch (e) { return; }                  // index.html's function; absent elsewhere
    if (typeof fn !== "function" || fn._tk) return;
    const wrapped = function () {
      try {
        const ctx = hostCtx(), app = document.getElementById("app");
        if (ctx && app && ctx.team && !ctx.clientView && !oldJobs()) {
          let el = app.querySelector(":scope > .tk-teamhost");
          if (el && el._tkCode === ctx.code && el.querySelector(".tk-page .tk-filters")) return;   // the page's own refresh never wipes it mid-typing
          if (!el) { el = ctx.h("div", { class: "panelpage tk-teamhost" }); app.replaceChildren(el); }
          return renderPage(el, ctx);
        }
      } catch (e) { console.warn("Tasks: team page", e); }
      return fn.apply(this, arguments);
    };
    wrapped._tk = true;
    try { renderJobs = wrapped; } catch (e) {}                                // eslint-disable-line no-global-assign
  }
  function showOldJobs() {
    try { sessionStorage.setItem(OLDKEY, "1"); } catch (e) {}
    try { const app = document.getElementById("app"); app.replaceChildren(); renderApp(); } catch (e) {}
  }
  hookTeamPage();
  if (!st.tick) st.tick = setInterval(tickTimers, 30000);
  if (!st.beatT) st.beatT = setInterval(beat, 60000);

  // ---------- round 3: "Waiting on your yes" (window.M7Yes), signed-in editors only ----------
  // Lee, 2 Dec 2026: "because i dont give final approval for an email to be sent or campaign to be activated, it falls off on
  // the way side and the session never reminds me again". Each thing that waits only on his final yes is a row in the
  // database (waiting_yes, setup_40), added by the session holding it (waiting_yes.py). It leaves the list only as done
  // WITH proof (what was sent and where), or dropped WITH a reason, and dropping is ours only (the database checks).
  const YKIND = { email: "Email", message: "Message", advert: "Advert", posts: "Posts", other: "Other" };
  const yesCtx = () => { const c = hostCtx(); return c && c.team && !c.clientView ? c : null; };
  const yAge = (iso) => { if (!iso) return 0; const d = new Date(iso); d.setHours(0, 0, 0, 0); return Math.max(0, Math.round((today0() - d) / 864e5)); };
  const yDay = (iso) => { const d = new Date(iso); return d.toLocaleDateString("en-GB", { weekday: "short" }) + " " + d.getDate() + " " + d.toLocaleDateString("en-GB", { month: "short" }); };
  // amber after 1 day, red after 3
  const yTone = (n) => (n >= 3 ? "red" : n >= 1 ? "amber" : "fresh");
  const ySince = (iso) => { const n = yAge(iso); return "since " + yDay(iso) + " · " + (n ? days(n) : "today"); };
  const ycache = new Map();          // one read per list, kept 30 seconds (Home redraws often); Done / Drop forget them
  function yesList(o) {
    const ctx = yesCtx(); if (!ctx) return Promise.resolve(null);
    o = o || {};
    const k = (o.client || "*") + "|" + (o.all ? 1 : 0), hit = ycache.get(k);
    if (!o.fresh && hit && Date.now() - hit.at < 30000) return hit.p;
    const p = Promise.resolve().then(() => ctx.rpc("studio_yes_list", { p_client_code: o.client || null, p_all: !!o.all }))
      .then((r) => (r && !r.error && Array.isArray(r.yes) ? r.yes : null), () => null);
    ycache.set(k, { at: Date.now(), p });
    return p;
  }
  async function yesDone(y, after) {
    const ctx = yesCtx(); if (!ctx) return false;
    const a = await askText(ctx, { title: "Done: " + y.title, note: "Say what went out and where, so it can be checked later. For example: “Sent to Mario from Gmail, 2 Dec 10:14”.",
      label: "What was sent, and where (needed)", ok: "Mark it done", min: 3, need: "Please write what was sent and where. It is needed to mark it done." });
    if (!a) return false;
    try { await call(ctx, "studio_yes_close", { p_id: y.id, p_state: "done", p_text: a.text }); ycache.clear(); say(ctx, "Marked done, with the proof kept."); if (after) after(); return true; }
    catch (e) { say(ctx, e.code === "proof" ? "Please write what was sent and where." : e.code === "not_allowed" ? "Only a signed-in M7Alpha editor can do this." : "That didn't save: " + (e.message || e)); return false; }
  }
  async function yesDrop(y, after) {
    const ctx = yesCtx(); if (!ctx) return false;
    const a = await askText(ctx, { title: "Drop: " + y.title, note: "It leaves the list without being sent. Say why, so nobody wonders later.", label: "Why drop it? (needed)", ok: "Drop it",
      need: "Please say why. It is needed to drop it." });
    if (!a) return false;
    try { await call(ctx, "studio_yes_close", { p_id: y.id, p_state: "dropped", p_text: a.text }); ycache.clear(); say(ctx, "Dropped. The reason is kept."); if (after) after(); return true; }
    catch (e) { say(ctx, e.code === "not_allowed" ? "Only a signed-in M7Alpha editor can drop this." : "That didn't save: " + (e.message || e)); return false; }
  }
  const isWeb = (s) => /^https?:\/\//i.test(String(s || ""));
  function yesLinkBtn(ctx, y) {
    const h = ctx.h;
    if (isWeb(y.link)) return h("a", { class: "tk-btn tk-wsm tk-yesopen", href: y.link, target: "_blank", rel: "noopener", text: "Open the draft" });
    if (!y.link) return null;
    return h("button", { type: "button", class: "tk-btn tk-wsm tk-yesopen", title: y.link, onclick: async () => {
      try { await navigator.clipboard.writeText(y.link); say(ctx, "The file's path is copied. Paste it into File Explorer."); } catch (e) { say(ctx, "The draft is at: " + y.link); }
    } }, "Copy the draft's path");
  }
  // one row: what it is, client, "since Mon 23 Nov · 9 days", the action, then Open the draft / Done… / Drop…
  function yesRow(y, o) {
    const ctx = yesCtx() || hostCtx(); if (!ctx) return document.createElement("div");
    const h = ctx.h, n = yAge(y.opened_at), after = (o && o.after) || null;
    const who = y.client_name || "M7Alpha (our own)";
    return h("div", { class: "tk-yes tk-yes-" + yTone(n), "data-yes": y.id, role: "listitem" },
      h("span", { class: "tk-yesdot", "aria-hidden": "true" }),
      h("span", { class: "tk-yest" }, h("button", { type: "button", class: "tk-yesname", onclick: () => yesOpen(y.id, after), text: y.title }),
        h("small", { text: [who, YKIND[y.kind] || "", ySince(y.opened_at), y.holder_name ? "held by " + y.holder_name : ""].filter(Boolean).join(" · ") })),
      h("span", { class: "tk-yesact" }, h("span", { class: "tk-yesmark", text: n >= 3 ? days(n) + " waiting" : n >= 1 ? days(n) + " waiting" : "New today" }), h("b", { text: y.action })),
      h("span", { class: "tk-yesbtns" }, yesLinkBtn(ctx, y),
        btn(ctx, "Done…", "tk-wsm tk-yesdone", () => yesDone(y, after)),
        btn(ctx, "Drop…", "tk-wsm tk-yesdrop", () => yesDrop(y, after))));
  }
  // one entry in a window: everything about it, and the same buttons
  async function yesOpen(id, after) {
    const ctx = yesCtx(); if (!ctx) return;
    const list = await yesList({ all: true, fresh: true }); const y = (list || []).find((x) => x.id === id);
    if (!y) { say(ctx, "That isn't on the list any more."); return; }
    const h = ctx.h, before = document.activeElement;
    const close = () => { root.remove(); document.removeEventListener("keydown", key, true); try { before && before.focus && before.focus(); } catch (e) {} };
    const key = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
    const done = () => { close(); if (after) after(); };
    const line = (k, v) => (v ? h("div", { class: "tk-wf" }, h("span", { class: "tk-wl", text: k }), h("span", { class: "tk-wv", text: v })) : null);
    const panel = h("div", { class: "tk-ask tk-yeswin", role: "dialog", "aria-modal": "true", "aria-labelledby": "tk-yes-title" },
      h("h2", { class: "tk-asktitle", id: "tk-yes-title", text: y.title }),
      line("Waiting for", y.action), line("Client", y.client_name || "M7Alpha (our own)"), line("Kind", YKIND[y.kind]),
      line("Waiting", y.state === "waiting" ? ySince(y.opened_at) : null), line("Wanted by", y.due_by ? yDay(y.due_by) : null),
      line("Held by", [y.holder_name, y.holder].filter(Boolean).join(" · ")), line("Details", y.detail), line("The draft", y.link),
      y.state !== "waiting" ? line(y.state === "done" ? "Done" : "Dropped", (y.proof || y.drop_reason || "") + (y.closed_by ? " (" + y.closed_by + ")" : "")) : null,
      (y.notes || []).length ? line("Notes", y.notes.map((x) => (x.by ? x.by + ": " : "") + x.text).join("\n")) : null,
      h("div", { class: "tk-row tk-askbtns" }, yesLinkBtn(ctx, y),
        y.state === "waiting" ? btn(ctx, "Done…", "tk-primary", () => yesDone(y, done)) : null,
        y.state === "waiting" ? btn(ctx, "Drop…", "", () => yesDrop(y, done)) : null,
        btn(ctx, "Close", "", close)));
    const root = h("div", { class: "tk-ask-root" }, h("div", { class: "tk-ask-dim", onclick: close }), panel);
    document.body.append(root); document.addEventListener("keydown", key, true);
    requestAnimationFrame(() => panel.querySelector("button, a")?.focus());
  }
  window.M7Yes = { linkBtn: (y) => { const c = yesCtx(); return c ? yesLinkBtn(c, y) : null; }, list: yesList, open: yesOpen, row: yesRow, done: yesDone, drop: yesDrop, age: yAge, tone: yTone, since: ySince };

  // ---------- [join-up C2, Lee 2 Dec 2026] a document's own tasks, for its review window (panel_docs.js) ----------
  // Two shapes (Lee's point 4): "answer" = Review this document (done when they answer), "guide" = Do this, here's how (a
  // to-do; the document is its guide; done when ticked, never by reading). The shape is jobs.link_role, a column that only
  // exists once setup_44 has run: before that every document task reads as "answer" and s44 is false.
  function roleOf(r) { const x = r && r.raw; const v = x && (x.link_role || (x.link && x.link.role)); return v === "guide" ? "guide" : "answer"; }
  function hasRole(r) { const x = r && r.raw; return !!(x && ("link_role" in x || (x.link && typeof x.link === "object" && "role" in x.link))); }
  function forDoc(docId, ctx, fresh) {
    ctx = ctx || hostCtx();
    if (!ctx || !ctx.code || !docId) return Promise.resolve([]);
    return readFor(ctx, fresh).then((list) => (list || []).filter((r) => r.link && r.link.kind === "document" && r.link.id === docId && !(r.raw && r.raw.archived_at)).map((r) => ({
      id: r.id, title: r.title, due: r.due, done: r.done, forClient: r.forClient, forMe: r.forMe, canTick: !!r.canTick, internal: !!r.internal,
      who: r.whoName || "", role: roleOf(r), s44: hasRole(r), linkSetAt: (r.raw && r.raw.link_set_at) || null })), () => []);
  }
  async function docSave(id, patch, ctx) {             // ours only: the same save as the Tasks page
    ctx = ctx || hostCtx(); if (!isTeam(ctx)) throw new Error("not_allowed");
    const r = await call(ctx, "studio_task_team_save", { p_client_code: ctx.code, p_id: id, p_patch: patch });
    cache.clear(); return r && r.task;
  }
  async function docTick(id, done, ctx) {              // a client ticks their own to-do; ours ticks any
    ctx = ctx || hostCtx();
    if (isTeam(ctx)) return docSave(id, { done: !!done }, ctx);
    const r = await write(ctx, "studio_task_done", { p_job: id, p_done: !!done }); cache.clear(); return r && r.task;
  }
  async function docPeople(ctx) {                      // ours only: the client's people, for "Who is it for?"
    ctx = ctx || hostCtx(); if (!isTeam(ctx)) return [];
    try { const r = await once("t|" + ctx.code, () => call(ctx, "studio_tasks_team", { p_client_code: ctx.code })); return (r && r.people) || []; } catch (e) { return []; }
  }
  // "Do this, here's how": a task for the client, tied to the document, shape "guide". Before setup_44 the shape cannot be
  // stored (the database ignores link_role and the small save for it is missing): it is saved as a linked task, and
  // { roleSaved: false } tells the page to say so plainly.
  async function docAddTodo(o, ctx) {
    ctx = ctx || hostCtx(); if (!isTeam(ctx)) throw new Error("not_allowed");
    const patch = { title: String(o.title || "").trim(), client_sees: true, link_kind: "document", link_id: o.docId, link_role: "guide" };
    if (o.due) patch.due_on = o.due;
    if (o.forWho) patch.for = o.forWho;
    const r = await call(ctx, "studio_task_team_save", { p_client_code: ctx.code, p_id: null, p_patch: patch });
    const task = r && r.task;
    let roleSaved = !!(task && task.link_role === "guide");
    if (task && !roleSaved) {
      try { const x = await call(ctx, "studio_task_team_link_role", { p_client_code: ctx.code, p_id: task.id, p_role: "guide" }); roleSaved = !!(x && x.ok); } catch (e) { roleSaved = false; }
    }
    cache.clear();
    return { task, roleSaved };
  }

  // ---------- the registration ----------
  window.M7Tasks = {
    needPerson,                   // the one line for the shared link, with "I lost my link": other panels may reuse it
    answerBy: (d, ctx) => answerBy(ctx || {}, d),
    summary, openTask, menuCount, setFilter, parseDay, parseMin, fmtMin, renderAll, overview, datePicker: (a, v, f) => datePicker(a, v, f, hostCtx()),
    closeTask: () => closeWin(),          // round 7: "Open the session" leaves the task window first
    roundTimer, beatNow: () => beat(), _act: () => { lastAct = Date.now(); },
    sessTasks, sessAttach, sessDetach, openAny,          // [E3] the Sessions page's tasks panel
    forDoc, docSave, docTick, docPeople, docAddTodo,          // [join-up C2] a document's own tasks, for its review window
    refreshCalendar: () => { cache.clear(); const g = calGrid(calRoot()); if (g) g._tkDone = false; decorateCalendar(); },
    _state: st,
  };
  (window.StudioPanelsQueue ||= []).push({
    name: "tasks",
    type: "Tasks",
    page: { label: "Tasks", needsPerson: false, render: renderPage },   // setup_27: the shared link sees Tasks too
    load: loadCards,
    render: renderCard,
  });
})();
