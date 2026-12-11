/* Client Studio: Website (builder E, 11 Dec 2026; BRIEF_parallel_build_2026-12-11.md).
   Lee, 11 Dec 2026: "a 'website' page, that tracks website performance on google search engine if possible".
   How the client's website does in Google search: the last 28 days against the 28 before (clicks through from Google,
   times shown, average position), one chart of every day, the searches that brought people, the pages they landed on,
   phone or computer, and Google's own speed test of the home page when we have it.
   The page only reads one summary per client per day through get_website (setup_59_website_page.sql), behind the
   setup_32 gate: a signed-in editor, or a person with the Website page switched on. No Google key is ever here, and no
   figure is made up here: no summary means "Not connected yet".
   One global: window.M7Web (summary(ctx) for the Dashboard). Classes start with ws-. No browser storage is used. */
(function () {
  "use strict";
  const cache = new Map();             // client code -> { at, data }
  const FRESH_MS = 60000;
  const SVG = "http://www.w3.org/2000/svg";

  // ---------- small helpers ----------
  const nf = (n) => (n == null ? "–" : Math.round(n).toLocaleString("en-GB"));
  const pos = (n) => (n == null ? "–" : (Math.round(n * 10) / 10).toFixed(1));
  const day = (d) => new Date(d + "T12:00:00");
  const dshort = (d) => (d ? day(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");
  const dlong = (d) => (d ? day(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "");
  const stamp = (iso) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const times = (n, one, many) => `${nf(n)} ${n === 1 ? one : many}`;
  function s(tag, attrs, ...kids) {      // an SVG element (ctx.h makes HTML only)
    const el = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k === "text") el.textContent = v; else el.setAttribute(k, v); }
    for (const kid of kids.flat()) if (kid) el.append(kid);
    return el;
  }
  // against the 28 days before, in plain words. For clicks and times shown, more is better.
  function change(now, prev) {
    if (now == null || prev == null) return null;
    if (prev === 0) return now > 0 ? { t: "none in the 28 days before", dir: 0 } : { t: "no change", dir: 0 };
    const p = Math.round(((now - prev) / prev) * 100);
    if (p === 0) return { t: "about the same as the 28 days before", dir: 0 };
    return { t: `${p > 0 ? "up" : "down"} ${Math.abs(p)}% on the 28 days before`, dir: p > 0 ? 1 : -1, good: p > 0 };
  }
  // position: a SMALLER number is better, so the words say which way the site moved in Google's list
  function moved(now, prev) {
    if (now == null || prev == null) return null;
    const d = Math.round((prev - now) * 10) / 10;      // + = closer to the top
    if (d === 0) return { t: "same place as the 28 days before", dir: 0 };
    const n = Math.abs(d).toFixed(1), w = Math.abs(d) === 1 ? "place" : "places";
    return d > 0 ? { t: `moved up ${n} ${w} (was ${pos(prev)})`, dir: 1, good: true } : { t: `moved down ${n} ${w} (was ${pos(prev)})`, dir: -1, good: false };
  }
  async function getData(ctx, force) {
    const k = ctx.code + "|" + (ctx.token || "") + "|" + (ctx.team ? "t" : "c");
    const c = cache.get(k);
    if (!force && c && Date.now() - c.at < FRESH_MS) return c.data;
    const data = await ctx.rpc("get_website", { p_token: ctx.token || null, p_client_code: ctx.code });
    cache.set(k, { at: Date.now(), data });
    return data;
  }

  // ---------- pieces ----------
  function tile(h, value, label, what, chg) {
    return h("div", { class: "ws-fig" },
      h("div", { class: "ws-fig-v", text: value }),
      h("div", { class: "ws-fig-l", text: label }),
      chg ? h("div", { class: "ws-fig-c" + (chg.dir ? (chg.good ? " ws-good" : " ws-bad") : "") }, chg.dir ? h("span", { class: "ws-arrow", "aria-hidden": "true", text: chg.dir > 0 ? "▲ " : "▼ " }) : null, chg.t) : null,
      what ? h("div", { class: "ws-fig-s", text: what }) : null);
  }
  function section(h, id, title, lede, ...kids) {
    return h("section", { class: "ws-sec", id: "ws-" + id, "data-sec": id },
      h("h2", { class: "ws-h2", text: title }), lede ? h("p", { class: "ws-lede", text: lede }) : null, ...kids);
  }
  const niceMax = (m) => { if (m <= 4) return 4; const p = Math.pow(10, Math.floor(Math.log10(m))); const f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 4 ? 4 : f <= 5 ? 5 : f <= 8 ? 8 : 10) * p; };
  const tick = (n) => (n >= 10000 ? (n / 1000).toLocaleString("en-GB", { maximumFractionDigits: 1 }) + "K" : nf(n));

  // ---------- the chart: one line, every day. A switch picks clicks or times shown (never two scales on one chart). ----------
  const MEASURES = { clicks: { title: "Clicks through from Google", one: "click", many: "clicks" }, impressions: { title: "Times shown in Google", one: "time shown", many: "times shown" } };
  function chart(h, f) {
    const days = f.daily || [];
    if (!days.length) return null;
    let key = "clicks", at = -1;
    const box = h("div", { class: "ws-plot", tabindex: "0" }), cap = h("figcaption", { class: "ws-chart-t" }), tip = h("div", { class: "ws-tip", hidden: true });
    const from28 = f.periods?.last28?.from;
    const sw = h("div", { class: "ws-switch", role: "group", "aria-label": "What the chart shows" }, ...Object.keys(MEASURES).map((k) =>
      h("button", { type: "button", class: "ws-chip", "data-k": k, "aria-pressed": String(k === key), onclick: () => { key = k; at = -1; draw(); } }, MEASURES[k].title)));
    function draw() {
      const M = MEASURES[key], vals = days.map((d) => d[key] || 0), top = Math.max(...vals), max = niceMax(top);
      sw.querySelectorAll(".ws-chip").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === key)));
      cap.replaceChildren(h("b", { text: M.title + ", each day" }), h("span", { text: ` · ${dshort(days[0].day)} to ${dshort(days[days.length - 1].day)} · highest ${nf(top)}` }));
      const W = Math.max(280, Math.round(box.clientWidth || 640)), H = W < 480 ? 190 : 230, L = 40, R = 14, T = 16, B = 26, pw = W - L - R, ph = H - T - B;
      const x = (i) => L + (days.length === 1 ? pw / 2 : (i / (days.length - 1)) * pw), y = (v) => T + ph - (v / max) * ph;
      const g = s("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: "ws-svg", role: "img",
        "aria-label": `${M.title} each day, ${dlong(days[0].day)} to ${dlong(days[days.length - 1].day)}. Highest ${nf(top)}, latest ${nf(vals[vals.length - 1])}. The table under the chart has every day.` });
      const i28 = from28 ? days.findIndex((d) => d.day >= from28) : -1;
      if (i28 > 0) {      // a quiet band behind the 28 days the figures above talk about
        g.append(s("rect", { class: "ws-band", x: x(i28), y: T, width: x(days.length - 1) - x(i28), height: ph }),
          s("text", { class: "ws-axis", x: x(i28) + 6, y: T + 13, text: W < 480 ? "last 28 days" : "the last 28 days" }));
      }
      for (const t of [0, max / 2, max]) g.append(s("line", { class: "ws-grid", x1: L, x2: W - R, y1: y(t), y2: y(t) }), s("text", { class: "ws-axis", x: L - 6, y: y(t) + 4, "text-anchor": "end", text: tick(t) }));
      const marks = new Set([0, days.length - 1]);
      const room = W < 480 ? 58 : 70;      // a month label only where it has room: never on top of the first or last date
      days.forEach((d, i) => { if (d.day.endsWith("-01") && x(i) - x(0) > room && x(days.length - 1) - x(i) > room) marks.add(i); });
      for (const i of marks) g.append(s("text", { class: "ws-axis", x: x(i), y: H - 7, "text-anchor": i === 0 ? "start" : i === days.length - 1 ? "end" : "middle", text: dshort(days[i].day) }));
      const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
      if (days.length > 1) g.append(s("path", { class: "ws-area", d: `M${x(0)},${y(0)} L${pts.join(" L")} L${x(days.length - 1)},${y(0)} Z` }), s("path", { class: "ws-line", d: "M" + pts.join(" L") }));
      const cross = s("line", { class: "ws-cross", y1: T, y2: T + ph, visibility: "hidden" }), dot = s("circle", { class: "ws-dot", r: 5, cx: x(days.length - 1), cy: y(vals[vals.length - 1]) });
      g.append(cross, dot);
      const show = (i) => {
        at = Math.max(0, Math.min(days.length - 1, i));
        const d = days[at];
        cross.setAttribute("x1", x(at)); cross.setAttribute("x2", x(at)); cross.setAttribute("visibility", "visible");
        dot.setAttribute("cx", x(at)); dot.setAttribute("cy", y(vals[at]));
        tip.replaceChildren(h("b", { text: times(vals[at], M.one, M.many) }), h("span", { text: dlong(d.day) }));
        tip.hidden = false; tip.style.left = Math.min(Math.max((x(at) / W) * 100, 16), 84) + "%";
      };
      const hide = () => { at = -1; tip.hidden = true; cross.setAttribute("visibility", "hidden"); dot.setAttribute("cx", x(days.length - 1)); dot.setAttribute("cy", y(vals[vals.length - 1])); };
      const near = (e) => { const r = g.getBoundingClientRect(); return Math.round((((e.clientX - r.left) / r.width) * W - L) / (pw || 1) * (days.length - 1)); };
      g.addEventListener("pointermove", (e) => show(near(e))); g.addEventListener("pointerdown", (e) => show(near(e)));
      g.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hide(); });
      box.onkeydown = (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); show((at < 0 ? days.length - 1 : at) + (e.key === "ArrowLeft" ? -1 : 1)); } else if (e.key === "Escape") hide(); };
      box.onblur = hide;
      box.setAttribute("aria-label", `${M.title}, each day. Use the left and right arrow keys to read a day.`);
      box.replaceChildren(g, tip);
    }
    const table = h("details", { class: "ws-more" }, h("summary", { text: "See every day as a table" }),
      h("div", { class: "ws-scroll" }, h("table", { class: "ws-table" },
        h("thead", {}, h("tr", {}, h("th", { text: "Day" }), h("th", { text: "Clicks" }), h("th", { text: "Times shown" }), h("th", { text: "Position" }))),
        h("tbody", {}, ...days.slice().reverse().map((d) => h("tr", {}, h("td", { text: dlong(d.day) }), h("td", { text: nf(d.clicks) }), h("td", { text: nf(d.impressions) }), h("td", { text: pos(d.position) })))))));
    const fig = h("figure", { class: "ws-chart ws-card" }, h("div", { class: "ws-chart-top" }, cap, sw), box, table);
    let seen = 0, was = false;
    // [fixes, 11 Dec 2026, review finding 11] no unmount hook in the panel contract: let go once the chart has left the page
    const ro = new ResizeObserver(() => { if (!box.isConnected) { if (was) ro.disconnect(); return; } was = true; const w = Math.round(box.clientWidth); if (w && w !== seen) { seen = w; draw(); } });
    ro.observe(box);
    return fig;
  }

  // ---------- the sections ----------
  function headline(h, f) {
    const t = f.totals?.last28, p = f.totals?.prev28, per = f.periods?.last28;
    if (!t) return null;
    const young = f.first_day && per && f.first_day > per.from;
    const lede = `${dshort(young ? f.first_day : per.from)} to ${dshort(per.to)}.` + (young ? ` Google only has figures for this website since ${dshort(f.first_day)}, so there is nothing to compare with yet.` : p ? ` "Up" and "down" compare with the 28 days before.`
      : f.first_day ? ` Google only has figures for this website since ${dshort(f.first_day)}, so there is not a whole 28 days before to compare with yet.` : " There is nothing to compare with yet.");
    return section(h, "now", young ? "Since Google started counting" : "The last 28 days", lede,
      h("div", { class: "ws-figs" },
        tile(h, nf(t.clicks), "clicks through from Google", "Each time someone chose your website in Google's results.", p ? change(t.clicks, p.clicks) : null),
        tile(h, nf(t.impressions), "times shown in Google", "Each time your website appeared in someone's search results.", p ? change(t.impressions, p.impressions) : null),
        tile(h, pos(t.position), "average position", "Where you sit in Google's list, on average over every search you showed up for. 1 is the very top, and the first page usually ends around 10. A smaller number is better.", p ? moved(t.position, p.position) : null)));
  }
  function listSection(h, id, title, lede, rows, firstCol, cell, hasPrev, phone) {
    if (!rows.length) return section(h, id, title, lede, h("div", { class: "ws-card ws-empty", text: "Nothing to show for the last 28 days yet." }));
    const before = (r) => (r.prev ? nf(r.prev.clicks) : "new");
    const body = phone
      ? h("div", { class: "ws-rows" }, ...rows.map((r) => h("div", { class: "ws-row" }, h("div", { class: "ws-row-n" }, cell(r)),
          h("div", { class: "ws-row-f", text: `${times(r.clicks, "click", "clicks")}${hasPrev ? ` (${r.prev ? before(r) + " before" : "new"})` : ""} · shown ${times(r.impressions, "time", "times")} · position ${pos(r.position)}` }))))
      : h("table", { class: "ws-table" },
          h("thead", {}, h("tr", {}, h("th", { text: firstCol }), h("th", { text: "Clicks" }), hasPrev ? h("th", { text: "28 days before" }) : null, h("th", { text: "Times shown" }), h("th", { text: "Position" }))),
          h("tbody", {}, ...rows.map((r) => h("tr", {}, h("td", {}, cell(r)), h("td", { text: nf(r.clicks) }), hasPrev ? h("td", { class: r.prev ? null : "ws-new", text: before(r) }) : null, h("td", { text: nf(r.impressions) }), h("td", { text: pos(r.position) })))));
    return section(h, id, title, lede, h("div", { class: "ws-card" }, body));
  }
  function searches(h, f, phone) {
    return listSection(h, "searches", "What people searched to find you",
      "The searches that brought the most clicks in the last 28 days. Google leaves out rare searches to protect people's privacy, so these do not add up to the total above.",
      f.queries || [], "Search", (r) => h("span", { class: "ws-q", text: r.query }), !!f.totals?.prev28, phone);
  }
  const pageName = (r) => (r.path === "/" || !r.path ? "Home page" : decodeSafe(r.path));
  function decodeSafe(p) { try { return decodeURI(p); } catch (e) { return p; } }
  function pages(h, f, phone) {
    return listSection(h, "pages", "Your pages people land on",
      "The pages of your website people arrived on from Google, last 28 days. Position here is that page's own place in Google's list.",
      f.pages || [], "Page", (r) => (/^https?:\/\//i.test(r.page || "") ? h("a", { class: "ws-link", href: r.page, target: "_blank", rel: "noopener noreferrer", text: pageName(r) }) : h("span", { text: pageName(r) })), !!f.totals?.prev28, phone);
  }
  const DEVICE = { MOBILE: "Phone", DESKTOP: "Computer", TABLET: "Tablet" };
  function devices(h, f) {
    const list = (f.devices || []).filter((d) => d.share != null);
    if (!list.length) return null;
    return section(h, "devices", "Phone or computer", "What people were using when they clicked through, last 28 days.",
      h("div", { class: "ws-card ws-devs" }, ...list.map((d) => h("div", { class: "ws-dev" },
        h("div", { class: "ws-dev-n", text: DEVICE[d.device] || d.device }),
        h("div", { class: "ws-dev-track", "aria-hidden": "true" }, h("div", { class: "ws-dev-bar", style: `width:${Math.max(d.share * 100, d.clicks ? 1 : 0)}%` })),
        h("div", { class: "ws-dev-v" }, h("b", { text: Math.round(d.share * 100) + "%" }), h("span", { text: " · " + times(d.clicks, "click", "clicks") }))))));
  }
  // Google's own bands for the speed score: 90 and over is good, 50 to 89 needs work, under 50 is poor
  const grade = (n) => (n >= 90 ? { w: "Fast", c: "ws-s-good", i: "●" } : n >= 50 ? { w: "Could be faster", c: "ws-s-mid", i: "▲" } : { w: "Slow", c: "ws-s-bad", i: "■" });
  function speed(h, f) {
    const sp = f.speed;
    if (!sp || (!sp.phone && !sp.computer)) return null;
    const one = (name, d) => {
      if (!d || d.score == null) return null;
      const g = grade(d.score);
      return h("div", { class: "ws-speed" },
        h("div", { class: "ws-speed-n", text: name }),
        h("div", { class: "ws-speed-v" }, h("b", { text: String(d.score) }), h("span", { text: " out of 100" })),
        h("div", { class: "ws-meter", "aria-hidden": "true" }, h("div", { class: "ws-meter-fill " + g.c, style: `width:${d.score}%` })),
        h("div", { class: "ws-speed-g " + g.c }, h("span", { "aria-hidden": "true", text: g.i + " " }), g.w),
        d.main_content_s != null ? h("div", { class: "ws-fig-s", text: `The main part of the page shows after ${d.main_content_s.toLocaleString("en-GB")} seconds.` }) : null);
    };
    return section(h, "speed", "Site speed",
      `Google's own test of your home page${sp.tested_at ? ", run " + stamp(sp.tested_at) : ""}. 90 or more is fast; under 50 is slow. The score can move a few points from one test to the next.`,
      h("div", { class: "ws-card ws-speeds" }, one("On a phone", sp.phone), one("On a computer", sp.computer)));
  }
  function teamBar(h, r) {
    const f = r.figures;
    const line = !f ? "No summary is saved for this client yet. Map its Search Console property in website_accounts.json, then run website_fetch.py --upsert (SETUP_for_Lee.md)."
      : (f.connected ? `Search Console property read: ${f.property}. ` : "No Search Console property is mapped for this client yet. ") + (f.speed ? "Speed test: on. " : "Speed test: not set up. ") + `Summaries held: ${nf(r.days_held)}.`;
    return h("div", { class: "ws-team" }, h("p", { class: "ws-team-t" }, h("b", { text: "Only our team sees this box. " }), line));
  }
  function notConnected(h, searchOnly) {
    return h("div", { class: "ws-card ws-empty ws-off" }, h("h2", { class: "ws-h2", text: searchOnly ? "Google search: not connected yet" : "Not connected yet" }),
      h("p", { text: "We have not linked this website's Google figures to the Studio yet. Once we do, this page shows how many people find you on Google, what they searched for and which pages they land on." }));
  }

  // ---------- the page ----------
  async function render(el, ctx, force) {
    const h = ctx.h;
    el.classList.add("ws-page");
    el.replaceChildren(h("p", { class: "ws-loading", text: "Loading the website figures…" }));
    let r;
    try { r = await getData(ctx, force); } catch (e) { el.replaceChildren(h("p", { class: "ws-locked", text: "The website figures can't load right now. Please try again." })); return; }
    if (!r || r.error) {
      el.replaceChildren(h("div", { class: "ws-locked" }, h("h1", { class: "ws-h1", text: "Website" }),
        h("p", { text: "Website isn't switched on for this link yet. Ask M7Alpha if you'd like to see it." })));
      return;
    }
    const team = !!(ctx.team && r.team), f = r.figures, phone = ctx.phone ? ctx.phone() : false;
    const head = h("header", { class: "ws-head" }, h("h1", { class: "ws-h1", text: "Website" }),
      h("p", { class: "ws-lede", text: (ctx.clientName ? ctx.clientName + ": " : "") + "how your website is doing on Google search" + (f?.site ? ` (${f.site}).` : ".") }));
    const kids = [head, team ? teamBar(h, r) : null];
    if (!f || (!f.connected && !f.speed)) { el.replaceChildren(...[...kids, notConnected(h, false)].filter(Boolean)); return; }
    if (!f.connected) kids.push(notConnected(h, true));
    else if (!f.totals?.last28) kids.push(h("div", { class: "ws-card ws-empty", text: "Connected. Google has no figures for this website yet; the first ones usually arrive within a few days." }));
    else kids.push(headline(h, f), section(h, "days", "Day by day", null, chart(h, f)), searches(h, f, phone), pages(h, f, phone), devices(h, f));
    kids.push(speed(h, f));
    kids.push(h("p", { class: "ws-fresh", text: (f.data_through ? `Google's figures are complete up to ${dlong(f.data_through)}; it always runs two to three days behind. ` : "") + `Updated ${stamp(r.fetched_at)}.` }));
    el.replaceChildren(...kids.filter(Boolean));
  }

  // ---------- three headline figures for the Dashboard ----------
  // Resolves to null when this visitor may not see Website (the Dashboard then leaves its box out), else
  // { updated, note, figures: [{ label, value, sub }] }.
  async function summary(ctx) {
    let r;
    try { r = await getData(ctx); } catch (e) { return null; }
    if (!r || r.error) return null;
    const f = r.figures, t = f?.totals?.last28, p = f?.totals?.prev28;
    if (!t) return { updated: r.fetched_at || null, figures: [], note: "Not connected yet." };
    return { updated: r.fetched_at, note: `Google search, last 28 days, complete up to ${dshort(f.data_through)}.`, figures: [
      { label: "clicks through from Google", value: nf(t.clicks), sub: p ? change(t.clicks, p.clicks)?.t || null : null },
      { label: "times shown in Google", value: nf(t.impressions), sub: p ? change(t.impressions, p.impressions)?.t || null : null },
      { label: "average position", value: pos(t.position), sub: p ? moved(t.position, p.position)?.t || null : null }] };
  }

  window.M7Web = { summary, render: (el, ctx) => render(el, ctx, true) };
  (window.StudioPanelsQueue ||= []).push({ name: "website", type: "Website", page: { label: "Website", needsPerson: true, teamOnly: true, render: (el, ctx) => render(el, ctx) } });
})();
