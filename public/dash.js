/* BARLOS 2.22.0: Bosh sahifa grafiklari — portfel qiymati dinamikasi (tashkil etilgandan hozirgacha) va jadvaldagi mini grafiklar.
   Hammasi brauzerda, serverdagi saqlangan narx tarixi va tranzaksiyalardan hisoblanadi (internetga chiqilmaydi). */
(function (B) {
  'use strict';
  var Core = B.Core, ST = B.ST, esc = B.esc, DAY = 864e5, TZ = 5 * 3600e3;
  var PH = null, PHt = 0, phLoading = false, CALC = null;    /* PH: {assetId: [[kun, narx]]};  CALC: {rev, days, per} */
  var RANGES = [['1O', '1 oy', 30], ['3O', '3 oy', 91], ['6O', '6 oy', 182], ['1Y', '1 yil', 365], ['all', 'Hammasi', 0]];
  var dn = function (ms) { return Math.floor((ms + TZ) / DAY); }, dEnd = function (d) { return (d + 1) * DAY - TZ - 1; };
  function D() { return B.D(); }
  function accs() { return (D() ? D().accounts : []).filter(function (a) { return !a.archived; }); }

  function loadPH() {
    if (phLoading || (PH && Date.now() - PHt < 300e3)) return; phLoading = true;
    B.api('GET', '/api/pricehist').then(function (r) { PH = r.p || {}; PHt = Date.now(); CALC = null; phLoading = false; paint(); }).catch(function () { if (!PH) PH = {}; PHt = Date.now(); phLoading = false; paint(); });
  }
  function priceAt(arr, d) {
    if (!arr || !arr.length) return null; if (d <= arr[0][0]) return arr[0][1]; var hi = arr.length - 1; if (d >= arr[hi][0]) return arr[hi][1];
    var lo = 0; while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (arr[mid][0] <= d) lo = mid; else hi = mid - 1; } return arr[lo][1];
  }
  /* Barcha hisoblar uchun: kunma-kun (oxirgi 31 kun) va oldingi davr uchun siyrakroq nuqtalarda qiymat va kiritilgan mablag' */
  function calc() {
    var S = B.S(), rev = D().rev; if (CALC && CALC.rev === rev) return CALC; if (!PH) return null;
    var as = accs(), first = Infinity, today = dn(Date.now());
    S.tx.forEach(function (t) { if (t.status === 'Bajarildi' && t.t < first) first = t.t; });
    if (!isFinite(first)) return (CALC = { rev: rev, days: [], per: {}, empty: true });
    var d0 = dn(first), days = [], cut = today - 31, k = Math.max(1, Math.ceil((cut - d0) / 100));
    for (var d = d0; d < cut; d += k) days.push(d); for (var e = Math.max(d0, cut); e <= today; e++) days.push(e);
    var sorted = S.tx.filter(function (t) { return t.status === 'Bajarildi'; }).sort(function (a, b) { return a.t - b.t; }), per = {}; as.forEach(function (a) { per[a.id] = []; });
    days.forEach(function (d) {
      var end = d === today ? Date.now() : dEnd(d), assets = S.assets;
      if (d !== today) assets = S.assets.map(function (x) { var p = x.group === 'naqd' ? null : priceAt(PH[x.id], d); return p == null ? x : Object.assign({}, x, { price: p }); });
      var n = 0; while (n < sorted.length && sorted[n].t <= end) n++;
      var S2 = Object.assign({}, S, { assets: assets, tx: sorted.slice(0, n), now: end });
      as.forEach(function (a) { var V = Core.view(S2, a); per[a.id].push({ d: d, t: end, T: V.T, dep: Core.netDep(V) }); });
    });
    return (CALC = { rev: rev, days: days, per: per, first: first });
  }
  function seriesOf(ids) {     /* ids: 'all' yoki hisob id */
    var c = calc(); if (!c || c.empty) return c ? [] : null; var keys = ids === 'all' ? Object.keys(c.per) : (c.per[ids] ? [ids] : []), out = [];
    c.days.forEach(function (d, i) { var T = 0, dep = 0, t = 0; keys.forEach(function (k) { var p = c.per[k][i]; T += p.T; dep += p.dep; t = p.t; }); out.push({ d: d, t: t, T: T, dep: dep }); });
    return out;
  }
  /* kirim-chiqimdan tozalangan daromad: (T1-T0) - (D1-D0) ni boshlang'ich baza (T0 + qo'shilgan pul) ga nisbati */
  function ret(s, days) {
    if (!s || s.length < 2) return null; var last = s[s.length - 1], tgt = last.d - days, a = s[0]; for (var i = 0; i < s.length; i++) { if (s[i].d <= tgt) a = s[i]; else break; }
    if (a === last) return null; var gain = (last.T - a.T) - (last.dep - a.dep), base = a.T + Math.max(0, last.dep - a.dep); return base > 1 ? gain / base * 100 : null;
  }
  function short(u) {
    var v = (ST.cur === 'USD' && B.S().fx && B.S().fx.USD > 0) ? u / B.S().fx.USD : u, a = Math.abs(v), sfx = ST.cur === 'USD' ? ' $' : '';
    var f = function (x, d) { return (x % 1 === 0 || d === 0 ? Math.round(x) : x.toFixed(d)).toString().replace(/\.0+$/, ''); };
    if (a >= 1e9) return f(v / 1e9, 1) + ' mlrd' + sfx; if (a >= 1e6) return f(v / 1e6, 1) + ' mln' + sfx; if (a >= 1e3) return f(v / 1e3, 0) + ' ming' + sfx; return Math.round(v) + sfx;
  }
  var MON = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
  function dstr(t, full) { var d = new Date(t + TZ); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + (full ? ' ' + d.getUTCFullYear() : ''); }

  /* ---- mini grafik (CMC uslubida): chiziq, rangi o'sish/tushishga qarab ---- */
  function spark(vals, w, h, up) {
    if (!vals || vals.length < 2) return '<span class="muted">—</span>';
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), rg = mx - mn || 1, pts = vals.map(function (v, i) { return (i / (vals.length - 1) * (w - 2) + 1).toFixed(1) + ',' + (h - 3 - (v - mn) / rg * (h - 6)).toFixed(1); }).join(' ');
    var col = up == null ? 'var(--muted)' : up ? 'var(--good)' : 'var(--bad)', area = '1,' + (h - 1) + ' ' + pts + ' ' + (w - 1) + ',' + (h - 1);
    return '<svg class="spk" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><polygon points="' + area + '" fill="' + col + '" opacity=".12"/><polyline points="' + pts + '" fill="none" stroke="' + col + '" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>';
  }
  B.spk = spark;
  function pc(v) { return v == null ? '<span class="muted">—</span>' : '<span class="' + (v >= 0 ? 'good' : 'bad') + '">' + (v >= 0 ? '▲ ' : '▼ ') + Math.abs(v).toFixed(2) + '%</span>'; }

  /* ---- asosiy grafik ---- */
  function pick(id) { var s = seriesOf(id); if (!s || !s.length) return s; var r = RANGES.filter(function (x) { return x[0] === (ST.pvr || 'all'); })[0] || RANGES[4]; if (!r[2]) return s; var lim = s[s.length - 1].d - r[2], f = s.filter(function (p) { return p.d >= lim; }); if (f.length < 2) return s; return f; }
  function chartSVG(pts, w, h) {
    var L = 58, R = 12, T = 12, Bm = 24, iw = w - L - R, ih = h - T - Bm, vs = [];
    pts.forEach(function (p) { vs.push(p.T, p.dep); }); var mn = Math.min.apply(null, vs), mx = Math.max.apply(null, vs), pad = (mx - mn) * 0.12 || Math.max(1, mx * 0.05); mn = Math.max(0, mn - pad); mx += pad;
    var kx = (ST.cur === 'USD' && B.S().fx && B.S().fx.USD > 0) ? B.S().fx.USD : 1, rg = (mx - mn) / kx / 4, mg = Math.pow(10, Math.floor(Math.log10(rg || 1))), nr = rg / mg, stp = (nr <= 1 ? 1 : nr <= 2 ? 2 : nr <= 2.5 ? 2.5 : nr <= 5 ? 5 : 10) * mg * kx; mn = Math.max(0, Math.floor(mn / stp) * stp); mx = Math.ceil(mx / stp) * stp; var nt = Math.max(1, Math.round((mx - mn) / stp));
    var t0 = pts[0].t, t1 = pts[pts.length - 1].t, X = function (t) { return L + (t1 === t0 ? iw : (t - t0) / (t1 - t0) * iw); }, Y = function (v) { return T + ih - (v - mn) / (mx - mn) * ih; };
    var s = '<svg class="pvs" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Portfel qiymati dinamikasi"><defs><linearGradient id="pvg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".38"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>';
    for (var i = 0; i <= nt; i++) { var v = mn + stp * i, y = Y(v); s += '<line x1="' + L + '" x2="' + (w - R) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="var(--line)" stroke-width="1" opacity=".7"/><text x="' + (L - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="var(--muted)">' + short(v) + '</text>'; }
    for (var j = 0; j <= 4; j++) { var tt = t0 + (t1 - t0) * j / 4, xx = X(tt); s += '<text x="' + xx.toFixed(1) + '" y="' + (h - 6) + '" text-anchor="' + (j === 0 ? 'start' : j === 4 ? 'end' : 'middle') + '" font-size="11" fill="var(--muted)">' + dstr(tt, (t1 - t0) > 300 * DAY) + '</text>'; }
    var line = pts.map(function (p, k) { return (k ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.T).toFixed(1); }).join(''), dep = pts.map(function (p, k) { return (k ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.dep).toFixed(1); }).join('');
    s += '<path d="' + line + 'L' + X(t1).toFixed(1) + ' ' + (T + ih) + 'L' + X(t0).toFixed(1) + ' ' + (T + ih) + 'Z" fill="url(#pvg)"/><path d="' + dep + '" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="5 4"/><path d="' + line + '" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>';
    s += '<g class="pvx" hidden><line y1="' + T + '" y2="' + (T + ih) + '" stroke="var(--muted)" stroke-dasharray="3 3"/><circle r="5" fill="var(--accent)" stroke="var(--bg)" stroke-width="2"/><circle class="pvd" r="4" fill="var(--muted)" stroke="var(--bg)" stroke-width="2"/></g></svg>';
    return { svg: s, X: X, Y: Y, L: L, R: R, w: w };
  }
  /* ichki "kartochka": id = 'all' | hisob id */
  B.pvCard = function (id, title) {
    var rs = RANGES.map(function (r) { return '<button class="chip" data-act="pvr" data-v="' + r[0] + '" aria-pressed="' + ((ST.pvr || 'all') === r[0]) + '">' + r[1] + '</button>'; }).join('');
    return '<section class="card pvcard"><div class="row sb" style="flex-wrap:wrap;gap:8px"><div><h2>' + esc(title || 'Portfel qiymati dinamikasi') + '</h2><p class="sub pvsub" style="margin:2px 0 0"></p></div><div class="row" role="group" style="gap:6px;flex-wrap:wrap">' + rs + '</div></div><div class="pvhead" data-pvh="' + esc(id) + '"></div><div class="pvc" data-pv="' + esc(id) + '"><p class="muted pad">Grafik tayyorlanmoqda…</p></div><div class="pvleg"><span><i style="background:var(--accent)"></i>Portfel qiymati</span><span><i class="dash"></i>Kiritilgan sof mablag‘</span></div></section>';
  };
  B.acts.pvr = function (el) { ST.pvr = el.getAttribute('data-v'); };
  function drawCharts() {
    var els = document.querySelectorAll('.pvc[data-pv]'); if (!els.length) return;
    for (var i = 0; i < els.length; i++) (function (el) {
      var id = el.getAttribute('data-pv'), pts = pick(id), card = el.closest('.pvcard'), head = card && card.querySelector('.pvhead'), sub = card && card.querySelector('.pvsub');
      if (pts === null) { loadPH(); return; }
      var w = Math.max(280, el.clientWidth || 600), h = w < 520 ? 230 : 290;
      if (!pts.length) { el.innerHTML = '<p class="muted pad">Hali tranzaksiya yo‘q — birinchi depozitdan keyin grafik shu yerda paydo bo‘ladi.</p>'; if (head) head.innerHTML = ''; return; }
      var last = pts[pts.length - 1], first = pts[0], gain = (last.T - first.T) - (last.dep - first.dep), base = first.T + Math.max(0, last.dep - first.dep), r = base > 1 ? gain / base * 100 : null;
      var cs = calc(), since = cs && cs.first ? dstr(cs.first, true) : '';
      if (sub) sub.textContent = since ? 'Tashkil etilgan kundan (' + since + ') hozirgacha. Grafik ustiga olib borib har kunni ko‘ring.' : '';
      if (head) head.innerHTML = '<div class="pvbig"><b class="num">' + B.money(last.T) + '</b><span>' + (pts.length > 1 ? pc(r) + ' <small class="muted">tanlangan davrda (kirim-chiqimsiz)</small>' : '') + '</span></div>';
      var c = chartSVG(pts, w, h); el.innerHTML = c.svg + '<div class="pvt" hidden></div>'; el._pv = { pts: pts, c: c, h: h };
    })(els[i]);
  }
  (function ev() {
    function over(e) {
      var sv = e.target && e.target.closest ? e.target.closest('.pvs') : null, box = sv && sv.parentNode; if (!box || !box._pv) { hideAll(); return; }
      var P = box._pv, r = sv.getBoundingClientRect(), x = (e.clientX - r.left) * (P.c.w / r.width), best = 0, bd = 1e18;
      P.pts.forEach(function (p, i) { var dd = Math.abs(P.c.X(p.t) - x); if (dd < bd) { bd = dd; best = i; } });
      var p = P.pts[best], g = sv.querySelector('.pvx'), px = P.c.X(p.t); g.removeAttribute('hidden'); g.querySelector('line').setAttribute('x1', px); g.querySelector('line').setAttribute('x2', px);
      var cs = g.querySelectorAll('circle'); cs[0].setAttribute('cx', px); cs[0].setAttribute('cy', P.c.Y(p.T)); cs[1].setAttribute('cx', px); cs[1].setAttribute('cy', P.c.Y(p.dep));
      var tip = box.querySelector('.pvt'), pl = p.T - p.dep, pp = p.dep > 0 ? pl / p.dep * 100 : null;
      tip.innerHTML = '<small>' + dstr(p.t, true) + '</small><b class="num">' + B.money(p.T) + '</b><span class="muted">Kiritilgan: ' + B.money(p.dep) + '</span><span class="' + (pl >= 0 ? 'good' : 'bad') + '">Foyda: ' + (pl >= 0 ? '+' : '') + B.money(pl) + (pp == null ? '' : ' (' + (pp >= 0 ? '+' : '') + pp.toFixed(2) + '%)') + '</span>'; tip.hidden = false;
      var bw = box.getBoundingClientRect(), tx = px * (r.width / P.c.w) + 14; if (tx + tip.offsetWidth > bw.width) tx = px * (r.width / P.c.w) - tip.offsetWidth - 14; tip.style.left = Math.max(0, tx) + 'px'; tip.style.top = '8px';
    }
    function hideAll() { var g = document.querySelectorAll('.pvx:not([hidden])'); for (var i = 0; i < g.length; i++) { g[i].setAttribute('hidden', ''); var t = g[i].parentNode.parentNode.querySelector('.pvt'); if (t) t.hidden = true; } }
    document.addEventListener('pointermove', over); document.addEventListener('pointerdown', over);
    document.addEventListener('pointerleave', function (e) { if (e.target && e.target.closest && e.target.closest('.pvs')) hideAll(); }, true);
  })();

  /* ---- jadvaldagi mini grafiklar va 7/30 kunlik daromad ---- */
  function fillCells() {
    var cells = document.querySelectorAll('[data-pvacc]'); if (!cells.length) return; var c = calc(); if (!c) { loadPH(); return; }
    for (var i = 0; i < cells.length; i++) {
      var el = cells[i], id = el.getAttribute('data-pvacc'), kind = el.getAttribute('data-k'), s = seriesOf(id);
      if (!s.length) { el.innerHTML = '<span class="muted">—</span>'; continue; }
      if (kind === '7') el.innerHTML = pc(ret(s, 7)); else if (kind === '30') el.innerHTML = pc(ret(s, 30));
      else { var tail = s.filter(function (p) { return p.d >= s[s.length - 1].d - 30; }), r30 = ret(s, 30); el.innerHTML = spark(tail.map(function (p) { return p.T; }), 110, 32, r30 == null ? null : r30 >= 0); }
    }
  }
  B.pvCells = function (id) { return '<td class="n" data-pvacc="' + esc(id) + '" data-k="7"><span class="muted">…</span></td><td class="n" data-pvacc="' + esc(id) + '" data-k="30"><span class="muted">…</span></td><td class="n spkc" data-pvacc="' + esc(id) + '" data-k="g"></td>'; };
  function paint() { try { drawCharts(); fillCells(); } catch (e) { console.error('grafik:', e); } }
  B.hooks.push(function () { if (!D()) return; if (!PH || Date.now() - PHt > 300e3) loadPH(); if (PH) paint(); });
  var rt = null; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (document.querySelector('.pvc[data-pv]')) drawCharts(); }, 150); });
  B.pv = { seriesOf: seriesOf, ret: ret, calc: calc };
})(window.B);
