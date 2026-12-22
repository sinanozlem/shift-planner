(function () {
  "use strict";
  var C = window.CFG, t = C.t, KEY = "roster." + C.kind, $ = function (id) { return document.getElementById(id); };
  var COL = ["#DCEBFA", "#FCE8C8", "#D9D4F0", "#D5EFDD", "#F8D9DF", "#E3E3E3"], INK = "#1D2B38";
  var st, res = null, menuFor = null, seed = 1;

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function store() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* gizli pencere: kayıt yok, araç çalışır */ } }
  function fresh() {
    var n = new Date(), m = new Date(n.getFullYear(), n.getMonth() + 1, 1), names = [];
    for (var i = 1; i <= C.preset.n; i++) names.push(t.person + " " + i);
    return { lang: C.locale, own: false, ym: m.getFullYear() + "-" + pad(m.getMonth() + 1), names: names.join("\n"), shifts: C.preset.shifts.map(function (s) { return s.slice(); }),
      rules: { rest: C.preset.rest, consec: C.preset.consec, week: C.preset.week }, months: {} };
  }
  // Hazır örnek isimler ("Kişi 1"...) kişi sınırına takılmaz, ziyaretçi dolu listeyi görebilir
  function sample() { return st.names === fresh().names; }
  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.months && s.shifts && s.rules && (s.own || s.lang === C.locale)) return s; } catch (e) { /* bozuk kayıt */ }
    return fresh();
  }
  function people() {
    return st.names.split("\n").map(function (l) {
      var m = l.match(/%\s*(\d+)|(\d+)\s*%/), pct = m ? Math.max(1, Math.min(100, +(m[1] || m[2]))) : 100;
      return { name: l.replace(/%\s*\d+|\d+\s*%/, "").trim(), pct: pct };
    }).filter(function (p) { return p.name; });
  }
  function mins(v) { var a = /^(\d\d):(\d\d)/.exec(v || ""); return a ? +a[1] * 60 + +a[2] : null; }
  function mo(ym) { return st.months[ym || st.ym] || (st.months[ym || st.ym] = { marks: {}, hol: [], plan: null }); }
  function days() { var a = st.ym.split("-"); return new Date(+a[0], +a[1], 0).getDate(); }
  function codes() { return st.shifts.map(function (s) { return s[0]; }); }
  function sig() { return JSON.stringify([st.names, st.shifts, st.rules]); }

  function config() {
    var a = st.ym.split("-"), P = people(), cs = codes(), M = mo(), marks = {};
    P.forEach(function (p, i) {
      var src = M.marks[p.name] || {}, o = marks[i] = {};
      Object.keys(src).forEach(function (d) { var k = src[d] === "X" ? "X" : cs.indexOf(src[d]); if (k !== -1) o[d] = k; });
    });
    var cfg = { year: +a[0], month: +a[1] - 1, people: P, holidays: M.hol, marks: marks, rules: st.rules,
      shifts: st.shifts.map(function (s) { return { start: mins(s[1]), end: mins(s[2]), needW: +s[3] || 0, needE: +s[4] || 0 }; }) };
    var pd = new Date(+a[0], +a[1] - 2, 1), pm = st.months[pd.getFullYear() + "-" + pad(pd.getMonth() + 1)];
    if (pm && pm.plan) {
      var hit = false, tail = [], bal = [];
      P.forEach(function (p, i) {
        var row = pm.plan[p.name], b = (pm.bal || {})[p.name];
        tail.push(row ? row.slice(-Roster.TAIL).map(function (c) { return c ? cs.indexOf(c) : -1; }) : []);
        bal.push(b || null); if (row) hit = true;
      });
      if (hit) cfg.prev = { tail: tail, balance: bal };
    }
    return cfg;
  }
  function problem(cfg) {
    var seen = {};
    if (cfg.people.length < 2 || !cfg.shifts.length || cfg.shifts.some(function (s) { return s.start == null || s.end == null; })) return t.need2;
    for (var i = 0; i < cfg.people.length; i++) { if (seen["_" + cfg.people[i].name]) return t.dup; seen["_" + cfg.people[i].name] = 1; }
    return "";
  }

  function generate() {
    var cfg = config(), err = problem(cfg), M = mo(), cs = codes();
    if (err) { say(err, "bad"); return; }
    if (Pro.locked(sample() ? 0 : cfg.people.length, $("pro"))) { $("pro").scrollIntoView({ block: "nearest" }); return; }
    var r = Roster.solve(cfg, seed), c = Roster.check(cfg, r.grid);
    M.plan = {}; M.bal = {}; M.tg = {}; M.sig = sig();
    cfg.people.forEach(function (p, i) {
      M.plan[p.name] = r.grid[i].map(function (s) { return s < 0 ? "" : cs[s]; });
      M.tg[p.name] = { h: r.targets.h[i], w: r.targets.w[i], n: r.targets.n[i] };
    });
    balance(M, cfg, c); store(); render();
  }
  // Sonraki aya devreden fark; tek aya sığmayan küçük farkları dengeler
  function balance(M, cfg, c) {
    cfg.people.forEach(function (p, i) {
      var g = (M.tg || {})[p.name], s = c.stats[i];
      if (g) M.bal[p.name] = { h: s.h - g.h, w: s.w - g.w, n: s.n - g.n };
    });
  }

  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function say(msg, cls) { var b = $("msg"); b.innerHTML = ""; if (msg) b.appendChild(el("p", cls, msg)); }

  function render() {
    var cfg = config(), M = mo(), cs = codes(), D = days(), g = $("grid"), err = problem(cfg), a = st.ym.split("-");
    g.innerHTML = ""; hideMenu(); res = null;
    if (err) { say(err, "bad"); return; }
    var grid = cfg.people.map(function (p) {
      var row = (M.plan || {})[p.name] || [], out = [];
      for (var d = 0; d < D; d++) {
        var mk = (M.marks[p.name] || {})[d + 1];
        out.push(mk === "X" ? -1 : cs.indexOf(mk || row[d] || "\u0000"));
      }
      return out;
    });
    var c = res = Roster.check(cfg, grid); res.grid = grid; res.cfg = cfg;
    var badMap = {}; c.bad.forEach(function (b) { badMap[b.p + "," + b.d] = 1; });
    var wf = new Intl.DateTimeFormat(C.locale, { weekday: "short" });
    var head = el("tr"), th = el("th", "nm", new Intl.DateTimeFormat(C.locale, { month: "long", year: "numeric" }).format(new Date(+a[0], +a[1] - 1, 1)));
    head.appendChild(th);
    for (var d = 1; d <= D; d++) {
      var h = el("th", c.weekend[d - 1] ? "we" : ""), b = el("button", "day");
      b.type = "button"; b.dataset.day = d; b.setAttribute("aria-pressed", M.hol.indexOf(d) >= 0);
      b.appendChild(el("i", "", wf.format(new Date(+a[0], +a[1] - 1, d)))); b.appendChild(el("span", "", d));
      h.appendChild(b); head.appendChild(h);
    }
    [t.c_h, t.c_c, t.c_w, t.c_n].forEach(function (x) { head.appendChild(el("th", "sum", x)); });
    var thead = el("thead"), tb = el("tbody"); thead.appendChild(head);
    cfg.people.forEach(function (p, i) {
      var tr = el("tr"), n = el("th", "nm", p.name + (p.pct < 100 ? " · " + p.pct + "%" : "")); n.scope = "row"; tr.appendChild(n);
      for (var d = 1; d <= D; d++) {
        var td = el("td", c.weekend[d - 1] ? "we" : ""), s = grid[i][d - 1], mk = (M.marks[p.name] || {})[d], bt = el("button", "c", mk === "X" ? "×" : s >= 0 ? cs[s] : "");
        bt.type = "button"; bt.dataset.p = i; bt.dataset.d = d;
        bt.setAttribute("aria-label", p.name + ", " + d + ": " + (mk === "X" ? t.m_off : s >= 0 ? cs[s] : "–"));
        if (s >= 0) bt.style.background = COL[s % COL.length];
        if (mk === "X") bt.classList.add("off"); else if (mk) bt.classList.add("pin");
        if (badMap[i + "," + d]) bt.classList.add("err");
        td.appendChild(bt); tr.appendChild(td);
      }
      var x = c.stats[i];
      [Math.round(x.h * 10) / 10, x.c, x.w, x.n].forEach(function (v) { tr.appendChild(el("td", "sum", v.toLocaleString(C.locale))); });
      tb.appendChild(tr);
    });
    g.appendChild(thead); g.appendChild(tb);
    status(cfg, M, c, cs);
  }
  function status(cfg, M, c, cs) {
    var b = $("msg"); b.innerHTML = "";
    $("again").hidden = $("tools").hidden = !M.plan;
    if (!M.plan) return;
    if (M.sig !== sig()) b.appendChild(el("p", "warn", t.stale));
    var list = function (sign) {
      return c.gaps.filter(function (x) { return x.miss * sign > 0; }).map(function (x) { return x.d + " " + cs[x.s] + (Math.abs(x.miss) > 1 ? " ×" + Math.abs(x.miss) : ""); });
    }, less = list(1), over = list(-1);
    var cut = function (a) { return a.slice(0, 40).join(", ") + (a.length > 40 ? " … (" + a.length + ")" : ""); };
    if (less.length) b.appendChild(el("p", "bad", t.gap + " " + cut(less) + ". " + t.gap_h));
    if (over.length) b.appendChild(el("p", "warn", t.over + " " + cut(over) + "."));
    if (c.bad.length) b.appendChild(el("p", "bad", t.bad + " " + cut(c.bad.map(function (x) { return cfg.people[x.p].name + " " + x.d + " (" + t["w_" + x.why] + ")"; })) + "."));
    if (!less.length && !over.length && !c.bad.length) b.appendChild(el("p", "good", t.ok));
    if (cfg.prev) b.appendChild(el("p", "note", t.carry));
  }

  /* Hücre menüsü */
  function hideMenu() { $("menu").hidden = true; menuFor = null; }
  function showMenu(btn) {
    var m = $("menu"), p = people()[+btn.dataset.p].name, d = btn.dataset.d; m.innerHTML = "";
    var opt = function (label, val, bg) {
      var b = el("button", "", label); b.type = "button"; if (bg) b.style.background = bg;
      b.addEventListener("click", function () {
        var M = mo(), o = M.marks[p] || (M.marks[p] = {});
        if (val === "") { delete o[d]; } else { o[d] = val; if (M.plan && M.plan[p]) M.plan[p][d - 1] = val === "X" ? "" : val; }
        after(); var c = document.querySelector('.c[data-p="' + btn.dataset.p + '"][data-d="' + d + '"]'); if (c) c.focus();
      });
      m.appendChild(b);
    };
    codes().forEach(function (c, i) { opt(c, c, COL[i % COL.length]); });
    opt(t.m_off, "X"); opt(t.m_auto, "");
    m.hidden = false; menuFor = btn;
    var r = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(r.left, document.documentElement.clientWidth - w - 8)) + "px";
    m.style.top = (r.bottom + h + 8 > window.innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4) + "px";
    m.firstChild.focus();
  }
  function after() {
    st.own = true; render();
    var M = mo(); if (res && M.plan) { balance(M, res.cfg, res); }
    store();
  }

  /* Vardiya tablosu */
  function shiftRows() {
    var b = $("shifts"); b.innerHTML = "";
    st.shifts.forEach(function (s, i) {
      var tr = el("tr");
      [["text", t.s_code], ["time", t.s_start], ["time", t.s_end], ["number", t.s_wd], ["number", t.s_we]].forEach(function (f, k) {
        var td = el("td"), x = el("input"); td.dataset.l = f[1]; x.type = f[0]; x.value = s[k]; x.setAttribute("aria-label", f[1]);
        if (k === 0) { x.maxLength = 3; x.style.background = COL[i % COL.length]; }
        if (k > 2) { x.min = 0; x.max = 99; }
        x.addEventListener("change", function () {
          var v = x.value;
          if (k === 0) { v = v.trim(); if (!v || v === "X" || codes().some(function (c, j) { return j !== i && c === v; })) { x.value = s[0]; return; } rename(s[0], v); }
          if (k > 2) v = Math.max(0, Math.min(99, Math.round(+v) || 0));
          s[k] = v; x.value = v; st.own = true; store(); render();
        });
        td.appendChild(x); tr.appendChild(td);
      });
      var td = el("td"), del = el("button", "ghost", "×"); del.type = "button"; del.title = t.s_del; del.setAttribute("aria-label", t.s_del + " " + s[0]);
      del.disabled = st.shifts.length < 2;
      del.addEventListener("click", function () { st.shifts.splice(i, 1); st.own = true; store(); shiftRows(); render(); });
      td.appendChild(del); tr.appendChild(td); b.appendChild(tr);
    });
    $("addshift").disabled = st.shifts.length >= 6;
  }
  function rename(a, b) {
    Object.keys(st.months).forEach(function (k) {
      var M = st.months[k];
      Object.keys(M.marks).forEach(function (n) { Object.keys(M.marks[n]).forEach(function (d) { if (M.marks[n][d] === a) M.marks[n][d] = b; }); });
      Object.keys(M.plan || {}).forEach(function (n) { M.plan[n] = M.plan[n].map(function (c) { return c === a ? b : c; }); });
    });
  }

  /* Excel: sıkıştırmasız zip içinde küçük bir xlsx */
  function crc(u) { var c, r = -1; for (var i = 0; i < u.length; i++) { c = (r ^ u[i]) & 255; for (var k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; r = (r >>> 8) ^ c; } return (r ^ -1) >>> 0; }
  function zip(files) {
    var enc = new TextEncoder(), parts = [], cd = [], off = 0, n16 = function (v) { return [v & 255, v >> 8 & 255]; }, n32 = function (v) { return n16(v & 65535).concat(n16(v >>> 16)); };
    files.forEach(function (f) {
      var nm = enc.encode(f[0]), dt = enc.encode(f[1]), h = [].concat(n16(20), n16(2048), n16(0), n16(0), n16(33), n32(crc(dt)), n32(dt.length), n32(dt.length), n16(nm.length), n16(0));
      parts.push(new Uint8Array([80, 75, 3, 4].concat(h)), nm, dt);
      cd.push(new Uint8Array([80, 75, 1, 2].concat(n16(20), h, n16(0), n16(0), n16(0), n32(0), n32(off))), nm); off += 30 + nm.length + dt.length;
    });
    var size = cd.reduce(function (a, x) { return a + x.length; }, 0);
    return new Blob(parts.concat(cd, [new Uint8Array([80, 75, 5, 6, 0, 0, 0, 0].concat(n16(files.length), n16(files.length), n32(size), n32(off), n16(0)))]),
      { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  function xlsx() {
    var x = function (s) { return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
    var col = function (n) { var s = ""; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
    var rows = [], D = res.days, cs = codes(), a = st.ym.split("-"), wf = new Intl.DateTimeFormat(C.locale, { weekday: "short" }), M = mo();
    var row = function (cells) {
      var r = rows.length + 1;
      rows.push('<row r="' + r + '">' + cells.map(function (c, i) {
        var ref = ' r="' + col(i) + r + '" s="' + (c[1] || 0) + '"';
        return typeof c[0] === "number" ? "<c" + ref + "><v>" + c[0] + "</v></c>" : "<c" + ref + ' t="inlineStr"><is><t xml:space="preserve">' + x(c[0]) + "</t></is></c>";
      }).join("") + "</row>");
    };
    var h1 = [["", 1]], h2 = [[$("grid").querySelector("th.nm").textContent, 1]];
    for (var d = 1; d <= D; d++) { var z = res.weekend[d - 1] ? 2 : 1; h1.push([wf.format(new Date(+a[0], +a[1] - 1, d)), z]); h2.push([d, z]); }
    [t.c_h, t.c_c, t.c_w, t.c_n].forEach(function (s) { h1.push(["", 1]); h2.push([s, 1]); });
    row(h1); row(h2);
    res.cfg.people.forEach(function (p, i) {
      var q = res.stats[i];
      row([[p.name, 3]].concat(res.grid[i].map(function (s, d) { return (M.marks[p.name] || {})[d + 1] === "X" ? ["×", 4] : s < 0 ? ["", 4] : [cs[s], 5 + s % COL.length]; }), [[q.h, 4], [q.c, 4], [q.w, 4], [q.n, 4]]));
    });
    row([]); st.shifts.forEach(function (s) { row([[s[0] + ": " + s[1] + "–" + s[2], 0]]); }); row([]); row([[t.disc, 0]]);
    var fills = ["FFE9EEF3", "FFF3DFA8"].concat(COL.map(function (c) { return "FF" + c.slice(1); }));
    var xf = function (font, fill, al) { return '<xf numFmtId="0" fontId="' + font + '" fillId="' + fill + '" borderId="' + (al === "" ? 0 : 1) + '" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">' + (al ? '<alignment horizontal="' + al + '"/>' : "") + "</xf>"; };
    var xfs = [xf(0, 0, ""), xf(1, 2, "center"), xf(1, 3, "center"), xf(1, 0, "left"), xf(0, 0, "center")].concat(COL.map(function (_, i) { return xf(0, 4 + i, "center"); }));
    var H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = "http://schemas.openxmlformats.org/", MN = NS + "spreadsheetml/2006/main", RL = NS + "officeDocument/2006/relationships", PR = NS + "package/2006/relationships", CT = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
    var side = ["left", "right", "top", "bottom"].map(function (s) { return "<" + s + ' style="thin"><color rgb="FFC5CED6"/></' + s + ">"; }).join("");
    var blob = zip([
      ["[Content_Types].xml", H + '<Types xmlns="' + NS + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + CT + 'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + CT + 'worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="' + CT + 'styles+xml"/></Types>'],
      ["_rels/.rels", H + '<Relationships xmlns="' + PR + '"><Relationship Id="rId1" Type="' + RL + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ["xl/workbook.xml", H + '<workbook xmlns="' + MN + '" xmlns:r="' + RL + '"><sheets><sheet name="' + st.ym + '" sheetId="1" r:id="rId1"/></sheets></workbook>'],
      ["xl/_rels/workbook.xml.rels", H + '<Relationships xmlns="' + PR + '"><Relationship Id="rId1" Type="' + RL + '/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="' + RL + '/styles" Target="styles.xml"/></Relationships>'],
      ["xl/styles.xml", H + '<styleSheet xmlns="' + MN + '"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="' + (fills.length + 2) + '"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' + fills.map(function (f) { return '<fill><patternFill patternType="solid"><fgColor rgb="' + f + '"/></patternFill></fill>'; }).join("") + '</fills><borders count="2"><border><left/><right/><top/><bottom/></border><border>' + side + '</border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' + xfs.length + '">' + xfs.join("") + "</cellXfs><cellStyles count=\"1\"><cellStyle name=\"Normal\" xfId=\"0\" builtinId=\"0\"/></cellStyles></styleSheet>"],
      ["xl/worksheets/sheet1.xml", H + '<worksheet xmlns="' + MN + '"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="2" topLeftCell="B3" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="24" customWidth="1"/><col min="2" max="' + (D + 1) + '" width="5" customWidth="1"/><col min="' + (D + 2) + '" max="' + (D + 5) + '" width="13" customWidth="1"/></cols><sheetData>' + rows.join("") + '</sheetData><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>']]);
    var l = el("a"); l.href = URL.createObjectURL(blob); l.download = st.ym + ".xlsx"; document.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(l.href); }, 5000);
  }

  function fill() {
    $("month").value = st.ym; $("names").value = st.names;
    ["rest", "consec", "week"].forEach(function (k) { $(k).value = st.rules[k]; }); shiftRows(); render();
  }
  st = load();
  $("month").addEventListener("change", function () { if (/^\d{4}-\d\d$/.test(this.value)) { st.ym = this.value; store(); render(); } else this.value = st.ym; });
  $("names").addEventListener("change", function () { st.own = true; st.names = this.value; store(); render(); });
  ["rest", "consec", "week"].forEach(function (k) { $(k).addEventListener("change", function () { this.value = st.rules[k] = Math.max(0, Math.min(200, +this.value || 0)); store(); render(); }); });
  $("addshift").addEventListener("click", function () {
    var c = "ABCDEFGHJK".split("").filter(function (x) { return codes().indexOf(x) < 0; })[0]; st.shifts.push([c, "09:00", "17:00", 1, 0]); st.own = true; store(); shiftRows(); render();
  });
  $("go").addEventListener("click", function () { seed = 1; generate(); });
  $("again").addEventListener("click", function () { seed++; generate(); });
  $("clear").addEventListener("click", function () { mo().plan = null; store(); render(); });
  $("print").addEventListener("click", function () { window.print(); });
  $("xlsx").addEventListener("click", xlsx);
  $("grid").addEventListener("click", function (e) {
    var c = e.target.closest(".c"), h = e.target.closest(".day");
    if (c) { if (menuFor === c) hideMenu(); else showMenu(c); }
    if (h) { var a = mo().hol, d = +h.dataset.day, i = a.indexOf(d); if (i < 0) a.push(d); else a.splice(i, 1); after(); }
  });
  document.addEventListener("click", function (e) { if (!e.target.closest(".c") && !e.target.closest("#menu")) hideMenu(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && menuFor) { var b = menuFor; hideMenu(); b.focus(); } });
  document.querySelector(".gridbox").addEventListener("scroll", hideMenu);
  window.addEventListener("scroll", hideMenu, { passive: true });
  $("lang").addEventListener("change", function () { location.href = this.value; });
  Pro.onChange(function () { if (!Pro.locked(sample() ? 0 : people().length, $("pro"))) generate(); });
  fill();

  var ask; window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); ask = e; $("install").hidden = false; });
  $("install").addEventListener("click", function () { if (ask) { ask.prompt(); ask = null; this.hidden = true; } });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register(C.base + "/sw.js").catch(function () { /* çevrimdışı destek yok, araç çalışır */ });
})();
