/* Client Studio: Documents page, document cards on the Review page, and the drop box (builder 2, 24 Nov 2026).
   Plugs in through window.StudioPanelsQueue (PANEL_CONTRACT_2026-11-24.md, section 4). Needs setup_25.
   One global only: window.M7Docs. CSS classes start with dc-. Saved on the device only under m7r-dc:.
   24 Nov 2026 (setup_27, Lee: "shared link is the same as personal link"): with no personal link, everything here works
   on the client's shared link (ctx.code) too. Reads send p_token null; writes also send p_name, the name typed once on
   the page (ctx.visitorName(); ctx.askName() is called when a write needs one and none is typed yet). */
(function () {
  "use strict";
  if (window.M7Docs) return;

  // The canonical phone image and its siblings keep one page number, URL and comment thread.
  // Change only src on the current element so resize never redraws the reader or resets zoom.
  const pageLayouts = new WeakMap();
  const pageLayout = () => window.innerWidth >= 1100 ? 'wide' : window.innerWidth >= 680 ? 'tablet' : 'phone';
  let lastLayout;
  function refreshPageLayouts() {
    const next = pageLayout();
    if (lastLayout === next) return;
    lastLayout = next;
    for (const img of document.querySelectorAll('img[data-m7-page-layout]')) pageLayouts.get(img)?.();
  }
  function bindPageRaster(img, path, phone, resolve) {
    if (typeof path !== 'string' || !/^docs\/(?:[A-Za-z0-9_-]+\/)+\d{3,}\.phone\.webp$/.test(path)) {
      img.src = phone;
      return;
    }
    if (!lastLayout) {
      lastLayout = pageLayout();
      window.addEventListener('resize', refreshPageLayouts);
      window.addEventListener('pageshow', refreshPageLayouts);
    }
    const fail = img.onerror;
    let selected, active;
    const update = () => {
      const kind = pageLayout();
      if (kind === selected) return;
      selected = kind;
      let url = phone;
      if (kind !== 'phone') {
        // Resolve the sibling with the same media policy as the original.
        try { url = resolve(path.replace(/\.phone\.webp$/, '.' + kind + '.webp')) || phone; }
        catch { url = phone; }
      }
      if (active !== url) img.src = active = url;
    };
    img.onerror = event => {
      if (!img.isConnected || !img.complete || img.naturalWidth) return;
      if (active === phone) return fail?.call(img, event);
      img.src = active = phone;
    };
    img.dataset.m7PageLayout = '';
    pageLayouts.set(img, update);
    update();
  }

  function panelPageImage(ctx, page, attributes) {
    const img = ctx.h('img', attributes);
    bindPageRaster(img, page.path, ctx.mediaUrl(page.path), path => ctx.mediaUrl(path));
    return img;
  }

  const KIND = { proposal: "Proposal", plan: "Plan", guide: "Guide", report: "Report", document: "Document" };
  const LOCKED = "Open your personal link to see this. Lost it? Ask M7Alpha.";
  const ICON = {
    doc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M14 3v5h5M10 13h6M10 17h6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V8m0 0-4.5 4.5M12 8l4.5 4.5M5 4h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12M12 6v12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };

  // ---------- small helpers ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem("m7r-dc:" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("m7r-dc:" + k, JSON.stringify(v)); } catch (e) {} },
  };
  const day = (iso) => { if (!iso) return ""; const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }); };
  const when = (iso) => { if (!iso) return ""; const d = new Date(iso); return isNaN(d) ? "" : day(iso) + ", " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }); };
  const mb = (n) => !n ? "" : n < 1048576 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + " MB";
  const answerBy = (ctx, d) => !d ? null : (ctx.fmtAnswerBy ? ctx.fmtAnswerBy(d) : "Please answer by " + day(d + "T12:00:00"));
  // the same date line for a document they only need to read: "Please read it by ..." / "Reading was due ..."
  const dueLine = (ctx, doc) => {
    const t = answerBy(ctx, doc.answer_by);
    if (!t) return doc.ask === "answer" ? "M7Alpha would like your answer on this." : "M7Alpha would like you to read this.";
    return doc.ask === "answer" ? t : t.replace(/^Please answer by/i, "Please read it by").replace(/^Answer was due/i, "Reading was due");
  };
  const icon = (ctx, name, cls) => ctx.h("span", { class: "dc-ic" + (cls ? " " + cls : ""), html: ICON[name] });
  const fileUrl = (ctx, d, download) => ctx.mediaUrl(d.file_path) + (download ? "?download=" + encodeURIComponent(d.file_name || "document.pdf") : "");
  // A visitor: a personal link (ctx.token) or, from setup_27 (Lee, 24 Nov 2026), the client's shared link (ctx.code only).
  const isVisitor = (ctx) => !ctx.team && !!(ctx.token || ctx.code);
  const busy = (btn, on) => { if (!btn) return; btn.disabled = on; btn.classList.toggle("dc-busy", on); };
  // the name typed once on the page (shared link only); the page gives it through ctx.visitorName()
  const typedName = (ctx) => {
    try { const n = typeof ctx.visitorName === "function" ? ctx.visitorName() : ctx.reviewerName; return String(n || "").trim(); } catch (e) { return ""; }
  };
  // Link arguments for a write. Personal link: exactly as before. Shared link: p_token null plus the typed name; when
  // none is typed yet and the call needs one, the page is asked (ctx.askName()). Null = no name, don't send.
  async function writeArgs(ctx, needName) {
    if (ctx.token) return { p_token: ctx.token };
    let n = typedName(ctx);
    if (!n && needName && typeof ctx.askName === "function") { try { n = String((await ctx.askName()) || "").trim(); } catch (e) { n = ""; } }
    if (!n && needName) return null;
    return n ? { p_token: null, p_name: n } : { p_token: null };
  }
  const NAME_FIRST = "Please type your name first, so M7Alpha knows who it's from.";
  // [SHEETS, 3 Dec 2026] editable sheets join the list (panel_sheets.js, window.M7Sheets); nothing changes without it
  const sheetsJoin = (list, ctx, docs) => { try { if (window.M7Sheets && typeof window.M7Sheets.join === "function") window.M7Sheets.join(list, ctx, docs || []); } catch (e) {} };

  async function call(ctx, fn, args) {
    const r = await ctx.rpc(fn, args);
    if (r && r.error) throw new Error(r.error);
    return r;
  }
  // open or download: recorded for us; on the shared link with the typed name if there is one (never asks)
  async function recordOpen(ctx, doc, how) {
    const a = await writeArgs(ctx, false);
    return ctx.rpc("open_document", Object.assign({ p_client_code: ctx.code, p_doc: doc.id, p_how: how }, a));
  }
  // Part 29 (Lee, 24 Nov 2026): "Download the full version (PDF)", only when the document has one. The first download
  // by each person or typed name is recorded for us (open_document with p_how 'full_download').
  function fullLink(ctx, doc) {
    const f = doc && doc.full;
    if (!f || !f.file_path) return null;
    return ctx.h("a", { class: "dc-full", href: ctx.mediaUrl(f.file_path) + "?download=" + encodeURIComponent(f.file_name || "full-version.pdf"),
      download: f.file_name || "full-version.pdf",
      onclick: () => { if (isVisitor(ctx)) recordOpen(ctx, doc, "full_download").catch(() => {}); } },
      icon(ctx, "down"), "Download the full version (PDF)" + (f.size ? " · " + mb(f.size) : ""));
  }
  function locked(ctx, el) {
    el.replaceChildren(ctx.h("p", { class: "dc-locked", text: LOCKED }));
  }

  // ---------- the reader ----------
  let openReader = null;    // only one at a time
  function reader(doc, ctx, opts) {
    opts = opts || {};
    if (openReader) openReader.close(true);
    const h = ctx.h;
    const pages = doc.pages || [];
    let zoom = store.get("zoom", 1);
    const counter = h("span", { class: "dc-count", "aria-live": "polite" }, pages.length > 1 ? `Page 1 of ${pages.length}` : "");
    const body = h("div", { class: "dc-rbody", tabindex: "0" });
    const sheet = h("div", { class: "dc-sheet" });
    pages.forEach((p, i) => sheet.append(panelPageImage(ctx, p, { class: "dc-page", alt: `Page ${i + 1} of ${pages.length}`, width: p.w, height: p.h,
      loading: i < 2 ? "eager" : "lazy", decoding: "async", "data-n": i + 1 })));
    if (!pages.length) sheet.append(h("p", { class: "dc-locked", text: "This document has no pages to show. Use Download to open it." }));
    body.append(sheet);
    const setZoom = (z) => { zoom = Math.min(3, Math.max(1, Math.round(z * 4) / 4)); sheet.style.setProperty("--dc-zoom", zoom); store.set("zoom", zoom); zl.textContent = Math.round(zoom * 100) + "%"; };
    const zl = h("span", { class: "dc-zl" });
    const dl = h("a", { class: "dc-btn dc-ghost", href: fileUrl(ctx, doc, true), download: doc.file_name || "document.pdf",
      onclick: () => { if (isVisitor(ctx)) recordOpen(ctx, doc, "download").catch(() => {}); } },
      icon(ctx, "down"), h("span", { class: "dc-lbl" }, "Download"));
    const bar = h("div", { class: "dc-rbar" },
      h("div", { class: "dc-rtitle" }, h("b", { text: doc.title }), counter),
      h("div", { class: "dc-rtools" },
        h("button", { class: "dc-round", type: "button", "aria-label": "Smaller", onclick: () => setZoom(zoom - 0.25) }, icon(ctx, "minus")),
        zl,
        h("button", { class: "dc-round", type: "button", "aria-label": "Bigger", onclick: () => setZoom(zoom + 0.25) }, icon(ctx, "plus")),
        fullButton(doc,ctx,null,()=>({mode:'page',page:visibleDocumentPage(body)})), dl,
        h("button", { class: "dc-round dc-close", type: "button", "aria-label": "Close", onclick: () => close() }, icon(ctx, "x"))));
    const foot = !opts.noFoot && !hasWalk(doc) && doc.ask === "answer" && doc.waiting && isVisitor(ctx) ? answerBox(doc, ctx, () => close()) : null;    // a walk-through answers on its own card (part 30)
    const full = fullLink(ctx, doc);
    const tb = opts.noTask ? null : taskBox(doc, ctx, null);          // [join-up C2] a to-do's guide opens here: its task shows too
    const box = h("div", { class: "dc-reader", role: "dialog", "aria-modal": "true", "aria-label": doc.title }, bar,
      full ? h("div", { class: "dc-rfull" }, full) : null, tb ? h("div", { class: "dc-rtask" }, tb) : null, body, foot ? h("div", { class: "dc-rfoot" }, foot) : null);
    document.body.append(box);
    document.documentElement.classList.add("dc-noscroll");
    setZoom(zoom);
    const prevFocus = document.activeElement;
    body.focus({ preventScroll: true });

    // page counter
    let io = null;
    if (pages.length > 1 && "IntersectionObserver" in window) {
      io = new IntersectionObserver((es) => {
        const vis = es.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (vis) counter.textContent = `Page ${vis.target.dataset.n} of ${pages.length}`;
      }, { root: body, threshold: [0.25, 0.5, 0.75] });
      sheet.querySelectorAll(".dc-page").forEach((p) => io.observe(p));
    }
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    document.addEventListener("keydown", onKey);
    // the phone's back button closes the reader instead of leaving the page
    let pushed = false;
    try { history.pushState({ dcReader: doc.id }, ""); pushed = true; } catch (e) {}
    const onPop = () => close(true);
    window.addEventListener("popstate", onPop);

    function close(fromHistory) {
      if (!box.isConnected) return;
      box.remove(); io && io.disconnect();
      document.removeEventListener("keydown", onKey); window.removeEventListener("popstate", onPop);
      document.documentElement.classList.remove("dc-noscroll");
      if (pushed && !fromHistory) { try { history.back(); } catch (e) {} }
      openReader = null;
      try { prevFocus && prevFocus.focus({ preventScroll: true }); } catch (e) {}
      if (opts.onClose) opts.onClose();
    }
    openReader = { close, el: box };

    // first-opened time, for us only (nothing comes back to the page about it)
    if (isVisitor(ctx)) {
      recordOpen(ctx, doc, "open")
        .then((r) => { if (r && r.ok && opts.onOpened) opts.onOpened(r); }).catch(() => {});
    }
    return openReader;
  }

  // "Looks good" or a comment, for a document Lee asked them to answer
  function answerBox(doc, ctx, done, noAsk) {     // noAsk: the card already says it above (Lee, 24 Nov 2026: shown twice)
    const h = ctx.h;
    const ta = h("textarea", { class: "dc-ta", rows: "3", maxlength: "4000", placeholder: "Your comment (what to change, a question...)", "aria-label": "Your comment" });
    const wrap = h("div", { class: "dc-answer" });
    const send = async (decision, btn) => {
      const comment = ta.value.trim();
      if (decision === "comment" && !comment) { ta.focus(); ctx.toast("Write your comment first."); return; }
      const link = await writeArgs(ctx, true);
      if (!link) { ctx.toast(NAME_FIRST); return; }
      busy(btn, true);
      try {
        await call(ctx, "answer_document", Object.assign({ p_client_code: ctx.code, p_doc: doc.id, p_decision: decision, p_comment: comment || null }, link));
        wrap.replaceChildren(h("p", { class: "dc-thanks" }, icon(ctx, "ok"), decision === "approve" ? " Thanks. We've noted your approval." : " Thanks. Your comment is with M7Alpha."));
        ctx.toast("Sent to M7Alpha");
        ctx.refresh && ctx.refresh();
        done && setTimeout(done, 900);
      } catch (e) { busy(btn, false); ctx.toast(e.message === "name" ? NAME_FIRST : "That didn't send. Please try again."); }
    };
    const ok = h("button", { class: "dc-btn dc-ok", type: "button", onclick: (e) => send("approve", e.currentTarget) }, icon(ctx, "ok"), "Approve");
    const cm = h("button", { class: "dc-btn dc-ghost", type: "button", onclick: (e) => send("comment", e.currentTarget) }, "Send comment");
    wrap.append(...(noAsk ? [] : [h("p", { class: "dc-ask", text: "M7Alpha would like your answer on this." })]), h("div", { class: "dc-row" }, ok), ta, h("div", { class: "dc-row" }, cm));
    return wrap;
  }

  // ---------- [join-up C2, Lee 2 Dec 2026] the document's task, inside its review window and its reader ----------
  // Lee's four points: (1) Approve, or "I've read it" (opening a document they were asked to read), ticks the task; "Ask for
  // changes" (a comment) does not: we see "Changes asked". (2) A new version keeps the same task and the same link
  // (panel_docs_admin.py doc-replace updates the same document row, so its id stays) and, once setup_44 has run, puts the
  // task back to waiting. (3) Defaults by type, on the Documents page. (4) Two shapes: "Review this document" (done when
  // they answer) and "Do this, here's how" (a to-do; this document is its guide; done when ticked, never by reading).
  // Ours: each tied task editable (title, due date, done), "Details", and "Copy link". The client's: read only, plus
  // "Mark as done" on a to-do they may tick. Fails soft: no task code, no tasks, a failed read = nothing new shows.
  const SHAPE = { answer: "Review this document", guide: "Do this, here's how" };
  const TBOX = new Map();              // last list per side, client and document: a redraw fills at once (no flicker)
  const lastSince = (doc, since) => { const a = (doc.answers || []).filter((x) => !since || !x.created_at || x.created_at >= since); return a.length ? a[a.length - 1] : null; };
  const askedSince = (doc, card) => doc.ask_client_at || (card && card.created_at) || null;

  // Issue one version-bound capability only in the signed-in owner's interface.
  // Never synthesize a broad Studio URL or display a token in notices or errors.
  const linkOperations = new Set();
  function documentLinks(ctx, doc) {
    const owner = () => ctx.team && typeof TEAM !== 'undefined' && TEAM.on === true &&
      TEAM.owner === true && !TEAM.client;
    if (!owner() || !doc || doc.hidden_at || !(doc.shared_at || doc.waiting) ||
        !Number.isInteger(doc.version) || doc.version < 1 || !doc.id) return null;
    const h = ctx.h, id = doc.id, version = doc.version, client = ctx.code;
    const key = id + '/' + version;
    const button = (label, cls, title, action) => h('button', { type:'button',
      class:'dc-btn dc-ghost ' + cls, title, onclick:action }, label);
    const copy = button('Copy link', 'dc-copylink', 'Only this version of this document', () => run(false));
    const revoke = button('Revoke link', 'dc-revokelink', 'Stop this document link from working', () => run(true));
    const actions = h('div', {class:'dc-row dc-wrap dc-safe-links'}, copy, revoke);
    const current = () => owner() && actions.isConnected && ctx.code === client &&
      doc.id === id && doc.version === version && !doc.hidden_at && !!(doc.shared_at || doc.waiting);
    async function run(remove) {
      if (!current() || linkOperations.has(key)) return;
      linkOperations.add(key);
      copy.disabled = revoke.disabled = true;
      try {
        if (remove && (!ctx.confirm || !(await ctx.confirm('Revoke this link for version ' + version +
          ' of “' + doc.title + '”? This leaves the document on its existing Studio pages.', 'Revoke link')))) return;
        if (!current()) return;
        const result = await ctx.rpc(remove ? 'document_link_revoke' : 'document_link_issue',
          {p_doc:id, p_version:version});
        if (!current()) return;
        if (!result?.ok || result.error) throw Error();
        if (remove) {
          ctx.toast('Document link revoked.');
          return;
        }
        if (result.document_id !== id || result.version !== version ||
            (doc.client_id && result.client_id !== doc.client_id) ||
            typeof result.token !== 'string' || !/^[a-f0-9]{64}$/.test(result.token)) throw Error();
        try {
          await navigator.clipboard.writeText('https://studio.m7alpha.com/document.html#doc=' + result.token);
        } catch {
          if (current()) ctx.toast('Allow clipboard access and choose Copy link again.');
          return;
        }
        if (current()) ctx.toast('Copied a link to this document only.');
      } catch {
        if (current()) ctx.toast(remove ? 'Revocation unconfirmed. Check this document before sharing.' :
          'No link copied. Refresh Documents and check the version and visibility.');
      } finally {
        linkOperations.delete(key);
        copy.disabled = revoke.disabled = false;
      }
    }
    return actions;
  }
  const dueText = (d) => { if (!d) return ""; const t = new Date(d + "T12:00:00"); return isNaN(t) ? "" : ((new Date(d + "T23:59:59") < new Date() ? "Was due " : "Due ") + day(d + "T12:00:00")).replace(/ /g, " "); };      // kept on one line
  function taskBox(doc, ctx, card, opts) {
    opts = opts || {};
    const h = ctx.h, T = window.M7Tasks, team = !!ctx.team;
    const box = h("section", { class: "dc-taskbox", "aria-label": "The task for this document", hidden: true });
    if (!doc || !doc.id) return box;
    const key = (team ? "t|" : "c|") + (ctx.code || "") + "|" + doc.id;
    const since = askedSince(doc, card);
    const status = (t) => {
      if (t.done) return ["Done", "done"];
      if (t.role === "answer" && (lastSince(doc, t.linkSetAt || since) || {}).decision === "comment") return ["Changes asked", "chg"];
      if (!team) return t.forClient ? ["Waiting for you", "wait"] : ["With M7Alpha", "ours"];
      return t.forClient ? ["Waiting for them", "wait"] : ["With M7Alpha", "ours"];
    };
    // a change in one box (the review window can hold two: its side and the page view) redraws every box of this document
    const reload = () => { TBOX.delete(key); try { dispatchEvent(new CustomEvent("m7docs-task", { detail: { key } })); } catch (e) { go(true); } };
    const onChange = (e) => { if (!box.isConnected) { removeEventListener("m7docs-task", onChange); return; } if (e.detail && e.detail.key === key) go(true); };
    addEventListener("m7docs-task", onChange);
    const save = async (t, patch, btn, said) => {
      if (btn) busy(btn, true);
      try { await T.docSave(t.id, patch, ctx); ctx.toast(said || "Saved"); reload(); }
      catch (e) { if (btn) busy(btn, false); ctx.toast("That didn't save: " + (e.message || e)); }
    };
    const tick = async (t, done, btn) => {
      busy(btn, true);
      try { await T.docTick(t.id, done, ctx); ctx.toast(done ? "Marked as done." : "Marked as not done."); reload(); }
      catch (e) { busy(btn, false); ctx.toast(e && e.code === "name" ? NAME_FIRST : "That didn't save. Please try again."); }
    };
    const row = (t, under) => {
      const [stText, stCls] = status(t);
      // [D3a, 3 Dec 2026] under the document's own "Review this document" heading (ours), a tied task is listed by its own
      // name, not under the same heading a second time; only a to-do keeps its "Do this, here's how" tag (a different ask)
      const tag = under ? (t.role === "guide" ? h("span", { class: "dc-tshape dc-tshape-sm", text: SHAPE.guide }) : null) : h("span", { class: "dc-tshape", text: SHAPE[t.role] || SHAPE.answer });
      const chip = h("span", { class: "dc-tstate dc-ts-" + stCls, text: stText });
      if (team) {
        const ti = h("input", { type: "text", class: "dc-tin", value: t.title, maxlength: "300", "aria-label": "The task" });
        ti.addEventListener("change", () => { const v = ti.value.trim(); if (v && v !== t.title) save(t, { title: v }, null, "Task renamed"); else ti.value = t.title; });
        ti.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); ti.blur(); } });
        const du = h("input", { type: "date", class: "dc-date-in", value: t.due || "", "aria-label": "Due date" });
        du.addEventListener("change", () => save(t, { due_on: du.value || "" }, null, du.value ? "Due date set" : "Due date taken off"));
        const done = h("button", { type: "button", class: "dc-btn dc-ghost dc-tbtn", onclick: (e) => tick(t, !t.done, e.currentTarget) }, t.done ? "Reopen" : "Mark as done");
        const det = h("button", { type: "button", class: "dc-btn dc-ghost dc-tbtn", onclick: () => { try { T.openTask(t.id, { details: true }); } catch (e) {} } }, "Details");
        return h("div", { class: "dc-trow" + (under ? " dc-trow-under" : "") }, h("div", { class: "dc-tline" }, under ? h("b", { class: "dc-tname", text: t.title }) : null, tag, chip, t.who ? h("span", { class: "dc-twho", text: "For " + t.who }) : null),
          h("div", { class: "dc-tedit" }, h("label", { class: "dc-lab dc-tl" }, "Task", ti), h("label", { class: "dc-lab dc-tl" }, "Due", du)),
          h("div", { class: "dc-row dc-wrap" }, done, det));
      }
      const mine = t.role === "guide" && t.canTick;
      return h("div", { class: "dc-trow" }, h("div", { class: "dc-tline" }, tag, chip),
        h("p", { class: "dc-ttitle" }, h("b", { text: t.title }), t.due ? h("span", { class: "dc-tdue", text: " · " + dueText(t.due) }) : null),
        mine ? h("div", { class: "dc-row dc-wrap" }, h("button", { type: "button", class: "dc-btn " + (t.done ? "dc-ghost" : "dc-ok"), onclick: (e) => tick(t, !t.done, e.currentTarget) },
                 t.done ? "Mark as not done" : [icon(ctx, "ok"), "Mark as done"]),
               t.done ? null : h("span", { class: "dc-hint", text: "Reading the guide doesn't tick it. Press this when it's done." })) : null);
    };
    function fill(list) {
      list = list || [];
      const own = team && doc.ask && doc.ask !== "none" ? (() => {      // ours: the document's own "Review this document" card
        const last = lastSince(doc, since), chg = last && last.decision === "comment";
        const st = doc.waiting ? ["Waiting for them", "wait"] : chg ? ["Changes asked", "chg"] : doc.ask === "read" ? ["Read", "done"] : last?.decision === "approve" ? ["Approved", "done"] : ["Answered", "done"];
        return h("div", { class: "dc-trow" }, h("div", { class: "dc-tline" }, h("span", { class: "dc-tshape", text: SHAPE.answer }), h("span", { class: "dc-tstate dc-ts-" + st[1], text: st[0] })),
          h("p", { class: "dc-ttitle" }, doc.ask === "answer" ? "Asked for an answer" : "Asked to read it", doc.answer_by ? h("span", { class: "dc-tdue", text: " · " + dueText(doc.answer_by) }) : null));
      })() : null;
      if (!list.length && !own && !team) { box.hidden = true; box.replaceChildren(); return; }
      const old = !team ? false : list.some((t) => !t.s44);
      box.hidden = false;
      const canLink = !opts.noCopy && !!(card || doc.waiting || (doc.shared_at && !doc.hidden_at));     // a link that would open for them
      box.replaceChildren(...[h("h4", { class: "dc-th", text: list.length + (own ? 1 : 0) > 1 ? "Tasks" : "Task" }), ...(own ? [own] : []), ...list.map((t) => row(t, !!own)),
        !list.length && !own && team ? h("p", { class: "dc-hint", text: "No task yet. On the Documents page, \u201cSend to client as a task\u201d makes one." }) : null,
        old ? h("p", { class: "dc-hint", text: "Until the database update (part 44): any answer, a comment too, ticks a task tied to this document." }) : null,
        team && canLink ? documentLinks(ctx, doc) : null].filter(Boolean));
    }
    function go(fresh) {
      if (!T || typeof T.forDoc !== "function") { fill([]); return; }
      T.forDoc(doc.id, ctx, fresh).then((list) => { TBOX.set(key, list); fill(list); }, () => fill(TBOX.get(key) || []));
    }
    if (TBOX.has(key)) fill(TBOX.get(key));
    go(false);
    return box;
  }

  // ---------- the drop box ----------
  function storageBase(ctx) {
    // the address of the files store, taken from the page's own picture address helper
    const u = ctx.mediaUrl("x");
    return u.slice(0, u.indexOf("/storage/v1/")) + "/storage/v1/object/";
  }
  function storageKey(ctx) {
    if (ctx.storageKey) return ctx.storageKey;
    try { return typeof CONFIG !== "undefined" ? CONFIG.key : null; } catch (e) { return null; }   // the page's own public key
  }
  function putFile(ctx, slot, file, onProgress) {
    if (ctx.upload) return ctx.upload(slot.bucket, slot.path, file, onProgress);
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open("POST", storageBase(ctx) + slot.bucket + "/" + slot.path.split("/").map(encodeURIComponent).join("/"));
      const key = storageKey(ctx);
      if (key) { x.setRequestHeader("apikey", key); x.setRequestHeader("Authorization", "Bearer " + key); }
      x.setRequestHeader("x-upsert", "false");
      x.setRequestHeader("Content-Type", file.type || "application/octet-stream");
      x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
      x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error("HTTP " + x.status)));
      x.onerror = () => reject(new Error("network"));
      x.send(file);
    });
  }
  const UPLOAD_ERR = { too_big: "This file is over 500 MB. Please ask us for another way to send it.", file_type: "We can't take this kind of file.",
    too_many: "Too many files sent today. Please try again tomorrow.", empty: "This file is empty.", not_allowed: LOCKED, name: NAME_FIRST };

  async function sendFiles(ctx, files, list, jobId, after, team) {
    const h = ctx.h;
    const link = team ? {} : await writeArgs(ctx, true);      // team (setup_40): a signed-in editor attaching to a task
    for (const f of files) {
      const bar = h("i", { class: "dc-prog" });
      const st = h("span", { class: "dc-st", text: "Waiting" });
      const row = h("li", { class: "dc-up" }, h("span", { class: "dc-fn", text: f.name }), h("span", { class: "dc-sz", text: mb(f.size) }), st, h("span", { class: "dc-track" }, bar));
      list.prepend(row);
      if (!link) { row.classList.add("dc-bad"); st.textContent = NAME_FIRST; continue; }
      try {
        const slot = team ? await ctx.rpc("task_upload_start_team", { p_client_code: ctx.code, p_job: jobId, p_file_name: f.name, p_size: f.size })
          : await ctx.rpc("start_upload", Object.assign({ p_client_code: ctx.code, p_file_name: f.name, p_size: f.size, p_job: jobId || null }, link));
        if (!slot || slot.error) { row.classList.add("dc-bad"); st.textContent = UPLOAD_ERR[slot && slot.error] || "This file didn't go. Please try again."; continue; }
        st.textContent = "Sending";
        await putFile(ctx, slot, f, (p) => { bar.style.width = Math.round(p * 100) + "%"; st.textContent = `Sending ${Math.round(p * 100)}%`; });
        bar.style.width = "100%";
        const fin = team ? await ctx.rpc("task_upload_finish_team", { p_upload: slot.upload_id })
          : await ctx.rpc("finish_upload", { p_token: ctx.token || null, p_client_code: ctx.code, p_upload: slot.upload_id });
        if (fin && fin.error) throw new Error(fin.error);
        row.classList.add("dc-done"); st.replaceChildren(icon(ctx, "ok"), team ? " Attached" : " Sent to M7Alpha");
      } catch (e) {
        row.classList.add("dc-bad"); st.textContent = "Didn't go. Please try again.";
      }
    }
    after && after();
  }

  function dropZone(ctx, opts) {
    opts = opts || {};
    const h = ctx.h;
    const input = h("input", { type: "file", multiple: true, class: "dc-hide", tabindex: "-1", "aria-hidden": "true" });
    const list = h("ul", { class: "dc-ups" });
    const go = (files) => { files = Array.from(files || []); if (files.length) sendFiles(ctx, files, list, opts.jobId, opts.after, !!opts.team); input.value = ""; };
    input.addEventListener("change", () => go(input.files));
    const btn = h("button", { class: "dc-btn " + (opts.small ? "dc-ghost dc-sm" : "dc-main"), type: "button", onclick: () => input.click() },
      icon(ctx, "up"), opts.label || "Choose files");
    const zone = h("div", { class: "dc-zone" + (opts.small ? " dc-zone-sm" : "") },
      opts.small || (ctx.phone && ctx.phone()) ? null : h("p", { class: "dc-zhint", text: "Drop files here, or choose them." }),
      btn, input, list);
    ["dragenter", "dragover"].forEach((t) => zone.addEventListener(t, (e) => { e.preventDefault(); zone.classList.add("dc-over"); }));
    ["dragleave", "drop"].forEach((t) => zone.addEventListener(t, (e) => { e.preventDefault(); zone.classList.remove("dc-over"); }));
    zone.addEventListener("drop", (e) => go(e.dataTransfer && e.dataTransfer.files));
    return zone;
  }

  // ---------- the Documents page ----------
  function docTile(doc, ctx, reload) {
    const h = ctx.h;
    const open = () => reader(doc, ctx, { onOpened: () => { if (doc.waiting && doc.ask === "read") ctx.refresh && ctx.refresh(); }, onClose: reload });
    return h("article", { class: "dc-doc" + (doc.waiting ? " dc-waiting" : "") },
      h("button", { class: "dc-thumb", type: "button", "aria-label": "Read " + doc.title, onclick: open },
        doc.thumb ? h("img", { src: ctx.mediaUrl(doc.thumb), alt: "", loading: "lazy", decoding: "async" }) : icon(ctx, "doc")),
      h("div", { class: "dc-info" },
        h("span", { class: "dc-kind", text: (KIND[doc.kind] || "Document") + (doc.page_count ? ` · ${doc.page_count} page${doc.page_count === 1 ? "" : "s"}` : "") }),
        h("h3", { class: "dc-title", text: doc.title }),
        doc.note ? h("p", { class: "dc-note", text: doc.note }) : null,
        doc.waiting ? h("p", { class: "dc-due" + (doc.answer_by && new Date(doc.answer_by + "T23:59:59") < new Date() ? " dc-late" : ""),
          text: dueLine(ctx, doc) }) : null,
        h("p", { class: "dc-date", text: "Added " + day(doc.created_at) + (doc.file_size ? " · " + mb(doc.file_size) : "") }),
        h("div", { class: "dc-row" },
          h("button", { class: "dc-btn dc-main", type: "button", onclick: open }, "Read"),
          h("a", { class: "dc-btn dc-ghost", href: fileUrl(ctx, doc, true), download: doc.file_name || "document.pdf",
            onclick: () => { recordOpen(ctx, doc, "download").catch(() => {}); } },
            icon(ctx, "down"), "Download")),
        fullLink(ctx, doc) ? h("p", { class: "dc-fullrow" }, fullLink(ctx, doc)) : null));
  }

  async function renderClientPage(el, ctx) {
    const h = ctx.h;
    const list = h("div", { class: "dc-list" }, h("p", { class: "dc-wait", text: "Loading your documents..." }));
    const sent = h("ul", { class: "dc-sent" });
    const loadSent = async () => {
      try {
        const r = await call(ctx, "get_uploads", { p_token: ctx.token || null, p_client_code: ctx.code, p_job: null });
        sent.replaceChildren(...(r.uploads || []).slice(0, 12).map((u) => h("li", {},
          h("span", { class: "dc-fn", text: u.file_name }), h("span", { class: "dc-sz", text: [mb(u.size), u.name, day(u.sent_at)].filter(Boolean).join(" · ") }))));
        sentHead.hidden = !(r.uploads || []).length;
      } catch (e) {}
    };
    const sentHead = h("h3", { class: "dc-h3", text: "Sent so far", hidden: true });
    const load = async () => {
      try {
        const r = await call(ctx, "get_documents", { p_token: ctx.token || null, p_client_code: ctx.code });
        const docs = r.documents || [];
        list.replaceChildren(...(docs.length ? docs.map((d) => docTile(d, ctx, load))
          : [h("p", { class: "dc-empty", text: "Nothing here yet. When M7Alpha sends you a proposal, plan, guide or report, it shows here." })]));
        sheetsJoin(list, ctx, docs);
      } catch (e) {
        if (String(e.message) === "not_allowed") return locked(ctx, el);
        list.replaceChildren(h("p", { class: "dc-empty", text: "Your documents didn't load. Please refresh the page." }));
      }
    };
    el.replaceChildren(h("section", { class: "dc-page-wrap" },
      h("header", { class: "dc-head" },
        h("h2", { class: "dc-h2", text: "Documents" }),
        h("p", { class: "dc-lede", text: "Proposals, plans, guides and reports from M7Alpha. Tap one to read it here, or download it." })),
      list,
      h("section", { class: "dc-drop", "aria-label": "Send us files" },
        h("h2", { class: "dc-h2", text: "Send us files" }),
        h("p", { class: "dc-lede", text: "Your own photos, videos or news. They go straight to the M7Alpha team." }),
        dropZone(ctx, { after: loadSent }), sentHead, sent)));
    await Promise.all([load(), loadSent()]);
  }

  // what we see, signed in: every document, whether it is shown, its card, and who opened it first and when
  async function renderTeamPage(el, ctx) {
    const h = ctx.h;
    const list = h("div", { class: "dc-list" }, h("p", { class: "dc-wait", text: "Loading..." }));
    const ups = h("ul", { class: "dc-sent" });
    const clientName = (ctx.clients && ctx.clients.find && (ctx.clients.find((c) => c.code === ctx.code) || {}).name) || "The client";
    const act = async (btn, steps, msg) => {
      busy(btn, true);
      try { for (const [fn, args] of steps) await call(ctx, fn, args); ctx.toast(msg); await load(); ctx.refresh && ctx.refresh(); }
      catch (e) { busy(btn, false); ctx.toast("That didn't work: " + e.message); }
    };
    const teamDoc = (d) => {
      // [join-up C2] "Changes asked": their last answer since it was sent is a comment (Lee: not done; we see "changes asked")
      const chg = d.ask_client_at && !d.waiting && (lastSince(d, d.ask_client_at) || {}).decision === "comment";
      const state = d.hidden_at ? "Taken off their pages" : !d.shared_at && !d.waiting ? "Not shown to them yet" : d.waiting ? "A task on their Home page, waiting for them" : chg ? "Changes asked (they sent a comment)" : d.ask_client_at ? "Task done" : "On their Documents page";
      const shown = !!(d.shared_at && !d.hidden_at);
      const copyBtn = documentLinks(ctx, d);
      const date = h("input", { type: "date", class: "dc-date-in", "aria-label": "Answer by", value: d.answer_by_set || "" });
      // [join-up C2, Lee's point 3] the usual choice by type: proposals and plans ask for an answer, guides ask them to read
      // it, reports are just shown. The suggested button is the dark one; the others stay there.
      const DEF = { proposal: "answer", plan: "answer", guide: "read", report: "show" }[d.kind] || null;
      const KLOW = (KIND[d.kind] || "document").toLowerCase();
      const defLine = DEF ? h("p", { class: "dc-hint dc-defline", text: `Suggested for a ${KLOW}: ` + (DEF === "answer" ? "ask for an answer." : DEF === "read" ? "ask them to read it." : "just show it on their Documents page.") }) : null;
      const cls = (m) => "dc-btn " + (DEF ? (DEF === m ? "dc-main" : "dc-ghost") : "dc-main");
      // [join-up C2, Lee's point 4] two shapes: "They answer the document" or "It's a to-do with this document as the guide"
      const SHKEY = "shape:" + d.id;
      let shape = store.get(SHKEY, "answer") === "guide" ? "guide" : "answer";
      const rid = "dc-shape-" + d.id.replace(/[^a-z0-9-]/gi, "");
      const ansRow = h("div", { class: "dc-row dc-wrap dc-ansrow" });
      const todoRow = h("div", { class: "dc-todo" });
      const showShape = () => { ansRow.hidden = shape !== "answer"; todoRow.hidden = shape !== "guide"; };
      const radio = (v, label) => { const i = h("input", { type: "radio", name: rid, value: v, checked: shape === v });
        i.addEventListener("change", () => { if (i.checked) { shape = v; store.set(SHKEY, v); showShape(); } });
        return h("label", { class: "dc-shopt" }, i, h("span", { text: label })); };
      const shapes = h("div", { class: "dc-shapes", role: "radiogroup", "aria-label": "What kind of task" }, radio("answer", "They answer the document"), radio("guide", "It\u2019s a to-do with this document as the guide"));
      const todoT = h("input", { type: "text", class: "dc-tin dc-todoin", maxlength: "300", placeholder: "What should they do? For example: move your WhatsApp number", "aria-label": "What should they do?" });
      const todoDue = h("input", { type: "date", class: "dc-date-in", "aria-label": "Due date" });
      const who = h("select", { class: "dc-tin dc-whosel", "aria-label": "Who is it for?" }, h("option", { value: "", text: "Anyone at " + clientName }));
      try { if (window.M7Tasks && M7Tasks.docPeople) M7Tasks.docPeople(ctx).then((ps) => { (ps || []).forEach((p) => who.append(h("option", { value: p.id, text: p.name }))); if ((ps || []).length === 1) who.value = ps[0].id; }); } catch (e) {}
      const sendTodo = async (e) => {
        const btn = e.currentTarget, title = todoT.value.trim();
        if (!title) { todoT.focus(); ctx.toast("Write what they should do first."); return; }
        if (!window.M7Tasks || !M7Tasks.docAddTodo) { ctx.toast("Tasks aren't loaded on this page yet. Please try again."); return; }
        const ok = await ctx.confirm(`${clientName} will get a to-do: "${title}". This document is its guide` + (shown ? "" : ", and it will also show on their Documents page") + ". It is done when they tick it, not when they read the guide.", "Send the to-do");
        if (!ok) return;
        busy(btn, true);
        try {
          if (!shown) await call(ctx, "document_share", { p_id: d.id, p_on: true });
          const r = await M7Tasks.docAddTodo({ docId: d.id, title, due: todoDue.value || null, forWho: who.value || null }, ctx);
          ctx.toast(r && r.roleSaved ? "To-do sent, with this document as its guide." : "To-do sent. Until the database update (part 44) it may also tick itself when someone answers the document.");
          store.set(SHKEY, null); await load(); ctx.refresh && ctx.refresh();
        } catch (x) { busy(btn, false); ctx.toast("That didn't work: " + (x.message || x)); }
      };
      todoRow.append(h("div", { class: "dc-row dc-wrap" }, h("label", { class: "dc-lab dc-tl dc-grow" }, "What should they do?", todoT)),
        h("div", { class: "dc-row dc-wrap" }, h("label", { class: "dc-lab dc-tl" }, "Who is it for?", who), h("label", { class: "dc-lab dc-tl" }, "Due", todoDue),
          h("button", { class: "dc-btn dc-main", type: "button", onclick: sendTodo }, "Send the to-do")),
        h("p", { class: "dc-hint", text: "Done when they tick it, not when they read the guide." }));
      const ask = (mode) => async (e) => {
        const btn = e.currentTarget;
        // [A5, Lee 2 Dec 2026] a document sent for review is ONE task on the client's Home (its large review window opens from it)
        const ok = await ctx.confirm(`${clientName} will get this as a task on their Home page${mode === "answer" ? ", asking for an answer" : ", asking them to read it"}. It opens in the large review window.`, "Send to client as a task");
        if (!ok) return;
        act(btn, [["document_set_ask", { p_id: d.id, p_ask: mode }], ["ask_client", { p_kind: "document", p_id: d.id, p_answer_by: date.value || null }]], "Sent as a task on their Home page");
      };
      const opens = (d.opens || []).map((o) => h("li", {}, `${o.name || "Someone"}: first opened ${when(o.first_opened_at)}` + (o.open_count > 1 ? `, ${o.open_count} times` : "") + (o.downloaded_at ? ", downloaded" : "")));
      const answers = (d.answers || []).map((a) => h("li", {}, `${a.name}${a.shared ? " (shared link)" : ""}: ${a.choice ? a.choice + (a.box ? " · " + a.box : "") : a.decision === "approve" ? "Approved" : "Comment"}${a.comment ? " - " + a.comment : ""} (${when(a.created_at)})`));
      return h("article", { class: "dc-doc dc-team" },
        h("button", { class: "dc-thumb", type: "button", "aria-label": "Read " + d.title, onclick: () => reader(d, ctx) },
          d.thumb ? h("img", { src: ctx.mediaUrl(d.thumb), alt: "", loading: "lazy" }) : icon(ctx, "doc")),
        h("div", { class: "dc-info" },
          h("span", { class: "dc-kind", text: (KIND[d.kind] || "Document") + ` · ${d.page_count} page${d.page_count === 1 ? "" : "s"} · version ${d.version}` }),
          h("h3", { class: "dc-title", text: d.title }),
          d.note ? h("p", { class: "dc-note", text: d.note }) : null,
          h("p", { class: "dc-state", text: state + (d.ask_client_at ? ` (asked ${when(d.ask_client_at)}${d.answer_by_set ? ", answer by " + day(d.answer_by_set + "T12:00:00") : ""})` : "") }),
          opens.length ? h("ul", { class: "dc-opens", "aria-label": "Opened by" }, opens) : h("p", { class: "dc-date", text: d.shared_at ? "Not opened yet." : "" }),
          answers.length ? h("ul", { class: "dc-opens", "aria-label": "Answers" }, answers) : null,
          d.full ? h("p", { class: "dc-fullrow" }, fullLink(ctx, d)) : h("p", { class: "dc-date", text: "No full version. A session adds one with panel_docs_admin.py doc-full." }),
          d.full ? ((d.full_downloads || []).length
            ? h("ul", { class: "dc-opens", "aria-label": "Full version downloaded by" }, d.full_downloads.map((f) => h("li", {},
                `${f.name}: first downloaded the full version ${when(f.first_at)}` + (f.count > 1 ? `, ${f.count} times` : ""))))
            : h("p", { class: "dc-date", text: "Full version not downloaded yet." })) : null,
          h("p", { class: "dc-ournote", text: "Only M7Alpha sees who opened it and when." }),
          h("div", { class: "dc-row dc-wrap" },
            !d.shared_at || d.hidden_at
              ? h("button", { class: "dc-btn " + (DEF === "show" ? "dc-main" : "dc-ghost"), type: "button", onclick: async (e) => { const btn = e.currentTarget; if (await ctx.confirm(`${clientName} will see this on their Documents page.`, "Show it")) act(btn, [["document_share", { p_id: d.id, p_on: true }]], "Shown on their Documents page"); } }, "Show on their Documents page")
              : h("button", { class: "dc-btn dc-ghost", type: "button", onclick: (e) => act(e.currentTarget, [["document_share", { p_id: d.id, p_on: false }]], "Taken off their pages") }, "Take it off their pages"),
            d.waiting
              ? [h("button", { class: "dc-btn dc-ghost", type: "button", onclick: (e) => act(e.currentTarget, [["document_unask", { p_id: d.id }]], "Task taken back") }, "Take the task back"), copyBtn]
              : [copyBtn]),
          d.waiting ? null : (() => {         // [join-up C2] "Send to client as a task:", in two shapes
            ansRow.append(h("label", { class: "dc-lab" }, "Answer by ", date),
              h("button", { class: cls("read"), type: "button", onclick: ask("read") }, "Ask them to read it"),
              h("button", { class: cls("answer"), type: "button", onclick: ask("answer") }, "Ask for an answer"));
            showShape();
            return h("div", { class: "dc-send" }, h("span", { class: "dc-lab dc-sendlab", text: "Send to client as a task:" }), shapes, ansRow, todoRow, defLine);
          })(),
          taskBox(d, ctx, null, { noCopy: true })));        // the row above has its own Copy link
    };
    async function load() {
      try {
        const r = await call(ctx, "get_documents_team", { p_client_code: ctx.code });
        list.replaceChildren(...((r.documents || []).length ? r.documents.map(teamDoc)
          : [h("p", { class: "dc-empty", text: "No documents for this client yet. A session adds one with panel_docs_admin.py doc-add." })]));
        sheetsJoin(list, ctx, r.documents || []);
      } catch (e) { list.replaceChildren(h("p", { class: "dc-empty", text: "Documents didn't load: " + e.message })); }
      try {
        const u = await call(ctx, "get_uploads", { p_token: null, p_client_code: ctx.code, p_job: null });
        ups.replaceChildren(...((u.uploads || []).length ? u.uploads.map((x) => h("li", {}, h("span", { class: "dc-fn", text: x.file_name }),
          h("span", { class: "dc-sz", text: [mb(x.size), x.name + (x.shared ? " (shared link)" : ""), when(x.sent_at), x.status === "filed" ? "in Dropbox" : "waiting to go to Dropbox"].filter(Boolean).join(" · ") })))
          : [h("li", { class: "dc-empty", text: "Nothing sent in the last 60 days." })]));
      } catch (e) {}
    }
    el.replaceChildren(h("section", { class: "dc-page-wrap" },
      h("header", { class: "dc-head" }, h("h2", { class: "dc-h2", text: "Documents" }),
        h("p", { class: "dc-lede", text: "What this client can read here. Nothing shows to them until you press a button below." })),
      list,
      h("section", { class: "dc-drop" }, h("h2", { class: "dc-h2", text: "Files they sent us" }), ups)));
    await load();
  }

  // ---------- document cards on the Review page ----------
  async function loadCards(ctx) {
    if (!ctx.token && !ctx.code && !ctx.team) return [];   // shared link too (setup_27)
    try {
      const r = await ctx.rpc("get_document_cards", { p_token: ctx.token || null, p_client_code: ctx.code });
      return r && !r.error ? (r.cards || []) : [];
    } catch (e) { return []; }
  }

  // ---------- part 30 (24 Nov 2026): the walk-through card ----------
  // Kurt's document cards as a short run of slides in the studio's own look, ending with the question (PAGE_SPEC.md in
  // walkthroughs\). The words are shown exactly as stored. State (slide on screen, the picked answer, which comment box)
  // is kept by document id, so the deck can redraw the card at any time; drafts are kept on the device (m7r-dc:wt:<id>).
  const WT = new Map();
  const WT_ERR = { empty_box: "Please write what you'd like changed", empty: "Write a comment first", name: NAME_FIRST, no_pick: "Please pick an answer first." };
  const wtErr = (code) => WT_ERR[code] || "This couldn't be sent. Please try again.";
  const hasWalk = (doc) => !!(doc && doc.walkthrough && Array.isArray(doc.walkthrough.slides) && doc.walkthrough.slides.length);
  const wtDraft = (id) => Object.assign({ slides: {}, all: "", box: "" }, store.get("wt:" + id, {}));
  const wtSave = (id, d) => store.set("wt:" + id, d);
  const wtNoted = (d, total) => { const out = []; for (let k = 1; k <= total; k++) if (String(d.slides[k] || "").trim()) out.push(k); return out; };

  function renderWalk(card, doc, el, ctx) {
    const h = ctx.h, W = doc.walkthrough, slides = W.slides, total = slides.length, q = W.question && W.question.text ? W.question : null;
    const visitor = isVisitor(ctx);
    const st = WT.get(doc.id) || { n: 1, choice: null, all: false, open: false, err: "", sent: null };
    WT.set(doc.id, st);
    st.n = Math.min(Math.max(1, st.n || 1), total);
    el.classList.add("dc-cardhost");
    // [PART E5, 25 Nov 2026] a laptop shows the real pages (when the document has them); the slides are one click away
    // [PART F-docs, 25 Nov 2026] the document's own pages: page 1 is the overview, the next pages the detail (Lee: "merge
    // the full versions of the pdf with the new 1 pagers"). E5's stand-in (the full version's pages) is gone.
    const PG = (Array.isArray(doc.pages) ? doc.pages : []).filter((p) => p && p.path), lap = PG.length > 0 && matchMedia("(min-width: 901px)").matches && !ctx.phone();
    if (!st.view) st.view = "pages";
    // full screen opens on the page that is showing (the reader keeps its zoom, for the small print)
    const openPages = () => { const r = reader(Object.assign({}, doc, { pages: PG }), ctx, { noFoot: true });
      const pg = r && r.el && r.el.querySelector(`.dc-page[data-n="${st.p}"]`), bd = r && r.el && r.el.querySelector(".dc-rbody");
      if (pg && bd && st.p > 1) requestAnimationFrame(() => { bd.scrollTop += pg.getBoundingClientRect().top - bd.getBoundingClientRect().top - 12; }); };
    st.p = Math.min(Math.max(1, st.p || 1), Math.max(1, PG.length));
    const redraw = () => el.dispatchEvent(new CustomEvent("dc-redraw", { bubbles: true }));      // the page draws the card (and its toolbar) again
    const open = (e) => !el.classList.contains('r4c-docslot') && doc.ask!=='read' && e?.currentTarget ?
      fullView(doc,ctx,e.currentTarget,card,{mode:'slide',page:st.n}) : reader(doc, ctx, { noFoot: true });
    const tell = () => el.dispatchEvent(new CustomEvent("dc-slide", { bubbles: true, detail: { n: st.n, total, noted: wtNoted(wtDraft(doc.id), total), last: st.n === total, question: !!q } }));
    const go = (n) => { n = Math.min(Math.max(1, n), total); if (n === st.n) return; st.n = n; st.err = ""; draw(); tell(); };
    const point = (p) => (p && typeof p === "object" ? h("li", {}, h("b", { text: p.lead || "" }), " " + (p.text || "")) : h("li", { text: String(p) }));
    const mineLast = () => (doc.answers || []).filter((a) => a.mine).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0] || null;

    async function send(decision, btn) {
      const d = wtDraft(doc.id), slideC = {};
      Object.keys(d.slides).forEach((k) => { const t = String(d.slides[k] || "").trim(); if (t && +k >= 1 && +k <= total) slideC[k] = t; });
      const comment = String(d.all || "").trim();
      const ch = decision === "choice" ? (q.choices || []).find((c) => c.label === st.choice) : null;
      const fail = (code) => { st.err = wtErr(code); draw(); ctx.toast(st.err); };
      if (decision === "choice" && !ch) { st.n = total; return fail("no_pick"); }
      if (ch && ch.opens_box && !String(d.box || "").trim()) { st.n = total; st.err = WT_ERR.empty_box; draw(); ctx.toast(st.err); el.querySelector(".wt-box")?.focus(); return; }
      if (decision === "comment" && !comment && !Object.keys(slideC).length) { st.open = true; st.err = WT_ERR.empty; draw(); ctx.toast(st.err); el.querySelector(".wt-ta")?.focus(); return; }
      const link = await writeArgs(ctx, true);
      if (!link) { st.err = NAME_FIRST; draw(); ctx.toast(NAME_FIRST); return; }
      busy(btn, true);
      try {
        const args = Object.assign({ p_client_code: ctx.code, p_doc: doc.id, p_decision: decision, p_comment: comment || null,
          p_choice: ch ? ch.label : null, p_box: ch && ch.opens_box ? String(d.box).trim() : null,
          p_slide_comments: Object.keys(slideC).length ? slideC : null }, link);
        if (!("p_name" in args)) args.p_name = null;
        const r = await ctx.rpc("answer_walkthrough", args);
        if (!r || r.error) throw new Error((r && r.error) || "failed");
        st.sent = { decision, choice: ch ? ch.label : null, box: args.p_box, comment: comment || null, slides: args.p_slide_comments, at: new Date().toISOString() };
        st.err = ""; st.choice = null; st.open = false; st.all = false; st.n = total; st.ask = false;      // [PART F-docs] the bar goes back to Answer the question
        wtSave(doc.id, { slides: {}, all: "", box: "" });
        draw(); tell();
        ctx.toast("Sent to M7Alpha");
        setTimeout(() => { ctx.refresh && ctx.refresh(); }, 1600);
      } catch (e) { busy(btn, false); fail(String(e.message)); }
    }

    // [PART F-docs, 25 Nov 2026] one page at a time, "<" and ">" on the page's sides, page 1 (the overview) first. A page
    // taller than the screen scrolls inside the card's own frame (.pcwrap, the one scroll bar the card already has).
    function drawPages() {
      const d = wtDraft(doc.id), P = PG.length, prev = st.sent || mineLast();
      st.all = true;            // one comment for the whole document here (page comments would arrive labelled as slides)
      const what = (n) => P < 2 ? "" : n === 1 ? "the overview" : "more detail";
      const pageImg = (p, i) => panelPageImage(ctx, p, { class: "dc-cpage wtc-page", alt: `Page ${i + 1} of ${P}` + (what(i + 1) ? `, ${what(i + 1)}` : ""),
        width: p.w, height: p.h, "data-page": String(i + 1), hidden: i + 1 !== st.p, loading: i + 1 === st.p || i + 1 === st.p + 1 ? "eager" : "lazy", decoding: "async" });
      const imgs = PG.map(pageImg);
      const prevB = h("button", { type: "button", class: "wt-arrow wt-prev wtc-arrow", "aria-label": "Previous page", title: "Previous page", disabled: st.p <= 1, onclick: () => setPage(st.p - 1) }, "‹");
      const nextB = h("button", { type: "button", class: "wt-arrow wt-next wtc-arrow", "aria-label": "Next page", title: "Next page", disabled: st.p >= P, onclick: () => setPage(st.p + 1) }, "›");
      const frame = h("div", { class: "wtc-frame" }, ...imgs);
      const stage = h("div", { class: "wtc-stage" + (P < 2 ? " wtc-one" : ""), role: "group", "aria-roledescription": "carousel", "aria-label": "Pages of " + (card.title || doc.title || "the document") },
        frame, ...(P > 1 ? [prevB, nextB] : []));
      const count = h("p", { class: "wtc-count", "aria-live": "polite" });
      const countText = () => P < 2 ? "1 page" : `Page ${st.p} of ${P}: ${what(st.p)}`;
      count.textContent = countText();
      // the toolbar's page numbers and "Answer the question" press these hidden controls, as they do the slide dots
      const dots = h("div", { class: "wt-dots wtp-hidden" }, ...PG.map((_, k) => h("button", { type: "button", class: "wt-dot" + (k + 1 === st.p ? " on" : ""), "data-slide": String(k + 1), "aria-label": `Page ${k + 1}`, tabindex: "-1", onclick: () => setPage(k + 1) })));
      // "Answer the question" (toolbar): the question opens above the page, the choices go in the bar, the page stays
      const askB = h("button", { type: "button", class: "wtc-ask", tabindex: "-1", onclick: () => { st.ask = true; box.dataset.ask = "1"; tellPage();
        const qb = el.querySelector(".wt-q"); if (qb) { qb.hidden = false; const sc = el.closest(".pcwrap"); if (sc) sc.scrollTop = 0;
          qb.classList.remove("wtc-flash"); void qb.offsetWidth; qb.classList.add("wtc-flash"); requestAnimationFrame(() => box._wtcMid && box._wtcMid()); } } });      // the arrows move to the new middle
      const tellPage = () => el.dispatchEvent(new CustomEvent("dc-slide", { bubbles: true, detail: { n: st.p, total: P, noted: [], last: st.p === P, question: !!q } }));
      function setPage(n) {
        n = Math.min(Math.max(1, n), P); if (n === st.p) return;
        const back = n < st.p; st.p = n;
        imgs.forEach((im, k) => { const on = k + 1 === n; im.hidden = !on; if (on || k + 1 === n + 1 || k + 1 === n - 1) im.loading = "eager";
          if (on && !matchMedia("(prefers-reduced-motion: reduce)").matches) { im.classList.remove("wtc-in", "wtc-back"); void im.offsetWidth; im.classList.add("wtc-in"); if (back) im.classList.add("wtc-back"); } });
        prevB.disabled = n <= 1; nextB.disabled = n >= P; count.textContent = countText();
        box.dataset.n = String(n); dots.querySelectorAll(".wt-dot").forEach((b) => b.classList.toggle("on", +b.dataset.slide === n));
        const sc = el.closest(".pcwrap"); if (sc) sc.scrollTop = 0;      // a new page starts at its top
        requestAnimationFrame(() => box._wtcMid && box._wtcMid());
        tellPage();
      }
      // [F-docs round 2] no side column: the page takes the width of the piece area. Above it, one slim line (title · the
      // ask · which page), the note from M7Alpha under it, and only what the toolbar opens (the question, the comment box)
      // or what needs saying (an earlier answer, an error).
      const late = card.answer_by && new Date(card.answer_by + "T23:59:59") < new Date();
      const dot = () => h("span", { class: "wtc-sep", "aria-hidden": "true", text: "·" });
      const top = [h("p", { class: "wtc-line" }, h("b", { class: "wt-doc", text: card.title || doc.title || "" }),
        ...(doc.waiting ? [dot(), h("span", { class: "dc-due wt-due" + (late ? " dc-late" : ""), text: dueLine(ctx, doc) })] : []), dot(), count)];
      if (card.note) top.push(h("p", { class: "dc-note wt-note wtc-note" }, h("b", { text: "From M7Alpha: " }), card.note));
      if (prev && visitor) {
        const said = prev.choice ? `You chose: ${prev.choice}` : prev.decision === "approve" ? "You said: Approve" : "You sent a comment";
        top.push(h("div", { class: "wt-done wtc-done", role: "status" }, h("p", { class: "wt-said" }, icon(ctx, "ok"), " " + said,
          h("span", { class: "wt-when", text: " · " + when(prev.at || prev.created_at) + (q ? ". You can answer again; the newest answer counts." : "") })),
          ...[prev.box, prev.comment].filter((x) => x && String(x).trim()).map((w) => h("p", { class: "wt-words", text: w }))));
      }
      if (q) {
        const ch = (q.choices || []).find((c) => c.label === st.choice) || null, qbox = [h("p", { class: "wt-qlab", text: "The question" }), h("p", { class: "wt-qtext", text: q.text })];
        if (visitor) {
          qbox.push(h("div", { class: "wt-choices", role: "group", "aria-label": q.text }, ...(q.choices || []).map((c) => h("button", { type: "button", class: "wt-choice", "data-choice": c.label, "aria-pressed": String(c.label === st.choice),
            onclick: (e) => { if (!c.opens_box) { st.choice = c.label; st.err = ""; return send("choice", e.currentTarget); }
              st.choice = c.label === st.choice ? null : c.label; st.err = ""; draw(); tell(); if (st.choice) el.querySelector(".wt-box")?.focus(); } }, c.label))));
          if (ch && ch.opens_box) {
            const bx = h("textarea", { class: "dc-ta wt-box", rows: "3", maxlength: "2000", placeholder: q.box_hint || "What would you like changed?", "aria-label": q.box_hint || "What would you like changed?" });
            bx.value = d.box || ""; bx.addEventListener("input", () => { const dd = wtDraft(doc.id); dd.box = bx.value; wtSave(doc.id, dd); });
            qbox.push(bx, h("div", { class: "dc-row wt-sendrow" }, h("button", { type: "button", class: "dc-btn wt-send", onclick: (e) => send("choice", e.currentTarget) }, "Send")));
          }
        } else {
          qbox.push(h("ul", { class: "wt-points" }, ...(q.choices || []).map((c) => h("li", { text: c.label }))));
          const all = (doc.answers || []).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
          if (all.length) qbox.push(h("ul", { class: "dc-opens", "aria-label": "Answers" }, ...all.map((a) => h("li", {},
            `${a.name || "Someone"}${a.shared ? " (shared link)" : ""}: ${a.choice ? a.choice : a.decision === "approve" ? "Approved" : "Comment"}${a.box ? " - " + a.box : ""}${a.comment ? " - " + a.comment : ""} (${when(a.created_at)})`))));
        }
        // behind "Answer the question" (the team always sees it: it lists the answers)
        top.push(h("div", { class: "wt-q", hidden: !(st.ask || ctx.team || st.choice || st.err) }, ...qbox));
      }
      if (st.err) top.push(h("p", { class: "wt-err", role: "alert", text: st.err }));
      if (visitor) {
        top.push(h("div", { class: "dc-row wt-acts" },
          h("button", { type: "button", class: "dc-btn dc-ok", hidden: !!q, onclick: (e) => send("approve", e.currentTarget) }, icon(ctx, "ok"), "Approve"),
          h("button", { type: "button", class: "dc-btn dc-ghost wt-cmtbtn", "aria-expanded": String(!!st.open), onclick: () => { st.open = !st.open; draw(); if (st.open) { const sc = el.closest(".pcwrap"); if (sc) sc.scrollTop = 0; el.querySelector(".wt-ta")?.focus({ preventScroll: true }); } } }, st.open ? "Close comment" : "Comment")));
        const ta = h("textarea", { class: "dc-ta wt-ta", rows: "3", maxlength: "4000", placeholder: "Your comment on the document", "aria-label": "Comment on the document" });
        ta.value = d.all || ""; ta.addEventListener("input", () => { const dd = wtDraft(doc.id); dd.all = ta.value; wtSave(doc.id, dd); tell(); });
        top.push(h("div", { class: "wt-cmt", hidden: !st.open }, h("div", { class: "wt-cmthead" }, h("span", { class: "wt-cmtlab", text: "Comment on the document" })), ta,
          h("div", { class: "dc-row wt-cmtsend" }, h("button", { type: "button", class: "dc-btn dc-ghost wt-sendcmt", onclick: (e) => send("comment", e.currentTarget) }, "Send comment"))));
      }
      // the short slides repeat page 1 (the overview), so a laptop offers them only for a one-page document. [R2 fix, 25 Nov 2026]
      // the page view set one comment for the whole document (st.all); the slides go back to a comment for each slide
      if (P < 2) top.push(h("p", { class: "wtc-slides" }, h("button", { type: "button", class: "linkbtn wtp-switch", onclick: () => { st.view = "slides"; st.n = 1; st.all = false; redraw(); } }, `See the short version (${total} slide${total === 1 ? "" : "s"})`)));
      if (ctx.team) top.push(h("p", { class: "dc-ournote", text: (doc.opens || []).length ? (doc.opens || []).map((o) => `${o.name}: first opened ${when(o.first_opened_at)}`).join(" · ") : "Not opened yet (only we see this)." }));
      if (!el.classList.contains('r4c-docslot')) top.push(fullButton(doc,ctx,card,()=>({mode:'page',page:st.p})));
      top.push(taskBox(doc, ctx, card));        // [join-up C2]
      // the toolbar's Download presses this: the card's own file is the whole document now, so it is always "Download (PDF)"
      const dl = doc.file_path ? h("a", { class: "dc-full", href: fileUrl(ctx, doc, true), download: doc.file_name || "document.pdf", tabindex: "-1",
        onclick: () => { if (visitor) recordOpen(ctx, doc, "download").catch(() => {}); } }, "Download (PDF)") : null;
      const box = h("div", { class: "dc-card dc-wt dc-wtp dc-wtc", tabindex: "0", "data-wt": "1", "data-unit": "Pages", "data-n": String(st.p), "data-total": String(P), "data-question": q ? "1" : null,
        "data-ask": st.ask ? "1" : null, "aria-roledescription": "pages", "aria-label": (card.title || "Document") + ", pages" },
        h("div", { class: "wtc-top" }, ...top), stage, h("div", { class: "wtp-hidden" }, dots, askB, ...(dl ? [dl] : [])));
      box.addEventListener("keydown", (e) => {
        if (e.target.closest && e.target.closest("textarea, input")) return;
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault(); e.stopPropagation(); setPage(st.p + (e.key === "ArrowRight" ? 1 : -1));
      });
      // a swipe on a touch screen laptop
      let sx = null, sy = 0;
      frame.addEventListener("touchstart", (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
      frame.addEventListener("touchend", (e) => { if (sx == null) return; const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) setPage(st.p + (dx < 0 ? 1 : -1)); }, { passive: true });
      el.replaceChildren(box);
      // the arrows sit in the middle of what shows of the page, however far it is scrolled. The card is drawn before the
      // page puts it in its frame (.pcwrap), so the frame is looked up when the arrows are placed, not now.
      if (P > 1) {
        // the page's own middle when it fits, the frame's middle when it is taller. Measured from where the arrow really
        // is, so it holds whatever padding or centring sits around the card.
        let watched = null;
        const mid = () => { const im = imgs[st.p - 1], sc = el.closest(".pcwrap"); if (!im || !sc || !box.isConnected) return;
          if (watched !== sc) { watched = sc; if ("ResizeObserver" in window) new ResizeObserver(() => mid()).observe(sc);
            if (!sc._wtcL) { sc._wtcL = true; sc.addEventListener("scroll", () => { const b = sc.querySelector(".dc-wtc"); b && b._wtcMid && b._wtcMid(); }, { passive: true }); } }
          const pr = im.getBoundingClientRect(), sr = sc.getBoundingClientRect(), ar = nextB.getBoundingClientRect();
          if (!pr.height || !ar.height) return;
          const want = (Math.max(pr.top, sr.top) + Math.min(pr.bottom, sr.bottom)) / 2, cur = parseFloat(getComputedStyle(nextB).top) || 0;
          const top = Math.max(8, Math.round(cur + want - (ar.top + ar.height / 2)));
          if (Math.abs(top - cur) > 1) box.style.setProperty("--wtc-mid", top + "px"); };
        box._wtcMid = mid; requestAnimationFrame(() => { mid(); requestAnimationFrame(mid); }); setTimeout(mid, 400);
        imgs.forEach((im) => im.addEventListener("load", mid));
      }
    }

    function draw() {
      if (lap && st.view === "pages") return drawPages();
      const d = wtDraft(doc.id), s = slides[st.n - 1] || {}, last = st.n === total, noted = wtNoted(d, total);
      const figs = (s.figures || []).slice(0, 3), pts = (s.points || []).slice(0, 6);
      const slide = h("div", { class: "wt-slide" + (last && (q || st.sent || mineLast()) ? " wt-endslide" : ""), "aria-live": "polite", "aria-label": `Slide ${st.n} of ${total}` },
        ...(s.kicker ? [h("p", { class: "wt-kicker", text: s.kicker })] : []),
        h("h3", { class: "wt-title", text: s.title || "" }),
        ...(figs.length ? [h("div", { class: "wt-figs" + (figs.length === 1 ? " wt-one" : "") }, ...figs.map((f) => h("div", { class: "wt-fig" }, h("b", { text: f.value || "" }), h("span", { text: f.label || "" }))))] : []),
        ...(s.body ? [h("p", { class: "wt-body", text: s.body })] : []),
        ...(pts.length ? [h(s.numbered ? "ol" : "ul", { class: "wt-points" + (s.numbered ? " wt-num" : "") }, ...pts.map(point))] : []),
        ...(s.after ? [h("p", { class: "wt-after", text: s.after })] : []));
      // the end of the run: the question (or Looks good on a report), and what they chose last time
      const end = [];
      const prev = st.sent || mineLast();
      if (last && prev && visitor) {
        const said = prev.choice ? `You chose: ${prev.choice}` : prev.decision === "approve" ? "You said: Approve" : "You sent a comment";
        const words = [prev.box, prev.comment].filter((x) => x && String(x).trim());
        end.push(h("div", { class: "wt-done", role: "status" }, h("p", { class: "wt-said" }, icon(ctx, "ok"), " " + said),
          ...words.map((w) => h("p", { class: "wt-words", text: w })),
          h("p", { class: "wt-when", text: when(prev.at || prev.created_at) + (q ? " · You can answer again. The newest answer counts." : "") })));
      }
      if (last && q) {
        const ch = (q.choices || []).find((c) => c.label === st.choice) || null;
        const qbox = [h("p", { class: "wt-qtext", text: q.text })];
        if (visitor) {
          qbox.push(h("div", { class: "wt-choices", role: "group", "aria-label": q.text },
            ...(q.choices || []).map((c) => h("button", { type: "button", class: "wt-choice", "data-choice": c.label, "aria-pressed": String(c.label === st.choice),
              onclick: (e) => {
                // Lee, 24 Nov 2026: "do we really need four different answers?" A choice without a box sends at once (no
                // separate Send); a choice with a box opens it, and Send appears under it
                if (!c.opens_box) { st.choice = c.label; st.err = ""; return send("choice", e.currentTarget); }
                st.choice = c.label === st.choice ? null : c.label; st.err = ""; draw(); tell(); if (st.choice) el.querySelector(".wt-box")?.focus(); } }, c.label))));
          if (ch && ch.opens_box) {
            const box = h("textarea", { class: "dc-ta wt-box", rows: "3", maxlength: "2000", placeholder: q.box_hint || "What would you like changed?", "aria-label": q.box_hint || "What would you like changed?" });
            box.value = d.box || "";
            box.addEventListener("input", () => { const dd = wtDraft(doc.id); dd.box = box.value; wtSave(doc.id, dd); });
            qbox.push(box);
          }
          if (ch && ch.opens_box) qbox.push(h("div", { class: "dc-row wt-sendrow" }, h("button", { type: "button", class: "dc-btn wt-send", onclick: (e) => send("choice", e.currentTarget) }, "Send")));
        } else {
          qbox.push(h("ul", { class: "wt-points" }, ...(q.choices || []).map((c) => h("li", { text: c.label }))));
          const all = (doc.answers || []).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
          if (all.length) qbox.push(h("ul", { class: "dc-opens", "aria-label": "Answers" }, ...all.map((a) => h("li", {},
            `${a.name || "Someone"}${a.shared ? " (shared link)" : ""}: ${a.choice ? a.choice : a.decision === "approve" ? "Approved" : "Comment"}${a.box ? " - " + a.box : ""}${a.comment ? " - " + a.comment : ""} (${when(a.created_at)})`))));
        }
        end.push(h("div", { class: "wt-q" }, ...qbox));
      }
      const err = st.err ? [h("p", { class: "wt-err", role: "alert", text: st.err })] : [];
      // ‹ 2 of 7 › and one dot per slide (orange when it has an unsent comment); every control carries data-slide
      const nav = h("div", { class: "wt-nav" },
        h("button", { type: "button", class: "wt-arrow wt-prev", "data-slide": String(Math.max(1, st.n - 1)), "aria-label": "Previous slide", disabled: st.n === 1, onclick: () => go(st.n - 1) }, "‹"),
        h("div", { class: "wt-mid" }, h("span", { class: "wt-count", text: `${st.n} of ${total}` }),
          h("div", { class: "wt-dots" }, ...slides.map((_, k) => h("button", { type: "button", class: "wt-dot" + (k + 1 === st.n ? " on" : "") + (noted.includes(k + 1) ? " noted" : ""),
            "data-slide": String(k + 1), "aria-label": `Slide ${k + 1}` + (noted.includes(k + 1) ? " (has a comment)" : ""), "aria-current": k + 1 === st.n ? "true" : null, onclick: () => go(k + 1) })))),
        h("button", { type: "button", class: "wt-arrow wt-next", "data-slide": String(Math.min(total, st.n + 1)), "aria-label": "Next slide", disabled: st.n === total, onclick: () => go(st.n + 1) }, "›"));
      // Looks good (a report's last slide) and Comment
      const acts = visitor ? h("div", { class: "dc-row wt-acts" },
        h("button", { type: "button", class: "dc-btn dc-ok", hidden: !!(q || !last), onclick: (e) => send("approve", e.currentTarget) }, icon(ctx, "ok"), "Approve"),
        h("button", { type: "button", class: "dc-btn dc-ghost wt-cmtbtn", "aria-expanded": String(!!st.open), onclick: () => { st.open = !st.open; draw(); if (st.open) el.querySelector(".wt-ta")?.focus(); } }, st.open ? "Close comment" : "Comment")) : null;
      // the comment box: one per slide, or one for all slides
      let cmt = null;
      if (visitor) {
        const ta = h("textarea", { class: "dc-ta wt-ta", rows: "3", maxlength: "4000", placeholder: st.all ? "Your comment on the whole document" : `Your comment on slide ${st.n}`, "aria-label": st.all ? "Comment on all slides" : `Comment on slide ${st.n} of ${total}` });
        ta.value = (st.all ? d.all : d.slides[st.n]) || "";
        ta.addEventListener("input", () => {
          const dd = wtDraft(doc.id); if (st.all) dd.all = ta.value; else dd.slides[st.n] = ta.value; wtSave(doc.id, dd);
          const nn = wtNoted(dd, total);
          el.querySelectorAll(".wt-dot").forEach((b) => b.classList.toggle("noted", nn.includes(+b.dataset.slide)));
          tell();
        });
        cmt = h("div", { class: "wt-cmt", hidden: !st.open },
          h("div", { class: "wt-cmthead" }, h("span", { class: "wt-cmtlab", text: st.all ? "Comment on all slides" : `Comment on slide ${st.n} of ${total}` }),
            h("button", { type: "button", class: "wt-chip", "aria-pressed": String(!!st.all), title: st.all ? "Back to a comment for each slide" : "Write one comment for the whole document",
              onclick: () => { st.all = !st.all; draw(); el.querySelector(".wt-ta")?.focus(); } }, "All slides")),
          ta, h("div", { class: "dc-row wt-cmtsend" }, h("button", { type: "button", class: "dc-btn dc-ghost wt-sendcmt", onclick: (e) => send("comment", e.currentTarget) }, "Send comment")));
      }
      // [PART F-docs follow-up] the card's own file, always "Download (PDF)" (the full version link is no longer needed)
      const full = doc.file_path ? h("a", { class: "dc-full", href: fileUrl(ctx, doc, true), download: doc.file_name || "document.pdf",
        onclick: () => { if (visitor) recordOpen(ctx, doc, "download").catch(() => {}); } }, icon(ctx, "down"), "Download (PDF)") : fullLink(ctx, doc);
      const links = h("div", { class: "wt-links" },
        lap ? h("button", { type: "button", class: "wt-open wtp-hidden", tabindex: "-1", onclick: open }, "Open full screen")
          : h("button", { type: "button", class: "wt-open dc-main", onclick: open }, icon(ctx, "doc"), "Open the full document"),
        ...(full ? [full] : []),
        ...(lap ? [h("button", { type: "button", class: "linkbtn wtp-switch", onclick: () => { st.view = "pages"; redraw(); } }, `See the page${PG.length === 1 ? "" : "s"} (${PG.length})`)] : []));
      const head = h("div", { class: "wt-head" }, h("span", { class: "wt-doc", text: card.title || doc.title || "" }),
        ...(doc.waiting ? [h("span", { class: "dc-due wt-due" + (card.answer_by && new Date(card.answer_by + "T23:59:59") < new Date() ? " dc-late" : ""), text: dueLine(ctx, doc) })] : []));
      const box = h("div", { class: "dc-card dc-wt", tabindex: "0", "data-wt": "1", "data-n": String(st.n), "data-total": String(total), "data-question": q ? "1" : null,
        "aria-roledescription": "slides", "aria-label": (card.title || "Document") + ", slides" },
        head, ...(card.note ? [h("p", { class: "dc-note wt-note" }, h("b", { text: "From M7Alpha: " }), card.note)] : []),
        slide, ...end, ...err, nav, ...(acts ? [acts] : []), ...(cmt ? [cmt] : []), links,
        ...(ctx.team ? [h("p", { class: "dc-ournote", text: (doc.opens || []).length ? (doc.opens || []).map((o) => `${o.name}: first opened ${when(o.first_opened_at)}`).join(" · ") : "Not opened yet (only we see this)." })] : []),
        taskBox(doc, ctx, card));               // [join-up C2]
      // arrow keys when the card has focus (not while typing); a swipe left or right on a phone
      box.addEventListener("keydown", (e) => {
        if (e.target.closest && e.target.closest("textarea, input")) return;
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault(); e.stopPropagation(); go(st.n + (e.key === "ArrowRight" ? 1 : -1));
        el.querySelector(".dc-wt")?.focus({ preventScroll: true });
      });
      let sx = null, sy = 0;
      slide.addEventListener("touchstart", (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
      slide.addEventListener("touchend", (e) => {
        if (sx == null) return; const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) go(st.n + (dx < 0 ? 1 : -1));
      }, { passive: true });
      el.replaceChildren(box);
    }
    draw();
  }

  function renderCard(card, el, ctx) {
    const h = ctx.h;
    const doc = Object.assign({}, card.data || {}, { id: card.id, title: card.title, note: card.note, answer_by: card.answer_by, waiting: card.waiting });
    if (hasWalk(doc)) return renderWalk(card, doc, el, ctx);
    const open = () => reader(doc, ctx, { onOpened: () => { if (doc.ask === "read") ctx.refresh && ctx.refresh(); } });
    const pc = doc.page_count || (doc.pages || []).length;
    el.classList.add("dc-cardhost");
    // The document fills the card like a post's picture does (Lee, 24 Nov 2026: "leaving a lot of empty space instead of
    // filling the frame"): every page at full width, running down the card's own scrolling frame; the words and buttons
    // sit beside it on a laptop and under it on a phone. A tap on a page opens the full-screen reader.
    const pg = doc.pages || [];
    // [PART R2-plaindoc, 25 Nov 2026] a laptop: F-docs' page view (one page at a time, page 1 first), as on Zenco's cards
    if (pg.length && matchMedia("(min-width: 901px)").matches && !(ctx.phone && ctx.phone())) return renderPlainPages(card, doc, el, ctx, pg, open);
    el.replaceChildren(h("div", { class: "dc-card dc-card-full" },
      h("div", { class: "dc-cpages", role: "group", "aria-label": "Pages of " + card.title },
        ...(pg.length ? pg.map((p, i) => panelPageImage(ctx, p, { class: "dc-cpage", alt: `Page ${i + 1} of ${pg.length}`, width: p.w, height: p.h,
              loading: i < 2 ? "eager" : "lazy", decoding: "async", onclick: open }))
          : [h("button", { class: "dc-cthumb", type: "button", "aria-label": "Open " + card.title, onclick: open },
              doc.thumb ? h("img", { src: ctx.mediaUrl(doc.thumb), alt: "" }) : icon(ctx, "doc"))])),
      h("div", { class: "dc-cbody" },
        h("span", { class: "dc-kind", text: "Document · " + (KIND[doc.kind] || "Document") + (pc ? ` · ${pc} page${pc === 1 ? "" : "s"}` : "") }),
        h("h3", { class: "dc-title", text: card.title }),
        card.note ? h("p", { class: "dc-note" }, h("b", { text: "From M7Alpha: " }), card.note) : null,
        h("p", { class: "dc-due" + (card.answer_by && new Date(card.answer_by + "T23:59:59") < new Date() ? " dc-late" : ""),
          text: dueLine(ctx, doc) }),
        fullLink(ctx, doc) ? h("p", { class: "dc-fullrow" }, fullLink(ctx, doc)) : null,
        ctx.team ? h("p", { class: "dc-ournote", text: (doc.opens || []).length ? (doc.opens || []).map((o) => `${o.name}: first opened ${when(o.first_opened_at)}`).join(" · ") : "Not opened yet (only we see this)." }) : null,
        taskBox(doc, ctx, card),                // [join-up C2]
        h("div", { class: "dc-row" }, el.classList.contains('r4c-docslot') ? null :
          doc.ask==='read' ? h("button", {class:"dc-btn dc-main",type:"button",onclick:open},"Read") : fullButton(doc,ctx,card,{legacyMain:true})),
        doc.ask === "answer" && isVisitor(ctx) ? answerBox(doc, ctx, null, true) : (doc.ask === "read" && isVisitor(ctx) ? h("p", { class: "dc-hint", text: "This card goes once you've opened it." }) : null))));
  }

  // [PART R2-plaindoc, 25 Nov 2026] a plain document card on a laptop, in F-docs' page view (drawPages in renderWalk,
  // reused): the same classes, so the same look, arrows and scroll. The answer part (.dc-cbody: Approve, the comment box,
  // Send comment) is the plain card's own, kept above the page and shown by the toolbar's Comment, so the toolbar and
  // the plain card's sending work as before. The page on screen is kept by document id across redraws.
  const PV = new Map();
  function renderPlainPages(card, doc, el, ctx, PG, open) {
    const h = ctx.h, P = PG.length, visitor = isVisitor(ctx);
    const st = PV.get(doc.id) || { p: 1 }; PV.set(doc.id, st);
    st.p = Math.min(Math.max(1, st.p || 1), P);
    el.classList.add("dc-cardhost");
    const imgs = PG.map((p, i) => panelPageImage(ctx, p, { class: "dc-cpage wtc-page", alt: `Page ${i + 1} of ${P}`, width: p.w, height: p.h,
      "data-page": String(i + 1), hidden: i + 1 !== st.p, loading: i + 1 === st.p || i + 1 === st.p + 1 ? "eager" : "lazy", decoding: "async" }));
    const prevB = h("button", { type: "button", class: "wt-arrow wt-prev wtc-arrow", "aria-label": "Previous page", title: "Previous page", disabled: st.p <= 1, onclick: () => setPage(st.p - 1) }, "‹");
    const nextB = h("button", { type: "button", class: "wt-arrow wt-next wtc-arrow", "aria-label": "Next page", title: "Next page", disabled: st.p >= P, onclick: () => setPage(st.p + 1) }, "›");
    const frame = h("div", { class: "wtc-frame" }, ...imgs);
    const stage = h("div", { class: "wtc-stage" + (P < 2 ? " wtc-one" : ""), role: "group", "aria-roledescription": "carousel", "aria-label": "Pages of " + (card.title || doc.title || "the document") },
      frame, ...(P > 1 ? [prevB, nextB] : []));
    const countText = () => P < 2 ? "1 page" : `Page ${st.p} of ${P}`;
    const count = h("span", { class: "wtc-count", "aria-live": "polite", text: countText() });
    const dots = h("div", { class: "wt-dots wtp-hidden" }, ...PG.map((_, k) => h("button", { type: "button", class: "wt-dot" + (k + 1 === st.p ? " on" : ""), "data-slide": String(k + 1), "aria-label": `Page ${k + 1}`, tabindex: "-1", onclick: () => setPage(k + 1) })));
    const dl = doc.file_path ? h("a", { class: "dc-full", href: fileUrl(ctx, doc, true), download: doc.file_name || "document.pdf", tabindex: "-1",
      onclick: () => { if (visitor) recordOpen(ctx, doc, "download").catch(() => {}); } }, "Download (PDF)") : null;
    const late = card.answer_by && new Date(card.answer_by + "T23:59:59") < new Date();
    const dot = () => h("span", { class: "wtc-sep", "aria-hidden": "true", text: "·" });
    const top = [h("p", { class: "wtc-line" }, h("b", { class: "wt-doc", text: card.title || doc.title || "" }),
      ...(doc.waiting ? [dot(), h("span", { class: "dc-due wt-due" + (late ? " dc-late" : ""), text: dueLine(ctx, doc) })] : []), dot(), count)];
    if (card.note) top.push(h("p", { class: "dc-note wt-note wtc-note" }, h("b", { text: "From M7Alpha: " }), card.note));
    if (ctx.team) top.push(h("p", { class: "dc-ournote", text: (doc.opens || []).length ? (doc.opens || []).map((o) => `${o.name}: first opened ${when(o.first_opened_at)}`).join(" · ") : "Not opened yet (only we see this)." }));
    if (!el.classList.contains('r4c-docslot')) top.push(fullButton(doc,ctx,card,()=>({mode:'page',page:st.p})));
    top.push(taskBox(doc, ctx, card));          // [join-up C2] the task, inside the review window
    // the plain card's own answer part: hidden on a laptop until the toolbar's Comment opens its box (index.html's rules)
    const body = h("div", { class: "dc-cbody" },      // (the ask line is on the top line already: one .dc-due per card)
      h("div", { class: "dc-row" }, h("button", { class: "dc-btn dc-main wtp-hidden", type: "button", tabindex: "-1", onclick: open }, "Open full screen")),
      doc.ask === "answer" && visitor ? answerBox(doc, ctx, null, true) : (doc.ask === "read" && visitor ? h("p", { class: "dc-hint", text: "This card goes once you've opened it." }) : null));
    const box = h("div", { class: "dc-card dc-card-full dc-wt dc-wtc dc-wtp dc-plainpv", tabindex: "0", "data-n": String(st.p), "data-total": String(P),
      "aria-roledescription": "pages", "aria-label": (card.title || "Document") + ", pages" },
      h("div", { class: "wtc-top" }, ...top, body), stage, h("div", { class: "wtp-hidden" }, dots, ...(dl ? [dl] : [])));
    const tellPage = () => el.dispatchEvent(new CustomEvent("dc-slide", { bubbles: true, detail: { n: st.p, total: P, noted: [], last: st.p === P, question: false } }));
    function setPage(n) {
      n = Math.min(Math.max(1, n), P); if (n === st.p) return;
      const back = n < st.p; st.p = n;
      imgs.forEach((im, k) => { const on = k + 1 === n; im.hidden = !on; if (on || k + 1 === n + 1 || k + 1 === n - 1) im.loading = "eager";
        if (on && !matchMedia("(prefers-reduced-motion: reduce)").matches) { im.classList.remove("wtc-in", "wtc-back"); void im.offsetWidth; im.classList.add("wtc-in"); if (back) im.classList.add("wtc-back"); } });
      prevB.disabled = n <= 1; nextB.disabled = n >= P; count.textContent = countText();
      box.dataset.n = String(n); dots.querySelectorAll(".wt-dot").forEach((b) => b.classList.toggle("on", +b.dataset.slide === n));
      const sc = el.closest(".pcwrap"); if (sc) sc.scrollTop = 0;      // a new page starts at its top
      requestAnimationFrame(() => box._wtcMid && box._wtcMid());
      tellPage();
    }
    box.addEventListener("keydown", (e) => {
      if (e.target.closest && e.target.closest("textarea, input")) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); e.stopPropagation(); setPage(st.p + (e.key === "ArrowRight" ? 1 : -1));
    });
    let sx = null, sy = 0;
    frame.addEventListener("touchstart", (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
    frame.addEventListener("touchend", (e) => { if (sx == null) return; const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) setPage(st.p + (dx < 0 ? 1 : -1)); }, { passive: true });
    el.replaceChildren(box);
    // the arrows in the middle of what shows of the page (F-docs' own rule, copied)
    if (P > 1) {
      let watched = null;
      const mid = () => { const im = imgs[st.p - 1], sc = el.closest(".pcwrap"); if (!im || !sc || !box.isConnected) return;
        if (watched !== sc) { watched = sc; if ("ResizeObserver" in window) new ResizeObserver(() => mid()).observe(sc);
          if (!sc._wtcL) { sc._wtcL = true; sc.addEventListener("scroll", () => { const b = sc.querySelector(".dc-wtc"); b && b._wtcMid && b._wtcMid(); }, { passive: true }); } }
        const pr = im.getBoundingClientRect(), sr = sc.getBoundingClientRect(), ar = nextB.getBoundingClientRect();
        if (!pr.height || !ar.height) return;
        const want = (Math.max(pr.top, sr.top) + Math.min(pr.bottom, sr.bottom)) / 2, cur = parseFloat(getComputedStyle(nextB).top) || 0;
        const tp = Math.max(8, Math.round(cur + want - (ar.top + ar.height / 2)));
        if (Math.abs(tp - cur) > 1) box.style.setProperty("--wtc-mid", tp + "px"); };
      box._wtcMid = mid; requestAnimationFrame(() => { mid(); requestAnimationFrame(mid); }); setTimeout(mid, 400);
      imgs.forEach((im) => im.addEventListener("load", mid));
    }
  }

  // ---------- the attach button builder 1's task card asks for ----------
  function dropButton(ctx, opts) {
    opts = opts || {};
    // our side (setup_40): only with opts.team and a task, and only when the Tasks page asks for it
    if (ctx && ctx.team) return opts.team && opts.jobId ? dropZone(ctx, { small: !opts.big, jobId: opts.jobId, label: opts.label || "Attach files", after: opts.after, team: true }) : null;
    if (!ctx || !(ctx.token || ctx.code)) return null;    // personal or shared link (setup_27)
    return dropZone(ctx, { small: !opts.big, jobId: opts.jobId, label: opts.label || "Attach files", after: opts.after });
  }


  // A deliberately separate surface. This entry point receives no client code,
  // editor context, broad document list, personal identity or task permissions.

  // A full-screen presentation of an existing authorized Studio document.
  // Never send, approve, tick a task, issue a share, or write a local draft
  // merely because someone changed the view.
  const fullContext = Symbol('native document');
  const fullDrafts = new WeakMap();
  let activeFull = null;

  function visibleDocumentPage(body) {
    const rect = body.getBoundingClientRect();
    let best = 1, seen = 0;
    for (const image of body.querySelectorAll('.dc-page[data-n]')) {
      const area = image.getBoundingClientRect();
      const overlap = Math.min(rect.bottom,area.bottom) - Math.max(rect.top,area.top);
      if (overlap>seen) { seen=overlap; best=Number(image.dataset.n); }
    }
    return best;
  }
  function fullButton(doc, ctx, card=null, options={}) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'dc-btn dc-ghost dc-full-trigger';
    if (options?.legacyMain) button.classList.add('dc-main');
    button.setAttribute('aria-haspopup','dialog');
    button.setAttribute('aria-label','Full screen');
    button.title = 'Full screen';
    const mark = document.createElement('span');
    mark.className = 'dc-expand-mark'; mark.setAttribute('aria-hidden','true');
    const words = document.createElement('span');
    words.className = 'dc-lbl'; words.textContent = 'Full screen';
    button.append(mark,words);
    button.onclick = event => {
      event.preventDefault(); event.stopPropagation();
      fullView(doc,ctx,button,card,typeof options==='function'?options():options);
    };
    return button;
  }
  function fullStamp(d) {
    return JSON.stringify([d.id,d.version,d.file_path,d.full?.file_path,d.pages?.map(p=>p?.path),
      d.walkthrough?.slides,d.walkthrough?.question,d.title,d.note,d.note_ask,d.ask,d.ask_client_at,d.answer_by]);
  }
  function staffContext(ctx) {
    return !!ctx.team || (typeof TEAM !== 'undefined' && !!(TEAM.on || TEAM.client));
  }
  async function fullView(doc, ctx, anchor, card=null, options={}) {
    if (!doc?.id || !Number.isInteger(doc.version) || doc.version<1 || !ctx?.code ||
        typeof ctx.rpc!=='function' || typeof ctx.mediaUrl!=='function' || !anchor?.isConnected ||
        (card && (card.id!==doc.id || (card.kind && card.kind!=='document') ||
          (card.data?.id && card.data.id!==doc.id) || (card.data?.version && card.data.version!==doc.version)))) {
      ctx?.toast?.('Reopen this document to check the current version.'); return null;
    }
    if (activeFull) activeFull.close();
    const id=doc.id, version=doc.version, code=ctx.code, team=!!ctx.team, staff=staffContext(ctx);
    const personal=ctx.token || null, actor=ctx.person?.id || ctx.name || null;
    const host=anchor.closest('.r4c-card,.r4c-side,.dc-reader,.dc-cardhost,.panelslot,.dc-doc') || anchor;
    const focusBack=anchor.closest('[hidden],.wtp-hidden,.s-body.pcard.bar:not(.cmtopen) .dc-cbody') ? document.activeElement : anchor;
    const dialog=document.createElement('dialog');
    if (typeof dialog.showModal!=='function') {
      ctx.toast?.('This browser cannot open full screen. Keep reading in the review.'); return null;
    }
    dialog.className='dc-reader dc-full-dialog';
    dialog.setAttribute('aria-label','Full screen · '+(doc.title||'Document'));
    const exit=document.createElement('button');
    exit.type='button'; exit.className='dcs-exit'; exit.textContent='×'; exit.title='Exit full screen';
    exit.setAttribute('aria-label',exit.title);
    const status=document.createElement('p');
    status.setAttribute('role','status'); status.textContent='Checking this document…';
    const wait=document.createElement('div');
    wait.className='dc-full-wait';wait.append(exit,status);
    const root=document.createElement('div');
    dialog.append(wait,root);
    const same = () => ctx.code===code && !!ctx.team===team && staffContext(ctx)===staff &&
      (ctx.token||null)===personal && (ctx.person?.id || ctx.name || null)===actor && anchor.isConnected && host.isConnected && doc.id===id &&
      doc.version===version && (!card || (card.id===id && (!card.data?.version || card.data.version===version)));
    let readerHandle, closed=false, observer, signature='', targetAfter=null;
    const alive=()=>!closed && dialog.isConnected && same();
    async function read() {
      if (!alive()) return null;
      const response=await ctx.rpc(team?'get_documents_team':'get_documents',
        team?{p_client_code:code}:{p_token:personal,p_client_code:code});
      if (!alive() || response?.error || !Array.isArray(response?.documents)) return null;
      const docs=response.documents.filter(d=>d?.id===id);
      if (docs.length!==1) return null;
      const item=docs[0];
      if (item.version!==version || (!team && item.hidden_at) ||
          (doc.client_id && item.client_id && item.client_id!==doc.client_id) ||
          (doc.file_path && item.file_path!==doc.file_path)) return null;
      return item;
    }
    const field=()=>host.matches('.r4c-side,.r4c-card,.r4c-docslot') ? null :
      host.querySelector('.dc-answer textarea.dc-ta, .wt-cmt textarea.wt-ta');
    const canDraft=item=>!staff && isVisitor(ctx) && item?.waiting===true && item.ask==='answer' &&
      doc.waiting!==false && (typeof options.onReview==='function' || !!field());
    function transfer(payload) {
      const lines=[payload.choice?'Preference · '+payload.choice:'',payload.box,payload.comment];
      for (const [prefix,values] of [['Page',payload.pages],['Slide',payload.slides]]) {
        for (const [number,value] of Object.entries(values)) lines.push(prefix+' '+number+' · '+value);
      }
      const note=lines.filter(Boolean).join('\n');
      let input=field();
      if (!input || input.disabled || input.readOnly || !note) return false;
      const joined=[input.value,note].filter(Boolean).join('\n\n');
      if (input.maxLength>0 && joined.length>input.maxLength) {
        native.problem='The existing review already contains notes. Shorten this draft to fit alongside them.';
        return false;
      }
      // Only expand the native comment editor. No answer button is activated.
      if (input.closest('.wt-cmt[hidden]')) {
        const reveal=host.querySelector('button.wt-cmtbtn[aria-expanded="false"]');
        if (!reveal) return false;
        reveal.click(); input=field();
      }
      if (!input || !input.isConnected || input.closest('[hidden]')) return false;
      // Older Studio cards keep the plain-page editor behind their Comment toggle.
      const folded=input.closest('.dc-cbody')?.closest('.s-body.pcard.bar:not(.cmtopen)');
      if (folded) {
        const toggle=folded.closest('.s-card')?.querySelector('.toolstrip button.tsb[title="Comment: write to M7Alpha"][aria-pressed="false"]');
        if (toggle) toggle.click();
        else folded.classList.add('cmtopen');
      }
      if (!input.isConnected || input.disabled || input.readOnly) return false;
      input.value=joined; input.dispatchEvent(new Event('input',{bubbles:true}));
      targetAfter=input;
      // Expanding a comment can replace the original button in this same event.
      // Restore focus to the new field before the observer sees the detached button.
      close(true);
      return true;
    }
    const native={
      dialog,exit,mode:options.mode==='slide'?'slide':'page',
      page:Number.isInteger(options.page)&&options.page>0?options.page:1,
      download(event,full) {
        if (!alive()) { event.preventDefault(); return; }
        if (!staff && isVisitor(ctx)) recordOpen(ctx,doc,full?'full_download':'download').catch(()=>{});
      },
      async handoff(payload) {
        native.problem='';
        const fresh=await read();
        if (!alive() || !canDraft(fresh) || fullStamp(fresh)!==signature) {
          native.problem='The review or document has changed. Close full screen to check the latest version.';
          return false;
        }
        return typeof options.onReview==='function' ? (await options.onReview(payload))===true : transfer(payload);
      },
      finish() { close(true); }
    };
    function close(handed=false) {
      if (closed) return;
      closed=true;
      observer?.disconnect();
      if (handed===true) fullDrafts.delete(host);
      else if (native.capture && same()) {
        const draft=native.capture();
        if (draft.choice || draft.notes.length || draft.boxes.length)
          fullDrafts.set(host,{id,version,code,actor,personal,signature,draft});
        else fullDrafts.delete(host);
      }
      readerHandle?.destroy();
      window.removeEventListener('keydown',captureEscape,true);
      window.removeEventListener('hashchange',leave);
      window.removeEventListener('popstate',leave);
      window.removeEventListener('pagehide',leave);
      if (dialog.open) dialog.close();
      dialog.remove();
      if (activeFull?.el===dialog) activeFull=null;
      const focus=handed===true ? targetAfter : focusBack;
      if (focus?.isConnected) focus.focus({preventScroll:true});
    }
    function leave(){ close(); }
    function captureEscape(e) {
      if (!closed && e.key==='Escape') {
        e.preventDefault();e.stopImmediatePropagation();close();
      }
    }
    exit.onclick=leave;
    dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
    dialog.addEventListener('close',leave);
    window.addEventListener('keydown',captureEscape,true);
    window.addEventListener('hashchange',leave);
    window.addEventListener('popstate',leave);
    window.addEventListener('pagehide',leave);
    dialog.addEventListener('keydown',e=>e.stopPropagation());
    document.body.append(dialog);
    activeFull={close:leave,el:dialog};
    try {
      dialog.showModal(); exit.focus({preventScroll:true});
      if (window.MutationObserver) {
        observer=new MutationObserver(()=>{if(!same()) close()});
        observer.observe(document.body,{subtree:true,childList:true});
      }
      const fresh=await read();
      if (!alive()) { close(); return null; }
      if (!fresh) { status.textContent='This version is unavailable. Reopen the document to check for changes.'; return activeFull; }
      signature=fullStamp(fresh);
      native.doc={...fresh,can_answer:canDraft(fresh)};
      const saved=fullDrafts.get(host);
      if (saved && saved.id===id && saved.version===version && saved.code===code && saved.actor===actor && saved.personal===personal && saved.signature===signature) native.draft=saved.draft;
      readerHandle=await openShare(root,{[fullContext]:native,mediaUrl:path=>ctx.mediaUrl(path)});
      if (!alive()) { readerHandle?.destroy();close(); return null; }
      if (readerHandle) wait.remove();
      else { root.remove(); wait.prepend(exit); status.textContent='No readable pages are available for this version.'; }
      exit.focus({preventScroll:true});
      return activeFull;
    } catch {
      if (!dialog.open || !alive()) { close(); return null; }
      root.remove();wait.prepend(exit);exit.focus({preventScroll:true});
      status.textContent='This document could not be checked. Return to the review and try again.';
      return activeFull;
    }
  }

  let closeShare;
  async function openShare(root, ctx) {
    if (!root || root.nodeType !== 1) return;
    if (closeShare) closeShare();
    const native = ctx?.[fullContext];
    const token = native ? null : ctx?.token ?? /^#doc=([0-9a-f]{64})$/.exec(location.hash)?.[1];
    let disposed = false;
    const cleanups = [];
    const current = () => !disposed && root.isConnected;
    const on = (target, kind, fn) => {
      if (!target?.addEventListener) return;
      target.addEventListener(kind, fn);
      cleanups.push(() => target.removeEventListener(kind, fn));
    };
    function dispose() {
      disposed = true;
      for (const fn of cleanups.splice(0)) fn();
      root.replaceChildren();
      root.classList.remove('dc-share');
      if (closeShare === dispose) closeShare = null;
    }
    closeShare = dispose;
    const el = (tag, cls, ...children) => {
      const node = document.createElement(tag);
      if (cls) node.className = 'dcs-' + cls;
      for (const child of children.flat()) if (child != null && child !== false) node.append(child);
      return node;
    };
    const btn = (label, cls, fn, description) => {
      const node = el('button', cls, label);
      node.type = 'button'; node.onclick = fn;
      if (description) { node.title = description; node.setAttribute('aria-label', description); }
      return node;
    };
    const text = value => typeof value === 'string' ? value : '';
    const words = value => text(value).trim();
    const status = (title, detail, retry) => {
      const block = el('section', 'message', el('span','brand','Studio by M7Alpha'),el('h1','',title),
        detail ? el('p','',detail) : null, retry ? btn('Try again','primary',() => openShare(root,ctx)) : null);
      block.setAttribute('role','status');
      root.replaceChildren(block);
    };
    const unavailable = () => status('This document is unavailable', 'Ask M7Alpha for a current link.');
    const reload = () => openShare(root,{...ctx,token:/^#doc=([0-9a-f]{64})$/.exec(location.hash)?.[1] || ''});
    root.classList.add('dc-share');
    if (!native) {
      on(window, 'hashchange', reload);
      on(window, 'pageshow', event => { if (event.persisted) reload(); });
    }
    if (!native && (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || typeof ctx?.rpc !== 'function')) {
      unavailable(); return;
    }
    status('Opening document…');
    let result;
    if (native) result = {ok:true, document:native.doc};
    else try { result = await ctx.rpc('get_document_link',{p_token:token}); } catch {}
    if (!current()) return;
    if (!result?.ok || result.error || !result.document) {
      if (!result || result.error === 'unavailable') status('Could not open the document', 'Check your connection and try again.', true);
      else unavailable();
      return;
    }
    const doc = result.document;
    if (!doc.id || !Number.isInteger(doc.version) || doc.version < 1 || (doc.hidden_at && !native)) { unavailable(); return; }
    // Accept only the document store's relative paths and the bootstrap's HTTPS resolver.
    function media(path, download) {
      if (typeof path !== 'string' || !/^docs\//.test(path) || /[\\?#:%\x00-\x1f]/.test(path) ||
          path.split('/').some(part => !part || part === '.' || part === '..')) return null;
      try {
        const resolved = ctx.mediaUrl(path);
        if (typeof resolved !== 'string' || !resolved) return null;
        const url = new URL(resolved, location.href);
        if (url.protocol !== 'https:' || url.username || url.password || url.hash) return null;
        if (download) url.searchParams.set('download',download);
        return url.href;
      } catch { return null; }
    }
    const pages = Array.isArray(doc.pages) ? doc.pages : [];
    const slides = Array.isArray(doc.walkthrough?.slides) ? doc.walkthrough.slides : [];
    const question = doc.walkthrough?.question;
    const choices = words(question?.text) && Array.isArray(question.choices) ?
      question.choices.filter(c => words(c?.label)) : [];
    const title = words(doc.title) || 'Document';
    const isWritable = doc.can_answer === true;
    const narrow = window.matchMedia?.('(max-width: 899px)');
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const compact = () => narrow?.matches ?? (window.innerWidth < 900);
    const pageMode = () => mode === 'page';
    const count = () => pageMode() ? pages.length : slides.length;
    const positions = {page:0,slide:0};
    let mode = pages.length ? 'page' : 'slide';
    if (native) {
      if (native.mode === 'slide' && slides.length) mode = 'slide';
      positions[mode] = Math.min(Math.max(0, native.page-1),Math.max(0,count()-1));
    }
    let zoom = 1, imageButton, image, touch, responseOpen = false;
    const brand = el('span','brand','Studio by M7Alpha');
    const heading = el('h1','title',title);
    heading.title = title;
    const downloads = el('div','files');
    function file(path, name, full) {
      const filename = words(name) || 'document.pdf';
      const url = media(path,filename);
      if (!url || !/\.(?:pdf|jpg|jpeg|png|webp)$/i.test(path)) return;
      const link = el('a','download',full ? 'Full PDF' : 'Download');
      link.href = url; link.download = filename; link.referrerPolicy = 'no-referrer';
      link.rel = 'noopener noreferrer'; link.target = '_blank';
      link.setAttribute('aria-label',full ? 'Download the full PDF' : 'Download the original document');
      if (native) link.addEventListener('click',e=>native.download(e,full));
      downloads.append(link);
    }
    file(doc.file_path,doc.file_name,false);
    file(doc.full?.file_path || doc.full_file_path,doc.full?.file_name || doc.full_file_name,true);
    if (!count() && !downloads.childElementCount) { unavailable(); return; }
    const header = el('header','header',el('div','heading',brand,heading),downloads);
    if (native) header.prepend(native.exit);
    const work = el('div','work');
    const book = el('section','book');
    book.setAttribute('aria-label','Document viewer');
    const view = el('div','viewport');
    view.tabIndex = 0;
    view.setAttribute('role','region');
    const full = btn('Pages','mode',() => switchMode('page'));
    const summary = btn('Highlights','mode',() => switchMode('slide'));
    const modes = el('div','modes',full,summary);
    modes.hidden = !pages.length || !slides.length;
    const minus = btn('−','icon',() => setZoom(zoom - .5),'Zoom out');
    const scale = btn('Fit','scale',() => setZoom(1),'Fit page');
    const plus = btn('+','icon',() => setZoom(zoom + .5),'Zoom in');
    const zoomBox = el('div','zoom',minus,scale,plus);
    const pause = btn('Ⅱ','icon',togglePause,'Pause motion');
    const replay = btn('↻','icon',() => { paused = false; play(true); },'Replay motion');
    const motion = el('div','motion',pause,replay);
    const tools = el('div','tools',modes,zoomBox,motion);
    const prev = btn('←','arrow',() => go(positions[mode]-1),'Previous page');
    const next = btn('→','arrow',() => go(positions[mode]+1),'Next page');
    const pageList = el('select','position');
    pageList.setAttribute('aria-label','Go to page');
    pageList.onchange = () => go(Number(pageList.value));
    const pageNow = el('span','visually-hidden');
    pageNow.setAttribute('aria-live','polite');
    const reply = btn('Respond','primary',() => toggleResponse(true));
    const navigation = el('nav','nav',el('div','pager',prev,pageList,next,pageNow),reply);
    navigation.setAttribute('aria-label','Document controls');
    const trail = el('div','progress');
    const track = el('span','route',trail);
    track.setAttribute('aria-hidden','true');
    const pane = el('aside','feedback');
    const back = btn('← Back to document','back',() => toggleResponse(false));
    pane.setAttribute('aria-label','Document response');
    pane.append(back);
    if (words(doc.note)) pane.append(el('p','intro',doc.note));
    if (words(doc.note_ask) && words(doc.note_ask)!==words(doc.note)) pane.append(el('p','intro',doc.note_ask));
    if (doc.waiting && /^\d{4}-\d\d-\d\d$/.test(doc.answer_by || '')) pane.append(el('p','by',
      (doc.ask==='read'?'Please read by ':'Please reply by ') + new Date(doc.answer_by+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})));
    const hasPanel = isWritable || pane.childElementCount>1 || choices.length > 0;
    const drafts = new Map(), boxDrafts = new Map();
    const form = el('section','respond');
    const responseTitle = el('h2','subtitle',isWritable ? 'Your response' : 'About this document');
    responseTitle.tabIndex = -1;
    const message = el('span','notice');
    message.setAttribute('role','status');
    const scope = el('select','scope');
    scope.setAttribute('aria-label','Comment on');
    const comment = el('textarea','comment');
    comment.rows = 3; comment.maxLength = 4000;
    comment.setAttribute('aria-label','Your comment');
    const amount = el('span','amount');
    const name = el('input','name');
    name.type = 'text'; name.autocomplete = 'name'; name.maxLength = 80;
    const box = el('textarea','box');
    box.rows = 3; box.maxLength = 2000;
    const detail = el('label','field',el('span','box-label'),box);
    detail.hidden = true;
    const send = btn('Send comment','primary',submit);
    const inputs = [];
    let choice = null, pending = null, busySending = false, delivered = false;
    const clear = btn('Clear selection','clear',() => selectChoice(null));
    const noteKey = () => mode + ':' + (positions[mode]+1);
    const unit = type => type === 'page' ? 'Page' : 'Slide';
    const noteName = key => key === 'document' ? 'Whole document' : unit(key.split(':')[0])+' '+key.split(':')[1];
    function option(control, value, label) {
      const item = el('option','',label);
      item.value = value; control.append(item);
    }
    function selectChoice(nextChoice) {
      if (pending || delivered) return;
      choice = nextChoice;
      for (const [i,radio] of inputs.entries()) radio.checked = choices[i] === choice;
      clear.hidden = !choice;
      detail.hidden = choice?.opens_box !== true;
      detail.firstChild.textContent = words(choice?.box_hint) || words(question?.box_hint) || 'Tell us more';
      box.value = boxDrafts.get(choice) || '';
      send.textContent = native ? 'Continue in review' : choice ? 'Send response' : 'Send comment';
      message.textContent = '';
    }
    function selectNote(key) {
      scope.value = key;
      comment.maxLength = key==='document' ? 4000 : 2000;
      comment.value = drafts.get(key) || '';
      comment.placeholder = key === 'document' ? 'Your comment on the document' : 'Your comment on ' + noteName(key).toLowerCase();
    }
    function recordDraft() {
      if (pending || delivered) return;
      if (comment.value) drafts.set(scope.value,comment.value); else drafts.delete(scope.value);
      let notes = 0;
      for (const item of scope.options) {
        const has = !!words(drafts.get(item.value));
        if (has) notes++;
        item.textContent = noteName(item.value) + (has ? ' · draft' : '');
      }
      amount.textContent = notes ? notes + (notes===1?' comment ready':' comments ready') : '';
      message.textContent = '';
    }
    function buildResponse() {
      form.append(responseTitle);
      if (!isWritable) {
        if (choices.length) form.append(el('p','question',question.text),el('ul','choices',choices.map(c => el('li','',c.label))));
        form.append(el('p','intro',native ? 'Reading view' : 'This link is for reading only.'));
        return;
      }
      if (choices.length) {
        const field = el('fieldset','choice-set',el('legend','question',question.text));
        for (const c of choices) {
          const radio = el('input','radio');
          radio.type = 'radio'; radio.name = 'dcs-answer'; radio.value = c.label;
          radio.onchange = () => { if (radio.checked) selectChoice(c); };
          field.append(el('label','option',radio,el('span','',c.label)));
          inputs.push(radio);
        }
        clear.hidden = true;
        field.append(clear,detail); form.append(field);
      }
      option(scope,'document','Whole document');
      pages.forEach((p,i) => option(scope,'page:'+(i+1),'Page '+(i+1)));
      slides.forEach((s,i) => option(scope,'slide:'+(i+1),'Slide '+(i+1)));
      scope.onchange = () => selectNote(scope.value);
      selectNote('document');
      box.oninput = () => { if (choice && !pending) boxDrafts.set(choice,box.value); };
      comment.oninput = recordDraft;
      form.append(el('label','field','Comment on',scope),comment,amount,
        native ? el('p','draft-info','Continue to review your draft. Nothing is sent or approved here.') :
          el('label','field','Your name',name),send,message);
      if (native) {
        const previous = native.draft;
        responseTitle.textContent = 'Draft a response';
        for (const [k,v] of previous?.notes || []) drafts.set(k,v);
        for (const [key,v] of previous?.boxes || []) {
          const opt = choices.find(c => c.label===key);
          if (opt) boxDrafts.set(opt,v);
        }
        selectChoice(choices.find(c => c.label===previous?.choice) || null);
        selectNote(previous?.scope || 'document');
        recordDraft();
        native.capture = () => ({notes:[...drafts],scope:scope.value,choice:choice?.label,
          boxes:[...boxDrafts].map(([c,v])=>[c.label,v])});
      }
    }
    function errorAt(field, description) {
      message.textContent = description;
      field?.focus();
    }
    function answerPayload() {
      const by = words(name.value);
      if (!native && (!by || by.length > 80)) return errorAt(name,'Enter your name before sending.');
      const extra = choice?.opens_box === true ? words(box.value) : '';
      if (choice?.opens_box === true && !extra) return errorAt(box,'Add the details for this choice.');
      const documentNote = words(drafts.get('document'));
      const pageNotes = {}, slideNotes = {}, lines = documentNote ? [documentNote] : [];
      for (const [key,value] of drafts) {
        const part = words(value);
        if (!part || key === 'document') continue;
        const [type,n] = key.split(':');
        if (Array.from(part).length > 2000) {
          selectNote(key);
          return errorAt(comment,'Shorten this comment to 2,000 characters.');
        }
        (type==='page' ? pageNotes : slideNotes)[n] = part;
        lines.push(noteName(key)+': '+part);
      }
      if (!choice && !lines.length) return errorAt(comment,choices.length ? 'Choose an option or write a comment.' : 'Write a comment before sending.');
      if (Array.from(lines.join('\n')).length > 4000) return errorAt(comment,'Shorten your comments to 4,000 characters in total, including the page labels.');
      if (native) return {page:positions[mode]+1,mode,choice:choice?.label || '',box:extra,
        comment:documentNote,pages:pageNotes,slides:slideNotes};
      if (!window.crypto?.randomUUID) return errorAt(send,'Open this link in a current browser to send a response.');
      return {p_token:token,p_name:by,p_decision:choice?'choice':'comment',p_comment:documentNote || null,
        p_choice:choice?.label || null,p_box:extra || null,p_slide_comments:slideNotes,p_page_comments:pageNotes,
        p_request_id:window.crypto.randomUUID()};
    }
    function enableFields(enabled) {
      for (const input of [...inputs,clear,box,scope,comment,name]) input.disabled = !enabled;
    }
    function showResult(payload) {
      delivered = true;
      const heading = el('h2','subtitle','Response sent');
      heading.tabIndex = -1;
      const details = el('dl','result');
      function pair(label,value) {
        if (value) details.append(el('dt','',label),el('dd','',value));
      }
      pair('Your choice',payload.p_choice);
      pair('Details',payload.p_box);
      pair('Whole document',payload.p_comment);
      for (const [key,value] of drafts) if (key !== 'document') pair(noteName(key),words(value));
      form.replaceChildren(heading,el('p','intro','Thank you. M7Alpha has your response.'),details);
      draftCleanup();
      reply.textContent = 'Your response';
      if (!pane.hidden) heading.focus();
    }
    function draftCleanup() {
      drafts.clear(); boxDrafts.clear(); name.value = box.value = comment.value = '';
      pending = choice = null;
    }
    async function submit() {
      if (!current() || !isWritable || busySending || delivered || !send.isConnected) return;
      const payload = pending || answerPayload();
      if (!payload) return;
      pending = payload; busySending = true; send.disabled = true; enableFields(false);
      if (native) {
        message.textContent = 'Checking this version…';
        let ok = false;
        try { ok = await native.handoff(payload); } catch {}
        if (!current()) return;
        if (ok) { native.finish(); return; }
        busySending = false; pending = null; send.disabled = false; enableFields(true);
        message.textContent = native.problem || 'The review could not accept this draft. Your notes are still here.';
        return;
      }
      message.textContent = 'Sending…';
      let r;
      try { r = await ctx.rpc('answer_document_link',payload); } catch {}
      if (!current()) return;
      busySending = false;
      if (r?.ok === true && !r.error && r.id && (!payload.p_choice || r.choice === payload.p_choice)) {
        showResult(payload); return;
      }
      if (r?.error === 'not_found') { dispose(); root.classList.add('dc-share'); unavailable(); return; }
      const errors = {
        name:'Check your name.', empty:'Write a comment or choose an option.',
        empty_box:'Add the details for this choice.', too_long:'Shorten your comments before sending.',
        bad_decision:'Check your answer.', no_question:'This question has changed. Open the link again.',
        bad_choice:'Check your selection.', bad_slides:'Check the page numbers in your comments.'
      };
      send.disabled = false;
      if (Object.prototype.hasOwnProperty.call(errors,r?.error)) {
        pending = null; enableFields(true);
        send.textContent = native ? 'Continue in review' : choice ? 'Send response' : 'Send comment';
        errorAt(r.error==='name'?name:r.error==='empty_box'?box:comment,errors[r.error]);
        return;
      }
      if (r?.error==='conflict' || r?.error==='request_id') {
        message.textContent = 'We could not confirm this response. Check with M7Alpha before sending again.';
        send.disabled = true;
        return;
      }
      // A late response can still have reached the server. Keep one immutable intent.
      message.textContent = 'Delivery unconfirmed. Retry the same response when you are connected.';
      send.textContent = 'Retry response';
    }
    function toggleResponse(show) {
      responseOpen = !!show;
      layout();
      if (responseOpen && !pane.hidden) { pane.scrollTop = 0; back.focus(); }
      else if (!reply.hidden) reply.focus();
    }
    function layout() {
      const phone = compact();
      if (!phone) responseOpen = false;
      book.hidden = hasPanel && phone && responseOpen;
      pane.hidden = !hasPanel || (phone && !responseOpen);
      work.classList.toggle('dcs-one',phone || !hasPanel);
      back.hidden = !phone;
      reply.hidden = !phone || !hasPanel;
      if (!delivered) reply.textContent = !isWritable ? 'Details' : choices.length ? 'Respond' : 'Comment';
      fit();
    }
    function fit() {
      if (!imageButton || !image || !view.clientWidth || book.hidden) return;
      const page = pages[positions.page];
      const ratio = image.naturalWidth && image.naturalHeight ? image.naturalWidth/image.naturalHeight :
        page.w > 0 && page.h > 0 ? page.w/page.h : 0;
      // On a landscape tablet, preserve the available reading width beside comments.
      const tabletWidth = pageLayouts.has(image) && pageLayout()==='tablet';
      const size = !compact() && !tabletWidth && ratio && view.clientHeight ? Math.min(view.clientWidth,Math.floor(view.clientHeight * ratio)) : view.clientWidth;
      imageButton.style.width = tabletWidth && zoom===1 ? '100%' : Math.max(1,Math.floor(size*zoom))+'px';
    }
    function setZoom(value, point) {
      if (!pageMode() || !imageButton) return;
      const area = imageButton.getBoundingClientRect();
      const cx = area.width ? ((point?.clientX ?? view.clientWidth/2+view.getBoundingClientRect().left)-area.left)/area.width : .5;
      const cy = area.height ? ((point?.clientY ?? view.clientHeight/2+view.getBoundingClientRect().top)-area.top)/area.height : .5;
      zoom = Math.max(1,Math.min(3,value));
      scale.textContent = zoom===1 ? 'Fit' : Math.round(100*zoom)+'%';
      scale.disabled = minus.disabled = zoom===1; plus.disabled = zoom===3;
      view.classList.toggle('dcs-enlarged',zoom>1);
      imageButton.setAttribute('aria-label',(zoom===1?'Enlarge page ':'Fit page ')+(positions.page+1));
      fit();
      view.scrollLeft = zoom===1 ? 0 : imageButton.offsetWidth*cx-view.clientWidth/2;
      view.scrollTop = zoom===1 ? 0 : imageButton.offsetHeight*cy-view.clientHeight/2;
    }
    function drawPage(page) {
      const path = page?.path;
      const src = media(path);
      const fail = () => {
        image = imageButton = null;
        zoomBox.hidden = true;
        view.replaceChildren(el('p','intro','This page could not be displayed. Try the original download or another page.'),
          btn('Reload page','back',() => draw()));
      };
      if (!src || !/\.(?:jpg|jpeg|png|webp)$/i.test(path)) { fail(); return; }
      const item = el('img','image');
      item.draggable = false; item.referrerPolicy = 'no-referrer'; item.decoding = 'async';
      item.alt = words(page.alt) || title + ' · Page ' + (positions.page+1);
      if (Number.isInteger(page.w) && Number.isInteger(page.h) && page.w>0 && page.h>0) {
        item.width = page.w; item.height = page.h;
      }
      item.onload = () => { if (current() && image===item) fit(); };
      item.onerror = () => { if (current() && image===item) fail(); };
      image = item;
      imageButton = btn(item,'art',e => setZoom(zoom===1?2:1, e.detail ? e : null));
      view.replaceChildren(imageButton);
      bindPageRaster(item, path, src, media);
      setZoom(1);
    }
    function bridge(vertical) {
      const node = el('span','bridge');
      node.setAttribute('aria-hidden','true');
      if (vertical) node.classList.add('dcs-vertical');
      return node;
    }
    function drawSlide(slide) {
      const section = el('article','slide');
      if (words(slide.kicker)) section.append(el('p','kicker',slide.kicker));
      section.append(el('h2','slide-title',text(slide.title)),bridge(false));
      if (Array.isArray(slide.figures) && slide.figures.length) {
        const figures = el('dl','figures');
        for (const f of slide.figures) {
          const value = text(f?.value);
          const match = /^(\d{1,3}(?:[.,]\d+)?)\s*%$/.exec(value.trim());
          const percent = match ? Number(match[1].replace(',','.')) : NaN;
          const line = bridge(false);
          let visual = line;
          if (percent>=0 && percent<=100) {
            line.style.width = percent+'%';
            visual = el('div','measure',line);
            visual.setAttribute('aria-hidden','true');
          }
          figures.append(el('div','figure',el('dt','',text(f?.label)),el('dd','',value),visual));
        }
        section.append(figures);
      }
      if (words(slide.body)) section.append(el('p','copy',slide.body));
      if (Array.isArray(slide.points) && slide.points.length) {
        const list = el(slide.numbered?'ol':'ul','points');
        for (const [i,p] of slide.points.entries()) {
          const number = el('span','step',slide.numbered?String(i+1):'');
          number.setAttribute('aria-hidden','true');
          const line = el('span','point',words(p?.lead)?el('strong','',p.lead+' '):null,
            typeof p === 'string'?p:text(p?.text));
          list.append(el('li','',number,line,i+1<slide.points.length?bridge(true):null));
        }
        section.append(list);
      }
      if (words(slide.after)) section.append(el('p','after',slide.after));
      view.replaceChildren(section);
    }
    // Draw the reading route and its connecting guides once. Facts and artwork
    // are always visible in their final positions. Motion is entirely optional.
    let paused = false, runs = [];
    const seen = new Set();
    function stopMotion() { for (const run of runs) run.cancel(); runs = []; }
    function pauseLabel() {
      pause.textContent = paused ? '▶' : 'Ⅱ';
      pause.title = paused ? 'Resume motion' : 'Pause motion';
      pause.setAttribute('aria-label',pause.title);
      pause.setAttribute('aria-pressed',String(paused));
    }
    function togglePause() {
      paused = !paused;
      for (const run of runs) if (run.playState!=='finished') paused ? run.pause() : run.play();
      pauseLabel();
    }
    function play(again=false) {
      stopMotion();
      const key = noteKey();
      motion.hidden = !count() || !!reduced?.matches || typeof trail.animate !== 'function';
      pauseLabel();
      if (motion.hidden || (!again && seen.has(key))) return;
      seen.add(key);
      const paths = [trail,...view.querySelectorAll('.dcs-bridge')];
      paths.forEach((path,index) => {
        const axis = path.classList.contains('dcs-vertical') ? 'scaleY' : 'scaleX';
        const run = path.animate([{transform:axis+'(0)'},{transform:axis+'(1)'}],
          {duration:index ? 480 : 920, delay:index*145, easing:'cubic-bezier(.16,.76,.28,1)',fill:'backwards'});
        if (paused) run.pause();
        runs.push(run);
      });
    }
    function draw() {
      const n = positions[mode], total = count(), label = unit(mode);
      imageButton = image = null; zoom = 1;
      view.classList.remove('dcs-enlarged');
      view.scrollLeft = view.scrollTop = 0;
      zoomBox.hidden = !pageMode() || !total;
      prev.parentElement.hidden = !total;
      prev.disabled = n===0; next.disabled = n>=total-1;
      prev.setAttribute('aria-label','Previous '+label.toLowerCase());
      next.setAttribute('aria-label','Next '+label.toLowerCase());
      full.setAttribute('aria-pressed',String(pageMode()));
      summary.setAttribute('aria-pressed',String(!pageMode()));
      if (pageList.dataset.mode!==mode) {
        pageList.dataset.mode = mode;
        pageList.setAttribute('aria-label','Go to '+label.toLowerCase());
        pageList.replaceChildren();
        for (let i=0;i<total;i++) option(pageList,i,label+' '+(i+1)+' of '+total);
      }
      pageList.value = String(n);
      pageNow.textContent = total ? label+' '+(n+1)+' of '+total : 'Document';
      view.setAttribute('aria-label',pageNow.textContent);
      trail.style.width = total ? (100*(n+1)/total)+'%' : '0';
      if (!total) view.replaceChildren(el('p','intro','Use Download to read the original document.'));
      else if (pageMode()) drawPage(pages[n]);
      else drawSlide(slides[n] || {});
      if (scope.value && scope.value!=='document' && !pending && !delivered) selectNote(noteKey());
      play();
    }
    function go(index) {
      if (Number.isInteger(index) && index>=0 && index<count() && index!==positions[mode]) {
        positions[mode]=index; draw();
      }
    }
    function switchMode(nextMode) {
      if (mode===nextMode || !pages.length || !slides.length) return;
      mode = nextMode; draw();
    }
    function keyboard(e) {
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (e.key==='Escape' && responseOpen) { e.preventDefault(); toggleResponse(false); return; }
      if (e.target?.closest?.('input,textarea,select,[contenteditable=true]') || book.hidden) return;
      if (e.key==='Escape' && zoom>1) { e.preventDefault(); setZoom(1); return; }
      if (zoom>1 && ['ArrowLeft','ArrowRight'].includes(e.key)) return;
      const action = {ArrowLeft:-1,PageUp:-1,ArrowRight:1,PageDown:1,Home:-Infinity,End:Infinity}[e.key];
      if (typeof action === 'number') {
        e.preventDefault(); go(Math.max(0,Math.min(count()-1,positions[mode]+action)));
      }
    }
    function swipeEnd(e) {
      const from=touch, to=e.changedTouches?.[0]; touch=null;
      if (!from || !to || zoom!==1 || e.touches?.length) return;
      const dx=to.clientX-from.clientX, dy=to.clientY-from.clientY;
      if (Math.abs(dx)<45 || Math.abs(dx)<1.6*Math.abs(dy)) return;
      if (e.cancelable) e.preventDefault();
      go(positions[mode]+(dx<0?1:-1));
    }
    if (hasPanel) { buildResponse(); pane.append(form); }
    book.append(tools,view,track,navigation);
    work.append(book,pane);
    root.replaceChildren(header,work);
    layout(); draw();
    on(native?.dialog || document,'keydown',keyboard);
    on(view,'touchstart',e=>{touch=e.touches.length===1 ? e.touches[0] : null;});
    on(view,'touchcancel',()=>{touch=null;});
    on(view,'touchend',swipeEnd);
    on(window,'resize',layout);
    on(narrow,'change',layout);
    on(reduced,'change',() => { paused = false; play(); });
    if (window.ResizeObserver) {
      const sizing = new ResizeObserver(fit);
      sizing.observe(view); cleanups.push(() => sizing.disconnect());
    }
    cleanups.push(stopMotion,draftCleanup);
    return {destroy:dispose};
  }

  window.M7Docs = { fullView, fullButton, openShare, dropButton, openReader: (doc, ctx) => reader(doc, ctx), taskBox: (doc, ctx, card) => taskBox(doc, ctx, card) };      // [join-up C2] taskBox for the review window

  (window.StudioPanelsQueue ||= []).push({
    name: "docs",
    type: "Documents",
    page: {
      label: "Documents",
      needsPerson: false,           // setup_27: the shared client link sees Documents too (Lee, 24 Nov 2026)
      render(el, ctx) {
        el.classList.add("dc-pagehost");
        if (ctx.team) return renderTeamPage(el, ctx);
        if (!ctx.token && !ctx.code) return locked(ctx, el);
        return renderClientPage(el, ctx);
      },
    },
    load: loadCards,
    render: renderCard,
  });
})();
