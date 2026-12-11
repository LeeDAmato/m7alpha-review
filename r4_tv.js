/* [PART R4-tv, 26 Nov 2026] Release 4 for OUR OWN view too (the M7Alpha view, team signed in, laptop 901 px and wider).
   Lee, 26 Nov 2026: "I wanted the changes that we made to apply both to the m7alpha view and the client view (changes to
   dashboard, changing review to 'content' page, removing 'all work' etc etc)".
   Loads after the other Release 4 files and BEFORE r4_team.js (which must stay last). Phones, the client's own view and
   our Client view are untouched: everything here runs only while teamOn() is true.
   - The switch: R4D.on() also says yes for our M7Alpha view (wrapped here, r4_data.js is not edited).
   - The menu (r4_shell.js draws it; this adds to it): Sessions | Client Studio, the client box with its switch and the
     M7Alpha view | Client view toggle (the shell's), Home, Content, Calendar, then Reports, Tasks, Leads, Brand, Documents
     where this client has them, then a small "Team" group: Copy client link, Ask a question.
     "Internal review" and "All work" are gone as menu items: Content replaces both.
   - Home: "Next for you" leads with what waits for Lee (Internal review), then what the client answered.
   - Content: every piece at every stage, a stage line (Internal review first and chosen), our checks hidden unless asked,
     the team's grown tile on hover (r4_team.js: it finds the tiles by #work .wt[data-id]).
   - The opened piece: Release 4's card (the r4c- look) with the team's tools. Every save is the page's own Release 3
     function: workRun ("move" | "skip" | "ok" | "pull" | "comment"); Pin, Edit caption and Edited in Figma save here, in
     the card, with Release 3's own submit_feedback note (see teamNote). No tool opens Release 3's card any more (Lee,
     26 Nov 2026); Draw, Fix caption and Team only are gone from our view.
   - Review links (?c=<code>&wall=<ids>, which the board's ?review=<code>&ids=… becomes): Content with exactly those
     pieces, the first one open in the card.
   window.R4TV = { on(), go(key), content(opts), open(id, opts), close(), state() } (for checks). */
(function () {
  "use strict";
  if (window.R4TV || !window.R4D || !window.R4) return;
  const WIDE = matchMedia("(min-width: 901px)");
  const teamOn = () => { try { return WIDE.matches && !!S.data && typeof teamCard === "function" && teamCard() && !TEAM.client; } catch (e) { return false; } };
  const E = (...a) => h(...a);
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const toDate = (s) => new Date(String(s).slice(0, 10) + "T12:00:00");
  const dayLabel = (s) => { if (!s) return ""; const d = toDate(s); return isNaN(d) ? String(s) : `${WD[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; };
  const shortDay = (s) => { if (!s) return ""; const d = toDate(s); return isNaN(d) ? String(s) : `${d.getDate()} ${MON[d.getMonth()]}`; };
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  // no word alone on the last line: the last two words are joined with a no-break space (a day and its month too)
  const NB = " ";
  const nw = (s) => { s = String(s || "").trim().replace(/(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/g, "$1" + NB + "$2"); const i = s.lastIndexOf(" "); return i > 0 && s.split(" ").length > 2 ? s.slice(0, i) + NB + s.slice(i + 1) : s; };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const cname = () => { try { return S.data.client.name || "the client"; } catch (e) { return "the client"; } };
  const short = (t) => { try { return (window.R4P && R4P.shortTitle(t)) || String(t || ""); } catch (e) { return String(t || ""); } };

  // ---------- the stages (Lee's six, in his order) ----------
  const ORDER = ["internal", "client", "wip", "approved", "scheduled", "published"];
  const LABEL = { internal: "Internal review", client: "Client review", wip: "Work in progress", approved: "Approved", scheduled: "Scheduled", published: "Published", dropped: "Dropped" };
  const CHIP = { internal: "wait", client: "rev", wip: "plan", approved: "pub", scheduled: "sch", published: "pub", dropped: "plan" };
  const six = (i) => { try { return sixOf(i); } catch (e) { return "internal"; } };
  const loaded = () => { try { return W.code === S.code && Array.isArray(W.items); } catch (e) { return false; } };
  // [26 Nov 2026] Lee: "why arent all the cards not just in the content page". Every card is on Content, at its stage; our
  // own checks are just a type ("Our checks", last in the type row). And only real checks count as checks: the page's own
  // isCheck counted every team card with no kind (old cards carry none), which hid real artwork (329 pieces across all
  // clients, e.g. "20 Comino in January: variants"). Here a card is a check when its kind is "proof", or it has no kind
  // and its title says it is one.
  const CHECK_WORDS = /\b(check|checks|test|tests|proof|screens?|screenshots?|QA|verification|before and after|measure|contrast|layout)\b/i;
  const chk = (i) => !!i && (i.kind === "proof" || (!i.kind && CHECK_WORDS.test(String(i.title || ""))));
  // [27 Nov 2026] Lee: "remove the option for a card to be 'team only'. cards are automatically team only prior to sending for
  // client review". Every real piece (not one of our checks or proofs) can now be moved to client review or approved
  // without the client, even if it was uploaded as team-only; moving or approving such a piece first makes it a client
  // piece (set_item_audience), so it reaches the client's page. Our checks keep the single Approve.
  try {
    const STAGES = ["needs_lee", "lee_approved"];
    // a piece approved while it was team-only (TME Gozo collage, 27 Nov) can still be moved to client review
    WACT.move.can = (i) => !chk(i) && (STAGES.includes(i.stage) || ((i.audience === "team" || i.__wasTeam) && i.stage === "approved"));
    WACT.skip.can = (i) => !chk(i) && STAGES.includes(i.stage);
    WACT.ok.can = (i) => chk(i) && i.audience === "team" && ["needs_lee", "with_team"].includes(i.stage);
    const baseRun = workRun;
    workRun = async function (kind, pieces, opt) {
      if ((kind === "move" || kind === "skip") && Array.isArray(pieces)) {
        for (const p of pieces) {
          if (p && p.audience === "team" && !chk(p)) {
            // [30 Nov 2026] sent with the editor's sign-in (TEAM.sb). The page's plain rpc() only carries the sign-in inside
            // the session board, so here the database answered "not_allowed" and every team-only piece failed to move.
            let r = null; try { const q = await TEAM.sb.rpc("set_item_audience", { p_item: p.id, p_audience: "client" }); r = q && !q.error ? q.data : null; if (!(r && r.ok)) console.warn("set_item_audience", q && q.error, r); } catch (e) { console.warn("set_item_audience", e); }
            if (!(r && r.ok)) { try { showToast(`“${p.title}” didn't save. Please try again.`); hideToastLater(5000); } catch (e) {} return; }
            p.audience = "client"; p.__wasTeam = true;      // workRun reads the piece again; this keeps an approved one movable
          }
        }
      }
      return baseRun(kind, pieces, opt);
    };
  } catch (e) { console.warn("R4-tv team-only", e); }
  // [27 Nov 2026] Lee: "an archive for content cards, hidden unless I toggle archive open, only visible to m7alpha view".
  // items.archived_at (setup_30_archive.sql); the page's own load does not read it, so the archived ids are read here.
  // An archived piece leaves every count and row of our view; the "Archive" stage chip shows them. The client's page is
  // not affected.
  const ARCH = { ids: null, cid: null, busy: false };
  const isArch = (i) => !!(i && ARCH.ids && ARCH.ids.has(i.id));
  async function loadArch(force) {
    let cid = null; try { cid = W.cid; } catch (e) {}
    if (!cid || ARCH.busy || (!force && ARCH.cid === cid && ARCH.ids)) return;
    ARCH.busy = true;
    try {
      const r = await TEAM.sb.from("items").select("id").eq("client_id", cid).not("archived_at", "is", null);
      ARCH.ids = new Set(((r && r.data) || []).map((x) => x.id)); ARCH.cid = cid;
    } catch (e) { ARCH.ids = ARCH.ids || new Set(); }
    ARCH.busy = false;
    if (TV.page === "content" || TV.page === "home") redraw();
  }
  async function archiveSet(list, on) {
    if (!canAct() || !list.length) return false;
    const ids = list.map((i) => i.id);
    let ok = false;
    try {
      const r = await TEAM.sb.from("items").update({ archived_at: on ? new Date().toISOString() : null }).in("id", ids);
      ok = !(r && r.error);
    } catch (e) {}
    if (!ok) { try { showToast("That didn't save. Please try again."); hideToastLater(5000); } catch (e) {} return false; }
    ARCH.ids = ARCH.ids || new Set();
    ids.forEach((id) => (on ? ARCH.ids.add(id) : ARCH.ids.delete(id)));
    const n = ids.length, what = n === 1 ? `“${list[0].title}”` : `${n} pieces`;
    try {
      showToast(on ? `Archived ${what}. Open Archive to see ${n === 1 ? "it" : "them"} again.` : `Brought back ${what} from the archive.`, "Undo", () => { hideToast(); archiveSet(list, !on); });
      hideToastLater(9000);
    } catch (e) {}
    redraw();
    return true;
  }
  const pool = () => { try { if (ARCH.cid !== W.cid) loadArch(); return W.items.filter((i) => !isArch(i)); } catch (e) { return []; } };
  const byId = (id) => { try { return W.items.find((x) => x.id === id) || (W.dropped || []).find((x) => x.id === id) || null; } catch (e) { return null; } };
  // [1 Dec 2026, review A3] a kind the page's own word list does not know came out as stored ("advert"): every type word
  // starts with a capital, and advert / ad read "Advert"
  const TYPEFIX = { advert: "Advert", ad: "Advert", ads: "Advert", form: "Form", other: "Other" };
  const capType = (t) => { const s = String(t || "").trim(); return TYPEFIX[s.toLowerCase()] || (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ") : s); };
  const typeOfW = (i) => { if (chk(i)) return "Our checks"; try { return capType(tileKind(i.kind, i.group_name, i.media || [], i.title) || workType(i) || "Post"); } catch (e) { return "Post"; } };
  const isArt = (i) => typeOfW(i) === "Article";
  // [merge, 11 Dec 2026, lead's fix b] a booked piece's day is its Malta day (as item_move_day reads it); was the UTC date part
  const maltaDay = (s) => { s = String(s || ""); if (s.length <= 10) return s.slice(0, 10); const d = new Date(s); if (isNaN(d)) return s.slice(0, 10);
    const o = {}; new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Malta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d).forEach((x) => { o[x.type] = x.value; });
    return `${o.year}-${o.month}-${o.day}`; };
  const dateOf = (i) => (i.scheduled_for ? maltaDay(i.scheduled_for) : String(i.post_date || "").slice(0, 10)) || null;
  const PROMO = { organic: "Timeline post", promotional: "Advert", advert: "Advert", ad: "Advert", both: "Timeline post and advert" };

  // [2 Dec 2026] &stage=client (and the other stages) opens Content at that stage: the Internal workspace's links use it
  const URL_STAGE = (() => { const s = new URLSearchParams(location.search).get("stage"); return ["internal", "client", "wip", "approved", "scheduled", "published", "all"].includes(s) ? s : "internal"; })();
  const TV = { page: null, cs: { stage: URL_STAGE, type: null, link: null, ids: null, idsLabel: "" }, card: null, loading: null, started: false, linkDone: false,
    pend: (() => { const p = new URLSearchParams(location.search).get("page"); return p && /^(library|reports|tasks|leads|brand|docs|documents)$/i.test(p) ? p : null; })() };
  function load(force) {
    if (!force && loaded()) return Promise.resolve();
    if (TV.loading) return TV.loading;
    // a read that failed (for example while the team's list of clients is still arriving) is tried again after 1.5 s, never
    // straight away: the pages that wait on it ask again when it ends, and an instant retry would lock the page in a loop
    const wait = TV.failAt ? Math.max(0, 1500 - (Date.now() - TV.failAt)) : 0;
    TV.loading = new Promise((ok) => setTimeout(ok, wait)).then(() => workLoad()).then(() => { TV.failAt = 0; }, (e) => { TV.err = e && e.message; TV.failAt = Date.now(); })
      .finally(() => { TV.loading = null; });
    return TV.loading;
  }

  // ---------- the switch: our M7Alpha view gets Release 4 on a laptop ----------
  const baseOn = R4D.on;
  R4D.on = function () { return baseOn.apply(this, arguments) || teamOn(); };
  // the Calendar (r4_pages.js) reads R4D.pieces(): for us, every dated piece at every stage
  const basePieces = R4D.pieces;
  const SMAP = { internal: "wait", client: "change", wip: "done", approved: "approve", scheduled: "scheduled", published: "published", dropped: "done" };
  function tpiece(i) {
    const s = six(i), t = typeOfW(i);
    let thumb = null; try { thumb = i.thumb ? mediaUrl(i.thumb) : null; } catch (e) {}
    return { id: i.id, it: null, lib: null, panel: null, title: i.title, kind: i.kind || "", kindLabel: t, date: dateOf(i), time: null, platforms: [], campaign: i.campaign || "",
      promo: i.promo || "", promoLabel: PROMO[i.promo] || "", status: SMAP[s], statusLabel: LABEL[s], media: i.media || [], thumb, slides: (i.media || []).length, choice: null,
      waiting: s === "internal", six: s };
  }
  R4D.pieces = function () { if (!teamOn()) return basePieces.apply(this, arguments); return loaded() ? pool().map(tpiece) : []; };
  const baseRowOf = R4D.rowOf;
  R4D.rowOf = function (id) { if (teamOn() && byId(id)) return null; return baseRowOf.apply(this, arguments); };

  // ---------- going between pages ----------
  const R3TAB = { reports: "reports", ads: "ads", website: "website", tasks: "jobs", leads: "leads", brand: "brand", docs: "docs", documents: "docs", dashboard: "dashboard" };
  const TABKEY = { reports: "reports", ads: "ads", website: "website", jobs: "tasks", leads: "leads", brand: "brand", docs: "docs" };
  const isR3Tab = (t) => ["jobs", "docs", "reports", "ads", "website", "leads", "brand", "dashboard"].includes(t);
  function tabTo(tab) {          // one of our Release 3 pages, in the new frame (the page's own setTab: it draws and remembers it)
    try { R4C.isOpen() && R4C.close({ quiet: true }); } catch (e) {}
    R4.page = null;
    try { setTab(tab); } catch (e) { console.warn("R4-tv tab", e); }
  }
  // r3Go is how the shell opens a Release 3 page (the menu, the address, Back): for us, our own page of that name
  const baseR3Go = r3Go;
  r3Go = function (page) {
    if (!teamOn()) return baseR3Go.apply(this, arguments);
    if (wsOn()) return wsShow();          // [2 Dec 2026] the Internal workspace draws its own pages (its Tasks too)
    if (page === "lib" || page === "review") return R4.go("content");
    if (page === "dash") return R4.go("home");
    const tab = R3TAB[page]; if (tab) return tabTo(tab);
    return baseR3Go.apply(this, arguments);
  };
  const baseGo = R4.go;
  R4.go = function (page, opts) {
    if (wsOn() && page !== "calendar") page = "home";          // [2 Dec 2026] Internal has no Content: its pages are drawn by wsRender
    if (teamOn() && (page === "home" || page === "content" || page === "calendar")) {
      try { S.tab = page === "content" ? "work" : "review"; sess.set("m7r-tab", S.tab); S.panel = null; } catch (e) {}
    }
    return baseGo.apply(this, arguments);
  };
  function go(key) {          // the menu and checks: "home" | "content" | "calendar" | "reports" | "tasks" | "leads" | "brand" | "docs"
    if (["home", "content", "calendar"].includes(key)) return R4.go(key);
    R4.go(key === "documents" ? "docs" : key);
  }

  // the page's renderApp: our Release 3 pages (Tasks, Reports, Leads, Brand, Documents) draw in the new frame; the rest
  // is the shell's (Home, Content, Calendar go to R4P.render, wrapped below)
  const baseRA = renderApp;
  renderApp = function () {
    if (!teamOn()) {
      document.body.classList.remove("r4ws");          // [2 Dec 2026] the Internal workspace is ours only (not our Client view, not a phone)
      try { if (S.data) TV.shellRan = true; } catch (e) {}
      if (TV.started) { TV.started = false; closeCard(); document.body.classList.remove("r4tv"); }
      return baseRA.apply(this, arguments);
    }
    if (!TV.started) start();
    document.body.classList.add("r4tv");
    document.body.classList.toggle("r4ws", wsOn());
    wsRemember();
    if (wsOn()) {          // [2 Dec 2026] the Internal workspace: the shell holds Home (or Calendar); wsRender draws the page the address names
      TV.pend = null;
      try { S.tab = "review"; S.panel = null; S.lib = false; if (S.r3page === "reports") S.r3page = "r4"; } catch (e) {}
      if (R4.page !== "home" && R4.page !== "calendar") R4.page = "home";
      return baseRA.apply(this, arguments);
    }
    if (TV.pend) {          // a shared address with &page=tasks…
      const pg = TV.pend.toLowerCase(); TV.pend = null;
      if (!TV.shellRan) return baseRA.apply(this, arguments);      // the shell has not used it yet: it hands it to r3Go (above)
      if (pg === "library") { R4.page = "content"; S.tab = "work"; } else if (R3TAB[pg]) { R4.page = null; S.tab = R3TAB[pg]; }
    }
    if (!R4.page && isR3Tab(S.tab) && S.tab !== "dashboard") {
      document.body.classList.add("r4"); document.body.classList.remove("r4pg");
      try { renderWho(); renderModeToggle(); } catch (e) {}
      try { if (S.tab === "jobs") { S.panel = null; const out = renderJobs(); jobsWords(); return out; } S.panel = S.tab; return renderPanelPage(); }
      catch (e) { console.warn("R4-tv R3 page", e); }
      return;
    }
    try { S.lib = false; if (S.panel) S.panel = null; if (S.r3page === "reports") S.r3page = "r4"; } catch (e) {}
    if (!R4.page) R4.page = S.tab === "work" ? "content" : "home";
    return baseRA.apply(this, arguments);
  };
  // the menu calls our Jobs page "Tasks" (the client's word for the same list): its heading and first button say so too
  let jobsMo = null;
  function jobsWords() {
    const app = document.getElementById("app"); if (!app) return;
    const fix = () => {
      if (!teamOn() || S.tab !== "jobs" || R4.page) { if (jobsMo) { jobsMo.disconnect(); jobsMo = null; } return; }
      app.querySelectorAll("h1").forEach((x) => { if (x.textContent.trim() === "Jobs") x.textContent = "Tasks"; });
      app.querySelectorAll("button").forEach((x) => { if (x.childElementCount === 0 && x.textContent.trim() === "All jobs") x.textContent = "All tasks"; });
    };
    fix();
    if (!jobsMo) { jobsMo = new MutationObserver(fix); jobsMo.observe(app, { childList: true, subtree: true }); }
  }
  function start() {
    TV.started = true;
    load().then(() => {
      try { renderSideNav(); } catch (e) {}
      // a review link (?wall=<ids> or ?wallp=<id>): Content with exactly those pieces, the first one open
      try {
        if (W.wall && !TV.linkDone) {
          TV.linkDone = true;
          let ids = W.items.filter((i) => W.wall.ids.some((k) => i.id.startsWith(k))).map((i) => i.id);
          if (W.wall.p) { const one = W.items.find((i) => i.id.startsWith(W.wall.p)); if (one) ids = W.items.filter((i) => i.round_id === one.round_id).map((i) => i.id); }
          if (ids.length) {
            Object.assign(TV.cs, { link: ids, stage: "link", type: null, ids: null });
            R4.go("content", { replace: true });
            const first = W.wall.p ? (W.items.find((i) => i.id.startsWith(W.wall.p)) || {}).id : ids[0];
            setTimeout(() => open(first || ids[0], { run: ids, row: "From your link" }), 80);
            return;
          }
        }
      } catch (e) { console.warn("R4-tv link", e); }
      redraw();
    });
  }
  function redraw() {
    if (!teamOn()) return;
    const app = document.getElementById("app"); if (!app) return;
    if (R4.page === "home" || R4.page === "content" || R4.page === "calendar") { try { R4P.render(R4.page, app, { keepScroll: true, refresh: true }); } catch (e) { console.warn("R4-tv redraw", e); } }
    if (TV.card) drawCard();
  }

  // ---------- our pages: Home and Content (the Calendar is r4_pages.js's, reading R4D.pieces above) ----------
  const baseRender = R4P.render;
  R4P.render = function (page, el, opts) {
    if (!teamOn()) return baseRender.apply(this, arguments);
    el = el || document.getElementById("app"); if (!el) return;
    if (wsOn()) return wsRender(el, opts || {});          // [2 Dec 2026] the Internal workspace
    TV.page = page;
    if (page !== "content") { try { R4P.vw.setUrlView(null); } catch (e) {} }          // [1 Dec 2026] &view= belongs to Content only
    // the remembered tab follows the page shown, however it was reached (address, menu, Back, a review link, a reload):
    // the team's grown tile (r4_team.js) and the page's own redraws read it
    try { if (page === "content" && S.tab !== "work") { S.tab = "work"; sess.set("m7r-tab", "work"); } else if ((page === "home" || page === "calendar") && S.tab === "work") { S.tab = "review"; sess.set("m7r-tab", "review"); } } catch (e) {}
    if (page !== "content" && SEL.on) selEnd();
    if (page === "calendar") {
      if (!loaded()) { el.replaceChildren(loadingBox("Loading the Calendar…")); load().then(() => { if (TV.page === "calendar") redraw(); }); return; }
      const out = baseRender.apply(this, arguments);
      try { calendarWords(el); } catch (e) {}
      return out;
    }
    if (page !== "home" && page !== "content") return baseRender.apply(this, arguments);
    if (!loaded()) { el.replaceChildren(loadingBox(page === "home" ? "Loading…" : "Loading the work…")); load().then(() => { if (TV.page === page) redraw(); }); return; }
    const keep = el.querySelector(":scope > .r4tv-" + page) ? [window.scrollY, el.scrollTop] : null;
    const root = page === "home" ? homePage() : contentPage(opts || {});
    el.replaceChildren(root); el.__r4p = page;
    const bar = root.querySelector(".r4tv-bar"); if (bar) placeBar(bar);
    if (keep) { window.scrollTo(0, keep[0]); el.scrollTop = keep[1]; }
    else { try { window.scrollTo(0, 0); } catch (e) {} }
  };
  const loadingBox = (t) => E("div", { class: "r4-loading", role: "status" }, E("span", { class: "r4-spin", "aria-hidden": "true" }), E("span", { text: t }));
  function calendarWords(el) {
    const sub = el.querySelector(".r4p-calendar .r4p-sub"); if (sub) sub.textContent = nw("Every piece with a date, at every stage. Only the M7Alpha team sees this view.");
    const lg = el.querySelector(".r4p-legend"); if (!lg) return;
    const dot = (c, t) => E("span", {}, E("i", { class: "r4p-dot r4p-dot-" + c }), t);
    lg.replaceChildren(dot("wait", "Internal review"), dot("chg", "Client review"), dot("plan", "Work in progress"), dot("pub", "Approved or published"), dot("sch", "Scheduled"));
    el.querySelectorAll(".r4p-ev .r4p-chip").forEach((c) => { if (/^waiting$/i.test(c.textContent)) c.textContent = "Internal review"; });
  }

  // which pieces are where
  function counts() { const c = {}; ORDER.forEach((k) => (c[k] = 0)); pool().forEach((i) => { const s = six(i); if (s in c) c[s]++; }); return c; }
  const byDate = (a, b) => String(dateOf(a) || "9999").localeCompare(String(dateOf(b) || "9999")) || String(a.created_at).localeCompare(String(b.created_at));
  function clientAsked() {          // pieces the client asked to change (their own library says so), still with us
    let ids = new Set();
    try { const r = R4D.rows().find((x) => x.key === "r4:changing"); if (r) r.pieces.forEach((p) => ids.add(p.id)); } catch (e) {}
    return pool().filter((i) => ids.has(i.id));
  }
  const clientOk = () => pool().filter((i) => six(i) === "approved" && !i.noclient && i.audience !== "team" && i.stage === "approved");

  function homePage() {
    const c = counts(), internal = pool().filter((i) => six(i) === "internal").sort(byDate), asked = clientAsked(), ok = clientOk();
    const hr = new Date().getHours(), hello = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
    const td = new Date();
    const total = pool().length;
    const line = internal.length ? `${plural(internal.length, "piece waits", "pieces wait")} for you in Internal review. ${total} ${total === 1 ? "piece" : "pieces"} for ${cname()} in all.`
      : `Nothing waits for you in Internal review. ${total} ${total === 1 ? "piece" : "pieces"} for ${cname()} in all.`;
    const top = E("div", { class: "r4p-top" },
      E("div", {}, E("h1", { class: "r4p-h1", text: hello + (TEAM.me ? ", " + TEAM.me : "") }), E("p", { class: "r4p-sub", text: nw(line) })),
      E("span", { class: "r4p-datebox", text: `${WD[td.getDay()]} ${td.getDate()} ${MON[td.getMonth()]}` }));
    const parts = (list) => list.slice(0, 3).map((i) => E("div", {}, E("b", { text: dateOf(i) ? dayLabel(dateOf(i)) : typeOfW(i) }), E("span", { text: short(i.title) || typeOfW(i) })));
    const MANY = { "Photo post": "photo posts", "Photo set": "photo sets", Story: "Stories", Reel: "reels", Article: "articles", Banner: "banners", Form: "forms", Design: "designs", Video: "videos" };
    const typesLine = (list) => { const ts = [...new Set(list.map(typeOfW))]; return ts.length === 1 && MANY[ts[0]] ? (list.length === 1 ? "1 " + ts[0].toLowerCase().replace(/^story$/, "Story") : list.length + " " + MANY[ts[0]]) : plural(list.length, "piece", "pieces"); };
    let hero;
    const heroBox = (ask, details, list, act, label) => E("section", { class: "r4p-hero", "aria-label": "Next for you" },
      E("div", { class: "r4p-herot" }, E("div", { class: "r4p-k", text: "Next for you" }), E("h2", { class: "r4p-ask", text: nw(ask) }), E("div", { class: "r4p-herom", text: details.filter(Boolean).join(" · ") })),
      E("div", { class: "r4p-herobot" }, list.length ? E("div", { class: "r4p-hw" }, ...parts(list)) : E("span", { class: "r4p-hw" }),
        E("button", { type: "button", class: "r4p-go", onclick: act }, label || "Open", E("i", { "aria-hidden": "true" }))));
    if (internal.length) {
      const first = internal.find((i) => dateOf(i));
      hero = heroBox(internal.length === 1 ? "One piece waits for you in Internal review" : `${internal.length} pieces wait for you in Internal review`,
        [typesLine(internal), first ? "first goes out " + dayLabel(dateOf(first)) : "", "move each one to client review, or approve it and skip the client"], internal,
        () => { content({ stage: "internal" }); setTimeout(() => open(internal[0].id, { run: internal.map((i) => i.id), row: "Internal review" }), 60); });
    } else if (asked.length) {
      hero = heroBox(`${cname()} asked for changes on ${plural(asked.length, "piece", "pieces")}`, ["their notes are on each piece"], asked,
        () => { content({ ids: asked.map((i) => i.id), idsLabel: `${cname()} asked for changes`, idsFrom: "From Home" }); setTimeout(() => open(asked[0].id, { run: asked.map((i) => i.id), row: "Changes asked" }), 60); });
    } else {
      hero = E("section", { class: "r4p-hero r4p-calm", "aria-label": "Next for you" },
        E("span", { class: "r4p-tick", "aria-hidden": "true", html: '<svg viewBox="0 0 24 24"><path d="M6 12.5 10.5 17 18.5 7.5"/></svg>' }),
        E("div", { class: "r4p-herot" }, E("div", { class: "r4p-k", text: "Next for you" }), E("h2", { class: "r4p-ask", text: "Nothing waits for you right now." }),
          E("div", { class: "r4p-herom", text: nw("New pieces show up here as soon as they are uploaded.") })));
    }
    const ico = (svg) => E("span", { class: "r4p-ico", "aria-hidden": "true", html: svg });
    const I_GRID = '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>';
    const I_CHAT = '<svg viewBox="0 0 24 24"><path d="M4.5 5.5h15v10h-9l-6 4z"/></svg>';
    const I_TICK = '<svg viewBox="0 0 24 24"><path d="M6 12.5 10.5 17 18.5 7.5"/></svg>';
    const I_CLOCK = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/></svg>';
    const task = (icon, typ, chipCls, chipTxt, name, sub, btn, act) => E("div", { class: "r4p-card r4p-task", onclick: (e) => { if (!e.target.closest("button")) act(); } },
      ico(icon), E("div", { class: "r4p-taskt" }, E("div", { class: "r4p-chips" }, E("span", { class: "r4p-chip r4p-c-type", text: typ }), E("span", { class: "r4p-chip r4p-c-" + chipCls, text: chipTxt })),
        E("b", { text: nw(name) }), E("small", { text: nw(sub) })),
      E("button", { type: "button", class: "r4p-btn", onclick: act, "aria-label": btn + ": " + name }, btn + " ›"));
    const rest = [];
    if (internal.length && asked.length) rest.push(task(I_CHAT, "Client answered", "chg", plural(asked.length, "change asked", "changes asked"), `${cname()} asked for changes on ${plural(asked.length, "piece", "pieces")}`,
      "Their notes are on each piece · opens Content with just these", "Go to Content", () => content({ ids: asked.map((i) => i.id), idsLabel: `${cname()} asked for changes`, idsFrom: "From Home" })));
    if (ok.length) rest.push(task(I_TICK, "Client answered", "pub", plural(ok.length, "approved", "approved"), `${cname()} approved ${plural(ok.length, "piece", "pieces")}`,
      "Ready to schedule · opens Content at Approved", "Go to Content", () => content({ stage: "approved" })));
    if (c.client) rest.push(task(I_CLOCK, "With the client", "rev", plural(c.client, "waiting", "waiting"), `${plural(c.client, "piece is", "pieces are")} with ${cname()}, waiting for their answer`,
      "Opens Content at Client review", "Go to Content", () => content({ stage: "client" })));
    if (c.wip) rest.push(task(I_GRID, "Our work", "plan", plural(c.wip, "in progress", "in progress"), `We're working on ${plural(c.wip, "piece", "pieces")}`,
      "Opens Content at Work in progress", "Go to Content", () => content({ stage: "wip" })));
    // This month: the client's lead figures (as the client's Home shows them), then our own stage count (team only)
    const figs = [];
    try {
      const L = S.data.client.dash_leads, fs = (L && Array.isArray(L.figures)) ? L.figures : [];
      for (const f of fs) { if (/quality/i.test(String(f.key) + " " + String(f.label))) continue; const r = r3Fig(f); if (!r) continue;
        if (f.key === "new_month") figs.push({ o: 0, label: "Leads", big: r.big, small: "New this month" });
        else if (f.key === "cpl" || /cost per lead/i.test(f.label || "")) figs.push({ o: 1, label: "Cost per lead", big: r.big, small: "Opens Reports" }); }
      figs.sort((a, b) => a.o - b.o);
    } catch (e) {}
    const kpis = figs.length ? E("div", {}, E("div", { class: "r4p-sec" }, E("span", { text: "This month" })),
      E("div", { class: "r4p-kpis" + (figs.length === 1 ? " r4p-one" : "") }, ...figs.slice(0, 2).map((f) => E("button", { type: "button", class: "r4p-card r4p-kpi", onclick: () => go("reports"), "aria-label": `${f.label}: ${f.big}. Opens Reports` },
        E("small", { text: f.label }), E("b", { text: f.big }), E("small", { text: f.small }))))) : null;
    const stages = E("div", {}, E("div", { class: "r4p-sec" }, E("span", { text: "Every stage" }), E("em", { text: "Only the team sees this" })),
      E("div", { class: "r4p-card r4tv-stages" }, ...ORDER.map((k) => E("button", { type: "button", class: "r4tv-strow", onclick: () => content({ stage: k }), "aria-label": `${LABEL[k]}: ${c[k]}. Opens Content` },
        E("span", { class: "r4p-chip r4p-c-" + CHIP[k], text: LABEL[k] }), E("b", { text: String(c[k]) }), E("i", { "aria-hidden": "true", text: "›" })))));
    const t0 = iso(new Date());
    const soon = pool().filter((i) => dateOf(i) && dateOf(i) >= t0 && six(i) !== "published").sort(byDate).slice(0, 4);
    const coming = E("div", {}, E("div", { class: "r4p-sec" }, E("span", { text: "Coming up" })),
      soon.length ? E("div", { class: "r4p-card r4p-soon" }, ...soon.map((i) => { const d = toDate(dateOf(i)), s = six(i);
        return E("button", { type: "button", class: "r4p-mini", onclick: () => open(i.id), "aria-label": `${dayLabel(dateOf(i))}: ${short(i.title)}, ${LABEL[s]}` },
          E("span", { class: "r4p-mind" }, E("b", { text: String(d.getDate()) }), E("span", { text: WD[d.getDay()] })),
          E("span", { class: "r4p-mint" }, E("b", { text: short(i.title) || typeOfW(i) }), E("span", { class: "r4p-mins" }, E("span", { text: typeOfW(i) }), E("span", { class: "r4p-chip r4p-c-" + CHIP[s], text: LABEL[s] })))); }))
        : E("div", { class: "r4p-card r4p-soon r4p-none", text: "Nothing planned yet." }),
      E("div", { class: "r4p-right" }, E("button", { type: "button", class: "r4p-btn r4p-sm", onclick: () => go("calendar") }, "Open the Calendar ›")));
    const root = E("div", { class: "r4p r4p-home r4tv-home", "data-page": "home" });
    // [1 Dec 2026] "Tasks for us": what waits on M7Alpha for this client (window.M7Tasks.summary's withUs), late first, at
    // most 5, with a link to Tasks. Nothing shows when there are none or the Tasks part is missing or does not answer.
    const forUs = E("div", { class: "r4p-tkblock", "data-tk": "forus", hidden: true });
    try {
      const T = R4P.tasks, ctx = (() => { try { return PCTX; } catch (e) { return null; } })(), t0d = iso(new Date());
      T.summary(ctx).then((d) => {
        if (!d || !forUs.isConnected) return;
        const us = (Array.isArray(d.withUs) ? d.withUs : []).filter((t) => t && t.id != null && !t.done);
        if (!us.length) return;
        const late = (t) => (t.due_on && String(t.due_on).slice(0, 10) < t0d ? 0 : 1);
        const list = us.slice().sort((a, b) => late(a) - late(b) || String(a.due_on || "9999").localeCompare(String(b.due_on || "9999"))).slice(0, 5);
        forUs.replaceChildren(E("div", { class: "r4p-sec" }, E("span", { text: "Tasks for us" }), E("em", { text: us.length > 5 ? `${us.length} in all` : "Only the team sees this" })),
          E("div", { class: "r4p-card r4p-soon r4p-tklist" }, ...list.map((t) => T.line(t, late(t) === 0 ? "late" : "us"))),
          E("div", { class: "r4p-right" }, E("button", { type: "button", class: "r4p-btn r4p-sm", onclick: () => go("tasks") }, "Open Tasks ›")));
        forUs.hidden = false;
      });
    } catch (e) {}
    // [2 Dec 2026, round 3] "Waiting on your yes" for this client (our view only): what waits only on Lee's final yes, from
    // window.M7Yes (panel_tasks.js). Nothing shows when there is none, or the database doesn't have it yet.
    const yesBlock = E("div", { class: "r4p-yesblock", "data-tk": "yes", hidden: true });
    try {
      const M = window.M7Yes;
      if (M && typeof M.list === "function") M.list({ client: S.code }).then((list) => {
        if (!Array.isArray(list) || !list.length || !yesBlock.isConnected) return;
        yesBlock.replaceChildren(E("div", { class: "r4p-sec" }, E("span", { text: "Waiting on your yes" }), E("em", { text: "Only the team sees this" })),
          E("div", { class: "r4p-card r4ws-box tk-yeslist", role: "list" }, ...list.map((y) => M.row(y, { after: () => redraw() }))));
        yesBlock.hidden = false;
      }, () => {});
    } catch (e) {}
    root.append(top, E("div", { class: "r4p-grid" },
      E("div", { class: "r4p-main" }, yesBlock, hero, ...(rest.length ? [E("div", { class: "r4p-sec" }, E("span", { text: "Also waiting for you" })), ...rest] : []), forUs),
      E("div", { class: "r4p-side" }, kpis, stages, coming)));
    return root;
  }

  // ---------- Content ----------
  function content(opts) {
    opts = opts || {};
    if (opts.stage) Object.assign(TV.cs, { stage: opts.stage, link: opts.stage === "link" ? TV.cs.link : null, ids: null, idsLabel: "" });
    // [D3b, 3 Dec 2026] where the chosen pieces came from ("From Home", "From Tasks", or plain "Chosen task"), so the label is right
    if (opts.ids) Object.assign(TV.cs, { stage: "ids", ids: opts.ids, idsLabel: opts.idsLabel || "Chosen pieces", idsFrom: opts.idsFrom || "Chosen task", link: null });
    if ("type" in opts) TV.cs.type = opts.type;
    if (opts.view) TV.cs.view = opts.view;          // [1 Dec 2026] all | posts | adverts | newsletters | articles | checks
    else if (opts.stage || opts.ids) TV.cs.view = "all";          // Home's "Opens Content at …" shows every kind at that stage
    if (R4.page === "content" && TV.page === "content") redraw(); else R4.go("content");
  }
  function shownPool() {
    const cs = TV.cs; let list = pool();
    if (cs.stage === "link") list = list.filter((i) => (cs.link || []).includes(i.id));
    else if (cs.stage === "ids") list = list.filter((i) => (cs.ids || []).includes(i.id));
    else if (cs.stage === "dropped") list = (W.dropped || []).slice();
    else if (cs.stage === "archive") list = (W.items || []).filter(isArch);
    else if (cs.stage !== "all") list = list.filter((i) => six(i) === cs.stage);
    return list;
  }
  // ---------- [1 Dec 2026] Content's five views, for us too: All, Posts, Adverts, Newsletters, Articles, and "Our checks · N" ----------
  // The rules and the shared parts are r4_pages.js's (R4P.vw). Here: an email is a piece of kind "email" (or in a batch group
  // named for emails or newsletters: our items read carries no channels); the series come from email_chains and the items'
  // chain columns, read with the editor's sign-in once per client per visit, and only when there are emails; an article's
  // words and channels (reading time, where it goes out) are read once, when Articles is first opened. Every read fails soft.
  const isMail = (i) => String(i.kind || "").toLowerCase() === "email" || /\b(e-?mails?|newsletters?)\b/i.test(String(i.group_name || ""))
    || (Array.isArray(i.platforms) && i.platforms.some((x) => /^e-?mail$/i.test(String(x || "").trim())));
  const vcls = (i) => (chk(i) ? "check" : R4P.vw.vClass({ email: isMail(i), article: isArt(i), promo: i.promo, kind: i.kind }));
  const thumbOfW = (i) => { try { if (i.thumb) return mediaUrl(i.thumb); const m = (i.media || [])[0]; return m ? mediaUrl(m.type === "video" ? (m.poster || m.path) : m.path) : null; } catch (e) { return null; } };
  const TA = {          // how the shared newsletter parts read one of our pieces
    ok: (i) => ["approved", "scheduled", "published"].includes(cs6(i)), label: (i) => LABEL[cs6(i)] || "", date: dateOf, thumb: thumbOfW,
    chip: (i) => E("span", { class: "r4p-chip r4p-c-" + (CHIP[cs6(i)] || "plan"), text: LABEL[cs6(i)] || "" }),
    on: (i) => !TA.base || TA.base.has(i.id),
    open: (i, run) => { if (SEL.on) return selToggle(i.id); open(i.id, { run, row: "Newsletters" }); },
    menu: (i, ev) => { ev.preventDefault(); if (SEL.on) return; try { workMenu(i, ev.currentTarget); } catch (x) {} },
    picked: (i) => SEL.on && SEL.ids.has(i.id), picking: () => SEL.on, base: null,
  };
  async function nlLoadT(ids) {
    const cid = W.cid;
    const it = await TEAM.sb.from("items").select("id,chain_id,chain_pos,chain_wait,email_subject,email_preview,email_sender").in("id", ids);
    if (!it || it.error) throw new Error("no chain columns yet");
    const rows = it.data || [];
    let chains = [];
    try { const c = await TEAM.sb.from("email_chains").select("*").eq("client_id", cid); if (c && !c.error && Array.isArray(c.data)) chains = c.data.filter((x) => x && !x.hidden); } catch (e) {}
    const em = (x) => ({ id: x.id, pos: x.chain_pos, wait: x.chain_wait, subject: x.email_subject, preview: x.email_preview, sender: x.email_sender });
    const known = new Set(chains.map((x) => x.id));
    return { chains: chains.map((ch) => Object.assign({}, ch, { emails: rows.filter((x) => x.chain_id === ch.id).map(em) })), singles: rows.filter((x) => !x.chain_id || !known.has(x.chain_id)).map(em) };
  }
  // the opened email (R4EM) reads our team's series, the same read as Content's
  try { window.R4EM && R4EM.setSource(() => { if (!teamOn() || !loaded()) return null; const ids = (W.items || []).concat(W.dropped || []).filter(isMail).map((i) => i.id);
    return ids.length ? { key: "t:" + W.cid, loader: () => nlLoadT(ids) } : null; }); } catch (e) {}
  const ARTI = { cid: null, map: null, busy: false };
  function artInfo(ids) {
    if (ARTI.cid === W.cid && ARTI.map) return ARTI.map;
    if (ARTI.busy || !ids.length) return null;
    ARTI.busy = true; const cid = W.cid;
    Promise.resolve().then(() => TEAM.sb.from("items").select("id,caption,platforms").in("id", ids))
      .then((r) => { ARTI.map = new Map(((r && !r.error && r.data) || []).map((x) => [x.id, x])); }, () => { ARTI.map = new Map(); })
      .then(() => { ARTI.cid = cid; ARTI.busy = false; if (TV.page === "content" && TV.cs.view === "articles") redraw(); });
    return null;
  }
  function chainTileT(ch) {
    const VW = R4P.vw, words = VW.chainWords(ch, TA);
    return E("div", { class: "r4tv-t r4tv-nlt", "data-chain": ch.id },
      E("button", { type: "button", class: "r4tv-pic r4tv-nlpic", style: "width:168px;height:210px", "aria-label": `Email series: ${ch.name}. ${words}. Opens Newsletters.`,
        onclick: () => { TV.cs.view = "newsletters"; TV.cs.type = null; VW.setUrlView("newsletters"); redraw(); VW.scrollChain(document.getElementById("app"), ch.id); } },
        VW.nlFace(ch.emails[0], TA, true)),
      E("span", { class: "r4p-meta r4tv-meta r4p-nlm", style: "max-width:168px" }, E("span", { class: "r4tv-mt" }, E("b", { text: ch.name }), " · " + words),
        (() => { const b = VW.chainBehind(ch, (i) => { const k = ORDER.indexOf(cs6(i)); return k < 0 ? 9 : k; }); const s = b ? cs6(b) : null;      // the stage furthest behind (review A2)
          return s ? E("span", { class: "r4p-chip r4p-c-" + (CHIP[s] || "plan") + " r4tv-mchip", text: LABEL[s] }) : null; })()));
  }
  function contentPage() {
    const cs = TV.cs, c = counts(), VW = R4P.vw;
    if (cs.stage === "link" && !(cs.link || []).length) cs.stage = "internal";
    const base = shownPool();
    // the view (Lee's rules, 1 Dec 2026): the buttons for the kinds this client has; "Our checks · N" keeps our checks reachable
    if (cs.view == null) cs.view = VW.urlView() || "all";
    const every = pool(), present = new Set(every.map(vcls));
    const views = VW.vList(present), anyChk = present.has("check") || base.some(chk);
    if (cs.view === "checks" ? !anyChk : !views.includes(cs.view)) cs.view = "all";
    const v = cs.view;
    VW.setUrlView(v === "checks" ? null : v);
    const inV = (i) => (v === "checks" ? chk(i) : VW.vIn(v, vcls(i)));
    const vbase = base.filter(inV);
    // the finer types (Story, Reel, Carousel…): a second, smaller row inside Posts and Adverts only
    const types = v === "posts" || v === "adverts" ? [...new Set(vbase.map(typeOfW))].sort((a, b) => a.localeCompare(b)) : [];
    if (cs.type && !types.includes(cs.type)) cs.type = null;
    const list = vbase.filter((i) => !cs.type || typeOfW(i) === cs.type);
    const mails = [...new Map(every.concat(base).filter((i) => vcls(i) === "email").map((i) => [i.id, i])).values()];
    const nld = mails.length && (v === "all" || v === "newsletters") ? VW.nlData("t:" + W.cid, () => nlLoadT(mails.map((i) => i.id)), () => { if (TV.page === "content") redraw(); }) : null;
    const root = E("div", { class: "r4p r4tv-content work", id: "work", "data-page": "content" });      // not "r4p-content": the client's search and tour (r4_merge.js, r4_tour.js) look for that
    const redo = () => redraw();
    const pickView = (k) => {
      if (cs.view === k) return;
      cs.view = k; cs.type = null; VW.setUrlView(k === "checks" ? null : k); redo();
      setTimeout(() => { const b = document.querySelector("#work .r4p-views"); if (b && b.getBoundingClientRect().top < 0) b.scrollIntoView({ block: "start" }); }, 40);
    };
    const chip = (key, label, n) => E("button", { type: "button", class: "r4p-fchip", "aria-pressed": String(cs.stage === key),
      onclick: () => { Object.assign(cs, { stage: key, ids: key === "ids" ? cs.ids : null, link: key === "link" ? cs.link : null, type: null }); redo(); } }, n == null ? label : `${label} · ${n}`);
    root.append(E("div", { class: "r4p-top" }, E("div", {}, E("h1", { class: "r4p-h1", text: "Content" }),
      E("p", { class: "r4p-sub", text: nw(`Every piece for ${cname()}, at every stage. Only the M7Alpha team sees this view.`) })),
      E("div", { class: "r4tv-topb" }, ...selTop(list))));
    const dropped = (W.dropped || []).length;
    root.append(E("div", { class: "r4p-filters", role: "group", "aria-label": "Stage" },
      ...(cs.stage === "link" ? [chip("link", "From your link", (cs.link || []).length)] : []),
      ...(cs.stage === "ids" ? [chip("ids", cs.idsLabel || "Chosen pieces", (cs.ids || []).length)] : []),
      chip("all", "All stages", pool().length), ...ORDER.map((k) => chip(k, LABEL[k], c[k])), dropped ? chip("dropped", "Dropped", dropped) : null,
      (() => { const na = (W.items || []).filter(isArch).length; return na || cs.stage === "archive" ? chip("archive", "Archive", na) : null; })()));      // Lee, 26 Nov: "All stages" first
    const chkBtn = anyChk ? E("button", { type: "button", class: "r4p-fchip r4p-vchip r4tv-vchk", "data-view": "checks", "aria-pressed": String(v === "checks"), onclick: () => pickView("checks") }, `Our checks · ${base.filter(chk).length}`) : null;
    const vb = VW.vBar(views, v, pickView, [chkBtn]); if (vb) root.append(vb);
    if (types.length > 1) root.append(E("div", { class: "r4p-filters r4tv-types", role: "group", "aria-label": "Type" },
      E("button", { type: "button", class: "r4p-fchip", "aria-pressed": String(!cs.type), onclick: () => { cs.type = null; redo(); } }, "All types"),
      ...types.map((t) => E("button", { type: "button", class: "r4p-fchip", "aria-pressed": String(cs.type === t), onclick: () => { cs.type = cs.type === t ? null : t; redo(); } }, t))));
    const everyStage = () => { Object.assign(cs, { stage: "all", type: null }); redo(); };
    if (v === "newsletters") {
      TA.base = new Set(base.map((i) => i.id));
      if (!nld) root.append(loadingBox("Loading the emails…"));
      else root.append(...VW.nlView(VW.nlBuild(mails, nld, dateOf), TA, { clear: cs.stage !== "all" ? everyStage : null }));
      if (SEL.on) root.append(selBar());
      return root;
    }
    if (!list.length) {
      root.append(E("div", { class: "r4p-card r4p-empty" }, E("b", { text: cs.stage === "internal" && v === "all" ? "Nothing waits for you in Internal review." : "Nothing here right now." }),
        E("span", { text: nw("Pieces show up here as soon as they are uploaded.") }),
        cs.stage !== "all" ? E("button", { type: "button", class: "r4p-btn r4p-sm", onclick: everyStage }, "Show every stage") : null));
      if (SEL.on) root.append(selBar());
      return root;
    }
    if (v === "articles") {          // the landscape tiles, two across, soonest first; reading time, where it goes out, date, stage
      const arts = list.slice().sort((a, b) => String(dateOf(a) || "9999").localeCompare(String(dateOf(b) || "9999")));
      const info = artInfo(arts.map((i) => i.id)) || new Map();
      const r = { key: "v:articles", title: "Articles", list: arts };
      root.append(E("section", { class: "r4p-row r4tv-arow", "data-row": r.key, "aria-label": r.title },
        E("div", { class: "r4p-rowh" }, E("b", { text: r.title }), E("small", { text: plural(arts.length, "article", "articles") })),
        E("div", { class: "r4p-tw" }, E("div", { class: "r4p-tiles r4p-wrap r4tv-arts" }, ...arts.map((i) => tile(i, r, { article: info.get(i.id) || {} }))))));
      if (SEL.on) root.append(selBar());
      return root;
    }
    // rows: one stage chosen = one row per batch (newest first); every stage = one row per stage; a link = one row;
    // Adverts = one row per task (the batch's name without its date)
    let rows = [];
    if (v === "adverts" && cs.stage !== "link" && cs.stage !== "ids") {
      const m = new Map(), nd = (t) => { try { return noDate(t); } catch (e) { return t; } };
      list.forEach((i) => { const k = nd(String(i.batch || "Other").trim()); if (!m.has(k)) m.set(k, []); m.get(k).push(i); });
      rows = [...m].map(([k, l]) => ({ key: "adv:" + k, title: k, list: l.sort(byDate), newest: l.reduce((a, i) => (String(i.created_at) > a ? String(i.created_at) : a), "") }))
        .sort((a, b) => b.newest.localeCompare(a.newest));
    } else if (cs.stage === "all") rows = ORDER.map((k) => ({ key: "st:" + k, title: LABEL[k], list: list.filter((i) => six(i) === k).sort(byDate) })).filter((r) => r.list.length);
    else if (cs.stage === "link" || cs.stage === "ids") rows = [{ key: cs.stage, title: cs.stage === "link" ? "From your link" : cs.idsLabel, list: list.slice().sort(byDate), lit: true }];
    else {
      const m = new Map();
      list.forEach((i) => { const k = i.batch || "Other"; if (!m.has(k)) m.set(k, []); m.get(k).push(i); });
      rows = [...m].map(([k, l]) => ({ key: "b:" + k, title: k, list: l.sort(byDate), newest: l.reduce((a, i) => (String(i.created_at) > a ? String(i.created_at) : a), "") }))
        .sort((a, b) => b.newest.localeCompare(a.newest));
    }
    // All: an email series is one tile, where its first email sits; a single email keeps its own tile (and its tick and menu)
    const built = v === "all" && mails.length ? VW.nlBuild(mails, nld, dateOf) : null, seen = new Set();
    const entries = (l) => (!built ? l.map((i) => ({ i })) : l.flatMap((i) => {
      if (vcls(i) !== "email") return [{ i }];
      const ch = built.chainOf.get(i.id);
      if (ch) { if (seen.has(ch.id)) return []; seen.add(ch.id); return [{ chain: ch }]; }
      return [{ i, single: built.singleOf.get(i.id) }];
    }));
    rows.forEach((r) => {
      const en = entries(r.list); if (!en.length) return;
      const sec = E("section", { class: "r4p-row" + (r.lit ? " r4p-lit" : ""), "data-row": r.key, "aria-label": r.title });
      if (r.lit) sec.append(E("div", { class: "r4p-lith" }, E("span", { class: "r4p-chip r4p-c-lime", text: cs.stage === "link" ? "From your review link" : (cs.idsFrom || "Chosen task") }),
        E("span", { class: "r4p-lits", text: plural(r.list.length, "piece", "pieces") }),
        E("button", { type: "button", class: "r4p-btn r4p-dark r4p-sm", onclick: () => open(r.list[0].id, { run: r.list.map((i) => i.id), row: r.title }) }, r.list.length > 1 ? `Go through all ${r.list.length}, one after another ›` : "Open it ›")));
      if (!r.lit) sec.append(E("div", { class: "r4p-rowh" }, E("b", { text: r.title }), E("small", { text: plural(r.list.length, "piece", "pieces") })));
      sec.append(E("div", { class: "r4p-tw" }, E("div", { class: "r4p-tiles r4p-wrap" }, ...en.map((e) => (e.chain ? chainTileT(e.chain) : tile(e.i, r, e.single ? { single: e.single } : (vcls(e.i) === "email" ? { single: { p: e.i } } : v === "adverts" ? { duo: true } : null)))))));
      root.append(sec);
    });
    if (SEL.on) root.append(selBar());
    return root;
  }
  function tile(i, r, o) {
    o = o || {};
    const s = cs6(i), t = typeOfW(i), art = t === "Article", gone = !!i.dropped_at;
    const m = (i.media || [])[0], tall = /story|reel/i.test(i.kind || "") || !!(m && m.width && m.height && m.height / m.width >= 1.6);
    // [1 Dec 2026] Content's views: an email shows its inbox line (o.single), an advert in Adverts both its sizes (o.duo)
    const sz = o.duo && !art ? R4P.vw.sizesOf(i.media) : null;
    let w = art ? 336 : tall ? 150 : 168, hgt = art ? 210 : tall ? 267 : 210;
    if (o.single) { w = 168; hgt = 210; }
    let src = null; try { src = i.thumb ? mediaUrl(i.thumb) : null; } catch (e) {}
    let thumb;
    if (o.single) { thumb = R4P.vw.nlFace(Object.assign({ p: i }, o.single), TA, false); thumb.classList.add("r4tv-nlface"); thumb.removeAttribute("style"); }
    else if (sz) { thumb = R4P.vw.duoArt(i, sz, 210); w = parseInt(thumb.style.width, 10) || 290; thumb.removeAttribute("style"); thumb.classList.add("r4tv-duo"); }
    else {
      thumb = E("div", { class: "thumb r4tv-art" + (art ? " wart" : "") });      // its size is the button's (an inline size here would follow it into the grown copy)
      if (src) thumb.append(E("img", { src, alt: "", loading: "lazy", decoding: "async", draggable: "false" }));
      else thumb.append(E("span", { class: "r4tv-artw", text: nw(short(i.title)) }));
      if (art && src) thumb.append(E("span", { class: "r4tv-shade", "aria-hidden": "true" }), E("span", { class: "r4tv-atl", "aria-hidden": "true", text: nw(short(i.title)) }));
      if (m && m.type === "video") thumb.append(E("span", { class: "r4tv-play", "aria-hidden": "true", html: '<svg viewBox="0 0 24 24"><path d="M9 7v10l8-5z"/></svg>' }));
    }
    const n = (i.media || []).length;
    const bits = o.article ? [R4P.vw.readWords(R4P.vw.readMins(o.article.caption)), R4P.vw.whereWords(o.article.platforms), dateOf(i) ? dayLabel(dateOf(i)) : null].filter(Boolean)
      : [dateOf(i) ? dayLabel(dateOf(i)) : null].filter(Boolean);
    const lab = `${t}: ${short(i.title) || t}. ${LABEL[s]}`;
    const ticked = SEL.on && SEL.ids.has(i.id);
    const pic = E("button", { type: "button", class: "r4tv-pic", style: `width:${w}px;height:${hgt}px`, "aria-label": (SEL.on ? (ticked ? "Untick " : "Tick ") : "Open ") + lab,
      ...(SEL.on ? { "aria-pressed": String(ticked) } : {}),
      onclick: () => { if (SEL.on) return selToggle(i.id); open(i.id, { run: r.list.map((x) => x.id), row: r.title }); } },
      thumb,
      n > 1 && !art && !o.single && !sz ? E("span", { class: "r4tv-n", text: "1/" + n }) : null,
      SEL.on ? E("span", { class: "r4tv-tick" + (ticked ? " on" : ""), "aria-hidden": "true", html: ticked ? '<svg viewBox="0 0 16 16"><path d="m3.5 8.4 3 3 6-6.4"/></svg>' : "" }) : null);
    return E("div", { class: (ticked ? "r4tv-on " : "") + (SEL.on ? "r4tv-picking " : "") + "wt st-" + (({ internal: "need", client: "cli", wip: "wip", approved: "ok", scheduled: "sched", published: "pub", dropped: "gone" })[s] || "need") + " r4tv-t" + (art ? " r4tv-wide" : "") + (gone ? " gone" : "")
        + (o.article ? " r4tv-artc" : "") + (o.single ? " r4tv-mail" : "") + (sz ? " r4tv-duot" : ""),
      "data-id": i.id, title: [i.title, LABEL[s] + (i.noclient ? " (skipped the client)" : ""), chk(i) ? "our own check" : null].filter(Boolean).join("\n"),
      oncontextmenu: (e) => { e.preventDefault(); if (SEL.on) return; try { workMenu(i, e.currentTarget); } catch (x) {} } },
      // Lee, 26 Nov 2026: the stage label sits to the right of the post type, off the picture; it wraps under the type when
      // the line is too long for the tile
      pic, E("span", { class: "r4p-meta r4tv-meta", style: o.article ? null : `max-width:${w}px` }, E("span", { class: "r4tv-mt" }, o.article && bits.length ? null : E("b", { text: t }), bits.length ? (o.article ? "" : " · ") + bits.join(" · ") : ""),
        E("span", { class: "r4p-chip r4p-c-" + CHIP[s] + " r4tv-mchip", text: LABEL[s] })));
  }
  const cs6 = (i) => (i.dropped_at ? "dropped" : six(i));

  // ---------- Select several (Lee, 26 Nov 2026: "in the content page, I want the option to select multiple items… so I
  // can then mass approve-send to client, for example"). Team only, signed-in editors only. Each action runs the page's
  // own workRun once per piece, one after another (the same save the single button makes), so N ticked pieces make
  // exactly N single saves. A piece that fails does not stop the others and stays ticked. ----------
  const SEL = { on: false, ids: new Set(), phase: "", kind: null, k: 0, n: 0, result: null };
  // Remove and Bring back (Lee, 26 Nov 2026: "so I would be able to hide/remove cards with ease"): the page's own Drop and
  // Put back (workRun "drop" / "back"). Nothing is deleted: a dropped piece waits under Dropped and can come back.
  const SAY = { move: "Move to client review", skip: "Approve, skip client", ok: "Approve", pull: "Pull back from client review", drop: "Remove", back: "Bring back" };
  const ONLYFOR = { move: "is only for pieces in Internal review that are for the client", skip: "is only for pieces in Internal review that are for the client",
    ok: "is only for our own checks", pull: "is only for pieces in Client review", drop: "is for pieces that are not in Dropped already", back: "is only for pieces in Dropped" };
  const DOING = { move: "Sending", skip: "Approving", ok: "Approving", pull: "Pulling back", drop: "Removing", back: "Bringing back" };
  const KINDS = ["move", "skip", "ok", "pull", "drop", "back"];
  const CAN = (k, i) => { try { if (k === "back") return !!i.dropped_at; if (i.dropped_at) return false; return k === "drop" ? true : WACT[k].can(i); } catch (e) { return false; } };
  function selStart() { if (!canAct()) return; Object.assign(SEL, { on: true, phase: "", result: null }); SEL.ids.clear(); try { R4T && R4T.close(); W.picking = true; } catch (e) {} redraw(); }
  function selEnd() { Object.assign(SEL, { on: false, phase: "", result: null, kind: null }); SEL.ids.clear(); try { W.picking = false; } catch (e) {} if (TV.page === "content") redraw(); }
  function selToggle(id) { if (SEL.phase === "run") return; SEL.ids.has(id) ? SEL.ids.delete(id) : SEL.ids.add(id); if (SEL.phase !== "run") { SEL.phase = ""; SEL.result = null; } redraw(); }
  function selTop(list) {
    if (!canAct()) return [];
    if (!SEL.on) return [E("button", { type: "button", class: "r4p-fchip r4tv-selb", onclick: selStart }, "Select multiple")];
    const all = list.map((i) => i.id), allOn = all.length && all.every((id) => SEL.ids.has(id));
    return [E("button", { type: "button", class: "r4p-fchip", disabled: SEL.phase === "run", onclick: () => { if (allOn) all.forEach((id) => SEL.ids.delete(id)); else all.forEach((id) => SEL.ids.add(id)); SEL.phase = ""; SEL.result = null; redraw(); } },
        allOn ? "Untick all in this stage" : TV.cs.stage === "all" ? "Select all shown" : "Select all in this stage"),
      E("button", { type: "button", class: "r4p-fchip r4tv-selx", disabled: SEL.phase === "run", onclick: selEnd }, "Cancel")];
  }
  const picked = () => [...SEL.ids].map(byId).filter(Boolean);
  function selBar() {
    const list = picked(), n = list.length, who = cname();
    const bar = E("div", { class: "r4tv-bar", role: "region", "aria-label": "Act on the ticked pieces", "aria-live": "polite" });
    const count = E("b", { class: "r4tv-barn", text: n ? `${n} selected` : "Tick the pieces to act on" });
    if (SEL.phase === "ask" && SEL.kind === "drop") {
      bar.classList.add("r4tv-barask");
      const atClient = list.filter((i) => i.stage === "needs_client").length;
      bar.append(E("div", { class: "r4tv-bart" }, E("b", { text: `Remove ${plural(n, "piece", "pieces")}?` }),
        E("span", { text: nw(`They move to Dropped, and you can bring them back from there. Nothing is deleted, and the sessions are asked to archive the frames in Figma.`
          + (atClient ? ` ${atClient === 1 ? "One of them is" : atClient + " of them are"} with ${who} right now: removing takes ${atClient === 1 ? "it" : "them"} off their page.` : "")) })),
        E("div", { class: "r4tv-bara" }, E("button", { type: "button", class: "r4p-btn r4tv-danger", "data-act": "bulk-yes", onclick: () => selRun("drop") }, `Yes, remove ${n}`),
          E("button", { type: "button", class: "r4p-btn", "data-act": "bulk-no", onclick: () => { SEL.phase = ""; redraw(); } }, "Cancel")));
      return bar;
    }
    if (SEL.phase === "ask") {
      bar.classList.add("r4tv-barask");
      bar.append(E("div", { class: "r4tv-bart" }, E("b", { text: `Send ${plural(n, "piece", "pieces")} to ${who} for review?` }),
        E("span", { text: nw(`${who} will see ${n === 1 ? "it" : "them"} straight away and be asked to approve ${n === 1 ? "it" : "each one"}. You can pull a piece back while they have not answered.`) })),
        E("div", { class: "r4tv-bara" }, E("button", { type: "button", class: "r4p-btn r4p-dark", "data-act": "bulk-yes", onclick: () => selRun("move") }, `Yes, send ${n}`),
          E("button", { type: "button", class: "r4p-btn", "data-act": "bulk-no", onclick: () => { SEL.phase = ""; redraw(); } }, "Cancel")));
      return bar;
    }
    if (SEL.phase === "run") {
      bar.append(E("span", { class: "r4-spin", "aria-hidden": "true" }), E("b", { class: "r4tv-barn", text: `${DOING[SEL.kind]} ${SEL.k} of ${SEL.n}…` }),
        E("span", { class: "r4tv-barw", text: nw("Please keep this page open until it finishes.") }));
      return bar;
    }
    if (SEL.result) {
      const r = SEL.result, did = { move: `Sent ${r.ok} of ${r.n} to ${who}`, skip: `Approved ${r.ok} of ${r.n}, client skipped`, ok: `Approved ${r.ok} of ${r.n}`, pull: `Pulled back ${r.ok} of ${r.n} from client review`,
        drop: `Removed ${r.ok} of ${r.n}: ${r.ok === 1 ? "it is" : "they are"} under Dropped now`, back: `Brought back ${r.ok} of ${r.n}` }[r.kind];
      bar.classList.add(r.bad.length ? "r4tv-barbad" : "r4tv-bargood");
      bar.append(E("div", { class: "r4tv-bart" }, E("b", { text: did + "." }),
        r.bad.length ? E("span", { text: nw(`${r.bad.length === 1 ? "This one didn't go" : `These ${r.bad.length} didn't go`}, so ${r.bad.length === 1 ? "it is" : "they are"} still ticked: ` + r.bad.map((x) => `“${short(x.title)}” (${x.why})`).join("; ") + ".") })
          : E("span", { text: nw(r.ok === 1 ? "The piece has moved to its new stage." : "The pieces have moved to their new stage.") })),
        E("div", { class: "r4tv-bara" }, E("button", { type: "button", class: "r4p-btn r4p-dark", "data-act": "bulk-done", onclick: () => { SEL.result = null; if (!SEL.ids.size) selEnd(); else redraw(); } }, r.bad.length ? "OK" : "Done")));
      return bar;
    }
    const kinds = KINDS.map((k) => [k, list.filter((i) => CAN(k, i)).length]).filter(([, c]) => c > 0);
    // one line per reason: "Move to client review" and "Approve, skip client" share theirs
    const grp = new Map(); kinds.filter(([, c]) => c < n).forEach(([k, c]) => { const g = ONLYFOR[k] + "|" + c; if (!grp.has(g)) grp.set(g, { ks: [], c, why: ONLYFOR[k] }); grp.get(g).ks.push(k); });
    const why = [...grp.values()].map((g) => `${g.ks.map((k) => "“" + SAY[k] + "”").join(" and ")} ${g.ks.length > 1 ? g.why.replace(/^is /, "are ") : g.why}: ${g.c} of ${n} ticked ${g.c === 1 ? "fits" : "fit"}.`);
    const acts = kinds.map(([k, c], j) => E("button", { type: "button", class: "r4p-btn" + (k === "drop" ? " r4tv-danger" : j === 0 && c === n ? " r4p-dark" : ""), "data-act": "bulk-" + k, disabled: c < n,
      title: c < n ? `${SAY[k]} ${ONLYFOR[k]}` : `${SAY[k]}: ${plural(n, "piece", "pieces")}`, onclick: () => { if (k === "move" || k === "drop") { SEL.phase = "ask"; SEL.kind = k; redraw(); } else selRun(k); } }, SAY[k]));
    // Archive and Bring back (27 Nov 2026): one save for all the ticked pieces
    const toArch = list.filter((i) => !isArch(i)), fromArch = list.filter(isArch);
    if (toArch.length) acts.push(E("button", { type: "button", class: "r4p-btn", "data-act": "bulk-archive", disabled: !canAct(),
      onclick: async () => { if (await archiveSet(toArch, true)) { toArch.forEach((i) => SEL.ids.delete(i.id)); redraw(); } } }, `Archive${toArch.length < n ? " · " + toArch.length : ""}`));
    if (fromArch.length) acts.push(E("button", { type: "button", class: "r4p-btn", "data-act": "bulk-unarchive", disabled: !canAct(),
      onclick: async () => { if (await archiveSet(fromArch, false)) { fromArch.forEach((i) => SEL.ids.delete(i.id)); redraw(); } } }, `Bring back from archive${fromArch.length < n ? " · " + fromArch.length : ""}`));
    // [2 Dec 2026] Lee: "select multiple cards, and then send a comment that applies to all of them". One box, the same
    // comment saved on each piece with the page's own workRun("comment"), one after another (r4_multi.js)
    const canCm = list.filter((i) => { try { return !i.dropped_at && WACT.comment.can(i); } catch (e) { return false; } }), cm = canCm.length;
    if (cm && window.R4MC) {
      acts.push(E("button", { type: "button", class: "r4p-btn", "data-act": "bulk-comment", disabled: !canAct(), title: `Write one comment for ${plural(cm, "piece", "pieces")}`,
        onclick: () => R4MC.team(list, { after: (sent) => { sent.forEach((id) => SEL.ids.delete(id)); if (!SEL.ids.size) selEnd(); else { try { W.picking = true; } catch (e) {} redraw(); } load(true).catch(() => {}).then(() => { if (TV.page === "content") redraw(); }); } }) }, `Comment on ${cm}`));
      if (cm < n) why.push(`“Comment on ${cm}” leaves out approved and dropped pieces: ${cm} of ${n} ticked can take a comment.`);
    }
    if (n && !kinds.length && !cm && !toArch.length && !fromArch.length) why.push("None of the actions fits these pieces at their stage.");
    bar.append(count, E("div", { class: "r4tv-bara" }, ...acts));
    if (why.length) bar.append(E("p", { class: "r4tv-barw", text: why.map(nw).join(" ") }));
    return bar;
  }
  async function selRun(kind) {
    if (!canAct() || SEL.phase === "run") return;
    const list = picked().filter((i) => CAN(kind, i));
    if (!list.length) return;
    Object.assign(SEL, { phase: "run", kind, k: 0, n: list.length, result: null });
    document.body.classList.add("r4tv-running");      // the page's own "Saving…" messages stay out of the way: the bar shows the progress
    redraw();
    const res = { kind, n: list.length, ok: 0, bad: [] };
    const toastEl = document.getElementById("toast");
    for (const p of list) {
      SEL.k++; redraw();
      for (let t = 0; t < 100 && W.busy; t++) await new Promise((ok) => setTimeout(ok, 100));      // the page saves one thing at a time
      if (toastEl) toastEl.textContent = "";
      const now = byId(p.id) || p;
      try {
        // Drop asks twice with the browser's own box (and again for a piece at Client review); the bar asked already, once
        // for the whole batch, so those boxes say yes. They are asked before the page's first wait, so the box is put back at once
        const c0 = window.confirm; if (kind === "drop") window.confirm = () => true;
        let run; try { run = workRun(kind, [now], {}); } finally { window.confirm = c0; }
        await run;
      } catch (e) {}
      try { W.picking = true; } catch (e) {}      // the page's own save turns "select several" off after each one
      const told = (toastEl && toastEl.textContent || "").trim();
      if (!told || /^(That stopped|Nothing to do)/.test(told)) {
        res.bad.push({ id: p.id, title: p.title, why: !told ? "nothing happened" : /^Nothing to do/.test(told) ? "it had already moved on" : told.replace(/^That stopped part-way:\s*/, "").replace(/\.\s*\d+ of \d+ saved\.?.*$/, "") || "it didn't save" });
      } else { res.ok++; SEL.ids.delete(p.id); }
    }
    document.body.classList.remove("r4tv-running");
    try { hideToast(); } catch (e) {}      // the bar says what happened; the page's last message (with Undo for one piece only) would mislead
    await load(true).catch(() => {});
    Object.assign(SEL, { phase: "", result: res });
    redraw();
  }
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !SEL.on || TV.card || SEL.phase === "run") return;
    const m = document.getElementById("modal"); if (m && !m.hidden) return;
    if (document.getElementById("wover") || document.getElementById("wmenu") || document.getElementById("r4mc")) return;      // [2 Dec 2026] the comment box closes first
    e.preventDefault(); if (SEL.phase === "ask") { SEL.phase = ""; redraw(); } else selEnd();
  });
  addEventListener("resize", () => { const b = document.querySelector(".r4tv-bar"); if (b) placeBar(b); });
  function placeBar(b) {
    const app = document.getElementById("app"); if (!app || !b) return;
    const r = app.getBoundingClientRect(); b.style.left = Math.round(r.left + 24) + "px"; b.style.width = Math.round(r.width - 48) + "px";
  }

  // the page's own redraws after a save (workRun -> workLoad -> drawWork) draw our page again
  const baseDraw = drawWork;
  drawWork = function () { if (teamOn() && (R4.page === "home" || R4.page === "content" || R4.page === "calendar")) { redraw(); return; } return baseDraw.apply(this, arguments); };
  // a tile's Open (r4_team.js) and the page's own "Open the card" open Release 4's card for us
  const baseOpenWork = openWork;
  openWork = function (i) { if (teamOn() && R4.page && i && byId(i.id) && !i.dropped_at && !TV.frame) return open(i.id); return baseOpenWork.apply(this, arguments); };
  // the Release 3 window closes (its Close, Escape, or the dimmed page): our card comes back on the same piece
  const baseCloseReview = closeReview;
  closeReview = function () {
    const back = TV.back; TV.back = null;
    const out = baseCloseReview.apply(this, arguments);
    if (back && teamOn()) setTimeout(() => { load(true).then(() => { if (byId(back.id)) open(back.id, { run: back.run, row: back.row, slide: back.slide }); }); }, 120);
    return out;
  };

  // ---------- the opened piece: Release 4's card with the team's tools ----------
  const SVG = {
    archive: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="14" height="4" rx="1"/><path d="M4.5 8v7a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V8M8.5 11h3"/></svg>',
    close: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 5l10 10M15 5 5 15"/></svg>',
    left: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4.5 6.5 10l5.5 5.5"/></svg>',
    right: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4.5l5.5 5.5L8 15.5"/></svg>',
    check: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 10.5 3.2 3.2L15 6.8"/></svg>',
    draw: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16h3.2l8.4-8.4-3.2-3.2L4 12.8V16z"/></svg>',
    pin: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 17.5s5-4.6 5-9a5 5 0 0 0-10 0c0 4.4 5 9 5 9z"/><circle cx="10" cy="8.5" r="1.8"/></svg>',
    caption: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h12M4 9h12M4 13h7"/><path d="m13 16 1.2-3.2 2.6-2.6 2 2-2.6 2.6z"/></svg>',
    fix: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="14" height="12" rx="2"/><path d="M6.5 8h7M6.5 11.5h4.5"/></svg>',
    team: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="7" r="2.6"/><path d="M2.8 16a4.7 4.7 0 0 1 9.4 0"/><path d="M13 4.6a2.6 2.6 0 0 1 0 5M15 16a4.7 4.7 0 0 0-2.2-4"/></svg>',
    info: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10" cy="10" r="7"/><path d="M10 9v5M10 6.3v.2"/></svg>',
    link: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 11.5a3.6 3.6 0 0 0 5.1 0l2.4-2.4a3.6 3.6 0 0 0-5.1-5.1l-.8.8"/><path d="M11.5 8.5a3.6 3.6 0 0 0-5.1 0L4 10.9A3.6 3.6 0 0 0 9.1 16l.8-.8"/></svg>',
    figma: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M7.5 2.5h2.5v5H7.5a2.5 2.5 0 0 1 0-5zM10 2.5h2.5a2.5 2.5 0 0 1 0 5H10zM7.5 7.5H10v5H7.5a2.5 2.5 0 0 1 0-5zM10 10a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0zM7.5 12.5H10V15a2.5 2.5 0 1 1-2.5-2.5z"/></svg>',
    told: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 4.5h13v9h-8l-5 3.5z"/><path d="m7.3 9 1.8 1.8L13 7"/></svg>',
  };
  const ic = (svg, cls) => E("span", { class: cls || "r4c-ic", "aria-hidden": "true", html: svg });
  function open(id, o) {
    o = o || {};
    if (!teamOn()) return false;
    const i = byId(id); if (!i) return false;
    try { if (window.R4T) R4T.close(); } catch (e) {}
    let run = o.run;
    // [1 Dec 2026] an email in a series: Previous / Next go along the series, in order ("2 of 3 · Welcome emails")
    try { const ch = isMail(i) && window.R4EM ? R4EM.run(id, (x) => !!byId(x)) : null; if (ch) { run = ch.ids; o.row = ch.title; } } catch (e) {}
    if (!run || !run.includes(id)) {
      const t = document.querySelector('#work .wt[data-id="' + id + '"]'), sec = t && t.closest(".r4p-row");
      run = sec ? [...sec.querySelectorAll(".wt[data-id]")].map((x) => x.dataset.id) : [id];
      o.row = o.row || (sec && sec.getAttribute("aria-label")) || "";
    }
    const was = TV.card;
    TV.card = { id, run, row: o.row || (was && was.row) || "", slide: o.slide || 0, flash: o.flash || null, mode: "", info: false, cap: null, capFor: null };
    if (!was) { TV.pushed = !o.fromHistory; try { R4.setUrl({ open: id.slice(0, 8) }, o.fromHistory ? "replace" : "push"); } catch (e) {} }
    else { try { R4.setUrl({ open: id.slice(0, 8) }, "replace"); } catch (e) {} }
    drawCard();
    readCaption(i);
    return true;
  }
  function closeCard(o) {
    o = o || {};
    const root = document.getElementById("r4tvc");
    if (root) root.remove();
    if (!TV.card) return;
    const id = TV.card.id; TV.card = null;
    document.documentElement.classList.remove("r4c-lock"); document.body.classList.remove("r4c-on");
    if (!o.fromHistory && !o.quiet) {
      if (TV.pushed && new URLSearchParams(location.search).get("open")) { TV.pushed = false; try { history.back(); } catch (e) {} }
      else { try { R4.setUrl({ open: null }, "replace"); } catch (e) {} }
    }
    TV.pushed = false;
    setTimeout(() => { const t = document.querySelector('#work .wt[data-id="' + id + '"] .r4tv-pic'); if (t) t.focus({ preventScroll: true }); }, 30);
  }
  // R4C (the client card) answers for us too: the shell's Back, Calendar items and Coming up all go through it
  const bOpen = R4C.open, bIsOpen = R4C.isOpen, bClose = R4C.close;
  // a link to one piece (?p=<id or its first 8 letters>, turned into &page=content&open=<id> before the page starts; see
  // patch_R4_load.py, PART R4-plink) opens that piece over Content; a piece this link cannot see says so (no silent Home)
  const NOTHERE = "This piece isn't available on this link.";
  const notHere = () => { try { showToast(NOTHERE); hideToastLater(6000); } catch (e) {} try { if (new URLSearchParams(location.search).get("open")) R4.setUrl({ open: null }, "replace"); } catch (e) {} };
  R4C.open = function (id, opts) {
    if (teamOn() && !loaded()) { const n = ((opts && opts._tries) || 0) + 1; if (n > 12) { notHere(); return false; } load().then(() => R4C.open(id, Object.assign({}, opts || {}, { _tries: n }))); return; }
    if (teamOn()) { let full = id; try { const x = W.items.concat(W.dropped || []).find((i) => i.id === id || i.id.startsWith(String(id))); if (x) full = x.id; } catch (e) {}
      if (byId(full)) { if (byId(full).dropped_at) { notHere(); return false; } return open(full, opts || {}); }
      if (/^[0-9a-f-]{4,}$/i.test(String(id)) && !/^pc-/.test(String(id))) { notHere(); return false; } }
    // the client's view: a short id is found among the client's own pieces (waiting and answered)
    if (!teamOn() && /^[0-9a-f]{4,35}$/i.test(String(id))) {
      // on our board the team's sign-in arrives a moment after the page: wait for it (up to 8 s) before deciding
      let board = false; try { board = (ON_BOARD || window.__r4TeamSoon) && !TEAM.on && !(opts && opts._waited); } catch (e) {}
      if (board) {
        const t0 = Date.now();
        return new Promise((done) => { const tick = () => { let on = false; try { on = teamOn(); } catch (e) {}
          if (on || Date.now() - t0 > 8000) done(R4C.open(id, Object.assign({}, opts || {}, { _waited: true }))); else setTimeout(tick, 200); }; tick(); });
      }
      return Promise.resolve().then(() => R4D.ready()).catch(() => null).then(() => {
        let hit = null; try { hit = R4D.pieces().find((x) => String(x.id).startsWith(String(id).toLowerCase())) || null; } catch (e) {}
        if (!hit) { notHere(); return false; }
        return bOpen.call(R4C, hit.id, Object.assign({}, opts || {}, { rowKey: (opts && opts.rowKey) || R4D.rowOf(hit.id) }));
      });
    }
    return bOpen.apply(this, arguments);
  };
  R4C.isOpen = function () { return !!TV.card || bIsOpen.apply(this, arguments); };
  R4C.close = function (o) { if (TV.card) return closeCard(o); return bClose.apply(this, arguments); };

  function readCaption(i) {          // the caption, read the way the team's grown tile reads an article's first line (r4_team.js)
    const c = TV.card; if (!c || c.capFor === i.id) return;
    c.capFor = i.id; c.cap = null;
    try { TEAM.sb.from("items").select("caption").eq("id", i.id).maybeSingle().then((r) => { if (TV.card && TV.card.id === i.id) { TV.card.cap = (r && r.data && r.data.caption) || ""; drawCard(); } }, () => {}); } catch (e) {}
    readNotes(i);
  }
  // the notes on this piece (ours and the client's), for the pins on the artwork: read as the team's sign-in reads them
  function readNotes(i) {
    const c = TV.card; if (!c) return;
    try { TEAM.sb.from("feedback").select("id,reviewer,decision,comment,marks,variant_id,item_version,created_at").eq("item_id", i.id).order("created_at").then((r) => {
      if (TV.card && TV.card.id === i.id) { const got = (r && r.data) || [], ids = new Set(got.map((f) => f.id));
        TV.card.fb = got.concat((TV.card.fb || []).filter((f) => f.local && !ids.has(f.id))); drawCard(); } }, () => {}); } catch (e) {}      // a note just saved stays until the read brings it
  }
  function pinsOf(i, media) {
    const c = TV.card; if (!c || !media) return [];
    return (c.fb || []).filter((f) => f.item_version === i.version && f.variant_id === media.id && f.marks && Array.isArray(f.marks.pins))
      .flatMap((f) => f.marks.pins.map((q) => ({ x: +q.x, y: +q.y, text: q.text || f.comment || "", who: f.reviewer || "", when: f.created_at })));
  }
  // Release 3's card calls rpc with the team's sign-in (inside the board); here the same call is made with that sign-in
  async function teamRpc(fn, args) {
    const headers = { apikey: CONFIG.key, "Content-Type": "application/json" };
    const t = await window.boardToken(); if (!t) throw new Error("not signed in"); headers.Authorization = "Bearer " + t;
    const r = await fetch(`${CONFIG.url}/rest/v1/rpc/${fn}`, { method: "POST", cache: "no-store", headers, body: JSON.stringify(args) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }
  // a note as Release 3's card saves it (send(): submit_feedback), then told to the session as that card tells it
  async function teamNote(i, variant, decision, comment, marks, told) {
    if (!canAct()) return false;
    const res = await teamRpc("submit_feedback", { p_code: S.code, p_passcode: S.pass, p_item_id: i.id, p_item_version: i.version, p_variant_id: variant, p_reviewer: TEAM.me || "Lee",
      p_decision: decision, p_comment: comment, p_marks: marks, p_choice: null });
    if (!res || !res.ok) throw new Error((res && res.error) || "not saved");
    if (told !== false) { try { window.boardFeedbackSent(Object.assign({ id: i.id, title: i.title, client: cname(), decision, comment }, told || {})); } catch (e) {} }
    return res;
  }
  // Edited in Figma, here in the card: Release 3's figmaTell (a "change" note "I edited this in Figma: <link>", then the
  // board's boardFigmaEdited, which tells the session to take the frames from Figma)
  async function figmaTold(i, b) {
    const lab = b && b.querySelector("span:last-child"); if (b) b.disabled = true; if (lab) lab.textContent = "Telling…";
    try {
      const m = (i.media || [])[0] || { id: "text" };
      await teamNote(i, m.id || "text", "change", "I edited this in Figma: " + i.figma_url, null, false);
      let ok = false; try { ok = await window.boardFigmaEdited({ title: i.title, link: i.figma_url, version: i.version }); } catch (e) {}
      if (lab) lab.textContent = ok ? "Told" : "Saved"; say(ok ? "Saved, and the session that made this piece has been told." : "Saved. No open session was found to tell.", ok ? "ok" : "");
    } catch (e) { if (b) b.disabled = false; if (lab) lab.textContent = "Edited in Figma"; say("That didn't save: " + e.message, "err"); }
  }
  async function pinSave(i, media, x, y, text) {
    try { const res = await teamNote(i, media.id, "comment", "", { strokes: [], pins: [{ x, y, text }] }, { drew: true, edited: false }); if (!res) return false;
      const c = TV.card; if (c && c.id === i.id) { c.fb = [...(c.fb || []), { local: true, id: res.id || "local-" + Date.now(), reviewer: TEAM.me || "Lee", decision: "comment", comment: "", marks: { strokes: [], pins: [{ x, y, text }] }, variant_id: media.id, item_version: i.version, created_at: new Date().toISOString() }]; c.flash = "Pinned. The session that made this piece will be told."; drawCard(); readNotes(i); }
      return true;
    } catch (e) { say("That didn't save: " + e.message, "err"); return false; }
  }
  const curPiece = () => (TV.card ? byId(TV.card.id) : null);
  function step(d) {
    const c = TV.card; if (!c) return;
    const k = c.run.indexOf(c.id), nx = c.run[k + d]; if (!nx || !byId(nx)) return;
    open(nx, { run: c.run, row: c.row });
  }
  function say(msg, kind) { document.querySelectorAll("#r4tvc .r4c-status").forEach((s) => { s.className = "r4c-status" + (kind ? " " + kind : ""); s.textContent = msg || ""; }); }
  function drawCard() {
    const c = TV.card; if (!c) return;
    const i = curPiece(); if (!i) { closeCard(); return; }
    let root = document.getElementById("r4tvc");
    if (!root) {
      root = E("div", { id: "r4tvc", class: "r4c-root r4c-m-card r4tv-root" }, E("div", { class: "r4c-dim", onclick: () => closeCard() }),
        E("div", { class: "r4c-card", role: "dialog", "aria-modal": "true", "aria-labelledby": "r4tv-title", tabindex: "-1" }));
      document.body.append(root);
      document.documentElement.classList.add("r4c-lock"); document.body.classList.add("r4c-on");
      requestAnimationFrame(() => { try { root.querySelector(".r4c-card").focus({ preventScroll: true }); } catch (e) {} });
    }
    root.dataset.id = i.id;
    const card = root.querySelector(".r4c-card");
    const s = cs6(i), t = typeOfW(i), media = i.media || [];
    const two = media.length === 2 && media.some((m) => /tall|story|reel|9\s*[:x×]\s*16/i.test(m.label || m.id || "")) && media.some((m) => /portrait|feed|4\s*[:x×]\s*5/i.test(m.label || m.id || ""));
    card.className = "r4c-card r4tv-card " + (two ? "sz-two" : "sz-two");
    // header: type, stage, title | ‹ Previous · 2 of 12 · Next piece › | ×
    const k = c.run.indexOf(i.id);
    const nav = c.run.length > 1 ? E("nav", { class: "r4c-nav", "aria-label": "Pieces in " + (c.row || "this row") },
      E("button", { type: "button", class: "r4c-btn r4c-sm", disabled: k <= 0, onclick: () => step(-1), title: "Previous piece" }, "‹ Previous"),
      E("div", { class: "r4c-count" + (c.flash ? " lit" : ""), "aria-live": "polite" }, E("b", { text: `${k + 1} of ${c.run.length}` }), c.row ? E("span", { text: c.row, title: c.row }) : null),
      E("button", { type: "button", class: "r4c-btn r4c-sm r4c-main", disabled: k >= c.run.length - 1, onclick: () => step(1), title: "Next piece" }, "Next piece ›")) : null;
    const head = E("header", { class: "r4c-head" },
      E("div", { class: "r4c-hl" }, E("div", { class: "r4c-chips" }, E("span", { class: "r4c-chip c-type", text: t }), E("span", { class: "r4c-chip c-" + ({ internal: "wait", client: "rev", wip: "type", approved: "pub", scheduled: "sch", published: "pub", dropped: "chg" })[s], text: LABEL[s] }),
          null),      // Lee, 26 Nov: no "Team only" label (before a piece goes to the client it is ours anyway); the stored flag still allows only "Approve"
        E("h2", { class: "r4c-title", id: "r4tv-title", text: i.title })),
      E("div", { class: "r4c-hr" }, ...(nav ? [nav] : []), E("button", { type: "button", class: "r4c-x", "aria-label": "Close", title: "Close", onclick: () => closeCard() }, ic(SVG.close))));
    // [1 Dec 2026] an email: the inbox line, the Computer / Phone switch and the whole email (R4EM, r4_pages.js); pins as below
    if (isMail(i) && window.R4EM) {
      const r = R4EM.block({ id: i.id, title: i.title, media, slide: c.slide, has: (x) => !!byId(x),
        setSlide: (k2, redraw) => { c.slide = Math.max(0, k2); if (redraw) drawCard(); },
        pins: (bx, mm) => { if (window.R4PIN) R4PIN.attach(bx, { pins: pinsOf(i, mm), placeholder: "Write your comment on this spot", onPost: canAct() && !i.dropped_at ? (x, y, t2) => pinSave(i, mm, x, y, t2) : null }); },
        redraw: () => { if (TV.card && TV.card.id === i.id) { const ch = R4EM.run(i.id, (x) => !!byId(x)); if (ch && TV.card.row !== ch.title) { TV.card.run = ch.ids; TV.card.row = ch.title; } drawCard(); } } });
      const hint = E("p", { class: "r4pin-hint", text: "Click the spot you want to pin a comment on. Press Esc to stop." }); hint.hidden = !(window.R4PIN && R4PIN.on());
      const art = E("div", { class: "r4c-art r4em-art" }, r.el, hint);
      const col = E("div", { class: "r4c-col" }, decisionBox(i), captionBox(i), commentBox(i), toolsBox(i), pinsBox(i, r.m), c.info ? infoBox(i) : null, detailsBox(i));
      const flash = c.flash ? E("div", { class: "r4c-flash", role: "status" }, ic(SVG.check, "r4c-tick"), E("p", {}, E("b", { text: c.flash }))) : null;
      const keepY = card.querySelector(".r4c-col")?.scrollTop || 0;
      card.replaceChildren(head, E("div", { class: "r4c-body" }, flash, E("div", { class: "r4c-split" }, art, col)));
      if (keepY) { const cc = card.querySelector(".r4c-col"); if (cc) cc.scrollTop = keepY; }
      if (TV.ro) { TV.ro.disconnect(); TV.ro = null; }
      return;
    }
    // the artwork
    const art = E("div", { class: "r4c-art" });
    const n = media.length, sl = Math.max(0, Math.min(c.slide, n - 1)), m = media[sl];
    let el;
    try {
      if (!m) el = i.thumb ? E("img", { src: mediaUrl(i.thumb), alt: i.title, decoding: "async" }) : E("div", { class: "r4c-nomedia", text: "No picture yet." });
      else if (m.type === "video") el = E("video", { src: mediaUrl(m.path), poster: m.poster ? mediaUrl(m.poster) : null, controls: true, playsinline: true, preload: "metadata", "aria-label": i.title });
      else if (m.type === "text" || !m.path) el = E("div", { class: "r4c-textart", text: c.cap || i.title });
      else el = E("img", { src: mediaUrl(m.path), alt: i.title + (n > 1 ? `, ${sl + 1} of ${n}` : ""), decoding: "async", draggable: "false" });
    } catch (e) { el = E("div", { class: "r4c-nomedia", text: "No picture yet." }); }
    const box = E("div", { class: "r4c-fit r4tv-fit" }, el);
    const rb = (dir, label, fn, dis) => E("button", { type: "button", class: "r4c-round r4c-" + dir, "aria-label": label, title: label, disabled: !!dis, onclick: fn }, ic(dir === "prev" ? SVG.left : SVG.right));
    if (n > 1) box.append(rb("prev", "Previous slide", () => { c.slide = sl - 1; drawCard(); }, sl <= 0), rb("next", "Next slide", () => { c.slide = sl + 1; drawCard(); }, sl >= n - 1));
    art.append(E("div", { class: "r4c-stage r4tv-stage" }, box));
    const hint = E("p", { class: "r4pin-hint", text: "Click the spot you want to pin a comment on. Press Esc to stop." }); hint.hidden = !(window.R4PIN && R4PIN.on()); art.append(hint);
    if (window.R4PIN && m && m.type === "image") R4PIN.attach(box, { pins: pinsOf(i, m), placeholder: "Write your comment on this spot", onPost: canAct() && !i.dropped_at ? (x, y, t) => pinSave(i, m, x, y, t) : null });
    if (n > 1) art.append(E("p", { class: "r4c-under", text: `${sl + 1} of ${n}` + (m && m.label ? " · " + String(m.label).replace(/^\s*\d+[\s.:)-]+/, "") : "") }));
    // the right column: the decision, a comment, the tools, the details, the caption
    const col = E("div", { class: "r4c-col" }, decisionBox(i), captionBox(i), commentBox(i), toolsBox(i), pinsBox(i, m), c.info ? infoBox(i) : null, detailsBox(i));
    const flash = c.flash ? E("div", { class: "r4c-flash", role: "status" }, ic(SVG.check, "r4c-tick"), E("p", {}, E("b", { text: c.flash }))) : null;
    const keepY = card.querySelector(".r4c-col")?.scrollTop || 0;
    card.replaceChildren(head, E("div", { class: "r4c-body" }, flash, E("div", { class: "r4c-split" }, art, col)));
    if (keepY) { const cc = card.querySelector(".r4c-col"); if (cc) cc.scrollTop = keepY; }
    // the picture's box takes the picture's own shape and fits the space (as the client's card does)
    let ratio = m && m.width && m.height ? m.height / m.width : m && m.type === "video" ? 16 / 9 : 1.25;
    const stage = art.querySelector(".r4tv-stage");
    const fit = () => { const W_ = stage.clientWidth, H_ = stage.clientHeight; if (W_ < 40 || H_ < 40) return; const hh = Math.max(60, Math.min(H_, W_ * ratio)); box.style.height = Math.floor(hh) + "px"; box.style.width = Math.floor(hh / ratio) + "px"; };
    if (el.tagName === "IMG") el.addEventListener("load", () => { if (el.naturalWidth) { ratio = el.naturalHeight / el.naturalWidth; fit(); } }, { once: true });
    if (TV.ro) TV.ro.disconnect();
    if ("ResizeObserver" in window) { TV.ro = new ResizeObserver(fit); TV.ro.observe(stage); }
    requestAnimationFrame(fit);
  }
  const canAct = () => { try { return teamCard() && !TEAM.client && !!TEAM.sb; } catch (e) { return false; } };      // only a signed-in editor (the database checks it again)
  function decisionBox(i) {
    const c = TV.card, s = cs6(i), who = cname();
    const btn = (kind, label, main, fn) => E("button", { type: "button", class: "r4c-btn" + (main ? " r4c-main" : ""), "data-act": kind, disabled: !canAct() || !!c.busy, onclick: fn || (() => run(kind)) }, label);
    if (c.mode === "move") {
      return E("section", { class: "r4c-box r4c-answer r4tv-ask", role: "alertdialog", "aria-label": "Move to client review" },
        E("p", { class: "r4c-lead" }, E("b", { text: `Move “${i.title}” to client review?` })),
        E("p", { class: "r4tv-asks", text: nw(`${who} will see it straight away and be asked to approve it. You can pull it back while they have not answered.`) }),
        E("div", { class: "r4c-row" }, btn("move-yes", "Yes, move it", true, () => run("move")), btn("move-no", "Cancel", false, () => { c.mode = ""; drawCard(); })),
        E("p", { class: "r4c-status", role: "status", "aria-live": "polite" }));
    }
    const kids = [];
    let lead = "";
    if (s === "dropped") lead = "This piece was dropped. Put it back from its tile's ⋯ menu, under Dropped.";
    else if (WACT.move.can(i)) lead = `Waiting for you. Move it in front of ${who}, or approve it and keep it with us.`;
    else if (WACT.ok.can(i)) lead = "One of our own checks. Approve it, or comment to send it back to the team.";
    else if (WACT.pull.can(i)) lead = `With ${who}, waiting for their answer.`;
    else if (s === "wip") lead = "We're working on it. A comment goes to the session that made it.";
    else if (s === "approved") lead = i.noclient ? "Approved, and kept with us (the client was skipped)." : `Approved${i.stage === "approved" && i.audience !== "team" ? " by " + who : ""}. Ready to schedule.`;
    else if (s === "scheduled") lead = "Scheduled to go out.";
    else if (s === "published") lead = "Published.";
    if (s !== "dropped") {
      if (WACT.move.can(i)) kids.push(btn("move", "Move to client review", true, () => { c.mode = "move"; drawCard(); setTimeout(() => document.querySelector("#r4tvc [data-act=move-yes]")?.focus(), 30); }));
      if (WACT.skip.can(i)) kids.push(btn("skip", "Approve, skip client", !WACT.move.can(i)));
      if (WACT.ok.can(i)) kids.push(btn("ok", "Approve", true));
      if (WACT.pull.can(i)) kids.push(btn("pull", "Pull back from client review", false));
    }
    return E("section", { class: "r4c-box r4c-answer", "aria-label": "Your decision" },
      E("p", { class: "r4c-lead" }, E("b", { text: nw(lead) })),
      kids.length ? E("div", { class: "r4c-row r4tv-row" }, ...kids) : null,
      canAct() ? null : E("p", { class: "r4tv-asks", text: "Only a signed-in M7Alpha editor can do this." }),
      E("p", { class: "r4c-status", role: "status", "aria-live": "polite" }));
  }
  function commentBox(i) {
    try { if (!WACT.comment.can(i) || i.dropped_at) return null; } catch (e) { return null; }
    const ta = E("textarea", { class: "r4c-ta", rows: "3", maxlength: "5000", placeholder: "Write a comment. It goes to the session that made this piece.", "aria-label": "Your comment on " + i.title });
    const send = E("button", { type: "button", class: "r4c-btn", "data-act": "comment", disabled: !canAct(), onclick: () => { const v = ta.value.trim(); if (!v) { say("Write the comment first."); ta.focus(); return; } run("comment", { comment: v.slice(0, 5000) }); } }, "Send the comment");
    return E("section", { class: "r4c-box r4tv-cmt", "aria-label": "Comment" }, E("h3", { text: "Comment" }), ta,
      E("div", { class: "r4c-row" }, send, E("span", { class: "r4tv-hint", text: nw("A comment counts as a change: the piece goes back to the team.") })));
  }
  function toolsBox(i) {
    const c = TV.card, team = i.audience === "team";
    const tool = (key, icon, label, title, fn, o) => E(o && o.href ? "a" : "button", Object.assign({ class: "r4tv-tool", "data-tool": key, title, "aria-label": title, onclick: fn },
      o && o.href ? { href: o.href, target: "_blank", rel: "noopener" } : { type: "button" }, o && o.pressed != null ? { "aria-pressed": String(o.pressed) } : {}, o && o.dis ? { disabled: true } : {}), ic(icon, "r4tv-ti"), E("span", { text: label }));
    const list = [
      // Lee, 26 Nov 2026: Draw and Fix caption are gone from our view; Pin and Edit caption work here, in this card
      tool("pin", SVG.pin, (window.R4PIN && R4PIN.on()) ? "Done pinning" : "Pin", "Pin a comment on the artwork (C)", () => { if (window.R4PIN) R4PIN.toggle(); }, { pressed: !!(window.R4PIN && R4PIN.on()), dis: !canAct() || !!i.dropped_at || !((i.media || []).some((x) => x.type === "image")) }),
      tool("caption", SVG.caption, c.capEdit != null ? "Editing" : "Edit caption", "Edit the caption here", () => { if (c.cap == null) return; c.capEdit = c.capEdit != null ? null : String(c.cap || ""); drawCard(); setTimeout(() => document.querySelector("#r4tvc .r4tv-capta")?.focus(), 30); }, { pressed: c.capEdit != null, dis: !canAct() || !!i.dropped_at || c.cap == null }),
      tool("archive", SVG.archive, isArch(i) ? "Bring back" : "Archive", isArch(i) ? "Bring it back from the archive" : "Put it in the archive (only our team sees the archive)",
        () => archiveSet([i], !isArch(i)), { dis: !canAct() }),
      tool("info", SVG.info, "More info", "More info: the title, version and batch", () => { c.info = !c.info; drawCard(); }, { pressed: !!c.info }),
      tool("link", SVG.link, "Copy link", "Copy the client's link to this piece", (e) => copyLink(i, e.currentTarget)),
      i.figma_url ? tool("figma", SVG.figma, "Open in Figma", "Open in Figma", null, { href: i.figma_url }) : tool("figma", SVG.figma, "Figma", "No Figma link saved for this piece yet", () => say("No Figma link saved for this piece yet."), { dis: false }),
      i.figma_url ? tool("told", SVG.told, "Edited in Figma", "Edited in Figma: tell the session I edited it in Figma", (e) => figmaTold(i, e.currentTarget), { dis: !canAct() || !!i.dropped_at }) : null,
    ].filter(Boolean);
    return E("section", { class: "r4c-box r4tv-tools", "aria-label": "Tools" }, E("h3", { text: "Tools" }), E("div", { class: "r4tv-tgrid" }, ...list),
      );
  }
  function infoBox(i) {
    const rows = [["Title", i.title], ["Version", String(i.version || 1)], ["Batch", i.batch || ""], ["Uploaded", i.created_at ? dayLabel(i.created_at) : ""],
      ["Date", i.post_date ? dayLabel(i.post_date) + (i.date_confirmed === false ? " (to be confirmed)" : "") : ""], ["Subject", i.subject || ""],
      ["Our check", chk(i) ? "Yes, a proof or check we made for ourselves" : ""], ["Why dropped", i.dropped_why || ""]].filter((r) => r[1]);
    return E("section", { class: "r4c-box r4c-details r4tv-info", "aria-label": "More info" }, E("h3", { text: "More info" }), E("dl", { class: "r4c-dl" }, ...rows.flatMap(([a, b]) => [E("dt", { text: a }), E("dd", { text: b })])));
  }
  function detailsBox(i) {
    const s = cs6(i);
    const rows = [["Stage", LABEL[s] + (i.noclient ? " (skipped the client)" : "")], ["Goes out", dateOf(i) ? dayLabel(dateOf(i)) + (i.date_confirmed === false && !i.scheduled_for ? ", to be confirmed" : "") : ""],
      ["Type", typeOfW(i)], ["How it runs", PROMO[i.promo] || ""], ["Campaign", i.campaign || ""]].filter((r) => r[1]);
    return E("section", { class: "r4c-box r4c-details", "aria-label": "Details" }, E("dl", { class: "r4c-dl" }, ...rows.flatMap(([a, b]) => [E("dt", { text: a }), E("dd", { text: b })])));
  }
  function pinsBox(i, m) {
    if (!window.R4PIN || !m || m.type !== "image") return null;
    const list = pinsOf(i, m); if (!list.length) return null;
    return E("section", { class: "r4c-box r4pin-listbox", "aria-label": "Pins on the artwork" }, E("h3", { text: `Pins on this ${(i.media || []).length > 1 ? "slide" : "picture"} (${list.length})` }),
      E("ol", { class: "r4pin-list" }, ...list.map((q, k) => E("li", {}, E("button", { type: "button", class: "r4pin-li", onclick: () => R4PIN.highlight(k + 1) },
        E("i", { text: String(k + 1) }), E("span", {}, E("b", { text: q.text || "(no words)" }), E("small", { text: [q.who, q.when ? dayLabel(q.when) : ""].filter(Boolean).join(" · ") })))))));
  }
  // Edit caption, here in the card: saved as Release 3's Edit caption saves it (its send(): a "change" note whose marks
  // carry text_edit, the comment "I edited the caption."), so the session makes the new version
  async function capSave(i, btn) {
    const c = TV.card, ta = document.querySelector("#r4tvc .r4tv-capta"); if (!c || !ta) return;
    const v = ta.value; c.capEdit = v;
    if (v.trim() === String(c.cap || "").trim()) { c.capEdit = null; drawCard(); return; }
    btn.disabled = true; btn.textContent = "Saving…";
    try {
      const m = (i.media || [])[Math.max(0, Math.min(c.slide, (i.media || []).length - 1))] || { id: "text" };
      await teamNote(i, m.id || "text", "change", "I edited the caption.", { text_edit: v }, { edited: true });
      c.capEdit = null; c.flash = "Caption change sent. The session will make the new version with your words."; c.capFor = null; readCaption(i); drawCard();
    } catch (e) { btn.disabled = false; btn.textContent = "Save"; say("That didn't save: " + e.message, "err"); }
  }
  function captionBox(i) {
    const c = TV.card;
    if (c.capEdit != null) {
      const ta = E("textarea", { class: "r4c-ta r4tv-capta", rows: "9", maxlength: "10000", "aria-label": "Caption" }); ta.value = c.capEdit;
      ta.addEventListener("input", () => { c.capEdit = ta.value; });
      ta.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); c.capEdit = null; drawCard(); } });
      const save = E("button", { type: "button", class: "r4c-btn r4c-sm r4c-main", "data-act": "cap-save", onclick: (e) => capSave(i, e.currentTarget) }, "Save");
      return E("section", { class: "r4c-box r4c-caption r4tv-capedit" }, E("h3", { text: "Edit the caption" }), ta,
        E("p", { class: "r4tv-hint", text: nw("Saving sends your words as a change, so the session makes the new version.") }),
        E("div", { class: "r4c-row" }, save, E("button", { type: "button", class: "r4c-btn r4c-sm", "data-act": "cap-cancel", onclick: () => { c.capEdit = null; drawCard(); } }, "Cancel")));
    }
    if (c.cap == null) return E("section", { class: "r4c-box r4c-caption" }, E("h3", { text: "Caption" }), E("p", { class: "r4c-captext r4tv-dim", text: "Loading the caption…" }));
    let t = String(c.cap || "");
    try { t = typeof mainCaption === "function" ? mainCaption(t) : t.trim(); } catch (e) {}
    t = String(t || "").replace(/^\s{0,3}#{1,6}\s+/gm, "").replace(/\[pic:[^\]]*\]/g, "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\n{3,}/g, "\n\n").trim();
    const ad = /^(advert|ad|promo|promotional)$/i.test(String(i.promo || ""));
    if (!t) return E("section", { class: "r4c-box r4c-caption" }, E("h3", { text: ad ? "Advert text" : "Caption" }), E("p", { class: "r4c-captext r4tv-dim", text: "No caption on this piece." }));
    const txt = E("p", { class: "r4c-captext", text: t });
    const sec = E("section", { class: "r4c-box r4c-caption" }, E("h3", { text: ad ? "Advert text" : "Caption" }), txt);
    const more = E("button", { type: "button", class: "r4c-more", hidden: true, "aria-expanded": "false", onclick: () => { const on = sec.classList.toggle("open"); more.textContent = on ? "Show less" : "Read all"; more.setAttribute("aria-expanded", String(on)); } }, "Read all");
    sec.append(more);
    requestAnimationFrame(() => { if (txt.scrollHeight > txt.clientHeight + 4) more.hidden = false; else sec.classList.add("open"); });
    return sec;
  }
  // Copy link: the same address Release 3's card copies (the client's link to this piece), and the same warnings
  // Copy link: the client's own address for a piece the client can see; our board's address (behind our sign-in) for one
  // they cannot see yet (work in progress, Internal review, team-only, dropped), which their page could never open
  const BOARD_URL = "https://m7alpha-board.pages.dev/";
  const clientSees = (i) => !i.dropped_at && i.audience !== "team" && ["needs_client", "approved"].includes(i.stage);
  async function copyLink(i, b) {
    const theirs = clientSees(i);
    const u = `${theirs ? CLIENT_URL : BOARD_URL}?c=${encodeURIComponent(S.code)}&p=${i.id.slice(0, 8)}`;
    const lab = b && b.querySelector("span:last-child"); const was = lab ? lab.textContent : "";
    const ok = await copyText(u);
    if (lab) { lab.textContent = ok ? (theirs ? "Client link copied" : "Team link copied") : was; setTimeout(() => { if (lab.isConnected) lab.textContent = was; }, 2500); }
    say(!ok ? "" : theirs ? `Client link copied: ${cname()} can open it.` : "Team link copied: it opens on our board, behind the M7Alpha sign-in. The client can't see this piece yet.");
  }
  // a tool that lives in Release 3's own card: open that card on this piece (the page's own window) and press the tool there
  function inFrame(i, labels) {
    const c = TV.card; if (!c || !canAct()) return;
    const want = labels.split("|");
    TV.back = { id: i.id, run: c.run, row: c.row, slide: c.slide };
    closeCard({ quiet: true });
    TV.frame = true;
    try { baseOpenWork(i); } finally { TV.frame = false; }
    const t0 = Date.now();
    const press = () => {
      const fr = document.querySelector("#wover iframe"); if (!fr) return;
      let b = null;
      try { b = [...fr.contentDocument.querySelectorAll(".toolstrip .tsb")].find((x) => want.includes((x.querySelector(".tsl") || {}).textContent?.trim())); } catch (e) {}
      if (b) { if (b.getAttribute("aria-pressed") !== "true" || want[0] === "Team only") b.click(); return; }
      if (Date.now() - t0 < 20000) setTimeout(press, 250);
    };
    setTimeout(press, 600);
  }
  // one save, through the page's own function (workRun): the same stored note as the tile's buttons and its ⋯ menu
  async function run(kind, opt) {
    const c = TV.card, i = curPiece(); if (!c || !i || c.busy) return;
    if (!canAct()) { say("Only a signed-in M7Alpha editor can do this."); return; }
    if (kind === "move" && c.mode !== "move") { c.mode = "move"; drawCard(); return; }      // Move always asks first, naming the client
    c.busy = true; c.mode = ""; drawCard(); say("Saving…");
    const before = { stage: cs6(i) };
    try { await workRun(kind, [i], opt || {}); } catch (e) {}
    c.busy = false;
    if (!TV.card || TV.card !== c) return;      // another piece was opened meanwhile: stay on it
    // workRun says how it went in the page's own message at the bottom: "That stopped part-way…" or "Nothing to do…"
    // when nothing was saved (it saves nothing for a piece that moved on meanwhile)
    const told = (document.getElementById("toast")?.textContent || "").trim();
    const did = { move: "Moved to client review", skip: "Approved, skipped the client", ok: "Approved", pull: "Pulled back from client review", comment: "Comment saved" }[kind] || "Saved";
    // [30 Nov 2026] "…didn't save. Please try again." (the team-only switch failing, above) is a failure too. It was
    // missed here, so the card said "Moved to client review" and went on to the next piece while nothing had been saved.
    if (/^(That stopped|Nothing to do)|didn.t save\. Please try again/.test(told)) { drawCard(); say(nw(told), "err"); return; }
    // on to the next piece in the row, as the client's card does
    const k = c.run.indexOf(i.id), next = c.run.slice(k + 1).concat(c.run.slice(0, k)).find((x) => x !== i.id && byId(x) && (TV.cs.stage === "all" || TV.cs.stage === "link" || TV.cs.stage === "ids" || cs6(byId(x)) === before.stage));
    if (kind !== "comment" && next) { open(next, { run: c.run, row: c.row, flash: `${did}: ${i.title}. You're now on the next piece, ${c.run.indexOf(next) + 1} of ${c.run.length}.` }); return; }
    TV.card.flash = kind === "comment" ? `${did}: ${i.title}.` : `${did}: ${i.title}. That was the last one in this row.`;
    drawCard();
  }
  addEventListener("keydown", (e) => {
    if (!TV.card || !document.getElementById("r4tvc")) return;
    if (e.target && e.target.closest && e.target.closest("textarea, input")) { if (e.key === "Escape") { e.target.blur(); e.preventDefault(); } return; }
    const m = document.getElementById("modal"); if (m && !m.hidden) return;
    if (e.key === "Escape") { if (TV.card.mode) { TV.card.mode = ""; drawCard(); } else closeCard(); e.preventDefault(); e.stopPropagation(); }
    else if (e.key === "ArrowDown" || e.key === "PageDown") { step(1); e.preventDefault(); }
    else if (e.key === "ArrowUp" || e.key === "PageUp") { step(-1); e.preventDefault(); }
    else if (e.key === "ArrowRight") { const i = curPiece(); if (i && (i.media || []).length > 1 && TV.card.slide < i.media.length - 1) { TV.card.slide++; drawCard(); } }
    else if (e.key === "ArrowLeft") { if (TV.card.slide > 0) { TV.card.slide--; drawCard(); } }
  }, true);

  // ---------- [2 Dec 2026] the Internal workspace ----------
  // Lee, 2 Dec 2026: "We are splitting 'M7Alpha' to two, one that treats 'M7Alpha' as a distinct client, with its own
  // marketing, and one we will name 'Internal' ... where all the tasks for clients can be seen together in one page ... The
  // live sessions dashboard will become a page in this 'internal view'. Its homepage will give me daily overview of tasks
  // that are in progress across clients ... It will not have a distinct 'content page'."
  // - Signed-in editors only, on a laptop: wsOn() needs our team view (teamOn: the board's sign-in, an editor, not our
  //   Client view, 901 px and wider). On a client link, in our Client view or on a phone, ?ws=internal is ignored.
  // - Reached from the client switcher ("Internal", at the top under "M7Alpha team") or the address ?ws=internal, with
  //   &page=tasks | sessions | calendar | home. The page still loads one client underneath (the shell needs one); the
  //   workspace never shows it. The last workspace used is kept in this browser ("m7r-ws", and "m7r-ws-c" the client
  //   loaded underneath), so a bare address on the board opens Internal again.
  // - Menu: Home, Tasks, Calendar, Sessions. Data: window.M7Tasks.overview() (Home, Calendar), M7Tasks.renderAll(el, ctx)
  //   (Tasks), M7Tasks.openTask(id); each missing or failing part says "This arrives with the next update".
  const WSQ = new URLSearchParams(location.search);
  const WS = { want: WSQ.get("ws") === "internal", ovP: null, ovAt: 0, cal: null, remembered: false };
  function wsOn() { return !!WS.want && teamOn(); }
  // [E5, 3 Dec 2026] Sessions is for the board's owner only (setup_43: is_board_owner(), Lee only; index.html keeps the
  // answer as TEAM.owner). Anyone else on the team sees no Sessions anywhere: no button, no page (page=sessions opens
  // Home), no session counts or "Sessions waiting on you" on Home, no session labels on tasks, no tasks panel.
  const sessOwner = () => { try { return TEAM.owner === true; } catch (e) { return false; } };
  const wsAsked = () => String(new URLSearchParams(location.search).get("page") || "").toLowerCase();
  const wsPage = () => { const p = wsAsked(); return ["tasks", "calendar", "reports"].includes(p) || (["sessions", "accounts"].includes(p) && sessOwner()) ? p : "home"; };
  const wsStore = (k, v) => { try { if (v === undefined) return store.get(k); store.set(k, v); } catch (e) { return null; } };
  function wsRemember() {          // the last workspace used, once per page load, only for our own team view
    if (WS.remembered) return; WS.remembered = true;
    wsStore("m7r-ws", wsOn() ? "internal" : "client");
    if (wsOn()) { try { wsStore("m7r-ws-c", S.code); } catch (e) {} }
  }
  // a bare address on the board (no client) opens the workspace used last; ?ws=internal with no client loads one underneath
  try {
    if (!WSQ.get("c") && !WSQ.get("u") && !WSQ.get("in") && !location.hash.slice(1)) {
      const wantWs = WS.want || (ON_BOARD && wsStore("m7r-ws") === "internal"), lastC = wsStore("m7r-ws-c");
      if (wantWs && lastC) location.replace("?c=" + encodeURIComponent(lastC) + "&ws=internal" + (WSQ.get("page") ? "&page=" + encodeURIComponent(WSQ.get("page")) : ""));
      else if (wantWs) {
        WS.want = true;
        const baseTB = renderTeamBar;
        renderTeamBar = function () {
          try { if (!S.code && TEAM.on && !TEAM.client && (TEAM.clients || []).length) {
            const c = TEAM.clients.find((x) => /m7alpha/i.test(x.name || "")) || TEAM.clients[0];
            location.replace("?c=" + encodeURIComponent(c.link_code) + "&ws=internal" + (WSQ.get("page") ? "&page=" + encodeURIComponent(WSQ.get("page")) : "")); return; } } catch (e) {}
          return baseTB.apply(this, arguments);
        };
      }
    }
  } catch (e) { console.warn("R4-ws start", e); }
  function wsEnter() { wsStore("m7r-ws", "internal"); try { wsStore("m7r-ws-c", S.code); wsStore("m7r-ws-back", { search: location.search, name: String(S.data.client.name || "") }); } catch (e) {} location.search = "?c=" + encodeURIComponent(S.code) + "&ws=internal"; }
  function wsLeave(code) { wsStore("m7r-ws", "client"); wsStore("m7r-ws-back", null); location.search = "?c=" + encodeURIComponent(code); }
  function wsOpenClient(code, stage) { if (!code) return; wsStore("m7r-ws", "client"); wsStore("m7r-ws-back", null); location.search = "?c=" + encodeURIComponent(code) + "&page=content" + (stage && stage !== "internal" ? "&stage=" + stage : ""); }
  function wsGo(pg) {          // the workspace's own menu
    try { R4.setUrl({ page: pg === "home" ? null : pg, row: null, open: null }, "push"); } catch (e) {}
    wsShow();
    try { window.scrollTo(0, 0); } catch (e) {}
  }
  function wsShow() {
    try { R4.page = wsPage() === "calendar" ? "calendar" : "home"; } catch (e) {}
    const app = document.getElementById("app"); if (app) R4P.render(R4.page || "home", app, {});
    try { renderSideNav(); } catch (e) {}
  }
  // [D1, 3 Dec 2026] the narrow menu's one panel (r4_shell.js) draws its own list: it asks here whether "Internal" shows,
  // whether it is the current place, and how to go in and out (the same as the old drop-down below, kept for phones)
  window.R4WSM = { show: () => teamOn() || wsOn(), here: () => wsOn(), enter: () => wsEnter(), leave: (code) => wsLeave(code) };
  // the client switcher (index.html's teamBrandMenu): "Internal" at the very top under "M7Alpha team"; in the workspace no
  // client is marked as current, and each client opens its own studio
  try {
    const baseTBM = teamBrandMenu;
    teamBrandMenu = function (e) {
      const had = !!document.getElementById("brandmenu");
      const out = baseTBM.apply(this, arguments);
      if (had || !teamOn() && !wsOn()) return out;
      try {
        const m = document.getElementById("brandmenu"); if (!m) return out;
        const tick = (() => { try { return TICK; } catch (x) { return ""; } })();
        const here = wsOn();
        const a = E("a", { role: "menuitem", class: "r4ws-mi", href: "?c=" + encodeURIComponent(S.code) + "&ws=internal", "aria-current": here ? "page" : null,
          onclick: (ev) => { ev.preventDefault(); if (here) brandMenuClose(); else wsEnter(); } },
          E("span", { class: "tm-n" }, E("span", { text: "Internal" }), E("small", { text: sessOwner() ? "Every client's tasks, the sessions and today" : "Every client's tasks and today" })), here ? E("i", { html: tick }) : null);
        m.prepend(E("div", { class: "lab", text: "M7Alpha team" }), a, E("div", { class: "r4ws-mlsep", "aria-hidden": "true" }));
        if (here) m.querySelectorAll(".tm-list a").forEach((x) => {
          const code = new URLSearchParams(String(x.getAttribute("href") || "").replace(/^\?/, "")).get("c");
          const y = x.cloneNode(true); y.removeAttribute("aria-current"); y.querySelector(":scope > i")?.remove();
          y.addEventListener("click", (ev) => { ev.preventDefault(); if (code) wsLeave(code); });
          x.replaceWith(y);
        });
        if (here) a.focus();
      } catch (er) { console.warn("R4-ws switcher", er); }
      return out;
    };
  } catch (e) {}

  // what M7Tasks gives (the Tasks part, panel_tasks.js), read at most once a minute; anything missing or failing is null
  function wsOverview(force) {
    const M = window.M7Tasks;
    if (!M || typeof M.overview !== "function") return Promise.resolve(null);
    if (!force && WS.ovP && Date.now() - WS.ovAt < 60000) return WS.ovP;
    WS.ovAt = Date.now();
    WS.ovP = Promise.resolve().then(() => M.overview()).then((d) => {
      if (!d || typeof d !== "object") return null;
      // [setup_40] which client code is the "Internal" row (our own tasks): the overview's clients say so ("internal")
      try { WS.ours = new Set(wsArr(d.clients).filter((c) => c && c.internal === true && c.code).map((c) => c.code)); } catch (e) {}
      return d;
    }, () => null);
    return WS.ovP;
  }
  function wsOpenTask(id) { try { if (window.M7Tasks && typeof M7Tasks.openTask === "function") return M7Tasks.openTask(id); } catch (e) { console.warn("R4-ws task", e); } wsGo("tasks"); }
  function wsCtx() {          // what the panels get (index.html's PCTX), with no client: the all-clients sheet
    let base = {}; try { base = PCTX; } catch (e) {}
    try { return Object.create(base, { code: { get: () => null }, clientName: { get: () => "" }, internal: { value: true }, allClients: { value: true } }); } catch (e) { return base; }
  }
  const wsArr = (x) => (Array.isArray(x) ? x : []);
  const wsN = (x) => (isFinite(+x) && +x > 0 ? Math.round(+x) : 0);
  const wsMin = (m) => { m = wsN(m); if (!m) return "0m"; const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`; };
  const wsSince = (iso) => {
    if (!iso) return ""; const d = new Date(iso); if (isNaN(d)) return "";
    return iso2(d) === iso2(new Date()) ? "since " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "since " + dayLabel(iso2(d));
  };
  const iso2 = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const WSC = ["#2B6C73", "#4A5A78", "#5E8F2C", "#B8574A", "#7A5AA8", "#A8742A", "#3D7CC9", "#C2621A"];
  const wsColour = (k) => { let s = 0; for (const c of String(k || "")) s = (s * 31 + c.charCodeAt(0)) >>> 0; return WSC[s % WSC.length]; };
  const wsCalm = (t) => E("div", { class: "r4p-card r4ws-calm" }, E("span", { text: t }));
  const wsSec = (title, note) => E("div", { class: "r4p-sec" }, E("span", { text: title }), note ? E("em", { text: note }) : null);
  // Home, built around three questions (Lee's refinement, 2 Dec 2026: the old sheet's seven lists, merged now that it is our
  // own system): what needs me, what is moving, what is stuck; then a slim "Today" strip and every client at a glance
  // [setup_40] a task's client as Home and the Calendar name it: a task on the "Internal" row is "M7Alpha team"; an
  // internal task of a real client keeps that client's name (t.internal only means the client doesn't see it)
  const wsOurs = (code) => { if (!code) return false; try { if (TEAM.internal && TEAM.internal.link_code === code) return true; } catch (e) {} return !!(WS.ours && WS.ours.has(code)); };
  const wsCl = (t) => (wsOurs(t.client_code) ? "M7Alpha team" : t.client_name || (t.internal ? "M7Alpha team" : "No client"));
  const wsDayN = (iso) => { if (!iso) return null; const d = new Date(String(iso).slice(0, 10) + "T12:00:00"); if (isNaN(d)) return null; return Math.round((d - new Date(iso2(new Date()) + "T12:00:00")) / 864e5); };
  const wsAge = (iso) => { if (!iso) return null; const d = new Date(iso); if (isNaN(d)) return null; return Math.max(0, Math.floor((Date.now() - d.getTime()) / 864e5)); };
  const wsMine = (t) => { const me = String(TEAM.me || "").trim().toLowerCase(), a = String(t.assignee || "").trim().toLowerCase(); return !!me && !!a && (a === me || a.split(/\s+/)[0] === me); };
  const wsDays = (n) => (n === 1 ? "1 day" : `${n} days`);
  // a marker: the words and their colour ("chg" red, "wait" amber, "plan" plain, "pub" green)
  const wsMark = (text, tone) => E("span", { class: "r4p-chip r4p-c-" + tone + " r4ws-mark", text });
  function wsDueMark(t) {
    const n = wsDayN(t.due_on); if (n == null) return null;
    if (n < 0) return wsMark(-n === 1 ? "1 day late" : `${-n} days late`, "chg");
    if (n === 0) return wsMark("Today", "wait");
    return wsMark(n < 7 ? WD[new Date(String(t.due_on).slice(0, 10) + "T12:00:00").getDay()] : dayLabel(String(t.due_on).slice(0, 10)), "plan");
  }
  const wsWaitMark = (days) => (days == null ? null : wsMark(wsDays(days), days >= 10 ? "chg" : days >= 5 ? "wait" : "plan"));
  // one row: a coloured dot for the client, what it is, small words under it, a marker, and one button
  function wsRow(o) {
    return E("div", { class: "r4ws-row" + (o.cls ? " " + o.cls : ""), "data-task": o.task != null ? String(o.task) : null, "data-client": o.client || null },
      E("span", { class: "r4ws-dot", style: `background:${wsColour(o.colour)}`, "aria-hidden": "true" }),
      E("span", { class: "r4ws-rt" }, E("b", { text: o.what }), o.sub || o.pill ? E("small", {}, o.sub || "", o.pill || null) : null),
      o.mark || null,
      E("button", { type: "button", class: "r4p-btn r4p-sm" + (o.main ? " r4p-dark" : ""), onclick: o.act, "aria-label": o.label || o.btn + ": " + o.what }, o.btn));
  }
  const wsTaskRow = (t, o) => wsRow(Object.assign({ colour: t.client_code || t.client_name, what: String(t.title || "Task"), task: t.id, btn: "Open", act: () => wsOpenTask(t.id),
    label: `Open the task: ${wsCl(t)}, ${t.title || "Task"}` }, o || {}));
  const wsBox = (rows, cls) => E("div", { class: "r4p-card r4ws-box" + (cls ? " " + cls : "") }, ...rows);
  const wsOneLine = (t) => E("p", { class: "r4ws-quiet", text: t });
  // [2 Dec 2026, round 3] the piece of work a task is a step of (studio_internal_overview's work_name), named beside it
  const wsWork = (t) => (t && t.work_name ? String(t.work_name) : "");
  // [2 Dec 2026, round 3] "Waiting on your yes", at the very top of Home: every email, advert or post that waits only on
  // Lee's final yes, oldest first, from the overview's waiting_yes; rows and their buttons are panel_tasks.js's M7Yes.row.
  // null = not there yet ("This arrives with the next update."); none = one calm line.
  function wsYesSec(list) {
    const M = window.M7Yes;
    const sec = E("section", { class: "r4ws-sec r4ws-yes", "aria-label": "Waiting on your yes" },
      E("h2", { class: "r4ws-h" }, "Waiting on your yes", list && list.length ? E("em", { class: "r4ws-yesn", text: String(list.length) }) : null));
    if (!Array.isArray(list) || !M || typeof M.row !== "function") { sec.append(wsOneLine("This arrives with the next update.")); return sec; }
    if (!list.length) { sec.append(wsOneLine("Nothing waits on your yes. Every email, advert and post you were asked about has gone out or been dropped.")); return sec; }
    const after = () => { WS.ovP = null; wsShow(); };
    sec.append(E("div", { class: "r4p-card r4ws-box tk-yeslist", role: "list" }, ...list.slice().sort((a, b) => String(a.opened_at).localeCompare(String(b.opened_at))).map((y) => M.row(y, { after }))));
    return sec;
  }
  // the number beside Home in the workspace's menu ("Home 2"): what waits on Lee's yes
  function wsYesBadge(list) {
    WS.yesN = Array.isArray(list) ? list.length : 0;
    const b = document.querySelector('#sidenav .r4-nav .r4ws-item[data-key="home"]'); if (!b) return;
    b.querySelector(".r4-n")?.remove();
    if (WS.yesN) b.append(E("em", { class: "r4-n", text: String(WS.yesN), "aria-label": `${WS.yesN} waiting on your yes` }));
  }
  // [2 Dec 2026, round 5] "New from clients" on Internal Home (Lee: activity notes inside the workspace, not by email):
  // client comments and ticks on tasks, newest first. Read straight from studio_events (kinds task_comment and task_done,
  // made on a client's link: via personal or shared; our own actions have no via), the last 14 days, at most 30. A
  // signed-in editor may read the table (setup_24's editors_all policy, checked live 2 Dec 2026); nobody else can. Read at
  // most once a minute. null = it could not be read: the section says so in one quiet line.
  // "New": newer than the newest update this browser showed on an earlier visit (kept in "m7r-ws-news-seen"). The mark
  // stays for this whole visit; the newest time shown is stored for the next one. On a first visit, the last 3 days are new.
  function wsNews(force) {
    if (!force && WS.nwP && Date.now() - WS.nwAt < 60000) return WS.nwP;
    WS.nwAt = Date.now();
    WS.nwP = Promise.resolve().then(async () => {
      if (!wsOn() || !TEAM.sb) return null;
      const since = new Date(Date.now() - 14 * 864e5).toISOString();
      const r = await TEAM.sb.from("studio_events").select("id,client_id,kind,ref_id,summary,via,created_at")
        .in("kind", ["task_comment", "task_done"]).in("via", ["personal", "shared"]).gte("created_at", since)
        .order("created_at", { ascending: false }).limit(30);
      return r && !r.error && Array.isArray(r.data) ? r.data.filter((e) => e && e.id != null && e.created_at) : null;
    }).catch(() => null);
    return WS.nwP;
  }
  const wsWhen = (iso) => { const d = new Date(iso); if (isNaN(d)) return ""; const t = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const n = wsDayN(iso2(d)); return n === 0 ? "today " + t : n === -1 ? "yesterday " + t : dayLabel(iso2(d)) + " " + t; };
  const wsClientOf = (id) => { try { const c = (TEAM.clients || []).find((x) => x.id === id) || (TEAM.internal && TEAM.internal.id === id ? TEAM.internal : null); return c || null; } catch (e) { return null; } };
  function wsNewsFill(sec, rows) {
    sec.querySelector(".r4ws-newsbody")?.remove();
    const host = E("div", { class: "r4ws-newsbody" }); sec.append(host);
    if (!Array.isArray(rows)) { host.append(wsOneLine("Client updates could not be read just now. They will show here when they can.")); return; }
    if (!rows.length) { host.append(wsOneLine("Nothing new from clients in the last 14 days.")); return; }
    if (WS.newsSeen === undefined) { const s = wsStore("m7r-ws-news-seen"); WS.newsSeen = typeof s === "string" && s ? s : new Date(Date.now() - 3 * 864e5).toISOString(); }
    const seenAt = new Date(WS.newsSeen).getTime(), isNew = (e) => new Date(e.created_at).getTime() > seenAt;
    const newest = rows.reduce((m, e) => (String(e.created_at) > m ? String(e.created_at) : m), "");
    const stored = wsStore("m7r-ws-news-seen");
    if (newest && (typeof stored !== "string" || newest > stored)) wsStore("m7r-ws-news-seen", newest);
    const nNew = rows.filter(isNew).length, h = sec.querySelector(".r4ws-h");
    h.querySelector(".r4ws-yesn")?.remove();
    if (nNew) h.append(E("em", { class: "r4ws-yesn", text: `${nNew} new` }));
    const row = (e) => { const c = wsClientOf(e.client_id), name = c ? (c.is_internal ? "M7Alpha team" : c.name) : "A client", fresh = isNew(e);
      return wsRow({ cls: fresh ? "r4ws-new" : "", colour: c ? c.link_code || c.name : e.client_id, client: c ? c.link_code : null, task: e.ref_id,
        what: String(e.summary || (e.kind === "task_done" ? "A task was ticked" : "A comment on a task")), sub: `${name} · ${wsWhen(e.created_at)}`,
        mark: fresh ? wsMark("New", "pub") : null, btn: "Open", act: () => (e.ref_id ? wsOpenTask(e.ref_id) : wsGo("tasks")),
        label: `Open the task: ${name}, ${e.summary || ""}` }); };
    const box = wsBox(rows.slice(0, WS.newsAll ? rows.length : 6).map(row), "r4ws-newsbox");
    if (rows.length > 6) box.append(E("button", { type: "button", class: "r4p-link r4ws-more", onclick: () => { WS.newsAll = !WS.newsAll; wsNewsFill(sec, rows); } },
      WS.newsAll ? "Show the first 6" : `Show all ${rows.length}`));
    host.append(box);
  }
  // [round 7, Lee 2 Dec 2026] the sessions that need Lee, under "Needs you" on Internal Home: the Sessions button's own rule
  // (sessNeedsList), the board's own headline, how long each has waited, the longest wait first; the first 6, then
  // "See all N in Sessions". sd null = the board could not be read: one quiet line, and the rest of Home is unchanged.
  function wsSessNeeds(sd) {
    if (!sessOwner()) return { n: 0, nodes: [] };          // [E5] not the board's owner: nothing about sessions
    if (!sd) return { n: null, nodes: [wsOneLine("The sessions could not be read just now. They will show here when they can.")] };
    const list = sessNeedsList(sd.rows, sd.replies, Date.now()).slice()
      .sort((a, b) => new Date(sessWhen(a) || 0) - new Date(sessWhen(b) || 0) || String(a.client || "").localeCompare(String(b.client || "")));
    if (!list.length) return { n: 0, nodes: [] };
    const row = (r) => {
      const w = sessWait(sessWhen(r)), client = r.client && r.client !== "General" ? r.client : "No client", what = sessHeadline(r);
      const el = wsRow({ cls: "r4ws-sessrow", colour: client, what, sub: `${client} · ${sessAgent(r.id, r.kind)}`,
        mark: w ? wsMark(w.m < 1 ? "Just now" : "Waiting " + w.text, w.m >= 1440 ? "chg" : w.m >= 120 ? "wait" : "plan") : null,
        btn: "Open", main: true, act: () => openSessionCard(r.id), label: `Open the session: ${client}, ${what}` });
      el.dataset.sess = r.id; return el;
    };
    const box = wsBox(list.slice(0, 6).map(row), "r4ws-big r4ws-sessbox");
    if (list.length > 6) box.append(E("button", { type: "button", class: "r4p-link r4ws-more r4ws-sessall", onclick: () => {
      try { localStorage.setItem(SFKEY, JSON.stringify({ state: "needs", client: "", agent: "" })); } catch (e) {}
      wsGo("sessions"); } }, `See all ${list.length} in Sessions`));
    return { n: list.length, nodes: [E("h3", { class: "r4ws-h3 r4ws-subh", text: "Sessions waiting on you" }), box] };
  }
  // a task's session, as a small label that opens the session's card: "Claude · working" from the board when it can be
  // read, else the session's name (setup_41; a task with no session has none)
  function wsSessPill(t) {
    if (!t || !t.session_id || !sessOwner()) return null;          // [E5]
    const i = sessInfo(t.session_id, t.session_name);
    return E("button", { type: "button", class: "r4ws-spill r4ws-sp-" + (i.state || "name"), "data-sess": t.session_id,
      title: "Open the session" + (t.session_name ? ": " + t.session_name : ""), "aria-label": `Open the session: ${i.text}`,
      onclick: (e) => { e.stopPropagation(); openSessionCard(t.session_id); } }, i.text);
  }
  function wsHome(root) {
    const hr = new Date().getHours(), hello = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
    const newsP = wsNews();
    const sessP = sessOwner() ? Promise.race([sessRead(), new Promise((ok) => setTimeout(() => ok(null), 6000))]) : Promise.resolve(null);      // [E5]
    const td = new Date();
    const sub = E("p", { class: "r4p-sub", text: "Reading today's work…" });
    root.append(E("div", { class: "r4p-top" }, E("div", {}, E("h1", { class: "r4p-h1", text: hello + (TEAM.me ? ", " + TEAM.me : "") }), sub),
      E("span", { class: "r4p-datebox", text: `${WD[td.getDay()]} ${td.getDate()} ${MON[td.getMonth()]}` })));
    const body = E("div", { class: "r4ws-body" }, loadingBox("Reading today's work across every client…"));
    root.append(body);
    const newsSec = E("section", { class: "r4ws-sec r4ws-news", "aria-label": "New from clients" }, E("h2", { class: "r4ws-h" }, "New from clients"),
      E("div", { class: "r4ws-newsbody" }, wsOneLine("Reading what clients said and ticked…")));
    newsP.then((rows) => { if (newsSec.isConnected || body.isConnected) wsNewsFill(newsSec, rows); });
    Promise.all([wsOverview(), sessP]).then(([d, sd]) => {
      if (!body.isConnected) return;
      const SN = wsSessNeeds(sd);
      if (!d) {
        sub.textContent = SN.n ? nw(plural(SN.n, "session needs you", "sessions need you") + ".") : "Today across every client.";
        body.replaceChildren(wsYesSec(null),
          SN.nodes.length ? E("section", { class: "r4ws-sec r4ws-needs", "aria-label": "Needs you" }, E("h2", { class: "r4ws-h", text: "Needs you" }), ...SN.nodes) : "",
          wsCalm("Today's tasks across every client show here with the next update."), newsSec);      // [G, round 3 B6] not the same line twice
        return;
      }
      const yes = Array.isArray(d.waiting_yes) ? d.waiting_yes.filter((y) => y && y.id != null) : null;
      const cl = wsArr(d.clients).filter((c) => c && c.name), T = d.tasks || {}, ok = (t) => t && t.id != null;
      const inProg = wsArr(T.in_progress).filter(ok), late = wsArr(T.late).filter(ok), today = wsArr(T.due_today).filter(ok), week = wsArr(T.due_week).filter(ok);
      const done = wsArr(T.done_today).filter(ok), waitC = wsArr(T.waiting_client).filter(ok);
      const ir = cl.filter((c) => wsN(c.internal_review)).sort((a, b) => wsN(b.internal_review) - wsN(a.internal_review) || a.name.localeCompare(b.name));
      const irN = ir.reduce((a, c) => a + wsN(c.internal_review), 0);
      // [round 7, setup_41] tasks a session has finished its part of: "Ready for you" (null before setup_41: nothing shows)
      const ready = Array.isArray(T.ready) ? T.ready.filter(ok) : [];
      const readyIds = new Set(ready.map((t) => t.id));
      const parts = [SN.n ? plural(SN.n, "session needs you", "sessions need you") : "",
        yes && yes.length ? `${plural(yes.length, "thing waits", "things wait")} on your yes` : "",
        ready.length ? `${plural(ready.length, "task is", "tasks are")} ready for you` : "",
        inProg.length ? plural(inProg.length, "task", "tasks") + " in progress" : "", late.length ? `${late.length} late` : "",
        irN ? `${plural(irN, "piece waits", "pieces wait")} for you across ${plural(ir.length, "client", "clients")}` : ""].filter(Boolean);
      sub.textContent = nw(parts.length ? parts.join(", ").replace(/^./, (x) => x.toUpperCase()) + "." : "Nothing is in progress, nothing is late and nothing waits for you. A quiet day.");
      wsYesBadge(yes);

      // 1. Needs you: the pieces only you can clear, then your own late tasks, then your own tasks due today
      const myLate = late.filter(wsMine).filter((t) => !readyIds.has(t.id)).sort((a, b) => String(a.due_on).localeCompare(String(b.due_on))), myToday = today.filter(wsMine).filter((t) => !readyIds.has(t.id));
      const needs = [
        ...ir.map((c) => { const n = wsN(c.internal_review), age = wsAge(c.internal_review_since);
          return wsRow({ colour: c.code || c.name, client: c.code, what: `${c.name} · ${plural(n, "piece", "pieces")} to review`, sub: age != null ? `Waiting ${wsDays(age)}` : "In Internal review",
            mark: age != null ? wsWaitMark(age) : null, btn: "Review", main: true, act: () => wsOpenClient(c.code, "internal"), label: `Review ${c.name}'s ${plural(n, "piece", "pieces")}` }); }),
        // [round 7] a task whose session has done its part: it waits on Lee, so it is here and not under Moving
        ...ready.map((t) => { const age = wsAge(t.ready_at);
          return wsTaskRow(t, { cls: "r4ws-readyrow", sub: [wsCl(t), wsWork(t), age ? `ready for ${wsDays(age)}` : ""].filter(Boolean).join(" · ") + (t.session_id && sessOwner() ? " · " : ""),
            pill: wsSessPill(t), mark: wsMark("Ready for you", "rev"), main: true }); }),
        ...myLate.map((t) => wsTaskRow(t, { sub: wsCl(t), mark: wsDueMark(t) })),
        ...myToday.map((t) => wsTaskRow(t, { sub: wsCl(t), mark: wsMark("Today", "wait") }))];
      // sessions first (each is stopped until Lee answers), under their own heading; then pieces and tasks as before
      const needsSec = E("section", { class: "r4ws-sec r4ws-needs", "aria-label": "Needs you" }, E("h2", { class: "r4ws-h", text: "Needs you" }),
        ...SN.nodes,
        SN.n && needs.length ? E("h3", { class: "r4ws-h3 r4ws-subh", text: "Pieces and tasks" }) : null,
        needs.length ? wsBox(needs, "r4ws-big") : SN.n ? null : wsOneLine("Nothing needs you right now."));

      // 2. Moving: in progress now, by person; then one "Due" list (late first, then by date)
      const byWho = new Map(); inProg.forEach((t) => { const k = String(t.assignee || "Not given to anyone").trim(); if (!byWho.has(k)) byWho.set(k, []); byWho.get(k).push(t); });
      const who = [...byWho].sort((a, b) => (wsMine(a[1][0]) ? -1 : 0) - (wsMine(b[1][0]) ? -1 : 0) || a[0].localeCompare(b[0]));
      const moving = who.length ? E("div", { class: "r4ws-people" }, ...who.map(([k, ts]) => E("div", { class: "r4ws-person" }, E("h3", { class: "r4ws-ph", text: `${k} · ${ts.length}` }),
        wsBox(ts.map((t) => wsTaskRow(t, { sub: [wsCl(t), wsWork(t), wsN(t.time_minutes) ? wsMin(t.time_minutes) + " so far" : wsSince(t.started_at), t.due_on ? "due " + dayLabel(String(t.due_on).slice(0, 10)) : ""].filter(Boolean).join(" · ") + (t.session_id && sessOwner() ? " · " : ""),
          pill: wsSessPill(t), mark: t.due_on && wsDayN(t.due_on) < 0 ? wsDueMark(t) : null })))))) : wsOneLine("Nothing is in progress right now.");
      const seen = new Set(readyIds), due = [];          // [round 7] a Ready task is under Needs you, not in Due
      [...late, ...today, ...week].forEach((t) => { if (!seen.has(t.id) && t.status !== "ready") { seen.add(t.id); due.push(t); } });
      due.sort((a, b) => ((wsDayN(a.due_on) ?? 99) < 0 ? 0 : 1) - ((wsDayN(b.due_on) ?? 99) < 0 ? 0 : 1) || String(a.due_on || "9999").localeCompare(String(b.due_on || "9999")));
      const dueRows = (n) => due.slice(0, n).map((t) => wsTaskRow(t, { sub: [wsCl(t), wsWork(t), t.assignee || ""].filter(Boolean).join(" · ") + (t.session_id && sessOwner() ? " · " : ""), pill: wsSessPill(t), mark: wsDueMark(t) }));
      const dueBox = wsBox(dueRows(WS.dueAll ? due.length : 8), "r4ws-due");
      if (due.length > 8) dueBox.append(E("button", { type: "button", class: "r4p-link r4ws-more", onclick: () => { WS.dueAll = !WS.dueAll; dueBox.replaceChildren(...dueRows(WS.dueAll ? due.length : 8), dueBox.lastChild); dueBox.lastChild.textContent = WS.dueAll ? "Show the first 8" : `Show all ${due.length}`; } },
        WS.dueAll ? "Show the first 8" : `Show all ${due.length}`));
      const movingSec = E("section", { class: "r4ws-sec", "aria-label": "Moving" }, E("h2", { class: "r4ws-h", text: "Moving" }), moving,
        E("h3", { class: "r4ws-h3", text: "Due" }), due.length ? dueBox : wsOneLine("Nothing is due this week."));

      // [round 5] Nudge the client: a client person's open tasks due yesterday, today or tomorrow (the overview's
      // waiting_client: every open task that is for a client person), so Lee can nudge them himself, e.g. on WhatsApp.
      // Clients no longer get reminder emails (Lee, 2 Dec 2026). A task shown here is left out of "Stuck" below, so no task
      // shows twice on the right-hand side of Home; Stuck keeps the client tasks that are older or further off.
      const nudge = waitC.filter((t) => !t.internal && t.due_on && [-1, 0, 1].includes(wsDayN(t.due_on)))
        .sort((a, b) => wsDayN(a.due_on) - wsDayN(b.due_on) || wsCl(a).localeCompare(wsCl(b)) || String(a.title).localeCompare(String(b.title)));
      const nudgeIds = new Set(nudge.map((t) => t.id));
      const nudgeMark = (t) => { const n = wsDayN(t.due_on); return n < 0 ? wsMark("Was due yesterday", "chg") : n === 0 ? wsMark("Due today", "wait") : wsMark("Due tomorrow", "plan"); };
      const nudgeSec = E("section", { class: "r4ws-sec r4ws-nudge", "aria-label": "Nudge the client" },
        E("h2", { class: "r4ws-h" }, "Nudge the client", nudge.length ? E("em", { class: "r4ws-yesn", text: String(nudge.length) }) : null),
        nudge.length ? E("p", { class: "r4ws-quiet r4ws-lead", text: nw("Client tasks due yesterday, today or tomorrow. Clients get no reminder emails now, so a quick message from you helps.") }) : null,
        nudge.length ? wsBox(nudge.map((t) => wsTaskRow(t, { sub: [wsCl(t), t.assignee ? "for " + t.assignee : ""].filter(Boolean).join(" · "), mark: nudgeMark(t),
          label: `Open the task: ${wsCl(t)}, ${t.title || "Task"}${t.assignee ? ", for " + t.assignee : ""}` }))) : wsOneLine("No client task is due yesterday, today or tomorrow."));

      // 3. Stuck: what waits on someone else, the longest wait first (5 days or more amber, 10 or more red)
      const stuck = [
        ...waitC.filter((t) => !nudgeIds.has(t.id)).map((t) => ({ days: wsAge(t.waiting_since || t.started_at), t })).sort((a, b) => (b.days ?? -1) - (a.days ?? -1)).map(({ days, t }) =>
          wsTaskRow(t, { sub: (wsCl(t) !== "No client" ? `With ${wsCl(t)}` : "With the client") + (days != null ? ` for ${wsDays(days)}` : "") + (wsWork(t) ? " · " + wsWork(t) : ""), mark: wsWaitMark(days) })),
        ...cl.filter((c) => wsN(c.client_review)).sort((a, b) => (wsAge(b.client_review_since) ?? -1) - (wsAge(a.client_review_since) ?? -1) || wsN(b.client_review) - wsN(a.client_review))
          .map((c) => { const n = wsN(c.client_review), age = wsAge(c.client_review_since);
            return wsRow({ colour: c.code || c.name, client: c.code, what: `${c.name} · ${plural(n, "piece", "pieces")} with them to approve`, sub: age != null ? `In Client review for ${wsDays(age)}` : "In Client review",
              mark: wsWaitMark(age), btn: "See", act: () => wsOpenClient(c.code, "client"), label: `See ${c.name}'s pieces in Client review` }); })];
      const stuckSec = E("section", { class: "r4ws-sec", "aria-label": "Stuck" }, E("h2", { class: "r4ws-h", text: "Stuck" }), stuck.length ? wsBox(stuck) : wsOneLine(nudge.length ? "Nothing else is stuck." : "Nothing is stuck."));

      // the Today strip: done today (tap to list), time today, time this week
      const doneList = E("div", { class: "r4ws-donelist", hidden: true }, done.length ? wsBox(done.map((t) => wsTaskRow(t, { sub: [wsCl(t), t.assignee || "", t.done_at ? "done " + new Date(t.done_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : ""].filter(Boolean).join(" · ") }))) : null);
      const strip = E("div", { class: "r4p-card r4ws-strip", role: "group", "aria-label": "Today" },
        E("span", { class: "r4ws-sk", text: "Today" }),
        E("button", { type: "button", class: "r4ws-sb", "aria-expanded": "false", disabled: !done.length, onclick: (e) => { doneList.hidden = !doneList.hidden; e.currentTarget.setAttribute("aria-expanded", String(!doneList.hidden)); } },
          E("b", { text: String(done.length) }), E("span", { text: done.length === 1 ? "task done" : "tasks done" })),
        E("span", { class: "r4ws-sv" }, E("b", { text: wsMin(d.minutes_today) }), E("span", { text: " logged today" })),
        E("span", { class: "r4ws-sv" }, E("b", { text: wsMin(d.minutes_week) }), E("span", { text: " this week" })));

      // every client at a glance: one plain marker first, then the counts in small print; red, then amber, then green
      const waitDays = new Map(); waitC.forEach((t) => { const k = t.client_code || t.client_name, a = wsAge(t.waiting_since || t.started_at) ?? 0; waitDays.set(k, Math.max(waitDays.get(k) || 0, a)); });
      const health = (c) => {
        const longest = Math.max(waitDays.get(c.code) || 0, waitDays.get(c.name) || 0, wsAge(c.client_review_since) ?? 0, wsAge(c.internal_review_since) ?? 0);
        if (wsN(c.tasks_late) || longest >= 10) return { r: 0, t: "Needs attention", tone: "chg" };
        if (wsN(c.internal_review) || wsN(c.tasks_ready)) return { r: 1, t: "Waiting on you", tone: "wait" };
        if (wsN(c.client_review) || wsN(c.tasks_waiting_client)) return { r: 1, t: "Waiting on them", tone: "wait" };
        return { r: 2, t: "On track", tone: "pub" };
      };
      const rows = cl.map((c) => ({ c, h: health(c) })).sort((a, b) => a.h.r - b.h.r || wsN(b.c.internal_review) - wsN(a.c.internal_review) || a.c.name.localeCompare(b.c.name));
      const counts = (c) => [[wsN(c.internal_review), "for you"], [wsN(c.tasks_ready), "ready for you"], [wsN(c.client_review), "with them"], [wsN(c.wip), "in progress"], [wsN(c.tasks_open), wsN(c.tasks_open) === 1 ? "open task" : "open tasks"], [wsN(c.tasks_late), "late"]]
        .filter(([n]) => n).map(([n, w]) => `${n} ${w}`).join(" · ") || "Nothing open";
      // [setup_40] the Internal row has no studio of its own (no link anyone uses): its line opens the workspace's Tasks
      const glance = rows.length ? E("div", { class: "r4p-card r4ws-glance" }, ...rows.map(({ c, h }) => E("button", { type: "button", class: "r4ws-grow", "data-client": c.code, onclick: () => (c.internal ? wsGo("tasks") : wsOpenClient(c.code)),
        "aria-label": `${c.name}: ${h.t}. ${counts(c)}. ` + (c.internal ? "Opens our own tasks" : `Opens ${c.name}'s studio`) },
        wsMark(h.t, h.tone), E("span", { class: "r4ws-dot", style: `background:${wsColour(c.code || c.name)}`, "aria-hidden": "true" }),
        E("b", { text: c.internal ? c.name + " (our own)" : c.name }), E("small", { text: counts(c) }), E("i", { class: "r4ws-chev", "aria-hidden": "true", text: "›" })))) : wsOneLine("No clients yet.");

      body.replaceChildren(wsYesSec(yes), needsSec, E("div", { class: "r4ws-two r4ws-two-even" }, nudgeSec, newsSec), strip, doneList, E("div", { class: "r4ws-two" }, movingSec, stuckSec),
        E("section", { class: "r4ws-sec", "aria-label": "Every client at a glance" }, E("h2", { class: "r4ws-h", text: "Every client at a glance" }), glance));
    });
  }
  function wsTasksPage(root) {
    root.append(E("div", { class: "r4p-top" }, E("div", {}, E("h1", { class: "r4p-h1", text: "Tasks" }), E("p", { class: "r4p-sub", text: nw("Every client's tasks in one list.") }))));
    const host = E("div", { class: "r4ws-host" }); root.append(host);
    const M = window.M7Tasks;
    if (!M || typeof M.renderAll !== "function") { host.append(wsCalm("This arrives with the next update.")); return; }
    try { const r = M.renderAll(host, wsCtx()); if (r && typeof r.then === "function") r.then(null, () => { if (!host.childElementCount) host.append(wsCalm("This arrives with the next update.")); }); }
    catch (e) { console.warn("R4-ws tasks", e); host.replaceChildren(wsCalm("This arrives with the next update.")); }
  }
  function wsCalendar(root) {
    const now = new Date(); WS.cal = WS.cal || { y: now.getFullYear(), m: now.getMonth() };
    const C = WS.cal, MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const shift = (d) => { const x = new Date(C.y, C.m + d, 1); C.y = x.getFullYear(); C.m = x.getMonth(); wsShow(); };
    root.append(E("div", { class: "r4p-top r4p-caltop" }, E("div", {}, E("h1", { class: "r4p-h1", text: "Calendar" }),
      E("p", { class: "r4p-sub", text: nw("Every client's tasks by the day they are due. Each client has its own colour.") })),
      E("div", { class: "r4p-calnav" }, E("button", { type: "button", class: "r4p-rnd", "aria-label": "Previous month", onclick: () => shift(-1) }, "‹"),
        E("b", { class: "r4p-calmon", "aria-live": "polite", text: `${MONTH[C.m]} ${C.y}` }),
        E("button", { type: "button", class: "r4p-rnd", "aria-label": "Next month", onclick: () => shift(1) }, "›"),
        E("button", { type: "button", class: "r4p-btn r4p-sm", onclick: () => { C.y = now.getFullYear(); C.m = now.getMonth(); wsShow(); } }, "Today"))));
    const grid = E("div", { class: "r4ws-calwrap" }, loadingBox("Reading the tasks…")); root.append(grid);
    wsOverview().then((d) => {
      if (!grid.isConnected) return;
      if (!d) { grid.replaceChildren(wsCalm("This arrives with the next update.")); return; }
      const T = d.tasks || {}, seen = new Map();
      ["late", "due_today", "due_week", "in_progress", "waiting_client", "done_today"].forEach((k) => wsArr(T[k]).forEach((t) => { if (t && t.id != null && t.due_on && !seen.has(t.id)) seen.set(t.id, Object.assign({ _k: k }, t)); }));
      const byDay = new Map(); seen.forEach((t) => { const k = String(t.due_on).slice(0, 10); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(t); });
      const clients = new Map(); seen.forEach((t) => clients.set(t.client_code || t.client_name || "-", wsCl(t)));
      const first = new Date(C.y, C.m, 1, 12), last = new Date(C.y, C.m + 1, 0, 12), t0 = iso2(new Date());
      const mon = (d) => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
      const start = mon(first), end = new Date(mon(last)); end.setDate(end.getDate() + 6);
      const cells = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((x) => E("div", { class: "r4p-calhd", text: x }));
      for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const k = iso2(d), ts = byDay.get(k) || [];
        cells.push(E("div", { class: "r4p-day" + (d.getMonth() !== C.m ? " r4p-out" : "") + (k === t0 ? " r4p-today" : "") }, E("b", { class: "r4p-dn", text: String(d.getDate()) + (d.getDate() === 1 ? " " + MON[d.getMonth()] : "") }),
          ...ts.slice(0, 3).map((t) => E("button", { type: "button", class: "r4ws-ev" + (t._k === "late" ? " r4ws-evlate" : t._k === "done_today" ? " r4ws-evdone" : ""), onclick: () => wsOpenTask(t.id),
            style: `--c:${wsColour(t.client_code || t.client_name)}`, title: `${wsCl(t)}: ${t.title}`, "aria-label": `${wsCl(t)}: ${t.title}. Opens the task` },
            E("small", { text: wsCl(t) }), E("b", { text: t.title || "Task" }))),
          ts.length > 3 ? E("button", { type: "button", class: "r4p-more r4p-moreday", onclick: () => wsGo("tasks") }, `+${ts.length - 3} more`) : null));
      }
      const weeks = Math.round((end - start) / 864e5 + 1) / 7;
      grid.replaceChildren(...[
        clients.size ? E("div", { class: "r4p-legend" }, ...[...clients].map(([k, n]) => E("span", {}, E("i", { class: "r4ws-dot", style: `background:${wsColour(k)}` }), n))) : null,
        E("div", { class: "r4p-cal r4ws-cal", style: `grid-template-rows:auto repeat(${weeks},minmax(118px,auto))` }, ...cells),
        seen.size ? null : wsCalm("No tasks with a due date yet.")].filter(Boolean));
    });
  }
  // [round 6, Lee 2 Dec 2026] Sessions in the Studio's own look. The live board (sessions.html) is framed in its embedded
  // mode (?embed=studio): no left menu of its own, the Studio's colours (copied in by wsSessSync, day and night), and
  // every one of its card functions unchanged (reply, Send, Attach file, Speak, Read aloud, Open, Log, Archive, Hide,
  // moving between cards, the review count, the relay warning). The page around it carries what the board's left menu
  // used to: a slim strip at the very top with each account's usage and the Live state, "New session" and "Migration"
  // at the top right (they open the board's own panels), and the filters, in the Content page's style. The board posts
  // its rows' states to this page (embPost in sessions.html), so every count is the board's own.
  // Why a frame and not a copy: the board is a live tool with a lot of working parts (the relay, files, voice, keyboard
  // and wheel moves, the review counts). One source means nothing has to be kept in step, and it can't drift apart.
  const SFKEY = "m7r-ws-sess-filter";          // the filter choice, in this browser (sessions.html reads the same key)
  const sessFilter = () => { const d = { state: "needs", client: "", agent: "" }; try { const s = JSON.parse(localStorage.getItem(SFKEY) || "{}"); return Object.assign(d, s && typeof s === "object" ? s : {}); } catch (e) { return d; } };
  const sessFrame = () => document.querySelector("#app .r4ws-frame");
  const SSTATES = [["needs", "Needs you"], ["working", "Working"], ["waiting", "Waiting on others"], ["all", "All"]];
  const SVARS = ["--r4p-frame", "--r4p-card", "--r4p-inner", "--r4p-sel", "--r4p-line", "--r4p-ink", "--r4p-ink2", "--r4p-lab", "--r4p-lime", "--r4p-btn", "--r4p-btnink", "--r4p-shadow",
    "--r4p-rev-bg", "--r4p-rev", "--r4p-wait-bg", "--r4p-wait", "--r4p-chg-bg", "--r4p-chg", "--r4p-sch-bg", "--r4p-sch", "--r4p-pub-bg", "--r4p-pub", "--r4-font"];
  function wsSessSync() {          // the Studio's own colours and night setting, copied into the board
    const f = sessFrame(); if (!f) return;
    try {
      const d = f.contentDocument; if (!d || !d.body) return;
      const night = document.body.classList.contains("night");
      d.body.classList.toggle("night", night);
      const cs = getComputedStyle(document.body);
      SVARS.forEach((k) => { const v = cs.getPropertyValue(k).trim(); if (v) d.body.style.setProperty(k, v); else d.body.style.removeProperty(k); });
    } catch (e) { console.warn("R4-ws sessions look", e); }
  }
  try { new MutationObserver(() => { if (sessFrame()) wsSessSync(); }).observe(document.body, { attributes: true, attributeFilter: ["class"] }); } catch (e) {}
  // what the board reports (its rows' states, Live, usage), kept until the next report
  addEventListener("message", (e) => {
    const f = sessFrame();
    if (!f || e.source !== f.contentWindow || e.origin !== location.origin || !e.data || e.data.type !== "m7board") return;
    WS.board = e.data;
    if (e.data.signedIn) { WS.sessN = (e.data.rows || []).filter((r) => r.st === "needs").length; WS.sessAt = Date.now(); sessBadge(); }
    wsSessBits();
  });
  function wsSessBits() {          // the strip, the counts on the filters, the client buttons; redrawn in place
    const root = document.querySelector("#app .r4ws-sessions"); if (!root) return;
    const B = WS.board, F = sessFilter();
    const strip = root.querySelector(".r4ws-sstrip");
    if (strip) {
      const live = B && B.live && B.live.text ? B.live : { text: B && !B.signedIn ? "Not signed in" : "Connecting…", cls: B && !B.signedIn ? "err" : "warn" };
      strip.replaceChildren(E("span", { class: "r4ws-live" }, E("i", { class: "r4ws-ldot r4ws-l-" + (live.cls || "warn"), "aria-hidden": "true" }), E("span", { text: live.text })),
        ...((B && B.usage) || []).map((u) => E("span", { class: "r4ws-use" + (u.cls ? " " + u.cls.split(" ").map((c) => "r4ws-u-" + c).join(" ") : ""), title: u.title || null }, E("b", { text: u.text }), u.more ? E("span", { text: u.more }) : null)));
    }
    const rows = (B && B.rows) || [];
    const by = (state, client, agent) => rows.filter((r) => (state === "all" || r.st === state) && (!client || r.client === client) && (!agent || r.agent === agent)).length;
    const fil = root.querySelector(".r4ws-sfil"), fil2 = root.querySelector(".r4ws-sfil2");
    const set = (patch) => { const nf = Object.assign(sessFilter(), patch); try { localStorage.setItem(SFKEY, JSON.stringify(nf)); } catch (e) {}
      try { sessFrame()?.contentWindow?.BOARD?.setFilter(nf); } catch (e) {} wsSessBits(); };
    const chip = (on, label, n, act, cls) => E("button", { type: "button", class: "r4p-fchip" + (cls ? " " + cls : ""), "aria-pressed": String(!!on), onclick: act }, B && B.signedIn ? `${label} · ${n}` : label);
    if (fil) fil.replaceChildren(...SSTATES.map(([k, l]) => chip(F.state === k, l, by(k, F.client, F.agent), () => set({ state: k }), "r4ws-sc-" + k)));
    const clients = [...new Set(rows.map((r) => r.client))].sort((a, b) => (a === "General") - (b === "General") || a.localeCompare(b));
    if (F.client && !clients.includes(F.client)) clients.push(F.client);
    const fil3 = root.querySelector(".r4ws-sfil3");
    if (fil2) {
      fil2.replaceChildren(
        chip(!F.agent, "Claude and Astra", by(F.state, F.client, ""), () => set({ agent: "" })),
        chip(F.agent === "claude", "Claude", by(F.state, F.client, "claude"), () => set({ agent: F.agent === "claude" ? "" : "claude" })),
        chip(F.agent === "astra", "Astra", by(F.state, F.client, "astra"), () => set({ agent: F.agent === "astra" ? "" : "astra" })),
        ...(fil3 ? [] : [E("span", { class: "r4ws-fsep", "aria-hidden": "true" }),
          chip(!F.client, "All clients", by(F.state, "", F.agent), () => set({ client: "" })),
          ...clients.map((c) => chip(F.client === c, c === "General" ? "No client" : c, by(F.state, c, F.agent), () => set({ client: F.client === c ? "" : c })))]));
    }
    // [A3, Lee 2 Dec 2026] the client is one drop-down in the filter column, not a pill per client
    if (fil3) {
      const sig = JSON.stringify([F, clients, clients.map((c) => by(F.state, c, F.agent)), by(F.state, "", F.agent), !!(B && B.signedIn)]);
      if (fil3.dataset.sig !== sig || !fil3.firstChild) {
        fil3.dataset.sig = sig;
        const lab = (name, n) => (B && B.signedIn ? `${name} · ${n}` : name);
        const sel = E("select", { class: "r4ws-csel", "aria-label": "Client" },
          E("option", { value: "", text: lab("All clients", by(F.state, "", F.agent)), selected: !F.client }),
          ...clients.map((c) => E("option", { value: c, text: lab(c === "General" ? "No client" : c, by(F.state, c, F.agent)), selected: F.client === c })));
        sel.addEventListener("change", () => set({ client: sel.value }));
        fil3.replaceChildren(sel);
      }
    }
    wsSessList(root);
    const can = !!(B && B.signedIn);
    root.querySelectorAll(".r4ws-sact").forEach((b) => { b.disabled = !can; b.title = can ? "" : "The board is still opening"; });
  }
  // [A3, Lee 2 Dec 2026] the filter column is also the session list: the sessions that match, client name small, the title,
  // a dot when it needs Lee, the one on screen marked. A press moves the board to that card. The board says what it shows
  // (BOARD.list(), BOARD.current()); BOARD.goTo(id) moves to a card (an older board without it: the press does nothing).
  // Titles and clients come from the board's own posted rows. The board posts { m7board: "changed" } when its list or card
  // changes; a light check every 2 seconds covers a board without that message.
  function sessBoard() { try { const w = sessFrame()?.contentWindow; return w && w.BOARD ? { w, B: w.BOARD } : null; } catch (e) { return null; } }
  function wsSessList(root) {
    root = root || document.querySelector("#app .r4ws-sessions"); if (!root) return;
    const box = root.querySelector(".r4ws-slist"); if (!box) return;
    const fb = sessBoard();
    let ids = [], cur = null;
    try { ids = fb && typeof fb.B.list === "function" ? fb.B.list() || [] : []; } catch (e) { ids = []; }
    try { cur = fb && typeof fb.B.current === "function" ? fb.B.current() : null; } catch (e) { cur = null; }
    if (!cur && ids.length) cur = ids[0];
    // [join-up C1, 2 Dec 2026] titles come in the board's own message (embPost rows carry title); no eval into the frame
    const st = new Map(((WS.board && WS.board.rows) || []).map((r) => [r.id, r]));
    const info = (id) => { const s = st.get(id) || {};
      return { client: String(s.client || "General"), title: String(s.title || "Session"), needs: s.st === "needs" }; };
    const list = ids.map((id) => Object.assign({ id }, info(id)));
    const sig = JSON.stringify([list, cur]);
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    if (!list.length) { box.replaceChildren(); return; }
    box.replaceChildren(...list.map((x) => E("button", { type: "button", class: "r4ws-srow" + (x.id === cur ? " on" : ""), "data-id": x.id, "aria-current": x.id === cur ? "true" : null,
      title: x.title, onclick: (ev) => {
        const b = sessBoard(); if (!b) return;
        let ok = false;
        try { if (typeof b.B.goTo === "function") ok = !!b.B.goTo(x.id); } catch (e) { console.warn("R4-ws session list", e); }
        if (ok) { box.dataset.sig = ""; setTimeout(() => { wsSessList(); tpDraw(); }, 60);
          // [E2] no bar of arrows on the card now: after a mouse click the up and down keys work in the chat straight away
          if (ev.detail) try { b.w.focus(); } catch (e) {} }
      } },
      E("span", { class: "r4ws-srt" }, E("small", { text: x.client === "General" ? "No client" : x.client }), E("b", { text: x.title.split(" ").length > 2 ? x.title.replace(/ (\S+)$/, "\u00a0$1") : x.title })),          // no word alone on the last line
      x.needs ? E("i", { class: "r4ws-sdot", "aria-label": "needs you", role: "img" }) : null)));
  }
  addEventListener("message", (e) => {
    const f = sessFrame();
    if (!f || e.source !== f.contentWindow || !e.data || e.data.m7board !== "changed") return;
    wsSessList(); tpDraw();
  });
  setInterval(() => { try { if (!document.hidden && sessFrame()) { wsSessList(); wsSessFit(); tpDraw(); } } catch (e) {} }, 2000);
  // ---------- [E3, Lee 3 Dec 2026] the tasks panel on the right of Sessions ----------
  // For the session on screen: the task it is working on, that client's other open tasks (most urgent first), and what waits on
  // Lee's yes for that client. To look at and open only. [F1, Lee 3 Dec 2026] "I dont really want to need to attach a task to a
  // session myself": sessions put themselves on their task (the studio-tasks rules), so there is no Attach, Change or Take off here.
  // 1100 px of window and wider only (r4_tv.css); open by default from 1400 px, and the choice is kept in this browser.
  // Reads: M7Tasks.sessTasks() (studio_session_tasks) and M7Yes.list(), at most once a minute, and again after any task is
  // saved. It saves nothing itself.
  const TP = { d: null, at: 0, busy: false, failed: false, yes: null, yesAt: 0, all: false, cur: undefined, foldMem: null };
  const TPKEY = "m7r-tp-fold", TPCOL = matchMedia("(min-width: 1100px)"), TPWIDE = matchMedia("(min-width: 1400px)");
  const tpFolded = () => { let v = null; try { v = localStorage.getItem(TPKEY); } catch (e) {} if (v !== "1" && v !== "0") v = TP.foldMem; return v === "1" ? true : v === "0" ? false : !TPWIDE.matches; };
  function tpFold(v) { TP.foldMem = v ? "1" : "0"; try { localStorage.setItem(TPKEY, TP.foldMem); } catch (e) {}
    tpDraw(); try { document.querySelector(v ? ".r4tp-tab" : ".r4tp-fold")?.focus({ preventScroll: true }); } catch (e) {} }
  const TPA_R = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg>';
  const TPA_L = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>';
  const TPLIST = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 4.2 1.2 1.2 2-2.2M2 11l1.2 1.2 2-2.2M8 4.5h6M8 11.3h6"/></svg>';
  // the board's short client name to the Studio's client, as studioOf() in sessions.html does: the letters are equal, one
  // begins with the other, or the first word (5 letters or more) fits one client only. "General" = our own tasks.
  const tpKey = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  function tpClient(board) {
    const k = tpKey(board);
    if (!k || k === "general" || k === "noclient" || k === "internal") return { ours: true, code: (TEAM.internal && TEAM.internal.link_code) || null, name: "M7Alpha's own work" };
    const all = (TEAM.clients || []).filter((c) => c.link_code && c.slug !== "internal").map((c) => ({ code: c.link_code, name: c.name, key: tpKey(c.name), first: tpKey(String(c.name || "").split(/\s+/)[0]) }));
    let hit = all.filter((c) => c.key === k);
    if (!hit.length) hit = all.filter((c) => c.key.startsWith(k) || k.startsWith(c.key));
    if (!hit.length) { const f = tpKey(String(board).split(/\s+/)[0]); if (f.length >= 5) hit = all.filter((c) => c.first === f); }
    return hit.length === 1 ? { ours: false, code: hit[0].code, name: hit[0].name } : null;
  }
  const tpIs = (c, x) => !!c && (c.ours ? !x.client_code || x.client_code === c.code || wsOurs(x.client_code) : x.client_code === c.code);
  function tpRead(force) {
    if (!sessOwner() || !document.querySelector("#app .r4tp")) return;
    const M = window.M7Tasks, Y = window.M7Yes, now = Date.now();
    if (M && M.sessTasks && !TP.busy && (force || now - TP.at > 60000)) {
      TP.busy = true; TP.at = now;
      M.sessTasks().then((d) => { TP.busy = false; TP.failed = !d; if (d) TP.d = d; if (TP.again) { TP.again = false; tpRead(true); } tpDraw(); }, () => { TP.busy = false; TP.failed = true; tpDraw(); });
    } else if (force && TP.busy) TP.again = true;
    if (Y && Y.list && (force || now - TP.yesAt > 60000)) { TP.yesAt = now; Y.list({ fresh: !!force }).then((l) => { if (Array.isArray(l)) TP.yes = l; tpDraw(); }, () => {}); }
  }
  addEventListener("m7tasks-saved", () => { clearTimeout(TP.t); TP.t = setTimeout(() => tpRead(true), 250); });
  try { [TPCOL, TPWIDE].forEach((m) => m.addEventListener("change", () => tpDraw())); } catch (e) {}
  function tpCur() {          // the session on screen, from the board's own words
    const b = sessBoard(); let id = null; try { id = b && typeof b.B.current === "function" ? b.B.current() : null; } catch (e) {}
    const r = id && ((WS.board && WS.board.rows) || []).find((x) => x.id === id);
    return r ? { id, client: String(r.client || "General"), agent: r.agent || (/^astra:/.test(id) ? "astra" : "claude"), title: String(r.title || "Session") } : null;
  }
  const TPST = { not_started: "Not started", in_progress: "In progress", ready: "Ready for you", done: "Done" };
  const TPTONE = { in_progress: "sch", ready: "pub", done: "pub", not_started: "plan" };
  const tpDue = (d) => { const n = wsDayN(d); if (n == null) return null; return n < 0 ? [n === -1 ? "1 day late" : `${-n} days late`, "chg"] : n === 0 ? ["Due today", "wait"] : n === 1 ? ["Due tomorrow", "plan"] : ["Due " + dayLabel(String(d).slice(0, 10)), "plan"]; };
  const tpChip = (text, tone) => E("span", { class: "r4p-chip r4p-c-" + tone + " r4tp-chip", text });
  // most urgent first: the most days late, then the nearest date; with no date, a started task before one not started
  const tpSort = (a, b) => String(a.due_on || "9999").localeCompare(String(b.due_on || "9999")) || (a.status === "not_started") - (b.status === "not_started") || String(a.title).localeCompare(String(b.title));
  const tpPut = (box, nodes) => box.replaceChildren(...nodes.filter(Boolean));
  function tpMine(t, c) {          // the task this session is working on
    const due = t.status !== "done" ? tpDue(t.due_on) : null, min = wsN(t.time_minutes);
    return E("div", { class: "r4p-card r4tp-mine", "data-task": t.id },
      E("button", { type: "button", class: "r4tp-name", title: "Open this task", onclick: () => M7Tasks.openAny(t.id) }, E("span", { text: nw(t.title || "Task") })),
      E("div", { class: "r4tp-chips" }, tpChip(TPST[t.status] || "Open", TPTONE[t.status] || "plan"), due ? tpChip(due[0], due[1]) : t.status !== "done" ? tpChip("No due date", "plan") : null),
      E("small", { class: "r4tp-sub", text: [tpIs(c, t) ? "" : wsCl(t), t.assignee || "", min ? wsMin(min) + " logged" : "No time logged yet"].filter(Boolean).join(" · ") }),
      E("div", { class: "r4tp-btns" },
        E("button", { type: "button", class: "r4p-btn r4p-sm", title: "Everything about this task: status, date, time, files and comments", onclick: () => M7Tasks.openTask(t.id, { details: true }) }, "Details")));
  }
  function tpRow(t, s) {          // one of the client's other open tasks
    const due = tpDue(t.due_on), other = t.session_id && t.session_id !== s.id;
    return E("div", { class: "r4tp-row", "data-task": t.id, role: "listitem" },
      E("button", { type: "button", class: "r4tp-name", title: "Open this task", onclick: () => M7Tasks.openAny(t.id) }, E("span", { text: nw(t.title || "Task") })),
      E("div", { class: "r4tp-meta" }, due ? tpChip(due[0], due[1]) : null,
        E("small", { class: "r4tp-sub", text: [t.assignee || "Nobody yet", t.status !== "not_started" ? TPST[t.status] : ""].filter(Boolean).join(" · ") })),
      other ? E("small", { class: "r4tp-sub", text: "With " + (t.session_name || "another session") }) : null);
  }
  function tpYes(y) {
    const Y = window.M7Yes, n = Y.age ? Y.age(y.opened_at) : 0, after = () => tpRead(true);
    const link = Y.linkBtn ? Y.linkBtn(y) : null; if (link) link.className = "r4p-btn r4p-sm r4tp-open";
    return E("div", { class: "r4tp-row r4tp-yes", "data-yes": y.id, role: "listitem" },
      E("button", { type: "button", class: "r4tp-name", title: "Open it, to mark it done or drop it", onclick: () => Y.open(y.id, after) }, E("span", { text: nw(y.title) })),
      E("div", { class: "r4tp-meta" }, tpChip(n >= 1 ? wsDays(n) + " waiting" : "New today", n >= 3 ? "chg" : n >= 1 ? "wait" : "plan")),
      E("b", { class: "r4tp-act", text: nw(y.action) }), link);
  }
  function tpDraw() {
    const root = document.querySelector("#app .r4ws-sessions"), box = root && root.querySelector(":scope > .r4tp"), tab = root && root.querySelector(":scope > .r4tp-tab");
    if (!box || !tab || !sessOwner()) return;
    const fold = tpFolded();
    if (box.hidden !== fold) box.hidden = fold;
    if (tab.hidden === fold) tab.hidden = !fold;
    if (fold || !TPCOL.matches) return;
    tpRead();
    const s = tpCur(), body = box.querySelector(".r4tp-body");
    if (TP.cur !== (s ? s.id : null)) { TP.cur = s ? s.id : null; TP.all = false; body.scrollTop = 0; box.dataset.sig = ""; }
    const c = s ? tpClient(s.client) : null;
    const mine = s && TP.d ? TP.d.tasks.filter((t) => t.session_id === s.id).sort((a, b) => (a.status === "done") - (b.status === "done")) : [];
    const open = s && TP.d && c ? TP.d.open.filter((t) => tpIs(c, t) && t.session_id !== s.id).sort(tpSort) : [];
    const yes = s && c && TP.yes ? TP.yes.filter((y) => y.state === "waiting" && tpIs(c, y)).sort((a, b) => String(a.opened_at).localeCompare(String(b.opened_at))) : [];
    const sig = JSON.stringify([s, c, mine, open, yes, TP.all, TP.failed, !!TP.d, iso2(new Date())]);
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    const keep = body.scrollTop, H = (t, n) => E("h2", { class: "r4tp-h" }, E("span", { text: t }), n ? E("em", { text: String(n) }) : null), calm = (t) => E("p", { class: "r4tp-calm", text: nw(t) });
    if (!s) { tpPut(body, [calm(WS.board && WS.board.signedIn ? "Pick a session to see its task here." : "The board is still opening.")]); return; }
    if (!TP.d) { tpPut(body, [calm(TP.failed ? "The tasks could not be read just now. They will show here when they can." : "Reading the tasks…")]); return; }
    const SHOW = 8, rows = TP.all ? open : open.slice(0, SHOW);
    tpPut(body, [
      E("section", { class: "r4tp-sec", "aria-label": "What this session is working on" }, H("What this session is working on"),
        ...mine.map((t) => tpMine(t, c)), mine.length ? null : calm("No task yet. The session adds its own when it starts work.")),
      E("section", { class: "r4tp-sec", "aria-label": "Open tasks" }, H(c ? "Open tasks for " + c.name : "Open tasks", open.length),
        !c ? calm(`“${s.client}” doesn't match one client in the Studio, so there is no list of its tasks here.`)
          : !open.length ? calm(mine.some((t) => t.status !== "done") ? "No other open tasks." : "No open tasks.")
          : E("div", { class: "r4p-card r4tp-list", role: "list" }, ...rows.map((t) => tpRow(t, s))),
        open.length > SHOW ? E("button", { type: "button", class: "r4tp-link r4tp-more", onclick: () => { TP.all = !TP.all; tpDraw(); } }, TP.all ? `Show the first ${SHOW}` : `Show all ${open.length}`) : null),
      yes.length ? E("section", { class: "r4tp-sec", "aria-label": "Waiting on your yes" }, H("Waiting on your yes", yes.length), E("div", { class: "r4p-card r4tp-list", role: "list" }, ...yes.map(tpYes))) : null]);
    body.scrollTop = keep;
  }
  function tpMake() {
    return [E("aside", { class: "r4tp", "aria-label": "Tasks", hidden: tpFolded() || null },
      E("div", { class: "r4tp-head" }, E("b", { class: "r4tp-t", text: "Tasks" }),
        E("button", { type: "button", class: "r4tp-fold", title: "Hide tasks", "aria-label": "Hide tasks", html: TPA_R, onclick: () => tpFold(true) })),
      E("div", { class: "r4tp-body" })),
      E("button", { type: "button", class: "r4tp-tab", title: "Show tasks", "aria-label": "Show tasks", hidden: tpFolded() ? null : true, html: TPLIST + TPA_L, onclick: () => tpFold(false) })];
  }
  function wsSessBack() {          // where Lee came from when he pressed Sessions in a client's Studio
    const b = wsStore("m7r-ws-back"); return b && typeof b === "object" && b.search ? b : null;
  }
  function wsSessions(root) {
    root.classList.add("r4ws-sessions");
    const back = wsSessBack();
    const call = (fn) => () => { try { const B = sessFrame()?.contentWindow?.BOARD; if (B && B[fn]) B[fn](); } catch (e) { console.warn("R4-ws sessions", e); } };
    root.append(E("div", { class: "r4ws-sstrip", role: "status", "aria-label": "Account usage and whether the board is live" }),
      E("div", { class: "r4p-top r4ws-stop" }, E("div", {}, E("h1", { class: "r4p-h1", text: "Sessions" })),
        E("div", { class: "r4ws-sbtns" },
          back ? E("button", { type: "button", class: "r4p-btn r4ws-sback", onclick: () => { wsStore("m7r-ws", "client"); wsStore("m7r-ws-back", null); location.search = back.search; } }, "‹ Back to " + (back.name || "the Studio")) : null,
          E("button", { type: "button", class: "r4p-btn r4ws-sact", "data-act": "new", onclick: call("openNew") }, E("span", { class: "r4ws-plus", "aria-hidden": "true", text: "+" }), "New session"),
          E("button", { type: "button", class: "r4p-btn r4ws-sact", "data-act": "mig", title: "Move work between the two Claude accounts", onclick: call("openMig") }, E("span", { class: "r4ws-plus", "aria-hidden": "true", text: "⇄" }), "Migration"))),
      E("div", { class: "r4p-filters r4ws-sfil", role: "group", "aria-label": "Show" }),
      E("div", { class: "r4p-filters r4ws-sfil2", role: "group", "aria-label": "Assistant" }),
      E("div", { class: "r4ws-sfil3" }),          // [A3] the client drop-down
      E("div", { class: "r4ws-slist", role: "group", "aria-label": "The sessions shown" }));          // [A3] the sessions that match (r4_rail.js puts these in the column)
    // [round 7] a session's card asked for (Home's "Open", a task's "Open the session"): ?card=<board id> on the board
    let card = WS.sessCard || null; WS.sessCard = null;
    try { const q = new URLSearchParams(location.search); if (!card && q.get("card")) card = q.get("card");
      if (q.has("card")) { q.delete("card"); history.replaceState(history.state, "", location.pathname + "?" + q.toString() + location.hash); } } catch (e) {}
    const f = E("iframe", { class: "r4ws-frame", src: "sessions?embed=studio" + (card ? "&card=" + encodeURIComponent(card) : ""), title: "Your sessions" });
    // anything that leaves the board opens in this window, not inside the frame: its links get target _top, and a page
    // change the board makes by itself is followed
    f.addEventListener("load", () => {
      try {
        const w = f.contentWindow, p = w.location.pathname;
        if (!/\/sessions(\.html)?\/?$/i.test(p)) { location.href = w.location.href; return; }
        const d = w.document;
        if (!d.querySelector("base[data-r4ws]")) { const b = d.createElement("base"); b.target = "_top"; b.setAttribute("data-r4ws", "1"); d.head.prepend(b); }
        wsSessSync();
        try { w.BOARD && w.BOARD.setFilter(sessFilter()); } catch (e) {}
      } catch (e) { console.warn("R4-ws sessions frame", e); }
    });
    root.append(E("div", { class: "r4p-card r4ws-framebox" }, f), ...tpMake());          // [E3] the tasks panel and its fold-away tab
    WS.board = null; TP.cur = undefined;
    setTimeout(() => { wsSessBits(); wsSessFit(); tpDraw(); }, 0);
    // [E1] the usage line goes to two rows when a column opens and takes room: the chat's foot follows at once
    if ("ResizeObserver" in window) { const ro = new ResizeObserver(() => { if (f.isConnected) wsSessFit(); else ro.disconnect(); }); root.querySelectorAll(".r4ws-sstrip, .r4ws-stop").forEach((x) => ro.observe(x)); }
  }
  function wsSessFit() {          // the board fills the window under the filters
    const f = sessFrame(); if (!f) return;
    const top = f.getBoundingClientRect().top + window.scrollY;
    // [E1] with the three columns the chat ends level with the two columns beside it (12 px above the window's foot)
    const want = (TPCOL.matches ? Math.max(420, Math.round(window.innerHeight - top - 12)) : Math.max(520, Math.round(window.innerHeight - top - 24))) + "px";
    if (f.style.height !== want) f.style.height = want;
  }
  addEventListener("resize", () => { if (sessFrame()) wsSessFit(); });

  // [round 6] the Sessions button's number: the sessions that need Lee. On the Sessions page it is the board's own count
  // (above); anywhere else this reads the same two tables the board reads, as the signed-in team (only editors may read
  // them), at most once a minute, and counts them with the board's rule for "needs you" (onWall in sessions.html):
  // a question, a permission, out of usage or a "needs" line not cleared since its turn, an answer to Lee's reply, or a
  // reply not gone out after 3 minutes; hidden and closed cards left out. Kept in step with sessions.html by a test.
  // [round 7] the same rule gives the list of those sessions too (Internal Home's "Needs you" lists them): one rule, here.
  function sessNeedsCount(rows, replies, now) { return sessNeedsList(rows, replies, now).length; }
  function sessNeedsList(rows, replies, now) {
    const T = (x) => new Date(x || 0).getTime();
    const last = new Map();
    (replies || []).forEach((x) => { if (!x || !x.board_id || /-report$/.test(x.kind || "") || /^(astra|claude)-(new|start)$/.test(x.kind || "")) return;
      const c = last.get(x.board_id); if (!c || T(x.created_at) >= T(c.created_at)) last.set(x.board_id, x); });
    return (rows || []).filter((r) => {
      if (!r || (r.kind !== "claude" && r.kind !== "astra")) return false;
      if (r.hidden === true || String(r.dismissed_at || "").startsWith("2999")) return false;
      if (r.hidden_at && !((r.turn_ended_at && T(r.turn_ended_at) > T(r.hidden_at)) || (r.state === "approval" && r.last_activity && T(r.last_activity) > T(r.hidden_at)))) return false;
      const dismissed = r.dismissed_at && (!r.turn_ended_at || T(r.dismissed_at) >= T(r.turn_ended_at));
      const x = last.get(r.id);
      if (x && x.status !== "failed" && x.status !== "held") {
        const answered = r.turn_ended_at && T(r.turn_ended_at) > T(x.created_at) && r.state !== "busy";
        if (!answered) return /pending|sending|pending-relay/.test(x.status || "") && now - T(x.created_at) > 3 * 60000;
        return !dismissed;
      }
      return r.state !== "busy" && (r.state === "approval" || r.state === "needs" || r.state === "stopped") && !dismissed;
    });
  }
  // [round 7] one read of the board's two tables, shared by the Sessions button, Internal Home and the task sheet's
  // session labels: at most once a minute, as the signed-in team. null = it could not be read (Home says so quietly).
  function sessRead(force) {
    if (!teamOn() || !TEAM.sb || !sessOwner()) return Promise.resolve(null);          // [E5] the board answers its owner only
    if (!force && WS.sessP && Date.now() - (WS.sessReadAt || 0) < 60000) return WS.sessP;
    WS.sessReadAt = Date.now();
    const since = new Date(Date.now() - 2 * 864e5).toISOString();
    WS.sessP = Promise.all([TEAM.sb.from("session_board").select("id,kind,state,client,title,needs,recap,account,hidden,hidden_at,dismissed_at,turn_ended_at,last_activity"),
      TEAM.sb.from("session_replies").select("board_id,kind,status,created_at").gte("created_at", since).order("created_at")]).then(([a, b]) => {
      if (!a || a.error || !Array.isArray(a.data)) { WS.sess = null; return null; }
      WS.sess = { rows: a.data, replies: b && !b.error && Array.isArray(b.data) ? b.data : [], at: Date.now() };
      try { dispatchEvent(new CustomEvent("m7sessions")); } catch (e) {}
      return WS.sess;
    }, () => { WS.sess = null; return null; });
    return WS.sessP;
  }
  function wsSessCount(force) {
    if (!teamOn() || !TEAM.sb) return;
    if (!force && (WS.sessBusy || Date.now() - (WS.sessAt || 0) < 60000)) return;
    WS.sessBusy = true;
    sessRead(force).then((d) => {
      WS.sessBusy = false;
      if (!d || (sessFrame() && WS.board && WS.board.signedIn)) return;      // the board's own count wins
      WS.sessN = sessNeedsCount(d.rows, d.replies, Date.now()); WS.sessAt = Date.now(); sessBadge();
    }, () => { WS.sessBusy = false; });
  }
  // what a session needs from Lee, in one line: the board's own headline ("What it needs from you": its needs line
  // without the account tag a stopped card carries), else the first sentence of its summary, else its title
  const SESS_TAG = /\s*\[(EventWorks|Personal) (\w*)\]$/;
  function sessHeadline(r) {
    let t = String(r.needs || "").replace(SESS_TAG, "").trim();
    if (!t) { t = (String(r.recap || "").split(/(?<=[.!?:])\s+|\s+[-–•]\s+/)[0] || "").trim(); if (t.length > 110) t = t.slice(0, 109).replace(/\s+\S*$/, "") + "…"; }
    if (!t) t = String(r.title || "It needs you").trim();
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  const sessAgent = (id, kind) => (kind === "astra" || /^astra:/.test(String(id || "")) ? "Astra" : "Claude");
  const sessWhen = (r) => r.turn_ended_at || r.last_activity || null;
  const sessWait = (iso) => { const m = iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000)) : null; if (m == null || isNaN(m)) return null;
    return { m, text: m < 1 ? "just now" : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : wsDays(Math.floor(m / 1440)) }; };
  // a session's state for a task's label: "needs you" (the rule above), "working" (busy now), "finished" (anything else,
  // or no longer on the board: archived). null = the board could not be read: the label shows the session's name only.
  function sessInfo(id, name) {
    const agent = sessAgent(id), d = WS.sess;
    if (!id || !d) return { agent, state: null, text: name || agent, known: false };
    const r = d.rows.find((x) => x && x.id === id);
    let state = "finished";
    if (r) {
      if (sessNeedsList([r], d.replies, Date.now()).length) state = "needs";
      else if (r.state === "busy") state = "working";
    }
    return { agent, state, text: agent + " · " + ({ needs: "needs you", working: "working", finished: "finished" })[state], known: true, title: name || "" };
  }
  // the session's card on the Sessions page: in place when we are in the workspace, else the workspace opens on it
  function openSessionCard(id) {
    if (!id || !sessOwner()) return;          // [E5]
    try { if (window.M7Tasks && typeof M7Tasks.closeTask === "function") M7Tasks.closeTask(); } catch (e) {}
    if (wsOn()) {
      if (wsPage() === "sessions" && sessFrame()) { try { const B = sessFrame().contentWindow.BOARD; if (B && B.focus && B.focus(id)) return; } catch (e) {} }
      WS.sessCard = id;
      if (wsPage() === "sessions") { const app = document.getElementById("app"); const cur = app && app.querySelector(":scope > .r4ws-page"); if (cur) cur.dataset.ws = ""; }
      return wsGo("sessions");
    }
    let name = ""; try { name = String(S.data.client.name || ""); } catch (e) {}
    wsStore("m7r-ws-back", { search: location.search, name });
    wsStore("m7r-ws", "internal"); try { wsStore("m7r-ws-c", S.code); } catch (e) {}
    location.search = "?c=" + encodeURIComponent(S.code) + "&ws=internal&page=sessions&card=" + encodeURIComponent(id);
  }
  window.M7Sessions = { read: sessRead, info: sessInfo, open: openSessionCard, needs: (d) => (d ? sessNeedsList(d.rows, d.replies, Date.now()) : []), headline: sessHeadline };
  addEventListener("m7sessions", () => {          // a fresh read: Home's task labels take the new states in place
    document.querySelectorAll(".r4ws-spill[data-sess]").forEach((b) => { const i = sessInfo(b.dataset.sess, (b.title || "").replace(/^Open the session:?\s*/, ""));
      b.textContent = i.text; b.className = "r4ws-spill r4ws-sp-" + (i.state || "name"); b.setAttribute("aria-label", "Open the session: " + i.text); });
  });
  setInterval(() => { try { if (!document.hidden) wsSessCount(); } catch (e) {} }, 30000);
  function sessBadge() {
    document.querySelectorAll("#sidenav .r4tv-sess").forEach((a) => {
      a.querySelector(".r4tv-sessn")?.remove();
      if (WS.sessN) a.append(E("em", { class: "r4tv-sessn", text: String(WS.sessN), "aria-label": `${WS.sessN} ${WS.sessN === 1 ? "session needs" : "sessions need"} you` }));
    });
  }
  // the button itself, at the top of the left menu above the client's name, on every page of ours (never for a client)
  function wsOpenSessions() {
    if (!sessOwner()) return;          // [E5]
    if (wsOn()) return wsGo("sessions");
    let name = ""; try { name = String(S.data.client.name || ""); } catch (e) {}
    wsStore("m7r-ws-back", { search: location.search, name });          // "‹ Back to <client>" on the Sessions page
    wsStore("m7r-ws", "internal"); try { wsStore("m7r-ws-c", S.code); } catch (e) {}
    location.search = "?c=" + encodeURIComponent(S.code) + "&ws=internal&page=sessions";
  }
  function sessButton(nav) {
    nav.querySelectorAll(".r4tv-sw, .r4tv-sess").forEach((x) => x.remove());
    if (!sessOwner()) return;          // [E5] no Sessions button for a team member who is not the board's owner
    const here = wsOn() && wsPage() === "sessions";
    const a = E("a", { class: "r4tv-sess", href: "?c=" + encodeURIComponent(S.code) + "&ws=internal&page=sessions", "aria-current": here ? "page" : null,
      onclick: (ev) => { ev.preventDefault(); wsOpenSessions(); } },
      E("i", { class: "r4-ico", "aria-hidden": "true", html: MICON.sessions }), E("span", { class: "r4-l", text: "Sessions" }));
    const logo = nav.querySelector(".r4-logo");
    if (logo) logo.after(a); else nav.prepend(a);
    sessBadge(); wsSessCount();
  }
  // [G, Lee 3 Dec 2026] two pages of their own, each in its own file, fetched the first time it is opened:
  //   Reports  (the whole team): panel_workreports.js / .css, window.M7WorkReports.render(root, env)
  //   Accounts (the board's owner only, like Sessions): panel_accounts.js / .css, window.M7Accounts.render(root, env)
  // env: { E, sb, team, owner, me, clients, icons }. render() fills root once and looks after itself from then on.
  const WSX = { reports: { file: "panel_workreports", api: "M7WorkReports", title: "Reports" }, accounts: { file: "panel_accounts", api: "M7Accounts", title: "Accounts" } };
  function wsExtraLoad(x) {
    if (x.p) return x.p;
    return (x.p = new Promise((ok, no) => {
      if (!document.querySelector(`link[href="${x.file}.css"]`)) document.head.append(E("link", { rel: "stylesheet", href: x.file + ".css" }));
      const s = document.createElement("script"); s.src = x.file + ".js"; s.onload = () => (window[x.api] ? ok(window[x.api]) : no(new Error("empty"))); s.onerror = () => no(new Error("load"));
      document.head.append(s);
    }).catch((e) => { x.p = null; throw e; }));
  }
  function wsExtra(root, pg) {
    const x = WSX[pg], wait = E("p", { class: "r4p-note", text: "Opening " + x.title + "…" });
    root.append(E("div", { class: "r4p-top" }, E("div", {}, E("h1", { class: "r4p-h1", text: x.title }))), wait);
    wsExtraLoad(x).then((api) => { if (!root.isConnected) return; root.replaceChildren(); api.render(root, { E, sb: TEAM.sb, team: true, owner: sessOwner(), me: TEAM.me, clients: TEAM.clients || [], internal: TEAM.internal || null, icons: MICON }); })
      .catch((e) => { console.warn("R4-ws " + pg, e); wait.textContent = x.title + " didn't open. Please reload the page."; });
  }
  function wsRender(el, opts) {
    // [E5] page=sessions for someone who is not the board's owner: Home, and the address says so
    if (["sessions", "accounts"].includes(wsAsked()) && !sessOwner()) { try { R4.setUrl({ page: null, card: null }, "replace"); } catch (e) {}
      try { const q = new URLSearchParams(location.search); if (["sessions", "accounts"].includes(q.get("page"))) { q.delete("page"); q.delete("card"); history.replaceState(history.state, "", location.pathname + "?" + q.toString() + location.hash); } } catch (e) {} }
    const pg = wsPage();
    TV.page = "ws:" + pg;
    // Tasks, Sessions, Reports and Accounts hold their own state: a quiet redraw of the same page leaves them alone
    const cur = el.querySelector(":scope > .r4ws-page");
    if (cur && cur.dataset.ws === pg && ["tasks", "sessions", "reports", "accounts"].includes(pg)) return;
    const root = E("div", { class: "r4p r4ws-page r4ws-" + pg + (pg === "home" ? " r4p-home" : pg === "calendar" ? " r4p-calendar" : ""), "data-ws": pg, "data-page": "ws-" + pg });
    if (pg === "tasks") wsTasksPage(root); else if (pg === "sessions") wsSessions(root); else if (pg === "calendar") wsCalendar(root); else if (WSX[pg]) wsExtra(root, pg); else wsHome(root);
    const keep = cur && cur.dataset.ws === pg ? window.scrollY : null;
    el.replaceChildren(root); el.__r4p = "ws-" + pg;
    if (keep != null) window.scrollTo(0, keep); else { try { window.scrollTo(0, 0); } catch (e) {} }
  }
  function wsMenu(nav, list) {
    const pg = wsPage();
    const item = (key, label) => { const b = mItem(key, label, pg === key, () => wsGo(key)); b.classList.add("r4ws-item"); return b; };
    list.replaceChildren(item("home", "Home"), item("tasks", "Tasks"), item("calendar", "Calendar"), item("reports", "Reports"), ...(sessOwner() ? [item("accounts", "Accounts")] : []));      // [round 6] Sessions is the button at the top of the menu
    // [round 3] Home's number: what waits on Lee's yes (from the overview, read at most once a minute)
    if (WS.yesN) wsYesBadge(new Array(WS.yesN));
    wsOverview().then((d) => { if (d && Array.isArray(d.waiting_yes)) wsYesBadge(d.waiting_yes); });
    // the card where the client's name sits: "Internal · M7Alpha team", the switcher kept, no Client view switch
    const box = nav.querySelector(".r4-client");
    if (box && !box.classList.contains("r4ws-client")) {
      const sw = box.querySelector(".cn-sw");
      box.replaceWith(E("div", { class: "r4-client r4ws-client" }, E("div", { class: "r4-cl1" }, E("b", { class: "r4-cname", text: "Internal · M7Alpha team" }), sw || null),
        E("span", { class: "r4-who", text: "Signed in as " + (TEAM.me || "the team") })));
    }
    nav.querySelectorAll(".r4tv-glab, .r4-msg").forEach((x) => x.remove());
    [...nav.querySelectorAll(".r4-foot .r4-foot-b")].forEach((x) => { if (x.dataset.k === "help" || /How it works/.test(x.textContent)) x.remove(); });
    sessButton(nav);          // [round 6] one "Sessions" button (replaces the "Sessions | Client Studio" switch)
    try { R4.menuSync && R4.menuSync(); } catch (e) {}          // [A1] the narrow menu's client button reads "Internal · M7Alpha team"
  }

  // ---------- the menu (r4_shell.js draws it; for us it gets our pages, the Team group and Sessions | Client Studio) ----------
  const SVGI = (inner) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + "</svg>";
  const MICON = {
    reports: SVGI('<path d="M14.5 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.5Z"/><path d="M14 3v4.5h5"/><path d="M9 12.5h6M9 16h6M9 9h2"/>'),
    tasks: SVGI('<path d="m3.5 6.5 1.8 1.8 3.2-3.3M3.5 16.5l1.8 1.8 3.2-3.3"/><path d="M12.5 7h8M12.5 12h8M12.5 17h8"/>'),
    leads: SVGI('<path d="M21 12.5h-5l-1.8 2.8h-4.4L8 12.5H3"/><path d="M6 5.5h12l3 7V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5.5Z"/>'),
    brand: SVGI('<path d="M12 3a9 9 0 0 0 0 18c1 0 1.6-.7 1.6-1.6 0-.5-.2-.8-.4-1.1-.3-.3-.4-.6-.4-1.1 0-.9.7-1.6 1.6-1.6h2A4.6 4.6 0 0 0 21 11c0-4.4-4-8-9-8Z"/><path d="M7.5 12h.01M9.5 7.8h.01M14.2 7.2h.01M17 10.8h.01" stroke-width="2.6"/>'),
    docs: SVGI('<path d="M14.5 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.5Z"/><path d="M14 3v4.5h5"/>'),
    ads: SVGI('<path d="M3.5 10v4a1 1 0 0 0 1 1H7l6 4V5L7 9H4.5a1 1 0 0 0-1 1Z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>'),
    website: SVGI('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.2-3.5-8.5s1.2-6.1 3.5-8.5Z"/>'),
    link: SVGI('<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>'),
    ask: SVGI('<path d="M20.5 12a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.1-4.4A8.5 8.5 0 1 1 20.5 12z"/><path d="M12 8.5v7M8.5 12h7"/>'),
    // [2 Dec 2026] the Internal workspace's menu
    home: SVGI('<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1Z"/>'),
    calendar: SVGI('<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/>'),
    accounts: SVGI('<circle cx="9" cy="8.5" r="3.5"/><path d="M2.8 19.5c.5-3.4 3-5.3 6.2-5.3s5.7 1.9 6.2 5.3"/><path d="M16 5.4a3.3 3.3 0 0 1 0 6.2M18 14.6c1.8.8 2.9 2.500 3.2 4.900"/>'),
    sessions: SVGI('<rect x="3.5" y="4.5" width="17" height="12" rx="2"/><path d="M8.5 20h7M12 16.5V20M7 9h5M7 12h8"/>'),
  };
  addEventListener("popstate", () => { if (wsOn()) setTimeout(() => { try { wsShow(); } catch (e) {} }, 0); });      // Back and forward between the workspace's pages
  function mItem(key, label, pressed, onclick, n) {
    return E("button", { type: "button", class: "r4-item r4tv-mi", "data-key": key, "aria-pressed": String(!!pressed), "aria-current": pressed ? "page" : null, onclick },
      E("i", { class: "r4-ico", "aria-hidden": "true", html: MICON[key] || MICON.docs }), E("span", { class: "r4-l", text: label }), n ? E("em", { class: "r4-n", text: String(n), "aria-label": n + " waiting" }) : null);
  }
  function menu() {
    const nav = document.getElementById("sidenav"); if (!nav || !nav.classList.contains("r4-menu")) return;
    const list = nav.querySelector(".r4-nav"); if (!list) return;
    if (wsOn()) return wsMenu(nav, list);          // [2 Dec 2026] the Internal workspace's own menu
    list.querySelectorAll(".r4tv-mi, .r4tv-glab").forEach((x) => x.remove());
    // Content's number: what waits for Lee (Internal review), not the client's count
    const ci = [...list.querySelectorAll(".r4-item")].find((b) => /^Content$/.test(b.querySelector(".r4-l")?.textContent || ""));
    if (ci) { ci.querySelector(".r4-n")?.remove(); const n = loaded() ? counts().internal : 0; if (n) ci.append(E("em", { class: "r4-n", text: String(n), "aria-label": n + " in Internal review" })); }
    const has = (n) => { try { return PANELS.some((x) => x.name === n); } catch (e) { return false; } };
    const onR3 = (tab) => !R4.page && S.tab === tab;
    const items = [];
    if (has("reports")) items.push(mItem("reports", "Reports", onR3("reports"), () => go("reports")));
    if (has("ads")) items.push(mItem("ads", "Ads", onR3("ads"), () => go("ads")));          // [merge, 11 Dec 2026] the Ads page (panel_campaigns.js)
    if (has("website")) items.push(mItem("website", "Website", onR3("website"), () => go("website")));          // [merge] the Website page (panel_website.js)
    items.push(mItem("tasks", "Tasks", onR3("jobs"), () => go("tasks")));
    if (has("leads")) items.push(mItem("leads", "Leads", onR3("leads"), () => go("leads")));
    if (has("brand")) items.push(mItem("brand", "Brand", onR3("brand"), () => go("brand")));
    if (has("docs")) items.push(mItem("docs", "Documents", onR3("docs"), () => go("docs")));
    list.append(...items);
    // the Team group: Copy client link, Ask a question (the page's own teamAsk)
    const copy = mItem("link", "Copy client link", false, async () => {
      if (await copyText(CLIENT_URL + "?c=" + encodeURIComponent(S.code))) { const l = copy.querySelector(".r4-l"); l.textContent = "Link copied"; setTimeout(() => { if (l.isConnected) l.textContent = "Copy client link"; }, 2500); }
    });
    copy.removeAttribute("aria-pressed");
    const ask = mItem("ask", "Ask a question", false, () => { try { teamAsk(); } catch (e) {} }); ask.removeAttribute("aria-pressed");
    list.append(E("div", { class: "r4tv-glab", text: "Team" }), copy, ask);
    // "How it works" walks the client's own pages: not ours
    [...nav.querySelectorAll(".r4-foot .r4-foot-b")].forEach((x) => { if (x.dataset.k === "help" || /How it works/.test(x.textContent)) x.remove(); });
    // [round 6, Lee 2 Dec 2026] "Sessions", under the logo and above the client's name, with how many sessions need Lee.
    // It replaces the "Sessions | Client Studio" switch, whose Sessions half opened the old board page.
    sessButton(nav);
  }
  const baseSN = renderSideNav;
  renderSideNav = function () { const out = baseSN.apply(this, arguments); try { if (teamOn()) menu(); } catch (e) { console.warn("R4-tv menu", e); } return out; };

  // our Client view: leave our card and grown tile behind
  try { if (typeof setClientView === "function") { const b = setClientView; setClientView = function (on) { if (on) { closeCard({ quiet: true }); document.body.classList.remove("r4tv"); } return b.apply(this, arguments); }; } } catch (e) {}

  // ---------- the cover photo on Home's "Next for you" card (Lee, 26 Nov 2026: "a cover photo like the cards in the
  // content page (but very wide landscape)"), for clients and for us, laptops and phones. One picture per client, at a
  // fixed address next to the page: covers/<client slug>.jpg (2400 x 750). No file, or it fails: the card stays as it
  // was (black). The picture is fetched first and faded in only once it has loaded, so nothing broken ever shows. ----------
  const COV = new Map();          // slug -> true | false, once known
  function coverFor(slug) {
    if (COV.has(slug)) return Promise.resolve(COV.get(slug));
    return new Promise((done) => { const im = new Image(); im.onload = () => done(im.naturalWidth > 0); im.onerror = () => done(false); im.src = "covers/" + encodeURIComponent(slug) + ".jpg"; })
      .then((ok) => { COV.set(slug, ok); return ok; });
  }
  function coverHeroes() {
    const list = document.querySelectorAll("#app .r4p-hero:not([data-cov])"); if (!list.length) return;
    let slug = ""; try { slug = String((S.data && S.data.client && S.data.client.slug) || "").trim(); } catch (e) {}
    list.forEach((hero) => {
      hero.dataset.cov = slug || "-"; if (!slug || !/^[\w-]+$/.test(slug)) return;
      const known = COV.get(slug) === true;
      coverFor(slug).then((ok) => {
        if (!ok || !hero.isConnected || hero.querySelector(".r4cov-img")) return;
        const img = document.createElement("img"); img.className = "r4cov-img"; img.alt = ""; img.decoding = "async"; img.src = "covers/" + encodeURIComponent(slug) + ".jpg";
        const shade = document.createElement("span"); shade.className = "r4cov-shade"; shade.setAttribute("aria-hidden", "true");
        hero.prepend(img, shade); hero.classList.add("r4cov");
        if (known) hero.classList.add("r4cov-in"); else requestAnimationFrame(() => requestAnimationFrame(() => hero.classList.add("r4cov-in")));      // a redraw shows it at once; the first time it fades in
      });
    });
  }
  try { new MutationObserver(coverHeroes).observe(document.body, { childList: true, subtree: true }); } catch (e) {}

  window.R4TV = {
    on: teamOn, go, content, isCheck: (i) => chk(i), select: () => ({ on: SEL.on, ids: [...SEL.ids], phase: SEL.phase, k: SEL.k, n: SEL.n, result: SEL.result }),
    // [2 Dec 2026] dragging a box over the tiles (r4_multi.js) adds what it touched, as ticking each one would
    // [A6, 2 Dec 2026] a task tied to a batch: the ids of that batch's pieces (its name with or without its date)
    batchIds: (k) => { const key = String(k || "").trim(); if (!key) return []; const nd = (t) => { try { return noDate(t); } catch (e) { return t; } };
      // [join-up C3] a task's batch is the pieces' task name (items.task), which is not always the upload batch's name
      return pool().filter((i) => { const b = String(i.batch || "").trim(), t = String(i.task || "").trim(); return b === key || nd(b) === nd(key) || (t && (t === key || nd(t) === nd(key))); }).map((i) => i.id); },
    // [A4, 2 Dec 2026] a box dragged on empty space turns Select multiple on first (r4_multi.js)
    selStart: () => { if (TV.page === "content" && !SEL.on) selStart(); },
    canSelect: () => { try { return TV.page === "content" && canAct() && !TV.card && SEL.phase !== "run"; } catch (e) { return false; } },
    selAdd: (ids) => { if (!SEL.on || SEL.phase === "run" || !Array.isArray(ids)) return; ids.forEach((id) => { if (byId(id)) SEL.ids.add(id); }); SEL.phase = ""; SEL.result = null; redraw(); },
    open: (id, o) => open(id, o), close: () => closeCard(),
    ws: { on: () => wsOn(), page: () => wsPage(), reload: () => { WS.ovP = null; WS.nwP = null; if (wsOn()) { document.querySelector("#app > .r4ws-page")?.remove(); wsShow(); } } },          // [2 Dec 2026] the Internal workspace (for checks)
    state: () => ({ page: R4.page, tab: S.tab, cs: Object.assign({}, TV.cs), card: TV.card ? { id: TV.card.id, run: TV.card.run.length, mode: TV.card.mode, flash: TV.card.flash } : null, loaded: loaded() }),
  };
  // the page may already be drawn as the team (a reload): draw once more now that this file is here
  setTimeout(() => { try { if (teamOn()) { renderApp(); renderSideNav(); } } catch (e) {} }, 0);
})();
