/* Adil nöbet/vardiya dağıtımı. Tarayıcıda ve Node'da çalışır; ağ kullanmaz. */
(function (root) {
  var T = 14; // önceki aydan taşınan gün sayısı

  function rng(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function len(s) { var l = s.end - s.start; return (l <= 0 ? l + 1440 : l) / 60; }
  // Gece: vardiyanın 00:00-06:00 aralığıyla en az 3 saat kesişmesi
  function isNight(s) {
    var a = s.start / 60, b = a + len(s), n = 0;
    [[0, 6], [24, 30]].forEach(function (w) { n += Math.max(0, Math.min(b, w[1]) - Math.max(a, w[0])); });
    return n >= 3;
  }

  function Model(cfg) {
    var P = cfg.people.length, D = new Date(Date.UTC(cfg.year, cfg.month + 1, 0)).getUTCDate();
    var S = cfg.shifts.map(function (s) { return { st: s.start / 60, h: len(s), n: isNight(s) }; });
    var A = [], X = [], prev = cfg.prev || {}, p, d;
    for (p = 0; p < P; p++) {
      A.push(new Int16Array(T + D).fill(-1)); X.push(new Uint8Array(T + D));
      var tail = (prev.tail || [])[p] || [];
      for (d = 0; d < T; d++) if (tail[d] != null && tail[d] >= 0 && tail[d] < S.length) A[p][d] = tail[d];
    }
    var R = cfg.rules, back = Math.max(2, Math.ceil(((R.rest || 0) + 24) / 24) + 1);
    var we = [];
    for (d = 0; d < D; d++) {
      var wd = new Date(Date.UTC(cfg.year, cfg.month, d + 1)).getUTCDay();
      we.push(wd === 0 || wd === 6 || (cfg.holidays || []).indexOf(d + 1) >= 0 ? 1 : 0);
    }
    // j: T kaydırmalı gün. Kişi p, j gününde s vardiyasını tutabilir mi? Sorunu döndürür, yoksa ''.
    function why(p, j, s) {
      var a = A[p], k, q, N = T + D;
      if (X[p][j]) return 'off';
      if (a[j] >= 0) return 'busy';
      for (k = 1; k <= back; k++) {
        if (j - k >= 0 && (q = a[j - k]) >= 0 && k * 24 + S[s].st - (S[q].st + S[q].h) < R.rest) return 'rest';
        if (j + k < N && (q = a[j + k]) >= 0 && k * 24 + S[q].st - (S[s].st + S[s].h) < R.rest) return 'rest';
      }
      if (R.consec > 0) {
        var c = 1;
        for (k = j - 1; k >= 0 && a[k] >= 0; k--) c++;
        for (k = j + 1; k < N && a[k] >= 0; k++) c++;
        if (c > R.consec) return 'consec';
      }
      if (R.week > 0) {
        for (var w = Math.max(0, j - 6); w <= Math.min(j, N - 1); w++) {
          var h = S[s].h;
          for (k = w; k < w + 7 && k < N; k++) if (a[k] >= 0) h += S[a[k]].h;
          if (h > R.week + 1e-9) return 'week';
        }
      }
      return '';
    }
    return { P: P, D: D, S: S, A: A, X: X, we: we, why: why };
  }

  function solve(cfg, seed) {
    var m = Model(cfg), P = m.P, D = m.D, S = m.S, A = m.A, r = rng(seed || 1), i, p, d, s, k;
    var H = new Float64Array(P), W = new Float64Array(P), N = new Float64Array(P);
    var slots = [], lockP = [];
    for (p = 0; p < P; p++) {
      lockP.push(new Uint8Array(D));
      for (d = 0; d < D; d++) {
        var mk = (cfg.marks[p] || {})[d + 1];
        if (mk === 'X') m.X[p][T + d] = 1;
        else if (mk != null && mk !== '' && mk < S.length) lockP[p][d] = 1 + (+mk);
      }
    }
    var totH = 0, totW = 0, totN = 0;
    for (d = 0; d < D; d++) for (s = 0; s < S.length; s++) {
      var need = m.we[d] ? cfg.shifts[s].needE : cfg.shifts[s].needW, fixed = 0;
      for (p = 0; p < P; p++) if (lockP[p][d] === s + 1) {
        A[p][T + d] = s; H[p] += S[s].h; W[p] += m.we[d]; N[p] += S[s].n ? 1 : 0; fixed++;
      }
      var cnt = Math.max(need, fixed);
      totH += cnt * S[s].h; totW += cnt * m.we[d]; totN += S[s].n ? cnt : 0;
      for (k = fixed; k < need; k++) slots.push({ d: d, s: s, p: -1 });
    }
    // Kişi payı: çalışma oranı x uygun gün
    var w = [], wW = [], sw = 0, sW = 0, pr = cfg.prev || {};
    for (p = 0; p < P; p++) {
      var av = 0, avW = 0;
      for (d = 0; d < D; d++) if (!m.X[p][T + d]) { av++; avW += m.we[d]; }
      var part = (cfg.people[p].pct == null ? 100 : cfg.people[p].pct) / 100;
      w.push(av * part); wW.push(avW * part); sw += av * part; sW += avW * part;
    }
    var avg = 0; S.forEach(function (x) { avg += x.h / S.length; });
    var tH = [], tW = [], tN = [], bal = pr.balance || [];
    for (p = 0; p < P; p++) {
      var b = bal[p] || { h: 0, w: 0, n: 0 };
      tH.push(sw ? totH * w[p] / sw - b.h : 0); tW.push(sW ? totW * wW[p] / sW - b.w : 0); tN.push(sw ? totN * w[p] / sw - b.n : 0);
    }
    function dev(p) {
      var a = (H[p] - tH[p]) / avg, b = W[p] - tW[p], c = N[p] - tN[p];
      return a * a + 1.2 * b * b + 0.8 * c * c;
    }
    function add(p, x, sg) {
      A[p][T + x.d] = sg > 0 ? x.s : -1;
      H[p] += sg * S[x.s].h; W[p] += sg * m.we[x.d]; N[p] += sg * (S[x.s].n ? 1 : 0);
    }
    var UN = 60, cost = 0, empty = slots.length;
    for (p = 0; p < P; p++) cost += dev(p);
    cost += UN * empty;
    // Başlangıç: gün gün, en geride kalana ver
    slots.forEach(function (x) {
      var best = -1, bv = Infinity;
      for (p = 0; p < P; p++) if (m.why(p, T + x.d, x.s) === '') {
        var o = dev(p); add(p, x, 1); var v = dev(p) - o + r() * 0.01; add(p, x, -1);
        if (v < bv) { bv = v; best = p; }
      }
      if (best >= 0) { var o2 = dev(best); add(best, x, 1); x.p = best; cost += dev(best) - o2 - UN; empty--; }
    });
    var best = slots.map(function (x) { return x.p; }), bc = cost, n = slots.length;
    var IT = n && P > 1 ? Math.min(400000, 60000 + n * 900) : 0;
    for (i = 0; i < IT; i++) {
      var temp = 3 * Math.pow(0.01, i / IT), x = slots[(r() * n) | 0], q = (r() * P) | 0, old = x.p, c0, dl, y = null, yp = -1;
      if (q === old) continue;
      if (r() < 0.5) { // başka kişiye ver; gerekiyorsa o kişinin çakışan bir nöbetini boşalt
        c0 = dev(q) + (old >= 0 ? dev(old) : 0);
        if (old >= 0) add(old, x, -1);
        var ok = m.why(q, T + x.d, x.s) === '', ej = false;
        if (!ok && old < 0) {
          var dd = x.d + ((r() * 7) | 0) - 3;
          for (k = 0; k < n; k++) if (slots[k].p === q && slots[k].d === dd) { y = slots[k]; break; }
          if (y) { add(q, y, -1); ej = true; ok = m.why(q, T + x.d, x.s) === ''; }
        }
        if (!ok) { if (ej) add(q, y, 1); if (old >= 0) add(old, x, 1); continue; }
        add(q, x, 1);
        dl = dev(q) + (old >= 0 ? dev(old) : 0) - c0 + (old < 0 ? -UN : 0) + (ej ? UN : 0);
        if (dl <= 0 || r() < Math.exp(-dl / temp)) { cost += dl; x.p = q; if (ej) y.p = -1; }
        else { add(q, x, -1); if (ej) add(q, y, 1); if (old >= 0) add(old, x, 1); }
      } else { // iki nöbeti değiş tokuş et
        y = slots[(r() * n) | 0]; yp = y.p;
        if (old < 0 || yp < 0 || yp === old) continue;
        c0 = dev(old) + dev(yp); add(old, x, -1); add(yp, y, -1);
        if (m.why(yp, T + x.d, x.s) === '') {
          add(yp, x, 1);
          if (m.why(old, T + y.d, y.s) === '') {
            add(old, y, 1); dl = dev(old) + dev(yp) - c0;
            if (dl <= 0 || r() < Math.exp(-dl / temp)) { cost += dl; x.p = yp; y.p = old; }
            else { add(old, y, -1); add(yp, x, -1); add(old, x, 1); add(yp, y, 1); }
          } else { add(yp, x, -1); add(old, x, 1); add(yp, y, 1); }
        } else { add(old, x, 1); add(yp, y, 1); }
      }
      if (cost < bc - 1e-9) { bc = cost; for (k = 0; k < n; k++) best[k] = slots[k].p; }
    }
    var grid = [];
    for (p = 0; p < P; p++) {
      var row = [];
      for (d = 0; d < D; d++) row.push(lockP[p][d] ? lockP[p][d] - 1 : -1);
      grid.push(row);
    }
    slots.forEach(function (x, k) { if (best[k] >= 0) grid[best[k]][x.d] = x.s; });
    return { grid: grid, targets: { h: tH, w: tW, n: tN } };
  }

  // Bitmiş (elle değiştirilmiş de olabilir) listeyi denetler: özet, boş nöbet ve kural ihlali
  function check(cfg, grid) {
    var m = Model(cfg), stats = [], gaps = [], bad = [], p, d, s;
    for (p = 0; p < m.P; p++) {
      var st = { h: 0, c: 0, w: 0, n: 0 };
      for (d = 0; d < m.D; d++) { s = grid[p][d]; if (s >= 0) { st.h += m.S[s].h; st.c++; st.w += m.we[d]; st.n += m.S[s].n ? 1 : 0; m.A[p][T + d] = s; } }
      stats.push(st);
    }
    for (p = 0; p < m.P; p++) for (d = 0; d < m.D; d++) {
      s = grid[p][d]; if (s < 0) continue;
      m.A[p][T + d] = -1;
      var w = (cfg.marks[p] || {})[d + 1] === 'X' ? 'off' : m.why(p, T + d, s);
      m.A[p][T + d] = s;
      if (w) bad.push({ p: p, d: d + 1, why: w });
    }
    for (d = 0; d < m.D; d++) for (s = 0; s < m.S.length; s++) {
      var need = m.we[d] ? cfg.shifts[s].needE : cfg.shifts[s].needW, c = 0;
      for (p = 0; p < m.P; p++) if (grid[p][d] === s) c++;
      if (c !== need) gaps.push({ d: d + 1, s: s, miss: need - c });
    }
    return { stats: stats, gaps: gaps, bad: bad, weekend: m.we, days: m.D };
  }

  root.Roster = { solve: solve, check: check, len: len, isNight: isNight, TAIL: T };
  if (typeof module !== 'undefined') module.exports = root.Roster;
})(typeof self !== 'undefined' ? self : globalThis);
