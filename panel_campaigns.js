/* Client Studio: Ads (builder C, 11 Dec 2026; BRIEF_parallel_build_2026-12-11.md, "Ads data" and "Page names").
   The ad campaigns running now, their ad sets (Google: ad groups) and every ad in them, with how they are doing:
   the last 14 days against the 14 before, the month so far, and one small chart per campaign. Facebook and Instagram
   (Meta) and Google each get their own section; the page is complete with only one of them.
   The page only reads one summary per source through get_campaigns (setup_58_ads_page.sql), behind the setup_32 gate:
   a signed-in editor, or a person with Ads switched on. Money (paid, budgets, cost per result) arrives only when the
   database allows it (the Reports page's "client sees money" switch); the page never works it out.
   Figures are never made up here: no row means "no figures yet".
   It reads the contract loosely, because two readers write it: any status word becomes one of four pills, the click
   rate is worked out here, a picture may be a stored path or a full address, reach may be missing.
   One global: window.M7Ads (render, summary(ctx) for the Dashboard). Classes start with ad-q (the contract's ad-
   prefix plus a q, because advert blockers hide everyday advert class names). No browser storage. */
(function () {
  "use strict";
  const cache = new Map();             // client code -> { at, data }
  const FRESH_MS = 60000;
  const SOURCES = [
    { key: "meta", title: "Facebook and Instagram", who: "Meta", group: ["ad set", "ad sets"],
      none: "No Facebook or Instagram ads are running right now, and none ran in the last 14 days.",
      off: "No Facebook or Instagram figures yet. They arrive after the next update." },
    { key: "google", title: "Google", who: "Google", group: ["ad group", "ad groups"],
      none: "No Google ads are running right now, and none ran in the last 14 days.",
      off: "Google Ads isn't connected yet. When it is, your Google campaigns will show here." },
  ];

  // ---------- small helpers ----------
  const num = (x) => (x == null || x === "" || isNaN(+x) ? null : +x);
  const nf = (n) => (n == null ? "–" : Math.round(n).toLocaleString("en-GB"));
  const eur = (n, cur) => (n == null ? "–" : new Intl.NumberFormat("en-GB", { style: "currency", currency: cur || "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n));
  const day = (d) => new Date(String(d).slice(0, 10) + "T12:00:00");
  const dshort = (d) => (d ? day(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");
  const dlong = (d) => (d ? day(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
  const dweek = (d) => (d ? day(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "");
  const stamp = (iso) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const monthName = (d) => day(d).toLocaleDateString("en-GB", { month: "long" });
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  const many = (n, one, more) => `${nf(n)} ${n === 1 ? one : more}`;
  let NAMES = {};      // plain names from the Reports page's setting (platform id -> our words), shown instead of the platform's
  const plain = (s) => String(s || "").replace(/_/g, " ").replace(/\s*\|\s*/g, " · ").replace(/\s{2,}/g, " ").trim();
  let NOTES = {};      // the platform's own remarks by id (figures.team.notes): the database sends them to our team only
  const nm = (o) => (o && NAMES[o.id]) || plain(o && o.name) || "(no name)";

  // any status word a reader writes -> one of the four pills. Unknown words are never shown as running.
  const PILL = { running: "Running", scheduled: "Scheduled", paused: "Paused", ended: "Ended" };
  function stat(s) {
    const k = String(s || "").toLowerCase().replace(/[^a-z]+/g, "_").replace(/^_|_$/g, "");
    if (/^(running|active|enabled|serving|eligible|live|on|learning|learning_limited)$/.test(k)) return "running";
    if (/^(scheduled|pending|not_started|upcoming|pending_review|in_review|under_review|in_process|preapproved)$/.test(k)) return "scheduled";
    if (/ended|completed|finished|removed|archived|deleted|expired/.test(k)) return "ended";
    return "paused";
  }
  // [merge, 11 Dec 2026, fix e] the Google reader's other kinds (builder D): shopping, app, call, other, and "asset group" (Performance Max)
  const KIND = { image: "Picture", video: "Video", carousel: "Several pictures", text: "Text ad", shopping: "Shopping ad", app: "App ad", call: "Call ad", other: "Ad", group: "Pictures and texts" };
  const KIND_AS = { shopping: "shopping", app: "app", call: "call", other: "other", "asset group": "group", asset_group: "group" };
  const kindOf = (a) => { const k = String(a.kind || "").toLowerCase(); if (KIND_AS[k]) return KIND_AS[k]; return /video/.test(k) ? "video" : /carousel|multi|collection/.test(k) ? "carousel" : /text|search|responsive_search/.test(k) ? "text" : "image"; };
  // what counts as a result, one of them: "enquiries" -> "enquiry" (the reader may send it as result_one)
  const ONE = { enquiries: "enquiry", "conversations started": "conversation", "link clicks": "click", clicks: "click", "website visits": "visit",
    "likes, comments and shares": "like, comment or share", "video views": "video view", "sign-ups": "sign-up", sales: "sale", "page likes": "page like",
    "people reached": "person reached", calls: "call", conversions: "conversion", results: "result" };
  const P = (x, per) => (x && x.perf && x.perf[per]) || {};
  const label = (p) => (p.result_label ? String(p.result_label).toLowerCase() : p.results != null ? "results" : null);
  const one = (p) => p.result_one || ONE[label(p)] || "result";
  const isReach = (p) => label(p) === "people reached";
  const ctr = (p) => { const i = num(p.impressions), c = num(p.clicks); return i ? (c || 0) / i * 100 : null; };
  const pct = (x) => (x == null ? null : (x < 10 ? x.toFixed(1) : String(Math.round(x))) + "%");
  // against the 14 days before (the page says so once): "up 45%", "down 24%". better: "up" | "down" | null (neither good nor bad)
  function change(now, prev, better = "up") {
    if (now == null) return null;
    if (prev == null || prev === 0) return prev === 0 && now > 0 ? { t: "none the 14 days before", dir: 0 } : null;
    const p = Math.round(((now - prev) / prev) * 100);
    if (p === 0) return { t: "no change", dir: 0 };
    return { t: `${p > 0 ? "up" : "down"} ${Math.abs(p)}%`, dir: p > 0 ? 1 : -1, tone: better == null ? null : (better === "up" ? p > 0 : p < 0) };
  }
  async function getAds(ctx, force) {
    const k = ctx.code + "|" + (ctx.token || "") + "|" + (ctx.team ? "t" : "c");
    const c = cache.get(k);
    if (!force && c && Date.now() - c.at < FRESH_MS) return c.data;
    const data = await ctx.rpc("get_campaigns", { p_token: ctx.token || null, p_client_code: ctx.code });
    cache.set(k, { at: Date.now(), data });
    return data;
  }
  const groupsOf = (c) => (Array.isArray(c.groups) ? c.groups : []);
  const adsOf = (g) => (Array.isArray(g.ads) ? g.ads : []);
  const campsOf = (s) => (s && s.figures && Array.isArray(s.figures.campaigns) ? s.figures.campaigns : []);
  const allAds = (c) => groupsOf(c).flatMap(adsOf);
  const ORDER = { running: 0, scheduled: 1, paused: 2, ended: 3 };
  const byStatus = (list) => list.map((x, i) => [x, i]).sort((a, b) => ORDER[stat(a[0].status)] - ORDER[stat(b[0].status)] || a[1] - b[1]).map((x) => x[0]);

  // ---------- pieces ----------
  function pill(h, status) { const k = stat(status); return h("span", { class: "ad-qpill ad-q" + k, text: PILL[k] }); }
  function fig(h, lab, value, chg, sub) {
    return h("div", { class: "ad-qfig" },
      h("div", { class: "ad-qfig-v", text: value }),
      h("div", { class: "ad-qfig-l", text: lab }),
      chg ? h("div", { class: "ad-qfig-c" + (chg.dir && chg.tone != null ? (chg.tone ? " ad-qgood" : " ad-qbad") : ""), text: (chg.dir > 0 ? "▲ " : chg.dir < 0 ? "▼ " : "") + chg.t }) : null,
      sub ? h("div", { class: "ad-qfig-s", text: sub }) : null);
  }
  // "13,356 times shown · 288 clicks · 15 enquiries" (+ money when it came)
  function line(p, m, cur, per) {
    const out = [];
    const imp = num(p.impressions);
    if (!imp) return null;
    out.push(many(imp, "time shown", "times shown"));
    if (num(p.clicks) != null) out.push(many(num(p.clicks), "click", "clicks"));
    if (p.results != null && label(p) && label(p) !== "clicks") out.push(`${nf(p.results)} ${p.results === 1 ? one(p) : label(p)}`);
    const sp = m && m.spend ? num(m.spend[per]) : null, cp = m && m.cost_per_result ? num(m.cost_per_result[per]) : null;
    if (sp != null) out.push(`${eur(sp, cur)} paid`);
    if (cp != null && !isReach(p)) out.push(`${eur(cp, cur)} per ${one(p)}`);
    return out.join(" · ");
  }

  // one small column chart per campaign: what happened each day. Hover or tap a column for that day's figure.
  function chart(h, c, fg) {
    const rows = (Array.isArray(fg.daily) ? fg.daily : []).filter((d) => String(d.campaign_id) === String(c.id));
    if (!rows.length) return null;
    const per = fg.periods || {};
    const from = (fg.chart && fg.chart.from) || (per.prev14 && per.prev14.from) || rows.map((d) => d.day).sort()[0];
    const to = (fg.chart && fg.chart.to) || (per.last14 && per.last14.to) || rows.map((d) => d.day).sort().pop();
    const p14 = P(c, "last14");
    const useRes = !isReach(p14) && rows.some((d) => num(d.results) > 0);
    const what = useRes ? [label(p14) || "results", one(p14)] : ["times shown", "time shown"];
    const by = {};
    for (const d of rows) by[String(d.day).slice(0, 10)] = (by[String(d.day).slice(0, 10)] || 0) + (num(useRes ? d.results : d.impressions) || 0);
    const days = [];
    for (let t = day(from); t <= day(to) && days.length < 62; t = new Date(t.getTime() + 864e5)) {
      const k = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
      days.push({ d: k, v: by[k] || 0 });
    }
    const max = Math.max(...days.map((d) => d.v));
    if (!days.length || !(max > 0)) return null;
    const tip = h("div", { class: "ad-qtip", hidden: true });
    const box = h("div", { class: "ad-qchart-box", role: "img",
      "aria-label": `${cap(what[0])} each day, ${dshort(days[0].d)} to ${dshort(days[days.length - 1].d)}. Highest: ${nf(max)}.` });
    const cols = days.map((d, i) => {
      const col = h("div", { class: "ad-qcol", "data-v": d.v }, h("div", { class: "ad-qbar", style: `height:${d.v ? Math.max(3, (d.v / max) * 100) : 0}%` }));
      const show = () => {
        tip.textContent = `${dweek(d.d)}: ${nf(d.v)} ${d.v === 1 ? what[1] : what[0]}`;
        tip.hidden = false; tip.style.left = Math.min(Math.max(((i + 0.5) / days.length) * 100, 16), 84) + "%";
        box.querySelectorAll(".ad-qon").forEach((n) => n.classList.remove("ad-qon")); col.classList.add("ad-qon");
      };
      col.addEventListener("mouseenter", show); col.addEventListener("click", show);
      return col;
    });
    box.append(h("div", { class: "ad-qcols" }, ...cols), tip);
    box.addEventListener("mouseleave", () => { tip.hidden = true; box.querySelectorAll(".ad-qon").forEach((n) => n.classList.remove("ad-qon")); });
    // the same figures as a table, for screen readers
    const table = h("table", { class: "ad-qsr" }, h("caption", { text: `${cap(what[0])} each day` }),
      h("tbody", {}, ...days.map((d) => h("tr", {}, h("th", { scope: "row", text: dweek(d.d) }), h("td", { text: nf(d.v) })))));
    return h("figure", { class: "ad-qchart" },
      h("figcaption", { class: "ad-qchart-t" }, h("b", { text: cap(what[0]) + " each day" }), h("span", { text: ` · last ${days.length} days · highest ${nf(max)}` })),
      box,
      h("div", { class: "ad-qchart-x" }, h("span", { text: dshort(days[0].d) }), h("span", { text: dshort(days[days.length - 1].d) })), table);
  }

  // one ad: its picture, what it says, its status and its figures
  function adTile(h, a, src, money, cur, ctx, team) {
    const k = kindOf(a), p = P(a, "last14"), pm = P(a, "month"), m = money ? money[a.id] : null;
    const url = a.picture ? (/^https?:\/\//i.test(a.picture) ? a.picture : ctx.mediaUrl(a.picture)) : null;
    const blank = () => h("div", { class: "ad-qnopic", text: KIND[k] });
    const pic = url ? h("img", { class: "ad-qimg", src: url, alt: "", loading: "lazy", referrerpolicy: "no-referrer", onerror: (e) => e.target.replaceWith(blank()) }) : blank();
    const title = NAMES[a.id] || a.headline || plain(a.name) || "(no name)";
    const st = stat(a.status);
    const shown = line(p, m, m && m.currency || cur, "last14");
    const none = num(pm.impressions) ? "Not shown in the last 14 days" : st === "running" || st === "scheduled" ? "Not shown yet" : "Not shown in the last 14 days";
    return h("article", { class: "ad-qad", "data-status": st },
      h("div", { class: "ad-qpic" }, pic, k !== "image" && url ? h("span", { class: "ad-qkind", text: KIND[k] }) : null),
      h("div", { class: "ad-qad-b" },
        h("div", { class: "ad-qad-top" }, pill(h, a.status)),
        h("h5", { class: "ad-qad-t", text: title }),
        a.text ? h("p", { class: "ad-qad-w", text: a.text }) : null,
        h("p", { class: "ad-qad-n" + (shown ? "" : " ad-qmuted"), text: shown || none }),
        team && a.name && plain(a.name) !== title ? h("p", { class: "ad-qteamline", text: "Its name at " + src.who + ": " + plain(a.name) }) : null,
        team && NOTES[a.id] ? h("p", { class: "ad-qteamline", text: "Team only: " + NOTES[a.id] }) : null));
  }

  // one ad set (Google: ad group) with its ads; the ads that are not running stay folded away
  function groupBox(h, g, src, money, cur, ctx, team, c) {
    const ads = byStatus(adsOf(g)), p = P(g, "last14"), m = money ? money[g.id] : null;
    const on = ads.filter((a) => ORDER[stat(a.status)] < 2), off = ads.filter((a) => ORDER[stat(a.status)] >= 2);
    const tiles = (list) => h("div", { class: "ad-qads" }, ...list.map((a) => adTile(h, a, src, money, cur, ctx, team)));
    const when = g.end ? (stat(g.status) === "ended" ? `Ran ${dshort(g.start)} to ${dlong(g.end)}` : `Until ${dlong(g.end)}`) : null;
    const budget = m && (num(m.budget_daily) != null || num(m.budget_lifetime) != null)
      ? "Budget " + (num(m.budget_daily) != null ? `${eur(m.budget_daily, m.currency || cur)} a day` : `${eur(m.budget_lifetime, m.currency || cur)} in total`) : null;
    return h("section", { class: "ad-qset", "data-status": stat(g.status) },
      h("div", { class: "ad-qset-top" }, h("h4", { class: "ad-qset-n" }, h("span", { class: "ad-qkicker", text: cap(src.group[0]) }), " ", nm(g)), pill(h, g.status)),
      h("p", { class: "ad-qmeta", text: [line(p, m, m && m.currency || cur, "last14") || "Not shown in the last 14 days", when, budget].filter(Boolean).join(" · ") }),
      team && NOTES[g.id] ? h("p", { class: "ad-qteamline", text: "Team only: " + NOTES[g.id] }) : null,
      on.length ? tiles(on) : null,
      off.length ? h("details", { class: "ad-qmore" }, h("summary", { text: on.length ? `Show ${many(off.length, "ad that is", "ads that are")} not running` : `Show its ${many(off.length, "ad", "ads")}` }), tiles(off)) : null,
      !ads.length ? h("p", { class: "ad-qmeta", text: (c && c.note) || "No ads in it yet." }) : null);          // [merge, fix e] Performance Max: the reader's own words
  }

  function campCard(h, c, s, src, ctx, team) {
    const fg = s.figures, money = s.money || null, cur = (fg.account && fg.account.currency) || "EUR";
    const m = money ? money[c.id] : null, mc = (m && m.currency) || cur;
    const now = P(c, "last14"), prev = P(c, "prev14"), mon = P(c, "month");
    const L = label(now), st = stat(c.status), reach = isReach(now);
    const groups = byStatus(groupsOf(c)), ads = allAds(c), nRun = ads.filter((a) => stat(a.status) === "running").length;
    const figs = [fig(h, "times shown", nf(num(now.impressions)), change(num(now.impressions), num(prev.impressions)))];
    if (num(now.reach) != null && num(now.reach) > 0) figs.push(fig(h, "people reached", nf(num(now.reach)), change(num(now.reach), num(prev.reach))));
    figs.push(fig(h, "clicks", nf(num(now.clicks)), change(num(now.clicks), num(prev.clicks)), ctr(now) != null ? `${pct(ctr(now))} of the times it was shown` : null));
    if (L && !reach && L !== "clicks" && now.results != null) figs.push(fig(h, L, nf(now.results), change(num(now.results), num(prev.results))));
    if (m) {
      const cp = m.cost_per_result || {}, sp = m.spend || {};
      if (L && !reach && num(cp.last14) != null) figs.push(fig(h, "cost per " + one(now), eur(cp.last14, mc), change(num(cp.last14), num(cp.prev14), "down")));
      if (num(sp.last14) != null) figs.push(fig(h, "paid to " + src.who, eur(sp.last14, mc), change(num(sp.last14), num(sp.prev14), null)));
    }
    const dates = st === "scheduled" && c.start ? `Starts ${dlong(c.start)}` : st === "ended" ? (c.start && c.end ? `Ran ${dshort(c.start)} to ${dlong(c.end)}` : c.end ? `Ended ${dlong(c.end)}` : null)
      : c.start ? `Since ${dlong(c.start)}` + (c.end ? ` · until ${dlong(c.end)}` : "") : null;
    const count = `${many(groups.length, src.group[0], src.group[1])} · ${many(ads.length, "ad", "ads")}` + (ads.length ? `, ${nRun} running` : "");
    const budget = m && (num(m.budget_daily) != null || num(m.budget_lifetime) != null)
      ? "Budget " + (num(m.budget_daily) != null ? `${eur(m.budget_daily, mc)} a day` : `${eur(m.budget_lifetime, mc)} in total`) : null;
    const per = fg.periods || {};
    const mLine = per.month && num(mon.impressions) ? `${monthName(per.month.from)} so far: ` + line(mon, m, mc, "month") : null;
    return h("article", { class: "ad-qcard ad-qcamp", "data-status": st, "data-id": c.id },
      h("div", { class: "ad-qcamp-top" }, h("h3", { class: "ad-qh3", text: nm(c) }), pill(h, c.status)),
      h("p", { class: "ad-qmeta", text: [dates, count, budget].filter(Boolean).join(" · ") }),
      reach ? h("p", { class: "ad-qmeta", text: "This campaign is paid to reach people, so people reached is its result." }) : null,
      num(now.impressions) || num(prev.impressions) ? h("div", { class: "ad-qfigs" }, ...figs) : h("p", { class: "ad-qmeta ad-qmuted", text: st === "scheduled" ? "It has not started yet." : "Not shown in the last 14 days." }),
      mLine ? h("p", { class: "ad-qmonth", text: mLine }) : null,
      chart(h, c, fg),
      groups.length ? h("details", { class: "ad-qopen", open: st === "running" && ads.length <= 4 ? true : null },
        h("summary", { text: `See the ${many(groups.length, src.group[0], src.group[1])} and ${many(ads.length, "ad", "ads")}` }),
        h("div", { class: "ad-qsets" }, ...groups.map((g) => groupBox(h, g, src, money, cur, ctx, team, c)))) : (c.note ? h("p", { class: "ad-qmeta", text: c.note }) : null));
  }

  // what is running now, and the month so far: counted per source and per kind of result, never added across them
  function tally(r) {
    const out = { ads: 0, camps: 0, results: [], spend: [], both: 0 };
    for (const src of SOURCES) {
      const s = r.sources && r.sources[src.key];
      if (!s || !s.figures) continue;
      out.both++;
      const by = {}; let spend = null, cur = (s.figures.account && s.figures.account.currency) || "EUR";
      for (const c of campsOf(s)) {
        if (stat(c.status) === "running") out.camps++;
        out.ads += allAds(c).filter((a) => stat(a.status) === "running").length;
        const pm = P(c, "month"), L = label(pm);
        if (L && pm.results != null) by[L] = (by[L] || 0) + (num(pm.results) || 0);
        const m = s.money ? s.money[c.id] : null;
        if (m && m.spend && num(m.spend.month) != null) { spend = (spend || 0) + num(m.spend.month); cur = m.currency || cur; }
      }
      const month = s.figures.periods && s.figures.periods.month;
      let labs = Object.entries(by).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
      if (labs.some((x) => x[0] !== "people reached")) labs = labs.filter((x) => x[0] !== "people reached");      // people reached adds up badly across campaigns
      for (const [L, n] of labs.slice(0, 3)) out.results.push({ src, label: L, n, month, about: L === "people reached" });
      if (spend != null) out.spend.push({ src, spend, cur, month });
    }
    return out;
  }

  function topBox(h, r) {
    const t = tally(r), two = t.both > 1;
    const mo = (x) => (x.month ? ` in ${monthName(x.month.from)}` : " this month");
    const figs = [];
    if (t.ads) figs.push(fig(h, t.ads === 1 ? "ad running now" : "ads running now", nf(t.ads), null, `in ${many(t.camps, "campaign", "campaigns")}`));
    for (const x of t.results) figs.push(fig(h, x.label + mo(x), (x.about ? "about " : "") + nf(x.n), null, two ? x.src.title : (x.month ? `${dshort(x.month.from)} to ${dshort(x.month.to)}` : null)));
    for (const x of t.spend) figs.push(fig(h, `paid to ${x.src.who}` + mo(x), eur(x.spend, x.cur)));
    return h("section", { class: "ad-qsec", id: "ad-qnow" }, h("h2", { class: "ad-qh2", text: "Right now" }),
      !t.ads ? h("div", { class: "ad-qcard ad-qempty", text: "No ads running right now." }) : null,
      figs.length ? h("div", { class: "ad-qfigs ad-qtop" }, ...figs) : null);
  }

  function sourceSec(h, src, s, ctx, team) {
    const head = h("h2", { class: "ad-qh2", text: src.title });
    if (!s || !s.figures) return h("section", { class: "ad-qsec", id: "ad-q" + src.key, "data-src": src.key, "data-state": "off" }, head, h("div", { class: "ad-qcard ad-qempty ad-qoff", text: src.off }));
    const camps = byStatus(campsOf(s));
    NOTES = (team && s.figures.team && s.figures.team.notes) || {};
    const fresh = s.fetched_at ? h("p", { class: "ad-qfresh", text: `Updated ${stamp(s.fetched_at)}. Figures can still change for a day or two.` }) : null;
    if (!camps.length) return h("section", { class: "ad-qsec", id: "ad-q" + src.key, "data-src": src.key, "data-state": "none" }, head, h("div", { class: "ad-qcard ad-qempty", text: src.none }), fresh);
    const live = camps.filter((c) => ORDER[stat(c.status)] < 2), rest = camps.filter((c) => ORDER[stat(c.status)] >= 2);
    const cards = (list) => list.map((c) => campCard(h, c, s, src, ctx, team));
    return h("section", { class: "ad-qsec", id: "ad-q" + src.key, "data-src": src.key, "data-state": "on" }, head,
      h("div", { class: "ad-qstack" }, ...cards(live),
        !live.length ? h("div", { class: "ad-qcard ad-qempty", text: `No ${src.title} ads are running right now.` }) : null,
        rest.length ? h("h3", { class: "ad-qsub", text: "Paused or ended in the last 14 days" }) : null, ...cards(rest)),
      fresh);
  }

  function teamBar(h, r, ctx) {
    const bits = SOURCES.map((src) => {
      const s = r.sources && r.sources[src.key];
      if (!s || !s.figures) return `${src.who}: no figures yet`;
      const a = s.figures.accounts || (s.figures.account ? [s.figures.account] : []);
      return `${src.who}: ${a.map((x) => x.name).filter(Boolean).join(", ") || "account read"} (the day of ${dlong(s.day)})`;
    });
    const hold = SOURCES.flatMap((src) => { const t = r.sources && r.sources[src.key] && r.sources[src.key].figures && r.sources[src.key].figures.team; return [...((t && t.on_hold) || []), ...((t && t.missing) || [])].map((x) => `${x.name}: ${x.why}.`); });          // [fixes, 11 Dec 2026] + accounts not read
    return h("div", { class: "ad-qteam" },
      h("p", { class: "ad-qteam-t" }, h("b", { text: "Only our team sees this box. " }), bits.join(". ") + ". ",
        r.show_spend ? "The client sees money figures." : "The client does not see money figures (paid, budgets, cost per result).",
        " It is the same switch as on Reports."),
      ...hold.map((t) => h("p", { class: "ad-qteam-t ad-qwarn", text: t })),
      h("button", { type: "button", class: "ad-qbtn", onclick: () => { try { ctx.open("reports"); } catch (e) {} } }, "Open Reports to change it"));
  }

  // ---------- the page ----------
  async function render(el, ctx, force) {
    const h = ctx.h;
    el.classList.add("ad-qpage");
    el.replaceChildren(h("p", { class: "ad-qloading", text: "Loading the ads…" }));
    let r;
    try { r = await getAds(ctx, force); } catch (e) {
      el.replaceChildren(h("div", { class: "ad-qlocked" }, h("h1", { class: "ad-qh1", text: "Ads" }),
        h("p", { text: "This page can't load right now. Please try again." }),
        h("p", { class: "ad-qmeta", text: "If you use an advert blocker, switch it off for this site: it can mistake this page for an advert." })));
      return;
    }
    if (!r || r.error) {
      el.replaceChildren(h("div", { class: "ad-qlocked" }, h("h1", { class: "ad-qh1", text: "Ads" }),
        h("p", { text: "Ads isn't switched on for this link yet. Ask M7Alpha if you'd like to see it." })));
      return;
    }
    NAMES = (r.names && typeof r.names === "object") ? r.names : {};
    const team = !!(ctx.team && r.team);
    const have = SOURCES.filter((src) => r.sources && r.sources[src.key] && r.sources[src.key].figures);
    const per = have.length ? r.sources[have[0].key].figures.periods : null;
    const head = h("header", { class: "ad-qhead" }, h("h1", { class: "ad-qh1", text: "Ads" }),
      h("p", { class: "ad-qlede", text: (ctx.clientName ? ctx.clientName + ": " : "") + "the ads running now, and how they are doing." }));
    if (!have.length) {
      el.replaceChildren(...[head, team ? teamBar(h, r, ctx) : null,
        h("div", { class: "ad-qcard ad-qempty", text: "No figures yet. The first ones arrive after the next update." })].filter(Boolean));
      return;
    }
    const how = h("p", { class: "ad-qhow", text: (per && per.last14 ? `Figures are for the last 14 days (${dshort(per.last14.from)} to ${dshort(per.last14.to)}). ` : "")
      + "\"Up\" and \"down\" compare with the 14 days before. A campaign is split into " + (have.length === 1 ? have[0].group[1] : "ad sets (Google calls them ad groups)") + ": a group of ads shown to one audience." });
    // sources with figures first, then the one that is not there yet
    const order = [...have, ...SOURCES.filter((s) => !have.includes(s))];
    el.replaceChildren(...[head, team ? teamBar(h, r, ctx) : null, topBox(h, r), how,
      ...order.map((src) => sourceSec(h, src, r.sources && r.sources[src.key], ctx, team))].filter(Boolean));
  }

  // ---------- headline figures for the Dashboard ----------
  // Resolves to null when this visitor may not see Ads, else { updated, note, figures: [{ label, value, sub }] }.
  async function summary(ctx) {
    let r;
    try { r = await getAds(ctx); } catch (e) { return null; }
    if (!r || r.error) return null;
    const have = SOURCES.filter((src) => r.sources && r.sources[src.key] && r.sources[src.key].figures);
    if (!have.length) return { updated: null, figures: [], note: "No figures yet." };
    const t = tally(r), out = [{ label: t.ads === 1 ? "ad running now" : "ads running now", value: String(t.ads), sub: null }];
    for (const x of t.results) out.push({ label: x.label + (x.month ? ` in ${monthName(x.month.from)}` : ""), value: (x.about ? "about " : "") + nf(x.n), sub: t.both > 1 ? x.src.title : null });
    for (const x of t.spend) out.push({ label: `paid to ${x.src.who}` + (x.month ? ` in ${monthName(x.month.from)}` : ""), value: eur(x.spend, x.cur), sub: null });
    const updated = have.map((src) => r.sources[src.key].fetched_at).filter(Boolean).sort().pop() || null;
    return { updated, note: "Figures can still change for a day or two.", figures: out.slice(0, 4) };
  }

  window.M7Ads = { summary, render: (el, ctx) => render(el, ctx, true) };
  (window.StudioPanelsQueue ||= []).push({ name: "ads", type: "Ads", page: { label: "Ads", needsPerson: true, teamOnly: true, render: (el, ctx) => render(el, ctx) } });
})();
