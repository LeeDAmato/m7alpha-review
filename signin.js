/* signin.js (2 Dec 2026): clients sign in to Studio by M7Alpha with an emailed 6-digit code (setup_42_client_signin.sql).
   Loaded in the page's head, before the page's own script. It owns the sign-in screen and the "Sign out" control, and
   hands the page one thing: a device key, kept in this browser, that the page uses exactly as it uses a personal
   link's key (?u=). The address never holds the key.

   The page calls (index.html, small hooks):
     StudioSignin.token()               the device key when this visit is a signed-in one, else null (UTOKEN uses it)
     StudioSignin.noLink(S, fallback)   the page has no client to show: a stopped sign-in, a bare address or ?signin
                                        shows the sign-in screen; returns true when it took over, else the page's own
                                        "This page needs your review link" runs as today
     StudioSignin.gate(res, S, fallback) get_review answered "passcode": when that client's shared link is switched off,
                                        go in as the signed-in person, or show the sign-in screen with one line; any
                                        other case runs the page's own passcode screen (fallback)
   When it does nothing:
     - on our board's address, and inside our own frames (?in=, ?cv=1, ?ws=): the team never sees any of this;
     - on ?u= links (exactly as today) and on ?c= links whose shared link is on (exactly as today);
     - before setup_42 has run: its database calls answer "not found", and the page carries on as today.
   The sign-in address: <site>/?signin   An invite adds #email=<their email> (read here, then taken out of the address,
   so the page never mistakes it for a link code). After a sign-in the address is <site>/ or <site>/?b=<brand>. */
(function () {
  "use strict";
  if (window.StudioSignin) return;
  var KEY = "m7-signin", NOTE = "m7-signin-note", PREFILL = "m7-signin-email", SECS = 30;
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
             set: function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} } };
  var ss = { get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
             set: function (k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {} } };

  // ---------- the invite's #email=... : keep it for the email box, and take it out of the address ----------
  var prefill = ss.get(PREFILL) || "";
  try {
    var hm = /^#email=([^&]*)/.exec(location.hash || "");
    if (hm) {
      prefill = decodeURIComponent(hm[1]).trim().toLowerCase().slice(0, 200);
      ss.set(PREFILL, prefill);
      history.replaceState(history.state, "", location.pathname + location.search);
    }
  } catch (e) {}

  var q = new URLSearchParams(location.search);
  var BOARD = /(^|\.)m7alpha-board\.pages\.dev$/.test(location.hostname);
  var OFF = BOARD || q.has("in") || q.get("cv") === "1" || q.has("ws");
  var hasU = !!(q.get("u") || "").trim();
  var hasC = !!(q.get("c") || "").trim() || location.hash.length > 1;
  var wantsSignin = q.has("signin");

  function saved() {
    try { var s = JSON.parse(ls.get(KEY) || "null"); return s && typeof s.t === "string" && s.t.length >= 20 ? s : null; } catch (e) { return null; }
  }
  // a signed-in visit: no ?u=, no ?c=, a key kept here (and, from an invite, the same email)
  var mode = null, tok = null;
  if (!OFF && !hasU && !hasC) {
    var s0 = saved();
    if (s0 && (!prefill || prefill === s0.e)) {
      tok = s0.t; mode = "device";
      if (wantsSignin) { try { q.delete("signin"); history.replaceState(history.state, "", location.pathname + (q.toString() ? "?" + q : "")); } catch (e) {} }
    }
  }

  // ---------- talking to the database (the public key, exactly as the page's own rpc) ----------
  function call(fn, args) {
    var cfg = (typeof CONFIG !== "undefined") ? CONFIG : null;
    if (!cfg) return Promise.reject(new Error("no config"));
    return fetch(cfg.url + "/rest/v1/rpc/" + fn, { method: "POST", cache: "no-store",
      headers: { apikey: cfg.key, "Content-Type": "application/json" }, body: JSON.stringify(args || {}) })
      .then(function (r) { if (!r.ok) { var e = new Error("HTTP " + r.status); e.status = r.status; throw e; } return r.json(); });
  }
  var readyP = null;
  function ready() {      // setup_42 is live
    readyP = readyP || call("signin_ready", {}).then(function (r) { return !!(r && r.ok); }, function () { return false; });
    return readyP;
  }

  // ---------- words ----------
  var W = {
    email: "Please type your full email, like name@example.com.",
    later: "You have asked for a lot of codes. Please try again in an hour.",
    wrong: "That code is not right. Please check it and try again.",
    old: "That code is too old. Press “Send a new code” to get a fresh one.",
    tries: "Too many tries. Please ask for a new code. If that does not work, wait an hour.",
    ended: "This sign-in is switched off. Please ask M7Alpha for help.",
    net: "We can’t reach Studio right now. Please check your internet and try again.",
    short: "Please type all 6 numbers of your code."
  };
  var NOTES = {
    expired: "It has been a while since your last visit. Please sign in again.",
    ended: "Your sign-in has stopped working. Please sign in again, or ask M7Alpha.",
    signed_out: "You are signed out.",
    unknown: "Please sign in again.",
    shared: "This link now needs a sign-in. Type your email to see your Studio."
  };
  var ICON_MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  var ICON_SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.2M12 19.8V22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2 12h2.2M19.8 12H22M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/></svg>';

  function el(tag, attrs) {
    var x = document.createElement(tag), kids = Array.prototype.slice.call(arguments, 2);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === "text") x.textContent = v; else if (k === "html") x.innerHTML = v;
      else if (k.slice(0, 2) === "on") x.addEventListener(k.slice(2), v); else x.setAttribute(k, v === true ? "" : v);
    });
    kids.forEach(function (c) { if (c == null || c === false) return; if (Array.isArray(c)) c.forEach(function (y) { x.append(y); }); else x.append(c); });
    return x;
  }
  function nightKey() { try { return window.m7NightKey ? window.m7NightKey() : "m7r-night-c"; } catch (e) { return "m7r-night-c"; } }
  function nightOn() { try { return !!JSON.parse(ls.get(nightKey()) || "null"); } catch (e) { return false; } }
  function deviceLabel() {
    var u = navigator.userAgent || "", b = /Edg\//.test(u) ? "Edge" : /Chrome\//.test(u) ? "Chrome" : /Firefox\//.test(u) ? "Firefox" : /Safari\//.test(u) ? "Safari" : "A browser";
    var o = /iPhone|iPad/.test(u) ? "iPhone or iPad" : /Android/.test(u) ? "Android" : /Windows/.test(u) ? "Windows" : /Mac OS X/.test(u) ? "Mac" : "a device";
    return b + " on " + o;
  }
  function uncover() {      // the page's own "Loading your work" covers (laptop and phone) must not hide this screen
    var d = document.documentElement; d.classList.remove("r4-boot", "r4-bootn"); d.classList.add("r4ps-lift");
  }

  // ---------- the sign-in screen ----------
  var UI = null;
  function show(opts) {
    opts = opts || {};
    if (UI) { UI.remove(); UI = null; }
    uncover();
    var note = opts.reason ? NOTES[opts.reason] || "" : "";
    var email = (opts.email || prefill || "").trim();
    var nightB = el("button", { type: "button", class: "m7si-nightbtn" });
    var paint = function () { var on = UI && UI.classList.contains("m7si-dark"); nightB.innerHTML = on ? ICON_SUN : ICON_MOON; nightB.setAttribute("aria-label", on ? "Day version" : "Night version"); nightB.title = on ? "Day version" : "Night version"; };
    nightB.addEventListener("click", function () {
      var on = !UI.classList.contains("m7si-dark"); UI.classList.toggle("m7si-dark", on); ls.set(nightKey(), on ? "1" : null); paint();
      try { document.body.classList.toggle("night", on); } catch (e) {}
    });
    // step 1: the email
    var emailIn = el("input", { id: "m7si-email", class: "m7si-input", type: "email", name: "email", autocomplete: "email", inputmode: "email",
      autocapitalize: "off", spellcheck: "false", required: true, maxlength: "200", placeholder: "name@example.com" });
    emailIn.value = email;
    var err1 = el("p", { class: "m7si-err", role: "alert", "aria-live": "polite" });
    var send1 = el("button", { type: "submit", class: "m7si-btn" }, el("span", { text: "Send my code" }));
    var step1 = el("form", { class: "m7si-step", "data-step": "email", novalidate: true },
      el("h1", { id: "m7si-h", class: "m7si-h", text: "Sign in" }),
      el("p", { class: "m7si-lede", text: "Type your email. We will send you a 6\u2011digit code." }),
      el("label", { for: "m7si-email", class: "m7si-lab", text: "Your email" }), emailIn, err1, send1,
      el("div", { class: "m7si-alt", hidden: true }),      // room for a second way in later ("Sign in with Google")
      el("p", { class: "m7si-small", text: "No password needed." }));
    // step 2: the code
    var boxes = [];
    for (var i = 0; i < 6; i++) boxes.push(el("input", { class: "m7si-box", type: "text", inputmode: "numeric", pattern: "[0-9]*", maxlength: "6",
      autocomplete: i === 0 ? "one-time-code" : "off", "aria-label": "Number " + (i + 1) + " of 6" }));
    var err2 = el("p", { class: "m7si-err", role: "alert", "aria-live": "polite" });
    var send2 = el("button", { type: "submit", class: "m7si-btn" }, el("span", { text: "Sign in" }));
    var again = el("button", { type: "button", class: "m7si-link", "data-act": "resend", text: "Send a new code" });
    var other = el("button", { type: "button", class: "m7si-link", "data-act": "back", text: "Use a different email" });
    var sentTo = el("b", {});
    var step2 = el("form", { class: "m7si-step", "data-step": "code", novalidate: true, hidden: true },
      el("h1", { class: "m7si-h", text: "Check your email" }),
      el("p", { class: "m7si-lede" }, "If ", sentTo, " is on our list, a 6\u2011digit code is on its way. It works for 10 minutes."),
      el("div", { class: "m7si-boxes", role: "group", "aria-label": "Your 6-digit code" }, boxes), err2, send2,
      el("div", { class: "m7si-links" }, again, other),
      el("p", { class: "m7si-small", text: "Can’t find it? Look in your spam or junk folder." }));
    var card = el("div", { class: "m7si-card" },
      el("div", { class: "m7si-top" },
        el("div", { class: "m7si-brand" }, el("img", { src: "assets/studio-icon-dark-180.png", alt: "", width: "40", height: "40" }),
          el("div", {}, el("b", { text: "Studio" }), el("span", { text: "by M7Alpha" }))), nightB),
      note ? el("p", { class: "m7si-note", role: "status", text: note }) : null,
      step1, step2,
      el("p", { class: "m7si-help", text: "Need help? Reply to the email we sent you, or ask your M7Alpha contact." }));
    UI = el("div", { id: "m7si", class: "m7si" + (nightOn() ? " m7si-dark" : ""), role: "dialog", "aria-modal": "true", "aria-labelledby": "m7si-h" }, card);
    paint();
    document.body.append(UI);
    Array.prototype.forEach.call(document.body.children, function (x) { if (x !== UI && x.tagName !== "SCRIPT") x.setAttribute("inert", ""); });
    document.body.classList.add("m7si-on");
    document.title = "Sign in · Studio by M7Alpha";
    try { var app = document.getElementById("app"); if (app) app.replaceChildren(el("div", { class: "empty" }, el("p", { text: "Please sign in." }))); } catch (e) {}

    var busy = false, timer = 0, left = 0, sentEmail = "";
    function setErr(p, t) { p.textContent = t || ""; p.hidden = !t; }
    function wait(b, on) { busy = on; b.disabled = on; b.classList.toggle("m7si-busy", on); }
    function count(n) {
      clearInterval(timer); left = n;
      var tick = function () {
        if (left <= 0) { clearInterval(timer); again.disabled = false; again.textContent = "Send a new code"; return; }
        again.disabled = true; again.textContent = "Send a new code (in " + left + "s)"; left--;
      };
      tick(); timer = setInterval(tick, 1000);
    }
    function code() { return boxes.map(function (b) { return b.value; }).join(""); }
    function fill(digits, from) {
      digits = digits.replace(/\D/g, "").slice(0, 6 - from);
      for (var k = 0; k < digits.length; k++) boxes[from + k].value = digits[k];
      var next = Math.min(5, from + digits.length); boxes[next].focus();
      if (code().length === 6) submitCode();
    }
    function toStep(n) {
      step1.hidden = n !== 1; step2.hidden = n !== 2;
      if (n === 1) { setTimeout(function () { emailIn.focus(); }, 0); }
      else { boxes.forEach(function (b) { b.value = ""; }); setErr(err2, ""); setTimeout(function () { boxes[0].focus(); }, 0); }
    }
    function askCode(fromStep2) {
      if (busy) return;
      var e = (fromStep2 ? sentEmail : emailIn.value).trim().toLowerCase();
      var errP = fromStep2 ? err2 : err1;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) { setErr(errP, W.email); emailIn.focus(); return; }
      setErr(errP, ""); wait(fromStep2 ? again : send1, true);
      call("signin_send_code", { p_email: e }).then(function (r) {
        wait(fromStep2 ? again : send1, false);
        if (r && r.ok) {
          sentEmail = e; sentTo.textContent = e; ss.set(PREFILL, e);
          if (!fromStep2) toStep(2); else { boxes.forEach(function (b) { b.value = ""; }); boxes[0].focus(); setErr(err2, "A new code is on its way."); }
          count(SECS); return;
        }
        var why = r && r.error;
        if (why === "wait") { setErr(errP, "Please wait " + (r.seconds || SECS) + " seconds, then ask again."); if (fromStep2) count(r.seconds || SECS); }
        else setErr(errP, W[why] || W.net);
      }, function () { wait(fromStep2 ? again : send1, false); setErr(errP, W.net); });
    }
    function submitCode() {
      if (busy) return;
      var c = code();
      if (c.length !== 6) { setErr(err2, W.short); boxes[Math.min(c.length, 5)].focus(); return; }
      setErr(err2, ""); wait(send2, true);
      call("signin_check_code", { p_email: sentEmail, p_code: c, p_device: deviceLabel() }).then(function (r) {
        if (r && r.ok && r.token) {
          ls.set(KEY, JSON.stringify({ t: r.token, n: r.name || "", e: sentEmail, at: Date.now() }));
          ss.set(PREFILL, null); ss.set(NOTE, null);
          return goIn(r.token, opts.code);
        }
        wait(send2, false);
        var why = r && r.error, t = W[why] || W.net;
        if (why === "wrong" && r.left != null && r.left <= 2) t += " You have " + r.left + (r.left === 1 ? " try" : " tries") + " left.";
        setErr(err2, t);
        boxes.forEach(function (b) { b.value = ""; }); boxes[0].focus();
      }, function () { wait(send2, false); setErr(err2, W.net); });
    }
    step1.addEventListener("submit", function (e) { e.preventDefault(); askCode(false); });
    step2.addEventListener("submit", function (e) { e.preventDefault(); submitCode(); });
    again.addEventListener("click", function () { askCode(true); });
    other.addEventListener("click", function () { clearInterval(timer); again.disabled = false; again.textContent = "Send a new code"; toStep(1); emailIn.select(); });
    boxes.forEach(function (b, k) {
      b.addEventListener("input", function () {
        var v = b.value.replace(/\D/g, "");
        if (v.length > 1) { b.value = ""; return fill(v, k); }      // a pasted or filled-in code
        b.value = v;
        if (v && k < 5) boxes[k + 1].focus();
        if (code().length === 6) submitCode();
      });
      b.addEventListener("keydown", function (e) {
        if (e.key === "Backspace" && !b.value && k > 0) { boxes[k - 1].value = ""; boxes[k - 1].focus(); e.preventDefault(); }
        else if (e.key === "ArrowLeft" && k > 0) { boxes[k - 1].focus(); e.preventDefault(); }
        else if (e.key === "ArrowRight" && k < 5) { boxes[k + 1].focus(); e.preventDefault(); }
      });
      b.addEventListener("paste", function (e) {
        var cd = e.clipboardData || window.clipboardData, t = (cd && cd.getData("text")) || "";
        if (/\d/.test(t)) { e.preventDefault(); fill(t, k); }
      });
      b.addEventListener("focus", function () { try { b.select(); } catch (x) {} });
    });
    setErr(err1, ""); setErr(err2, "");
    toStep(1);
    return true;
  }

  // after a right code: open the Studio, on the brand the visitor came for when there is one
  function goIn(t, code) {
    var keep = new URLSearchParams();
    ["page", "open", "view"].forEach(function (k) { if (q.get(k)) keep.set(k, q.get(k)); });
    var go = function (slug) {
      if (slug) keep.set("b", slug);
      location.replace(location.pathname + (keep.toString() ? "?" + keep : ""));
    };
    if (!code) return go(null);
    call("get_me", { p_token: t }).then(function (r) {
      var c = r && r.clients && r.clients.find(function (x) { return x.code === code; });
      go(c ? c.slug : null);
    }, function () { go(null); });
  }

  function offline() {      // signed in, but the Studio could not be read just now
    uncover();
    var app = document.getElementById("app"); if (!app) return;
    app.replaceChildren(el("div", { class: "empty" }, el("h2", { text: "We can’t load this page right now." }),
      el("p", { text: "Please check your internet connection and try again." }),
      el("p", {}, el("button", { type: "button", class: "m7si-btn m7si-retry", onclick: function () { location.reload(); } }, el("span", { text: "Try again" })))));
  }

  function signOut() {
    var t = tok;
    var done = function () { ls.set(KEY, null); ss.set(NOTE, "signed_out"); location.replace(location.pathname + "?signin"); };
    call("signin_sign_out", { p_token: t }).then(done, done);
  }

  // ---------- the signed-in Studio: "Sign out" where "Not you?" was, and no key in any address ----------
  function decorate() {
    if (mode !== "device") return;
    document.querySelectorAll(".cn-notyou, .r4ps-notyou").forEach(function (b) {
      if (b.getAttribute("data-m7si") === "1") return;
      b.setAttribute("data-m7si", "1"); b.textContent = "Sign out"; b.setAttribute("aria-label", "Sign out"); b.title = "Sign out on this device";
    });
    document.querySelectorAll(".r4-who").forEach(function (w) {
      if (w.querySelector(".m7si-out")) return;
      w.append(" · ", el("button", { type: "button", class: "r4-notyou m7si-out", text: "Sign out", title: "Sign out on this device" }));
    });
    document.querySelectorAll('a[href*="u="]').forEach(fixLink);
  }
  function fixLink(a) {
    try {
      var u = new URL(a.getAttribute("href"), location.href);
      if (u.searchParams.get("u") !== tok) return;
      u.searchParams.delete("u");
      a.setAttribute("href", u.search ? u.search : location.pathname);
    } catch (e) {}
  }
  if (mode === "device") {
    var queued = false;
    var watch = function () { if (queued) return; queued = true; requestAnimationFrame(function () { queued = false; decorate(); }); };
    document.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target : null; if (!t || mode !== "device") return;
      var b = t.closest(".m7si-out, .cn-notyou, .r4ps-notyou");
      if (b) { e.preventDefault(); e.stopImmediatePropagation(); return signOut(); }
      var a = t.closest('a[href*="u="]'); if (a) fixLink(a);
    }, true);
    var startWatch = function () { decorate(); new MutationObserver(watch).observe(document.body, { childList: true, subtree: true }); };
    if (document.body) startWatch(); else document.addEventListener("DOMContentLoaded", startWatch);
  }

  window.StudioSignin = {
    token: function () { return tok; },
    isDevice: function () { return mode === "device"; },
    // the page has no client to show
    noLink: function (S, fallback) {
      if (OFF) return false;
      if (mode === "device") {
        var t = tok;
        call("signin_token_state", { p_token: t }).then(function (r) { return (r && r.state) || "unknown"; }, function () { return "net"; })
          .then(function (st) {
            if (st === "net" || st === "ok") return offline();      // the key still works: a passing fault, keep the sign-in
            tok = null; mode = null; ls.set(KEY, null); show({ reason: st });
          });
        return true;
      }
      if (hasU || hasC) return false;
      ready().then(function (ok) {
        if (!ok) return fallback && fallback();
        var n = ss.get(NOTE); ss.set(NOTE, null);
        show({ reason: n || null });
      });
      return true;
    },
    // get_review said "passcode": a switched-off shared link, or a real passcode
    gate: function (res, S, fallback) {
      if (OFF || hasU || !hasC || !S || !S.code) return false;
      var code = S.code;
      call("signin_link_state", { p_code: code }).then(function (st) {
        if (!st || !st.shared_off) return fallback && fallback();
        var s = saved();
        if (!s) return show({ reason: "shared", code: code });
        call("get_me", { p_token: s.t }).then(function (r) {
          var c = r && r.clients && r.clients.find(function (x) { return x.code === code; });
          if (c) return goIn(s.t, code);
          show({ reason: "shared", code: code });
        }, function () { show({ reason: "shared", code: code }); });
      }, function () { if (fallback) fallback(); });
      return true;
    },
    show: show
  };
})();
