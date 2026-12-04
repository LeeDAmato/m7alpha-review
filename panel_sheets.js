/* Studio by M7Alpha: editable sheets on the Documents page (builder S, 3 Dec 2026). Needs setup_49 (proposed).
   A sheet is a table kept in the database, on a client's Documents page next to the PDFs. The team edits it here like a
   simple spreadsheet (or a session with panel_sheets_admin.py); it downloads as Excel or CSV. Lee decides, per sheet,
   whether the client sees it ("Show on their Documents page") and whether their people may change it ("They can edit").
   One global only: window.M7Sheets. panel_docs.js calls M7Sheets.join(list, ctx, docs) after it fills its list; nothing
   else on the page changes. CSS classes start with ss-. Nothing is kept on the device except the sort of each sheet.
   Before setup_49 runs: clients see their documents exactly as today; the team sees "New sheet" switched off with one
   line saying sheets are not switched on yet. A save is never shown as done until the server has read it back.
   Fix round 2 (3 Dec 2026): every refusal or failure is shown in fixed plain words (sayErr), never the server's own text. */
(function () {
  "use strict";
  if (window.M7Sheets) return;

  const LIM = { rows: 5000, cols: 40, cell: 2000 };
  const KINDS = [["words", "Words"], ["number", "Number"], ["date", "Date"], ["yesno", "Yes / no"], ["choice", "Pick from a list"], ["link", "Link"]];
  const KNAME = Object.fromEntries(KINDS);
  const RNW = 52, HH = 40, RH = 36, FH = 36;              // row-number column, header, row and totals heights (px)
  const MISSING = /PGRST202|Could not find the function|HTTP 404|schema cache/i;
  const WAIT_LINE = "Sheets are not switched on yet. They start working once Lee says yes to the update that comes with them.";
  const CLEAR_WAIT = "Clearing old history is not switched on yet. It starts working once you say yes to the update that comes with it.";     // setup_51
  // "They can edit" is the board owner's switch only (Lee; index.html keeps setup_43's is_board_owner() as TEAM.owner, as
  // panel_tasks.js and r4_tv.js read it). The database checks it again (sheet_team_client_edit -> is_board_owner()).
  const isOwner = () => { try { return TEAM.owner === true; } catch (e) { return false; } };
  const LIMIT_LINE = "Up to 5,000 rows, 40 columns and 2,000 characters in a cell.";
  const FORMULA_LINE = "A list, not a calculator: no formulas. What you type is kept as you typed it; the totals are worked out on this screen.";
  const WHY = {
    not_a_number: "This column takes a number, like 120 or 65.50.", not_a_date: "This column takes a date, like 30/11/2026.",
    not_yes_no: "This column takes yes or no.", not_a_link: "A link starts with https://, mailto: or tel:.", too_long: "Up to 2,000 characters in a cell.",
    not_a_choice: "Pick one of the choices for this column.", not_a_value: "This can't go in a cell.", no_column: "That column is not there any more. Press Refresh.",
    no_row: "That row is not there any more. Press Refresh.", kind_mismatch: "Some cells in this column don't fit the new kind.", name_taken: "Another column already has that name.",
    name: "A column name needs 1 to 80 characters.", choices: "A pick-list needs at least one choice (up to 50, each up to 80 characters).", title: "A title needs 1 to 200 characters.",
    note: "The note can be up to 1,000 characters.", version_needed: "Please press Refresh and try again.", not_for_clients: "Only M7Alpha can do that.",
    version: "Please press Refresh and try again.", cells: "This can't go in a cell.", no_place: "That row is not there any more. Press Refresh.",
    width: "A column can be 40 to 800 pixels wide.", kind: "Pick a kind from the list.", unknown_op: "That change can't be made here.",
    not_a_row: "A row of the file doesn't fit the columns.", too_many_values: "A row of the file has more values than there are columns.",
  };
  // every answer that is not a success, in fixed plain words: the server's own text never reaches the screen
  const LIMIT_SAY = { rows: "A sheet holds up to 5,000 rows.", columns: "A sheet holds up to 40 columns.",
    changes: "That is too much to save at once. Save it in smaller parts.", kept_rows: "This sheet has kept too many deleted rows. Ask M7Alpha to tidy it.",
    day: "Too many changes to this list today. Ask M7Alpha." };
  const KEPT_OWNER = "This sheet has kept too many deleted rows. Open History and press Clear old history.";          // for the owner, who has the button
  // round 4b: a save refused because it was too large (no numbers, no technical words)
  const HELD_HEAD = "That change is too large to save in one go.";
  const HELD_TEXT = "What you typed is still on your screen, and nothing more is saved until you choose. Try again sends it in smaller parts; Give it up puts the list back as it was last saved.";
  const SAY = {
    missing: WAIT_LINE, net: "No answer just now. Please try again in a moment.",
    stale: "Someone changed it meanwhile. Press Refresh, then try again.",
    stale_columns: "The columns changed since you opened the sheet. Press Refresh, then try again.",
    not_found: "This sheet isn't here any more.", not_shown: "Show it on their Documents page first.", not_owner: "Only Lee can change this.",
    not_allowed: "You are not signed in as the team any more. Sign in again.", sign_in: "Please sign in to change this list.",
    not_editable: "M7Alpha has switched off changes to this list.", not_for_clients: "Only M7Alpha can do that.",
    cleared: "That part of the history has been cleared.", no_entry: "That change is not in the history any more. Open History again.",
    empty: "There was nothing to save.", bad: "Some values don't fit their column.", columns: "Add at least one column.",
  };
  // r: an answer {error, what, problems}, an Error from api() (message "missing" or "net") or from failed() (.code), or a code
  function sayErr(r) {
    const e = r instanceof Error ? (r.code || (r.missing ? "missing" : "net")) : r && typeof r === "object" ? r.error : r;
    if (e === "limit") return (r.what === "kept_rows" && isOwner() ? KEPT_OWNER : LIMIT_SAY[r.what]) || LIMIT_SAY.changes;
    if (e === "bad" && r && r.problems && r.problems[0] && WHY[r.problems[0].code]) return WHY[r.problems[0].code];
    return SAY[e] || WHY[e] || "That didn't work. Press Refresh and try again.";
  }
  const lead = (head, s) => head + (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);     // "Not saved: " + "a sheet holds ..."
  const ICON = {
    sheet: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.05-4.95M19 4.5V8h-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12M12 6v12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };

  // ---------- small helpers ----------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v; else if (k === "text") el.textContent = v; else if (k === "html") el.innerHTML = v;   // html: our own icons only
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) { if (kid == null || kid === false) continue; el.append(kid.nodeType ? kid : document.createTextNode(String(kid))); }
    return el;
  }
  const icon = (n) => h("span", { class: "ss-ic", html: ICON[n] });
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const shortDay = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.getDate() + " " + MON[d.getMonth()]; };
  const when = (iso) => { const d = new Date(iso); if (isNaN(d)) return ""; return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) + ", " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }); };
  const whenS = (iso) => { const d = new Date(iso); if (isNaN(d)) return ""; return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) + ", " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }); };
  const whenY = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.getDate() + " " + MON[d.getMonth()] + " " + d.getFullYear() + ", " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }); };     // a cleared date can be a year ago
  const pgTime = (t) => String(t || "").replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");      // Postgres text time -> ISO
  const plural = (n, one, many) => n.toLocaleString("en-GB") + " " + (n === 1 ? one : (many || one + "s"));
  const isUuid = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s || ""));
  let TMPN = 0; const tmpId = () => "t" + Date.now().toString(36) + (++TMPN);
  const same = (a, b) => (a == null && b == null) || (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-9 : JSON.stringify(a) === JSON.stringify(b));

  // dates: kept as "YYYY-MM-DD"; typed as 30/11/2026, 30.11.2026, 2026-11-30 or 30 Nov 2026
  function validYmd(y, m, d) { if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1) return false; return d <= new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  const pad = (n) => String(n).padStart(2, "0");
  function parseDate(t) {
    t = String(t).trim(); let m;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) { const y = +m[1], mo = +m[2], d = +m[3]; return validYmd(y, mo, d) ? `${y}-${pad(mo)}-${pad(d)}` : null; }
    if ((m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})$/.exec(t))) { let y = +m[3]; if (y < 100) y += 2000; const d = +m[1], mo = +m[2]; return validYmd(y, mo, d) ? `${y}-${pad(mo)}-${pad(d)}` : null; }
    if ((m = /^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{4})$/.exec(t))) { const mo = MON.findIndex((x) => x.toLowerCase() === m[2].toLowerCase()) + 1; const y = +m[3], d = +m[1]; return mo && validYmd(y, mo, d) ? `${y}-${pad(mo)}-${pad(d)}` : null; }
    return null;
  }
  const showDate = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "")); return m ? `${+m[3]} ${MON[+m[2] - 1]} ${m[1]}` : String(s || ""); };
  const SAFE_LINK = /^(https?:\/\/|mailto:|tel:)[^\s<>"]+$/i;

  // One value for one column, the same rules as public._ss_norm in setup_49: {v} (null = empty) or {e: reason}
  function norm(kind, choices, raw) {
    if (raw == null) return { v: null };
    if (typeof raw === "boolean") { if (kind === "yesno") return { v: raw }; raw = raw ? "Yes" : "No"; }
    if (typeof raw === "number") { if (kind === "number") return Math.abs(raw) < 1e15 && isFinite(raw) ? { v: raw } : { e: "not_a_number" }; raw = String(raw); }
    let t = String(raw);
    if (t.trim() === "") return { v: null };
    if (t.length > LIM.cell) return { e: "too_long" };
    if (kind === "words") return { v: t };
    t = t.trim();
    if (kind === "number") {
      let s = t.replace(/^[€£$]\s*/, "").replace(/\s+/g, "");
      if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
      if (/^-?\d{1,15}(\.\d{1,10})?$/.test(s)) return { v: Number(s) };
      return { e: "not_a_number" };
    }
    if (kind === "date") { const d = parseDate(t); return d ? { v: d } : { e: "not_a_date" }; }
    if (kind === "yesno") { const l = t.toLowerCase(); if (["yes", "y", "true", "1", "x"].includes(l)) return { v: true }; if (["no", "n", "false", "0"].includes(l)) return { v: false }; return { e: "not_yes_no" }; }
    if (kind === "choice") { const c = (choices || []).find((x) => String(x).toLowerCase() === t.toLowerCase()); return c != null ? { v: c } : { e: "not_a_choice" }; }
    if (kind === "link") { if (/^www\./i.test(t)) t = "https://" + t; return SAFE_LINK.test(t) ? { v: t } : { e: "not_a_link" }; }
    return { e: "not_a_value" };
  }
  const why = (code, col) => code === "not_a_choice" && col ? "Pick one of: " + (col.choices || []).join(", ") + "." : WHY[code] || "This could not be saved. Press Refresh and try again.";
  // the words shown in a cell, and the text put in the editor or the clipboard
  function shown(col, v) {
    if (v == null) return "";
    if (col.kind === "number") return typeof v === "number" ? v.toLocaleString("en-GB", { maximumFractionDigits: 10 }) : String(v);
    if (col.kind === "date") return showDate(v);
    if (col.kind === "yesno") return v === true ? "Yes" : v === false ? "No" : String(v);
    if (col.kind === "link") return String(v).replace(/^(mailto|tel):/i, "");        // the number or the address, never the prefix
    return String(v);
  }
  // an error carrying a fixed code (the answer's own "error"), for sayErr
  const codeErr = (r) => { const x = new Error("code"); x.code = (r && r.error) || "net"; x.what = r && r.what; return x; };
  function plain(col, v) {
    if (v == null) return "";
    if (col.kind === "yesno") return v === true ? "Yes" : v === false ? "No" : String(v);
    if (col.kind === "date") { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v)); return m ? `${+m[3]}/${+m[2]}/${m[1]}` : String(v); }
    return String(v);
  }

  // ---------- CSV ----------
  function parseCSV(text, delim) {
    text = String(text || "").replace(/^﻿/, "");
    if (!delim) {
      const first = text.split(/\r?\n/, 1)[0] || "";
      const count = (c) => { let n = 0, q = false; for (const ch of first) { if (ch === '"') q = !q; else if (ch === c && !q) n++; } return n; };
      delim = [",", ";", "\t"].map((c) => [c, count(c)]).sort((a, b) => b[1] - a[1])[0][0];
    }
    const rows = []; let row = [], cell = "", q = false, i = 0;
    while (i < text.length) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"' && cell === "") q = true;
      else if (ch === delim) { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += ch;
      i++;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    while (rows.length && rows[rows.length - 1].every((c) => c === "")) rows.pop();
    return rows;
  }
  const csvCell = (s) => { s = s == null ? "" : String(s); return /[",\r\n;]/.test(s) || /^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  function toCSV(cols, rows) {
    const out = [cols.map((c) => csvCell(c.name)).join(",")];
    rows.forEach((r) => out.push(cols.map((c) => { const v = r.data[c.id]; return csvCell(v == null ? "" : c.kind === "date" ? v : plain(c, v)); }).join(",")));
    return "﻿" + out.join("\r\n") + "\r\n";
  }

  // ---------- Excel out (a small stored zip, as panel_leads.js does; plus typed dates, numbers and links) ----------
  const xesc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  const colName = (i) => { let s = ""; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const excelSerial = (ymd) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd); return m ? (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 864e5 : null; };
  function crc32(buf) { let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
  function zip(files) {
    const enc = new TextEncoder(), parts = [], central = []; let offset = 0;
    files.forEach(({ name, data }) => {
      const nb = enc.encode(name), db = enc.encode(data), crc = crc32(db);
      const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, db.length, true); lh.setUint32(22, db.length, true); lh.setUint16(26, nb.length, true);
      parts.push(new Uint8Array(lh.buffer), nb, db);
      const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, db.length, true); ch.setUint32(24, db.length, true); ch.setUint16(28, nb.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), nb); offset += 30 + nb.length + db.length;
    });
    const csize = central.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  const XSTYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<numFmts count="1"><numFmt numFmtId="164" formatCode="d mmm yyyy"/></numFmts>` +
    `<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/></font></fonts>` +
    `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF4F1EC"/></patternFill></fill></fills>` +
    `<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs>` +
    `<cellXfs count="4"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf fontId="2" applyFont="1"/></cellXfs></styleSheet>`;
  // cols: [{name, kind, width}], rows: [[value]] in the stored forms (number, "YYYY-MM-DD", true/false, text)
  function writeXlsx(title, cols, rows) {
    const links = [];
    const head = `<row r="1">` + cols.map((c, i) => `<c r="${colName(i)}1" s="1" t="inlineStr"><is><t xml:space="preserve">${xesc(c.name)}</t></is></c>`).join("") + `</row>`;
    const body = rows.map((r, ri) => `<row r="${ri + 2}">` + cols.map((c, ci) => {
      const v = r[ci], ref = colName(ci) + (ri + 2);
      if (v == null || v === "") return "";
      if (c.kind === "number" && typeof v === "number") return `<c r="${ref}"><v>${v}</v></c>`;
      if (c.kind === "date") { const n = excelSerial(String(v)); if (n != null) return `<c r="${ref}" s="2"><v>${n}</v></c>`; }
      if (c.kind === "yesno") return `<c r="${ref}" t="inlineStr"><is><t>${v === true ? "Yes" : v === false ? "No" : xesc(v)}</t></is></c>`;
      if (c.kind === "link" && SAFE_LINK.test(String(v))) { links.push([ref, String(v)]); return `<c r="${ref}" s="3" t="inlineStr"><is><t xml:space="preserve">${xesc(v)}</t></is></c>`; }
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xesc(v)}</t></is></c>`;
    }).join("") + `</row>`).join("");
    const widths = "<cols>" + cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.max(10, Math.min(60, Math.round((c.width || 160) / 7)))}" customWidth="1"/>`).join("") + "</cols>";
    const pane = `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`;
    const af = cols.length ? `<autoFilter ref="A1:${colName(cols.length - 1)}${rows.length + 1}"/>` : "";
    const hl = links.length ? "<hyperlinks>" + links.map(([ref], i) => `<hyperlink ref="${ref}" r:id="rId${i + 1}"/>`).join("") + "</hyperlinks>" : "";
    const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${pane}${widths}<sheetData>${head}${body}</sheetData>${af}${hl}</worksheet>`;
    const name = (String(title || "Sheet").replace(/[\\\/?*\[\]:]/g, " ").trim() || "Sheet").slice(0, 31);
    const files = [
      { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>` },
      { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
      { name: "xl/workbook.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xesc(name)}" sheetId="1" r:id="rId1"/></sheets>${cols.length ? `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${xesc(name.replace(/'/g, "''"))}'!$A$1:$${colName(cols.length - 1)}$${rows.length + 1}</definedName></definedNames>` : ""}</workbook>` },
      { name: "xl/_rels/workbook.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
      { name: "xl/styles.xml", data: XSTYLES },
      { name: "xl/worksheets/sheet1.xml", data: sheet },
    ];
    if (links.length) files.push({ name: "xl/worksheets/_rels/sheet1.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      links.map(([, url], i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xesc(url)}" TargetMode="External"/>`).join("") + `</Relationships>` });
    return zip(files);
  }

  // ---------- Excel in: our own small reader (zip directory + the browser's own deflate, DOMParser). First sheet only. ----------
  async function unzip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf); let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error("not_xlsx");
    const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true); const out = {};
    const dec = new TextDecoder();
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("not_xlsx");
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      out[name] = { method, csize, lho };
      p += 46 + nlen + xlen + clen;
    }
    const read = async (name) => {
      const e = out[name]; if (!e) return null;
      const lnl = dv.getUint16(e.lho + 26, true), lxl = dv.getUint16(e.lho + 28, true);
      const data = u8.subarray(e.lho + 30 + lnl + lxl, e.lho + 30 + lnl + lxl + e.csize);
      if (e.method === 0) return dec.decode(data);
      if (e.method !== 8 || typeof DecompressionStream === "undefined") throw new Error("xlsx_unsupported");
      const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return await new Response(ds).text();
    };
    return { names: Object.keys(out), read };
  }
  const BUILTIN_DATE = new Set([14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
  async function readXlsx(buf) {
    const z = await unzip(buf);
    const xml = (s) => (s ? new DOMParser().parseFromString(s, "application/xml") : null);
    const all = (doc, tag) => (doc ? Array.from(doc.getElementsByTagNameNS("*", tag)) : []);
    const wb = xml(await z.read("xl/workbook.xml"));
    const date1904 = all(wb, "workbookPr").some((e) => /^(1|true)$/.test(e.getAttribute("date1904") || ""));
    let target = "xl/worksheets/sheet1.xml";
    const first = all(wb, "sheet")[0];
    if (first) {
      const rid = first.getAttribute("r:id") || first.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
      const rel = all(xml(await z.read("xl/_rels/workbook.xml.rels")), "Relationship").find((r) => r.getAttribute("Id") === rid);
      if (rel) { const t = rel.getAttribute("Target"); target = t.startsWith("/") ? t.slice(1) : "xl/" + t.replace(/^\.\//, ""); }
    }
    const strings = all(xml(await z.read("xl/sharedStrings.xml")), "si").map((si) => all(si, "t").filter((t) => !(t.parentNode && t.parentNode.localName === "rPh")).map((t) => t.textContent).join(""));
    const st = xml(await z.read("xl/styles.xml"));
    const custom = {}; all(st, "numFmt").forEach((f) => { custom[+f.getAttribute("numFmtId")] = f.getAttribute("formatCode") || ""; });
    const cellXfs = all(st, "cellXfs")[0];
    const xfDate = cellXfs ? Array.from(cellXfs.children).filter((e) => e.localName === "xf").map((xf) => {
      const id = +(xf.getAttribute("numFmtId") || 0);
      if (BUILTIN_DATE.has(id)) return true;
      const code = (custom[id] || "").replace(/"[^"]*"|\\.|\[[^\]]*\]/g, "").toLowerCase();
      return !!code && /[dy]/.test(code) && !/^[hms:.\s]+$/.test(code);
    }) : [];
    const sh = xml(await z.read(target));
    if (!sh) throw new Error("not_xlsx");
    const rows = [];
    all(sh, "row").forEach((rw, idx) => {
      const rn = (+rw.getAttribute("r") || idx + 1) - 1, out = [];
      let ci = 0;
      Array.from(rw.children).filter((c) => c.localName === "c").forEach((c) => {
        const ref = c.getAttribute("r");
        if (ref) { const L = /^([A-Z]+)/.exec(ref)[1]; ci = 0; for (const ch of L) ci = ci * 26 + (ch.charCodeAt(0) - 64); ci -= 1; }
        const t = c.getAttribute("t") || "n", s = +(c.getAttribute("s") || 0);
        const vEl = all(c, "v")[0], raw = vEl ? vEl.textContent : null;
        let v = null;
        if (t === "s") v = raw == null ? null : strings[+raw] ?? "";
        else if (t === "inlineStr") v = all(c, "t").map((x) => x.textContent).join("");
        else if (t === "str") v = raw;
        else if (t === "b") v = raw === "1";
        else if (t === "e") v = null;
        else if (raw != null && raw !== "") {
          const num = Number(raw);
          if (xfDate[s] && isFinite(num)) { const d = new Date(Date.UTC(1899, 11, 30) + Math.round((num + (date1904 ? 1462 : 0)) * 864e5)); v = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
          else v = isFinite(num) ? num : raw;
        }
        out[ci] = v; ci++;
      });
      rows[rn] = out;
    });
    const w = rows.reduce((m, r) => Math.max(m, r ? r.length : 0), 0);
    const dense = []; for (let i = 0; i < rows.length; i++) { const r = rows[i] || []; const d = []; for (let j = 0; j < w; j++) d.push(r[j] == null ? "" : r[j]); dense.push(d); }
    while (dense.length && dense[dense.length - 1].every((c) => c === "")) dense.pop();
    while (dense.length && dense[0].every((c) => c === "")) dense.shift();
    return dense;
  }
  async function readFile(file) {
    const name = (file.name || "").toLowerCase();
    if (name.endsWith(".xlsx")) return readXlsx(await file.arrayBuffer());
    if (name.endsWith(".xls")) throw new Error("old_xls");
    return parseCSV(await file.text());
  }
  const FILE_ERR = { not_xlsx: "This file couldn't be read as an Excel file.", xlsx_unsupported: "This browser can't open Excel files. Save it as CSV and try again.",
    old_xls: "This is an old Excel file (.xls). In Excel, save it as .xlsx or CSV first." };
  // the kind a column of values looks like (nothing is ever guessed as a pick-list: the editor chooses that)
  function guessKind(vals) {
    const v = vals.filter((x) => x !== "" && x != null);
    if (!v.length) return "words";
    if (v.every((x) => typeof x === "boolean" || /^(yes|no|y|n|true|false)$/i.test(String(x).trim()))) return "yesno";
    if (v.every((x) => typeof x === "number" || norm("number", null, x).v != null)) return "number";
    if (v.every((x) => parseDate(x) != null)) return "date";
    if (v.every((x) => /^(https?:\/\/|mailto:|tel:|www\.)\S+$/i.test(String(x).trim()))) return "link";
    return "words";
  }
  function saveBlob(blob, name) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  const fileBase = (t) => (String(t || "Sheet").replace(/[^\w &().,-]+/g, " ").replace(/\s+/g, " ").trim() || "Sheet") + " " + new Date().toISOString().slice(0, 10);

  // ---------- the database ----------
  function api(ctx) {
    const team = !!ctx.team;
    const call = async (fn, args) => {
      let r;
      try { r = await ctx.rpc(fn, args); }
      catch (e) { const m = String((e && e.message) || e); const x = new Error(MISSING.test(m) ? "missing" : "net"); x.missing = MISSING.test(m); throw x; }   // the server's text stays off the screen
      return r;
    };
    const link = () => ({ p_token: ctx.token || null, p_client_code: ctx.code });
    return {
      team,
      list: () => team ? call("get_sheets_team", { p_client_code: ctx.code }) : call("get_sheets", link()),
      read: (id) => team ? call("get_sheet_team", { p_id: id }) : call("get_sheet", Object.assign(link(), { p_id: id })),
      save: (id, changes, sv) => team ? call("sheet_team_save", { p_id: id, p_changes: changes, p_sheet_version: sv == null ? null : sv })
        : call("sheet_client_save", Object.assign(link(), { p_id: id, p_changes: changes })),
      create: (title, note, columns, rows) => call("sheet_team_create", { p_client_code: ctx.code, p_title: title, p_note: note || null, p_columns: columns, p_rows: rows || [] }),
      share: (id, on) => call("sheet_team_share", { p_id: id, p_on: !!on }),
      clientEdit: (id, on) => call("sheet_team_client_edit", { p_id: id, p_on: !!on }),
      history: (id, row, before) => call("sheet_team_history", { p_id: id, p_row: row || null, p_before: before || null, p_limit: 200 }),
      putBack: (id, fromId, after, row) => call("sheet_team_put_back", { p_id: id, p_from_id: fromId || null, p_after: after || null, p_row: row || null }),
      clearLook: (id, days) => call("sheet_team_clear_look", { p_id: id, p_days: days }),
      clear: (id, upTo) => call("sheet_team_clear", { p_id: id, p_up_to: upTo }),
    };
  }

  // ---------- dialogs and menus (our own, so they look like the Studio and work on a phone) ----------
  function modal(title, body, buttons, opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const prev = document.activeElement;
      const close = (v) => { box.remove(); document.removeEventListener("keydown", onKey, true); try { prev && prev.focus({ preventScroll: true }); } catch (e) {} resolve(v); };
      const btns = (buttons || [["Close", null, "ss-ghost"]]).map(([label, val, cls]) => h("button", { class: "ss-btn " + (cls || "ss-main"), type: "button", "data-val": String(val),
        onclick: async (e) => { if (opts.check && val && !(await opts.check(val, e.currentTarget))) return; close(val); } }, label));
      const card = h("div", { class: "ss-mcard" + (opts.wide ? " ss-mwide" : ""), role: "dialog", "aria-modal": "true", "aria-label": title },
        h("h3", { class: "ss-mtitle", text: title }), h("div", { class: "ss-mbody" }, body), h("div", { class: "ss-mrow" }, btns));
      const box = h("div", { class: "ss-modal ss-scope" + (document.body.classList.contains("night") ? " ss-night" : ""), onmousedown: (e) => { if (e.target === box && !opts.sticky) close(null); } }, card);
      const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); if (!(opts.busy && opts.busy())) close(null); } };
      document.addEventListener("keydown", onKey, true);
      document.body.append(box);
      const f = card.querySelector("input, select, textarea") || btns[btns.length - 1];
      setTimeout(() => { try { f.focus({ preventScroll: true }); } catch (e) {} }, 30);
      if (opts.onOpen) opts.onOpen(card, close);
    });
  }
  const askYes = (title, text, yes, danger) => modal(title, h("p", { class: "ss-mtext", text }), [["Cancel", false, "ss-ghost"], [yes, true, danger ? "ss-danger" : "ss-main"]]).then((v) => v === true);
  let openMenu = null;
  function popMenu(anchor, items) {
    if (openMenu) openMenu();
    const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, bottom: anchor.y, top: anchor.y, right: anchor.x };
    const menu = h("div", { class: "ss-menu ss-scope" + (document.body.classList.contains("night") ? " ss-night" : ""), role: "menu" },
      items.filter(Boolean).map((it) => it === "-" ? h("hr", { class: "ss-mhr" }) : h("button", { class: "ss-mi" + (it.danger ? " ss-mdanger" : ""), type: "button", role: "menuitem", disabled: it.disabled || null, title: it.hint || null,
        onclick: () => { done(); it.fn && it.fn(); } }, it.label)));
    document.body.append(menu);
    const mw = menu.offsetWidth, mh = menu.offsetHeight;
    menu.style.left = Math.max(8, Math.min(window.innerWidth - mw - 8, r.left)) + "px";
    menu.style.top = (r.bottom + mh + 8 > window.innerHeight ? Math.max(8, r.top - mh - 4) : r.bottom + 4) + "px";
    const away = (e) => { if (!menu.contains(e.target)) done(); };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); done(); } };
    function done() { menu.remove(); document.removeEventListener("mousedown", away, true); document.removeEventListener("keydown", key, true); openMenu = null; }
    setTimeout(() => { document.addEventListener("mousedown", away, true); document.addEventListener("keydown", key, true); }, 0);
    openMenu = done;
    const f = menu.querySelector(".ss-mi:not([disabled])"); if (f) f.focus({ preventScroll: true });
    return done;
  }

  // ---------- the Documents page: the sheets join the list ----------
  let lastJoin = null;
  const clientNameOf = (ctx) => ctx.clientName || ((ctx.clients && ctx.clients.find && ctx.clients.find((c) => c.code === ctx.code)) || {}).name || "The client";

  async function join(list, ctx, docs) {
    if (!list || !ctx) return;
    lastJoin = { list, ctx, docs };
    const A = api(ctx), team = A.team;
    let r;
    try { r = await A.list(); }
    catch (e) {
      if (team && e.missing && list.isConnected) { list.querySelectorAll(".ss-bar").forEach((x) => x.remove()); list.prepend(teamBar(ctx, null, true)); }
      return;                                              // a client sees the page exactly as it was
    }
    if (!list.isConnected || !r || r.error) return;
    list.querySelectorAll(".ss-bar, .ss-tile").forEach((x) => x.remove());
    const sheets = r.sheets || [];
    if (team) list.prepend(teamBar(ctx, sheets, false));
    if (!sheets.length) return;
    if (!team) list.querySelectorAll(":scope > .dc-empty").forEach((x) => x.remove());
    // merged with the documents by date (theirs: when shown; ours: when made or changed)
    const tiles = Array.from(list.querySelectorAll(":scope > .dc-doc"));
    const dateOf = (i) => { const d = (docs || [])[i] || {}; return new Date(d.shared_at || d.created_at || 0).getTime(); };
    sheets.forEach((s) => {
      const k = new Date((team ? s.updated_at : s.shared_at || s.updated_at) || 0).getTime();
      const tile = sheetTile(ctx, s, sheets, r.signed_in);
      const at = tiles.findIndex((t, i) => !t.classList.contains("ss-tile") && dateOf(i) < k && !t.classList.contains("dc-waiting"));
      if (at >= 0) list.insertBefore(tile, tiles[at]); else list.append(tile);
    });
  }
  function rejoin() { if (lastJoin && lastJoin.list.isConnected) join(lastJoin.list, lastJoin.ctx, lastJoin.docs); }

  function teamBar(ctx, sheets, missing) {
    const btn = h("button", { class: "ss-btn ss-main", type: "button", disabled: missing || null, onclick: () => newSheet(ctx, sheets || []) }, icon("plus"), "New sheet");
    return h("div", { class: "ss-bar ss-scope" }, btn,
      h("p", { class: "ss-barline", text: missing ? WAIT_LINE : "A sheet is a table you keep here, like a simple spreadsheet. It downloads as Excel. " + LIMIT_LINE }));
  }

  function stateLine(s) {
    if (s.hidden_at) return "Taken off their pages";
    if (!s.shown) return "Not shown to them yet";
    return "Shown on their Documents page · " + (s.edit_on ? "They can edit" : "Only M7Alpha can change it");
  }
  function sheetTile(ctx, s, all, signedIn) {
    const team = !!ctx.team;
    const open = () => openSheet(ctx, s.id, { meta: s, all });
    const by = team && s.updated_by ? " by " + s.updated_by : "";
    const editLine = !team ? (s.edit_on ? (s.can_edit ? "You can change this list" : "You can change this list once you sign in") : "Only M7Alpha can change this list") : null;
    return h("article", { class: "dc-doc ss-tile ss-scope" + (team ? " dc-team" : "") },
      h("button", { class: "dc-thumb ss-thumb", type: "button", "aria-label": "Open " + s.title, onclick: open }, icon("sheet")),
      h("div", { class: "dc-info" },
        h("span", { class: "dc-kind ss-kind", text: "Sheet · " + plural(s.rows || 0, "row") }),
        h("h3", { class: "dc-title", text: s.title }),
        s.note ? h("p", { class: "dc-note", text: s.note }) : null,
        team ? h("p", { class: "dc-state ss-state", text: stateLine(s) }) : h("p", { class: "ss-editline" + (s.edit_on ? " ss-can" : ""), text: editLine }),
        h("p", { class: "dc-date", text: "Updated " + shortDay(s.updated_at) + by }),
        h("div", { class: "dc-row" },
          h("button", { class: "dc-btn dc-main", type: "button", onclick: open }, "Open"),
          h("button", { class: "dc-btn dc-ghost", type: "button", onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await quickDownload(ctx, s.id, s.title); } finally { b.disabled = false; } } }, icon("down"), "Download for Excel"))));
  }
  async function quickDownload(ctx, id, title) {
    try {
      const r = await api(ctx).read(id);
      if (!r || r.error) throw new Error((r && r.error) || "x");
      const cols = r.columns || [];
      saveBlob(writeXlsx(r.sheet.title, cols, (r.rows || []).map((x) => cols.map((c) => x.data[c.id]))), fileBase(r.sheet.title) + ".xlsx");
      ctx.toast && ctx.toast("Downloading " + title);
    } catch (e) { ctx.toast && ctx.toast("The download didn't work. Please try again."); }
  }

  // ---------- a new sheet: empty with typed columns, from Excel or CSV, or the same columns as another sheet ----------
  function colEditor(initial) {
    const box = h("div", { class: "ss-cols" });
    const add = (c) => {
      c = c || { name: "", kind: "words", choices: [] };
      const name = h("input", { class: "ss-in ss-cname", type: "text", maxlength: "80", placeholder: "Column name", value: c.name || "", "aria-label": "Column name" });
      const kind = h("select", { class: "ss-in ss-ckind", "aria-label": "Kind" }, KINDS.map(([v, l]) => h("option", { value: v, text: l, selected: v === (c.kind || "words") || null })));
      const ch = h("input", { class: "ss-in ss-cch", type: "text", placeholder: "Choices, with commas: Hotel, Guesthouse", value: (c.choices || []).join(", "), "aria-label": "Choices" });
      const showCh = () => { ch.hidden = kind.value !== "choice"; };
      kind.addEventListener("change", showCh); showCh();
      const row = h("div", { class: "ss-crow" }, name, kind, h("button", { class: "ss-x", type: "button", "aria-label": "Take this column out", onclick: () => row.remove() }, icon("x")), ch);
      box.append(row);
      return row;
    };
    (initial && initial.length ? initial : [{ name: "Name", kind: "words" }]).forEach(add);
    const read = () => Array.from(box.querySelectorAll(".ss-crow")).map((r) => ({ name: r.querySelector(".ss-cname").value.trim(), kind: r.querySelector(".ss-ckind").value,
      choices: r.querySelector(".ss-ckind").value === "choice" ? r.querySelector(".ss-cch").value.split(",").map((x) => x.trim()).filter(Boolean) : [] }));
    return { el: h("div", {}, box, h("button", { class: "ss-btn ss-ghost ss-sm", type: "button", onclick: () => { if (box.children.length < LIM.cols) add().querySelector("input").focus(); } }, icon("plus"), "Add a column")), read };
  }
  function checkCols(cols) {
    if (!cols.length) return "Add at least one column.";
    if (cols.length > LIM.cols) return "Up to 40 columns.";
    const seen = new Set();
    for (const c of cols) {
      if (!c.name || c.name.length > 80) return "Every column needs a name (up to 80 characters).";
      if (seen.has(c.name.toLowerCase())) return `Two columns are called "${c.name}".`;
      seen.add(c.name.toLowerCase());
      if (c.kind === "choice" && !c.choices.length) return `"${c.name}" is a pick-list: type its choices, with commas.`;
    }
    return null;
  }
  async function newSheet(ctx, sheets) {
    const A = api(ctx);
    const title = h("input", { class: "ss-in", type: "text", maxlength: "200", placeholder: "For example: Places to stay", "aria-label": "Title" });
    const note = h("textarea", { class: "ss-in ss-note", maxlength: "1000", rows: "2", placeholder: "A short note for whoever opens it (you can leave this empty)", "aria-label": "Note" });
    const msg = h("p", { class: "ss-merr", role: "alert" });
    let way = "empty", fileRows = null, fileCols = null;
    const ce = colEditor();
    const filePane = h("div", { class: "ss-filepane" });
    const fileIn = h("input", { type: "file", accept: ".xlsx,.csv,.txt,text/csv", class: "ss-in", "aria-label": "Excel or CSV file" });
    const headChk = h("input", { type: "checkbox", checked: true });
    const prev = h("div", { class: "ss-prev" });
    const drawPreview = () => {
      prev.replaceChildren();
      if (!fileRows) return;
      const hasHead = headChk.checked, data = hasHead ? fileRows.slice(1) : fileRows;
      const w = fileRows.reduce((m, r) => Math.max(m, r.length), 0);
      const heads = Array.from({ length: w }, (_, j) => (hasHead ? String(fileRows[0][j] ?? "").trim() : "") || "Column " + (j + 1));
      fileCols = heads.map((nm, j) => ({ name: nm.slice(0, 80), kind: guessKind(data.map((r) => r[j])), choices: [] }));
      const ed = colEditor(fileCols); ed.el.querySelector(".ss-btn").remove(); filePane._ed = ed;
      const tbl = h("table", { class: "ss-ptable" }, h("thead", {}, h("tr", {}, heads.map((x) => h("th", { text: x })))),
        h("tbody", {}, data.slice(0, 8).map((r) => h("tr", {}, heads.map((_, j) => {        // shown as the sheet will show it (dates as "1 Dec 2026")
          if (r[j] == null || r[j] === "") return h("td", { text: "" });
          const n = norm(fileCols[j].kind, [], r[j]);
          return h("td", { text: n.e || n.v == null ? String(r[j]) : shown(fileCols[j], n.v) });
        })))));
      prev.append(h("p", { class: "ss-hint", text: `${plural(data.length, "row")} and ${plural(w, "column")} in the file. The first rows:` }), h("div", { class: "ss-pwrap" }, tbl),
        h("p", { class: "ss-hint", text: "The kind of each column (we guessed; change any that are wrong):" }), ed.el);
      if (data.length > LIM.rows) prev.prepend(h("p", { class: "ss-merr", text: `This file has ${data.length.toLocaleString("en-GB")} rows. A sheet holds up to 5,000.` }));
    };
    fileIn.addEventListener("change", async () => {
      msg.textContent = ""; fileRows = null; prev.replaceChildren(h("p", { class: "ss-hint", text: "Reading the file..." }));
      try {
        fileRows = await readFile(fileIn.files[0]);
        if (!fileRows.length) throw new Error("empty");
        if (!title.value.trim()) {                 // "made_up_rooms.csv" -> "Made up rooms"
          const t = fileIn.files[0].name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
          title.value = t.charAt(0).toUpperCase() + t.slice(1);
        }
        drawPreview();
      } catch (e) { prev.replaceChildren(); msg.textContent = FILE_ERR[e.message] || "This file couldn't be read. Is it an Excel (.xlsx) or CSV file?"; }
    });
    headChk.addEventListener("change", drawPreview);
    filePane.append(fileIn, h("label", { class: "ss-chk" }, headChk, " The first row holds the column names"), prev);
    const others = (sheets || []);
    const pick = h("select", { class: "ss-in", "aria-label": "Sheet to copy the columns from" }, others.map((s) => h("option", { value: s.id, text: s.title + " (" + plural(s.cols || 0, "column") + ")" })));
    const samePane = h("div", {}, others.length ? [h("p", { class: "ss-hint", text: "The new sheet gets the same columns, kinds and choices, with no rows." }), pick]
      : h("p", { class: "ss-hint", text: "This client has no other sheet yet." }));
    const panes = { empty: h("div", {}, h("p", { class: "ss-hint", text: "Type the columns. You can add, rename and move them later." }), ce.el), file: filePane, same: samePane };
    const tabs = h("div", { class: "ss-tabs", role: "tablist" }, [["empty", "Empty, with columns I type"], ["file", "From an Excel or CSV file"], ["same", "Same columns as another sheet"]].map(([k, l]) =>
      h("button", { class: "ss-tab" + (k === way ? " ss-on" : ""), type: "button", role: "tab", "aria-selected": String(k === way), onclick: (e) => {
        way = k; tabs.querySelectorAll(".ss-tab").forEach((t) => { t.classList.toggle("ss-on", t === e.currentTarget); t.setAttribute("aria-selected", String(t === e.currentTarget)); });
        Object.entries(panes).forEach(([n, p]) => { p.hidden = n !== way; }); msg.textContent = ""; } }, l)));
    Object.entries(panes).forEach(([n, p]) => { p.hidden = n !== way; });
    const body = h("div", { class: "ss-new" }, h("label", { class: "ss-lab" }, "Title", title), h("label", { class: "ss-lab" }, "Note", note), tabs, ...Object.values(panes), msg,
      h("p", { class: "ss-hint", text: "Only M7Alpha sees a new sheet until you show it on their Documents page. " + LIMIT_LINE }));
    let made = null;
    await modal("New sheet for " + clientNameOf(ctx), body, [["Cancel", null, "ss-ghost"], ["Make the sheet", "make", "ss-main"]], { wide: true, sticky: true, check: async (val, btn) => {
      msg.textContent = "";
      const t = title.value.trim();
      if (!t) { msg.textContent = "Give the sheet a title."; title.focus(); return false; }
      let cols, rows = [];
      if (way === "empty") cols = ce.read();
      else if (way === "file") {
        if (!fileRows || !filePane._ed) { msg.textContent = "Choose an Excel or CSV file first."; return false; }
        cols = filePane._ed.read();
        rows = (headChk.checked ? fileRows.slice(1) : fileRows).map((r) => cols.map((c, j) => (r[j] === "" || r[j] == null ? null : r[j])));
        if (rows.length > LIM.rows) { msg.textContent = "A sheet holds up to 5,000 rows."; return false; }
        const bad = [];
        rows.forEach((r, i) => r.forEach((v, j) => { const n = norm(cols[j].kind, cols[j].choices, v); if (n.e) bad.push(`row ${i + 1}, ${cols[j].name}: "${String(v).slice(0, 40)}" (${why(n.e, cols[j])})`); else r[j] = n.v; }));
        if (bad.length) { msg.textContent = `${plural(bad.length, "value")} don't fit their column. Change the column's kind, or fix the file. First: ` + bad.slice(0, 3).join("; "); return false; }
      } else {
        if (!pick.value) { msg.textContent = "There is no sheet to copy from."; return false; }
        try { const s = await A.read(pick.value); cols = (s.columns || []).map((c) => ({ name: c.name, kind: c.kind, choices: c.choices || [], width: c.width || undefined })); }
        catch (e) { msg.textContent = "That sheet didn't load. " + sayErr(e); return false; }
      }
      const problem = checkCols(cols);
      if (problem) { msg.textContent = problem; return false; }
      btn.disabled = true; btn.textContent = "Making it...";
      try {
        const r = await A.create(t, note.value.trim(), cols, rows);
        if (!r || r.error) {
          const p = (r && r.problems) || [], first = p[0] || {};
          const fc = first.col != null ? cols[Number(first.col) - 1] : null;        // the answer counts rows and columns from 1
          const where = first.row != null && fc ? ` (first: row ${first.row}, ${fc.name})` : first.row != null ? ` (first: row ${first.row})` : fc ? ` (${fc.name})` : "";
          msg.textContent = "It wasn't made. " + (r ? sayErr(r) + where : sayErr("net")); btn.disabled = false; btn.textContent = "Make the sheet"; return false;
        }
        made = r; return true;
      } catch (e) { msg.textContent = e.missing ? WAIT_LINE : "It wasn't made. " + sayErr(e); btn.disabled = false; btn.textContent = "Make the sheet"; return false; }
    } });
    if (made) { ctx.toast && ctx.toast("Sheet made: " + plural(made.rows || 0, "row")); rejoin(); openSheet(ctx, made.id, { all: sheets }); }
  }

  // ---------- the sheet itself ----------
  let current = null;
  async function openSheet(ctx, id, opts) {
    opts = opts || {};
    if (current) current.close(true);
    const t0 = performance.now();
    const A = api(ctx), team = A.team, client = !team;
    const night = document.body.classList.contains("night");
    const st = {
      sheet: null, cols: [], rows: [], byId: new Map(), view: [], sv: null, search: "", sort: null, canEdit: false, signedIn: false,
      sel: { r: 0, c: 0, r2: 0, c2: 0 }, ed: null, dirty: new Map(), adds: new Map(), dels: new Map(), moves: [], inflight: null, timer: null, retry: null,
      undo: [], redo: [], alias: new Map(), status: "idle", why: "", saveErr: false, totals: null, hist: null,
      held: null, room: null,             // round 4b: a save refused as too large, kept on screen and NOT sent again by itself; the size of the next tries
    };
    // ----- the frame -----
    const status = h("span", { class: "ss-status", "aria-live": "polite" });
    const titleEl = h("b", { class: "ss-vtitle" });
    const noteEl = h("span", { class: "ss-vnote" });
    const editLine = h("p", { class: "ss-vline" });
    const whyEl = h("p", { class: "ss-why", role: "status" });
    // round 4b: a save refused because it was too large waits here, with the two choices; nothing is sent until one is picked
    const heldBar = h("div", { class: "ss-held", role: "alert", hidden: true },
      h("p", { class: "ss-heldline" }, h("b", { text: HELD_HEAD }), " ", HELD_TEXT),
      h("div", { class: "ss-heldbtns" },
        h("button", { class: "ss-btn ss-main ss-sm", type: "button", onclick: () => tryAgain() }, "Try again"),
        h("button", { class: "ss-btn ss-ghost ss-sm", type: "button", onclick: () => giveUp() }, "Give it up")));
    const search = h("input", { class: "ss-in ss-search", type: "search", placeholder: "Search this sheet", "aria-label": "Search this sheet" });
    const count = h("span", { class: "ss-count" });
    const addBtn = h("button", { class: "ss-btn ss-ghost ss-sm", type: "button", onclick: () => addRow(null) }, icon("plus"), "Add row");
    const rowsBtn = h("button", { class: "ss-btn ss-ghost ss-sm", type: "button", "aria-haspopup": "menu", onclick: (e) => rowMenu(e.currentTarget) }, team ? "Rows: add, move, delete" : "Rows: add, delete");
    const sortNote = h("button", { class: "ss-btn ss-ghost ss-sm ss-sortnote", type: "button", hidden: true, onclick: () => { st.sort = null; saveSort(); rebuild(); } });
    const grid = h("div", { class: "ss-grid", tabindex: "0", role: "grid", "aria-label": "Sheet" });
    const canvas = h("div", { class: "ss-canvas" });
    const head = h("div", { class: "ss-hrow", role: "row" });
    const body = h("div", { class: "ss-rows" });
    const foot = h("div", { class: "ss-frow" });
    canvas.append(head, body, foot); grid.append(canvas);
    const shareBtn = h("button", { class: "ss-switch", type: "button", role: "switch", onclick: () => toggleShare() });
    const editBtn = h("button", { class: "ss-switch", type: "button", role: "switch", onclick: () => toggleClientEdit() });
    const histBtn = h("button", { class: "ss-btn ss-ghost ss-sm", type: "button", onclick: () => showHistory(null) }, icon("clock"), h("span", { class: "ss-lbl" }, "History"));
    const moreBtn = h("button", { class: "ss-btn ss-ghost ss-sm", type: "button", "aria-haspopup": "menu", onclick: (e) => moreMenu(e.currentTarget) }, "Title, or replace from Excel");
    const dlBtn = h("button", { class: "ss-btn ss-ghost ss-sm", type: "button", "aria-haspopup": "menu", onclick: (e) => popMenu(e.currentTarget, [
      { label: "Excel (.xlsx)", fn: () => download("xlsx") }, { label: "CSV (.csv), for other programs", fn: () => download("csv") }]) }, icon("down"), h("span", { class: "ss-lbl" }, "Download for Excel"));
    const refreshBtn = h("button", { class: "ss-btn ss-ghost ss-sm", type: "button", onclick: () => refresh(true) }, icon("refresh"), h("span", { class: "ss-lbl" }, "Refresh"));
    const signBtn = h("button", { class: "ss-btn ss-main ss-sm", type: "button", hidden: true, onclick: () => { try { window.StudioSignin && window.StudioSignin.show({}); } catch (e) {} } }, "Sign in");
    const drawer = h("aside", { class: "ss-drawer", hidden: true, "aria-label": "History" });
    const bar = h("div", { class: "ss-vbar" },
      h("button", { class: "ss-round", type: "button", "aria-label": "Close", onclick: () => close() }, icon("x")),
      h("div", { class: "ss-vhead" }, titleEl, noteEl),
      h("div", { class: "ss-vtools" }, status, refreshBtn, dlBtn, team ? histBtn : null, team ? moreBtn : null));
    // the two switches: the track (hollow grey when off, filled green when on) and the word On or Off beside each
    const shareState = h("span", { class: "ss-swstate" }), editState = h("span", { class: "ss-swstate" });
    const swNote = h("span", { class: "ss-swnote", hidden: true });
    const switches = team ? h("div", { class: "ss-switches" }, h("label", { class: "ss-swl" }, shareBtn, h("span", { text: "Shown on their Documents page" }), shareState),
      h("label", { class: "ss-swl" }, editBtn, h("span", { text: "They can edit" }), editState), swNote) : null;
    const tools = h("div", { class: "ss-vtools2" }, search, count, sortNote, addBtn, rowsBtn, switches);
    // how it works and the limits: for the team only (a client never sees this line)
    const lines = h("div", { class: "ss-lines" }, editLine, signBtn, team ? h("p", { class: "ss-fline", text: FORMULA_LINE + " " + LIMIT_LINE }) : null);
    // a cue that more columns are to the side (shown only while some are out of sight)
    const sideCue = h("button", { class: "ss-sidecue", type: "button", hidden: true, onclick: () => { grid.scrollBy({ left: Math.max(160, grid.clientWidth * 0.6), behavior: "smooth" }); } }, "More columns", h("span", { "aria-hidden": "true", text: " →" }));
    const view = h("div", { class: "ss-view ss-scope" + (night ? " ss-night" : ""), role: "dialog", "aria-modal": "true", "aria-label": "Sheet" },
      bar, tools, lines, whyEl, heldBar, h("div", { class: "ss-body" }, grid, sideCue, drawer));
    document.body.append(view);
    document.documentElement.classList.add("dc-noscroll");
    const prevFocus = document.activeElement;
    let pushed = false;
    try { window.history.pushState({ ssSheet: id }, ""); pushed = true; } catch (e) {}
    const onPop = () => close(true, true);
    window.addEventListener("popstate", onPop);
    const onDocKey = (e) => { if (e.key === "Escape" && !st.ed && !document.querySelector(".ss-modal, .ss-menu") && view.isConnected) { if (!drawer.hidden) { drawer.hidden = true; grid.focus(); } else close(); } };
    document.addEventListener("keydown", onDocKey);
    const onBeforeUnload = (e) => { if (pendingCount() || st.inflight || st.held) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", onBeforeUnload);

    // ----- reading -----
    const sortKey = () => "m7r-ss:sort:" + id;
    const saveSort = () => { try { st.sort ? localStorage.setItem(sortKey(), JSON.stringify(st.sort)) : localStorage.removeItem(sortKey()); } catch (e) {} };
    try { st.sort = JSON.parse(localStorage.getItem(sortKey()) || "null"); } catch (e) { st.sort = null; }
    setStatus("loading", "Opening...");
    async function load() {
      const r = await A.read(id);
      if (!r || r.error) throw codeErr(r);
      st.sheet = r.sheet; st.sv = r.sheet.version; st.cols = r.columns || [];
      st.rows = (r.rows || []).map((x) => ({ id: x.id, pos: x.pos, version: x.version, data: x.data || {}, err: null, unsaved: null, updated_by: x.updated_by, updated_at: x.updated_at }));
      st.byId = new Map(st.rows.map((x) => [x.id, x]));
      st.signedIn = team || !!r.signed_in;
      st.canEdit = team || !!r.can_edit;
      if (st.sort && !st.cols.some((c) => c.id === st.sort.col)) st.sort = null;
    }

    function frame() {
      titleEl.textContent = st.sheet.title; noteEl.textContent = st.sheet.note || "";
      view.setAttribute("aria-label", st.sheet.title);
      addBtn.hidden = !st.canEdit; rowsBtn.hidden = !st.canEdit;
      view.classList.toggle("ss-ro", !st.canEdit);                 // read only: no active-cell box
      if (team) {
        const shownNow = !!st.sheet.shown, editNow = !!st.sheet.edit_on;
        shareBtn.setAttribute("aria-checked", String(shownNow)); shareBtn.classList.toggle("ss-on", shownNow);
        shareState.textContent = shownNow ? "On" : "Off"; shareState.classList.toggle("ss-on", shownNow);
        editBtn.setAttribute("aria-checked", String(editNow)); editBtn.classList.toggle("ss-on", editNow);
        editState.textContent = editNow ? "On" : "Off"; editState.classList.toggle("ss-on", editNow);
        editBtn.disabled = !shownNow || !isOwner();
        const why = !isOwner() ? "Only Lee can change this." : shownNow ? "" : "Show it on their Documents page first.";
        editBtn.title = why; swNote.textContent = why; swNote.hidden = !why;           // said on the page, not only in a tooltip
        editLine.textContent = !shownNow ? "Only M7Alpha sees this sheet." : st.sheet.edit_on ? `${clientNameOf(ctx)} can see this sheet and change its cells and rows. Every change is in History with their name.`
          : `${clientNameOf(ctx)} can see this sheet. Only M7Alpha can change it.`;
      } else {
        const on = !!st.sheet.edit_on;
        editLine.textContent = on && st.canEdit ? "You can change this list. M7Alpha sees every change and who made it." : on ? "You can read this list. To change it, please sign in." : "Only M7Alpha can change this list.";
        editLine.classList.toggle("ss-can", on && st.canEdit);
        signBtn.hidden = !(on && !st.canEdit);
      }
    }
    // one message at a time: a failure ("error") is said once, in the full-width line under the tools, and the small
    // status beside the title is then empty; any other state clears that line
    function setStatus(kind, text) {
      st.status = kind; status.className = "ss-status ss-st-" + kind;
      if (kind === "error") { st.errLine = text || ""; status.replaceChildren(); paintWhy(); return; }
      st.errLine = "";
      status.replaceChildren(...(kind === "saved" ? [icon("ok")] : []), text || "");
      paintWhy();
    }
    function paintWhy() {
      const row = st.view[st.sel.r], col = st.cols[st.sel.c];
      const err = row && col && row.err && row.err[col.id];
      whyEl.textContent = err ? "Not saved: " + err.msg : st.errLine || "";
      whyEl.classList.toggle("ss-on", !!whyEl.textContent);
    }

    // ----- the view: search and sort (only on this screen) -----
    function rebuild() {
      const q = st.search.trim().toLowerCase();
      let v = st.rows.filter((r) => !q || st.cols.some((c) => shown(c, cellVal(r, c)).toLowerCase().includes(q)));
      if (st.sort) {
        const c = st.cols.find((x) => x.id === st.sort.col), dir = st.sort.dir;
        if (c) {
          const key = (r) => { const x = r.data[c.id]; return x == null ? null : c.kind === "number" ? Number(x) : c.kind === "yesno" ? (x ? 1 : 0) : String(x).toLowerCase(); };
          v = v.map((r, i) => [r, i]).sort((a, b) => { const x = key(a[0]), y = key(b[0]); if (x == null && y == null) return a[1] - b[1]; if (x == null) return 1; if (y == null) return -1;
            return (x < y ? -1 : x > y ? 1 : a[1] - b[1]) * (dir === "desc" ? -1 : 1); }).map((p) => p[0]);
        }
      }
      st.view = v;
      count.textContent = q ? `${v.length.toLocaleString("en-GB")} of ${plural(st.rows.length, "row")}` : plural(st.rows.length, "row");
      const sc = st.sort && st.cols.find((x) => x.id === st.sort.col);
      sortNote.hidden = !sc; if (sc) { const numeric = sc.kind === "number" || sc.kind === "date"; sortNote.textContent = `Sorted by ${sc.name} (${st.sort.dir === "desc" ? (numeric ? "largest first" : "Z to A") : (numeric ? "smallest first" : "A to Z")}, on your screen only) · Clear`; }
      clampSel(); layout(); paint(true);
    }
    const cellVal = (r, c) => (r.err && r.err[c.id] ? r.err[c.id].raw : r.data[c.id]);

    // ----- layout and painting (only the rows on screen are drawn) -----
    let colX = [], totalW = 0, colW = [], laidW = 0;
    const baseW = (c, i) => c.width || (i === 0 ? 220 : { words: 190, number: 120, date: 130, yesno: 96, choice: 150, link: 210 }[c.kind] || 160);
    const widthOf = (c, i) => colW[i] || baseW(c, i);
    // the widths on this screen: on a phone the first column takes at most about 45% of the width (with the row numbers);
    // on a wide screen the spare width goes to the word and link columns (those without a width of their own), so the
    // table uses the width it has
    function fitWidths() {
      const W = grid.clientWidth || 0; laidW = W;
      colW = st.cols.map((c, i) => baseW(c, i));
      if (W && W < 700 && colW.length) colW[0] = Math.min(colW[0], Math.max(96, Math.floor(W * 0.45) - RNW));
      const spare = W - RNW - colW.reduce((a, b) => a + b, 0) - 2;
      if (W >= 700 && spare > 0) {
        let grow = st.cols.map((c, i) => !c.width && (c.kind === "words" || c.kind === "link") ? i : -1).filter((i) => i >= 0);
        if (!grow.length) grow = st.cols.map((c, i) => (!c.width ? i : -1)).filter((i) => i >= 0);
        const sum = grow.reduce((a, i) => a + colW[i], 0) || 1;
        let left = spare;
        grow.forEach((i, n) => { const add = n === grow.length - 1 ? left : Math.floor(spare * colW[i] / sum); colW[i] += add; left -= add; });
      }
    }
    function layout() {
      fitWidths();
      colX = []; let x = RNW; st.cols.forEach((c, i) => { colX.push(x); x += widthOf(c, i); }); totalW = x;
      const hasNum = st.cols.some((c) => c.kind === "number");
      canvas.style.width = totalW + "px";
      body.style.height = Math.max(1, st.view.length) * RH + "px";
      head.replaceChildren(h("div", { class: "ss-hc ss-rn ss-stick0", style: `width:${RNW}px` }, ""), ...st.cols.map((c, i) => {
        const srt = st.sort && st.sort.col === c.id ? (st.sort.dir === "desc" ? " ▼" : " ▲") : "";
        return h("button", { class: "ss-hc" + (i === 0 ? " ss-stick1" : "") + (c.kind === "number" ? " ss-num" : ""), type: "button", style: `width:${widthOf(c, i)}px` + (i === 0 ? `;left:${RNW}px` : ""), role: "columnheader",
          title: c.name + " · " + KNAME[c.kind] + (c.kind === "choice" ? ": " + (c.choices || []).join(", ") : ""), "data-c": i, onclick: (e) => colMenu(e.currentTarget, i) },
          h("span", { class: "ss-hname", text: c.name + srt }), h("span", { class: "ss-hkind", text: KNAME[c.kind] }));
      }));
      foot.hidden = !hasNum; st.totals = null;
      if (!st.view.length) body.replaceChildren(h("p", { class: "ss-empty", style: `left:${RNW + 12}px`, text: st.rows.length ? "No row has those words." : st.canEdit ? "No rows yet. Press Add row, or paste from Excel." : "No rows yet." }));
    }
    function totals() {
      if (st.totals) return st.totals;
      const t = {}; st.cols.forEach((c) => { if (c.kind === "number") { let s = 0, n = 0; st.view.forEach((r) => { const v = r.data[c.id]; if (typeof v === "number") { s += v; n++; } }); t[c.id] = { s, n }; } });
      return (st.totals = t);
    }
    function paintFoot() {
      if (foot.hidden) return;
      const t = totals();
      foot.replaceChildren(h("div", { class: "ss-fc ss-rn ss-stick0", style: `width:${RNW}px` }, ""), ...st.cols.map((c, i) => h("div", { class: "ss-fc" + (i === 0 ? " ss-stick1" : "") + (c.kind === "number" ? " ss-num" : ""),
        style: `width:${widthOf(c, i)}px` + (i === 0 ? `;left:${RNW}px` : "") }, i === 0 && c.kind !== "number" ? "Total" + (st.search ? " (rows shown)" : "")
          : c.kind === "number" && t[c.id].n ? (Math.round(t[c.id].s * 1e6) / 1e6).toLocaleString("en-GB", { maximumFractionDigits: 6 }) : "")));
    }
    let drawn = new Map();
    function paint(all) {
      if (!st.view.length) { drawn.forEach((el) => el.remove()); drawn.clear(); paintFoot(); placeEditor(); updateCue(); return; }
      if (all) { drawn.forEach((el) => el.remove()); drawn.clear(); if (body.querySelector(".ss-empty")) body.replaceChildren(); }
      const top = grid.scrollTop, hgt = grid.clientHeight || 600;
      const first = Math.max(0, Math.floor(top / RH) - 6), last = Math.min(st.view.length - 1, Math.ceil((top + hgt) / RH) + 6);
      drawn.forEach((el, i) => { if (i < first || i > last) { el.remove(); drawn.delete(i); } });
      for (let i = first; i <= last; i++) if (!drawn.has(i)) { const el = rowEl(i); body.append(el); drawn.set(i, el); }
      paintSel(); paintFoot(); placeEditor(); updateCue();
    }
    function rowEl(i) {
      const r = st.view[i];
      const el = document.createElement("div");
      el.className = "ss-row" + (r.tmp ? " ss-new" : ""); el.style.top = i * RH + "px"; el.style.width = totalW + "px"; el.dataset.r = i; el.setAttribute("role", "row");
      const rn = document.createElement("div"); rn.className = "ss-c ss-rn ss-stick0"; rn.style.width = RNW + "px"; rn.textContent = String(st.rows.indexOf(r) + 1); rn.dataset.c = "-1";
      el.append(rn);
      st.cols.forEach((c, ci) => {
        const d = document.createElement("div");
        const err = r.err && r.err[c.id], uns = r.unsaved && r.unsaved.has(c.id);
        d.className = "ss-c ss-k-" + c.kind + (ci === 0 ? " ss-stick1" : "") + (err ? " ss-bad" : uns ? " ss-unsaved" : "");
        d.style.width = widthOf(c, ci) + "px"; if (ci === 0) d.style.left = RNW + "px";
        d.dataset.c = ci; d.setAttribute("role", "gridcell");
        const v = err ? err.raw : r.data[c.id];
        if (v != null && v !== "") {
          if (err) d.textContent = String(v);
          else if (c.kind === "link" && SAFE_LINK.test(String(v))) { const a = document.createElement("a"); a.href = String(v); a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = String(v).replace(/^https?:\/\/(www\.)?/i, "").replace(/^(mailto|tel):/i, "").replace(/\/$/, ""); d.append(a); }
          else if (c.kind === "yesno") { const s = document.createElement("span"); s.className = "ss-yn " + (v ? "ss-yes" : "ss-no"); s.textContent = v ? "Yes" : "No"; d.append(s); }
          else if (c.kind === "choice") { const s = document.createElement("span"); s.className = "ss-pill"; s.textContent = String(v); d.append(s); }
          else d.textContent = shown(c, v);
          if (c.kind === "words" && String(v).length > 24) d.title = String(v);
        }
        if (err) d.title = err.msg;
        el.append(d);
      });
      return el;
    }
    function paintSel() {
      const { r, c, r2, c2 } = st.sel; const ra = Math.min(r, r2), rb = Math.max(r, r2), ca = Math.min(c, c2), cb = Math.max(c, c2);
      drawn.forEach((el, i) => {
        const cells = el.children;
        for (let j = 1; j < cells.length; j++) { const ci = j - 1; cells[j].classList.toggle("ss-act", i === r && ci === c); cells[j].classList.toggle("ss-rng", (ra !== rb || ca !== cb) && i >= ra && i <= rb && ci >= ca && ci <= cb); }
        cells[0].classList.toggle("ss-rsel", i >= ra && i <= rb && ca === 0 && cb === st.cols.length - 1);
      });
      paintWhy();
    }
    let raf = 0;
    grid.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(false); }); }, { passive: true });
    window.addEventListener("resize", onResize);
    function onResize() { if (!view.isConnected) return; if (st.sheet && Math.abs((grid.clientWidth || 0) - laidW) > 1) { layout(); paint(true); } else paint(false); }
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => onResize()) : null;     // also when History opens or closes
    if (ro) ro.observe(grid);
    function updateCue() {
      const more = st.view.length > 0 && grid.scrollWidth - grid.scrollLeft - grid.clientWidth > 4;
      sideCue.hidden = !more || !drawer.hidden;
    }
    function clampSel() {
      const n = st.view.length, m = st.cols.length; const cl = (x, hi) => Math.max(0, Math.min(hi, x));
      st.sel.r = cl(st.sel.r, n - 1); st.sel.r2 = cl(st.sel.r2, n - 1); st.sel.c = cl(st.sel.c, m - 1); st.sel.c2 = cl(st.sel.c2, m - 1);
    }
    function reveal(r, c) {
      const vh = grid.clientHeight - HH - (foot.hidden ? 0 : FH), top = r * RH;
      if (top < grid.scrollTop) grid.scrollTop = top; else if (top + RH > grid.scrollTop + vh) grid.scrollTop = top + RH - vh;
      if (c > 0) { const left = colX[c], w = widthOf(st.cols[c], c), stick = RNW + widthOf(st.cols[0], 0);
        if (left - stick < grid.scrollLeft) grid.scrollLeft = left - stick; else if (left + w > grid.scrollLeft + grid.clientWidth) grid.scrollLeft = left + w - grid.clientWidth; }
    }
    function select(r, c, extend) {
      if (!st.view.length) return;
      r = Math.max(0, Math.min(st.view.length - 1, r)); c = Math.max(0, Math.min(st.cols.length - 1, c));
      if (extend) { st.sel.r2 = r; st.sel.c2 = c; } else st.sel = { r, c, r2: r, c2: c };
      reveal(extend ? r : st.sel.r, extend ? c : st.sel.c); paint(false);
    }
    const range = () => { const { r, c, r2, c2 } = st.sel; return { ra: Math.min(r, r2), rb: Math.max(r, r2), ca: Math.min(c, c2), cb: Math.max(c, c2) }; };

    // ----- mouse and touch -----
    let dragging = false;
    body.addEventListener("mousedown", (e) => {
      const cell = e.target.closest(".ss-c"); if (!cell) return;
      const r = +cell.parentNode.dataset.r, c = +cell.dataset.c;
      if (st.ed) commitEdit(false);
      if (c === -1) { if (e.shiftKey) { st.sel.r2 = r; st.sel.c = 0; st.sel.c2 = st.cols.length - 1; } else st.sel = { r, c: 0, r2: r, c2: st.cols.length - 1 }; paint(false); grid.focus({ preventScroll: true }); e.preventDefault(); return; }
      if (e.target.closest("a") && (e.ctrlKey || e.metaKey || !st.canEdit)) return;       // a link opens with Ctrl, or straight away when it can't be edited
      if (e.target.closest("a")) e.preventDefault();
      select(r, c, e.shiftKey); dragging = !e.shiftKey && e.button === 0;
      grid.focus({ preventScroll: true });
      e.preventDefault();
    });
    body.addEventListener("mousemove", (e) => { if (!dragging || !(e.buttons & 1)) { dragging = false; return; } const cell = e.target.closest(".ss-c"); if (!cell || cell.dataset.c === "-1") return;
      const r = +cell.parentNode.dataset.r, c = +cell.dataset.c; if (r !== st.sel.r2 || c !== st.sel.c2) { st.sel.r2 = r; st.sel.c2 = c; paint(false); } });
    document.addEventListener("mouseup", onUp);
    function onUp() { dragging = false; }
    body.addEventListener("dblclick", (e) => { const cell = e.target.closest(".ss-c"); if (!cell || cell.dataset.c === "-1") return; startEdit(); });
    let lastTap = { r: -1, c: -1, t: 0 };
    body.addEventListener("touchend", (e) => {
      const cell = e.target.closest(".ss-c"); if (!cell || cell.dataset.c === "-1") return;
      const r = +cell.parentNode.dataset.r, c = +cell.dataset.c, now = Date.now();
      if (lastTap.r === r && lastTap.c === c && now - lastTap.t < 1500 && st.canEdit) { e.preventDefault(); startEdit(); }
      lastTap = { r, c, t: now };
    });
    body.addEventListener("contextmenu", (e) => { const cell = e.target.closest(".ss-c"); if (!cell || !st.canEdit) return; e.preventDefault();
      const r = +cell.parentNode.dataset.r; if (r < range().ra || r > range().rb) select(r, Math.max(0, +cell.dataset.c), false); rowMenu({ x: e.clientX, y: e.clientY }); });

    // ----- the keyboard -----
    grid.addEventListener("keydown", (e) => {
      if (st.ed || e.target !== grid) return;
      const k = e.key, ctrl = e.ctrlKey || e.metaKey, { r, c } = st.sel;
      const mv = (dr, dc) => { e.preventDefault(); if (e.shiftKey && k.startsWith("Arrow")) select(st.sel.r2 + dr, st.sel.c2 + dc, true); else select(r + dr, c + dc, false); };
      if (k === "ArrowDown") return mv(1, 0); if (k === "ArrowUp") return mv(-1, 0); if (k === "ArrowRight") return mv(0, 1); if (k === "ArrowLeft") return mv(0, -1);
      if (k === "Tab") { e.preventDefault(); return select(r, c + (e.shiftKey ? -1 : 1), false); }
      if (k === "PageDown") return mv(Math.max(1, Math.floor(grid.clientHeight / RH) - 2), 0);
      if (k === "PageUp") return mv(-Math.max(1, Math.floor(grid.clientHeight / RH) - 2), 0);
      if (k === "Home") { e.preventDefault(); return select(ctrl ? 0 : r, 0, false); }
      if (k === "End") { e.preventDefault(); return select(ctrl ? st.view.length - 1 : r, st.cols.length - 1, false); }
      if (ctrl && (k === "z" || k === "Z") && !e.shiftKey) { e.preventDefault(); return undo(); }
      if (ctrl && (k === "y" || k === "Y" || ((k === "z" || k === "Z") && e.shiftKey))) { e.preventDefault(); return redoIt(); }
      if (ctrl && (k === "a" || k === "A")) { e.preventDefault(); st.sel = { r: 0, c: 0, r2: st.view.length - 1, c2: st.cols.length - 1 }; return paint(false); }
      if (k === "Escape") { if (st.sel.r !== st.sel.r2 || st.sel.c !== st.sel.c2) { e.preventDefault(); e.stopPropagation(); st.sel.r2 = r; st.sel.c2 = c; paint(false); } return; }
      if (!st.canEdit || !st.view.length) return;
      const col = st.cols[c];
      if (k === "Enter" || k === "F2") { e.preventDefault(); if (col.kind === "yesno" && k === "Enter") return setCells([{ row: st.view[r], col, raw: !(st.view[r].data[col.id] === true) }]); return startEdit(); }
      if (k === " " && col.kind === "yesno") { e.preventDefault(); return setCells([{ row: st.view[r], col, raw: !(st.view[r].data[col.id] === true) }]); }
      if (k === "Delete" || k === "Backspace") { e.preventDefault(); return clearRange(); }
      if (!ctrl && !e.altKey && k.length === 1) { e.preventDefault(); startEdit(k); }
    });
    grid.addEventListener("copy", (e) => { if (st.ed) return; e.preventDefault(); e.clipboardData.setData("text/plain", copyText()); });
    grid.addEventListener("cut", (e) => { if (st.ed) return; e.preventDefault(); e.clipboardData.setData("text/plain", copyText()); if (st.canEdit) clearRange(); });
    grid.addEventListener("paste", (e) => { if (st.ed || !st.canEdit) return; e.preventDefault(); pasteText(e.clipboardData.getData("text/plain")); });
    search.addEventListener("input", () => { clearTimeout(search._t); search._t = setTimeout(() => { st.search = search.value; rebuild(); }, 120); });
    search.addEventListener("keydown", (e) => { if (e.key === "Escape" && search.value) { e.stopPropagation(); search.value = ""; st.search = ""; rebuild(); } if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); grid.focus(); } });

    // ----- the cell editor (one, floating over the cell) -----
    function startEdit(first) {
      if (!st.canEdit || !st.view.length) return;
      const r = st.view[st.sel.r], c = st.cols[st.sel.c]; if (!r || !c) return;
      st.sel.r2 = st.sel.r; st.sel.c2 = st.sel.c; reveal(st.sel.r, st.sel.c);
      let el;
      const cur = cellVal(r, c);
      if (c.kind === "choice" && first == null) {
        el = h("select", { class: "ss-ed ss-edsel", "aria-label": c.name }, h("option", { value: "", text: "(empty)" }), (c.choices || []).map((x) => h("option", { value: x, text: x, selected: x === cur || null })));
        el.addEventListener("change", () => commitEdit(true, 0));
      } else {
        el = h("textarea", { class: "ss-ed", rows: "1", spellcheck: c.kind === "words" ? "true" : "false", "aria-label": c.name, maxlength: String(LIM.cell + 50) });
        el.value = first != null ? first : cur == null ? "" : plain(c, cur);
        if (c.kind === "date" && first == null) el.placeholder = "30/11/2026";
        el.addEventListener("input", grow);
      }
      el.addEventListener("keydown", edKey);
      el.addEventListener("blur", () => { setTimeout(() => { if (st.ed && st.ed.el === el && document.activeElement !== el) commitEdit(false); }, 0); });
      st.ed = { el, row: r, col: c, rIdx: st.sel.r, cIdx: st.sel.c, t0: performance.now() };
      canvas.append(el); placeEditor(); grow();
      el.focus({ preventScroll: true });
      if (el.setSelectionRange && first != null) el.setSelectionRange(el.value.length, el.value.length);
      else if (el.select && first == null && el.tagName === "TEXTAREA") el.setSelectionRange(el.value.length, el.value.length);
    }
    function grow() { const el = st.ed && st.ed.el; if (!el || el.tagName !== "TEXTAREA") return; el.style.height = RH + "px"; el.style.height = Math.min(180, Math.max(RH, el.scrollHeight + 2)) + "px"; }
    function placeEditor() {
      if (!st.ed) return;
      const i = st.view.indexOf(st.ed.row); if (i < 0) return cancelEdit();
      st.ed.rIdx = i;
      const ci = st.ed.cIdx, w = widthOf(st.cols[ci], ci);
      const left = ci === 0 ? grid.scrollLeft + RNW : colX[ci];
      Object.assign(st.ed.el.style, { top: HH + i * RH + "px", left: left + "px", width: Math.max(w, st.ed.col.kind === "words" ? 260 : w) + "px", minHeight: RH + "px" });
    }
    function edKey(e) {
      const k = e.key;
      if (k === "Escape") { e.preventDefault(); e.stopPropagation(); cancelEdit(); return; }
      if (k === "Enter" && !e.altKey && !e.shiftKey) { e.preventDefault(); commitEdit(true, 1, 0); return; }
      if (k === "Enter" && (e.altKey || e.shiftKey) && st.ed.col.kind === "words" && e.target.tagName === "TEXTAREA") { e.preventDefault(); const t = e.target, p = t.selectionStart; t.value = t.value.slice(0, p) + "\n" + t.value.slice(t.selectionEnd); t.setSelectionRange(p + 1, p + 1); grow(); return; }
      if (k === "Tab") { e.preventDefault(); commitEdit(true, 0, e.shiftKey ? -1 : 1); return; }
      if ((k === "ArrowUp" || k === "ArrowDown") && e.target.tagName === "TEXTAREA" && !e.target.value.includes("\n")) { e.preventDefault(); commitEdit(true, k === "ArrowUp" ? -1 : 1, 0); }
    }
    function cancelEdit() { if (!st.ed) return; const el = st.ed.el; st.ed = null; el.remove(); grid.focus({ preventScroll: true }); paint(false); }
    function commitEdit(focus, dr, dc) {
      if (!st.ed) return;
      const { el, row, col } = st.ed; const t1 = st.ed.t0;
      st.ed = null; const raw = el.value; el.remove();
      const before = cellVal(row, col);
      const changed = !(raw === (before == null ? "" : plain(col, before)) && !(row.err && row.err[col.id]));
      if (changed) setCells([{ row, col, raw: raw === "" ? null : raw }]);
      M7Sheets._perf.lastEdit = Math.round(performance.now() - t1);
      if (focus) { grid.focus({ preventScroll: true }); if (dr || dc) select(st.sel.r + (dr || 0), st.sel.c + (dc || 0), false); }
      paint(false);
    }

    // ----- changing cells (typing, paste, clear, undo) -----
    // changes: [{row, col, raw}] -> checked here first; good values go to the save queue, bad ones stay marked with why
    function setCells(changes, opts) {
      opts = opts || {};
      if (!st.canEdit) return;
      const undoList = [];
      let bad = 0;
      changes.forEach(({ row, col, raw }) => {
        const n = norm(col.kind, col.choices, raw);
        if (n.e) { row.err = row.err || {}; row.err[col.id] = { raw: raw, msg: why(n.e, col) }; bad++; return; }
        if (row.err && row.err[col.id]) { delete row.err[col.id]; if (!Object.keys(row.err).length) row.err = null; }
        const old = row.data[col.id];
        if (same(old, n.v)) return;
        if (n.v == null) delete row.data[col.id]; else row.data[col.id] = n.v;
        undoList.push({ key: keyOf(row), col: col.id, before: old == null ? null : old, after: n.v });
        queueCell(row, col.id, n.v);
      });
      if (undoList.length && !opts.noUndo) { st.undo.push({ type: "cells", list: undoList }); if (st.undo.length > 200) st.undo.shift(); st.redo = []; }
      st.totals = null; paint(true);
      if (bad && !opts.quiet) setStatus("bad", bad === 1 ? "1 cell not saved: it doesn't fit its column" : `${bad} cells not saved: they don't fit their columns`);
      return undoList;
    }
    const keyOf = (row) => row.id;
    const rowByKey = (k) => { while (st.alias.has(k)) k = st.alias.get(k); return st.byId.get(k) || null; };
    function clearRange() {
      const { ra, rb, ca, cb } = range(), ch = [];
      for (let i = ra; i <= rb; i++) for (let j = ca; j <= cb; j++) { const row = st.view[i], col = st.cols[j]; if (row && col && (row.data[col.id] != null || (row.err && row.err[col.id]))) ch.push({ row, col, raw: null }); }
      if (ch.length) setCells(ch);
    }
    function copyText() {
      const { ra, rb, ca, cb } = range(), lines = [];
      for (let i = ra; i <= rb; i++) { const row = st.view[i]; if (!row) continue; const out = []; for (let j = ca; j <= cb; j++) { const col = st.cols[j]; let s = plain(col, row.data[col.id]); if (col.kind === "date" && row.data[col.id]) s = row.data[col.id];
        out.push(/[\t\n"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s); } lines.push(out.join("\t")); }
      return lines.join("\r\n");
    }
    async function pasteText(text) {
      if (!text) return;
      let grid2 = parseCSV(text.replace(/\r?\n$/, ""), "\t");
      if (!grid2.length) return;
      const { ra, ca } = range();
      const rowsNeeded = ra + grid2.length - st.view.length;
      const colsOver = ca + Math.max(...grid2.map((r) => r.length)) - st.cols.length;
      if (rowsNeeded > 0) {
        if (st.sort || st.search) { setStatus("bad", "Clear the sort and the search first: the pasted rows go past the end of the sheet."); return; }
        if (st.rows.length + rowsNeeded > LIM.rows) { setStatus("bad", `That paste needs ${plural(rowsNeeded, "new row")}; a sheet holds up to 5,000.`); return; }
        if (rowsNeeded > 20 && !(await askYes("Add rows?", `The paste goes past the end of the sheet. Add ${plural(rowsNeeded, "new row")} for it?`, "Add the rows"))) return;
        for (let i = 0; i < rowsNeeded; i++) addRow(null, { quiet: true, noSelect: true, noUndo: true, batchAdd: true });
        rebuild(); schedule();
      }
      const ch = [];
      grid2.forEach((vals, i) => vals.forEach((v, j) => { const row = st.view[ra + i], col = st.cols[ca + j]; if (row && col) ch.push({ row, col, raw: v === "" ? null : v }); }));
      setCells(ch);
      st.sel = { r: ra, c: ca, r2: Math.min(st.view.length - 1, ra + grid2.length - 1), c2: Math.min(st.cols.length - 1, ca + Math.max(...grid2.map((r) => r.length)) - 1) };
      paint(false);
      if (colsOver > 0) ctx.toast && ctx.toast(`${plural(colsOver, "column")} of the paste didn't fit. Add columns first, then paste again.`);
    }

    // ----- rows -----
    function addRow(where, o) {
      o = o || {};
      if (!st.canEdit) return;
      if (st.rows.length >= LIM.rows) { setStatus("bad", "A sheet holds up to 5,000 rows."); return; }
      if (where && (st.sort || st.search)) { st.sort = null; saveSort(); st.search = ""; search.value = ""; }
      const tid = "tmp:" + tmpId();
      const row = { id: tid, tmp: true, pos: null, version: 0, data: {}, err: null, unsaved: new Set() };
      let at = st.rows.length;
      if (where && where.row) { const i = st.rows.indexOf(where.row); at = where.before ? i : i + 1; }
      st.rows.splice(at, 0, row); st.byId.set(tid, row);
      const nb = st.rows[at - 1], na = st.rows[at + 1];
      st.adds.set(tid, { tmp: tid.slice(4), after: where && !where.before && where.row ? where.row.id : null, before: where && where.before && where.row ? where.row.id : null, cells: {}, atEnd: !where });
      if (!where && nb) st.adds.get(tid).after = null;
      void na;
      if (!o.noUndo) { st.undo.push({ type: "add", key: tid }); st.redo = []; }
      if (!o.batchAdd) { rebuild(); if (!o.noSelect) { const i = st.view.indexOf(row); select(i, 0, false); grid.focus({ preventScroll: true }); } schedule(); }
      return row;
    }
    async function deleteRows(rows, ask) {
      if (!st.canEdit || !rows.length) return;
      if (ask !== false) {
        const label = rows.length === 1 ? `"${shown(st.cols[0], rows[0].data[st.cols[0].id]) || "this row"}"` : plural(rows.length, "row");
        if (!(await askYes(rows.length === 1 ? "Delete this row?" : `Delete ${plural(rows.length, "row")}?`,
          `Delete ${label}?` + (team ? " You can put it back from History." : " M7Alpha can put it back if you need it."), rows.length === 1 ? "Delete the row" : "Delete the rows", true))) return;
      }
      const undoRows = [];
      rows.forEach((row) => {
        undoRows.push({ data: Object.assign({}, row.data), at: st.rows.indexOf(row), id: row.id, tmp: !!row.tmp });
        if (row.tmp) { st.adds.delete(row.id); st.dirty.delete(row.id); if (st.inflight && st.inflight.addIds && st.inflight.addIds.has(row.id)) st.dels.set(row.id, 1); }
        else { st.dels.set(row.id, row.version); st.dirty.delete(row.id); }
        st.rows.splice(st.rows.indexOf(row), 1); st.byId.delete(row.id);
      });
      st.undo.push({ type: "del", rows: undoRows }); st.redo = [];
      rebuild(); schedule();
    }
    function moveRow(row, dir) {
      if (!team) return;
      const i = st.rows.indexOf(row), j = i + dir; if (i < 0 || j < 0 || j >= st.rows.length) return;
      if (st.sort) { st.sort = null; saveSort(); }
      const other = st.rows[j];
      if (row.tmp || other.tmp) { setStatus("bad", "Wait a moment until the new row is saved, then move it."); return; }
      st.rows.splice(i, 1); st.rows.splice(j, 0, row);
      st.moves.push(dir < 0 ? { op: "move", row: row.id, before: other.id } : { op: "move", row: row.id, after: other.id });
      rebuild(); select(st.view.indexOf(row), st.sel.c, false); schedule();
    }
    function selectedRows() { const { ra, rb } = range(); return st.view.slice(ra, rb + 1).filter(Boolean); }
    function rowMenu(anchor) {
      const rows = selectedRows(), row = rows[0], one = rows.length === 1;
      popMenu(anchor, [
        { label: "Add a row above", fn: () => addRow({ row, before: true }), disabled: !row },
        { label: "Add a row below", fn: () => addRow({ row: rows[rows.length - 1], before: false }), disabled: !row },
        team ? { label: "Move up", fn: () => moveRow(row, -1), disabled: !one || st.rows.indexOf(row) <= 0 } : null,
        team ? { label: "Move down", fn: () => moveRow(row, 1), disabled: !one || st.rows.indexOf(row) >= st.rows.length - 1 } : null,
        team ? { label: "History of this row", fn: () => showHistory(row), disabled: !one || !!row.tmp } : null,
        "-",
        { label: one ? "Delete this row" : `Delete ${plural(rows.length, "row")}`, fn: () => deleteRows(rows), disabled: !row, danger: true },
      ]);
    }

    // ----- the save queue: one save at a time; "Saved" only after the server has read the change back -----
    // one save carries at most ROOM changes and the rest go in the next one (a client's save is refused above 500)
    const ROOM = team ? 10000 : 400;
    function queueCell(row, colId, v) {
      if (row.tmp && st.adds.has(row.id)) st.adds.get(row.id).cells[colId] = v;
      else { if (!st.dirty.has(row.id)) st.dirty.set(row.id, {}); st.dirty.get(row.id)[colId] = v; }
      row.unsaved = row.unsaved || new Set(); row.unsaved.add(colId);
      schedule();
    }
    const pendingCount = () => st.dirty.size + st.adds.size + st.dels.size + st.moves.length;
    function schedule(now) {
      clearTimeout(st.timer);
      if (!pendingCount() || st.held) return;               // round 4b: held: wait for the person to choose
      if (st.status !== "error" || now) setStatus("saving", "Saving...");
      st.timer = setTimeout(flush, now ? 0 : 450);
    }
    async function flush() {
      if (st.inflight || st.held || !pendingCount()) return;
      clearTimeout(st.retry); st.retry = null;
      const ops = [], refs = [], sent = [];
      const addIds = new Set();
      let room = st.room || ROOM;                            // round 4b: smaller after a "Try again"
      const sendAdds = new Map(), restAdds = new Map();
      st.adds.forEach((a, k) => {
        if (room <= 0) { restAdds.set(k, a); return; }
        room--; sendAdds.set(k, a);
        const op = { op: "add", tmp: a.tmp, cells: Object.assign({}, a.cells) }; if (a.after && !String(a.after).startsWith("tmp:")) op.after = a.after; if (a.before && !String(a.before).startsWith("tmp:")) op.before = a.before;
        if (a.atEnd) { delete op.after; delete op.before; }
        ops.push(op); refs.push({ key: k }); addIds.add(k); Object.entries(a.cells).forEach(([c, v]) => sent.push({ key: k, col: c, v })); });
      const heldDirty = new Map(), sendDirty = new Map();
      const coming = new Set(st.moves.filter((m) => m.op === "restore").map((m) => m.row));      // deleted rows being brought back in this save: their cells go in the next one, with the version the row has then
      st.dirty.forEach((cells, k) => {
        const row = st.byId.get(k);
        if (!row || row.tmp || coming.has(k) || room <= 0) { heldDirty.set(k, cells); return; }            // its row is still being made or brought back, or this save is full: next time
        room--; sendDirty.set(k, cells);
        ops.push({ op: "set", row: k, v: row.version, cells: Object.assign({}, cells) }); refs.push({ key: k });
        Object.entries(cells).forEach(([c, v]) => sent.push({ key: k, col: c, v }));
      });
      const heldDels = new Map(), sendDels = new Map();
      st.dels.forEach((v, k) => { if (String(k).startsWith("tmp:") || room <= 0) { heldDels.set(k, v); return; } room--; sendDels.set(k, v); ops.push({ op: "delete", row: k, v }); refs.push({ key: k }); });
      const moves = st.moves.slice(0, Math.max(0, room)), restMoves = st.moves.slice(moves.length);
      moves.forEach((m) => { ops.push(m); refs.push({ key: m.row }); });
      if (!ops.length) return;
      st.inflight = { ops, refs, sent, addIds, adds: sendAdds, dirty: sendDirty, dels: sendDels, moves };
      st.adds = restAdds; st.dirty = heldDirty; st.dels = heldDels; st.moves = restMoves;
      setStatus("saving", "Saving...");
      let r;
      try { r = await A.save(id, ops, st.sv); }
      catch (e) { return failed(e.missing ? "missing" : "net"); }
      if (!view.isConnected) { st.inflight = null; return; }
      if (!r) return failed("net");
      if (r.error) return refused(r);
      done(r);
    }
    function putBack(inf) {                       // a refused or failed save: everything it carried goes back in the queue (newer edits win)
      inf.adds.forEach((a, k) => { if (st.byId.has(k)) { const cur = st.adds.get(k); st.adds.set(k, cur ? Object.assign(a, { cells: Object.assign({}, a.cells, cur.cells) }) : a); } });
      inf.dirty.forEach((cells, k) => { if (!st.byId.has(k)) return; st.dirty.set(k, Object.assign({}, cells, st.dirty.get(k) || {})); });
      inf.dels.forEach((v, k) => { if (!st.dels.has(k)) st.dels.set(k, v); });
      st.moves = inf.moves.concat(st.moves);
    }
    function done(r) {
      const inf = st.inflight; st.inflight = null;
      const ids = r.ids || {};
      inf.addIds.forEach((k) => {
        const real = ids[k.slice(4)], row = st.byId.get(k);
        if (!real) return;
        st.alias.set(k, real);
        if (row) { st.byId.delete(k); row.id = real; row.tmp = false; st.byId.set(real, row); }
        if (st.dirty.has(k)) { st.dirty.set(real, Object.assign({}, st.dirty.get(k))); st.dirty.delete(k); }
        if (st.dels.has(k)) { st.dels.delete(k); st.dels.set(real, 1); }
        st.adds.forEach((a) => { if (a.after === k) a.after = real; if (a.before === k) a.before = real; });
      });
      let mismatch = 0;
      (r.rows || []).forEach((x) => {
        const row = st.byId.get(x.id); if (!row) return;
        row.version = x.version; row.updated_by = x.updated_by || row.updated_by; row.updated_at = x.updated_at;
        const waiting = st.dirty.get(x.id) || {};
        st.cols.forEach((c) => { if (c.id in waiting) return; if (x.data[c.id] == null) delete row.data[c.id]; else row.data[c.id] = x.data[c.id]; });
      });
      inf.sent.forEach(({ key, col, v }) => {
        const real = String(key).startsWith("tmp:") ? ids[key.slice(4)] : key, row = st.byId.get(real); if (!row) return;
        const back = (r.rows || []).find((x) => x.id === real);
        const waiting = (st.dirty.get(real) || {});
        if (!back) { mismatch++; row.err = row.err || {}; row.err[col] = { raw: v, msg: "This row didn't come back after saving. Press Refresh to check it." }; return; }
        if (!same(back.data[col] == null ? null : back.data[col], v == null ? null : v)) {
          if (col in waiting) return;
          mismatch++; row.err = row.err || {}; row.err[col] = { raw: v, msg: "A different value was kept: " + (back.data[col] == null ? "(empty)" : String(back.data[col])) + ". Press Refresh." };
        } else if (!(col in waiting) && row.unsaved) { row.unsaved.delete(col); }
      });
      (r.deleted || []).forEach((k) => { const row = st.byId.get(k); if (row) { st.rows.splice(st.rows.indexOf(row), 1); st.byId.delete(k); } });
      if (r.columns) { st.cols = r.columns; st.sv = r.sheet_version; }
      else if (r.sheet_version != null) st.sv = r.sheet_version;
      if (r.title != null) { st.sheet.title = r.title; st.sheet.note = r.note; frame(); }
      st.saveErr = false;
      if (!pendingCount()) st.room = null;                   // round 4b: back to full-size saves once all is saved
      if (mismatch) setStatus("bad", mismatch === 1 ? "1 cell came back different. Press Refresh." : `${mismatch} cells came back different. Press Refresh.`);
      else if (pendingCount()) setStatus("saving", "Saving...");
      else setStatus("saved", "Saved " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
      M7Sheets._perf.lastSave = { ops: inf.ops.length, at: Date.now() };
      st.totals = null; rebuild();
      if (pendingCount()) schedule(true);
    }
    // no answer (or sheets not switched on yet): the only case that tries again by itself, every 10 seconds
    function failed(kind) {
      const inf = st.inflight; st.inflight = null; putBack(inf);
      markUnsaved(inf);
      st.saveErr = true;
      if (kind === "missing") { setStatus("error", "Not saved. " + WAIT_LINE + " Your changes are only on this screen."); paint(true); return; }
      setStatus("error", "Not saved: no answer just now. Your changes are kept on this screen; trying again in 10 seconds.");
      paint(true);
      clearTimeout(st.retry); st.retry = setTimeout(() => { if (view.isConnected) flush(); }, 10000);
    }
    function markUnsaved(inf) { inf.sent.forEach(({ key, col }) => { const row = rowByKey(key) || st.byId.get(key); if (row) { row.unsaved = row.unsaved || new Set(); row.unsaved.add(col); } }); }
    async function refused(r) {
      const inf = st.inflight; st.inflight = null;
      const e = r.error;
      if (e === "stale") { putBack(inf); markUnsaved(inf); setStatus("bad", "Not saved yet: choose which to keep"); return conflict(r.conflicts || []); }
      if (e === "bad") {
        // the cells the database would not take: marked, with why, and left out; the rest go again
        const problems = r.problems || []; let cellBad = 0, other = [];
        putBack(inf);
        problems.forEach((p) => {
          const ref = inf.refs[(p.i || 0) - 1], key = ref ? ref.key : p.row;
          const row = rowByKey(key) || st.byId.get(key); const col = st.cols.find((c) => c.id === p.col);
          if (row && col) {
            cellBad++; row.err = row.err || {}; row.err[col.id] = { raw: row.data[col.id], msg: why(p.code, col) };
            const d = st.dirty.get(row.id); if (d) { delete d[col.id]; if (!Object.keys(d).length) st.dirty.delete(row.id); }
            const a = st.adds.get(row.id); if (a) delete a.cells[col.id];
          } else other.push(why(p.code));
        });
        if (other.length || !cellBad) { markUnsaved(inf); st.saveErr = true; setStatus("error", lead("Not saved: ", other[0] || sayErr(r))); paint(true); return; }
        setStatus("bad", `${plural(cellBad, "cell")} not saved: ${cellBad === 1 ? "it doesn't" : "they don't"} fit. The rest is saving again.`);
        paint(true); if (pendingCount()) schedule(true);
        return;
      }
      // round 4b: refused because the save was too large: kept on screen and held, NOT put back in the queue (the next edit
      // used to send the same save again, and be refused again, for ever); the person chooses: try again, or give it up
      if (e === "limit" && (r.what === "changes" || r.what === "size")) return hold(inf);
      // refused for a reason (never tried again by itself): one plain message that says what to do
      putBack(inf); markUnsaved(inf); st.saveErr = true;
      const say = {
        not_editable: "Not saved: M7Alpha has switched off changes to this list. Your last change is only on this screen, so copy it if it matters. Refresh shows the list as M7Alpha has it.",
        not_found: "Not saved: this sheet is no longer on your page.", sign_in: "Not saved: please sign in to change this list.",
        not_allowed: team ? "Not saved: you are not signed in as the team any more. Sign in again." : "Not saved: this link can't change the list.",
      }[e] || lead("Not saved: ", sayErr(r));
      setStatus("error", say);
      if (e === "not_editable" || e === "not_found" || e === "sign_in") { st.canEdit = false; if (st.sheet && e !== "sign_in") st.sheet.edit_on = false; frame(); }
      if (e === "sign_in") { signBtn.hidden = false; }
      paint(true);
    }
    function hold(inf) {
      markUnsaved(inf); st.held = inf; st.saveErr = true; clearTimeout(st.timer);
      setStatus("held", "");                                 // one message only: the bar below says it
      heldBar.hidden = false; paint(true);
    }
    // Try again: the held changes go back in the queue (newer edits win) and are sent in parts half the size of the refused one
    function tryAgain() {
      const inf = st.held; if (!inf) return;
      st.held = null; heldBar.hidden = true; st.saveErr = false;
      st.room = Math.max(1, Math.floor(inf.ops.length / 2));
      putBack(inf); schedule(true);
    }
    // Give it up: the held changes are dropped; anything typed since is saved first; then the list is read again, so the
    // screen shows what is saved
    async function giveUp() {
      if (!st.held) return;
      st.held = null; st.room = null; heldBar.hidden = true; st.saveErr = false; st.undo = []; st.redo = [];
      setStatus("saving", "Saving...");
      if (pendingCount()) { await flushAll(); if (st.inflight || st.held || pendingCount()) return; }      // something else stopped it: its own message shows
      try { await load(); frame(); rebuild(); setStatus("saved", "Change given up. The list shows what is saved."); }
      catch (x) { setStatus("error", x.missing ? WAIT_LINE : lead("It didn't read: ", sayErr(x))); }
    }
    // somebody changed a row since it was read: show the newer value and yours, and ask which to keep. The team sees who
    // changed it; a client is never told who (the answer to a client carries no names), only that it changed
    async function conflict(list) {
      const c0 = st.cols[0];
      const items = list.map((cf) => {
        const row = st.byId.get(cf.row); const mine = st.dirty.get(cf.row) || {};
        const label = row ? shown(c0, row.data[c0.id]) : shown(c0, (cf.data || {})[c0.id]);
        const yoursDeleted = !row && st.dels.has(cf.row);
        const noTheirs = cf.deleted && !team;                       // a client gets nothing of a row that went
        const diffs = st.cols.filter((c) => c.id in mine).map((c) => h("tr", {}, h("td", { text: c.name }),
          noTheirs ? null : h("td", { text: shown(c, (cf.data || {})[c.id]) || "(empty)" }), h("td", { text: shown(c, mine[c.id]) || "(empty)" })));
        const what = team
          ? (cf.deleted ? ` was deleted by ${cf.deleted_by || cf.updated_by || "someone"}.` : ` was changed by ${cf.updated_by || "someone"}, ${when(cf.updated_at)}.`)
          : (cf.deleted ? " was deleted while you were typing." : yoursDeleted ? " was changed while you were deleting it." : " was changed while you were typing.");
        const heads = [h("th", { text: "Column" }), noTheirs ? null : h("th", { text: cf.deleted ? "Before it went" : team ? "Theirs" : "The newer one" }), h("th", { text: "Yours" })];
        return h("div", { class: "ss-cf" }, h("p", { class: "ss-cfh" }, h("b", { text: label || "A row" }), what),
          diffs.length ? h("table", { class: "ss-ctable" }, h("thead", {}, h("tr", {}, heads)), h("tbody", {}, diffs)) : null);
      });
      const allGone = list.every((cf) => cf.deleted);                // a client whose rows were all deleted meanwhile: no "newer one" to take
      const title = team ? "Someone else changed this"
        : (list.length === 1 ? "This row was " : "These rows were ") + (allGone ? "deleted" : "changed") + " while you were typing";
      const ask = team ? "Nothing has been saved yet. Which should stay?"
        : allGone ? "Nothing has been saved yet. Keep yours, or leave it deleted?" : "Nothing has been saved yet. Keep yours, or take the newer one?";
      const v = await modal(title, h("div", {}, h("p", { class: "ss-mtext", text: ask }), items),
        team ? [["Keep theirs", "theirs", "ss-ghost"], ["Keep mine", "mine", "ss-main"]]
          : [[allGone ? "Leave it deleted" : "Take the newer one", "theirs", "ss-ghost"], ["Keep yours", "mine", "ss-main"]], { sticky: true, wide: true });
      list.forEach((cf) => {
        const row = st.byId.get(cf.row);
        if (!row) {                                                  // a row deleted here that someone else changed meanwhile
          if (st.dels.has(cf.row)) {
            if (v === "mine" && !cf.deleted) st.dels.set(cf.row, cf.version);            // still delete it, over the newer version
            else { st.dels.delete(cf.row); if (!cf.deleted) { const back = { id: cf.row, version: cf.version, data: pickLive(cf.data || {}), err: null, unsaved: null }; st.rows.push(back); st.byId.set(cf.row, back); } }
          }
          return;
        }
        if (v === "mine") {
          if (cf.deleted) {
            const mine = Object.assign({}, cf.data || {}, row.data); st.dirty.delete(cf.row);
            if (team) { st.moves.push({ op: "restore", row: cf.row }); row.version = cf.version; st.dirty.set(cf.row, Object.assign({}, st.dirty.get(cf.row) || {}, pickLive(mine))); }
            else { st.rows.splice(st.rows.indexOf(row), 1); st.byId.delete(cf.row); const nr = addRow(null, { quiet: true, noSelect: true, noUndo: true }); st.cols.forEach((c) => { if (mine[c.id] != null) { nr.data[c.id] = mine[c.id]; st.adds.get(nr.id).cells[c.id] = mine[c.id]; } }); }
          } else row.version = cf.version;
        } else {
          st.dirty.delete(cf.row); row.unsaved = null; row.err = null;
          if (cf.deleted) { st.rows.splice(st.rows.indexOf(row), 1); st.byId.delete(cf.row); }
          else { row.version = cf.version; row.data = pickLive(cf.data || {}); }
        }
      });
      rebuild();
      if (pendingCount()) schedule(true); else setStatus("saved", team ? "Theirs kept" : allGone ? "Left deleted" : "The newer one is kept");
    }
    const pickLive = (d) => { const o = {}; st.cols.forEach((c) => { if (d[c.id] != null) o[c.id] = d[c.id]; }); return o; };

    // ----- undo / redo (cells and rows; columns are put back from History) -----
    function undo() { const a = st.undo.pop(); if (!a) return; applyUndo(a, false); }
    function redoIt() { const a = st.redo.pop(); if (!a) return; applyUndo(a, true); }
    function applyUndo(a, isRedo) {
      if (a.type === "cells") {
        const ch = a.list.map((x) => ({ row: rowByKey(x.key), col: st.cols.find((c) => c.id === x.col), raw: isRedo ? x.after : x.before })).filter((x) => x.row && x.col);
        setCells(ch, { noUndo: true });
        (isRedo ? st.undo : st.redo).push(a);
        if (ch[0]) { const i = st.view.indexOf(ch[0].row), j = st.cols.indexOf(ch[0].col); if (i >= 0) select(i, j, false); }
      } else if (a.type === "add") {
        const row = rowByKey(a.key);
        if (!isRedo) { if (row) deleteRows([row], false); st.undo.pop(); st.redo.push(a); }
        else { const nr = addRow(null, { noUndo: true }); a.key = nr.id; st.undo.push(a); }
      } else if (a.type === "del") {
        if (!isRedo) {
          a.rows.forEach((u) => {
            if (team && !u.tmp) { const back = { id: u.id, version: 0, data: Object.assign({}, u.data), err: null, unsaved: new Set(Object.keys(u.data)), pos: null };
              st.rows.splice(Math.min(u.at, st.rows.length), 0, back); st.byId.set(u.id, back); st.dels.delete(u.id); st.moves.push({ op: "restore", row: u.id }); back._restoring = true; }
            else { const nr = addRow(null, { noUndo: true, noSelect: true, batchAdd: true }); st.rows.splice(st.rows.indexOf(nr), 1); st.rows.splice(Math.min(u.at, st.rows.length), 0, nr);
              Object.entries(u.data).forEach(([c, v]) => { nr.data[c] = v; st.adds.get(nr.id).cells[c] = v; }); u.newKey = nr.id; }
          });
          st.redo.push(a); rebuild(); schedule();
        } else { const rows = a.rows.map((u) => rowByKey(u.newKey || u.id)).filter(Boolean); deleteRows(rows, false); st.undo.pop(); st.undo.push(a); }
      }
    }

    // ----- columns (the team) -----
    function colMenu(anchor, i) {
      const c = st.cols[i];
      const sortBy = (dir) => { st.sort = { col: c.id, dir }; saveSort(); rebuild(); };
      const filled = st.rows.filter((r) => r.data[c.id] != null).length;
      popMenu(anchor, [
        { label: c.kind === "number" || c.kind === "date" ? "Sort smallest first" : "Sort A to Z", fn: () => sortBy("asc") },
        { label: c.kind === "number" || c.kind === "date" ? "Sort largest first" : "Sort Z to A", fn: () => sortBy("desc") },
        st.sort ? { label: "Back to the sheet's own order", fn: () => { st.sort = null; saveSort(); rebuild(); } } : null,
        team ? "-" : null,
        team ? { label: "Rename", fn: () => colDialog("rename", i) } : null,
        team ? { label: "Change the kind (" + KNAME[c.kind] + ")", fn: () => colDialog("kind", i) } : null,
        team ? { label: "Add a column to the right", fn: () => colDialog("add", i), disabled: st.cols.length >= LIM.cols } : null,
        team ? { label: "Move left", fn: () => colOps([{ op: "col_move", col: c.id, before: st.cols[i - 1] && st.cols[i - 1].id }]), disabled: i === 0 } : null,
        team ? { label: "Move right", fn: () => colOps([{ op: "col_move", col: c.id, after: st.cols[i + 1] && st.cols[i + 1].id }]), disabled: i === st.cols.length - 1 } : null,
        team ? { label: `Delete this column (${plural(filled, "filled cell")})`, danger: true, disabled: st.cols.length <= 1, fn: async () => {
          if (await askYes(`Delete the column "${c.name}"?`, (filled ? `${plural(filled, "cell has", "cells have")} something in ${filled === 1 ? "it" : "them"}. ` : "It is empty. ") + "You can put it back from History.", "Delete the column", true)) colOps([{ op: "col_delete", col: c.id }]);
        } } : null,
      ]);
    }
    async function colDialog(mode, i) {
      const c = st.cols[i] || {};
      const name = h("input", { class: "ss-in", type: "text", maxlength: "80", value: mode === "add" ? "" : c.name, "aria-label": "Column name" });
      const kind = h("select", { class: "ss-in", "aria-label": "Kind" }, KINDS.map(([v, l]) => h("option", { value: v, text: l, selected: (mode === "add" ? "words" : c.kind) === v || null })));
      const ch = h("textarea", { class: "ss-in ss-note", rows: "3", placeholder: "One choice a line, or with commas", "aria-label": "Choices" });
      ch.value = (c.choices || []).join("\n");
      const chl = h("label", { class: "ss-lab" }, "Choices", ch);
      const msg = h("p", { class: "ss-merr", role: "alert" });
      const show = () => { chl.hidden = kind.value !== "choice"; }; kind.addEventListener("change", show); show();
      const bodyEl = h("div", { class: "ss-new" }, mode !== "kind" ? h("label", { class: "ss-lab" }, "Name", name) : null, mode !== "rename" ? h("label", { class: "ss-lab" }, "Kind", kind) : null, mode !== "rename" ? chl : null, msg,
        mode === "kind" ? h("p", { class: "ss-hint", text: "Every cell already in the column must fit the new kind. Words that are numbers (\"180\") become numbers." }) : null);
      const title = mode === "add" ? "Add a column" : mode === "rename" ? `Rename "${c.name}"` : `The kind of "${c.name}"`;
      await modal(title, bodyEl, [["Cancel", null, "ss-ghost"], [mode === "add" ? "Add the column" : "Save", "ok", "ss-main"]], { check: async (val, btn) => {
        const nm = name.value.trim(), kd = kind.value, chs = ch.value.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
        if (mode !== "kind" && (!nm || nm.length > 80)) { msg.textContent = WHY.name; return false; }
        if (mode !== "kind" && st.cols.some((x) => x.name.toLowerCase() === nm.toLowerCase() && (mode === "add" || x.id !== c.id))) { msg.textContent = WHY.name_taken; return false; }
        if (mode !== "rename" && kd === "choice" && !chs.length) { msg.textContent = WHY.choices; return false; }
        if (mode === "kind") { const bad = st.rows.filter((r) => r.data[c.id] != null && norm(kd, chs, r.data[c.id]).e).length; if (bad) { msg.textContent = `${plural(bad, "cell")} in this column ${bad === 1 ? "doesn't" : "don't"} fit "${KNAME[kd]}". Change ${bad === 1 ? "it" : "them"} first.`; return false; } }
        btn.disabled = true;
        const op = mode === "add" ? { op: "col_add", tmp: tmpId(), name: nm, kind: kd, choices: kd === "choice" ? chs : [], after: c.id }
          : mode === "rename" ? { op: "col_set", col: c.id, name: nm } : { op: "col_set", col: c.id, kind: kd, choices: kd === "choice" ? chs : [] };
        const ok = await colOps([op], msg);
        btn.disabled = false; return ok;
      } });
    }
    // column and title changes go alone, at once, with the sheet's version; then the sheet is read again
    async function colOps(ops, msgEl) {
      if (pendingCount() || st.inflight || st.held) { await flushAll(); if (pendingCount() || st.inflight || st.held) { const t = "Save the open changes first (see the message at the top)."; if (msgEl) msgEl.textContent = t; else setStatus("error", t); return false; } }
      setStatus("saving", "Saving...");
      let r;
      try { r = await A.save(id, ops, st.sv); }
      catch (e) { const t = e.missing ? "Not saved. " + WAIT_LINE : "Not saved: no answer just now. Please try again in a moment."; if (msgEl) msgEl.textContent = t; setStatus("error", t); return false; }
      if (!r || r.error) {
        const p0 = (r && r.problems || [])[0];
        const t = !r ? "No answer just now. Please try again in a moment."
          : r.error === "stale_columns" ? "Someone changed the columns since you opened this sheet. Press Refresh, then try again."
          : r.error === "bad" && p0 ? why(p0.code) + (p0.count ? ` (${plural(p0.count, "cell")})` : "")
          : sayErr(r);
        if (msgEl) msgEl.textContent = t; setStatus("error", lead("Not saved: ", t)); return false;
      }
      try { await load(); } catch (e) {}
      frame(); rebuild(); setStatus("saved", "Saved " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
      return true;
    }
    function flushAll() {
      return new Promise((res) => { let n = 0; const tick = () => { if ((!pendingCount() && !st.inflight) || n++ > 40 || st.saveErr) return res(); if (!st.inflight) flush(); setTimeout(tick, 150); }; tick(); });
    }

    // ----- More (the team): title and note, replace from Excel -----
    function moreMenu(anchor) {
      popMenu(anchor, [
        { label: "Rename the sheet or change its note", fn: () => renameSheet() },
        { label: "Replace from Excel or CSV", fn: () => replaceFromFile() },
      ]);
    }
    async function renameSheet() {
      const t = h("input", { class: "ss-in", type: "text", maxlength: "200", value: st.sheet.title, "aria-label": "Title" });
      const n = h("textarea", { class: "ss-in ss-note", maxlength: "1000", rows: "3", "aria-label": "Note" }); n.value = st.sheet.note || "";
      const msg = h("p", { class: "ss-merr", role: "alert" });
      await modal("The sheet's title and note", h("div", { class: "ss-new" }, h("label", { class: "ss-lab" }, "Title", t), h("label", { class: "ss-lab" }, "Note", n), msg),
        [["Cancel", null, "ss-ghost"], ["Save", "ok", "ss-main"]], { check: async () => { if (!t.value.trim()) { msg.textContent = WHY.title; return false; } return colOps([{ op: "sheet", title: t.value.trim(), note: n.value.trim() }], msg); } });
    }
    // Replace from Excel: read the file, match rows by the first column (or by order), show every change, then one batch
    async function replaceFromFile() {
      const pickF = h("input", { type: "file", accept: ".xlsx,.csv,.txt,text/csv", class: "ss-in", "aria-label": "Excel or CSV file" });
      const out = h("div", { class: "ss-diff" }, h("p", { class: "ss-hint", text: "The file's first row must hold the column names. Columns are matched by name; columns the file doesn't have are left as they are." }));
      let plan = null;
      pickF.addEventListener("change", async () => {
        plan = null; out.replaceChildren(h("p", { class: "ss-hint", text: "Reading the file..." }));
        try { plan = makePlan(await readFile(pickF.files[0])); out.replaceChildren(planView(plan)); }
        catch (e) { out.replaceChildren(h("p", { class: "ss-merr", text: FILE_ERR[e.message] || "This file couldn't be read. Is it an Excel (.xlsx) or CSV file?" })); }
      });
      await modal("Replace from Excel or CSV", h("div", { class: "ss-new" }, pickF, out), [["Cancel", null, "ss-ghost"], ["Replace", "go", "ss-danger"]], { wide: true, sticky: true, check: async (v, btn) => {
        if (!plan) { out.prepend(h("p", { class: "ss-merr", text: "Choose a file first." })); return false; }
        if (plan.problems.length) return false;
        if (!plan.ops.length) { ctx.toast && ctx.toast("Nothing to change: the file matches the sheet."); return true; }
        btn.disabled = true; btn.textContent = "Replacing...";
        const ok = await colOps(plan.ops, out.querySelector(".ss-merr") || out.appendChild(h("p", { class: "ss-merr" })));
        if (ok) ctx.toast && ctx.toast("Replaced: " + plan.summary);
        btn.disabled = false; btn.textContent = "Replace";
        return ok;
      } });
    }
    function makePlan(rows) {
      if (!rows.length) throw new Error("empty");
      const heads = rows[0].map((x) => String(x == null ? "" : x).trim());
      const data = rows.slice(1).filter((r) => r.some((x) => x !== "" && x != null));
      const map = heads.map((nm) => st.cols.find((c) => c.name.toLowerCase() === nm.toLowerCase()) || null);
      const newCols = heads.map((nm, j) => (!map[j] && nm ? { j, name: nm.slice(0, 80), kind: guessKind(data.map((r) => r[j])) } : null)).filter(Boolean);
      const kept = st.cols.filter((c) => !map.includes(c));
      const key = st.cols[0], kj = map.indexOf(key);
      const keyOk = kj >= 0 && (() => { const a = data.map((r) => String(r[kj] ?? "").trim().toLowerCase()); const b = st.rows.map((r) => shown(key, r.data[key.id]).trim().toLowerCase());
        return a.every((x) => x) && new Set(a).size === a.length && new Set(b).size === b.length; })();
      const problems = [], ops = [], changes = [];
      const tmpCols = newCols.map((nc) => ({ op: "col_add", tmp: tmpId(), name: nc.name, kind: nc.kind, choices: [] }));
      const cellsFor = (r) => {
        const cells = {};
        map.forEach((c, j) => { if (!c) return; const n = norm(c.kind, c.choices, r[j] === "" ? null : r[j]); if (n.e) problems.push(`"${String(r[j]).slice(0, 30)}" in ${c.name}: ${why(n.e, c)}`); else cells[c.id] = n.v; });
        newCols.forEach((nc, t) => { const n = norm(nc.kind, [], r[nc.j] === "" ? null : r[nc.j]); if (!n.e && n.v != null) cells["tmp:" + tmpCols[t].tmp] = n.v; });
        return cells;
      };
      const used = new Set(); let changedRows = 0, changedCells = 0, added = 0, gone = 0;
      const byKey = new Map(); if (keyOk) st.rows.forEach((x) => byKey.set(shown(key, x.data[key.id]).trim().toLowerCase(), x));
      data.forEach((r, i) => {
        const cells = cellsFor(r);
        let row = null;
        if (keyOk) { const want = String(r[kj] ?? "").trim().toLowerCase(); row = byKey.get(want) || null; if (row && used.has(row)) row = null; }
        else row = st.rows[i] || null;
        if (row && !row.tmp) {
          used.add(row);
          const diff = {}; let n = 0;
          Object.entries(cells).forEach(([cid, v]) => { if (cid.startsWith("tmp:")) { diff[cid] = v; return; } if (!same(row.data[cid] == null ? null : row.data[cid], v)) { diff[cid] = v; n++; const c = st.cols.find((x) => x.id === cid);
            if (changes.length < 40) changes.push(`${shown(key, row.data[key.id]) || "Row " + (i + 1)} · ${c.name}: ${shown(c, row.data[cid]) || "(empty)"} → ${shown(c, v) || "(empty)"}`); } });
          map.forEach((c) => { if (c && !(c.id in cells) && row.data[c.id] != null) { diff[c.id] = null; n++; } });
          if (n || Object.keys(diff).some((k) => k.startsWith("tmp:"))) { ops.push({ op: "set", row: row.id, v: row.version, cells: diff }); if (n) { changedRows++; changedCells += n; } }
        } else { ops.push({ op: "add", tmp: tmpId(), cells }); added++; if (changes.length < 40) changes.push(`New row: ${shown(key, cells[key.id]) || "(no " + key.name + ")"}`); }
      });
      st.rows.forEach((row) => { if (!used.has(row) && !row.tmp) { ops.push({ op: "delete", row: row.id, v: row.version }); gone++; if (changes.length < 40) changes.push(`Removed (not in the file): ${shown(key, row.data[key.id]) || "a row"}`); } });
      if (st.cols.length + newCols.length > LIM.cols) problems.push("With the new columns the sheet would have more than 40.");
      if (data.length > LIM.rows) problems.push("The file has more than 5,000 rows.");
      const allOps = tmpCols.concat(ops);
      const summary = [changedRows ? `${plural(changedRows, "row")} ${changedRows === 1 ? "changes" : "change"} (${plural(changedCells, "cell")})` : null, added ? plural(added, "new row") : null,
        gone ? `${plural(gone, "row")} ${gone === 1 ? "is" : "are"} removed` : null,
        newCols.length ? plural(newCols.length, "new column") : null].filter(Boolean).join(", ") || "no changes";
      return { ops: allOps, problems: problems.slice(0, 200), changes, summary, newCols, kept, keyOk, key };
    }
    function planView(p) {
      return h("div", {},
        h("p", { class: "ss-dsum", text: "If you replace: " + p.summary + "." }),
        h("p", { class: "ss-hint", text: p.keyOk ? `Rows are matched by ${p.key.name}.` : `Rows are matched by their order (the ${p.key.name} column isn't in the file, or has repeats).` }),
        p.newCols.length ? h("p", { class: "ss-hint", text: "New columns from the file: " + p.newCols.map((c) => `${c.name} (${KNAME[c.kind]})`).join(", ") + "." }) : null,
        p.kept.length ? h("p", { class: "ss-hint", text: "Not in the file, left as they are: " + p.kept.map((c) => c.name).join(", ") + "." }) : null,
        p.problems.length ? h("div", { class: "ss-merr" }, h("p", { text: `${plural(p.problems.length, "value")} don't fit their column, so nothing can be replaced until the file is fixed:` }), h("ul", {}, p.problems.slice(0, 12).map((x) => h("li", { text: x })))) : null,
        p.changes.length ? h("ul", { class: "ss-dlist" }, p.changes.map((x) => h("li", { text: x }))) : null,
        p.changes.length >= 40 ? h("p", { class: "ss-hint", text: "(the first 40 changes)" }) : null,
        h("p", { class: "ss-hint", text: "It all happens in one go, or not at all. You can put the sheet back from History." }));
    }

    // ----- who sees it (the team; the same guard as documents: only a signed-in editor) -----
    async function toggleShare() {
      const on = !st.sheet.shown, who = clientNameOf(ctx);
      // the same words as a document's "Show it" (panel_docs.js), then what a sheet adds
      if (on && !(await askYes("Show it to " + who + "?", `${who} will see this on their Documents page. They can read "${st.sheet.title}" and download it. They can't change it unless you also switch on "They can edit".`, "Show it"))) return;
      try { const r = await A.share(id, on); if (!r || r.error) throw codeErr(r); st.sheet.shown = r.shown; st.sheet.edit_on = r.edit_on; frame(); ctx.toast && ctx.toast(on ? "Shown on their Documents page" : "Taken off their pages"); rejoin(); }
      catch (e) { setStatus("error", e.missing ? WAIT_LINE : lead("That didn't work: ", sayErr(e))); }
    }
    async function toggleClientEdit() {
      if (!st.sheet.shown || !isOwner()) return;
      const on = !st.sheet.edit_on, who = clientNameOf(ctx);
      if (on && !(await askYes(`Let ${who} edit it?`, `${who}'s people who open Studio with their own link, or who have signed in, will be able to change cells, add rows and delete rows in "${st.sheet.title}". ` +
        "They can't change the columns. Someone with only the shared link can read it but not change it. Every change is kept in History with their name, and you can put any of it back. You can switch this off at any time.", "Let them edit"))) return;
      try { const r = await A.clientEdit(id, on); if (!r || r.error) throw codeErr(r);
        st.sheet.edit_on = r.edit_on; frame(); ctx.toast && ctx.toast(on ? "They can edit it now" : "They can no longer change it"); rejoin(); }
      catch (e) { setStatus("error", e.missing ? WAIT_LINE : lead("That didn't work: ", sayErr(e))); }
    }

    // ----- history, in plain words, with put back (the team) -----
    function sayEntry(e) {
      const who = e.by + (e.by_kind === "client" ? " (client)" : e.by_kind === "script" ? " (session)" : "");
      const col = st.cols.find((c) => c.id === e.col) || { kind: "words", name: e.col_name };
      const v = (x) => { if (x == null) return "(empty)"; if (typeof x === "object") return "(a value that can't be shown)"; return `"${shown(col, x)}"`; };     // both values in quotes
      const row = e.row_label ? `"${e.row_label}"` : "a row";
      switch (e.what) {
        case "sheet_create": return `${who} made this sheet (${(e.new || {}).columns || 0} columns, ${plural((e.new || {}).rows || 0, "row")}).`;
        case "cell": return `${who} changed ${e.col_name} of ${row} from ${v(e.old)} to ${v(e.new)}.`;
        case "row_add": return `${who} added the row ${row}.`;
        case "row_delete": return `${who} deleted the row ${row}.`;
        case "row_restore": return `${who} brought back the row ${row}.`;
        case "row_move": return `${who} moved the row ${row}.`;
        case "col_add": return `${who} added the column "${e.col_name}" (${KNAME[(e.new || {}).kind] || ""}).`;
        case "col_set": { const o = e.old || {}, n = e.new || {}; const bits = [];
          if (o.name !== n.name) bits.push(`renamed the column "${o.name}" to "${n.name}"`); if (o.kind !== n.kind) bits.push(`changed "${n.name}" from ${KNAME[o.kind]} to ${KNAME[n.kind]}`);
          if (JSON.stringify(o.choices) !== JSON.stringify(n.choices) && o.kind === n.kind) bits.push(`changed the choices of "${n.name}"`); return `${who} ${bits.join(" and ") || "changed the column " + e.col_name}.`; }
        case "col_move": return `${who} moved the column "${e.col_name}".`;
        case "col_delete": return `${who} deleted the column "${e.col_name}" (${plural((e.old || {}).filled || 0, "filled cell")}).`;
        case "col_restore": return `${who} brought back the column "${e.col_name}".`;
        case "sheet_edit": { const o = e.old || {}, n = e.new || {}; return o.title !== n.title ? `${who} renamed the sheet to "${n.title}".` : `${who} changed the note.`; }
        case "shown": return `${who} showed it on their Documents page.`;
        case "hidden": return `${who} took it off their pages.`;
        case "edit_on": return `${who} let them edit it.`;
        case "edit_off": return `${who} stopped their editing.`;
        case "put_back": { const n = e.new || {}; return e.row ? `${who} put the row ${row} back (${plural(n.undone || 0, "change")} undone).` : `${who} put the whole sheet back as it was on ${when(pgTime(n.after || n.cut))} (${plural(n.undone || 0, "change")} undone).`; }
        case "cleared": { const n = e.new || {}; return `${who} cleared the old history up to ${whenY(n.up_to_at)} (${clearBits(n)}).`; }
        default: return `${who} made a change.`;
      }
    }
    const clearBits = (n) => { const b = [plural(n.entries || 0, "change")]; if (n.rows) b.push(plural(n.rows, "deleted row")); if (n.columns) b.push(plural(n.columns, "deleted column")); return b.length > 1 ? b.slice(0, -1).join(", ") + " and " + b[b.length - 1] : b[0]; };
    // ----- clear old history (the board owner, the whole sheet; setup_51). The database works out what would go and clears exactly
    // that, in parts; one that broke off is finished by asking again. What is in the sheet now is never touched. -----
    async function clearOld() {
      if (!isOwner()) return;
      if (st.ed) commitEdit(false);
      if (pendingCount() || st.inflight || st.held) { await flushAll(); if (pendingCount() || st.inflight || st.held) { if (!st.errLine && !st.held) setStatus("error", "Save the open changes first."); return; } }
      const keep = h("select", { class: "ss-in", "aria-label": "Keep" }, [[7, "the last 7 days"], [30, "the last 30 days"], [90, "the last 90 days"], [365, "the last 12 months"], [0, "nothing: clear everything up to now"]]
        .map(([v, l]) => h("option", { value: String(v), text: l })));
      keep.value = "30";
      const counts = h("p", { class: "ss-mtext", role: "status", "data-clear": "counts" }), warn = h("p", { class: "ss-mtext", "data-clear": "warn" }), msg = h("p", { class: "ss-merr", role: "alert" });
      let red = null, ghost = null, look = null, turn = 0, busy = false, started = false, begun = false, unsure = false, upTo = null, gone = 0;
      const ready = (label, on) => { if (red) { red.textContent = label; red.disabled = !on; } };
      async function count() {
        const my = ++turn; look = null; ready("Clear it for good", false); msg.textContent = ""; warn.textContent = ""; counts.textContent = "Counting...";
        const days = Number(keep.value);
        let r; try { r = await A.clearLook(id, days); } catch (e) { r = e; }
        if (my !== turn) return;
        if (r && r.missing) { counts.textContent = CLEAR_WAIT; keep.disabled = true; return; }
        if (!r || r instanceof Error || r.error) { counts.textContent = ""; msg.textContent = "It wasn't counted. " + sayErr(r || "net"); return; }
        look = r;
        if (r.up_to == null && !r.left_over) { counts.textContent = days ? "There is nothing older than that. Nothing needs clearing." : "There is no history to clear."; return; }
        if (r.up_to == null) {
          counts.textContent = `An earlier clearing stopped half way. ${plural(r.left_over, "change")} ${r.left_over === 1 ? "is" : "are"} still to be removed.`;
          ready("Finish clearing", true); return;
        }
        const mb = r.bytes >= 1e6 ? ` That is about ${Math.round(r.bytes / 1e6).toLocaleString("en-GB")} MB.` : "";
        counts.textContent = `This clears ${clearBits(r)}. The oldest change is from ${whenY(r.oldest_at)}.${mb}` + (r.left_over ? ` It also finishes an earlier clearing (${plural(r.left_over, "change")}).` : "");
        warn.replaceChildren(h("b", { text: "What is in the sheet now stays exactly as it is." }),
          ` Old changes up to ${whenY(r.up_to_at)}, and the rows and columns deleted by then, will be gone for good. This can't be undone, and nobody can put the sheet back to before that date.`);
        ready("Clear it for good", true);
      }
      keep.addEventListener("change", count);
      // one press: ask until nothing is left. The first call sets where the history now begins and removes no change yet; asked
      // again with the same number it only goes on removing, so a press after a broken-off one is always safe
      async function run() {
        if (busy || !look) return false;
        busy = true; keep.disabled = true; ghost.disabled = true; msg.textContent = ""; ready("Clearing...", false);
        if (!started) upTo = look.up_to == null ? 0 : look.up_to;
        const all = (look.entries || 0) + (look.left_over || 0);
        const say = () => { counts.textContent = `Clearing... ${gone.toLocaleString("en-GB")} of ${plural(all, "change")} removed. Please keep this page open.`; };
        say();
        let r = null, ok = false;
        for (;;) {
          started = true;
          try { r = await A.clear(id, upTo); } catch (e) { r = e; }
          if (!r || r instanceof Error || r.error) { if (!r || !r.error) unsure = true; break; }
          const first = !begun; begun = true; gone += r.removed || 0; say();
          if (!r.more) { ok = true; break; }
          if (!r.removed && !first) break;                   // it says there is more and removed nothing: don't go round for ever
        }
        busy = false; ghost.disabled = false;
        if (ok) return true;
        if (r && r.error && !begun && !unsure) {                         // refused before anything was cleared: the numbers may be old, so count again
          started = false; keep.disabled = false; await count();
          msg.textContent = r.error === "bad" ? "The history changed meanwhile, so nothing was cleared. Look at the numbers again." : "Nothing was cleared. " + sayErr(r);
          return false;
        }
        ghost.textContent = "Close";
        counts.textContent = begun ? `It stopped half way: ${gone.toLocaleString("en-GB")} of ${plural(all, "change")} removed.` : "It is not certain whether the clearing began.";
        msg.textContent = (r && r.error ? sayErr(r) : "No answer just now.") + " Press Finish clearing to go on. If you close this, you can finish it later from the same button.";
        ready("Finish clearing", true);
        return false;
      }
      const v = await modal("Clear old history", h("div", { class: "ss-new" }, h("label", { class: "ss-lab" }, "Keep", keep), counts, warn, msg),
        [["Cancel", null, "ss-ghost"], ["Clear it for good", "go", "ss-danger"]],
        { sticky: true, busy: () => busy, check: run, onOpen: (card) => { [ghost, red] = card.querySelectorAll(".ss-mrow .ss-btn"); count(); } });
      if (!started || !view.isConnected) return;
      // an undo from before the clearing could name a row that is gone now
      st.undo = []; st.redo = [];
      const what = v === "go" ? "Old history cleared" : "Clearing stopped half way";
      try { await load(); frame(); rebuild(); setStatus(v === "go" ? "saved" : "error", v === "go" ? what : what + ". Press Clear old history to finish it."); }
      catch (x) { setStatus("error", what + ". The sheet didn't read again: press Refresh."); }
      showHistory(null);
    }
    async function showHistory(row) {
      if (!team) return;
      drawer.hidden = false;
      const list = h("div", { class: "ss-hlist" }, h("p", { class: "ss-hint", text: "Loading..." }));
      const headEl = h("div", { class: "ss-dhead" }, h("b", { text: row ? "History of " + (shown(st.cols[0], row.data[st.cols[0].id]) || "this row") : "History of this sheet" }),
        h("button", { class: "ss-round ss-sm", type: "button", "aria-label": "Close history", onclick: () => { drawer.hidden = true; grid.focus(); } }, icon("x")));
      drawer.replaceChildren(headEl, h("p", { class: "ss-hint", text: "Every change, newest first. Putting something back is itself kept here, so it can be undone too." }),
        !row && isOwner() ? h("div", {}, h("button", { class: "ss-btn ss-ghost ss-sm", type: "button", onclick: () => clearOld() }, "Clear old history")) : "", list);
      let before = null, entries = [];
      const more = h("button", { class: "ss-btn ss-ghost ss-sm", type: "button", onclick: () => page() }, "Older changes");
      async function page() {
        more.remove();
        let r; try { r = await A.history(id, row ? row.id : null, before); } catch (e) { list.replaceChildren(h("p", { class: "ss-merr", text: e.missing ? WAIT_LINE : "History didn't load. " + sayErr(e) })); return; }
        if (!r || r.error) { list.replaceChildren(h("p", { class: "ss-merr", text: "History didn't load. Press Refresh and try again." })); return; }
        if (!before) list.replaceChildren();
        entries = entries.concat(r.entries || []);
        const groups = []; (r.entries || []).forEach((e) => { const g = groups[groups.length - 1]; if (g && g.batch === e.batch) g.items.push(e); else groups.push({ batch: e.batch, items: [e] }); });
        // several saves in the same minute: their times are shown with seconds, so each can be told apart
        const minute = (iso) => when(iso), perMin = new Map();
        entries.forEach((e, i) => { const k = minute(e.at); const b = e.batch; if (!perMin.has(k)) perMin.set(k, new Set()); perMin.get(k).add(b); });
        groups.forEach((g) => {
          const first = g.items[g.items.length - 1], e0 = g.items[0];
          const shared = (perMin.get(minute(e0.at)) || new Set()).size > 1;
          const canWhole = !row && g.items.some((e) => !["shown", "hidden", "edit_on", "edit_off", "sheet_create", "put_back", "cleared"].includes(e.what));
          const rowLink = (e) => !e.row ? null : e.what === "row_add" ? "Remove this row again" : e.what === "row_delete" ? "Bring this row back" : ["cell", "row_move"].includes(e.what) ? "Put this row back as it was before" : null;
          const items = g.items.slice(0, 12).map((e) => { const l = rowLink(e); return h("li", {}, h("span", { text: sayEntry(e) }),
            l ? h("button", { class: "ss-link", type: "button", onclick: () => putBackRow(e) }, l) : null); });
          if (g.items.length > 12) items.push(h("li", { class: "ss-hint", text: `and ${plural(g.items.length - 12, "more change")} in the same save` }));
          // the whole sheet is a different, bigger thing than one row: its own button, set apart under the save
          list.append(h("section", { class: "ss-hg" }, h("p", { class: "ss-hwhen", text: shared ? whenS(e0.at) : when(e0.at) }), h("ul", {}, items),
            canWhole ? h("div", { class: "ss-hwhole" }, h("button", { class: "ss-btn ss-ghost ss-sm", type: "button", onclick: () => putBackWhole(first) }, icon("clock"), "Whole sheet: back to just before this change")) : null));
        });
        if (!entries.length) list.append(h("p", { class: "ss-hint", text: r.cleared_at ? "No changes since the old history was cleared." : "No changes yet." }));
        if (r.more) { before = entries[entries.length - 1].id; list.append(more); }
        else if (r.cleared_at) {                             // setup_51: where the history now begins (cleared_at is the last cleared change's own time)
          const c = entries.find((e) => e.what === "cleared");
          list.append(h("p", { class: "ss-hint ss-hend", text: c ? `Older history was cleared on ${whenY(c.at)}: everything up to ${whenY(r.cleared_at)}.` : `Older history, up to ${whenY(r.cleared_at)}, was cleared.` }));
        }
      }
      await page();
    }
    async function putBackRow(e) {
      const label = e.row_label ? `"${e.row_label}"` : "this row";
      const added = e.what === "row_add";
      const ok = added
        ? await askYes("Remove this row again?", `Remove ${label} again? It was added on ${whenS(e.at)}; every later change to it goes too. You can undo this from History.`, "Remove it again", true)
        : await askYes("Put this row back?", `Put ${label} back as it was just before ${whenS(e.at)}? Every later change to this row is undone. You can undo this from History too.`, "Put it back");
      if (!ok) return;
      await flushAll();
      try { const r = await A.putBack(id, e.id, null, e.row); if (!r || r.error) throw codeErr(r);
        await load(); frame(); rebuild(); setStatus("saved", added ? "Row removed again" : "Row put back"); showHistory(st.byId.get(e.row) || null); }
      catch (x) { setStatus("error", x.missing ? "Not put back. " + WAIT_LINE : lead("Not put back: ", sayErr(x))); }
    }
    async function putBackWhole(e) {
      if (!(await askYes("Put the whole sheet back?", `Put the whole sheet back as it was just before the change at ${whenS(e.at)}? Every change from then on is undone (cells, rows and columns). Who can see it and whether they can edit stay as they are now. You can undo this from History too.`,
        "Put the whole sheet back", true))) return;
      await flushAll();
      try { const r = await A.putBack(id, e.id, null, null); if (!r || r.error) throw codeErr(r);
        await load(); frame(); rebuild(); setStatus("saved", `Sheet put back (${plural(r.undone || 0, "change")} undone)`); showHistory(null); }
      catch (x) { setStatus("error", x.missing ? "Not put back. " + WAIT_LINE : lead("Not put back: ", sayErr(x))); }
    }

    // ----- refresh, download, close -----
    async function refresh(user) {
      if (st.ed) commitEdit(false);
      if (pendingCount() || st.inflight || st.held) { await flushAll(); if (pendingCount() || st.inflight || st.held) { if (!(await askYes("Refresh anyway?", "Some changes are not saved yet. If you refresh now they are lost.", "Refresh anyway", true))) return; } }
      setStatus("loading", "Reading the sheet again...");
      st.dirty.clear(); st.adds.clear(); st.dels.clear(); st.moves = []; st.undo = []; st.redo = []; st.saveErr = false; clearTimeout(st.retry);
      st.held = null; st.room = null; heldBar.hidden = true;
      try { await load(); frame(); rebuild(); setStatus("saved", user ? "Up to date " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : ""); }
      catch (e) { setStatus("error", e.missing ? WAIT_LINE : lead("It didn't read: ", sayErr(e))); }
    }
    function download(kind) {
      try {
        const rows = st.view.length && (st.sort || st.search) ? st.view : st.rows;
        if (kind === "csv") saveBlob(new Blob([toCSV(st.cols, rows)], { type: "text/csv;charset=utf-8" }), fileBase(st.sheet.title) + ".csv");
        else saveBlob(writeXlsx(st.sheet.title, st.cols.map((c, i) => Object.assign({}, c, { width: widthOf(c, i) })), rows.map((r) => st.cols.map((c) => r.data[c.id]))), fileBase(st.sheet.title) + ".xlsx");
        ctx.toast && ctx.toast("Downloading " + st.sheet.title + ((st.sort || st.search) ? " (as on your screen)" : ""));
      } catch (e) { ctx.toast && ctx.toast("The download didn't work. Please try again."); }
    }
    async function close(force, fromHistory) {
      if (!view.isConnected) return;
      if (st.ed) commitEdit(false);
      if (!force && (pendingCount() || st.inflight || st.held)) {
        await flushAll();
        if ((pendingCount() || st.inflight || st.held || st.rows.some((r) => r.err)) && !(await askYes("Close without saving?", "Some changes are not saved. If you close now they are lost.", "Close anyway", true))) return;
      } else if (!force && st.rows.some((r) => r.err) && !(await askYes("Close?", "Some cells were not saved (they are marked in red). If you close now they are lost.", "Close anyway", true))) return;
      view.remove(); clearTimeout(st.timer); clearTimeout(st.retry); if (ro) ro.disconnect();
      document.documentElement.classList.remove("dc-noscroll");
      window.removeEventListener("popstate", onPop); document.removeEventListener("keydown", onDocKey); window.removeEventListener("resize", onResize);
      window.removeEventListener("beforeunload", onBeforeUnload); document.removeEventListener("mouseup", onUp);
      if (pushed && !fromHistory) { try { window.history.back(); } catch (e) {} }
      current = null;
      try { prevFocus && prevFocus.focus({ preventScroll: true }); } catch (e) {}
      rejoin();
    }
    current = { close, state: st, el: view, select, startEdit, setCells: (r, c, v) => setCells([{ row: st.view[r], col: st.cols[c], raw: v }]), flush: flushAll, pending: () => pendingCount() + (st.inflight ? 1 : 0) + (st.held ? 1 : 0) };
    // the first read comes last, once everything above is defined
    try { await load(); }
    catch (e) {
      const t = e.missing ? WAIT_LINE : e.code === "not_found" ? "This sheet isn't here any more." : lead("This sheet didn't open: ", sayErr(e));
      setStatus("error", t);
      grid.replaceChildren(h("p", { class: "ss-empty", text: t })); return current;
    }
    frame(); rebuild(); setStatus("idle", "");
    grid.focus({ preventScroll: true });
    M7Sheets._perf.open = Math.round(performance.now() - t0);
    return current;
  }

  window.M7Sheets = { join, open: openSheet, _perf: {}, get current() { return current; },
    _test: { norm, parseCSV, toCSV, writeXlsx, readXlsx, parseDate, guessKind } };
})();
