/* [PART R4-multi, 2 Dec 2026] One comment on several pieces at once ("Comment on 4"), and "Select multiple" for clients.
   Lee, 2 Dec 2026: "in the review page, can you add the ability to select multiple cards, and then send a comment that
   applies to all of them? (we can use the current 'select' functionality and add a button)", then "give clients the same
   select button".
   - window.R4MC.team(pieces, { after }) opens the box for our team (r4_tv.js's selection bar on a laptop, Release 3's
     "Select multiple" bar on All work on a phone). Each piece is saved with the page's own workRun("comment", [piece],
     { comment }), one after another: exactly the save the card's "Send the comment" and the ⋯ menu's "Comment…" make
     (one feedback row, decision "comment", the session told). A comment counts as a change: the piece goes to Work in
     progress. Approved and dropped pieces cannot take a comment (as on one card) and are left out, by name.
   - A client (their link, a personal link, signed in), on Content, laptop and phone: "Select multiple" ticks the pieces
     waiting for their answer, and the bar offers only "Comment on N" and Cancel. Each piece is saved with R4C.quick: the
     same submit_feedback note the grown tile's Comment saves, under the client's name. "Just a comment" (the default, as
     the card's Send and the tile's Comment) or "Ask for changes" (as the card's Ask for changes). Our own Client view
     shows it all but sends nothing (R4C.quick refuses there, as it does for one piece).
   - One piece failing never stops the others; the box names the ones that did not go and offers "Try those again",
     which sends only those (a client's piece that is no longer waiting is not sent again).
   No database change; nothing new is written: it loops over the existing single-piece saves. */
(function () {
  "use strict";
  if (window.R4MC) return;
  const E = (...a) => h(...a);
  const NB = " ";
  const nw = (s) => { s = String(s || "").trim(); const i = s.lastIndexOf(" "); return i > 0 && s.split(" ").length > 2 ? s.slice(0, i) + NB + s.slice(i + 1) : s; };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const short = (t) => { try { return (window.R4P && R4P.shortTitle(t)) || String(t || ""); } catch (e) { return String(t || ""); } };
  const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const cname = () => { try { return S.data.client.name || "the client"; } catch (e) { return "the client"; } };
  const teamView = () => { try { return !!(TEAM.on && !TEAM.client); } catch (e) { return false; } };
  const clientPreview = () => { try { return !!(TEAM.on && TEAM.client); } catch (e) { return false; } };

  // ---------- the box ----------
  const B = { el: null, o: null, phase: "write", k: 0, n: 0, res: new Map(), text: "", variant: "comment", list: false, lockText: false };
  function close(force) {
    if (!B.el || (B.phase === "run" && !force)) return;
    const o = B.o, res = B.res, sentAny = [...res.values()].some((r) => r.ok);
    B.el.remove(); B.el = null; B.o = null;
    document.removeEventListener("keydown", onKey, true);
    if (o && (sentAny || res.size) && typeof o.finish === "function") {
      try { o.finish([...res].filter(([, r]) => r.ok).map(([id]) => id), [...res].filter(([, r]) => !r.ok && !r.already).map(([id]) => id)); } catch (e) { console.warn("R4MC finish", e); }
    }
    try { if (B.back && B.back.isConnected) B.back.focus({ preventScroll: true }); } catch (e) {}
  }
  function onKey(e) {
    if (!B.el) return;
    const m = document.getElementById("modal"); if (m && !m.hidden) return;      // the name box is on top
    if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); if (B.phase !== "run") close(); }
  }
  // o: { mode: "team"|"client", items: [{ id, title }], left: [{ title, why }], save(item, text, variant) -> { ok, why, already },
  //      recheck(items) -> items still to send (others marked { already }), hint, warn, max, refuse, finish(sentIds, failedIds) }
  function open(o) {
    if (B.el) close(true);
    Object.assign(B, { o, phase: "write", k: 0, n: o.items.length, res: new Map(), text: "", variant: "comment", list: false, lockText: false, back: document.activeElement });
    B.el = E("div", { id: "r4mc", class: "r4mc" + (document.body.classList.contains("r4") ? " r4mc-r4" : "") });
    document.body.append(B.el);
    document.addEventListener("keydown", onKey, true);
    draw();
    setTimeout(() => { const t = B.el && B.el.querySelector(".r4mc-ta"); if (t) t.focus({ preventScroll: true }); }, 30);
  }
  const sentN = () => [...B.res.values()].filter((r) => r.ok).length;
  const failed = () => B.o.items.filter((i) => { const r = B.res.get(i.id); return r && !r.ok && !r.already; });
  function whoLine() {
    const it = B.o.items, n = it.length;
    const names = it.slice(0, 3).map((i) => "“" + short(i.title) + "”");
    return n <= 3 ? names.join(n === 2 ? " and " : ", ").replace(/, ([^,]*)$/, " and $1") : `${names.join(", ")} and ${n - 3} more`;
  }
  function draw() {
    const o = B.o; if (!B.el || !o) return;
    const n = o.items.length, ok = sentN(), bad = failed(), run = B.phase === "run", done = B.phase === "done";
    const card = E("div", { class: "r4mc-card", role: "dialog", "aria-modal": "true", "aria-labelledby": "r4mc-h" });
    card.append(E("h2", { id: "r4mc-h", class: "r4mc-h", text: n === 1 ? `Comment on “${short(o.items[0].title)}”` : `Comment on ${n} pieces` }));
    // where it goes: the names (or the first three and a count), with the whole list one press away
    const lst = E("ol", { class: "r4mc-list", hidden: !B.list }, ...o.items.map((i) => {
      const r = B.res.get(i.id);
      return E("li", { "data-id": i.id, class: r ? (r.ok ? "ok" : r.already ? "skip" : "bad") : "" }, E("span", { class: "r4mc-lt", text: short(i.title) || i.title }),
        r ? E("span", { class: "r4mc-ls", text: r.ok ? "Sent" : r.already ? "Not sent again" : "Didn't send" }) : null);
    }));
    const tog = n > 1 ? E("button", { type: "button", class: "r4mc-link", "aria-expanded": String(B.list), onclick: () => { B.list = !B.list; draw(); } }, B.list ? "Hide the list" : `See all ${n}`) : null;
    card.append(E("p", { class: "r4mc-to" }, E("b", { text: "Goes to: " }), nw(whoLine()) + " ", tog), lst);
    if ((o.left || []).length) card.append(E("p", { class: "r4mc-left", text: nw(`Left out: ${o.left.map((x) => "“" + short(x.title) + "” (" + x.why + ")").join("; ")}.`) }));
    if (o.mode === "client") {
      const seg = E("div", { class: "r4mc-seg", role: "group", "aria-label": "What kind of comment" },
        ...[["comment", "Just a comment"], ["change", "Ask for changes"]].map(([k, t]) => E("button", { type: "button", class: "r4mc-segb", "data-variant": k, "aria-pressed": String(B.variant === k), disabled: run || B.lockText,
          onclick: () => { B.variant = k; draw(); } }, t)));
      card.append(seg);
    }
    const ta = E("textarea", { class: "r4mc-ta", rows: "4", maxlength: String(o.max || 4000), placeholder: o.mode === "client" ? "Write your comment. Each piece gets the same words." : "Write the comment. Each piece gets the same words.",
      "aria-label": "Your comment for " + plural(n, "piece", "pieces"), readonly: run || B.lockText ? true : null });
    ta.value = B.text;
    ta.addEventListener("input", () => { B.text = ta.value; const s = card.querySelector("[data-act=mc-send]"); if (s) s.disabled = !ta.value.trim() || !!o.refuse; const m = card.querySelector(".r4mc-msg"); if (m && m.classList.contains("err") && !o.refuse) { m.textContent = ""; m.className = "r4mc-msg"; } });
    card.append(ta);
    if (o.hint) card.append(E("p", { class: "r4mc-hint", text: nw(o.hint) }));
    if (o.warn) card.append(E("p", { class: "r4mc-warn", text: nw(o.warn) }));
    // progress and the result
    const msg = E("p", { class: "r4mc-msg", role: "status", "aria-live": "polite" });
    if (run) { msg.append(E("span", { class: "r4-spin r4mc-spin", "aria-hidden": "true" }), E("b", { text: `${ok} of ${n} sent` }), E("span", { text: " · sending " + B.k + " of " + B.n + "…" })); }
    else if (done && !bad.length) { msg.className = "r4mc-msg good"; msg.append(E("b", { text: n === 1 ? "Sent." : ok === n ? `All ${n} sent.` : `${ok} of ${n} sent.` }),
      E("span", { text: " " + nw(skipWords() || (o.mode === "client" ? "Thank you. Each piece now shows your comment." : "Each piece is back with the team, and the sessions have been told.")) })); }
    else if (done) { msg.className = "r4mc-msg bad"; msg.append(E("b", { text: `${ok} of ${n} sent.` }),
      E("span", { text: " " + nw(`${bad.length === 1 ? "This one didn't send" : `These ${bad.length} didn't send`}: ` + bad.map((i) => `“${short(i.title)}” (${(B.res.get(i.id) || {}).why || "it didn't save"})`).join("; ") + ". " + skipWords()) })); }
    else if (o.refuse) { msg.className = "r4mc-msg err"; msg.textContent = o.refuse; }
    card.append(msg);
    const acts = E("div", { class: "r4mc-acts" });
    if (!done) {
      acts.append(E("button", { type: "button", class: "r4mc-btn r4mc-main", "data-act": "mc-send", disabled: run || !B.text.trim() || !!o.refuse, onclick: () => send() }, run ? "Sending…" : n === 1 ? "Send" : `Send to ${n}`),
        E("button", { type: "button", class: "r4mc-btn", "data-act": "mc-cancel", disabled: run, onclick: () => close() }, "Cancel"));
    } else if (bad.length) {
      acts.append(E("button", { type: "button", class: "r4mc-btn r4mc-main", "data-act": "mc-retry", onclick: () => retry() }, bad.length === 1 ? "Try it again" : "Try those again"),
        E("button", { type: "button", class: "r4mc-btn", "data-act": "mc-close", onclick: () => close() }, "Close"));
      acts.append(E("p", { class: "r4mc-hint r4mc-keep", text: nw(`If you close this, ${bad.length === 1 ? "that piece stays" : "those pieces stay"} ticked.`) }));
    } else acts.append(E("button", { type: "button", class: "r4mc-btn r4mc-main", "data-act": "mc-done", onclick: () => close() }, "Done"));
    card.append(acts);
    const keepY = B.el.querySelector(".r4mc-card")?.scrollTop || 0;
    B.el.replaceChildren(E("div", { class: "r4mc-dim", onclick: () => { if (B.phase === "write" && !B.text.trim()) close(); } }), card);
    if (keepY) card.scrollTop = keepY;
    if (document.activeElement === document.body || !B.el.contains(document.activeElement)) {
      const f = card.querySelector(done ? "[data-act=mc-retry], [data-act=mc-done]" : ".r4mc-ta"); if (f && !run) try { f.focus({ preventScroll: true }); } catch (e) {}
    }
  }
  function skipWords() {
    const sk = B.o.items.filter((i) => (B.res.get(i.id) || {}).already);
    return sk.length ? nw(`Not sent again, as ${sk.length === 1 ? "it was" : "they were"} answered already: ${sk.map((i) => "“" + short(i.title) + "”").join(", ")}.`) : "";
  }
  async function send() {
    const o = B.o; if (!o || B.phase === "run") return;
    const text = B.text.trim().slice(0, o.max || 4000);
    if (!text) { const m = B.el.querySelector(".r4mc-msg"); if (m) { m.className = "r4mc-msg err"; m.textContent = "Write the comment first."; } return; }
    if (o.refuse) return;
    if (o.before) { let go = false; try { go = await o.before(); } catch (e) {} if (!go || !B.el) return; }      // the client's name, asked once
    B.text = text; B.lockText = true;
    await runList(o.items);
  }
  async function retry() {
    const o = B.o; if (!o || B.phase === "run") return;
    let list = failed(); if (!list.length) return;
    if (o.recheck) { B.phase = "run"; B.k = 0; B.n = 0; draw(); try { list = await o.recheck(list, B.res); } catch (e) {} }
    await runList(list);
  }
  async function runList(list) {
    const o = B.o;
    B.phase = "run"; B.k = 0; B.n = list.length; draw();
    for (const it of list) {
      if (!B.o) return;
      B.k++; draw();
      let r = null;
      try { r = await o.save(it, B.text, B.variant); } catch (e) { r = { ok: false, why: "it didn't save" }; }
      B.res.set(it.id, r || { ok: false, why: "it didn't save" });
      draw();
    }
    B.phase = "done";
    if (o.settle) { try { await o.settle(); } catch (e) {} }
    draw();
  }

  // ---------- our team ----------
  // the page's own workRun, once per piece; what it says in its message at the bottom tells how it went (as r4_tv.js's
  // "select several" reads it)
  async function teamSave(p, text) {
    for (let t = 0; t < 100 && W.busy; t++) await sleep(100);      // the page saves one thing at a time
    const toast = document.getElementById("toast");
    if (toast) toast.textContent = "";
    const now = (W.items || []).find((x) => x.id === p.id) || p;
    try { await workRun("comment", [now], { comment: text }); } catch (e) {}
    const told = ((toast && toast.textContent) || "").trim();
    if (!told) return { ok: false, why: "nothing happened" };
    if (/^Nothing to do/.test(told)) return { ok: false, why: "it had already moved on", already: true };
    if (/^That stopped/.test(told)) return { ok: false, why: told.replace(/^That stopped part-way:\s*/, "").replace(/\.\s*\d+ of \d+ saved\.?.*$/, "") || "it didn't save" };
    if (/didn.t save/.test(told)) return { ok: false, why: "it didn't save" };
    return { ok: true };
  }
  const teamCan = (i) => { try { return !!i && !i.dropped_at && WACT.comment.can(i); } catch (e) { return false; } };
  function team(pieces, o) {
    o = o || {};
    if (!teamView()) return;
    const items = pieces.filter(teamCan), left = pieces.filter((i) => !teamCan(i)).map((i) => ({ title: i.title, why: i.dropped_at ? "it is dropped" : "it is approved already" }));
    if (!items.length) return;
    const atClient = items.filter((i) => i.stage === "needs_client").length;
    open({ mode: "team", items, left, max: 5000, save: teamSave,
      hint: `A comment counts as a change: each piece goes back to the team (Work in progress), and the session that made it is told. Each piece gets its own note, as if you wrote it on that piece.`,
      warn: atClient ? `${atClient === 1 ? "One of them is" : atClient + " of them are"} with ${cname()} for review right now. A comment takes ${atClient === 1 ? "it" : "them"} back to the team.` : "",
      before: async () => { document.body.classList.add("r4tv-running"); return true; },
      settle: async () => { document.body.classList.remove("r4tv-running"); try { hideToast(); } catch (e) {} },
      finish: (sent, bad) => { try { o.after && o.after(sent, bad); } catch (e) { console.warn("R4MC after", e); } } });
  }

  // ---------- a client: Select multiple on Content ----------
  const CS = { on: false, ids: new Set(), msg: "", t: 0 };
  const content = () => document.querySelector("#app > .r4p-content");
  const clientSide = () => document.body.classList.contains("r4") && !teamView() && !!content();
  const pieceOf = (id) => { try { return R4D.piece(id); } catch (e) { return null; } };
  const canAnswer = (p) => !!(p && p.waiting && p.it && !p.panel && !String(p.id).startsWith("demo-"));
  const tileId = (t) => (t.dataset.chain ? null : t.dataset.id || t.dataset.fid || null);
  function cStart() { CS.on = true; CS.ids.clear(); CS.msg = ""; document.body.classList.add("r4mc-picking"); try { document.querySelectorAll(".r4p-hv").forEach((x) => x.remove()); } catch (e) {} decorate(); }
  function cEnd() { CS.on = false; CS.ids.clear(); CS.msg = ""; document.body.classList.remove("r4mc-picking"); document.getElementById("r4mc-bar")?.remove(); decorate(); }
  function shownAnswerable() { const c = content(); if (!c) return []; return [...new Set([...c.querySelectorAll(".r4p-tile")].filter((t) => !t.hidden && t.offsetParent !== null).map(tileId).filter((id) => id && canAnswer(pieceOf(id))))]; }
  function decorate() {
    if (DR.live) return;          // a drag paints the ticks itself until the mouse is let go
    const c = content();
    if (!c || teamView()) { if (CS.on && !c) cEnd(); return; }
    const anyWait = (() => { try { return R4D.pieces().some(canAnswer); } catch (e) { return false; } })();
    // the button at the top, beside the title (as on our own Content)
    const top = c.querySelector(":scope > .r4p-top");
    let tb = top && top.querySelector(":scope > .r4mc-topb");
    if (top && (anyWait || CS.on)) {
      if (!tb) { tb = E("div", { class: "r4mc-topb" }); top.append(tb); }
      const all = shownAnswerable(), allOn = all.length && all.every((id) => CS.ids.has(id));
      const want = CS.on ? `on|${allOn}|${all.length}` : "off";
      if (tb.dataset.st !== want) {
        tb.dataset.st = want;
        tb.replaceChildren(...(!CS.on ? [E("button", { type: "button", class: "r4p-fchip r4mc-selb", "data-act": "mc-select", onclick: cStart }, "Select multiple")]
          : [E("button", { type: "button", class: "r4p-fchip", "data-act": "mc-all", disabled: !all.length, onclick: () => { const a = shownAnswerable(), on = a.length && a.every((id) => CS.ids.has(id)); a.forEach((id) => (on ? CS.ids.delete(id) : CS.ids.add(id))); CS.msg = ""; decorate(); } },
              allOn ? "Untick all" : "Select all waiting for you"),
            E("button", { type: "button", class: "r4p-fchip r4mc-selx", "data-act": "mc-end", onclick: cEnd }, "Cancel")]));
      }
    } else if (tb) tb.remove();
    // the tiles: a tick on each piece waiting for an answer; the others are dimmed and cannot be ticked
    c.querySelectorAll(".r4p-tile").forEach((t) => {
      const id = tileId(t), ok = CS.on && id && canAnswer(pieceOf(id)), on = ok && CS.ids.has(id);
      t.classList.toggle("r4mc-pick", !!ok); t.classList.toggle("r4mc-no", CS.on && !ok); t.classList.toggle("r4mc-on", !!on);
      if (CS.on && ok) { if (t.getAttribute("aria-pressed") !== String(!!on)) t.setAttribute("aria-pressed", String(!!on)); } else if (t.hasAttribute("aria-pressed") && !t.closest(".r4tv-content")) t.removeAttribute("aria-pressed");
      const pic = t.firstElementChild;
      let tk = pic && pic.querySelector(":scope > .r4mc-tick");
      if (ok && pic) {
        if (!tk) { tk = E("span", { class: "r4mc-tick", "aria-hidden": "true" }); pic.append(tk); }
        const want = on ? "1" : "0";
        if (tk.dataset.on !== want) { tk.dataset.on = want; tk.classList.toggle("on", on); tk.innerHTML = on ? '<svg viewBox="0 0 16 16"><path d="m3.5 8.4 3 3 6-6.4"/></svg>' : ""; }
      } else if (tk) tk.remove();
    });
    for (const id of [...CS.ids]) if (!canAnswer(pieceOf(id))) CS.ids.delete(id);
    bar();
  }
  function bar() {
    let b = document.getElementById("r4mc-bar");
    if (!CS.on || !content()) { if (b) b.remove(); return; }
    const n = CS.ids.size;
    const want = `${n}|${CS.msg}|${!!B.el}`;
    if (b && b.dataset.st === want) return;
    if (!b) { b = E("div", { id: "r4mc-bar", class: "r4mc-bar", role: "region", "aria-label": "Act on the ticked pieces", "aria-live": "polite" }); document.body.append(b); }
    b.dataset.st = want;
    b.replaceChildren(E("b", { class: "r4mc-barn", text: n ? `${n} selected` : "Tick the pieces you want to comment on" }),
      E("div", { class: "r4mc-bara" },
        E("button", { type: "button", class: "r4mc-btn r4mc-main", "data-act": "bulk-comment", disabled: !n, onclick: cComment }, n ? `Comment on ${n}` : "Comment on all"),
        E("button", { type: "button", class: "r4mc-btn", "data-act": "mc-bar-cancel", onclick: cEnd }, "Cancel")),
      ...(CS.msg ? [E("p", { class: "r4mc-barw", text: nw(CS.msg) })] : []));
  }
  function say(m) { CS.msg = m; bar(); clearTimeout(CS.t); CS.t = setTimeout(() => { if (CS.msg === m) { CS.msg = ""; bar(); } }, 6000); }
  // a press on a tile while ticking ticks it (and never opens it); the grown tile never shows
  document.addEventListener("click", (e) => {
    if (!CS.on) return;
    if (DR.eat) { DR.eat = false; e.preventDefault(); e.stopImmediatePropagation(); return; }          // the click that ends a drag
    const t = e.target && e.target.closest && e.target.closest("#app > .r4p-content .r4p-tile"); if (!t) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (B.el) return;
    if (t.dataset.chain) { say("An email series can't be ticked here. Open it to answer each email."); return; }
    const id = tileId(t), p = pieceOf(id);
    if (!canAnswer(p)) { say(p && p.panel ? "Documents are answered in their own card, one at a time." : "Only pieces waiting for your answer can be ticked."); return; }
    CS.ids.has(id) ? CS.ids.delete(id) : CS.ids.add(id); CS.msg = ""; decorate();
  }, true);
  ["mouseenter", "mouseover", "mousemove"].forEach((ev) => document.addEventListener(ev, (e) => {
    if (!CS.on) return; const t = e.target && e.target.closest && e.target.closest("#app > .r4p-content .r4p-tile"); if (t) e.stopImmediatePropagation();
  }, true));
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !CS.on || B.el) return;
    const m = document.getElementById("modal"); if (m && !m.hidden) return;
    try { if (window.R4C && R4C.isOpen && R4C.isOpen()) return; } catch (x) {}
    e.preventDefault(); cEnd();
  });
  async function cRefresh() {
    try { R4D.reload(); } catch (e) {}
    try { await load({ quiet: true }); } catch (e) {}
    try { await R4D.ready(); } catch (e) {}
    try { window.R4 && R4.refresh && R4.refresh(); } catch (e) {}
  }
  function cComment() {
    const items = [...CS.ids].map(pieceOf).filter(canAnswer).map((p) => ({ id: p.id, title: p.title }));
    if (!items.length) return;
    open({ mode: "client", items, max: 4000,
      refuse: clientPreview() ? "This is the client view, so nothing is sent from here." : "",
      hint: "Each piece gets the same comment, as if you wrote it on each one. A comment asks us to look at the piece again.",
      before: async () => { try { const n = await askName(false); return !!n; } catch (e) { return false; } },
      save: async (it, text, variant) => {
        let r = null; try { r = await R4C.quick(it.id, variant === "change" ? "change" : "comment", { comment: text }); } catch (e) {}
        if (r && r.ok) return { ok: true };
        // R4C.quick refreshes the page after each answer; wait for it before the next one, as one answer at a time does
        const m = String((r && r.msg) || "");
        return { ok: false, why: /didn.t send/i.test(m) || !m ? "it didn't reach us" : /just updated/i.test(m) ? "it was just updated: open it to see the new version" : m.replace(/\s*Please.*$/, "").replace(/\.$/, "") };
      },
      recheck: async (list, res) => {          // a piece that is no longer waiting was answered after all: never send it twice
        await cRefresh();
        return list.filter((it) => { const ok = canAnswer(pieceOf(it.id)); if (!ok) res.set(it.id, { ok: false, already: true, why: "answered already" }); return ok; });
      },
      settle: cRefresh,
      finish: (sent) => { sent.forEach((id) => CS.ids.delete(id)); if (!CS.ids.size) cEnd(); else decorate(); } });
    bar();
  }
  // Content is drawn again often (an answer, a filter, the library arriving): the ticks and the bar follow it
  let queued = false;
  const mo = new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; try { if (CS.on || content()) decorate(); else if (CS.on) cEnd(); } catch (e) {} }); });
  const watch = () => { const app = document.getElementById("app"); if (app) mo.observe(app, { childList: true, subtree: true }); else setTimeout(watch, 300); };
  watch();
  addEventListener("popstate", () => { if (CS.on && !content()) cEnd(); });

  // ---------- drag a box over the tiles (Lee, 2 Dec 2026: "click and drag the mouse over several cards to select them") ----------
  // Mouse or trackpad only, while Select multiple is on (our team's Content, or a client's Content). Pressing on a tile or on
  // empty space and moving draws a light box; every tile it touches is ticked as it goes (a client: only pieces they may
  // answer); letting go keeps them. It always ADDS to what is ticked (with or without Shift / Ctrl): the mode is "select
  // multiple", and a press-and-drag that wiped an earlier choice would surprise. A plain click still ticks or unticks one
  // tile. The page scrolls when the pointer nears the top or bottom edge. Touch is left alone, so a finger still scrolls.
  const DR = { on: false, live: false, x0: 0, y0: 0, x: 0, y: 0, sc: null, base: null, hit: new Set(), box: null, raf: 0, kind: "", root: null, eat: false };
  function dragMode() {
    try { if (teamView() && window.R4TV && R4TV.on() && R4TV.select().on && R4TV.select().phase !== "run") { const r = document.querySelector("#work.r4tv-content"); return r ? { kind: "team", root: r } : null; } } catch (e) {}
    if (CS.on && clientSide() && !B.el) return { kind: "client", root: content() };
    return null;
  }
  function scroller(el) {
    for (let n = el && el.parentElement; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n).overflowY; if ((s === "auto" || s === "scroll") && n.scrollHeight > n.clientHeight + 2) return n; }
    return document.scrollingElement || document.documentElement;
  }
  const scTop = () => (DR.sc ? DR.sc.scrollTop : 0);
  function tilesOf() {
    if (DR.kind === "team" && !DR.root.isConnected) DR.root = document.querySelector("#work.r4tv-content") || DR.root;          // [A4] the page drew again
    if (DR.kind === "client" && !DR.root.isConnected) DR.root = content() || DR.root;
    if (DR.kind === "team") return [...DR.root.querySelectorAll(".wt[data-id]")].map((t) => ({ t, id: t.dataset.id, el: t.querySelector(".r4tv-pic") || t }));
    return [...DR.root.querySelectorAll(".r4p-tile")].filter((t) => !t.dataset.chain && t.offsetParent !== null).map((t) => ({ t, id: tileId(t), el: t.firstElementChild || t })).filter((x) => x.id && canAnswer(pieceOf(x.id)));
  }
  function dragPaint() {
    const top = Math.min(DR.y0, DR.y + scTop()) - scTop(), bot = Math.max(DR.y0, DR.y + scTop()) - scTop(), l = Math.min(DR.x0, DR.x), r = Math.max(DR.x0, DR.x);
    Object.assign(DR.box.style, { left: l + "px", top: top + "px", width: r - l + "px", height: bot - top + "px" });
    DR.hit = new Set();
    for (const x of tilesOf()) {
      const b = x.el.getBoundingClientRect();
      const on = b.right >= l && b.left <= r && b.bottom >= top && b.top <= bot;
      if (on) DR.hit.add(x.id);
      const show = on || DR.base.has(x.id);
      if (DR.kind === "team") {
        x.t.classList.toggle("r4tv-on", show);
        const tk = x.t.querySelector(".r4tv-tick"); if (tk && tk.classList.contains("on") !== show) { tk.classList.toggle("on", show); tk.innerHTML = show ? '<svg viewBox="0 0 16 16"><path d="m3.5 8.4 3 3 6-6.4"/></svg>' : ""; }
      } else {
        x.t.classList.toggle("r4mc-on", show);
        const tk = x.t.firstElementChild && x.t.firstElementChild.querySelector(":scope > .r4mc-tick");
        if (tk && tk.classList.contains("on") !== show) { tk.classList.toggle("on", show); tk.dataset.on = show ? "1" : "0"; tk.innerHTML = show ? '<svg viewBox="0 0 16 16"><path d="m3.5 8.4 3 3 6-6.4"/></svg>' : ""; }
      }
    }
    const n = new Set([...DR.base, ...DR.hit]).size;
    DR.box.dataset.n = String(n);
  }
  function dragTick() {
    DR.raf = 0; if (!DR.live) return;
    const edge = 56, vh = innerHeight; let dy = 0;
    if (DR.y < edge) dy = -Math.ceil((edge - DR.y) / 4); else if (DR.y > vh - edge) dy = Math.ceil((DR.y - (vh - edge)) / 4);
    if (dy && DR.sc) { const before = DR.sc.scrollTop; DR.sc.scrollTop += dy; if (DR.sc.scrollTop !== before) dragPaint(); }
    if (dy) DR.raf = requestAnimationFrame(dragTick);
  }
  // [A4, Lee 2 Dec 2026] "drag to select without pressing Select multiple first": on the review wall and Content (our team's
  // and a client's), pressing the mouse on EMPTY space between or beside the tiles and dragging a box starts selecting
  // straight away, exactly as if Select multiple had been pressed first. A press on a tile (its picture) only starts a box
  // while Select multiple is already on, so opening a tile, selecting text and the browser's own picture drag stay as they
  // were. A move under 8 px is a click. Mouse only (touch keeps what it has).
  function idleMode() {
    try {
      if (teamView() && window.R4TV && R4TV.on() && R4TV.canSelect && R4TV.canSelect() && !R4TV.select().on) { const r = document.querySelector("#work.r4tv-content"); return r ? { kind: "team", root: r } : null; }
    } catch (e) {}
    if (!CS.on && clientSide() && !B.el) {
      let any = false; try { any = R4D.pieces().some(canAnswer); } catch (e) {}
      if (any) return { kind: "client", root: content() };
    }
    return null;
  }
  const NOT_EMPTY = "button, a, input, textarea, select, label, [contenteditable], .r4tv-bar, #r4mc-bar, .r4rail, .r4p-top, .r4p-filters, .r4p-views, .r4tv-types, .r4m-types, .r4p-ftasks, .r4m-bar, .r4p-rowh, .r4p-lith, .r4p-meta, .r4p-tile, .wt, .r4p-empty, .r4m-empty, .r4p-above, p, h1, h2, h3, b, small";
  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    let m = dragMode(), idle = false;
    if (!m) {
      const im = idleMode();
      if (!im || !im.root || !im.root.contains(e.target) || (e.target.closest && e.target.closest(NOT_EMPTY))) return;
      m = im; idle = true;
    }
    if (!m || !m.root || !m.root.contains(e.target)) return;
    if (idle) {          // not yet selecting: wait for the move (no preventDefault, so a plain click stays a plain click)
      Object.assign(DR, { on: true, live: false, idle: true, x0: e.clientX, y0: 0, x: e.clientX, y: e.clientY, kind: m.kind, root: m.root, sc: scroller(m.root), hit: new Set() });
      DR.y0 = e.clientY + scTop();
      return;
    }
    if (e.target.closest(".r4rail")) return;
    // only a tile or empty space starts it: not the buttons, filters, search box or the bars
    const tgt = e.target.closest("button, a, input, textarea, select, label, [contenteditable], .r4tv-bar, #r4mc-bar");
    const onTile = m.kind === "team" ? e.target.closest(".wt[data-id] .r4tv-pic") : e.target.closest(".r4p-tile");
    if (tgt && !onTile) return;
    if (m.kind === "team" && e.target.closest(".r4p-top, .r4p-filters, .r4p-views, .r4tv-types")) return;
    if (m.kind === "client" && e.target.closest(".r4p-top, .r4p-filters, .r4p-views, .r4m-types, .r4p-ftasks")) return;
    Object.assign(DR, { on: true, live: false, idle: false, x0: e.clientX, y0: 0, x: e.clientX, y: e.clientY, kind: m.kind, root: m.root, sc: scroller(m.root), hit: new Set() });
    DR.y0 = e.clientY + scTop();
    e.preventDefault();          // no text selection, no dragging of the picture
  }, true);
  addEventListener("pointermove", (e) => {
    if (!DR.on || e.pointerType !== "mouse") return;
    DR.x = e.clientX; DR.y = e.clientY;
    if (!DR.live) {
      if (Math.hypot(DR.x - DR.x0, DR.y + scTop() - DR.y0) < 8) return;          // [A4] under 8 px is a click
      if (DR.idle) {          // [A4] the box starts: Select multiple goes on first, as if it had been pressed
        DR.idle = false;
        if (DR.kind === "team") { try { R4TV.selStart(); } catch (x) {} DR.root = document.querySelector("#work.r4tv-content") || DR.root; if (!(window.R4TV && R4TV.select().on)) { DR.on = false; return; } }
        else { cStart(); if (!CS.on) { DR.on = false; return; } }
      }
      DR.live = true;
      DR.base = new Set(DR.kind === "team" ? R4TV.select().ids : CS.ids);
      DR.box = E("div", { class: "r4mc-lasso", "aria-hidden": "true" }); document.body.append(DR.box);
      document.body.classList.add("r4mc-dragging");
      try { window.getSelection().removeAllRanges(); } catch (x) {}
    }
    e.preventDefault();
    dragPaint();
    if (!DR.raf) DR.raf = requestAnimationFrame(dragTick);
  }, { capture: true, passive: false });
  function dragEnd(commit) {
    if (!DR.on) return;
    const was = DR.live; DR.on = false; DR.live = false;
    if (DR.raf) cancelAnimationFrame(DR.raf); DR.raf = 0;
    if (DR.box) DR.box.remove(); DR.box = null;
    document.body.classList.remove("r4mc-dragging");
    if (!was) return;
    DR.eat = true; setTimeout(() => { DR.eat = false; }, 0);          // the click that ends a drag is not a tick
    const add = commit ? [...DR.hit] : [];
    if (DR.kind === "team") { try { R4TV.selAdd(add); } catch (x) {} }
    else { add.forEach((id) => CS.ids.add(id)); CS.msg = ""; decorate(); }
  }
  addEventListener("pointerup", (e) => { if (DR.on && e.pointerType === "mouse") dragEnd(true); }, true);
  addEventListener("pointercancel", () => dragEnd(true), true);
  addEventListener("blur", () => dragEnd(true));
  document.addEventListener("click", (e) => { if (DR.eat) { DR.eat = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener("dragstart", (e) => { if (DR.on) e.preventDefault(); }, true);

  window.R4MC = { team, open, close: () => close(true), state: () => ({ open: !!B.el, phase: B.phase, k: B.k, n: B.n, variant: B.variant, sent: sentN(), res: Object.fromEntries(B.res) }),
    client: { on: () => CS.on, ids: () => [...CS.ids], start: cStart, end: cEnd }, drag: () => ({ on: DR.on, live: DR.live, hit: [...DR.hit] }) };
})();
