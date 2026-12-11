/* [PART R4-pages, 26 Nov 2026] Release 4: the client's Home, Content and Calendar pages (laptop). Owner: Builder B.
   window.R4P = { render(page, el, opts), channelIcon(name), channelIcons(list), closePop(), shortTitle(t), typeName(piece),
                  dayLabel("YYYY-MM-DD") }
     render("home" | "content" | "calendar", el, opts)  draws the page into el (the page's #app, inside the shell's frame).
       opts.row (Content only): the row key to bring into view and highlight ("From your task on Home").
   Reads only: R4D (src\r4_data.js) and the page's own globals (S, h, PCTX, r3Docs, r3Fig, isArticle, mediaUrl).
   Every piece opens through window.R4C.open(id, { rowKey }); moving between pages goes through window.R4.go(page, opts).
   It writes one thing only: the day of a post moved on the Calendar (item_move_day; "move a post to another day", below).
   R4P.move = { ask(id, opener), to(id, day, opts), dayOf(piece), moving(id), why(piece), arm() }   [11 Dec 2026] */
(function () {
  "use strict";
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const toDate = (s) => new Date(String(s).slice(0, 10) + "T12:00:00");
  const today = () => iso(new Date());
  const dayLabel = (s) => { if (!s) return ""; const d = toDate(s); return isNaN(d) ? String(s) : `${WD[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; };      // "Mon 1 Dec"
  const shortDay = (s) => { if (!s) return ""; const d = toDate(s); return isNaN(d) ? String(s) : `${d.getDate()} ${MON[d.getMonth()]}`; };      // "1 Dec"
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const monday = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); const k = (x.getDay() + 6) % 7; return addDays(x, -k); };
  // no word alone on the last line of a sentence: the last two words are joined with a no-break space
  const nw = (s) => { s = String(s || "").trim().replace(/(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/g, "$1 $2"); const i = s.lastIndexOf(" "); return i > 0 && s.split(" ").length > 2 ? s.slice(0, i) + " " + s.slice(i + 1) : s; };      // [main session] a day and its month never split; the last two words stay together
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  // ---------- channel icons (shared: R4P.channelIcon, also used by the opened card) ----------
  const CH = {
    instagram: { cls: "ig", name: "Instagram", html: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="4.2"/><circle cx="12" cy="12" r="3.3"/><circle cx="16.4" cy="7.6" r=".9" class="f"/></svg>' },
    facebook: { cls: "fb", name: "Facebook", txt: "f" },
    linkedin: { cls: "li", name: "LinkedIn", txt: "in" },
    tiktok: { cls: "tt", name: "TikTok", html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 5v9.2a2.9 2.9 0 1 1-2.4-2.85"/><path d="M13.5 5.2c.6 2 2 3.2 4 3.4"/></svg>' },
    google: { cls: "gg", name: "Google", txt: "G" },
    youtube: { cls: "yt", name: "YouTube", html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="f" d="M10 8.5v7l6-3.5z"/></svg>' },
    email: { cls: "em", name: "Email", html: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="6.5" width="15" height="11" rx="2"/><path d="m5.3 7.5 6.7 5.1 6.7-5.1"/></svg>' },          // [1 Dec 2026]
  };
  const CH_ORDER = ["instagram", "facebook", "linkedin", "tiktok", "google", "youtube"];
  const chKey = (n) => { const k = String(n || "").toLowerCase().replace(/[^a-z]/g, ""); return k === "ig" ? "instagram" : k === "fb" ? "facebook" : k === "li" ? "linkedin" : k; };
  const chName = (n) => (CH[chKey(n)] || {}).name || (String(n || "").slice(0, 1).toUpperCase() + String(n || "").slice(1));
  function channelIcon(name) {
    const k = chKey(name), c = CH[k] || { cls: "xx", name: chName(name), txt: String(name || "?").slice(0, 1).toUpperCase() };
    const el = h("span", { class: "r4p-ch r4p-ch-" + c.cls, title: c.name, role: "img", "aria-label": c.name });
    if (c.html) el.innerHTML = c.html; else el.append(h("span", { "aria-hidden": "true", text: c.txt }));
    return el;
  }
  const channelIcons = (list) => h("span", { class: "r4p-chs" }, ...sortCh(list).map(channelIcon));
  const sortCh = (list) => [...new Set((list || []).map(chKey))].sort((a, b) => (CH_ORDER.indexOf(a) + 99) % 99 - (CH_ORDER.indexOf(b) + 99) % 99);

  // ---------- words for a piece ----------
  const DATE_PART = /^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?\s+\d{1,2}\s+[a-z]{3,}/i;
  function shortTitle(t) {          // "Post 2 · Thu 3 Dec · Two partners, on every file" -> "Two partners, on every file"
    const parts = String(t || "").split(/\s+·\s+/).map((s) => s.trim()).filter(Boolean);
    const keep = parts.filter((s) => !/^(post|ad|advert|story|reel|carousel|video|article)\s*\d+$/i.test(s) && !DATE_PART.test(s) && !/^(pick one|lead form)$/i.test(s));
    return keep.length ? keep[keep.length - 1] : parts[parts.length - 1] || "";
  }
  function typeName(p) {
    if (!p) return "";
    if (p.choice) return "Pick one";
    if (p.panel) return /report/i.test(p.title) ? "Report" : p.kindLabel || "Document";
    try { if (p.it && typeof isArticle === "function" && isArticle(p.it)) return "Article"; } catch (e) {}
    if (p.lib && /article/i.test(p.lib.group || "")) return "Article";
    if (/^lead form\b/i.test(p.title) || (p.lib && /lead form/i.test(p.lib.group || ""))) return "Lead form";
    return p.kindLabel || "Post";
  }
  const MANY = { Post: "posts", Advert: "adverts", Article: "articles", Story: "Stories", Carousel: "carousels", "Lead form": "lead forms", Video: "videos", Reel: "reels", "Photo set": "photo sets", "Pick one": "choices" };
  const countWords = (ps) => { const ts = [...new Set(ps.map((p) => p.choice ? p.kindLabel || "Post" : typeName(p)))]; const n = ps.length; return ts.length === 1 && MANY[ts[0]] ? `${n} ${n === 1 ? ts[0].toLowerCase().replace(/^story$/, "Story") : MANY[ts[0]]}` : plural(n, "piece", "pieces"); };
  const ST_CLS = { wait: "wait", change: "chg", approve: "pub", choose: "pub", scheduled: "sch", published: "pub", done: "plan" };
  // [7 Dec 2026, Lee: "It has no such label"] a piece with no label (approved, on the client's page) gets no chip at all.
  // Our own view names its stages itself (r4_tv.js gives every piece a label), so it keeps its chips.
  const noLabel = (p) => !p.statusLabel && (p.status === "approve" || p.status === "choose");
  const stChip = (p, short) => noLabel(p) ? null : h("span", { class: "r4p-chip r4p-c-" + (ST_CLS[p.status] || "plan"), text: short && p.status === "wait" ? "Waiting" : p.statusLabel || "Planned" });
  const docLen = (p) => { const c = p.panel && p.panel.c, d = (c && c.data) || {}; const n = +(d.page_count || (Array.isArray(d.pages) ? d.pages.length : 0)); return n ? plural(n, "page", "pages") : ""; };
  const docBy = (p) => { const c = p.panel && p.panel.c; return (c && (c.answer_by || (c.data && c.data.answer_by))) || null; };
  const GRAD = ["#2b6c73,#163a40", "#4a5a78,#1e2638", "#7aa35a,#2d4a1e", "#b8574a,#5a2219", "#5d6b70,#262d30", "#a8742a,#5e3d0c"];
  const gradOf = (id) => { let s = 0; for (const c of String(id || "")) s = (s * 31 + c.charCodeAt(0)) >>> 0; return `linear-gradient(160deg,${GRAD[s % GRAD.length]})`; };
  const isTall = (p) => { if (p.kind === "story" || p.kind === "reel") return true; const m = p.media && p.media[0]; return !!(m && m.width && m.height && m.height / m.width >= 1.6); };
  const thumbFor = (m) => { try { return m ? mediaUrl(m.type === "video" ? (m.poster || m.path) : m.path) : null; } catch (e) { return null; } };

  // ---------- moving around ----------
  function openPiece(id, rowKey) { closePop(); try { if (window.R4C && R4C.open) R4C.open(id, { rowKey: rowKey || (window.R4D && R4D.rowOf(id)) || null }); } catch (e) { console.warn("R4P open", e); } }
  function go(page, opts) { closePop(); try { if (window.R4 && R4.go) R4.go(page, opts || {}); } catch (e) { console.warn("R4P go", e); } }
  function goReports() { closePop(); try { if (window.R4 && R4.go) R4.go(null, { r3: "reports" }); } catch (e) {} try { if (typeof r3Go === "function") r3Go("reports"); } catch (e) { console.warn("R4P reports", e); } }

  // ---------- small parts ----------
  const ICON = {
    content: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
    doc: '<svg viewBox="0 0 24 24"><path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 7 20z"/><path d="M14 3.5V8h4M9.5 12h5M9.5 15.5h5"/></svg>',
    report: '<svg viewBox="0 0 24 24"><path d="M5 19.5h14M7.5 16v-4M12 16V7.5M16.5 16v-6"/></svg>',
    pickone: '<svg viewBox="0 0 24 24"><path d="M5 8.5h13l-3.5-3.5M19 15.5H6l3.5 3.5"/></svg>',
    article: '<svg viewBox="0 0 24 24"><rect x="4.5" y="4.5" width="15" height="15" rx="2"/><path d="M8 9h8M8 12.5h8M8 16h5"/></svg>',
    story: '<svg viewBox="0 0 24 24"><rect x="7.5" y="3.5" width="9" height="17" rx="2"/></svg>',
  };
  const ico = (k) => h("span", { class: "r4p-ico", "aria-hidden": "true", html: ICON[k] || ICON.content });
  function taskIcon(t) {
    if (t.kind === "pickone") return "pickone";
    if (t.kind === "doc") return /report/i.test(t.name) ? "report" : "doc";
    const ts = [...new Set(t.pieces.map(typeName))];
    return ts.length === 1 ? ({ Article: "article", Story: "story" }[ts[0]] || "content") : "content";
  }
  function taskType(t) {
    if (t.kind === "pickone") return "Pick one";
    if (t.kind === "doc") return typeName(t.pieces[0]) || "Document";
    const ts = [...new Set(t.pieces.map(typeName))];
    return ts.length === 1 && ts[0] === "Article" ? "Articles" : "Content";
  }
  function figures() {          // "This month": leads and cost per lead (cost per lead rounded, "around"); never lead quality
    const L = S.data && S.data.client && S.data.client.dash_leads, fs = (L && Array.isArray(L.figures)) ? L.figures : [];
    const out = [];
    for (const f of fs) {
      const k = String(f.key || ""), lab = String(f.label || "");
      if (/quality/i.test(k + " " + lab)) continue;
      let big = null; try { const r = typeof r3Fig === "function" ? r3Fig(f) : null; big = r && r.big; } catch (e) {}
      if (k === "new_month") out.push({ o: 0, label: "Leads", big: big || String(f.value), small: "New this month" });
      else if (k === "cpl" || /cost per lead/i.test(lab)) { if (big) out.push({ o: 1, label: "Cost per lead", big, small: "Opens Reports" }); }
      else if (k === "best_source" && f.value) { const v = String(f.value); out.push({ o: 2, label: "Best source", big: v.split(/[:,]/)[0], small: v.split(/[:,]/).slice(1).join(",").trim() || "Opens Reports" }); }
    }
    return { list: out.sort((a, b) => a.o - b.o).slice(0, 2), asOf: L && L.as_of };
  }
  function art(p, w, hgt, opts) {          // the picture of a tile (or a coloured stand-in with the words when there is none)
    const o = opts || {}, m = o.media || (p.media && p.media[0]), src = o.media ? thumbFor(o.media) : p.thumb || thumbFor(m);
    const box = h("div", { class: "r4p-art", style: `width:${w}px;height:${hgt}px;background:${gradOf(p.id + (o.k || ""))}` });
    if (src) box.append(h("img", { src, alt: "", loading: "lazy", decoding: "async", draggable: "false" }));
    else box.append(h("span", { class: "r4p-artw", text: nw(o.words || shortTitle(p.title)) }));
    if (m && m.type === "video") box.append(h("span", { class: "r4p-play", "aria-hidden": "true", html: '<svg viewBox="0 0 24 24"><path d="M9 7v10l8-5z"/></svg>' }));
    return box;
  }

  // ---------- floating cards (Calendar) ----------
  let POP = null;
  function closePop() {
    if (!POP) return;
    const back = POP._back; POP.remove(); POP = null;
    if (back && back.isConnected && (!document.activeElement || document.activeElement === document.body)) back.focus({ preventScroll: true });
  }
  function placePop(pop, anchor) {
    document.body.append(pop); POP = pop;
    const r = anchor.getBoundingClientRect(), W = innerWidth, H = innerHeight, pw = pop.offsetWidth, ph = pop.offsetHeight;
    let x = r.right + 10; if (x + pw > W - 12) x = r.left - 10 - pw; if (x < 12) x = Math.max(12, Math.min(W - pw - 12, r.left));
    let y = r.top - 8; if (y + ph > H - 12) y = H - ph - 12; if (y < 12) y = 12;
    pop.style.left = Math.round(x) + "px"; pop.style.top = Math.round(y) + "px";
    pop.querySelector("button")?.focus({ preventScroll: true });
  }
  document.addEventListener("mousedown", (e) => { if (POP && !POP.contains(e.target) && !e.target.closest(".r4p-ev, .r4p-more")) closePop(); }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && POP) { e.stopPropagation(); closePop(); } }, true);
  addEventListener("resize", closePop);
  document.addEventListener("scroll", (e) => { if (POP && !POP.contains(e.target)) closePop(); }, true);
  // [9 Dec 2026, Lee: "when one clicks on a content item (or task) in calendar, can't the full review window show up? ... the
  // moderately larger card ... can be skipped"] a piece opens its full review window straight away (tasks already did)
  function pieceCard(p, anchor) { openPiece(p.id, R4D.rowOf(p.id)); }
  function pieceCardOld(p, anchor) {
    closePop();
    const rowKey = R4D.rowOf(p.id);
    const when = [p.date ? dayLabel(p.date) + (p.time ? ", " + p.time : "") : "", p.campaign].filter(Boolean).join(" · ");
    const pop = h("div", { class: "r4p r4p-pop", role: "dialog", "aria-label": shortTitle(p.title) || typeName(p) },
      h("div", { class: "r4p-poph" }, h("span", { class: "r4p-chip r4p-c-type", text: typeName(p) }), stChip(p), h("span", { class: "r4p-sp" }), channelIcons(p.platforms),
        h("button", { type: "button", class: "r4p-x", "aria-label": "Close", onclick: closePop, html: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg>' })),
      h("div", { class: "r4p-popt", text: nw(shortTitle(p.title) || typeName(p)) }),
      when ? h("div", { class: "r4p-pops", text: when }) : null,
      art(p, 298, 150),
      h("div", { class: "r4p-popb" }, ...(p.waiting && p.choice ? [h("button", { type: "button", class: "r4p-btn r4p-dark", onclick: () => openPiece(p.id, rowKey) }, "Open to pick one")]
        : p.waiting ? [h("button", { type: "button", class: "r4p-btn r4p-dark", onclick: () => openPiece(p.id, rowKey) }, "Open to review")]      // [review 26 Nov] no Approve here: it could only open the card
        : [h("button", { type: "button", class: "r4p-btn r4p-dark", onclick: () => openPiece(p.id, rowKey) }, "Open")])));
    placePop(pop, anchor);
  }
  function dayCard(day, ps, anchor) {
    closePop();
    const pop = h("div", { class: "r4p r4p-pop r4p-dayp", role: "dialog", "aria-label": dayLabel(day) },
      h("div", { class: "r4p-poph" }, h("b", { class: "r4p-popd", text: dayLabel(day) }), h("span", { class: "r4p-sp" }),
        h("button", { type: "button", class: "r4p-x", "aria-label": "Close", onclick: closePop, html: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg>' })),
      h("div", { class: "r4p-dayl" }, ...ps.map((p) => evBox(p, (b) => pieceCard(p, anchor)))));
    placePop(pop, anchor);
  }

  // ---------- HOME ----------
  function renderHome(root) {
    try { if (typeof r3Docs === "function") r3Docs(); } catch (e) {}
    const tasks = oneContentTask(R4D.tasks()), [first, ...rest] = tasks, n = tasks.length;
    const hr = new Date().getHours(), hello = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
    let who = ""; try { who = String(S.me || PCTX.name || "").trim().split(/\s+/)[0] || ""; } catch (e) {}
    const td = new Date();
    const top = h("div", { class: "r4p-top" },
      h("div", {}, h("h1", { class: "r4p-h1", text: hello + (who ? ", " + who : "") }),
        h("p", { class: "r4p-sub", text: homeLine(n) })),
      h("span", { class: "r4p-datebox", text: `${WD[td.getDay()]} ${td.getDate()} ${MON[td.getMonth()]}` }));
    let hero;
    if (first) {
      const c = first.kind === "doc" && first.pieces[0] && first.pieces[0].panel ? first.pieces[0].panel.c : null;
      const q = c && c.data && c.data.walkthrough && c.data.walkthrough.question && c.data.walkthrough.question.text;
      const details = first.kind === "doc" ? [first.sub, q ? "1 question" : "", first.by ? "Answer by " + dayLabel(first.by) : ""]
        : first.kind === "pickone" ? ["Pick one", plural((first.pieces[0].choice.options || []).length || 2, "option", "options") + " side by side", first.by ? "Answer by " + dayLabel(first.by) : ""]
        : first.merged ? [countWords(first.pieces), first.goOut ? "First goes out " + dayLabel(first.goOut) : "", first.by ? "Answer by " + dayLabel(first.by) : ""]
        : [countWords(first.pieces), first.ok ? `${first.ok} of ${first.total} approved` : "", first.by ? "Answer by " + dayLabel(first.by) : ""];
      // up to three small boxes, only when the task has useful parts
      let parts = [];
      if (first.kind === "content") parts = (first.merged ? first.pieces.slice().sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999"))) : first.pieces)
        .slice(0, 3).map((p) => [p.date ? dayLabel(p.date) : typeName(p), shortTitle(p.title)]);
      else if (first.kind === "pickone") parts = (first.pieces[0].choice.options || []).slice(0, 3).map((o, k) => ["Option " + String.fromCharCode(65 + k), String(o.label || "").replace(/^[A-Z]\s+/, "")]);
      else if (c && c.data && c.data.walkthrough && Array.isArray(c.data.walkthrough.slides)) parts = c.data.walkthrough.slides.map(slidePart).filter(Boolean).slice(0, 3);
      parts = parts.filter((x) => x[1]);
      hero = h("section", { class: "r4p-hero", "aria-label": "Next for you" },
        h("div", { class: "r4p-herot" }, h("div", { class: "r4p-k", text: "Next for you" }), h("h2", { class: "r4p-ask", text: nw(first.ask) }),
          h("div", { class: "r4p-herom", text: details.filter(Boolean).join(" · ") })),
        // [main session, 26 Nov 2026] Lee: the first card "a dimension more similar to the drawn red box": it sits in the
        // left column (beside This month and Coming up) and is taller, with the small boxes and Start along its foot
        h("div", { class: "r4p-herobot" },
          parts.length ? h("div", { class: "r4p-hw" }, ...parts.map(([b, t]) => h("div", {}, h("b", { text: b }), h("span", { text: t })))) : h("span", { class: "r4p-hw" }),
          h("button", { type: "button", class: "r4p-go", onclick: () => startTask(first) }, "Open", h("i", { "aria-hidden": "true" }))));      // Lee: "change 'start' to 'open'"
    } else {
      hero = h("section", { class: "r4p-hero r4p-calm", "aria-label": "Next for you" },
        h("span", { class: "r4p-tick", "aria-hidden": "true", html: '<svg viewBox="0 0 24 24"><path d="M6 12.5 10.5 17 18.5 7.5"/></svg>' }),
        h("div", { class: "r4p-herot" }, h("div", { class: "r4p-k", text: "Next for you" }), h("h2", { class: "r4p-ask", text: "Nothing needs you right now." }),
          h("div", { class: "r4p-herom", text: nw("We'll tell you when something's ready.") })));
    }
    const taskCard = (t) => {
      const isC = t.kind === "content";
      const st = isC ? h("span", { class: "r4p-chip r4p-c-rev", text: `${t.pieces.length} to review` })
        : h("span", { class: "r4p-chip r4p-c-wait", text: t.by ? "Answer by " + shortDay(t.by) : "Waiting for you" });
      const sub = isC && t.merged ? [countWords(t.pieces), t.goOut ? "first goes out " + shortDay(t.goOut) : "", "opens Content"]
        : isC ? [countWords(t.pieces), t.by ? "answer by " + shortDay(t.by) : "", "opens Content at this row"]
        : [t.kind === "pickone" ? "2 options side by side" : t.sub, "opens here as a large card"];
      const act = () => startTask(t);
      return h("div", { class: "r4p-card r4p-task", onclick: (e) => { if (!e.target.closest("button")) act(); } },
        ico(taskIcon(t)),
        h("div", { class: "r4p-taskt" }, h("div", { class: "r4p-chips" }, h("span", { class: "r4p-chip r4p-c-type", text: taskType(t) }), st),
          h("b", { text: nw(t.name) }), h("small", { text: nw(sub.filter(Boolean).join(" · ")) })),
        h("button", { type: "button", class: "r4p-btn" + (isC ? "" : " r4p-dark"), onclick: act, "aria-label": (isC ? "Go to Content: " : "Open: ") + t.name }, isC ? "Go to Content ›" : "Open"));
    };
    const F = figures();
    const kpis = F.list.length ? h("div", {},
      h("div", { class: "r4p-sec" }, h("span", { text: "This month" }), F.asOf ? h("em", { text: "Figures from " + shortDay(F.asOf) }) : null),
      h("div", { class: "r4p-kpis" + (F.list.length === 1 ? " r4p-one" : "") }, ...F.list.map((f) => h("button", { type: "button", class: "r4p-card r4p-kpi", onclick: goReports, "aria-label": `${f.label}: ${f.big}. Opens Reports` },
        h("small", { text: f.label }), h("b", { text: f.big }), h("small", { text: f.small }))))) : null;
    const t0 = today();
    const soon = R4D.pieces().filter((p) => !p.panel && p.date && p.date >= t0).sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || ""))).slice(0, 4);
    const coming = h("div", {},
      h("div", { class: "r4p-sec" }, h("span", { text: "Coming up" })),
      soon.length ? h("div", { class: "r4p-card r4p-soon" }, ...soon.map((p) => { const d = toDate(p.date);
        return h("button", { type: "button", class: "r4p-mini", onclick: () => openPiece(p.id), "aria-label": `${dayLabel(p.date)}: ${shortTitle(p.title)}, ${p.statusLabel}` },
          h("span", { class: "r4p-mind" }, h("b", { text: String(d.getDate()) }), h("span", { text: WD[d.getDay()] })),
          h("span", { class: "r4p-mint" }, h("b", { text: shortTitle(p.title) || typeName(p) }),
            h("span", { class: "r4p-mins" }, channelIcons(p.platforms), p.time ? h("span", { text: p.time }) : null, stChip(p)))); }))
        : h("div", { class: "r4p-card r4p-soon r4p-none", text: "Nothing planned yet." }),
      h("div", { class: "r4p-right" }, h("button", { type: "button", class: "r4p-btn r4p-sm", onclick: () => go("calendar") }, "Open the Calendar ›")));
    // the first card heads the left column, the other tasks under it; This month and Coming up on the right from the top
    // [1 Dec 2026] the client's tasks (window.M7Tasks, panel_tasks.js): "Your tasks" (late first, then due soon) under the
    // waiting work, and "With M7Alpha" (what we are doing for them) under Coming up. Nothing shows when there are none, or
    // when the Tasks part is missing or does not answer.
    const yours = h("div", { class: "r4p-tkblock", "data-tk": "yours", hidden: true }), ours = h("div", { class: "r4p-tkblock", "data-tk": "withus", hidden: true });
    tasksSummary(PCTXsafe()).then((d) => {
      if (!d || !yours.isConnected) return;
      // [A5, Lee 2 Dec 2026] one thing, not two: a task tied to a document that already shows on Home as its own task
      // (the document's card, with its ask) is not listed a second time under "Your tasks"
      const homeDocs = new Set(); try { tasks.forEach((t) => (t.pieces || []).forEach((p) => { if (p && p.panel) homeDocs.add(String(p.id)); })); } catch (e) {}
      const dup = (t) => !!(t && t.link && t.link.kind === "document" && homeDocs.has("pc-document-" + t.link.id));
      const late = arr(d.late).filter(notDone).filter((t) => !dup(t)), soon = arr(d.soon).filter(notDone).filter((t) => !dup(t)), us = arr(d.withUs).filter(notDone).filter((t) => !dup(t));
      if (late.length || soon.length) {
        yours.replaceChildren(h("div", { class: "r4p-sec" }, h("span", { text: "Your tasks" })),
          h("div", { class: "r4p-card r4p-soon r4p-tklist" }, ...late.map((t) => taskLine(t, "late")), ...soon.map((t) => taskLine(t, "soon"))));
        yours.hidden = false;
      }
      if (us.length) {
        const list = us.slice().sort(byDue).slice(0, 4);
        ours.replaceChildren(h("div", { class: "r4p-sec" }, h("span", { text: "With M7Alpha" })),
          h("div", { class: "r4p-card r4p-soon r4p-tklist" }, ...list.map((t) => taskLine(t, "us"))),
          h("div", { class: "r4p-right" }, h("button", { type: "button", class: "r4p-btn r4p-sm", onclick: goTasks }, "See all tasks ›")));
        ours.hidden = false;
      }
    });
    root.append(top, h("div", { class: "r4p-grid" },
      h("div", { class: "r4p-main" }, hero, ...(rest.length ? [h("div", { class: "r4p-sec" }, h("span", { text: "Also waiting for you" })), ...rest.map(taskCard)] : []), yours),
      h("div", { class: "r4p-side" }, kpis, coming, ours)));
  }
  // [1 Dec 2026] Lee: one main content task. With more than one content task waiting, Home shows ONE, "Please review your
  // content" (every piece, the soonest go-out date), which opens Content on All with every task as its row. Plans, reports
  // and other documents keep their own tasks. Only Home's list changes: Content's rows are still one per task.
  function oneContentTask(ts) {
    const ct = ts.filter((t) => t.kind === "content");
    if (ct.length < 2) return ts;
    const pieces = ct.flatMap((t) => t.pieces);
    const goOut = pieces.map((p) => p.date).filter(Boolean).sort()[0] || null, by = ct.map((t) => t.by).filter(Boolean).sort()[0] || null;
    const one = { key: "r4:content", kind: "content", merged: true, name: "Please review your content", ask: "Please review your content", by, goOut, sub: "",
      total: ct.reduce((a, t) => a + (t.total || 0), 0), ok: ct.reduce((a, t) => a + (t.ok || 0), 0), pieces, tasks: ct };
    const out = []; let put = false;
    ts.forEach((t) => { if (t.kind !== "content") out.push(t); else if (!put) { out.push(one); put = true; } });
    return out;
  }
  // [1 Dec 2026] tasks: window.M7Tasks.summary(ctx) -> Promise of { late, soon, withUs, waitingOnClient } (each a list of
  // { id, title, due_on, assignee, for_client, done }) and M7Tasks.openTask(id); read at most once a minute per client
  const TK = { key: null, at: 0, p: null };
  const arr = (x) => (Array.isArray(x) ? x : []);
  const notDone = (t) => t && t.id != null && !t.done;
  const byDue = (a, b) => String(a.due_on || "9999").localeCompare(String(b.due_on || "9999"));
  const PCTXsafe = () => { try { return PCTX; } catch (e) { return null; } };
  function tasksSummary(ctx) {
    const M = window.M7Tasks;
    if (!ctx || !M || typeof M.summary !== "function") return Promise.resolve(null);
    let key = ""; try { key = (ctx.team ? "t:" : "c:") + S.code; } catch (e) {}
    if (TK.key === key && TK.p && Date.now() - TK.at < 60000) return TK.p;
    TK.key = key; TK.at = Date.now();
    TK.p = Promise.resolve().then(() => M.summary(ctx)).then((d) => (d && typeof d === "object" ? d : null), () => null);
    return TK.p;
  }
  function openTask(id) { try { if (window.M7Tasks && typeof M7Tasks.openTask === "function") return M7Tasks.openTask(id); } catch (e) { console.warn("R4P task", e); } goTasks(); }
  function goTasks() { closePop(); try { if (window.R4TV && R4TV.on && R4TV.on()) return R4TV.go("tasks"); } catch (e) {} try { window.R4 && R4.go && R4.go("tasks"); } catch (e) { console.warn("R4P tasks", e); } }
  function taskLine(t, mode) {          // mode: "late" | "soon" | "us"
    const due = t.due_on ? dayLabel(String(t.due_on).slice(0, 10)) : "";
    const tag = mode === "late" ? (due ? "Was due " + due : "Late") : due ? "Due " + due : "";
    return h("button", { type: "button", class: "r4p-mini r4p-tk" + (mode === "late" ? " r4p-tklate" : ""), "data-task": String(t.id), onclick: () => openTask(t.id),
      "aria-label": `${String(t.title || "Task")}${tag ? ", " + tag : ""}. ${t.link && t.link.kind === "document" ? "Opens the document" : t.link && t.link.kind ? "Opens Content" : "Opens the task"}` },
      h("span", { class: "r4p-mint" }, h("b", { text: String(t.title || "Task") }),
        h("span", { class: "r4p-mins" }, tag ? h("span", { class: "r4p-chip r4p-c-" + (mode === "late" ? "chg" : mode === "soon" ? "wait" : "plan"), text: tag }) : null,
          mode === "us" && t.assignee ? h("span", { text: String(t.assignee) }) : null)));
  }
  function slidePart(s) {          // one small box from a plan's own slide: its title and one short detail
    if (!s || !s.title || s.kicker) return null;
    const pts = Array.isArray(s.points) ? s.points : [], f = Array.isArray(s.figures) && s.figures[0];
    const clean = (x) => String(x || "").trim().replace(/[.:]+$/, "");
    let d = "";
    if (f && f.value) d = `${f.value} ${f.label || ""}`.trim();
    else if (pts.length && pts.every((x) => x && x.lead)) d = pts.slice(0, 3).map((x) => clean(x.lead)).join(", ");
    else if (s.numbered && pts.length) d = plural(pts.length, "step", "steps");
    else if (pts.length) d = clean(typeof pts[0] === "string" ? pts[0] : pts[0].text);
    else if (s.body) d = String(s.body);
    return d ? [String(s.title), d] : null;
  }
  function homeLine(n) {          // [review 26 Nov] tasks, then waiting pieces (the same count as the menu and Content's "Waiting for you")
    if (!n) return "Nothing needs your answer right now.";
    if (n === 1) return "You have one thing to look at. Start here.";
    // content pieces only, as Content counts them; documents and reports are among the "things" (Lee, 26 Nov 2026)
    let m = 0; try { m = R4D.pieces().filter((p) => p.waiting).length; } catch (e) {}
    // [review2 fix, 26 Nov] "5 things, including 16 pieces" did not add up (item 14): two sentences instead
    return `You have ${n} things to look at.` + (m > n ? ` ${m} pieces of content are waiting.` : "") + " Start with this one.";
  }
  function startTask(t) {
    if (!t) return;
    if (t.merged) { VW.view = "all"; CS.filter = "all"; CS.task = null; CS.showAbove = false; return go("content", {}); }      // every task as its row
    if (t.kind === "content") return go("content", { row: t.key });
    const p = t.pieces[0]; if (p) openPiece(p.id, t.key);
  }

  // ---------- grown tile on Content (main session, 26 Nov 2026) ----------
  // Lee: "when one hovers over card in content page ..., the card enlarges MODERATELY (by around 30%) and moves higher in
  // the z-axis (over neighbours) and, only when it is enlarged, shows the different action buttons (comment, approve,
  // open). clicking 'open' or clicking anywhere on the card then enlarges it fully". Articles grow 15% and show their
  // first line. The grown tile is a copy drawn over the page: the rows scroll sideways and would cut a tile growing in place.
  // Approve only where the tile shows the whole piece (one picture, not a video): carousels, videos, two sizes, articles
  // and choices say "Open to review" instead, so nobody approves slides or words they have not seen. Approve shows the
  // words first. Saves go through R4C.quick (the card's own note), with Undo.
  const HV = { el: null, timer: 0, out: 0, pinned: false, id: null, doneAt: 0, watch: 0, gone: 0, stage: "" };      // [review2 fix, 26 Nov] stage: "" | "busy" (Approve pressed, name box, saving) | "write" (comment box) | "done"
  const canHover = () => { try { return matchMedia("(hover: hover) and (pointer: fine)").matches; } catch (e) { return false; } };
  const calm = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
  function hvClose(force) {
    clearTimeout(HV.timer); clearTimeout(HV.out);
    if (!HV.el || (HV.pinned && !force)) return;
    clearInterval(HV.watch); HV.watch = 0; HV.gone = 0;      // [review2 fix, 26 Nov] see hvGuard
    HV.el.remove(); HV.el = null; HV.pinned = false; HV.id = null; HV.doneAt = 0; HV.stage = "";
  }
  // [review2 fix, 26 Nov] a card kept open (Approve or Comment pressed) stays through the page's redraw after an answer, but
  // not once Content has gone (another page from the menu, Back), the large card has opened, or something removed it
  function hvGuard() {
    if (!HV.el) return;
    if (!HV.el.isConnected) return hvClose(true);
    let gone = !document.querySelector("#app > .r4p-content");
    try { if (window.R4C && R4C.isOpen && R4C.isOpen()) gone = true; } catch (e) {}
    HV.gone = gone ? HV.gone + 1 : 0;
    if (HV.gone >= 2) hvClose(true);
  }
  // [review2 fix, 26 Nov] where the pointer really is. Chrome also fires "mouse enter" when the page moves under a pointer
  // that has not moved (a row's › arrow scrolling the row, the redraw after an answer): such a tile must not grow by itself,
  // nor take over an "Approved / Undo" card (review2 items 8 and 10). PT.real: the last mouse move changed the position.
  const PT = { x: -1, y: -1, real: false };
  addEventListener("mousemove", (e) => { PT.real = e.clientX !== PT.x || e.clientY !== PT.y; PT.x = e.clientX; PT.y = e.clientY; }, { capture: true, passive: true });
  const enterReal = (e) => PT.x < 0 || e.clientX !== PT.x || e.clientY !== PT.y;      // "mouse enter" fires before that move's "mouse move"
  function hvLater() { clearTimeout(HV.timer); clearTimeout(HV.out); if (HV.el && !HV.pinned) HV.out = setTimeout(() => hvClose(), 140); }
  function hvSoon(tileEl, p, rowKey) {
    if (HV.el && !HV.el.isConnected) hvClose(true);
    // an "Approved / Undo" card gives way to the next tile the person moves to, but not in its first moments. Callers pass
    // only real moves (see PT), so a tile that slides under a still pointer when the page redraws cannot take over
    // [review2 fix, 26 Nov: was any "mouse enter" after 1.5 s]
    if (HV.pinned && HV.doneAt && Date.now() - HV.doneAt > 400 && HV.id !== p.id) hvClose(true);
    if (!canHover() || HV.pinned) return;
    try { if (window.R4C && R4C.isOpen && R4C.isOpen()) return; } catch (e) {}
    clearTimeout(HV.out); clearTimeout(HV.timer);
    if (HV.el && HV.id === p.id) return;
    HV.timer = setTimeout(() => hvOpen(tileEl, p, rowKey), HV.el ? 70 : 260);
  }
  // Lee, second look (26 Nov 2026): "the card image enlarges by 30%, scaling up, to show a bigger view of the image + sees
  // three buttons at the bottom left [approve, comment, open]. caption remains hidden unless one clicks on the card". So the
  // grown tile is the picture alone, with the buttons on it; Approve saves at once (with Undo); the words stay in the card.
  function quickKind(p) {
    if (!p.waiting) return "done";
    if (p.choice) return "pick";          // a choice is made in the card, not approved from the tile
    return "ok";
  }
  function firstLine(p) {          // an article's first line of text (headings and picture marks skipped)
    const raw = String((p.it && p.it.caption) || (p.lib && p.lib.caption) || "").replace(/\r/g, ""), t = shortTitle(p.title).toLowerCase();
    for (let ln of raw.split(/\n+/)) {
      ln = ln.replace(/\[pic:[^\]]*\]/g, "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/__([^_]+)__/g, "$1").trim();
      if (!ln || /^#{1,6}\s/.test(ln) || ln.toLowerCase() === t) continue;
      return ln;
    }
    return "";
  }
  function hvOpen(tileEl, p, rowKey) {
    hvClose(true);
    if (!tileEl.isConnected) return;
    const pic = tileEl.querySelector(".r4p-art, .r4p-pick"); if (!pic) return;
    const isArt = typeName(p) === "Article", k = isArt ? 1.5 : 2;      // Lee: posts twice the size (100% bigger), articles 50%
    const r = pic.getBoundingClientRect(); if (r.width < 20 || r.bottom < 0 || r.top > innerHeight) return;
    // [review2 fix, 26 Nov] a pick one: the band above the two options held the tile's "Pick one" label, which the grown copy
    // leaves out; the copy is moved up by that band so no empty strip shows (item 11)
    const o1 = pic.classList.contains("r4p-pick") && pic.querySelector(".r4p-picko");
    const cut = o1 ? Math.max(0, Math.round(o1.getBoundingClientRect().top - r.top - 6)) : 0;
    const w = Math.round(r.width * k), ph = Math.round((r.height - cut) * k);
    const copy = pic.cloneNode(true);
    Object.assign(copy.style, { position: "absolute", left: "0", top: -cut * k + "px", width: r.width + "px", height: r.height + "px", transform: `scale(${k})`, transformOrigin: "0 0", margin: "0" });
    const open = () => { hvClose(true); openPiece(p.id, rowKey); };
    const picBtn = h("button", { type: "button", class: "r4p-hv-pic", "aria-label": "Open " + (shortTitle(p.title) || typeName(p)), onclick: open }, copy);
    // Lee: "can the buttons hover [without background], below the card?" and "can 'waiting for you' disappear when artwork
    // is enlarged". The grown picture sits in its own box; the buttons float under it with nothing behind them.
    // an article: its title and first line stay on the picture (the tile's own title is hidden in the copy)
    const head = isArt ? h("div", { class: "r4p-hv-head" }, h("b", { text: nw(shortTitle(p.title)) }), firstLine(p) ? h("span", { text: firstLine(p) }) : null) : null;
    const box = h("div", { class: "r4p-hv-box", style: `width:${w}px;height:${ph}px` }, picBtn, isArt ? h("span", { class: "r4p-hv-shade", "aria-hidden": "true" }) : null, head);
    const bar = h("div", { class: "r4p-hv-bar" });
    const card = h("div", { class: "r4p-hv" + (isArt ? " r4p-hv-art" : ""), role: "group", "aria-label": `${typeName(p)}: ${shortTitle(p.title) || typeName(p)}`,
      style: `width:${w}px`, onmouseenter: () => { clearTimeout(HV.out); }, onmouseleave: hvLater }, box, bar);
    // the status label goes while the tile is grown (the tile underneath keeps it); the slide count keeps its normal size
    [...copy.children].forEach((c) => { if (c.classList.contains("r4p-tl")) c.remove(); else if (c.classList.contains("r4p-n")) box.append(c); });
    const fill = (...kids) => bar.replaceChildren(...kids.filter((x) => x != null && x !== ""));      // (replaceChildren would print "null")
    const B = (label, cls, fn) => h("button", { type: "button", class: "r4p-hv-b" + (cls ? " " + cls : ""), onclick: fn }, label);
    const msgEl = (t, kind) => t ? h("p", { class: "r4p-hv-msg" + (kind ? " " + kind : ""), role: "status", text: t }) : null;
    const kind = quickKind(p);
    function buttons(note) {
      HV.pinned = false; HV.doneAt = 0; HV.stage = "";
      const acts = kind === "ok" ? [B("Approve", "main", approve), B("Comment", "", comment), B("Open", "", open)]
        : kind === "pick" ? [B("Comment", "", comment), B("Open to pick", "main", open)]
        : p.it ? [B("Comment", "", comment), B("Open", "main", open)] : [B("Open", "main", open)];
      fill(h("div", { class: "r4p-hv-acts" }, ...acts), note || null);
    }
    async function approve(e) {
      HV.pinned = true; HV.stage = "busy";
      const btn = e && e.currentTarget; if (btn) btn.disabled = true;
      const res = await R4C.quick(p.id, "approve");
      if (!res.ok) { buttons(msgEl(res.msg, "err")); HV.pinned = !!res.msg; return; }
      done("Approved", true);
    }
    function comment() {
      HV.pinned = true; HV.stage = "write";
      const ta = h("textarea", { class: "r4p-hv-ta", rows: "3", placeholder: "Write a comment, or the words you'd prefer", "aria-label": "Your comment" });
      const send = B("Send", "main", async () => {
        if (!ta.value.trim()) { ta.focus(); return; }
        send.disabled = true;
        const res = await R4C.quick(p.id, "comment", { comment: ta.value.slice(0, 5000) });
        if (!res.ok) { send.disabled = false; const m = bar.querySelector(".r4p-hv-msg"); if (m) m.remove(); if (res.msg !== "") bar.append(msgEl(res.msg || "That didn't send.", "err")); return; }      // [review2 fix, 26 Nov] "" = the name box was cancelled: no error
        done("Sent to the team", true);      // [review2 fix, 26 Nov] with Undo, as the big card offers after a comment (item 9)
      });
      // [review2 fix, 26 Nov] a comment asks for changes (Release 3's rule): say so before it is sent, as the side panel does (item 9)
      fill(h("div", { class: "r4p-hv-panel" }, ta, h("p", { class: "r4p-hv-hint", text: "A comment asks us to look at this piece again." }),
        h("div", { class: "r4p-hv-acts" }, B("Cancel", "", () => buttons()), send)));
      ta.focus({ preventScroll: true });
    }
    function done(text, canUndo) {
      HV.pinned = true; HV.doneAt = Date.now(); HV.stage = "done";
      const acts = [h("span", { class: "r4p-hv-done", role: "status" }, h("i", { "aria-hidden": "true", html: '<svg viewBox="0 0 20 20"><path d="m5 10.5 3.2 3.2L15 6.8"/></svg>' }), text)];
      if (canUndo) acts.push(B("Undo", "", async (e) => {
        e.currentTarget.disabled = true;
        const res = await R4C.quickUndo(p.id);
        if (!res.ok) { bar.append(msgEl(res.msg, "err")); return; }
        fill(h("div", { class: "r4p-hv-acts" }, h("span", { class: "r4p-hv-done", role: "status", text: "Taken back" }), B("Close", "", () => hvClose(true))));
      }));
      acts.push(B("Close", "", () => hvClose(true)));      // [review2 fix, 26 Nov] a press outside no longer closes it (items 2, 5)
      fill(h("div", { class: "r4p-hv-acts" }, ...acts));
    }
    buttons();
    document.body.append(card); HV.el = card; HV.id = p.id;
    HV.watch = setInterval(hvGuard, 400);      // [review2 fix, 26 Nov]
    // centred on the tile, kept on screen and clear of the left menu
    const app = document.getElementById("app"), minL = Math.max(8, app ? app.getBoundingClientRect().left + 4 : 8);
    const left = Math.min(Math.max(r.left + r.width / 2 - w / 2, minL), innerWidth - w - 10);
    const top = Math.min(Math.max(r.top + r.height / 2 - ph / 2, 8), innerHeight - card.offsetHeight - 10);
    Object.assign(card.style, { left: Math.round(left) + "px", top: Math.round(top) + "px" });
    card.style.transformOrigin = `${Math.round(r.left + r.width / 2 - left)}px ${Math.round(r.top + r.height / 2 - top)}px`;      // grows out of the tile
    if (!calm() && card.animate) card.animate([{ transform: `scale(${(1 / k).toFixed(3)})` }, { transform: "none" }], { duration: 170, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
  // [review2 fix, 26 Nov] (items 2 and 5) Once Approve or Comment is pressed the card is kept: the name box asked on a first
  // answer, a comment being written, a save on its way, then "Approved" with Undo. A press outside no longer closes it (it
  // closed the card while the name was typed, and threw away a typed comment). Escape: the name box handles its own Escape
  // and the card stays; typed words or a save on its way keep the card (Cancel closes it); otherwise Escape closes it.
  const nameAsked = () => { const m = document.getElementById("modal"); return !!(m && !m.hidden && m.childElementCount); };
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !HV.el || nameAsked()) return;
    e.stopPropagation();
    const ta = HV.el.querySelector(".r4p-hv-ta");
    if (ta ? ta.value.trim() : HV.stage === "busy") return;
    hvClose(true);
  }, true);
  // only the person's own scrolling closes it (the page's redraw after an answer also scrolls, and must not)
  addEventListener("wheel", (e) => { if (HV.el && !HV.pinned && !HV.el.contains(e.target)) hvClose(); }, { capture: true, passive: true });
  addEventListener("mousedown", (e) => { if (HV.el && !HV.stage && !HV.el.contains(e.target)) hvClose(true); }, true);
  // while a comment is written or a save is on its way, a click outside does nothing at all (it would open another piece or
  // page, and the words would be lost); the comment box gets the focus back
  addEventListener("click", (e) => {
    if (!HV.el || (HV.stage !== "busy" && HV.stage !== "write") || HV.el.contains(e.target) || nameAsked() || (e.target.closest && e.target.closest("#modal"))) return;
    e.preventDefault(); e.stopPropagation();
    const ta = HV.el.querySelector(".r4p-hv-ta"); if (ta) ta.focus({ preventScroll: true });
  }, true);
  addEventListener("resize", () => hvClose(true));

  // ---------- CONTENT ----------
  const CS = { filter: "all", wide: new Set(), showAbove: false, lastRow: null, task: null };
  const FILTERS = [["all", "All stages"], ["wait", "Waiting for you"], ["approve", "Coming up"], ["scheduled", "Scheduled"], ["published", "Published"]];
  const passes = (p) => { const f = CS.filter; if (f === "all") return true; if (f.startsWith("ch:")) return (p.platforms || []).map(chKey).includes(f.slice(3));
    if (f === "approve") return p.status === "approve" || p.status === "choose" || p.status === "scheduled"; return p.status === f; };      // [7 Dec 2026] "Coming up"

  // ---------- [1 Dec 2026] Content's five views: All, Posts, Adverts, Newsletters, Articles ----------
  // Lee's rules (1 Dec 2026), for the client's view here and our own team view (r4_tv.js uses these parts through R4P.vw):
  // - All (the default): every kind, each in its own tile shape; an email series ("chain") is ONE tile, a single email its own.
  // - Posts: promo organic or empty, and "both". Adverts: promo promotional / advert / ad, and "both" (a "both" piece shows in
  //   both). Articles and emails are in neither. Adverts' rows are the client's tasks; an advert with a portrait and a tall
  //   file shows both side by side.
  // - Articles: the landscape tiles, two across on a laptop, with reading time, where it goes out, the date and the stage,
  //   soonest first. Newsletters: each series whole (Starts when / Stops when, its emails in order with the wait between
  //   them), then "Single emails". With a stage chosen, a series still shows whole and the emails outside it are greyed.
  // - Only the views with something in them get a button ("All" always); no buttons at all when only one kind exists.
  // - ?view=newsletters (all | posts | adverts | newsletters | articles) opens Content on that view.
  // The series come from get_newsletters (client) or email_chains + the items' chain columns (team), read once per client
  // per visit and only when there are emails. Every failure reads as "no series": each email then shows under Single emails.
  const VIEWS = [["all", "All"], ["posts", "Posts"], ["adverts", "Adverts"], ["newsletters", "Newsletters"], ["articles", "Articles"]];
  const VKEYS = VIEWS.map((x) => x[0]);
  const VW = { view: null, pieces: [], scrollTo: null };
  const urlView = () => { try { const v = new URLSearchParams(location.search).get("view"); return VKEYS.includes(v) ? v : null; } catch (e) { return null; } };
  const setUrlView = (v) => { try { if ((urlView() || "all") !== (v || "all") && window.R4 && R4.setUrl) R4.setUrl({ view: v && v !== "all" ? v : null }, "replace"); } catch (e) {} };
  const ADV = /^(promotional|advert|ad|promo|paid)$/;
  // a piece's class: "email" | "article" | "post" | "advert" | "both"
  function vClass(o) {
    if (o.email) return "email";
    if (o.article) return "article";
    const pr = String(o.promo || "").toLowerCase().trim();
    if (pr === "both") return "both";
    if (ADV.test(pr) || /^(advert|ad)$/i.test(String(o.kind || ""))) return "advert";
    return "post";
  }
  const vIn = (v, c) => v === "all" || (v === "posts" && (c === "post" || c === "both")) || (v === "adverts" && (c === "advert" || c === "both"))
    || (v === "newsletters" && c === "email") || (v === "articles" && c === "article");
  function vList(classes) {          // the view buttons: "All" and each view with a piece in it; none when only one kind exists
    const cs = [...classes], kinds = VKEYS.filter((v) => v !== "all" && cs.some((c) => vIn(v, c)));
    return kinds.length > 1 ? ["all", ...kinds] : [];
  }
  function vBar(list, cur, pick, extra) {
    const more = (extra || []).filter(Boolean);
    if (!list.length && !more.length) return null;
    return h("div", { class: "r4p-filters r4p-views", role: "group", "aria-label": "View" },
      ...(list.length ? list : ["all"]).map((k) => h("button", { type: "button", class: "r4p-fchip r4p-vchip", "data-view": k, "aria-pressed": String(cur === k), onclick: () => pick(k) }, VIEWS.find((x) => x[0] === k)[1])),
      ...more);
  }
  // reading time, at about 200 words a minute
  function readMins(text) {
    const n = String(text || "").replace(/<[^>]+>/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    return n ? Math.max(1, Math.round(n / 200)) : 0;
  }
  const readWords = (m) => (m ? `${m} minute read` : "");
  const whereWords = (pl) => { const l = sortCh(pl || []).filter((c) => !/^e-?mail$/.test(c)).map(chName); return l.length > 2 ? l.slice(0, -1).join(", ") + " and " + l[l.length - 1] : l.join(" and "); };
  // the wait before an email in a series: "Straight away" for the first when none is set; "2 days" reads "2 days later"
  function waitWords(w, first) {
    const s = String(w == null ? "" : w).trim();
    if (!s) return first ? "Straight away" : "";
    if (/^(0|none|now|immediately|instant(ly)?|straight away|right away)$/i.test(s)) return "Straight away";
    if (/^\d+\s*(minute|hour|day|week|month)s?$/i.test(s)) return s.replace(/^(\d+)\s*/, "$1 ") + " later";
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  const NL = { key: null, state: "", data: null, tok: 0 };
  const NL_EMPTY = { chains: [], singles: [] };
  function nlNorm(d) {
    try {
      const arr = (x) => (Array.isArray(x) ? x : []);
      const em = (e) => ({ id: String((e && e.id) || ""), pos: +(e.pos ?? e.chain_pos) || 0, wait: e.wait ?? e.chain_wait ?? "", subject: String(e.subject ?? e.email_subject ?? ""),
        preview: String(e.preview ?? e.email_preview ?? ""), sender: String(e.sender ?? e.email_sender ?? "") });
      const chains = arr(d && d.chains).filter((c) => c && c.id && !c.hidden).map((c) => ({ id: String(c.id), name: String(c.name || "Emails"), starts_when: String(c.starts_when || ""),
        stops_when: String(c.stops_when || ""), sort: +c.sort || 0, emails: arr(c.emails).filter(Boolean).map(em).filter((e) => e.id) }));
      return { chains, singles: arr(d && d.singles).filter(Boolean).map(em).filter((e) => e.id) };
    } catch (e) { return NL_EMPTY; }
  }
  // the series of one client: read once per visit, on first need; then `redraw` draws the page again
  function nlData(key, loader, redraw) {
    if (NL.key !== key) { NL.key = key; NL.state = ""; NL.data = null; NL.tok++; }
    if (NL.state === "done") return NL.data;
    if (NL.state !== "busy") {
      NL.state = "busy"; const tok = NL.tok;
      Promise.resolve().then(loader).then(nlNorm, () => NL_EMPTY).then((d) => { if (tok !== NL.tok) return; NL.data = d; NL.state = "done"; try { if (redraw) redraw(); } catch (e) { console.warn("R4P newsletters", e); } });
    }
    return null;
  }
  // the series and single emails among these email pieces ({ id, title, date, … }): an email of a series that is not among
  // them is left out, and a series left with none is not shown
  function nlBuild(ps, d, dt) {
    d = d || NL_EMPTY;
    const D = dt || ((p) => p.date);
    const by = new Map(ps.map((p) => [p.id, p])), used = new Set();
    const chains = d.chains.map((c) => {
      const emails = c.emails.slice().sort((a, b) => a.pos - b.pos).map((e) => Object.assign({}, e, { p: by.get(e.id) })).filter((e) => e.p && !used.has(e.id));
      emails.forEach((e) => used.add(e.id));
      return Object.assign({}, c, { emails });
    }).filter((c) => c.emails.length).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
    const sg = new Map(d.singles.map((e) => [e.id, e]));
    const singles = ps.filter((p) => !used.has(p.id)).map((p) => Object.assign({ subject: "", preview: "", sender: "" }, sg.get(p.id) || {}, { id: p.id, p }))
      .sort((a, b) => String(D(a.p) || "9999").localeCompare(String(D(b.p) || "9999")));
    const chainOf = new Map(); chains.forEach((c) => c.emails.forEach((e) => chainOf.set(e.id, c)));
    return { chains, singles, chainOf, singleOf: new Map(singles.map((e) => [e.id, e])) };
  }
  // A: how one view reads a piece: ok(p) approved or further, chip(p), thumb(p), on(p) inside the chosen stage, open(p, run),
  // label(p) the stage in words, and for the team menu(p, event) and picked(p)
  function nlFace(e, A, many, chipEl) {          // a newsletter tile's picture: the first email's inbox line over the top of its picture
    const p = e.p, src = A.thumb(p);
    const face = h("span", { class: "r4p-nlf" },
      h("span", { class: "r4p-nlt" }, h("small", { text: e.sender || "Email" }), h("b", { text: e.subject || shortTitle(p.title) || "Email" }), e.preview ? h("span", { text: e.preview }) : null),
      h("span", { class: "r4p-nlp", style: src ? null : `background:${gradOf(p.id)}` }, src ? h("img", { src, alt: "", loading: "lazy", decoding: "async", draggable: "false" }) : null));
    return h("div", { class: "r4p-art r4p-nlw" + (many ? " r4p-nlmany" : "") + (chipEl ? " r4p-nlchip" : ""), style: "width:168px;height:210px" },
      many ? h("i", { class: "r4p-nle r4p-nle1", "aria-hidden": "true" }) : null, many ? h("i", { class: "r4p-nle r4p-nle2", "aria-hidden": "true" }) : null, face,
      chipEl ? h("span", { class: "r4p-tl" }, chipEl) : null);
  }
  // [1 Dec 2026, review A2] a series tile's stage marker: "Waiting for you" when any of its emails waits, otherwise the stage
  // of the email furthest behind
  const C_RANK = { wait: 0, change: 1, approve: 2, choose: 2, scheduled: 3, published: 4, done: 5 };
  const chainBehind = (c, rank) => c.emails.map((e) => e.p).reduce((a, p) => (a == null || rank(p) < rank(a) ? p : a), null);
  // [7 Dec 2026] a view may count in its own words (A.count): the client's view says how many wait for them, never "approved"
  const chainWords = (c, A) => { const n = c.emails.length, ok = c.emails.filter((e) => A.ok(e.p)).length, head = `${n} ${n === 1 ? "email" : "emails"}`;
    if (A.count) { const t = A.count(c); return t ? `${head} · ${t}` : head; } return `${head} · ${ok} of ${n} approved`; };
  // the Newsletters view: each series as one block, then "Single emails"
  function nlView(b, A, o) {
    o = o || {};
    const out = [], on = (e) => A.on(e.p), D = A.date || ((p) => p.date);
    const row = (e, first, run) => {
      const p = e.p, off = !on(e), wait = waitWords(e.wait, first), src = A.thumb(p), subj = e.subject || shortTitle(p.title) || "Email";
      return [wait ? h("li", { class: "r4p-nlwait" }, h("span", { text: wait })) : null,
        h("li", { class: "r4p-nli" + (off ? " r4p-nloff" : "") + (A.picked && A.picked(p) ? " r4p-nlpk" : "") },
          h("button", { type: "button", class: "r4p-nlrow", "data-id": p.id, "aria-label": `Email: ${subj}. ${A.label(p)}${off ? ". Not in the chosen stage" : ""}`,
            ...(A.picked ? { "aria-pressed": A.picking && A.picking() ? String(!!A.picked(p)) : null } : {}),
            onclick: () => A.open(p, run), oncontextmenu: A.menu ? (ev) => A.menu(p, ev) : null },
            h("span", { class: "r4p-nlth", style: src ? null : `background:${gradOf(p.id)}`, "aria-hidden": "true" }, src ? h("img", { src, alt: "", loading: "lazy", decoding: "async", draggable: "false" }) : null),
            h("span", { class: "r4p-nlrt" }, h("b", { text: subj }), e.preview ? h("span", { class: "r4p-nlpv", text: e.preview }) : null,
              D(p) ? h("small", { text: dayLabel(D(p)) }) : null),
            h("span", { class: "r4p-nlst" }, A.chip(p))))];
    };
    b.chains.filter((c) => c.emails.some(on)).forEach((c) => {
      const n = c.emails.length, ok = c.emails.filter((e) => A.ok(e.p)).length, run = c.emails.map((e) => e.id);
      out.push(h("section", { class: "r4p-nlc", "data-chain": c.id, "aria-label": "Email series: " + c.name },
        h("div", { class: "r4p-nlch" }, h("b", { text: c.name }), A.count ? (A.count(c) ? h("span", { class: "r4p-chip r4p-c-wait", text: A.count(c) }) : null) : h("span", { class: "r4p-chip r4p-c-" + (ok === n ? "pub" : "plan"), text: `${ok} of ${n} approved` }),
          o.seriesAct ? o.seriesAct(c) : null),
        c.starts_when || c.stops_when ? h("div", { class: "r4p-nlwhen" }, c.starts_when ? h("p", {}, h("b", { text: "Starts when: " }), c.starts_when) : null,
          c.stops_when ? h("p", {}, h("b", { text: "Stops when: " }), c.stops_when) : null) : null,
        h("ol", { class: "r4p-nll" }, ...c.emails.flatMap((e, k) => row(e, k === 0, run)))));
    });
    const singles = b.singles.filter(on);
    if (singles.length) {
      const run = singles.map((e) => e.id);
      out.push(h("section", { class: "r4p-nlc r4p-nls", "data-chain": "singles", "aria-label": "Single emails" },
        h("div", { class: "r4p-nlch" }, h("b", { text: "Single emails" }), h("small", { text: plural(singles.length, "email", "emails") })),
        h("ol", { class: "r4p-nll" }, ...singles.flatMap((e) => row(e, false, run)))));
    }
    if (!out.length) return [h("div", { class: "r4p-card r4p-empty" }, h("b", { text: "No emails match this filter." }),
      o.clear ? h("button", { type: "button", class: "r4p-btn r4p-sm", onclick: o.clear }, "Show every stage") : null)];
    return [h("div", { class: "r4p-nlv" }, ...out)];
  }
  const scrollChain = (el, id) => setTimeout(() => { const s = el && el.querySelector(`[data-chain="${String(id).replace(/["\\]/g, "")}"]`); if (s) s.scrollIntoView({ block: "start" }); }, 80);
  // an advert with a portrait and a tall file: both, side by side
  function sizesOf(media) {
    const ms = (media || []).filter((m) => m && m.path && m.type !== "text");
    const r = (m) => (m.width && m.height ? m.height / m.width : 0);
    const tall = ms.find((m) => /\btall\b|story|reel|9\s*[:x×]\s*16/i.test(m.label || m.id || "")) || ms.find((m) => r(m) >= 1.6);
    const port = ms.find((m) => m !== tall && /portrait|feed|4\s*[:x×]\s*5/i.test(m.label || m.id || "")) || ms.find((m) => m !== tall && r(m) > 0 && r(m) < 1.6);
    return tall && port ? { port, tall } : null;
  }
  function duoArt(p, sz, hgt) {
    hgt = hgt || 210;
    const one = (m, lab, cls) => h("span", { class: "r4p-duo1 " + cls, style: `background:${gradOf(p.id + lab)}` }, thumbFor(m) ? h("img", { src: thumbFor(m), alt: "", loading: "lazy", decoding: "async", draggable: "false" }) : null,
      h("span", { class: "r4p-duol", text: lab }));
    const wp = Math.round((hgt - 0) * 4 / 5), wt = Math.round(hgt * 9 / 16);
    return h("div", { class: "r4p-art r4p-duo", style: `width:${wp + wt + 6}px;height:${hgt}px` }, one(sz.port, "Portrait", "r4p-duop"), one(sz.tall, "Tall", "r4p-duot"));
  }

  // ---------- [1 Dec 2026] the opened email: window.R4EM (the client's card r4_core.js and side panel, the phone card, our
  // team card r4_tv.js) ----------
  // Lee's rules: an inbox line first (sender, subject, preview; the piece's title when the series data has none), then the
  // email itself, with a Computer / Phone switch when the piece has those two files (a phone-width screen starts on Phone).
  // The files are very tall (1200 x 9852, 750 x 13692 at twice the sharpness): each shows at its reading width (half its
  // pixel width: Computer about 600 px, Phone about 375 px, never wider than the space), full length, in the card's own
  // scrolling area; never squeezed to the height, never as slides. Pins are fractions of the picture's box (r4_pin.js),
  // and the box is the whole picture at its true shape, so a pin near the bottom comes back in the same place.
  const EMV = { mode: null, source: null };          // mode: "computer" | "phone" (the reader's choice), null = by screen width
  const narrowNow = () => { try { return matchMedia("(max-width: 900px)").matches; } catch (e) { return false; } };
  function emFiles(media) {
    const ms = (media || []).filter((m) => m && m.path && m.type !== "text"), L = (m) => String(m.label || m.id || "");
    let pc = ms.find((m) => /computer|desktop|laptop/i.test(L(m))) || null, ph = ms.find((m) => m !== pc && /phone|mobile/i.test(L(m))) || null;
    if (ms.length === 2 && !(pc && ph)) { const [a, b] = ms.slice().sort((x, y) => (y.width || 0) - (x.width || 0)); pc = pc || (ph === a ? b : a); ph = ph || (pc === a ? b : a); }
    return { all: ms, pc: pc && ph && pc !== ph ? pc : null, ph: pc && ph && pc !== ph ? ph : null };
  }
  // the series data: loaded for this client (or our team's, which r4_tv.js names with R4EM.source) on first need
  function emData(redraw) {
    let src = null; try { src = EMV.source && EMV.source(); } catch (e) {}
    if (!src) { let code = ""; try { code = S.code; } catch (e) {} if (!code) return NL.data || NL_EMPTY; src = { key: "c:" + code, loader: nlLoadC }; }
    return nlData(src.key, src.loader, redraw) || (NL.key === src.key && NL.data) || NL_EMPTY;
  }
  function emInfo(id, redraw) {          // the email's inbox line, and its place in its series
    const d = emData(redraw);
    for (const c of d.chains) {
      const es = c.emails.slice().sort((a, b) => a.pos - b.pos), k = es.findIndex((e) => e.id === id);
      if (k >= 0) return { e: es[k], chain: c, k, n: es.length, ids: es.map((x) => x.id) };
    }
    return { e: d.singles.find((x) => x.id === id) || null };
  }
  // the series an email belongs to, as a run for the card's Previous / Next: { key, title, ids } (only pieces this view has)
  function emRun(id, has) {
    const f = emInfo(id); if (!f.chain) return null;
    const ok = has || ((x) => { try { return !!R4D.piece(x); } catch (e) { return false; } });
    const ids = f.ids.filter(ok);
    return ids.length > 1 && ids.includes(id) ? { key: "nl:" + f.chain.id, title: f.chain.name, ids } : null;
  }
  // o: { id, title, media, slide, setSlide(k, redraw), pins(box, media), nav(id) (side panel), has(id), redraw }
  function emBlock(o) {
    const f = emFiles(o.media), info = emInfo(o.id, o.redraw), e = info.e || {}, two = !!(f.pc && f.ph);
    const mode = two ? (EMV.mode || (narrowNow() ? "phone" : "computer")) : null;
    const m = two ? (mode === "phone" ? f.ph : f.pc) : f.all[0] || null;
    const k = m ? (o.media || []).indexOf(m) : 0;
    if (m && o.slide !== k && o.setSlide) o.setSlide(k, false);
    const subj = String(e.subject || "").trim() || shortTitle(o.title) || "Email", sender = String(e.sender || "").trim();
    // its place among the series' emails this view has (as the card's own Previous / Next count them)
    const has = o.has || ((x) => { try { return !!R4D.piece(x); } catch (er) { return false; } });
    const ids = info.chain ? info.ids.filter((x) => x === o.id || has(x)) : [], j = ids.indexOf(o.id);
    const where = info.chain && j >= 0 ? [`Email ${j + 1} of ${ids.length}`, info.chain.name, waitWords(e.wait, j === 0)].filter(Boolean).join(" · ") : "";
    let nav = null;
    if (o.nav && info.chain) {
      if (ids.length > 1 && j >= 0) nav = h("div", { class: "r4em-nav" },
        h("button", { type: "button", class: "r4c-btn r4c-sm", disabled: j <= 0, onclick: () => o.nav(ids[j - 1]) }, "‹ Previous email"),
        h("button", { type: "button", class: "r4c-btn r4c-sm", disabled: j >= ids.length - 1, onclick: () => o.nav(ids[j + 1]) }, "Next email ›"));
    }
    const inbox = h("div", { class: "r4em-inbox" },
      h("span", { class: "r4em-av", "aria-hidden": "true", text: (sender || subj).trim().charAt(0).toUpperCase() || "E" }),
      h("div", { class: "r4em-it" },
        sender || where ? h("div", { class: "r4em-from" }, sender ? h("b", { text: sender }) : null, where ? h("span", { class: "r4em-where", text: where }) : null) : null,
        h("b", { class: "r4em-subj", text: subj }), e.preview ? h("span", { class: "r4em-pv", text: String(e.preview) }) : null));
    const sw = two ? h("div", { class: "r4em-sw", role: "group", "aria-label": "Show the email as it looks on" },
      ...[["computer", "Computer", f.pc], ["phone", "Phone", f.ph]].map(([v, l, mm]) => h("button", { type: "button", class: "r4em-swb", "data-mode": v, "aria-pressed": String(mode === v),
        onclick: () => { if (mode === v) return; EMV.mode = v; if (o.setSlide) o.setSlide((o.media || []).indexOf(mm), true); } }, l))) : null;
    const W = m && m.width ? Math.max(280, Math.min(600, Math.round(m.width / 2))) : 600;
    const box = h("div", { class: "r4em-box", style: m && m.width && m.height ? `aspect-ratio:${m.width} / ${m.height}` : null },
      m ? h("img", { src: mediaUrl(m.path), alt: subj + (two ? `, as it looks on a ${mode}` : ""), loading: "lazy", decoding: "async", draggable: "false", width: m.width || null, height: m.height || null })
        : h("div", { class: "r4c-nomedia", text: "No picture yet." }));
    const scroll = h("div", { class: "r4em-scroll", tabindex: "0", role: "region", "aria-label": "The email" + (two ? `, ${mode} size` : "") },
      h("div", { class: "r4em-sheet", style: `width:${W}px` }, box));
    const el = h("div", { class: "r4em" + (o.side ? " r4em-side" : ""), "data-mode": mode || "one" }, inbox, nav, sw, scroll);
    if (m && m.type === "image" && o.pins) { try { o.pins(box, m); } catch (er) { console.warn("R4EM pins", er); } }
    return { el, box, m, mode };
  }
  window.R4EM = { is: (p) => !!(p && !p.panel && (p.email || p.kind === "email")), block: emBlock, run: emRun, info: emInfo, files: emFiles,
    setSource: (fn) => { EMV.source = fn; }, state: EMV };

  // "Approve the whole series" (client view, Newsletters): it asks first, naming the count, then approves each email still
  // waiting with the page's own approve (R4C.quick: the same submit_feedback note the card's Approve and the grown tile's
  // Approve save, one per email, as the team's "Select several" makes one save per piece). No new way of writing.
  const SA = { chain: null, busy: false, said: null };
  function seriesApprove(c) {
    let team = false; try { team = !!TEAM.on; } catch (e) {}
    if (team || !window.R4C || typeof R4C.quick !== "function") return null;
    const ps = c.emails.map((e) => e.p).filter((p) => p.waiting && p.it), n = ps.length;
    const said = SA.said && SA.said.chain === c.id ? SA.said : null;
    if (!n && !said) return null;
    const wrap = h("div", { class: "r4p-nlallw", "data-chain": c.id });
    if (said) { wrap.append(h("span", { class: "r4p-nlsaid" + (said.bad ? " bad" : ""), role: "status", text: said.text })); return wrap; }
    if (SA.chain !== c.id) {
      wrap.append(h("button", { type: "button", class: "r4p-btn r4p-sm r4p-dark r4p-nlall", "data-chain": c.id, onclick: () => { SA.chain = c.id; SA.said = null; reContent(); } },
        n === 1 ? "Approve the series (1 waiting)" : `Approve the whole series (${n} waiting)`));
      return wrap;
    }
    const yes = h("button", { type: "button", class: "r4p-btn r4p-sm r4p-dark", "data-act": "series-yes", disabled: SA.busy, onclick: async () => {
      if (SA.busy) return; SA.busy = true; yes.disabled = no.disabled = true; yes.textContent = "Approving…";
      let ok = 0, last = "";
      for (const p of ps) { let r = null; try { r = await R4C.quick(p.id, "approve"); } catch (e) {} if (r && r.ok) ok++; else { last = (r && r.msg) || ""; if (r && !r.msg) break; } }
      SA.busy = false; SA.chain = null;
      SA.said = { chain: c.id, bad: ok < n, text: ok === n ? `Approved ${n === 1 ? "the email" : `all ${n} emails`} in this series. Thank you.` : `Approved ${ok} of ${n}.${last ? " " + last : ""}` };
      try { R4D.reload(); } catch (e) {}
      try { await R4D.ready(); } catch (e) {}
      reContent();
      setTimeout(() => { if (SA.said && SA.said.chain === c.id) { SA.said = null; reContent(); } }, 8000);
    } }, n === 1 ? "Yes, approve it" : `Yes, approve ${n}`);
    const no = h("button", { type: "button", class: "r4p-btn r4p-sm", "data-act": "series-no", onclick: () => { SA.chain = null; reContent(); } }, "Cancel");
    wrap.classList.add("r4p-nlask"); wrap.setAttribute("role", "alertdialog"); wrap.setAttribute("aria-label", "Approve the whole series");
    wrap.append(h("span", { class: "r4p-nlaskt", text: nw(`Approve the ${n === 1 ? "email" : n + " emails"} still waiting in “${c.name}”? ${n === 1 ? "It is" : "Each one is"} approved under your name, and M7Alpha is told.`) }), yes, no);
    return wrap;
  }

  // the client's view
  const CA = {
    ok: (p) => ["approve", "choose", "scheduled", "published"].includes(p.status),
    count: (c) => { const w = c.emails.filter((e) => e.p.status === "wait").length; return w ? `${w} waiting for you` : ""; },
    chip: (p) => stChip(p), label: (p) => p.statusLabel || "", thumb: (p) => p.thumb || thumbFor((p.media || [])[0]),
    on: (p) => passes(p), open: (p) => { hvClose(true); openPiece(p.id); },
  };
  const vClassC = (p) => vClass({ email: p.email || p.kind === "email", article: typeName(p) === "Article", promo: p.promo, kind: p.kind });
  const nlLoadC = () => rpc("get_newsletters", { p_code: S.code, p_passcode: S.pass });
  const reContent = () => { if (ROOT_EL && ROOT_EL.querySelector(":scope > .r4p-content")) R4P.render("content", ROOT_EL, Object.assign({}, LAST.opts, { keepScroll: true })); };
  function chainTile(c) {
    const words = chainWords(c, CA);
    return h("button", { type: "button", class: "r4p-tile r4p-nltile", "data-id": c.emails[0].id, "data-chain": c.id, "aria-label": `Email series: ${c.name}. ${words}. Opens Newsletters.`,
      onclick: () => { hvClose(true); VW.view = "newsletters"; setUrlView("newsletters"); reContent(); scrollChain(ROOT_EL, c.id); } },
      nlFace(c.emails[0], CA, true, stChip(chainBehind(c, (p) => C_RANK[p.status] ?? 5))), h("span", { class: "r4p-meta r4p-nlm" }, h("b", { text: c.name }), " · " + words));
  }
  function tile(p, rowKey, single) {
    const type = typeName(p), lab = `${type}: ${shortTitle(p.title) || type}${p.statusLabel ? ". " + p.statusLabel : ""}`;
    let pic, meta;
    if (p.email) {          // [1 Dec 2026] a single email: its inbox line over the top of its picture (as a chain's tile, without the edges behind)
      pic = nlFace(single || { p }, CA, false);
      pic.append(h("span", { class: "r4p-tl" }, stChip(p)));
      meta = p.date ? dayLabel(p.date) : "";
    } else if (p.panel) {
      const by = docBy(p);
      pic = h("div", { class: "r4p-art r4p-page", style: "width:168px;height:210px" }, h("span", { class: "r4p-chip r4p-c-type r4p-tl", text: type }),
        h("span", { class: "r4p-lns", "aria-hidden": "true" }, h("i", { class: "w" }), h("i"), h("i"), h("i", { class: "s" }), h("i"), h("i"), h("i", { class: "s" })),
        p.waiting ? h("span", { class: "r4p-chip r4p-c-wait r4p-bl", text: by ? "Answer by " + shortDay(by) : "Waiting for you" }) : h("span", { class: "r4p-bl" }, stChip(p)));
      meta = docLen(p) || (by ? "Answer by " + dayLabel(by) : "");
    } else if (p.choice && (p.media || []).length >= 2) {
      const opts = (p.choice.options || []).slice(0, 2);
      pic = h("div", { class: "r4p-pick" }, ...p.media.slice(0, 2).map((m, k) => h("div", { class: "r4p-picko" }, art(p, 136, 170, { media: m, k: String(k) }),
        h("span", { class: "r4p-chip r4p-c-opt", text: "Option " + String.fromCharCode(65 + k) }),
        opts[k] && opts[k].label ? h("span", { class: "r4p-pickl", text: String(opts[k].label).replace(/^[A-Z]\s+/, "") }) : null)),
        p.waiting || p.statusLabel ? h("span", { class: "r4p-chip r4p-c-" + (ST_CLS[p.status] || "plan") + " r4p-tl", text: p.waiting ? "Pick one" : p.statusLabel }) : null);
      meta = p.date ? dayLabel(p.date) : "";
    } else {
      const tall = isTall(p);
      // [main session, 26 Nov 2026] Lee: "for article cards, we need to add dark radial/linear gradient vignettes ... to
      // guarantee text contrast on image and then put the article title on the image, large"; then "show the article
      // cards as landscapes, title goes bottom left alignment, [lower thirds]". 336 x 210 keeps the row's height.
      const isArt = type === "Article";
      const sz = VW.view === "adverts" && !isArt ? sizesOf(p.media) : null;          // [1 Dec 2026] Adverts: portrait and tall side by side
      pic = sz ? duoArt(p, sz) : art(p, isArt ? 336 : tall ? 150 : 168, isArt ? 210 : tall ? 267 : 210);
      if (isArt) pic.classList.add("r4p-land");
      const at = isArt && pic.querySelector("img") ? shortTitle(p.title) : "";
      if (at) pic.append(h("span", { class: "r4p-shade", "aria-hidden": "true" }),
        h("span", { class: "r4p-atl", "aria-hidden": "true", text: nw(at) }));      // one size for every article, so a row reads evenly
      pic.append(h("span", { class: "r4p-tl" }, stChip(p)));
      if (p.slides > 1 && !sz) pic.append(h("span", { class: "r4p-n", text: "1/" + p.slides }));
      meta = p.date ? dayLabel(p.date) : "";
    }
    return h("button", { type: "button", class: "r4p-tile" + (p.choice ? " r4p-tilew" : "") + (pic.classList.contains("r4p-duo") ? " r4p-duotile" : "") + (p.email ? " r4p-nltile" : ""), "data-id": p.id, "aria-label": lab, onclick: () => { hvClose(true); openPiece(p.id, rowKey); },
      // [review2 fix, 26 Nov] only a real move grows a tile (see PT): a tile that slid under a still pointer waits for the
      // next real move over it; a real move over another tile also lets an "Approved / Undo" card give way (items 8, 10)
      onmouseenter: (e) => { const t = e.currentTarget; if (!enterReal(e)) { t.__hvSkip = true; return; } t.__hvSkip = false; hvSoon(t, p, rowKey); },
      onmousemove: (e) => { const t = e.currentTarget; if (!PT.real || !(t.__hvSkip || (HV.doneAt && HV.id !== p.id))) return; t.__hvSkip = false; hvSoon(t, p, rowKey); },
      onmouseleave: (e) => { e.currentTarget.__hvSkip = false; hvLater(); } },
      pic, h("span", { class: "r4p-meta" }, h("b", { text: type }), meta ? " · " + meta : ""));
  }
  // [G, round 3 B1] a person limited to pages without Home, or without Tasks (no tasks on their Home): Content does not point to tasks on Home
  const noTaskHome = () => { try { const s = window.R4ONLY && R4ONLY.pages(); return !!s && !(s.has("home") && s.has("tasks")); } catch (e) { return false; } };
  function rowEl(r, ps, opts) {
    // [27 Nov 2026] Lee: "I want all cards to be visible ... using multiple rows, instead of having a slider": every row wraps,
    // no arrows and no "See all"
    const o = opts || {}, wide = true;
    const waitN = r.pieces.filter((p) => p.waiting).length;
    let sub = o.lit ? countWords(r.pieces) : r.fromTask ? [noTaskHome() ? "" : "Task on Home", waitN ? `${waitN} to review` : "", r.by ? "answer by " + shortDay(r.by) : ""].filter(Boolean).join(" · ") : r.sub;
    // [1 Dec 2026, review A4] with emails folded into a series tile, "N pieces" counts what this row shows (a series tile
    // counts its emails here); r4_merge.js counts the same way (data-count)
    if (o.entries && /^\d+ pieces?$/.test(String(sub || ""))) { const n = o.entries.reduce((a, e) => a + (e.chain ? e.count || 1 : 1), 0); sub = plural(n, "piece", "pieces"); }
    // [1 Dec 2026] o.entries: the All view's tiles, where an email series is one tile (see collapse()); o.rowKey: the row the
    // card's Previous / Next follow (the Adverts view's rows are its own, so a card follows the piece's row on Content)
    const rk = "rowKey" in o ? o.rowKey : r.key;
    const scroller = h("div", { class: "r4p-tiles" + (wide ? " r4p-wrap" : "") }, ...(o.entries || ps.map((p) => ({ p }))).map((e) => { if (!e.chain) return tile(e.p, rk, e.single);
      const t = chainTile(e.chain); t.dataset.count = String(e.count || 1); return t; }));
    const more = h("button", { type: "button", class: "r4p-more r4p-next", "aria-label": "See more of " + r.title, hidden: true, html: "›", onclick: () => scroller.scrollBy({ left: scroller.clientWidth * .8, behavior: "smooth" }) });
    const back = h("button", { type: "button", class: "r4p-more r4p-prev", "aria-label": "Back", hidden: true, html: "‹", onclick: () => scroller.scrollBy({ left: -scroller.clientWidth * .8, behavior: "smooth" }) });
    const all = h("button", { type: "button", class: "r4p-link r4p-seeall", hidden: true, onclick: () => { wide ? CS.wide.delete(r.key) : CS.wide.add(r.key); R4P.render("content", ROOT_EL, Object.assign({}, LAST.opts, { keepScroll: true })); } },
      wide ? "Show as one line" : `See all ${ps.length} ›`);
    const head = h("div", { class: "r4p-rowh" }, h("b", { text: r.title }), sub ? h("small", { text: sub }) : null, all);
    const wrap = h("div", { class: "r4p-tw" }, scroller, back, more);
    const sec = h("section", { class: "r4p-row" + (o.lit ? " r4p-lit" : ""), "data-row": r.key, "aria-label": r.title });
    if (o.lit) {
      const first = r.pieces.find((p) => p.waiting) || r.pieces[0];
      // [D3b, 3 Dec 2026] the client reaches this from Home or from the Tasks page: a plain label that is right for both
      sec.append(h("div", { class: "r4p-lith" }, h("span", { class: "r4p-chip r4p-c-lime", text: "From your task" }),
        h("span", { class: "r4p-lits", text: [waitN ? `${waitN} to review` : "", r.by ? "answer by " + shortDay(r.by) : ""].filter(Boolean).join(" · ") }),
        first ? h("button", { type: "button", class: "r4p-btn r4p-dark r4p-sm", onclick: () => openPiece(first.id, r.key) }, waitN > 1 ? `Review all ${waitN}, one after another ›` : "Review it ›") : null));
    }
    sec.append(head, wrap);
    const check = () => { const over = scroller.scrollWidth > scroller.clientWidth + 2;
      if (!wide) all.hidden = !over; more.hidden = wide || !over || scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 4; back.hidden = wide || scroller.scrollLeft < 4; };
    scroller.addEventListener("scroll", check, { passive: true });
    sec._check = check;
    return sec;
  }
  function renderContent(root, opts) {
    const rows = R4D.rows(), allP = rows.flatMap((r) => r.pieces);
    // a new arrival from a Home task starts clean, with that task chosen in the task line (Lee, 26 Nov 2026: "When one clicks on
    // content task from dashboard, then the task filter is activated to show only the contents of that task, but client can
    // click 'All tasks' to see everything instead - or to see the contents of another task")
    if (opts.row && !opts._redraw) { CS.filter = "all"; CS.showAbove = false; CS.task = rows.some((r) => r.key === opts.row && r.fromTask) ? opts.row : null; }
    else if (!opts.row && !opts._redraw) CS.task = null;
    if (CS.task && !rows.some((r) => r.key === CS.task)) CS.task = null;      // that task was finished meanwhile
    CS.lastRow = opts.row || null;
    const chans = sortCh(allP.flatMap((p) => p.platforms || []));
    const waitN = allP.filter((p) => p.waiting).length;
    const chip = (key, label) => h("button", { type: "button", class: "r4p-fchip", "aria-pressed": String(CS.filter === key),
      onclick: () => { CS.filter = CS.filter === key && key !== "all" ? "all" : key; R4P.render("content", ROOT_EL, Object.assign({}, LAST.opts, { keepScroll: true })); } }, ...label);
    const filters = h("div", { class: "r4p-filters", role: "group", "aria-label": "Show" },
      ...FILTERS.map(([k, l]) => chip(k, [k === "wait" && waitN ? `${l} · ${waitN}` : l])),
      ...chans.map((c) => chip("ch:" + c, [channelIcon(c), chName(c)])));
    // the task line: All tasks, then one button for each task on Home (the "Approved" / "Published" rows show under All tasks)
    const taskRows = rows.filter((r) => r.fromTask);
    const pickTask = (key) => {
      CS.task = key; CS.showAbove = true;      // the green "From your task on Home" stays on the task the client came from
      R4P.render("content", ROOT_EL, Object.assign({}, LAST.opts, { keepScroll: true }));
    };
    const tasksLine = taskRows.length > 1 ? h("div", { class: "r4p-filters r4p-ftasks", role: "group", "aria-label": "Tasks" },
      h("button", { type: "button", class: "r4p-fchip", "aria-pressed": String(!CS.task), onclick: () => pickTask(null) }, "All tasks"),
      ...taskRows.map((r) => { const n = r.pieces.filter((x) => x.waiting).length;
        return h("button", { type: "button", class: "r4p-fchip", "aria-pressed": String(CS.task === r.key), onclick: () => pickTask(CS.task === r.key ? null : r.key) }, n ? `${r.title} · ${n}` : r.title); })) : null;
    root.append(h("div", { class: "r4p-top" }, h("div", {}, h("h1", { class: "r4p-h1", text: "Content" }),
      h("p", { class: "r4p-sub", text: nw(noTaskHome() ? "Every post, Story and advert, grouped by the task it belongs to." : "Every post, Story and advert, grouped the same way as your tasks on Home.") }))), filters);
    // [1 Dec 2026] the view: a new arrival from a Home task starts on All; otherwise the view chosen last (or the address's)
    if (VW.view == null) VW.view = urlView() || "all";
    if (opts.row && !opts._redraw) VW.view = "all";
    const cls = new Map(allP.map((p) => [p.id, vClassC(p)]));
    const views = vList(new Set(cls.values()));
    if (!views.includes(VW.view)) VW.view = "all";
    const V = VW.view;
    setUrlView(V);
    VW.pieces = allP.filter((p) => vIn(V, cls.get(p.id)));
    const emails = allP.filter((p) => cls.get(p.id) === "email");
    const nld = emails.length && (V === "all" || V === "newsletters") ? nlData("c:" + S.code, nlLoadC, reContent) : null;
    const pickView = (k) => {
      if (VW.view === k) return;
      VW.view = k; setUrlView(k); if (k !== "all" && k !== "posts") CS.task = null;
      reContent();
      setTimeout(() => { const b = ROOT_EL && ROOT_EL.querySelector(".r4p-views"); if (b && b.getBoundingClientRect().top < 0) b.scrollIntoView({ block: "start" }); }, 40);
    };
    const vbar = vBar(views, V, pickView); if (vbar) root.append(vbar);
    if (tasksLine && (V === "all" || V === "posts")) root.append(tasksLine);
    if (!rows.length) { root.append(h("div", { class: "r4p-card r4p-empty" }, h("b", { text: "Nothing here yet." }), h("span", { text: nw("When we send you posts, Stories or adverts, they'll show here.") }))); return; }
    const showAll = () => { CS.filter = "all"; CS.task = null; R4P.render("content", ROOT_EL, LAST.opts); };
    if (V === "newsletters") {
      if (!nld) { root.append(h("div", { class: "r4-loading", role: "status" }, h("span", { class: "r4-spin", "aria-hidden": "true" }), h("span", { text: "Loading your emails…" }))); return; }
      root.append(...nlView(nlBuild(emails, nld), CA, { clear: CS.filter !== "all" ? showAll : null, seriesAct: seriesApprove }));
      return;
    }
    if (V === "articles") {
      const list = VW.pieces.filter(passes).sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")));
      if (!list.length) { root.append(h("div", { class: "r4p-card r4p-empty" }, h("b", { text: "No articles match this filter." }), h("button", { type: "button", class: "r4p-btn r4p-sm", onclick: showAll }, "Show everything"))); return; }
      const sec = h("section", { class: "r4p-row r4p-arow", "data-row": "v:articles", "aria-label": "Articles" }, h("div", { class: "r4p-rowh" }, h("b", { text: "Articles" }), h("small", { text: countWords(list) })),
        h("div", { class: "r4p-tw" }, h("div", { class: "r4p-tiles r4p-wrap r4p-arts" }, ...list.map(articleCard))));
      sec._check = () => {};
      root.append(sec);
      return;
    }
    let shown;
    if (V === "adverts") {          // one row per task (the client's own task name), in the order the tasks first appear
      const m = new Map();
      VW.pieces.filter(passes).forEach((p) => { const k = p.task || p.campaign || "Adverts"; if (!m.has(k)) m.set(k, []); m.get(k).push(p); });
      shown = [...m].map(([k, ps]) => ({ r: { key: "v:adv:" + k.toLowerCase(), title: k, sub: countWords(ps), fromTask: false, pieces: ps }, ps, adv: true }));
    } else shown = rows.filter((r) => !CS.task || r.key === CS.task).map((r) => ({ r, ps: r.pieces.filter(passes).filter((p) => vIn(V, cls.get(p.id))) })).filter((x) => x.ps.length);
    if (!shown.length) { root.append(h("div", { class: "r4p-card r4p-empty" }, h("b", { text: "Nothing matches this filter." }),
      h("button", { type: "button", class: "r4p-btn r4p-sm", onclick: showAll }, "Show everything"))); return; }
    // All: an email series is one tile, where its first email sits; a single email keeps its own tile
    const built = V === "all" && emails.length ? nlBuild(emails, nld) : null, seen = new Set();
    const entries = (ps) => !built ? null : ps.flatMap((p) => {
      if (cls.get(p.id) !== "email") return [{ p }];
      const c = built.chainOf.get(p.id);
      if (c) { if (seen.has(c.id)) return []; seen.add(c.id); return [{ chain: c, count: ps.filter((q) => built.chainOf.get(q.id) === c).length }]; }
      return [{ p, single: built.singleOf.get(p.id) }];
    });
    const at = opts.row && V !== "adverts" ? shown.findIndex((x) => x.r.key === opts.row) : -1;
    const secs = [];
    if (at > 0 && !CS.showAbove && !CS.task) {
      root.append(h("button", { type: "button", class: "r4p-above", onclick: () => { CS.showAbove = true; R4P.render("content", ROOT_EL, LAST.opts); } },
        h("span", { "aria-hidden": "true", text: "↑ " }), shown.slice(0, at).map((x) => x.r.title).join(" · "), h("span", { class: "r4p-abs", text: " · show" })));
    }
    shown.forEach((x, k) => {
      if (at > 0 && k < at && !CS.showAbove && !CS.task) return;
      const en = entries(x.ps); if (en && !en.length) return;
      const s = rowEl(x.r, x.ps, Object.assign({ lit: k === at, entries: en }, x.adv ? { rowKey: null } : {})); secs.push(s); root.append(s);
    });
    if (at >= 0 && !opts._redraw) root._scrollTo = () => { const lit = root.querySelector(".r4p-lit"); if (lit) lit.scrollIntoView({ block: "nearest" }); };
    requestAnimationFrame(() => secs.forEach((s) => s._check()));
  }
  // [1 Dec 2026] the Articles view's tile: today's landscape tile, then reading time, where it goes out, the date and the stage
  function articleCard(p) {
    const t = tile(p, null);
    t.classList.add("r4p-artc");
    const tl = t.querySelector(":scope > .r4p-art > .r4p-tl"); if (tl) tl.remove();
    const line = [readWords(readMins(p.caption)), whereWords(p.platforms), p.date ? dayLabel(p.date) : ""].filter(Boolean).join(" · ");
    const meta = t.querySelector(":scope > .r4p-meta");
    const info = h("span", { class: "r4p-ainf" }, h("span", { class: "r4p-meta r4p-ameta" }, line || h("b", { text: "Article" })), stChip(p));
    if (meta) meta.replaceWith(info); else t.append(info);
    return t;
  }
  addEventListener("resize", () => { document.querySelectorAll(".r4p-row").forEach((s) => s._check && s._check()); });

  // ---------- CALENDAR ----------
  const CAL = { y: null, m: null, mode: "month", wk: null };
  const DOT = { wait: "wait", change: "chg", approve: "pub", choose: "pub", published: "pub", scheduled: "sch", done: "plan" };
  function evBox(p, onpick) {
    const mv = MV.moves.has(p.id);          // [11 Dec 2026] its move to another day is on the way
    return h("button", { type: "button", class: "r4p-ev r4p-ev-" + (noLabel(p) ? "plan" : DOT[p.status] || "plan") + (mv ? " r4p-evmv" : ""), "data-id": p.id, "aria-busy": mv ? "true" : null, "aria-keyshortcuts": "M",
      "aria-label": `${shortTitle(p.title) || typeName(p)}, ${p.time || ""} ${p.statusLabel}`,
      title: [shortTitle(p.title) || typeName(p), p.time, p.statusLabel].filter(Boolean).join(" · "),
      onclick: (e) => { e.stopPropagation(); onpick(e.currentTarget); } },
      h("span", { class: "r4p-evr" }, channelIcons(p.platforms), p.time ? h("span", { class: "r4p-evt", text: p.time }) : null),
      h("b", { text: shortTitle(p.title) || typeName(p) }), stChip(p, true), mv ? h("span", { class: "r4p-mvtag", role: "status", text: "Moving…" }) : null, evPic(p));
  }
  function evPic(p) {
    let src = null; try { src = p.thumb || thumbFor(p.media && p.media[0]); } catch (e) {}
    return src ? h("span", { class: "r4p-evpic", "aria-hidden": "true" }, h("img", { src, alt: "", loading: "lazy", decoding: "async", draggable: "false" })) : null;
  }
  // [9 Dec 2026, Lee: "enlarge the calendar window to take up the full space ... more space for details/previews"] the month
  // fills the window down to its bottom edge; each day shows as many entries as fit (CAL.fit, measured), and when the days
  // are tall enough every entry shows its picture too (CAL.pics). Measured after drawing; drawn once more only if it changed.
  function calFit(grid, rows) {
    if (!grid || !grid.isConnected) return;
    const top = grid.getBoundingClientRect().top + (window.scrollY || 0), hd = grid.querySelector(".r4p-calhd");
    const avail = Math.floor(innerHeight - top - 20);
    grid.style.minHeight = Math.max(avail, 0) + "px";
    const rowH = (Math.max(avail, grid.offsetHeight) - (hd ? hd.offsetHeight : 34)) / rows;
    const ev = [...grid.querySelectorAll(".r4p-ev")].find((e) => !e.closest(".r4p-calpics")), evH = (ev ? ev.offsetHeight : 46) + 5;
    const fit = Math.max(2, Math.floor((rowH - 34) / evH)), room = Math.round(rowH);
    // a day shows the pictures of its entries when they all fit with their pictures (CAL.room: the height of a day)
    if (fit !== CAL.fit || Math.abs(room - (CAL.room || 0)) > 8 || evH !== CAL.evH) {
      if (CAL.fitTries > 2) return;                       // never loop: keep what is drawn
      CAL.fit = fit; CAL.room = room; CAL.evH = evH; CAL.fitTries = (CAL.fitTries || 0) + 1;
      R4P.render("calendar", ROOT_EL, LAST.opts);
    } else CAL.fitTries = 0;
  }
  let calFitT = null;
  addEventListener("resize", () => { clearTimeout(calFitT); calFitT = setTimeout(() => { const g = document.querySelector(".r4p-cal"); if (g) { CAL.fitTries = 0; calFit(g, g._rows || 6); } }, 150); });
  // [9 Dec 2026, Lee: "by default, calendar shows content on the calendar, not tasks ... see only content, see only tasks,
  // or see both"] the choice is kept in this browser; anything else reads as Content
  const CALSHOW = "m7r-cal-show";
  const calShow = () => { try { const v = localStorage.getItem(CALSHOW); return v === "tasks" || v === "both" ? v : "content"; } catch (e) { return "content"; } };
  const calShowSet = (v) => { try { localStorage.setItem(CALSHOW, v); } catch (e) {} };
  function renderCalendar(root) {
    const show = calShow(); root.dataset.show = show;
    mvArm();          // [11 Dec 2026] moving a post by touch: see mvArm
    const now = new Date();
    if (CAL.y == null) { CAL.y = now.getFullYear(); CAL.m = now.getMonth(); }
    if (!CAL.wk) CAL.wk = monday(now);
    const all = (show === "tasks" ? [] : R4D.pieces().filter((p) => !p.panel && p.date)).sort((a, b) => String(a.time || "99").localeCompare(String(b.time || "99")));
    const byDay = new Map(); all.forEach((p) => { const k = calDay(p); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(p); });
    const redraw = () => R4P.render("calendar", ROOT_EL, LAST.opts);
    const shift = (d) => { if (CAL.mode === "week") { CAL.wk = addDays(CAL.wk, 7 * d); const th = addDays(CAL.wk, 3); CAL.y = th.getFullYear(); CAL.m = th.getMonth(); }
      else { const x = new Date(CAL.y, CAL.m + d, 1); CAL.y = x.getFullYear(); CAL.m = x.getMonth(); } redraw(); };
    const label = CAL.mode === "week" ? (() => { const a = CAL.wk, b = addDays(a, 6); return a.getMonth() === b.getMonth() ? `${a.getDate()} to ${b.getDate()} ${MONTH[b.getMonth()]} ${b.getFullYear()}` : `${a.getDate()} ${MON[a.getMonth()]} to ${b.getDate()} ${MON[b.getMonth()]} ${b.getFullYear()}`; })()
      : `${MONTH[CAL.m]} ${CAL.y}`;
    const seg = (k, l) => h("button", { type: "button", class: "r4p-segb", "data-mode": k, "aria-pressed": String(CAL.mode === k), onclick: () => {
      if (CAL.mode === k) return; CAL.mode = k; CAL.focus = { sel: `.r4p-calside .r4p-segb[data-mode="${k}"]`, until: Date.now() + 1500 };
      if (k === "week") { const t = new Date(); CAL.wk = (t.getFullYear() === CAL.y && t.getMonth() === CAL.m) ? monday(t) : monday(new Date(CAL.y, CAL.m, 1, 12)); }
      redraw(); } }, l);
    const nav = h("div", { class: "r4p-calnav" },
      h("button", { type: "button", class: "r4p-rnd", "aria-label": CAL.mode === "week" ? "Previous week" : "Previous month", onclick: () => shift(-1) }, "‹"),
      h("b", { class: "r4p-calmon", "aria-live": "polite", text: label }),
      h("button", { type: "button", class: "r4p-rnd", "aria-label": CAL.mode === "week" ? "Next week" : "Next month", onclick: () => shift(1) }, "›"),
      h("button", { type: "button", class: "r4p-btn r4p-sm", onclick: () => { const t = new Date(); CAL.y = t.getFullYear(); CAL.m = t.getMonth(); CAL.wk = monday(t); redraw(); } }, "Today"));
    // [9 Dec 2026, Lee: "put the filtering options as a left side menu like the filter menu is in the content page ... make it as
    // slim (in terms of width) as possible"] Month/Week, Content/Tasks/Both and the colour key sit in a narrow column on the left;
    // the month gets the rest of the width. Under 1100 px wide the column goes back to a row above the month.
    const segs = h("span", { class: "r4p-seg", role: "group", "aria-label": "View" }, seg("month", "Month"), seg("week", "Week"));
    const shows = h("span", { class: "r4p-seg r4p-segshow", role: "group", "aria-label": "Show content, tasks or both" },
        ...[["content", "Content"], ["tasks", "Tasks"], ["both", "Both"]].map(([k, l]) => h("button", { type: "button", class: "r4p-segb", "data-show": k, "aria-pressed": String(show === k),
          onclick: () => { if (calShow() === k) return; calShowSet(k); CAL.focus = { sel: `.r4p-calside .r4p-segb[data-show="${k}"]`, until: Date.now() + 1500 }; redraw(); } }, l)));
    const chans = sortCh(all.flatMap((p) => p.platforms || []));
    const hasChg = all.some((p) => p.status === "change");
    const legend = h("div", { class: "r4p-legend" },
      h("span", {}, h("i", { class: "r4p-dot r4p-dot-wait" }), "Waiting for you"), h("span", {}, h("i", { class: "r4p-dot r4p-dot-pub" }), "Published"),
      h("span", {}, h("i", { class: "r4p-dot r4p-dot-sch" }), "Scheduled"), hasChg ? h("span", {}, h("i", { class: "r4p-dot r4p-dot-chg" }), "Changes asked") : null,
      all.some((p) => p.status === "done" || noLabel(p)) ? h("span", {}, h("i", { class: "r4p-dot r4p-dot-plan" }), "Planned") : null,
      ...chans.map((c) => h("span", { class: "r4p-lgch" }, channelIcon(c), chName(c))));
    root.append(h("div", { class: "r4p-top r4p-caltop" }, h("div", {}, h("h1", { class: "r4p-h1", text: "Calendar" }),
      h("p", { class: "r4p-sub", text: nw(show === "tasks" ? "Your tasks, on the day each one is due." : show === "both" ? "Content and tasks, day by day." : "Everything planned, waiting for you, scheduled or published.") })), nav));
    const lab = (x) => h("span", { class: "r4p-cslab", text: x });
    const side = h("div", { class: "r4p-calside", role: "group", "aria-label": "Calendar options" },
      h("div", { class: "r4p-csg" }, lab("View"), segs), h("div", { class: "r4p-csg" }, lab("Show"), shows),
      // [11 Dec 2026, Lee: "click and hold, so I can reschedule a day quickly"] a post is moved by dragging it to another day;
      // "Move a post" does the same without a mouse (and reaches a day that is not on screen)
      show === "tasks" ? null : h("div", { class: "r4p-csg r4p-csmv" }, lab("Move"),
        h("button", { type: "button", class: "r4p-mvbtn", onclick: (e) => moveAsk(null, e.currentTarget) }, "Move a post"),
        h("span", { class: "r4p-mvhint", text: "Or hold a post and drag it to another day." })),
      h("div", { class: "r4p-csg r4p-cskey" }, lab("Key"), legend));
    const main = h("div", { class: "r4p-calmain" });
    root.append(h("div", { class: "r4p-calbody" }, side, main));
    // the Calendar may draw itself again once or twice as it measures the days: each time, until 1.5 s after the choice, the
    // focus goes back to the chosen button, unless the user has already moved it somewhere else on the page
    if (CAL.focus && Date.now() < CAL.focus.until) requestAnimationFrame(() => {
      const a = document.activeElement; if (!root.isConnected || (a && a !== document.body)) return;          // [Astra] the user moved focus: leave it
      const b = root.querySelector(CAL.focus.sel); if (b) b.focus({ preventScroll: true }); });
    const t0 = today();
    const hd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    if (CAL.mode === "week") {
      const cols = []; for (let i = 0; i < 7; i++) { const d = addDays(CAL.wk, i), k = iso(d), ps = byDay.get(k) || [];
        cols.push(h("div", { class: "r4p-wcol" + (k === t0 ? " r4p-today" : ""), "data-day": k },
          h("div", { class: "r4p-wh" }, h("span", { text: hd[i] }), h("b", { text: String(d.getDate()) })),
          ...ps.map((p) => evBox(p, (b) => pieceCard(p, b))), ps.length ? null : h("span", { class: "r4p-wnone", text: show === "tasks" ? "No tasks" : "Nothing planned" }))); }
      const wk = h("div", { class: "r4p-week r4p-calpics" }, ...cols); main.append(wk);
      requestAnimationFrame(() => { if (wk.isConnected) wk.style.minHeight = Math.max(0, Math.floor(innerHeight - wk.getBoundingClientRect().top - (window.scrollY ? 0 : 0) - 20)) + "px"; });
      return;
    }
    const first = new Date(CAL.y, CAL.m, 1, 12), last = new Date(CAL.y, CAL.m + 1, 0, 12);
    const start = monday(first), end = addDays(monday(last), 6);
    const cells = [...hd.map((d) => h("div", { class: "r4p-calhd", text: d }))];
    for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
      const k = iso(d), ps = byDay.get(k) || [], out = d.getMonth() !== CAL.m, isT = k === t0;
      const cap = CAL.fit || 2, shownPs = ps.length > cap ? ps.slice(0, cap - 1) : ps;
      const pics = !!(CAL.room && CAL.evH) && shownPs.length > 0 && ps.length <= cap && 34 + shownPs.length * (CAL.evH + 68) <= CAL.room;
      const cell = h("div", { class: "r4p-day" + (out ? " r4p-out" : "") + (isT ? " r4p-today" : "") + (pics ? " r4p-calpics" : ""), "data-day": k },
        h("b", { class: "r4p-dn", text: String(d.getDate()) + (d.getDate() === 1 ? " " + MON[d.getMonth()] : "") }),
        ...shownPs.map((p) => evBox(p, (b) => pieceCard(p, b))));
      if (ps.length > cap) { const mb = h("button", { type: "button", class: "r4p-more r4p-moreday", onclick: (e) => { e.stopPropagation(); dayCard(k, ps, mb); } }, `+${ps.length - shownPs.length} more`); cell.append(mb); }
      cells.push(cell);
    }
    const rows = Math.round((end - start) / 864e5 + 1) / 7;
    const grid = h("div", { class: "r4p-cal", style: `grid-template-rows:auto repeat(${rows},minmax(max-content,1fr))` }, ...cells);
    grid._rows = rows; main.append(grid);
    requestAnimationFrame(() => calFit(grid, rows));
  }

  // ---------- CALENDAR: move a post to another day ----------
  // [11 Dec 2026, Lee: "click and hold, so I can reschedule a day quickly"; who may: "Clients too"; a post already booked
  // in Metricool: "Move it in Metricool too"] Hold a post on the Calendar (about a quarter of a second, or start dragging
  // with the mouse), drag it to another day, let go. The database part (item_move_day, setup_57) moves it and answers.
  // The page shows the post on its new day at once, marked "Moving…", and puts it back if the answer is a refusal.
  // - One engine for the laptop's Month and Week, the "+N more" box and the phone's Calendar (r4p_pages.js). It listens
  //   on the document, finds the post by data-id and the day by data-day, so it lives through every redraw.
  // - MV.moves holds the moves that are on their way (id -> { from, to }); calDay() is the day both Calendars draw a post on.
  // - A plain click still opens the post: nothing lifts before 280 ms or 6 px, and a hold that never moved is still a click.
  // - Not moved: published or dropped pieces, our own checks, tasks, and anything in our Client view (it only looks:
  //   the words are r4_only.js's own). The database decides again; its words are shown as they come.
  // - Without a mouse: "Move a post" (the options column; on a phone above the list), or the M key on a post.
  const MV = { moves: new Map(), hold: null, drag: null, eat: 0 };
  const HOLD_MS = 280, SLOP = 6, TOUCH_SLOP = 10;
  const DAYL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const dayLong = (s) => { const d = toDate(s); return isNaN(d) ? String(s) : `${DAYL[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; };      // "Friday 18 Dec"
  // [merge, 11 Dec 2026, lead's fix b] the day a post is drawn on is the day item_move_day (setup_57) reads: a booked post's own
  // day in Malta (its scheduled_for in Europe/Malta, whatever the browser's clock), else its plain post_date exactly as before.
  // A post booked just after midnight in Malta could otherwise show a day off, or be refused as same_day.
  const maltaDay = (s) => { s = String(s || ""); if (s.length <= 10) return s.slice(0, 10); const d = new Date(s); if (isNaN(d)) return s.slice(0, 10);
    const o = {}; new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Malta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d).forEach((x) => { o[x.type] = x.value; });
    return `${o.year}-${o.month}-${o.day}`; };
  const calDay = (p) => { const m = p && MV.moves.get(p.id); if (m) return m.to;
    const sch = p && ((p.lib && p.lib.scheduled_for) || (p.it && p.it.scheduled_for) || null);
    return sch ? maltaDay(sch) : String((p && p.date) || "").slice(0, 10); };
  const inClientView = () => { try { return !!(TEAM.on && TEAM.client); } catch (e) { return false; } };
  const asTeam = () => { try { return !!PCTX.team; } catch (e) { return false; } };
  const teamRows = (id) => { try { return asTeam() ? [...new Set([...(W.items || []), ...(W.all || [])].filter((x) => x && x.id === id))] : []; } catch (e) { return []; } };
  const mvPiece = (id) => { try { return R4D.pieces().find((p) => p.id === id) || null; } catch (e) { return null; } };
  const MV_NO = {
    look: "Client view is to look at only. Change it in the M7Alpha view.",
    published: "This post is already published, so it can't be moved.",
    dropped: "This post is no longer planned, so it can't be moved.",
    check: "This is one of our own checks. It stays on its day.",
    busy: "This post is still moving. One moment.",
  };
  // the database sends its own words with every refusal; these are used only when it sends none
  const MV_ERR = {
    not_allowed: "You can't move this post. Ask M7Alpha to move it.",
    published: MV_NO.published, dropped: MV_NO.dropped,
    past_day: "That day has passed. Pick today or a later day.",
    same_day: "This post is already on that day.",
    not_in_metricool: "This post is booked outside the Studio. Ask M7Alpha to move it.",
    metricool_failed: "The booked post could not be moved just now, so nothing changed. Please try again.",
    changed_meanwhile: "This post changed while you were moving it. Look at it again, then try once more.",
  };
  const MV_LOST = "That didn't move. Please check your connection and try again.";
  const MV_CHECK = "Reload the page to see where it is now.";          // added to the database's words when it answers "check": true
  const say = (t, ms, action, fn) => { try { showToast(t, action || null, fn || null); hideToastLater(ms || 6000); } catch (e) { try { PCTX.toast(t); } catch (e2) {} } };
  function mvWhy(p) {          // null when the post may be moved, else why not
    if (!p || !p.id || p.panel || p._task) return "none";
    if (inClientView()) return "look";
    const raw = teamRows(p.id)[0] || null, src = raw || p.lib || p.it || {};
    if (p.status === "published" || p.six === "published" || src.published_at) return "published";
    if (p.status === "dropped" || p.six === "dropped" || src.dropped_at) return "dropped";
    let check = ["proof", "question", "wording"].includes(String(src.kind || "").toLowerCase()) || p.kindLabel === "Our checks";
    if (!check && raw) { try { check = !!isCheck(raw); } catch (e) {} }
    if (check) return "check";
    if (MV.moves.has(p.id)) return "busy";
    return null;
  }
  function mvRedraw(focusId) {
    const el = document.getElementById("app"), cur = el && el.querySelector(":scope > .r4p-calendar:not([data-ws])"); if (!cur) return;
    const sel = focusId ? `[data-id="${CSS.escape(focusId)}"]` : null;
    if (sel) CAL.focus = { sel: ".r4p-ev" + sel, until: Date.now() + 1500 };
    try { R4P.render("calendar", el, Object.assign({}, LAST.page === "calendar" ? LAST.opts : {}, { fresh: false })); } catch (e) { console.warn("R4P move: redraw", e); }
    // after a move made with the keyboard, focus goes to the post on its new day (or, when that day is not on screen, to "Move a post")
    if (sel) requestAnimationFrame(() => { const a = document.activeElement; if (a && a !== document.body) return;
      const b = el.querySelector(".r4p-calendar " + sel) || el.querySelector(".r4p-mvbtn, .r4pp-mvbtn"); if (b) b.focus({ preventScroll: true }); });
  }
  function mvPatch(id, day, r) {          // the page's own copies of the piece, as the database now has it
    const has = r && Object.prototype.hasOwnProperty.call(r, "scheduled_for"), sch = has ? r.scheduled_for : undefined;
    try { const p = mvPiece(id); [p && p.it, p && p.lib].forEach((x) => { if (!x) return; x.post_date = day; if (has && (x.scheduled_for || sch)) x.scheduled_for = sch; }); } catch (e) {}
    teamRows(id).forEach((x) => { x.post_date = day; if (has) x.scheduled_for = sch; });
  }
  async function mvFresh() {          // after an answer we cannot be sure of: read the pieces again, then draw
    try {
      if (asTeam()) await workLoad();
      else { await load({ quiet: true }); try { R4D.reload(); await R4D.ready(); } catch (e) {} }
    } catch (e) {}
    mvRedraw();
  }
  // moveTo(id, "YYYY-MM-DD", { focus: after a keyboard move, back: this is an Undo }) -> Promise<bool>
  async function moveTo(id, day, o) {
    o = o || {};
    const p = mvPiece(id), why = mvWhy(p);
    if (why) { if (MV_NO[why]) say(MV_NO[why]); return false; }
    const from = calDay(p); day = String(day || "").slice(0, 10);
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || day === from) return false;
    if (!o.back && day < today()) { say(MV_ERR.past_day); return false; }
    const team = asTeam(); let name = null;
    try { name = team ? (TEAM.me || null) : await PCTX.askName(); } catch (e) {}
    if (!team && !name) return false;                       // no name given: nothing moves (as with every answer on the page)
    if (MV.moves.has(id) || inClientView()) return false;
    MV.moves.set(id, { from, to: day }); mvRedraw(o.focus ? id : null);
    let r = null, lost = false;
    try { r = await PCTX.rpc("item_move_day", { p_code: S.code, p_passcode: S.pass || null, p_token: PCTX.token || null, p_item: id, p_day: day, p_name: name }); }
    catch (e) { lost = true; console.warn("R4P move", e); }
    MV.moves.delete(id);
    if (r && r.ok === true) {
      const to = String(r.post_date || day).slice(0, 10);
      mvPatch(id, to, r); mvRedraw(o.focus ? id : null);
      // [Law 10: a client never reads our tools' names] our team reads "Metricool", a client reads plain words
      const also = r.metricool === "moved" ? (team ? " Also moved in Metricool." : " The booked post moved too.") : "";
      if (o.back) say(`Moved back to ${dayLong(to)}.${also}`, 6000);
      else say(`Moved to ${dayLong(to)}.${also}`, 9000, "Undo", () => { try { hideToast(); } catch (e) {} moveTo(id, from, { back: true, focus: o.focus }); });
      return true;
    }
    mvRedraw(o.focus ? id : null);
    // The database's own words are always the ones shown. "check": true means it could not confirm what happened: the
    // move is never sent again by itself (there is no Undo either); the person is told to reload and look.
    const code = r && r.error ? String(r.error) : "", unsure = !!(r && r.check);
    const words = lost || !code ? MV_LOST : String(r.message || MV_ERR[code] || "That didn't move. Please try again.");
    say(unsure ? words + " " + MV_CHECK : words, unsure ? 15000 : 8000);
    // an answer we cannot be sure of (none at all, the piece changed meanwhile, or "check": true): the pieces are read again (a read, not a second try)
    if (lost || !code || code === "changed_meanwhile" || unsure) mvFresh();
    return false;
  }
  // "Move a post": the way without a mouse (and for a day that is not on screen). A small box with the post and the new day.
  function moveAsk(id, opener) {
    const rect = opener && opener.getBoundingClientRect ? opener.getBoundingClientRect() : null;
    const back = opener && opener.closest && !opener.closest(".r4p-dayp") ? opener : null;
    closePop();
    if (inClientView()) { say(MV_NO.look); return; }
    const pre = id ? mvPiece(id) : null, why = id ? mvWhy(pre) : null;
    if (why) { if (MV_NO[why]) say(MV_NO[why]); return; }
    let list = []; try { list = R4D.pieces().filter((p) => !p.panel && p.date && !mvWhy(p)); } catch (e) {}
    list.sort((a, b) => calDay(a).localeCompare(calDay(b)) || String(a.title).localeCompare(String(b.title)));
    if (!list.length) { say("There is no post to move here."); return; }
    const sel = h("select", { class: "r4p-mvin", id: "r4p-mvpost" }, ...list.map((p) => { const o = h("option", { value: p.id, text: `${dayLabel(calDay(p))} · ${shortTitle(p.title) || typeName(p)}` }); if (p.id === id) o.selected = true; return o; }));
    const day = h("input", { type: "date", class: "r4p-mvin", id: "r4p-mvday", min: today() });
    const msg = h("p", { class: "r4p-mvmsg", role: "status", "aria-live": "polite" });
    const go = (e) => {
      e.preventDefault();
      const p = list.find((x) => x.id === sel.value), v = day.value;
      const bad = !p ? "Pick a post." : !v ? "Pick the new day." : v < today() ? MV_ERR.past_day : v === calDay(p) ? MV_ERR.same_day : "";
      if (bad) { msg.textContent = bad; (p ? day : sel).focus(); return; }
      closePop(); moveTo(p.id, v, { focus: true });
    };
    const pop = h("form", { class: "r4p r4p-pop r4p-mvpop", role: "dialog", "aria-label": "Move a post to another day", novalidate: true, onsubmit: go },
      h("div", { class: "r4p-poph" }, h("b", { class: "r4p-popd", text: "Move a post" }), h("span", { class: "r4p-sp" }),
        h("button", { type: "button", class: "r4p-x", "aria-label": "Close", onclick: closePop, html: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg>' })),
      h("label", { class: "r4p-mvlab", for: "r4p-mvpost", text: "Post" }), sel,
      h("label", { class: "r4p-mvlab", for: "r4p-mvday", text: "New day" }), day, msg,
      h("div", { class: "r4p-popb" }, h("button", { type: "submit", class: "r4p-btn r4p-dark" }, "Move"), h("button", { type: "button", class: "r4p-btn", onclick: closePop }, "Cancel")));
    pop._back = back;
    placePop(pop, { getBoundingClientRect: () => rect || { left: innerWidth / 2 - 165, right: innerWidth / 2 - 165, top: 120 } });
    (id ? day : sel).focus({ preventScroll: true });
  }
  document.addEventListener("keydown", (e) => {
    if ((e.key !== "m" && e.key !== "M") || e.ctrlKey || e.metaKey || e.altKey || MV.drag) return;
    const a = document.activeElement;
    if (!a || !a.matches || !a.matches(".r4p-ev[data-id], .r4pp-ev[data-id]") || !a.closest(".r4p-calendar:not([data-ws]), .r4p-dayp")) return;
    e.preventDefault(); moveAsk(a.dataset.id, a);
  });

  // ----- the hold and the drag (pointer events: mouse, pen and touch alike) -----
  // the lifted copy looks like the post it was made from: the few styles that depend on where the post sits are copied on
  const GHOST_CSS = ["display", "font-family", "font-size", "font-weight", "line-height", "letter-spacing", "color", "background-color", "border-radius", "padding", "margin", "width", "height",
    "min-width", "max-width", "overflow", "text-overflow", "white-space", "overflow-wrap", "-webkit-line-clamp", "-webkit-box-orient", "object-fit", "flex", "flex-direction", "flex-wrap", "gap",
    "align-items", "justify-content", "place-items", "text-align", "vertical-align", "position", "inset"];
  function mvGhost(el, r) {
    const g = el.cloneNode(true), a = [el, ...el.querySelectorAll("*")], b = [g, ...g.querySelectorAll("*")];
    a.forEach((x, i) => { const y = b[i]; if (!y) return; const cs = getComputedStyle(x); for (const k of GHOST_CSS) y.style.setProperty(k, cs.getPropertyValue(k)); });
    ["data-id", "title", "id", "aria-label", "aria-keyshortcuts"].forEach((k) => g.removeAttribute(k)); g.tabIndex = -1;
    g.classList.add("r4p-mvghost"); g.classList.remove("r4p-mvsrc", "r4p-evmv");
    Object.assign(g.style, { width: r.width + "px", height: r.height + "px", margin: "0", position: "static", opacity: "" });
    return g;
  }
  function mvScroller(el) {          // what scrolls the Calendar: the nearest box that scrolls, else the page
    for (let x = el && el.parentElement; x && x !== document.body; x = x.parentElement) {
      const s = getComputedStyle(x); if (/(auto|scroll)/.test(s.overflowY) && x.scrollHeight > x.clientHeight + 4) return x;
    }
    return document.scrollingElement || document.documentElement;
  }
  const mvRoots = () => document.querySelectorAll(".r4p-calendar:not([data-ws])");
  function mvMark() {          // the days that cannot take the post (again after every redraw: a new drawing has no marks)
    const d = MV.drag; if (!d) return; const t0 = today();
    mvRoots().forEach((root) => {
      if (root.__mv === d) return; root.__mv = d;
      root.querySelectorAll("[data-day]").forEach((c) => { const k = c.dataset.day; c.classList.toggle("r4p-mvno", k < t0); c.classList.toggle("r4p-mvsame", k === d.from); });
      root.querySelectorAll(`[data-id="${CSS.escape(d.id)}"]`).forEach((x) => x.classList.add("r4p-mvsrc"));
    });
  }
  function mvUnmark() {
    document.querySelectorAll(".r4p-mvno, .r4p-mvsame, .r4p-mvover, .r4p-mvbad, .r4p-mvsrc, .r4p-mvnav").forEach((c) => c.classList.remove("r4p-mvno", "r4p-mvsame", "r4p-mvover", "r4p-mvbad", "r4p-mvsrc", "r4p-mvnav"));
    mvRoots().forEach((root) => { root.__mv = null; });
  }
  function mvPlace() {          // the copy sits under the pointer where it was taken; its label stays inside the window, clear of the finger
    const d = MV.drag; if (!d) return;
    d.wrap.style.left = Math.round(d.x - d.ox) + "px"; d.wrap.style.top = Math.round(d.y - d.oy) + "px";
    const tw = d.tag.offsetWidth || 0, th = d.tag.offsetHeight || 0;
    const tx = d.touch ? d.x - tw / 2 : d.x + 14, ty = d.touch ? d.y - d.oy * d.scale - th - 10 : d.y + (d.h - d.oy) + 8;
    d.tag.style.left = Math.round(Math.max(8, Math.min(innerWidth - tw - 8, tx))) + "px"; d.tag.style.top = Math.round(Math.max(8, Math.min(innerHeight - th - 8, ty))) + "px";
  }
  function mvOver() {          // what is under the pointer now: a day that can take the post, one that cannot, an arrow, or nothing
    const d = MV.drag; if (!d) return;
    mvMark();
    let under = null; try { under = document.elementFromPoint(d.x, d.y); } catch (e) {}
    const cell = under && under.closest ? under.closest("[data-day]") : null, tgt = cell && cell.closest(".r4p-calendar:not([data-ws])") ? cell : null;
    const day = tgt ? tgt.dataset.day : null, t0 = today(), ok = !!day && day >= t0 && day !== d.from, past = !!day && day < t0;
    if (d.over !== tgt) { if (d.over) d.over.classList.remove("r4p-mvover", "r4p-mvbad"); d.over = tgt; }
    if (tgt) { tgt.classList.toggle("r4p-mvover", ok); tgt.classList.toggle("r4p-mvbad", past); }
    d.day = ok ? day : null; d.past = past;
    const words = ok ? "Move to " + dayLabel(day) : past ? "This day has passed" : "";
    if (d.tag.textContent !== words) d.tag.textContent = words;
    d.tag.hidden = !words; d.tag.classList.toggle("r4p-mvnope", !ok); mvPlace();
    // resting on the arrows moves on to the next (or the previous) week or month, so a post can go further than what shows
    const nb = d.moved && under && under.closest ? under.closest(".r4p-calnav .r4p-rnd, .r4pp-nav .r4pp-rb") : null;
    if (nb !== d.navEl) {
      clearTimeout(d.navT); if (d.navEl) d.navEl.classList.remove("r4p-mvnav"); d.navEl = nb || null;
      if (nb) { nb.classList.add("r4p-mvnav"); d.navT = setTimeout(() => { if (MV.drag !== d || d.navEl !== nb || !nb.isConnected) return; d.navEl = null; nb.click(); mvOver(); }, 700); }
    }
  }
  function mvTick() {          // near the top or the bottom edge of the window, the Calendar scrolls under the lifted post
    const d = MV.drag; if (!d) return;
    const edge = 56, H = innerHeight; let dy = 0;
    if (d.y < edge) dy = -Math.ceil((edge - d.y) / 4); else if (d.y > H - edge) dy = Math.ceil((d.y - (H - edge)) / 4);
    if (dy && d.moved) { const s = d.scroller, was = s.scrollTop; s.scrollTop = was + Math.max(-16, Math.min(16, dy)); if (s.scrollTop !== was) mvOver(); }
    d.raf = requestAnimationFrame(mvTick);
  }
  // A lifted post: the finger moves the post, not the page. Safari on iPhone only obeys a touchmove listener that was
  // there before the finger came down, so it is set once, when a Calendar is first drawn (mvArm), and does nothing
  // unless a post is lifted.
  const mvTouch = (e) => { if (MV.drag && e.cancelable) e.preventDefault(); };
  function mvArm() { if (MV.armed) return; MV.armed = true; document.addEventListener("touchmove", mvTouch, { capture: true, passive: false }); }
  const mvMenu = (e) => { if (MV.drag || (MV.hold && MV.hold.touch)) e.preventDefault(); };          // no long-press menu over a held post
  function mvListen(on) {
    const f = on ? "addEventListener" : "removeEventListener";
    document[f]("pointermove", mvMove, true); document[f]("pointerup", mvUp, true); document[f]("pointercancel", mvStop, true);
    document[f]("contextmenu", mvMenu, true);
    document[f]("keydown", mvKey, true); window[f]("blur", mvStop);
  }
  function mvEnd() {
    const hd = MV.hold, d = MV.drag;
    if (hd) clearTimeout(hd.t);
    if (d) { clearTimeout(d.navT); cancelAnimationFrame(d.raf); d.wrap.remove(); d.tag.remove(); }
    MV.hold = MV.drag = null;
    mvListen(false);
    if (d) { document.body.classList.remove("r4p-mving"); mvUnmark(); if (d.inPop) closePop(); }
  }
  // the click the browser makes when the button comes up after a drag never opens the post
  const mvEat = () => { MV.eat = Date.now() + 500; };
  document.addEventListener("click", (e) => { if (MV.eat && Date.now() < MV.eat) { MV.eat = 0; e.stopPropagation(); e.preventDefault(); } else MV.eat = 0; }, true);
  function mvDown(e) {
    mvArm();
    if (MV.hold || MV.drag || !e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
    const el = e.target && e.target.closest ? e.target.closest(".r4p-ev[data-id], .r4pp-ev[data-id]") : null;
    if (!el || !el.closest(".r4p-calendar:not([data-ws]), .r4p-dayp")) return;
    const hd = MV.hold = { id: el.dataset.id, el, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, pid: e.pointerId, touch: e.pointerType === "touch", t: 0, dead: false, eat: false };
    hd.t = setTimeout(() => { if (MV.hold === hd && !hd.dead) mvLift(true); }, HOLD_MS);
    mvListen(true);
  }
  function mvLift(byHold) {
    const hd = MV.hold; if (!hd) return;
    clearTimeout(hd.t);
    if (!hd.el.isConnected) hd.el = document.querySelector(`.r4p-calendar:not([data-ws]) [data-id="${CSS.escape(hd.id)}"]`);      // the Calendar drew itself again meanwhile
    const p = mvPiece(hd.id), why = hd.el ? mvWhy(p) : "none";
    if (why) {
      // said only when the hand really tried to move it: a drag with the mouse, a hold with a finger (a slow click stays a click)
      hd.dead = true; hd.eat = !byHold;
      if (MV_NO[why] && (!byHold || hd.touch)) say(MV_NO[why]);
      return;
    }
    const r = hd.el.getBoundingClientRect(), tag = h("span", { class: "r4p-mvto", "aria-hidden": "true", hidden: true });
    const wrap = h("div", { class: "r4p r4p-mvwrap" + (hd.touch ? " r4p-mvtouch" : ""), "aria-hidden": "true" }, mvGhost(hd.el, r));
    // under a finger a wide post (the phone's list) is lifted smaller, shrunk towards the finger, so the days stay in sight
    const ox = hd.x0 - r.left, oy = hd.y0 - r.top, scale = hd.touch && r.width > 240 ? 200 / r.width : 1;
    wrap.style.width = r.width + "px";
    if (scale !== 1) { wrap.style.transformOrigin = `${Math.round(ox)}px ${Math.round(oy)}px`; wrap.style.transform = `scale(${scale.toFixed(3)})`; }
    document.body.append(wrap, tag);
    const d = MV.drag = { id: hd.id, from: calDay(p), pid: hd.pid, touch: hd.touch, x0: hd.x0, y0: hd.y0, x: hd.x, y: hd.y, ox, oy, h: r.height, scale, wrap, tag, moved: !byHold,
      over: null, day: null, past: false, navEl: null, navT: 0, raf: 0, scroller: mvScroller(hd.el), inPop: !!hd.el.closest(".r4p-dayp") };
    MV.hold = null;
    if (d.inPop && POP) POP.style.visibility = "hidden";          // the "+N more" box steps aside, so the days under it can take the post
    document.body.classList.add("r4p-mving");
    if (d.touch) { try { navigator.vibrate && navigator.vibrate(10); } catch (e) {} }
    mvPlace(); mvOver(); d.raf = requestAnimationFrame(mvTick);
  }
  function mvMove(e) {
    const hd = MV.hold, d = MV.drag;
    if (d) {
      if (e.pointerId !== d.pid) return;
      d.x = e.clientX; d.y = e.clientY;
      if (!d.moved && Math.hypot(d.x - d.x0, d.y - d.y0) > SLOP) d.moved = true;
      mvPlace(); mvOver(); if (e.cancelable) e.preventDefault();
      return;
    }
    if (!hd || hd.dead || e.pointerId !== hd.pid) return;
    hd.x = e.clientX; hd.y = e.clientY;
    const far = Math.hypot(hd.x - hd.x0, hd.y - hd.y0);
    if (hd.touch) { if (far > TOUCH_SLOP) mvEnd(); }          // a swipe: the page scrolls, nothing lifts
    else if (far > SLOP) mvLift(false);
  }
  function mvUp(e) {
    const hd = MV.hold, d = MV.drag;
    if (hd) { if (e.pointerId !== hd.pid) return; if (hd.dead && hd.eat) mvEat(); mvEnd(); return; }      // a plain click: the post opens, as before
    if (!d || e.pointerId !== d.pid) return;
    d.x = e.clientX; d.y = e.clientY; mvOver();
    const day = d.day, past = d.past, moved = d.moved, id = d.id;
    mvEnd();
    if (!moved) return;          // held, never moved, let go: still a click, the post opens
    mvEat();
    if (day) moveTo(id, day);
    else if (past) say(MV_ERR.past_day);
  }
  function mvStop() { mvEnd(); }          // the browser took the pointer (a scroll began), or the window lost focus: nothing moves
  function mvKey(e) {
    if (e.key !== "Escape" || !MV.drag) return;
    e.preventDefault(); e.stopPropagation();
    // Escape puts the post back. The button is still down: when it comes up, that click must not open the post.
    const pid = MV.drag.pid; mvEnd();
    MV.hold = { id: null, el: null, pid, touch: false, t: 0, dead: true, eat: true }; mvListen(true);
  }
  document.addEventListener("pointerdown", mvDown, true);
  // the browser's own drag of a picture or a link inside a post would take the pointer away: on the Calendar it never starts
  document.addEventListener("dragstart", (e) => {
    const t = e.target && e.target.nodeType === 1 ? e.target : e.target && e.target.parentElement;
    const el = t && t.closest ? t.closest(".r4p-ev[data-id], .r4pp-ev[data-id]") : null;
    if (el && el.closest(".r4p-calendar:not([data-ws]), .r4p-dayp")) e.preventDefault();
  }, true);

  // ---------- render ----------
  let ROOT_EL = null, LAST = { page: null, opts: {} }, TOK = 0;
  const sig = () => { try { return R4D.pieces().map((p) => p.id + p.status).join("|"); } catch (e) { return ""; } };
  function render(page, el, opts) {
    el = el || document.getElementById("app"); if (!el || !window.R4D) return;
    opts = opts || {};
    closePop();
    if (page !== "content") setUrlView(null);          // [1 Dec 2026] &view= belongs to Content only
    const tok = ++TOK; ROOT_EL = el; LAST = { page, opts };
    // [review 26 Nov] a re-draw is when this same page is already showing in el (a quiet reload, an answer, a filter, the library
    // arriving): it keeps the client's place (page scroll, frame scroll, each row's sideways scroll). Only a new arrival (another
    // page was showing, or opts.fresh) may move the page, e.g. Content scrolling to the row of a Home task.
    const redraw = !opts.fresh && !!el.querySelector(":scope > .r4p-" + page);
    opts = Object.assign({}, opts, { _redraw: redraw });
    const keepY = redraw ? [el.scrollTop, window.scrollY, new Map([...el.querySelectorAll(".r4p-row")].map((x) => [x.dataset.row, x.querySelector(".r4p-tiles")?.scrollLeft || 0]))] : null;
    const root = h("div", { class: "r4p r4p-" + page, "data-page": page });
    try {
      if (page === "home") renderHome(root);
      else if (page === "content") renderContent(root, opts);
      else if (page === "calendar") renderCalendar(root);
      else return;
    } catch (e) { console.warn("R4P " + page, e); root.append(h("div", { class: "r4p-card r4p-empty" }, h("b", { text: "This page can't show right now." }), h("span", { text: "Please try again in a moment." }))); }
    el.replaceChildren(root);
    el.__r4p = page;
    if (keepY) {
      const put = () => { if (Math.abs(el.scrollTop - keepY[0]) > 2) el.scrollTop = keepY[0]; if (Math.abs(window.scrollY - keepY[1]) > 2) window.scrollTo(0, keepY[1]);
        el.querySelectorAll(".r4p-row").forEach((x) => { const v = keepY[2].get(x.dataset.row), t = x.querySelector(".r4p-tiles"); if (v && t) t.scrollLeft = v; }); };
      put(); requestAnimationFrame(put);          // again after the shell's own scroll handling, in the same turn
    } else if (root._scrollTo) root._scrollTo();
    // the library (answered pieces too) loads once per visit: draw again when it adds or changes pieces
    const s0 = sig();
    const again = Object.assign({}, opts, { keepScroll: true }); delete again._redraw; delete again.fresh;
    try { R4D.ready().then(() => { if (tok === TOK && root.isConnected && sig() !== s0) render(page, el, again); }); } catch (e) {}
  }
  window.R4P = { render, channelIcon, channelIcons, closePop, shortTitle, typeName, dayLabel, chName,
    // [11 Dec 2026] moving a post to another day: the phone's Calendar (r4p_pages.js) draws with dayOf() and moving(), and
    // opens the same "Move a post" box; _ is for checks only
    move: { ask: moveAsk, to: moveTo, dayOf: calDay, maltaDay, moving: (id) => MV.moves.has(id), why: mvWhy, arm: mvArm, _: MV },
    // [1 Dec 2026] Content's views: view() the client's chosen view, viewPieces() its pieces (r4_merge.js's type buttons use
    // them); vw the shared parts our own team view (r4_tv.js) draws its views with
    view: () => VW.view || "all", viewPieces: () => VW.pieces.slice(),
    tasks: { summary: tasksSummary, line: taskLine, go: goTasks, reset: () => { TK.p = null; TK.key = null; } },          // [1 Dec 2026] Home's task blocks (the team's Home uses them too)
    vw: { VIEWS, urlView, setUrlView, vClass, vIn, vList, vBar, readMins, readWords, whereWords, waitWords, nlData, nlBuild, nlFace, nlView, chainWords, scrollChain,
      sizesOf, duoArt, gradOf, thumbFor, chainBehind } };
})();
