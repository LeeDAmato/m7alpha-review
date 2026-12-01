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
   Every read and write goes through database functions that check the link first. One global: window.M7Tasks.
   Classes start with tk-. Browser keys start with m7r-tk:. */
(function () {
  "use strict";
  const TEAM_NAMES = ["Lee", "Maurice", "M7Alpha"];
  const st = {
    tasks: null, people: [], plus: false, emailsOff: null, team: null, err: null,
    open: new Set(), adding: false, filter: null, mine: null, q: "", who: "", lateOnly: false,
    sort: { by: "due", dir: 1 }, editing: null, focus: null, undo: null, files: new Map(), internalNew: false,
  };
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
  const READS = new Set(["studio_tasks", "studio_tasks_team", "get_task_cards", "get_uploads", "get_documents", "get_documents_team"]);
  async function call(ctx, fn, args) {
    if (!READS.has(fn)) { try { cache.clear(); } catch (e) {} }
    const r = await ctx.rpc(fn, args);
    if (r && r.error) { const e = new Error(r.error); e.code = r.error; throw e; }
    return r;
  }
  const say = (ctx, text) => { try { ctx.toast(text); } catch (e) {} };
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
    };
  }
  const rows = (ctx) => (ctx.team && !ctx.clientView ? ((st.team && st.team.tasks) || []).map(normTeam) : (st.tasks || []).map((t) => normClient(t, ctx)));

  // ---------- the data ----------
  async function loadClient(ctx) {
    const r = await call(ctx, "studio_tasks", { p_token: ctx.token || null, p_client_code: ctx.code });
    st.tasks = r.tasks || []; st.people = r.people || []; st.plus = !!r.plus; st.emailsOff = r.emails_off ?? null; st.err = null;
    return r;
  }
  async function loadTeam(ctx) {
    const r = await call(ctx, "studio_tasks_team", { p_client_code: ctx.code });
    st.team = r; st.plus = !!r.plus;
    return r;
  }
  const isTeam = (ctx) => !!(ctx.team && !ctx.clientView);
  const reload = (ctx) => (isTeam(ctx) ? loadTeam(ctx) : loadClient(ctx));

  // ---------- filters, groups and sorting ----------
  function filterDefs(ctx) {
    const team = isTeam(ctx);
    return team
      ? [["client", "Waiting on the client", (r) => !r.done && r.forClient], ["ours", "With M7Alpha", (r) => !r.done && !r.forClient],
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
    return list;
  }
  function sortRows(list) {
    const { by, dir } = st.sort;
    return list.slice().sort((a, b) => {
      if (by === "who") { const x = (a.whoName || "~").toLowerCase(), y = (b.whoName || "~").toLowerCase(); if (x !== y) return x < y ? -dir : dir; }
      const da = a.due || "9999-99-99", db = b.due || "9999-99-99";
      if (da !== db) return da < db ? -dir : dir;
      return String(a.title).localeCompare(String(b.title));
    });
  }
  function groups(list, doneView) {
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
  function renderPage(el, ctx) {
    const h = ctx.h;
    if (!isTeam(ctx) && !canSee(ctx)) return needPerson(el, ctx);
    if (!el.querySelector(".tk-page")) el.replaceChildren(h("div", { class: "tk-page" }, h("p", { class: "tk-hint", text: isTeam(ctx) ? "Loading the tasks…" : "Loading your tasks…" })));
    el._tkCtx = ctx; el._tkCode = ctx.code; st.el = el;
    // the host redraws its pages often: draw at once from what we already have for this link, then quietly refresh
    const key = ctx.code + "|" + (isTeam(ctx) ? "t" : "c"), have = st.key === key && (isTeam(ctx) ? st.team : st.tasks);
    const before = have ? JSON.stringify(isTeam(ctx) ? st.team : [st.tasks, st.people]) : null;
    if (have) draw(el, ctx);
    reload(ctx).then(() => {
      st.key = key;
      const after = JSON.stringify(isTeam(ctx) ? st.team : [st.tasks, st.people]);
      const typing = el.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (!have || (after !== before && !typing)) draw(el, ctx);
    }, (e) => {
      const off = e.code === "not_allowed" && !isTeam(ctx);
      el.replaceChildren(h("div", { class: "tk-page" }, h("div", { class: "tk-box tk-gate" },
        h("p", { class: "tk-gatep", text: off ? "This link no longer opens your tasks. Lost it? Ask M7Alpha." : isTeam(ctx) ? "The tasks didn't load: " + (e.message || e) : "Your tasks didn't load. Please check your connection and try again." }),
        off ? null : btn(ctx, "Try again", "tk-primary", () => renderPage(el, ctx)))));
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
    const h = ctx.h, team = isTeam(ctx), name = clientName(ctx), all = rows(ctx);
    st.filter = pickFilter(ctx, all);
    if (st.mine == null) st.mine = sget("mine", true);
    const base = mineOn(ctx) ? all.filter(isMine) : all;
    const defs = filterDefs(ctx);
    const late = all.filter((r) => !r.done && r.due && dayDiff(r.due) < 0).length;
    const openN = all.filter((r) => !r.done).length;

    // the head
    const lede = team
      ? `${openN} open for ${name}${late ? `, ${late} late` : ""}. ${name} sees every task except internal ones, and never our notes.`
      : `${openN} open for ${name}${late ? `, ${late} late` : ""}. Add a task for us, or for someone on your side.`;
    const head = h("div", { class: "tk-head" }, h("div", {}, h("h1", { class: "tk-h1", text: "Tasks" }), h("p", { class: "tk-lede", text: lede })));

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
    const tools = h("div", { class: "tk-tools" }, mineSw, q, who, h("label", { class: "tk-check" }, lateBox, " Late only"));

    // quick add
    const add = quickAdd(el, ctx);
    const body = h("div", { class: "tk-body" });
    const drawBody = () => body.replaceChildren(...tableFor(el, ctx, visible(ctx, all)));
    drawBody();

    const extra = [];
    if (team) extra.push(peopleBox(ctx), eventsBox(ctx, name));
    if (team && el.classList.contains("tk-teamhost")) extra.push(h("button", { type: "button", class: "tk-link", text: "Older jobs list (sections, time taken)", onclick: showOldJobs }));
    if (!team && st.plus && ctx.token && st.emailsOff != null) {
      extra.push(h("p", { class: "tk-small tk-mailpref" }, st.emailsOff ? "Task emails are off for you. " : "We email you the day before a task is due, and a short list on Mondays. ",
        h("button", { type: "button", class: "tk-link", text: st.emailsOff ? "Turn them back on" : "Stop task emails", onclick: async () => {
          try { await call(ctx, "studio_task_emails", { p_token: ctx.token, p_client_code: ctx.code, p_off: !st.emailsOff }); st.emailsOff = !st.emailsOff;
                say(ctx, st.emailsOff ? "Done. No more task emails." : "Task emails are back on."); draw(el, ctx); } catch (e) { sorry(ctx, e); } } })));
    }
    const page = h("div", { class: "tk-page" + (team ? " tk-teamside" : "") }, head, add, h("div", { class: "tk-bar" }, fbar, tools), body, ...extra.filter(Boolean));
    el.replaceChildren(page);
    if (st.focus) {
      const id = st.focus; st.focus = null;
      requestAnimationFrame(() => { const row = el.querySelector(`[data-task="${id}"]`); if (row) { row.scrollIntoView({ block: "center" }); row.classList.add("tk-flash"); setTimeout(() => row.classList.remove("tk-flash"), 1600); } });
    }
  }

  // ---------- the table ----------
  function tableFor(el, ctx, list) {
    const h = ctx.h, doneView = st.filter === "done";
    if (!list.length) {
      const empty = st.q || st.who || st.lateOnly ? "No task matches. Try clearing the search."
        : st.filter === "yours" ? "Nothing waits on you right now." : st.filter === "client" ? "Nothing waits on the client right now."
        : st.filter === "ours" ? "Nothing open with M7Alpha right now." : st.filter === "internal" ? "No internal tasks open."
        : st.filter === "done" ? "Nothing done yet." : "No open tasks.";
      return [h("div", { class: "tk-list" }, h("p", { class: "tk-empty", text: empty }))];
    }
    const sortBtn = (by, label) => h("button", { type: "button", class: "tk-sortb", "aria-pressed": String(st.sort.by === by),
      "aria-label": `Sort by ${label.toLowerCase()}`, onclick: () => { st.sort = { by, dir: st.sort.by === by ? -st.sort.dir : 1 }; draw(el, ctx); } },
      label, h("span", { class: "tk-si", html: SORTI }));
    const headRow = h("div", { class: "tk-thead", role: "row" },
      h("span", { class: "tk-c-tick", role: "columnheader" }, h("span", { class: "tk-sr", text: "Done" })),
      h("span", { class: "tk-c-task", role: "columnheader", text: "Task" }),
      h("span", { class: "tk-c-who", role: "columnheader" }, sortBtn("who", "Who")),
      h("span", { class: "tk-c-due", role: "columnheader" }, sortBtn("due", "Due")),
      h("span", { class: "tk-c-st", role: "columnheader", text: "Status" }));
    const out = [];
    groups(list, doneView).forEach(([title, rs]) => {
      if (!rs.length) return;
      out.push(h("section", { class: "tk-sec", "data-group": title },
        h("div", { class: "tk-sechead" }, h("h2", { text: title }), h("span", { class: "tk-n", text: String(rs.length) })),
        h("div", { class: "tk-list tk-table", role: "table" }, headRow.cloneNode(true), ...rs.map((r) => rowFor(r, el, ctx)))));
    });
    // the cloned heads lose their listeners: wire the sort buttons again
    out.forEach((s) => s.querySelectorAll(".tk-sortb").forEach((b) => {
      const by = /who/i.test(b.textContent) ? "who" : "due";
      b.onclick = () => { st.sort = { by, dir: st.sort.by === by ? -st.sort.dir : 1 }; draw(el, ctx); };
    }));
    return out;
  }
  function secondLine(r, ctx) {
    const h = ctx.h, bits = [];
    if (r.link) bits.push(h("button", { type: "button", class: "tk-go", onclick: (e) => { e.stopPropagation(); openLink(r, ctx); } },
      r.link.kind === "document" ? "Opens the document" : "Opens Content", h("span", { "aria-hidden": "true", text: " ›" })));
    else if (r.notes) bits.push(h("span", { class: "tk-what", text: r.notes.split(/\n/)[0].slice(0, 90) + (r.notes.length > 90 ? "…" : "") }));
    const n = (r.comments || []).filter((c) => isTeam(ctx) || !c.internal).length;
    if (n) bits.push(h("span", { class: "tk-c", text: n + (n === 1 ? " comment" : " comments") }));
    if (r.repeat) bits.push(h("span", { class: "tk-c", text: REPEAT[r.repeat] || "" }));
    if (isTeam(ctx)) {
      if (r.internal) bits.push(h("span", { class: "tk-tag ours", text: "Internal" }));
      if (r.asked) bits.push(h("span", { class: "tk-tag asked", text: "On their Review page" }));
      if (r.since) { const d = Math.max(0, -dayDiff(String(r.since).slice(0, 10))); bits.push(h("span", { class: "tk-tag wait", text: d ? `Waiting on the client for ${days(d)}` : "Given to the client today" })); }
      if (r.raw.added_via === "shared" || r.raw.added_by_person) bits.push(h("span", { class: "tk-small", text: "added by " + r.addedBy + (r.raw.added_via === "shared" ? " (shared link)" : "") }));
    } else if (r.asked) bits.push(h("span", { class: "tk-tag", text: "On your Review page" }));
    if (!bits.length) bits.push(h("span", { class: "tk-what tk-muted", text: r.done ? "Done" + (r.doneAt ? " " + dueText(String(r.doneAt).slice(0, 10)).toLowerCase() : "") : "Open it to comment" }));
    return h("span", { class: "tk-meta" }, ...bits);
  }
  function rowFor(r, el, ctx) {
    const h = ctx.h, team = isTeam(ctx), isOpen = st.open.has(r.id);
    const [stText, stCls] = status(r);
    const tick = r.canTick
      ? h("button", { type: "button", class: "tk-tick" + (r.done ? " on" : ""), html: TICK, "aria-label": r.done ? "Mark as not done" : "Mark as done", title: r.done ? "Mark as not done" : "Mark as done",
          onclick: () => setDone(r, !r.done, el, ctx) })
      : h("span", { class: "tk-tick tk-ours" + (r.done ? " on" : ""), html: TICK, title: r.done ? "Done" : "M7Alpha ticks this one" });
    const name = h("button", { type: "button", class: "tk-name", "aria-expanded": String(isOpen), onclick: () => { isOpen ? st.open.delete(r.id) : st.open.add(r.id); draw(el, ctx); } },
      h("span", { class: "tk-t", text: r.title }));
    const row = h("div", { class: "tk-task" + (r.done ? " done" : "") + (isOpen ? " open" : "") + (r.internal ? " tk-int" : ""), "data-task": r.id, role: "row" },
      h("div", { class: "tk-line" },
        h("span", { class: "tk-c-tick", role: "cell" }, tick),
        h("span", { class: "tk-c-task", role: "cell" }, name, secondLine(r, ctx)),
        h("span", { class: "tk-c-who", role: "cell" }, whoCell(r, el, ctx)),
        h("span", { class: "tk-c-due", role: "cell" }, dueCell(r, el, ctx)),
        h("span", { class: "tk-c-st", role: "cell" }, h("span", { class: "tk-st tk-st-" + stCls, text: stText }))));
    if (isOpen) row.append(team ? teamDetail(r, el, ctx) : clientDetail(r, el, ctx));
    return row;
  }

  // the Who cell: a name, or "Nobody yet"; tap to change (when allowed)
  function whoCell(r, el, ctx) {
    const h = ctx.h, team = isTeam(ctx), editable = !r.done && (team || r.canEdit);
    const label = r.who ? h("span", { class: "tk-who" }, h("i", { class: "tk-av" + (r.forClient ? " cl" : ""), text: initials(r.whoName || r.who) }), h("span", { class: "tk-wn", text: r.who }))
      : h("span", { class: "tk-who tk-muted", text: "Nobody yet" });
    if (!editable) return label;
    if (st.editing === r.id + ":who") {
      const people = team ? ((st.team && st.team.people) || []) : st.people;
      const sel = h("select", { class: "tk-input tk-sm", "aria-label": "Who is it for?" },
        h("option", { value: "", text: "Nobody yet" }),
        team ? h("optgroup", { label: "M7Alpha" }, TEAM_NAMES.map((n) => h("option", { value: n, text: n, selected: !r.forClient && r.whoName === n })))
             : h("option", { value: "m7alpha", text: "M7Alpha", selected: !r.forClient && r.whoName === "M7Alpha" }),
        people.length ? h("optgroup", { label: clientName(ctx) + (team && r.internal ? " (not for an internal task)" : "") },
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
  // the Due cell: a date, or "Add a date"; tap to type one ("friday", "5 dec")
  function dueCell(r, el, ctx) {
    const h = ctx.h, team = isTeam(ctx), editable = !r.done && (team || r.canEdit);
    const late = r.due && !r.done && dayDiff(r.due) < 0;
    const label = r.due ? h("span", { class: "tk-due" + (late ? " late" : ""), text: dueText(r.due) }) : h("span", { class: "tk-due tk-muted", text: editable ? "Add a date" : "No date" });
    if (!editable) return label;
    if (st.editing === r.id + ":due") {
      const inp = h("input", { type: "text", class: "tk-input tk-sm tk-datein", placeholder: "friday, 5 dec…", "aria-label": "Due date, in words or numbers", value: r.due ? dueText(r.due) : "" });
      const hint = h("span", { class: "tk-datehint", "aria-live": "polite" });
      const show = () => { const d = parseDay(inp.value); hint.textContent = inp.value.trim() ? (d ? "→ " + new Date(d + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "Try “friday” or “5 dec”") : "Empty = no date"; };
      let closed = false;
      const finish = (save) => {
        if (closed) return; closed = true; st.editing = null;
        if (!save) return draw(el, ctx);
        const v = inp.value.trim();
        if (!v) return r.due ? saveField(r, { due_on: "" }, el, ctx) : draw(el, ctx);
        if (r.due && v === dueText(r.due)) return draw(el, ctx);
        const d = parseDay(v);
        if (!d) { say(ctx, "I didn't understand that date. Try “friday”, “tomorrow” or “5 dec”."); return draw(el, ctx); }
        saveField(r, { due_on: d }, el, ctx);
      };
      inp.addEventListener("input", show);
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); finish(true); } if (e.key === "Escape") finish(false); });
      inp.addEventListener("blur", () => finish(true));
      requestAnimationFrame(() => { inp.focus(); inp.select(); show(); });
      return h("span", { class: "tk-dateedit" }, inp, hint);
    }
    return h("button", { type: "button", class: "tk-cellb", "aria-label": (r.due ? "Due " + dueText(r.due) : "No date") + ". Change the date", onclick: () => { st.editing = r.id + ":due"; draw(el, ctx); } }, label);
  }
  async function saveField(r, patch, el, ctx) {
    try {
      if (isTeam(ctx)) {
        const res = await call(ctx, "studio_task_team_save", { p_client_code: ctx.code, p_id: r.id, p_patch: patch });
        if (res && res.task) Object.assign(r.raw, res.task);
        await loadTeam(ctx);
      } else {
        if (!st.plus) { say(ctx, "Please ask M7Alpha to change this one."); return draw(el, ctx); }
        const res = await write(ctx, "studio_task_set", { p_job: r.id, p_patch: patch });
        const i = st.tasks.findIndex((t) => t.id === r.id); if (i >= 0 && res.task) st.tasks[i] = res.task;
      }
      draw(el, ctx);
    } catch (e) {
      if (e.code === "internal_for_client") say(ctx, "An internal task can't be for someone on the client's side. Untick Internal first, or pick one of us.");
      else if (isTeam(ctx)) say(ctx, "That didn't save: " + (e.message || e));
      else sorry(ctx, e);
      draw(el, ctx);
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
      e.preventDefault();
      const title = inp.value.trim(); inp.disabled = true;
      try {
        if (team) {
          const r = await call(ctx, "studio_task_team_save", { p_client_code: ctx.code, p_id: null, p_patch: { title, client_sees: !st.internalNew } });
          await loadTeam(ctx);
          if (r && r.task && st.filter === "client") st.filter = st.internalNew ? "internal" : "ours";
          say(ctx, st.internalNew ? "Added, internal: only M7Alpha sees it." : "Added. Set the date and who it is for on its row.");
        } else {
          // for whom: "With M7Alpha" adds for us; "Waiting on you" adds for you (personal link); else nobody yet
          const forWho = st.filter === "ours" ? "m7alpha" : st.filter === "yours" && ctx.token && ctx.person ? (st.people.find((p) => p.me)?.id || "") : "";
          const r = await write(ctx, "studio_task_add", { p_title: title, p_notes: null, p_for: forWho, p_due: null });
          if (!r.again) st.tasks.push(r.task);
          if (r.task && !filterDefs(ctx).find((f) => f[0] === st.filter)[2](normClient(r.task, ctx))) st.filter = "open";
          say(ctx, st.plus ? "Added. M7Alpha can see it now. Set the date on its row." : "Added. M7Alpha can see it now.");
        }
        st.adding = false; draw(el, ctx);
        el.querySelector(".tk-qadd")?.focus();
      } catch (err) { inp.disabled = false; if (team) say(ctx, "That task didn't save: " + (err.message || err)); else sorry(ctx, err); }
    });
    const more = !team ? h("button", { type: "button", class: "tk-link", text: st.adding ? "Hide details" : "Add with details", onclick: () => { st.adding = !st.adding; draw(el, ctx); } }) : null;
    return h("div", { class: "tk-box tk-tadd" }, h("div", { class: "tk-addrow" }, inp, internal ? h("label", { class: "tk-check tk-intbox" }, internal, " Internal: only M7Alpha sees this") : more),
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
    try {
      if (isTeam(ctx)) { await call(ctx, "studio_task_team_save", { p_client_code: ctx.code, p_id: r.id, p_patch: { done } }); await loadTeam(ctx); }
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

  // ---------- an opened task ----------
  function filesBox(r, ctx) {
    const h = ctx.h, box = h("div", { class: "tk-files" });
    const paint = (list) => box.replaceChildren(...(list && list.length ? [h("b", { text: "Files" }), h("ul", {}, list.map((f) => h("li", { text: f.file_name + (f.name ? " · from " + f.name : "") })))] : []));
    if (st.files.has(r.id)) paint(st.files.get(r.id));
    Promise.resolve().then(() => ctx.rpc("get_uploads", { p_token: isTeam(ctx) ? null : (ctx.token || null), p_client_code: ctx.code, p_job: r.id }))
      .then((d) => { if (d && !d.error) { st.files.set(r.id, d.uploads || []); paint(d.uploads || []); } }).catch(() => {});
    return box;
  }
  function attachBtn(r, ctx) {
    try { if (!isTeam(ctx) && window.M7Docs && typeof window.M7Docs.dropButton === "function") return window.M7Docs.dropButton(ctx, { jobId: r.id }); } catch (e) {}
    return null;
  }
  function repeatSelect(r, el, ctx) {
    const h = ctx.h;
    const sel = h("select", { class: "tk-input tk-sm", "aria-label": "Repeat" }, Object.entries(REPEAT).map(([v, l]) => h("option", { value: v, text: l, selected: (r.repeat || "") === v })));
    sel.addEventListener("change", () => saveField(r, { repeat_every: sel.value }, el, ctx));
    return h("label", { class: "tk-lab tk-inline" }, "Repeat", sel);
  }
  function commentsList(r, ctx, team) {
    const h = ctx.h;
    return h("div", { class: "tk-cs" }, (r.comments || []).filter((c) => team || !c.internal).map((c) => h("div", { class: "tk-cm" + (c.internal ? " int" : "") },
      h("i", { class: "tk-av" + (TEAM_NAMES.includes(c.author) ? "" : " cl"), text: initials(c.author) }),
      h("div", {}, h("div", { class: "tk-cmh" }, h("b", { text: c.author }), h("small", { text: when(c.created_at) }),
        c.internal ? h("span", { class: "tk-tag ours", text: "Team only" }) : null, team && c.via === "shared" ? h("span", { class: "tk-small", text: "shared link" }) : null),
        h("p", { text: c.body })))));
  }
  function clientDetail(r, el, ctx) {
    const h = ctx.h;
    const ta = h("textarea", { class: "tk-input", rows: "3", placeholder: "Write a comment for M7Alpha", "aria-label": "Write a comment", maxlength: "5000" });
    ta.value = sget("draft:" + r.id, "") || "";
    ta.addEventListener("input", () => sset("draft:" + r.id, ta.value || null));
    const send = btn(ctx, "Send", "tk-primary", async () => {
      const body = ta.value.trim(); if (!body) { ta.focus(); return; }
      send.disabled = true;
      try {
        const res = await write(ctx, "studio_task_comment", { p_job: r.id, p_body: body });
        (r.raw.comments ||= []).push(res.comment); sset("draft:" + r.id, null); say(ctx, "Sent. M7Alpha has your comment."); draw(el, ctx);
      } catch (e) { send.disabled = false; sorry(ctx, e); }
    });
    return h("div", { class: "tk-detail" },
      r.notes ? h("p", { class: "tk-notes", text: r.notes }) : null,
      r.link ? h("div", { class: "tk-row" }, btn(ctx, r.link.kind === "document" ? "Open the document" : "Open it on Content", "", () => openLink(r, ctx))) : null,
      h("p", { class: "tk-small", text: "Added by " + (r.addedBy || "M7Alpha") + " · " + when(r.createdAt) + (r.doneAt ? " · done " + when(r.doneAt) : "") }),
      r.canEdit && !r.done ? h("div", { class: "tk-row" }, repeatSelect(r, el, ctx)) : (r.repeat ? h("p", { class: "tk-small", text: REPEAT[r.repeat] }) : null),
      filesBox(r, ctx),
      commentsList(r, ctx, false),
      ta, h("div", { class: "tk-row" }, send, attachBtn(r, ctx), h("span", { class: "tk-sp" }),
        r.canTick ? btn(ctx, r.done ? "Mark as not done" : "Done", "", () => setDone(r, !r.done, el, ctx)) : null));
  }
  function teamDetail(r, el, ctx) {
    const h = ctx.h, d = st.team || {}, name = clientName(ctx), t = r.raw;
    const save = (patch, ok) => saveField(r, patch, el, ctx).then(() => { if (ok) say(ctx, ok); });
    let askBtn = null;
    if (!r.done && !r.internal && t.for_person) {
      askBtn = t.ask_client_at
        ? btn(ctx, "Take off their Review page", "", async () => {
            if (!(await ctx.confirm(`Take “${r.title}” off ${name}'s Review page? It stays on their Tasks page.`, "Take it off"))) return;
            try { await call(ctx, "studio_task_unask", { p_id: r.id }); await loadTeam(ctx); draw(el, ctx); } catch (e) { say(ctx, "That didn't save: " + e.message); }
          })
        : btn(ctx, "Put on their Review page", "tk-primary", async () => {
            const by = r.due ? " Answer by " + dueText(r.due) + "." : "";
            if (!(await ctx.confirm(`${name} will see this. Put “${r.title}” on their Review page as a card for ${r.whoName}?${by}`, "Put it on"))) return;
            try { await call(ctx, "ask_client", { p_kind: "task", p_id: r.id, p_answer_by: r.due || null }); await loadTeam(ctx); draw(el, ctx);
                  say(ctx, `On ${name}'s Review page now. Their session will give you a reminder to send.`); }
            catch (e) { say(ctx, "That didn't save: " + e.message); }
          });
    }
    const notes = h("textarea", { class: "tk-input", rows: "2", placeholder: "Description, as the client will read it", "aria-label": "Description" }); notes.value = t.notes || "";
    notes.addEventListener("change", () => save({ notes: notes.value }, "Saved"));
    const tnote = h("textarea", { class: "tk-input", rows: "2", placeholder: "Our own notes, never shown to the client", "aria-label": "Team note" }); tnote.value = t.team_note || "";
    tnote.addEventListener("change", () => save({ team_note: tnote.value }, "Saved"));
    const internal = h("input", { type: "checkbox", checked: r.internal });
    internal.addEventListener("change", () => {
      if (internal.checked && t.for_person) { internal.checked = false; say(ctx, "This task is for someone on the client's side. Pick one of us first, then make it internal."); return; }
      save({ client_sees: !internal.checked }, internal.checked ? "Internal now: only M7Alpha sees it." : `${name} can see it now.`);
    });
    const cbox = h("textarea", { class: "tk-input", rows: "2", placeholder: "Write a comment", "aria-label": "Write a comment", maxlength: "5000" });
    const teamOnly = h("input", { type: "checkbox", checked: r.internal });
    const send = btn(ctx, "Comment", "tk-primary", async () => {
      if (!cbox.value.trim()) { cbox.focus(); return; }
      try { await call(ctx, "studio_task_team_comment", { p_id: r.id, p_body: cbox.value.trim(), p_internal: teamOnly.checked || r.internal }); await loadTeam(ctx); draw(el, ctx); }
      catch (e) { say(ctx, "That comment didn't save: " + e.message); }
    });
    return h("div", { class: "tk-detail" },
      askBtn ? h("div", { class: "tk-row" }, askBtn) : (!r.done && !r.internal && !t.for_person ? h("p", { class: "tk-hint", text: `To put it on ${name}'s Review page, pick one of their people under Who.` }) : null),
      h("label", { class: "tk-check tk-intline" }, internal, " Internal: only M7Alpha sees this"),
      h("label", { class: "tk-lab" }, "Description", notes),
      st.plus ? h("div", { class: "tk-row" }, repeatSelect(r, el, ctx), linkPicker(r, el, ctx)) : null,
      r.link ? h("div", { class: "tk-row" }, btn(ctx, r.link.kind === "document" ? "Open the document" : "Open it on Content", "", () => openLink(r, ctx))) : null,
      h("div", { class: "tk-ourbox" }, h("label", { class: "tk-lab" }, "Our notes (never shown to the client)", tnote)),
      filesBox(r, ctx),
      commentsList(r, ctx, true),
      cbox, h("div", { class: "tk-row" }, send, r.internal ? h("span", { class: "tk-small", text: "Comments on an internal task are team only." }) : h("label", { class: "tk-check" }, teamOnly, " Team only")));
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
      saveField(r, patch, el, ctx).then(() => say(ctx, v ? "Linked. It ticks itself when the client answers." : "Link taken off."));
    });
    return h("label", { class: "tk-lab tk-inline" }, "About", sel);
  }
  // opening what a task points at
  async function openLink(r, ctx) {
    const l = r.link; if (!l) return;
    const R4 = window.R4;
    try {
      if (l.kind === "item") { if (R4 && typeof R4.go === "function") return R4.go("content", { open: l.id }); return ctx.open("review"); }
      if (l.kind === "batch") {
        let row = null; try { row = (window.R4D && R4D.rows ? R4D.rows() : []).find((x) => x.title === l.key || x.key === l.key); } catch (e) {}
        if (R4 && typeof R4.go === "function") return R4.go("content", row ? { row: row.key } : {});
        return ctx.open("review");
      }
      if (l.kind === "document") {
        let doc = null;
        try {
          const d = isTeam(ctx) ? await ctx.rpc("get_documents_team", { p_client_code: ctx.code }) : await ctx.rpc("get_documents", { p_token: ctx.token || null, p_client_code: ctx.code });
          doc = ((d && d.documents) || []).find((x) => x.id === l.id) || null;
        } catch (e) {}
        if (doc && window.M7Docs && typeof M7Docs.openReader === "function") return M7Docs.openReader(doc, ctx);
        if (R4 && typeof R4.go === "function") return R4.go("docs");
        return ctx.open("docs");
      }
    } catch (e) { say(ctx, "That didn't open. Please try again."); }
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
      ? call(ctx, "studio_tasks_team", { p_client_code: ctx.code }).then((r) => (r.tasks || []).map(normTeam))
      : call(ctx, "studio_tasks", { p_token: ctx.token || null, p_client_code: ctx.code }).then((r) => (r.tasks || []).map((t) => normClient(t, ctx))));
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
    }, () => ({ late: [], soon: [], withUs: [], waitingOnClient: [] }));
  }
  // The number on the menu: a client sees the open tasks waiting on them; our team view, the open tasks with us
  function menuCount(ctx) {
    ctx = ctx || hostCtx();
    if (!ctx || !ctx.code) return Promise.resolve(0);
    const team = isTeam(ctx);
    return readFor(ctx).then((list) => list.filter((r) => !r.done && (team ? !r.forClient : r.forClient)).length, () => 0);
  }
  function openTask(id) {
    st.focus = id; st.open.add(id);
    const ctx = hostCtx();
    if (st.el && st.el.isConnected && st.el.querySelector(".tk-page") && st.el._tkCtx) { renderPage(st.el, st.el._tkCtx); return; }   // Tasks already showing
    try { if (window.R4 && typeof window.R4.go === "function") { window.R4.go("tasks"); return; } } catch (e) {}
    try { if (ctx) ctx.open("tasks"); } catch (e) {}
  }
  function setFilter(name) { st.filter = name === "ours" || name === "yours" || name === "open" || name === "done" || name === "client" || name === "internal" ? name : null; }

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
    }, () => {});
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

  // ---------- the registration ----------
  window.M7Tasks = {
    needPerson,                   // the one line for the shared link, with "I lost my link": other panels may reuse it
    answerBy: (d, ctx) => answerBy(ctx || {}, d),
    summary, openTask, menuCount, setFilter, parseDay,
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
