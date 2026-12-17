/* [PART R4-link, part 68, 17 Dec 2026] "Share" on an open card: copy a link to this one piece, for anyone who has it
   (Lee, 17 Dec 2026: "i want client to be able to copy a link to a content card, be it an article, newsletter, post or
   reel", "accessible to anyone with link", "anyone with the link to be able to download them and leave comments").
   Works in the client's card (r4_core.js) and in our card (r4_tv.js) without touching either, the way r4_dl.js does:
   one small button in the card's top bar (under the picture on a phone), and one small panel that opens from it.
   The panel makes or copies the link, switches it off, and lists the comments people left through it.
   It asks the database with card_link (setup_68_card_links.sql). While that part is not installed, is switched off, or
   the page runs in test mode (&demo=1), the button never appears and nothing else on the card changes.
   window.R4LK = { refresh() } */
(function () {
  "use strict";
  if (window.R4LK) return;
  const PAGE = "https://studio.m7alpha.com/card.html#card=";
  const ICON = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const when = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); };
  let cur = { id: null, data: null, asked: 0 }, panel = null, anchor = null;
  let quiet = false;      // set once the database says card links are not offered here (or the part is not installed): no more asking on this page load

  // the open card's piece, found the way r4_dl.js finds it
  function openPiece() {
    const team = document.querySelector("#r4tvc[data-id] .r4c-card") ? document.querySelector("#r4tvc[data-id]") : null;
    try {
      if (team && typeof W !== "undefined") return (W.items || []).concat(W.dropped || []).find((x) => x.id === team.dataset.id) || null;
      const id = window.R4C && R4C._state && R4C._state.id;
      if (id && typeof S !== "undefined" && S.data) for (const r of S.data.rounds || []) for (const it of r.items || []) if (it.id === id) return it;
      if (id && R4C._piece) { const p = R4C._piece(id); if (p && p.it && !p.panel) return p.it; }
    } catch (e) {}
    return null;
  }
  async function ask(fn, args) {
    if (typeof CONFIG === "undefined") throw new Error("no config");
    const headers = { apikey: CONFIG.key, "Content-Type": "application/json" };
    try { const t = typeof window.boardToken === "function" ? await window.boardToken() : null; if (t) headers.Authorization = "Bearer " + t; } catch (e) {}
    const r = await fetch(`${CONFIG.url}/rest/v1/rpc/${fn}`, { method: "POST", cache: "no-store", headers, body: JSON.stringify(args) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }
  const link = (op, id) => ask("card_link", { p_code: (typeof S !== "undefined" && S.code) || null, p_passcode: (typeof S !== "undefined" && S.pass) || null, p_item: id, p_op: op });
  const usable = (d) => !!d && d.ok === true && d.available === true && (d.can_share === true || (Array.isArray(d.comments) && d.comments.length > 0));
  const isTeam = () => typeof window.boardToken === "function";

  async function load(id) {
    cur = { id, data: null, asked: Date.now() };
    if (quiet) return;
    try {
      const d = await link("get", id);
      if (!d || (d.ok === true && d.available !== true)) quiet = true;      // switched off, off for this client, or test mode's stand-in answer
      if (cur.id === id) cur.data = d;
    } catch (e) { if (/HTTP 404/.test(String(e && e.message))) quiet = true; if (cur.id === id) cur.data = null; }
    mark();
  }
  function closePanel() { if (panel) { panel.remove(); panel = null; anchor = null; document.removeEventListener("pointerdown", outside, true); document.removeEventListener("keydown", esc, true); } }
  const outside = (e) => { if (panel && !panel.contains(e.target) && !(anchor && anchor.contains(e.target))) closePanel(); };
  const esc = (e) => { if (e.key === "Escape") { const a = anchor; closePanel(); if (a) a.focus(); } };

  function paintPanel(note, bad) {
    if (!panel) return;
    const d = cur.data || {}, id = cur.id, on = d.on === true && typeof d.token === "string" && /^[0-9a-f]{64}$/.test(d.token);
    const comments = Array.isArray(d.comments) ? d.comments : [];
    panel.replaceChildren();
    panel.append(el("h3", "r4lk-h", "Share this piece"));
    if (d.can_share === true) {
      panel.append(el("p", "r4lk-p", on
        ? "This piece has a link. Anyone with the link can see the piece, download it and leave a comment. They cannot approve it or change it."
        : "Make a link to this piece. Anyone with the link can see it, download it and leave a comment. They cannot approve it or change it."));
      const row = el("div", "r4lk-row");
      const copy = el("button", "r4lk-btn r4lk-main", on ? "Copy link" : "Make and copy link"); copy.type = "button";
      copy.addEventListener("click", async () => {
        copy.disabled = true;
        try {
          const r = on ? d : await link("create", id);
          if (cur.id !== id) return;
          if (!r || r.error || typeof r.token !== "string" || !/^[0-9a-f]{64}$/.test(r.token)) {
            return paintPanel(r && r.error === "busy" ? "Too many new links today. Try again tomorrow, or ask M7Alpha." : r && r.error === "not_shown" ? "This piece cannot be shared right now." : "No link was made. Please try again.", true);
          }
          cur.data = r; mark();
          try { await navigator.clipboard.writeText(PAGE + r.token); paintPanel("Link copied."); }
          catch (e) { paintPanel("Copy the link below.", false); showLink(PAGE + r.token); }
        } catch (e) { if (cur.id === id) paintPanel("No link was made. Check your connection and try again.", true); }
      });
      row.append(copy);
      if (on) {
        const off = el("button", "r4lk-btn", "Switch link off"); off.type = "button";
        off.addEventListener("click", async () => {
          off.disabled = true;
          try { const r = await link("off", id); if (cur.id !== id) return; if (r && r.ok) { cur.data = r; mark(); paintPanel("The link is off. It no longer opens for anyone."); } else paintPanel("The link was not switched off. Please try again.", true); }
          catch (e) { if (cur.id === id) paintPanel("The link was not switched off. Check your connection and try again.", true); }
        });
        row.append(off);
      }
      panel.append(row);
    } else {
      panel.append(el("p", "r4lk-p", "This piece is not on the client's page right now, so its link shows nothing."));
    }
    const st = el("p", "r4lk-status" + (bad ? " bad" : ""), note || ""); st.setAttribute("role", "status"); st.setAttribute("aria-live", "polite"); panel.append(st);
    if (comments.length) {
      panel.append(el("h4", "r4lk-h4", "Comments from the link (" + comments.length + ")"));
      const list = el("ol", "r4lk-list");
      for (const m of comments) {
        const li = el("li", m.hidden ? "hidden" : "");
        const who = el("p", "r4lk-who"); who.append(el("b", "", String(m.name || "Someone")), " ", el("span", "", when(m.created_at) + (m.hidden ? " · hidden" : "")));
        li.append(who, el("p", "r4lk-said", String(m.comment || "")));
        if (isTeam() && m.id) {                       // our side only: take a comment off the card, or put it back
          const hb = el("button", "r4lk-mini", m.hidden ? "Show again" : "Hide"); hb.type = "button";
          hb.addEventListener("click", async () => {
            hb.disabled = true;
            try { const r = await ask("card_link_hide", { p_comment: m.id, p_hide: !m.hidden }); if (r && r.ok) { const fresh = await link("get", id); if (cur.id === id) { cur.data = fresh; mark(); paintPanel(); } } else hb.disabled = false; }
            catch (e) { hb.disabled = false; }
          });
          li.append(hb);
        }
        list.append(li);
      }
      panel.append(list);
    }
  }
  function showLink(url) {
    if (!panel) return;
    const box = el("input", "r4lk-url"); box.type = "text"; box.readOnly = true; box.value = url; box.setAttribute("aria-label", "The link to this piece");
    panel.querySelector(".r4lk-status").after(box); box.focus(); box.select();
  }
  function openPanel(btn) {
    if (panel) { closePanel(); return; }
    anchor = btn; panel = el("div", "r4lk-panel"); panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Share this piece");
    document.body.append(panel); paintPanel();
    const r = btn.getBoundingClientRect(), w = Math.min(360, innerWidth - 24);
    panel.style.width = w + "px";
    panel.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.right - w)) + "px";
    panel.style.top = Math.min(r.bottom + 8, Math.max(12, innerHeight - panel.offsetHeight - 12)) + "px";
    document.addEventListener("pointerdown", outside, true); document.addEventListener("keydown", esc, true);
    const first = panel.querySelector("button"); if (first) first.focus();
  }

  function mark() {
    const card = document.querySelector("#r4tvc .r4c-card, .r4c-root .r4c-card");
    const it = card ? openPiece() : null, have = card ? card.querySelector(".r4lk") : document.querySelector(".r4lk");
    if (!card || !it) { if (have) have.remove(); if (!card) { closePanel(); cur = { id: null, data: null, asked: 0 }; } return; }
    if (cur.id !== it.id) { closePanel(); if (have) have.remove(); load(it.id); return; }
    if (!usable(cur.data)) { if (have) have.remove(); return; }
    const hr = card.querySelector(":scope > .r4c-head > .r4c-hr"), art = card.querySelector(".r4c-art");
    const phone = matchMedia("(max-width: 900px)").matches, home = phone || !hr ? art : hr;
    if (!home) { if (have) have.remove(); return; }
    const n = Array.isArray(cur.data.comments) ? cur.data.comments.filter((m) => !m.hidden).length : 0;
    const sig = it.id + "|" + (cur.data.on ? 1 : 0) + "|" + n;
    if (have && have.dataset.for === sig && have.parentElement === home) return;
    if (have) have.remove();
    const b = el("button", "r4lk" + (home === hr ? " r4lk-top" : "")); b.type = "button"; b.dataset.for = sig;
    b.innerHTML = ICON; b.append(el("span", "", "Share"));
    if (n) b.append(el("span", "r4lk-n", String(n)));
    b.title = cur.data.on ? "This piece has a link" + (n ? ", with " + n + " comment" + (n === 1 ? "" : "s") : "") : "Copy a link to this piece";
    b.setAttribute("aria-haspopup", "dialog");
    b.addEventListener("click", (e) => { e.stopPropagation(); openPanel(b); });
    ["pointerdown", "mousedown", "touchstart"].forEach((t) => b.addEventListener(t, (e) => e.stopPropagation()));
    if (home === hr) hr.prepend(b); else home.append(b);
    if (panel && anchor && !anchor.isConnected) anchor = b;
  }
  let t = 0; new MutationObserver(() => { if (!t) t = requestAnimationFrame(() => { t = 0; mark(); }); }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", mark);
  window.R4LK = { refresh() { const id = cur.id; if (id) load(id); } };
})();
