/* [A2, Lee 2 Dec 2026] The filters move to a column on the left, beside the menu ("apply and build everything", "do it for
   both internal and for the clients"; then "keep the filter column visible by default", with a fold-away arrow).
   Pages: Content (client and team, the Internal review wall too), Tasks (a client's page, ours, the all-clients sheet) and
   Sessions (r4_tv.js fills its session list). The pages still draw their own filter buttons exactly as before; this file
   only MOVES those same elements (their buttons, listeners and remembered choices unchanged) into one column:
     - 1100 px and wider: a column about 196 px wide between the menu and the work, full height, fixed while the work
       scrolls (its own scroll when taller than the window). Each group is a short labelled list going down, one row per
       choice, the count right-aligned on the row. A small arrow at its top folds it away; a slim tab at the menu's edge
       brings it back (with a dot when a filter is switched on). Open by default; a fold is kept in this browser, per
       person, across pages, until it is opened again.
     - 901 to 1099 px: one collapsible row on top ("Filters", with how many are on).
     - Phones (900 px and narrower): nothing is moved; they keep what they had.
   The elements stay inside the page's own root (only one level down), so the pages' own look-ups (querySelector from
   their root) keep finding them. Runs on a MutationObserver callback, so the move happens before the page paints. */
(function () {
  "use strict";
  if (window.R4RAIL) return;
  const WIDE = matchMedia("(min-width: 901px)"), COL = matchMedia("(min-width: 1100px)");
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  // the pages and their filter groups, in the order they go down the column
  const RECIPES = [
    { page: "content-client", root: "#app > .r4p-content", top: ":scope > .r4p-top", groups: [
      { k: "search", sel: ".r4m-sw" },
      { k: "stage", lab: "Stage", sel: ":scope > .r4p-filters:not(.r4p-views):not(.r4p-ftasks)", split: { k: "where", test: (b) => !!b.querySelector(".r4p-ch") } },
      { k: "where", lab: "Where" },
      { k: "type", lab: "Type", sel: ":scope > .r4p-views" },
      { k: "kind", lab: "Kind", sel: ".r4m-bar > .r4m-types" },
      { k: "task", lab: "Task", sel: ":scope > .r4p-ftasks" }] },
    { page: "content-team", root: "#app > #work.r4tv-content", top: ":scope > .r4p-top", groups: [
      { k: "stage", lab: "Stage", sel: ":scope > .r4p-filters:not(.r4p-views):not(.r4tv-types)", def: /^Internal review/ },
      { k: "type", lab: "Type", sel: ":scope > .r4p-views" },
      { k: "kind", lab: "Kind", sel: ":scope > .r4tv-types" }] },
    { page: "tasks", root: "#app .tk-page", top: ":scope > .tk-head", groups: [
      { k: "search", sel: ".tk-bar .tk-tools > .tk-q" },
      { k: "show", lab: "Show", sel: ".tk-bar > .tk-filters" },
      { k: "more", lab: "Narrow it down", sel: ".tk-bar > .tk-tools" }] },
    // [G, 3 Dec 2026] the Internal workspace's Reports and Accounts (panel_workreports.js, panel_accounts.js): each group is a
    // direct child of the page's root with the class named here; a group that is not drawn is left out
    { page: "workreports", root: "#app > .r4ws-reports", top: ":scope > .r4p-top", groups: [
      { k: "view", lab: "Show", sel: ":scope > .wr-fview" },
      { k: "client", lab: "Client", sel: ":scope > .wr-fclient" },
      { k: "who", lab: "Who", sel: ":scope > .wr-fwho" },
      { k: "dates", lab: "Dates", sel: ":scope > .wr-fdates" }] },
    { page: "accounts", root: "#app > .r4ws-accounts", top: ":scope > .r4p-top", groups: [
      { k: "search", sel: ":scope > .ac-fsearch" },
      { k: "show", lab: "Show", sel: ":scope > .ac-fshow" },
      { k: "client", lab: "Studio", sel: ":scope > .ac-fclient" }] },      // [G, round 3] one name on the Accounts page
    { page: "sessions", root: "#app > .r4ws-sessions", top: ":scope > .r4ws-stop", groups: [
      { k: "state", lab: "Show", sel: ":scope > .r4ws-sfil" },
      { k: "agent", lab: "Assistant", sel: ":scope > .r4ws-sfil2" },
      { k: "client", lab: "Client", sel: ":scope > .r4ws-sfil3" },
      { k: "list", lab: "Sessions", sel: ":scope > .r4ws-slist", list: true }] },
  ];
  // ---------- the fold, per person, in this browser ----------
  const hash = (s) => { let x = 5381; for (const c of String(s)) x = ((x * 33) ^ c.charCodeAt(0)) >>> 0; return x.toString(36); };
  function foldKey() {
    let p = "";
    try { if (TEAM.on && TEAM.me) p = "t" + hash(TEAM.me); } catch (e) {}
    try { if (!p && typeof UTOKEN !== "undefined" && UTOKEN) p = "u" + hash(UTOKEN); } catch (e) {}
    try { if (!p && typeof PERSON !== "undefined" && PERSON && PERSON.name) p = "p" + hash(PERSON.name); } catch (e) {}
    try { if (!p && S.code) p = "c" + hash(S.code); } catch (e) {}
    return "m7r-rail-fold" + (p ? ":" + p : "");
  }
  const folded = () => { try { return localStorage.getItem(foldKey()) === "1"; } catch (e) { return false; } };
  function setFold(v) { try { v ? localStorage.setItem(foldKey(), "1") : localStorage.removeItem(foldKey()); } catch (e) {} ST.foldMem = !!v; build(); }
  const ST = { open: false, scroll: {}, foldMem: null, page: null };
  const isFolded = () => (ST.foldMem != null ? ST.foldMem : (ST.foldMem = folded()));

  // ---------- the rows: "Label · 12" becomes the label, and the count at the right (the words stay the same) ----------
  function decorate(rail) {
    rail.querySelectorAll("button.r4p-fchip:not([data-rd]), button.tk-fb:not([data-rd]), button.tk-segb:not([data-rd])").forEach((b) => {
      b.setAttribute("data-rd", "1");
      const last = b.lastChild;
      if (last && last.nodeType === 3) {
        const m = /^(.*\S) · (\d+)$/.exec(last.nodeValue);
        if (m) {
          const l = el("span", "r4rail-l", m[1]), s = el("span", "r4rail-s", " · "), n = el("span", "r4rail-n", m[2]);
          b.replaceChild(n, last); b.insertBefore(s, n); b.insertBefore(l, s); return;
        }
        if (b.childNodes.length === 1) { const l = el("span", "r4rail-l", last.nodeValue); b.replaceChild(l, last); return; }
      }
    });
  }
  // how many filters are switched on (for the fold's dot and the row's "Filters · 2 on")
  function onCount(rail, rc) {
    let n = 0;
    rc.groups.forEach((g) => {
      if (!g.lab || g.list) return;
      const c = rail.querySelector(`.r4rail-g[data-k="${g.k}"] .r4rail-c`); if (!c) return;
      const chips = [...c.querySelectorAll("button[aria-pressed]")].filter((b) => !b.closest(".tk-seg"));
      const on = chips.find((b) => b.getAttribute("aria-pressed") === "true");
      if (on) { const i = chips.indexOf(on); if (g.def ? !g.def.test(on.textContent) : i > 0) n++; }
      c.querySelectorAll("select").forEach((s) => { if (s.selectedIndex > 0 && !/group/i.test(s.getAttribute("aria-label") || "")) n++; });
      c.querySelectorAll("input[type=checkbox]").forEach((x) => { if (x.checked && !x.classList.contains("tk-flatbox")) n++; });
    });
    rail.querySelectorAll("input[type=search]").forEach((x) => { if (x.value.trim()) n++; });
    return n;
  }
  const ARROW_L = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>';
  const ARROW_R = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg>';
  const FUNNEL = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.5h11l-4.2 5v4l-2.6 1.2V8.5z"/></svg>';
  function makeRail(rc) {
    const rail = el("aside", "r4rail"); rail.setAttribute("aria-label", "Filters"); rail.dataset.page = rc.page;
    const head = el("div", "r4rail-head");
    const t = el("b", "r4rail-t", "Filters");
    const fold = el("button", "r4rail-fold"); fold.type = "button"; fold.innerHTML = ARROW_L; fold.title = "Hide filters"; fold.setAttribute("aria-label", "Hide filters");
    fold.addEventListener("click", () => setFold(true));
    const tog = el("button", "r4rail-tog"); tog.type = "button"; tog.setAttribute("aria-expanded", "false");
    tog.addEventListener("click", () => { ST.open = !ST.open; build(); });
    head.append(t, tog, fold);
    const body = el("div", "r4rail-body");
    rc.groups.forEach((g) => {
      const box = el("div", "r4rail-g" + (g.list ? " r4rail-glist" : "")); box.dataset.k = g.k;
      if (g.lab) { const lab = el("div", "r4rail-lab", g.lab); lab.id = "r4rail-lab-" + g.k; box.append(lab); box.setAttribute("role", "group"); box.setAttribute("aria-labelledby", lab.id); }
      box.append(el("div", "r4rail-c"));
      body.append(box);
    });
    body.addEventListener("scroll", () => { ST.scroll[rc.page] = body.scrollTop; }, { passive: true });
    rail.append(head, body);
    return rail;
  }
  function tab() {
    let t = document.getElementById("r4rail-tab");
    if (!t) {
      t = el("button", "r4rail-tab"); t.id = "r4rail-tab"; t.type = "button"; t.title = "Show filters"; t.setAttribute("aria-label", "Show filters");
      t.innerHTML = FUNNEL + ARROW_R + '<i class="r4rail-dot" aria-hidden="true"></i>';
      t.addEventListener("click", () => { setFold(false); setTimeout(() => { try { document.querySelector(".r4rail-fold")?.focus({ preventScroll: true }); } catch (e) {} }, 30); });
      document.body.append(t);
    }
    return t;
  }
  // a class is changed only when it really changes (classList.add / remove always count as a change to the watchers)
  const cls = (n, on) => { const b = document.body; if (b.classList.contains(n) !== !!on) b.classList.toggle(n, !!on); };
  function clearBody() {
    ["r4rail-on", "r4rail-col", "r4rail-row", "r4rail-folded"].forEach((n) => cls(n, false));
    document.getElementById("r4rail-tab")?.remove();
  }
  let busy = false;
  function build() {
    if (busy) return; busy = true;
    ST.builds = (ST.builds || 0) + 1;
    try { buildNow(); } catch (e) { console.warn("R4-rail", e); }
    busy = false;
  }
  function buildNow() {
    const app = document.getElementById("app");
    const r4 = document.body.classList.contains("r4");
    if (!app || !r4 || !WIDE.matches) {
      // a phone (or the page left Release 4): put nothing back by hand; the page's own redraw on the size change draws its
      // filters in place again (r4_shell.js redraws when the 901 px line is crossed)
      if (document.querySelector("#app .r4rail")) { try { renderApp(); } catch (e) {} }
      clearBody(); return;
    }
    let rc = null, root = null;
    for (const x of RECIPES) {
      if (x.page === "sessions" || x.page === "accounts") { let own = false; try { own = TEAM.owner === true; } catch (e) {} if (!own) continue; }      // [E5] the board's owner only
      const r = app.querySelector(x.root); if (r && !r.closest("#modal, .r4c, #r4tvc")) { rc = x; root = r; break; } }
    if (!rc) { clearBody(); return; }
    let rail = root.querySelector(":scope > .r4rail");
    // nothing to put in a column (a page drawn without its filters): no column, and nothing is added to the page
    if (!rail && !rc.groups.some((g) => g.sel && root.querySelector(g.sel))) { clearBody(); return; }
    const fresh = !rail;
    if (!rail) rail = makeRail(rc);
    // the column sits first in the page's root; the row sits under the page's heading
    const col = COL.matches, top = rc.top ? root.querySelector(rc.top) : null;
    // placed once (another script may keep its own part first in the root: the column is fixed, so its place in the root does
    // not matter, and moving it again each time would start a tug of war). A switch between column and row places it again.
    const want = col ? "col" : "row";
    if (rail.parentNode !== root || rail.dataset.at !== want) {
      rail.dataset.at = want;
      if (col) root.prepend(rail); else if (top) top.after(rail); else root.prepend(rail);
    }
    // move each group's element in (a group drawn again replaces the old one)
    rc.groups.forEach((g) => {
      if (!g.sel) return;
      const c = rail.querySelector(`.r4rail-g[data-k="${g.k}"] > .r4rail-c`); if (!c) return;
      const found = [...root.querySelectorAll(g.sel)].filter((x) => !rail.contains(x));
      if (!found.length) return;
      c.replaceChildren(...found);
      if (g.split) {
        const sc = rail.querySelector(`.r4rail-g[data-k="${g.split.k}"] > .r4rail-c`);
        if (sc) {
          const out = found.flatMap((x) => [...x.querySelectorAll(":scope > button")].filter(g.split.test));
          if (out.length) { const d = el("div", "r4p-filters r4rail-split"); d.setAttribute("role", "group"); d.setAttribute("aria-label", "Where it goes out"); d.append(...out); sc.replaceChildren(d); }
          else sc.replaceChildren();
        }
      }
    });
    // an empty group (a page without that filter, or a group emptied by a redraw) is hidden
    rail.querySelectorAll(".r4rail-g").forEach((g) => { const c = g.querySelector(".r4rail-c"); const has = !!(c && [...c.children].some((x) => x.childElementCount || x.tagName === "INPUT" || x.tagName === "LABEL" || x.tagName === "SELECT")); g.hidden = !has; });
    decorate(rail);
    const any = [...rail.querySelectorAll(".r4rail-g")].some((g) => !g.hidden);
    // nothing to show yet (the Sessions filters fill in when the board reports): the column waits, hidden, holding the
    // page's own (empty) filter boxes so the page can still fill them
    if (!any) { if (!rail.hidden) rail.hidden = true; clearBody(); return; }
    const n = onCount(rail, rc), fold = col && isFolded();
    cls("r4rail-on", true); cls("r4rail-col", col && !fold); cls("r4rail-row", !col); cls("r4rail-folded", fold);
    if (rail.hidden !== fold) rail.hidden = fold;
    if (rail.classList.contains("r4rail-open") !== (!col && ST.open)) rail.classList.toggle("r4rail-open", !col && ST.open);
    const tog = rail.querySelector(".r4rail-tog");
    tog.setAttribute("aria-expanded", String(!col && ST.open));
    const tw = "Filters" + (n ? ` · ${n} on` : "");
    if (tog.textContent !== tw) { tog.innerHTML = FUNNEL; tog.append(el("span", "", tw)); }
    rail.dataset.on = String(n);
    if (fold) {
      const t = tab(); t.classList.toggle("r4rail-has", n > 0);
      t.setAttribute("aria-label", n ? `Show filters (${n} switched on)` : "Show filters"); t.title = t.getAttribute("aria-label");
    } else document.getElementById("r4rail-tab")?.remove();
    if (fresh && ST.scroll[rc.page]) { const b = rail.querySelector(".r4rail-body"); if (b) b.scrollTop = ST.scroll[rc.page]; }
    ST.page = rc.page;
  }
  // the pages draw often: every change inside #app is looked at (cheap: a few look-ups) before the browser paints
  // a safety stop: if something keeps answering every move with a new change (two scripts undoing each other), the
  // column stops looking for 2 seconds instead of holding the page up
  const GUARD = { n: 0, at: 0, off: 0 };
  const mo = new MutationObserver((recs) => {
    const now = Date.now(); if (now < GUARD.off) return;
    if (now - GUARD.at > 1000) { GUARD.at = now; GUARD.n = 0; }
    if (++GUARD.n > 120) { GUARD.off = now + 2000; console.warn("R4-rail: paused (too many changes)", recs.slice(0, 3).map((r) => (r.target.className || r.target.id || r.target.nodeName) + " +" + r.addedNodes.length + " -" + r.removedNodes.length)); return; }
    build();
  });
  const watch = () => { const app = document.getElementById("app"); if (app) mo.observe(app, { childList: true, subtree: true }); else setTimeout(watch, 300); };
  watch();
  // a filter's own state changes without new elements (a chip's aria-pressed, the search box, a select): refresh the count
  document.addEventListener("input", (e) => { if (e.target && e.target.closest && e.target.closest(".r4rail")) setTimeout(build, 0); }, true);
  document.addEventListener("change", (e) => { if (e.target && e.target.closest && e.target.closest(".r4rail")) setTimeout(build, 0); }, true);
  // the body's "r4" comes and goes (Client view, a size change): look again
  let wasR4 = null;
  try { new MutationObserver(() => { const v = document.body.classList.contains("r4"); if (v !== wasR4) { wasR4 = v; build(); } }).observe(document.body, { attributes: true, attributeFilter: ["class"] }); } catch (e) {}
  const re = () => build();
  try { COL.addEventListener("change", re); WIDE.addEventListener("change", re); } catch (e) {}
  window.R4RAIL = { build, fold: (v) => setFold(!!v), folded: () => isFolded(), state: () => { const r = document.querySelector("#app .r4rail"); return { builds: ST.builds || 0, page: ST.page, on: !!r, hidden: r ? r.hidden : null, n: r ? +r.dataset.on : 0, open: ST.open, folded: isFolded(), body: document.body.className.split(" ").filter((c) => c.startsWith("r4rail")) }; } };
})();
