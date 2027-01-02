/* BARLOS 2.25.0: (1) "Mijozlar mablag'i joylashuvi" — birjalar/banklar bo'yicha jami va har bir joy kartochkasi
   (aktivlar jadvali + ulushlar diagrammasi + mijozlar × aktivlar jadvali); (2) Excel/CSV dan tranzaksiyalar kiritish. Faqat admin/operator. */
(function (B) {
  'use strict';
  var Core = B.Core, ST = B.ST, esc = B.esc, money = B.money, nf = B.nf, pct = B.pct, bind = B.bind, empty = B.empty;
  function D() { return B.D(); }
  function signed(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + money(Math.abs(v)); }
  function tone(v) { return v > 0 ? 'good' : v < 0 ? 'bad' : ''; }

  /* ---------- Joylashuv: hisoblash ---------- */
  function agg() {
    var S = B.S(), am = Core.assetMap(S), accs = D().accounts.filter(function (a) { return !a.archived; }), by = {}, all = {};
    function put(map, v, x, accId, q, avg) {
      var m = map[v] || (map[v] = {}), o = m[x.id] || (m[x.id] = { x: x, qty: 0, acc: {}, aq: 0, ac: 0 });
      o.qty += q; o.acc[accId] = (o.acc[accId] || 0) + q; if (avg != null && q > 0) { o.aq += q; o.ac += q * avg; }
    }
    accs.forEach(function (a) {
      var bv = Core.byVenue(S, a.id);
      Object.keys(bv.q).forEach(function (aid) {
        var x = am[aid]; if (!x) return;
        Object.keys(bv.q[aid]).forEach(function (v) {
          var q = bv.q[aid][v]; if (Math.abs(q) < 1e-9) return;
          var avg = bv.avg[aid] && bv.avg[aid][v] != null ? bv.avg[aid][v] : null;
          put(by, v, x, a.id, q, avg); put(all, '*', x, a.id, q, avg);
        });
      });
    });
    by['*'] = all['*'] || {};
    return { by: by, accs: accs, S: S };
  }
  function rowsOf(A, v) {
    var S = A.S, m = A.by[v] || {}, list = Object.keys(m).map(function (id) {
      var o = m[id], x = o.x, fx = Core.fxOf(S, x.curr) || 1, px = x.price == null ? 0 : x.price, val = o.qty * px * fx;
      var avg = o.aq > 1e-12 ? o.ac / o.aq : null, cost = avg != null ? o.ac * fx : null, pnl = avg != null ? (px * o.aq - o.ac) * fx : null;
      return { x: x, qty: o.qty, val: val, avg: avg, cost: cost, pnl: pnl, pnlPct: cost > 0 ? pnl / cost * 100 : null, acc: o.acc };
    });
    list.sort(function (a, b) { return b.val - a.val; });
    var T = list.reduce(function (s, r) { return s + (r.val > 0 ? r.val : 0); }, 0);
    list.forEach(function (r) { r.share = T > 0 && r.val > 0 ? r.val / T * 100 : 0; });
    return { list: list, T: T };
  }
  function venuesWithData(A) {
    var names = Core.venueList(A.S).filter(function (v) { return A.by[v] && Object.keys(A.by[v]).length; });
    Object.keys(A.by).forEach(function (v) { if (v !== '*' && names.indexOf(v) < 0) names.push(v); });
    var tot = {}; names.forEach(function (v) { tot[v] = rowsOf(A, v).T; });
    return names.sort(function (a, b) { return tot[b] - tot[a]; }).map(function (v) { return { v: v, T: tot[v] }; });
  }

  /* "Mijozlar mablag'i joylashuvi" bo'limi (Amallar → So'rovlar va mablag'lar) */
  B.venueSection = function () {
    var A = agg(), vs = venuesWithData(A), tot = vs.reduce(function (s, o) { return s + o.T; }, 0);
    var h = '<section class="card stack"><div class="row sb" style="flex-wrap:wrap;gap:10px"><h2>Mijozlar mablag‘i joylashuvi</h2><span class="row" style="gap:8px"><button class="btn ghost small" data-act="amalopen" data-k="move">⇆ Birjalar orasida o‘tkazma</button></span></div>';
    h += '<button class="vtot" data-act="venopen" data-v="*" aria-label="Jami mablag‘ kartochkasini ochish"><small>Jami mijozlar mablag‘i</small><b class="num">' + money(tot) + '</b><span class="muted mini">Batafsil ko‘rish ›</span></button>';
    if (!vs.length) return h + '<p class="muted">Hozircha mablag‘ yo‘q.</p></section>';
    h += '<div class="tw"><table style="min-width:520px"><thead><tr><th>Joy</th><th class="n">Summa</th><th class="n">Ulushi</th><th class="n">Pul (naqd)</th><th class="n">Aktivlar</th></tr></thead><tbody>';
    vs.forEach(function (o) {
      var r = rowsOf(A, o.v), cash = r.list.filter(function (i) { return i.x.group === 'naqd' && i.val > 0; }).reduce(function (s, i) { return s + i.val; }, 0), n = r.list.filter(function (i) { return Math.abs(i.qty) > 1e-9; }).length;
      h += '<tr class="rowlink" data-act="venopen" data-v="' + esc(o.v) + '"><td><b>' + esc(o.v) + '</b></td><td class="n">' + money(o.T) + '</td><td class="n">' + (tot > 0 ? pct(o.T / tot * 100) : '—') + '</td><td class="n">' + money(cash) + '</td><td class="n">' + n + '</td></tr>';
    });
    h += '<tr><td><b>Jami</b></td><td class="n"><b>' + money(tot) + '</b></td><td class="n">100%</td><td></td><td></td></tr></tbody></table></div>';
    h += '<p class="muted mini" style="margin:0">Joyni bossangiz — shu joydagi aktivlar va mijozlar bo‘yicha jadval ochiladi. Birja va banklar orasida pul/aktiv o‘tkazilsa («Birjalar orasida o‘tkazma»), shu yerda qoldiq avtomatik ko‘chadi.</p></section>';
    return h;
  };
  B.acts.venopen = function (el) { ST.modal = { t: 'venue', v: el.getAttribute('data-v') || '*' }; };
  B.acts.venset = function (el) { if (ST.modal) ST.modal.v = el.getAttribute('data-v') || '*'; };
  B.acts.venmove = function (el) { var v = el.getAttribute('data-v'); ST.modal = null; B.amalOpen('', 'move'); if (v && v !== '*') ST.f.am_from = v; };

  /* ---------- diagramma (ulushlar) ---------- */
  function arc(cx, cy, r0, r1, a0, a1) {
    if (a1 - a0 >= Math.PI * 2 - 1e-4) a1 = a0 + Math.PI * 2 - 1e-4;
    var large = a1 - a0 > Math.PI ? 1 : 0, p = function (r, a) { return (cx + r * Math.cos(a)).toFixed(2) + ' ' + (cy + r * Math.sin(a)).toFixed(2); };
    return 'M' + p(r1, a0) + ' A' + r1 + ' ' + r1 + ' 0 ' + large + ' 1 ' + p(r1, a1) + ' L' + p(r0, a1) + ' A' + r0 + ' ' + r0 + ' 0 ' + large + ' 0 ' + p(r0, a0) + ' Z';
  }
  function col(i) { return 'hsl(' + ((i * 47 + 38) % 360) + ',58%,' + (i % 2 ? 56 : 46) + '%)'; }
  function donutSvg(list, total) {
    var a = -Math.PI / 2, s = '<svg viewBox="0 0 220 220" width="210" height="210" role="img" aria-label="Aktivlar ulushi">';
    list.forEach(function (r) { var d = r.val / total * Math.PI * 2; s += '<path d="' + arc(110, 110, 62, 100, a, a + d) + '" fill="' + col(r.ci) + '"><title>' + esc(r.x.sym) + ' ' + pct(r.share, 1) + '</title></path>'; a += d; });
    return s + '<text x="110" y="106" text-anchor="middle" font-size="12" fill="currentColor" opacity=".65">Jami</text><text x="110" y="126" text-anchor="middle" font-size="15" font-weight="700" fill="currentColor">' + list.length + ' ta aktiv</text></svg>';
  }

  /* ---------- Joy kartochkasi (Aktiv kartochkasi ko'rinishida) ---------- */
  B.modals.venue = function (m) {
    if (!B.isStaff()) return null;
    var A = agg(), vs = venuesWithData(A), v = m.v || '*', R = rowsOf(A, v), firm = vs.reduce(function (s, o) { return s + o.T; }, 0);
    var title = v === '*' ? 'Barcha joylar (jami)' : v;
    var held = R.list.filter(function (r) { return Math.abs(r.qty) > 1e-9; });
    held.forEach(function (r, i) { r.ci = i; });
    var accIds = {}; held.forEach(function (r) { Object.keys(r.acc).forEach(function (k) { if (Math.abs(r.acc[k]) > 1e-9) accIds[k] = 1; }); });
    var pnl = held.reduce(function (s, r) { return s + (r.pnl || 0); }, 0), cost = held.reduce(function (s, r) { return s + (r.cost || 0); }, 0), cashV = held.filter(function (r) { return r.x.group === 'naqd'; }).reduce(function (s, r) { return s + Math.max(r.val, 0); }, 0);
    var h = '<div class="mdl-h"><span class="vbadge">' + esc((v === '*' ? 'Σ' : v).slice(0, 2).toUpperCase()) + '</span><div><h2>' + esc(title) + '</h2><p class="sub" style="margin:0"><span class="tag">Mijozlar mablag‘i joylashuvi</span> · ' + Object.keys(accIds).length + ' ta mijoz hisobi · ' + held.length + ' ta aktiv</p></div></div>';
    h += '<div class="row" style="gap:6px;flex-wrap:wrap;margin:10px 0 4px" role="group" aria-label="Joyni tanlash"><button class="chip" data-act="venset" data-v="*" aria-pressed="' + (v === '*') + '">Hammasi</button>' + vs.map(function (o) { return '<button class="chip" data-act="venset" data-v="' + esc(o.v) + '" aria-pressed="' + (v === o.v) + '">' + esc(o.v) + '</button>'; }).join('') +
      '<span style="flex:1"></span><span role="group" aria-label="Valyuta"><button class="chip" data-act="cur" data-v="UZS" aria-pressed="' + (ST.cur !== 'USD') + '">so‘m</button> <button class="chip" data-act="cur" data-v="USD" aria-pressed="' + (ST.cur === 'USD') + '">USD</button></span></div>';
    h += '<h3>Umumiy ma’lumot</h3><dl class="kv">' + [
      ['Jami qiymat', '<b>' + money(R.T) + '</b>'], ['Barcha joylardagi ulushi', firm > 0 ? pct(R.T / firm * 100, 2) : '—'], ['Pul (naqd) qismi', money(cashV)], ['Aktivlar soni', held.length], ['Mijoz hisoblari soni', Object.keys(accIds).length],
      ['Sotilmagan natija (PnL)', cost > 0 ? '<span class="' + tone(pnl) + '">' + signed(pnl) + (cost > 0 ? ' · ' + (pnl >= 0 ? '+' : '') + nf(pnl / cost * 100, 2) + '%' : '') + '</span>' : '—']
    ].map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('') + '</dl>';
    if (!held.length) return { wide: true, aria: title, html: h + '<p class="muted" style="margin-top:12px">Bu joyda hozircha mablag‘ yo‘q.</p>' };
    /* 1-jadval: aktivlar */
    h += '<h3>Aktivlar</h3><div class="vgrid"><div class="tw" style="flex:1 1 100%"><table style="min-width:640px"><thead><tr><th>Aktiv</th><th class="n">Hajm</th><th class="n">Kapital</th><th class="n">Narx</th><th class="n">O‘rt. narx</th><th class="n">PnL</th><th class="n">%</th><th class="n">Ulush</th></tr></thead><tbody>';
    held.forEach(function (r, i) {
      var x = r.x;
      h += '<tr class="rowlink" data-act="assetopen" data-v="' + esc(x.id) + '" data-acc="all"><td><div class="row" style="gap:0;flex-wrap:nowrap"><span class="vdot" style="background:' + col(r.ci) + '"></span>' + B.assetCell(x, 30) + '</div></td><td class="n">' + B.qtyStr(x, r.qty) + '</td><td class="n">' + money(r.val) + '</td><td class="n">' + (x.group === 'naqd' ? '—' : B.pxStr(x, x.price)) + '</td><td class="n">' + (r.avg != null ? B.pxStr(x, r.avg) : '—') + '</td><td class="n ' + tone(r.pnl || 0) + '">' + (r.pnl != null ? signed(r.pnl) : '—') + '</td><td class="n ' + tone(r.pnlPct || 0) + '">' + (r.pnlPct != null ? (r.pnlPct >= 0 ? '+' : '') + nf(r.pnlPct, 2) + '%' : '—') + '</td><td class="n">' + (r.val > 0 ? pct(r.share, 1) : '—') + '</td></tr>';
    });
    h += '<tr><td><b>Jami</b></td><td></td><td class="n"><b>' + money(R.T) + '</b></td><td></td><td></td><td class="n ' + tone(pnl) + '"><b>' + (cost > 0 ? signed(pnl) : '—') + '</b></td><td class="n">' + (cost > 0 ? (pnl >= 0 ? '+' : '') + nf(pnl / cost * 100, 2) + '%' : '') + '</td><td class="n">100%</td></tr></tbody></table></div>';
    var pos = held.filter(function (r) { return r.val > 0; });
    h += '<div class="vdon row" style="gap:24px;align-items:center;justify-content:center;width:100%">' + (R.T > 0 ? donutSvg(pos, R.T) + '<div class="stack" style="gap:4px">' + pos.map(function (r) { return '<div><span class="vdot" style="background:' + col(r.ci) + '"></span><b>' + esc(r.x.sym) + '</b> <span class="muted">' + pct(r.share, 1) + '</span></div>'; }).join('') + '</div>' : '') + '</div></div>';
    /* 2-jadval: mijozlar × aktivlar */
    var cols = held.slice(), accs = A.accs.filter(function (a) { return accIds[a.id]; });
    h += '<h3>Mijozlar bo‘yicha (qaysi aktivdan qancha)</h3><div class="tw"><table class="vmx" style="min-width:' + (260 + cols.length * 110) + 'px"><thead><tr><th>Mijoz</th>' + cols.map(function (r) { return '<th class="n">' + esc(r.x.sym) + '</th>'; }).join('') + '<th class="n">Jami</th></tr></thead><tbody>';
    var colT = cols.map(function () { return 0; });
    accs.forEach(function (a) {
      var tv = 0;
      h += '<tr><td><b>' + esc(a.owner || a.name) + '</b> <span class="muted mini">· ' + esc(a.name || '') + '</span></td>' + cols.map(function (r, i) {
        var q = r.acc[a.id] || 0; colT[i] += q; var fx = Core.fxOf(A.S, r.x.curr) || 1; tv += Math.max(q, 0) * (r.x.price == null ? 0 : r.x.price) * fx;
        return '<td class="n">' + (Math.abs(q) < 1e-9 ? '<span class="muted">·</span>' : B.qtyStr(r.x, q)) + '</td>';
      }).join('') + '<td class="n"><b>' + money(tv) + '</b></td></tr>';
    });
    h += '<tr><td><b>Jami</b></td>' + cols.map(function (r, i) { return '<td class="n"><b>' + B.qtyStr(r.x, colT[i]) + '</b></td>'; }).join('') + '<td class="n"><b>' + money(R.T) + '</b></td></tr></tbody></table></div>';
    h += '<div class="row" style="margin-top:12px;gap:8px;flex-wrap:wrap"><button class="btn" data-act="venmove" data-v="' + esc(v) + '">⇆ Bu joydan o‘tkazma qilish</button><span class="muted mini">Eski yozuvlarda birja ko‘rsatilmagan bo‘lsa, qoldiq «o‘tkazma» orqali to‘g‘rilanadi. Jami summa har doim hisoblardagi qoldiqqa teng.</span></div>';
    return { wide: true, aria: title, html: h };
  };

  /* ================= EXCEL / CSV DAN TRANZAKSIYALAR ================= */
  var I = ST.imp = ST.imp || { open: false, rows: [], warn: [], name: '', plan: null, sel: null, busy: false, res: null };
  function accList() { return D().accounts.filter(function (a) { return !a.archived; }); }
  function selIds() { return Object.keys(I.sel || {}).filter(function (k) { return I.sel[k]; }); }
  B.acts.impopen = function () { I.open = true; if (!I.sel) { I.sel = {}; accList().forEach(function (a) { I.sel[a.id] = true; }); } ST.page = 'amal'; };
  B.acts.impclose = function () { I.open = false; I.rows = []; I.plan = null; I.res = null; I.name = ''; };
  B.acts.impsel = function (el) { var id = el.getAttribute('data-v'); I.sel[id] = !I.sel[id]; I.plan = null; I.res = null; };
  B.acts.impall = function (el) { var on = el.getAttribute('data-v') === '1'; I.sel = {}; if (on) accList().forEach(function (a) { I.sel[a.id] = true; }); I.plan = null; I.res = null; };
  B.acts.impcsv = function () {
    var head = ['ID', 'Cripto', 'Stable', 'Date', 'buy/sell', 'Order/market', 'Price', 'Amount', 'Total', 'fee', 'fee kripto', 'Exchange'].join(';');
    var ex = ['44014;SPYon;USD;13.12.2026 09:51:53;BUY;limit;707.5;0.0019;1.34425;0.00000019;SPYon;Binance', '1040;UZS;UZS;08.12.2026 10:01:00;DEPOZIT;market;1;180000;176400;3600;UZS;Binance', '2024;USD;UZS;08.12.2026 10:07:02;BUY;market;12143.97;14.52572578;176400;0;UZS;Binance'];
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + head + '\n' + ex.join('\n')], { type: 'text/csv' })); a.download = 'barlos-tranzaksiyalar-namuna.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    return false;
  };
  function post(buf, name) {
    I.busy = true; I.plan = null; I.res = null; B.rerender();
    return fetch('/api/import/parse', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/octet-stream' }, body: buf }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Fayl o‘qilmadi'); return j; }); })
      .then(function (j) { I.rows = j.rows; I.warn = j.warnings || []; I.name = name; return preview(); })
      .catch(function (e) { I.busy = false; I.rows = []; B.toast(e.message, true); B.rerender(); });
  }
  B.acts.imppick = function () {
    var i = document.createElement('input'); i.type = 'file'; i.accept = '.xlsx,.csv,.tsv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    i.onchange = function () { var f = i.files && i.files[0]; if (!f) return; if (f.size > 12 * 1024 * 1024) { B.toast('Fayl 12 MB dan oshmasin.', true); return; } if (/\.xls$/i.test(f.name)) { B.toast('.xls eski format: Excelda «Saqlash → .xlsx» qiling.', true); return; } f.arrayBuffer().then(function (b) { post(b, f.name); }); };
    i.click(); return false;
  };
  B.acts.imppaste = function () { var t = (ST.f.imp_text || '').trim(); if (!t) { B.toast('Excel jadvalidan nusxa olib, shu yerga qo‘ying.', true); return false; } return post(new TextEncoder().encode(t), 'Qo‘yilgan matn'); };
  function preview() {
    var ids = selIds(); if (!ids.length) { I.busy = false; I.plan = null; B.rerender(); return Promise.resolve(); }
    I.busy = true;
    return B.api('POST', '/api/import/preview', { rows: I.rows, accs: ids }).then(function (p) { I.plan = p; I.busy = false; B.rerender(); }).catch(function (e) { I.busy = false; I.plan = null; B.toast(e.message, true); B.rerender(); });
  }
  B.acts.imppreview = function () { return preview(); };
  B.acts.imprun = function () {
    var p = I.plan; if (!p || !p.ok) return false;
    if (!window.confirm(p.ok + ' ta bitim hisoblarga yoziladi (takror: ' + p.dup + ', xato: ' + p.error + ' — bular yozilmaydi). Davom etasizmi?')) return false;
    return B.run(B.api('POST', '/api/import/run', { rows: I.rows, accs: selIds() }), 'Import bajarildi').then(function (r) { I.res = r; I.rows = []; I.plan = null; B.rerender(); });
  };
  var BADGE = { ok: ['p-g', 'Yoziladi'], dup: ['p-h', 'Takror'], error: ['p-r', 'Xato'] };
  function table(plan, done) {
    var h = '<div class="tw"><table style="min-width:760px"><thead><tr><th>№</th><th>ID</th><th>Nima</th><th>Joy</th><th>Hisoblar</th><th>Holat</th></tr></thead><tbody>';
    plan.rows.forEach(function (r) {
      var b = BADGE[r.status] || ['', r.status];
      h += '<tr' + (r.status !== 'ok' ? ' style="opacity:.9"' : '') + '><td class="mono">' + r.n + '</td><td class="mono">' + esc(r.id || '') + '</td><td>' + esc(r.what || ((r.side || '') + ' ' + (r.sym || ''))) + '</td><td>' + esc(r.ex || '') + '</td><td class="n">' + (r.n_acc || '') + (r.by ? '<div class="muted mini">' + esc(r.by) + '</div>' : '') + '</td><td><span class="pill ' + b[0] + '">' + (done && r.status === 'ok' ? 'Yozildi' : b[1]) + '</span>' + (r.msg ? '<div class="' + (r.status === 'error' ? 'bad' : 'muted') + ' mini">' + esc(r.msg) + '</div>' : '') + (r.warn || []).map(function (w) { return '<div class="muted mini">⚠ ' + esc(w) + '</div>'; }).join('') + '</td></tr>';
    });
    return h + '</tbody></table></div>';
  }
  B.importCard = function () {
    if (!I.open) return '';
    var h = '<section class="card stack"><div class="row sb"><h2>Excel / CSV dan tranzaksiyalar kiritish</h2><button class="btn ghost small" data-act="impclose">Yopish</button></div>';
    h += '<p class="sub" style="margin:0">Ustunlar: <span class="mono">ID · Cripto · Stable · Date · buy/sell · Order/market · Price · Amount · Total · fee · fee kripto · Exchange</span>. Fayldagi har bir qator firma darajasidagi bitim: u quyida tanlangan mijoz hisoblariga ulushiga qarab bo‘linadi (xarid — hisobdagi hisob-kitob puliga, sotish/yechish — aktiv qoldig‘iga, kirim — hisob qiymatiga qarab). Cripto ustunida pul (UZS, USD…) bo‘lsa — bu almashtirish. Qatorlar sanasi bo‘yicha tartiblanadi; bir xil ID + birja ikkinchi marta yozilmaydi. Tasdiqlamaguncha hech narsa yozilmaydi.</p>';
    h += '<div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" data-act="imppick">Fayl tanlash (.xlsx, .csv)</button><button class="btn ghost" data-act="impcsv">Namuna fayl (CSV)</button>' + (I.name ? '<span class="pill p-b">' + esc(I.name) + ' · ' + I.rows.length + ' qator</span>' : '') + '</div>';
    h += '<details><summary class="muted">yoki Excel jadvalidan nusxa olib shu yerga qo‘ying</summary><div class="stack" style="margin-top:8px"><textarea rows="5" placeholder="ID&#9;Cripto&#9;Stable&#9;Date…" style="width:100%;font-family:var(--f-mono);font-size:12px"' + bind('imp_text') + '></textarea><div><button class="btn ghost small" data-act="imppaste">O‘qish</button></div></div></details>';
    (I.warn || []).forEach(function (w) { h += '<p class="muted mini" style="margin:0">⚠ ' + esc(w) + '</p>'; });
    var rows = accList().map(function (a) { return '<tr class="rowlink" data-act="impsel" data-v="' + a.id + '"><td style="width:34px"><input type="checkbox"' + (I.sel && I.sel[a.id] ? ' checked' : '') + ' style="pointer-events:none" tabindex="-1"></td><td><b>' + esc(a.owner) + '</b> <span class="muted">· ' + esc(a.name) + '</span></td></tr>'; }).join('');
    h += '<div class="row"><b>Qaysi hisoblarga taqsimlansin?</b><button class="btn ghost small" data-act="impall" data-v="1">Hammasi</button><button class="btn ghost small" data-act="impall" data-v="0">Tozalash</button></div><div class="tw" style="max-height:200px;overflow:auto"><table style="min-width:320px"><tbody>' + rows + '</tbody></table></div>';
    if (I.busy) h += '<p class="muted">Tekshirilmoqda…</p>';
    if (I.plan) {
      var p = I.plan;
      h += '<div class="stats"><div class="stat"><small>Yoziladi</small><b class="good">' + p.ok + '</b></div><div class="stat"><small>Takror (o‘tkaziladi)</small><b>' + p.dup + '</b></div><div class="stat"><small>Xato (o‘tkaziladi)</small><b class="' + (p.error ? 'bad' : '') + '">' + p.error + '</b></div></div>' + table(p, false);
      h += '<div class="row"><button class="btn" data-act="imprun"' + (p.ok ? '' : ' disabled') + '>Tasdiqlash va yozish (' + p.ok + ' ta bitim)</button><button class="btn ghost" data-act="imppreview">Qayta tekshirish</button>' + (p.error ? '<span class="muted mini">Xatolarni tuzatib faylni qayta yuklashingiz mumkin — yozilganlari takror yozilmaydi.</span>' : '') + '</div>';
    }
    if (I.res) h += '<div class="note"><b>Natija:</b> ' + I.res.ok + ' ta bitim yozildi, ' + I.res.dup + ' ta takror, ' + I.res.error + ' ta xato (yozilmadi).</div>' + table(I.res, true);
    return h + '</section>';
  };

  /* ================= YAGONA KIRITISH (2.27.0) =================
     Bitta qator = Excel'dagi bitta qator: ID · Cripto · Stable · Date · buy/sell · Order/market · Price · Amount · Total · fee · fee kripto · Exchange (+ Izoh).
     O'tkazma ham shu ko'rinishda: aktiv, miqdor, ikki joy (Qayerdan → Qayerga, masalan Bank → Binance). Excel/CSV import bilan bir xil tekshiruv va yozuv yo'li. */
  var E = ST.ent = ST.ent || { open: false, mode: 'trade', sel: null, plan: null, res: null, busy: false };
  var Core = B.Core, sel = B.sel, fld = B.fld;
  function eAssets() { return D().assets.filter(function (a) { return !a.archived; }).sort(function (a, b) { return (a.group === 'naqd') - (b.group === 'naqd') || a.sym.localeCompare(b.sym); }); }
  function eAsset() { var l = eAssets(), id = ST.f.en_aid; return l.filter(function (a) { return a.id === id; })[0] || l.filter(function (a) { return a.group !== 'naqd'; })[0] || l[0]; }
  function eSide() { return ST.f.en_side || 'BUY'; }
  function eVenue(x) { return Core.normVenue(ST.f.en_ex || (x ? Core.venueOf(x) : '')); }
  function eStable(x) { var l = eAssets().filter(function (a) { return a.group === 'naqd' && a.id !== (x && x.id); }), st = ST.f.en_st; if (st && l.some(function (a) { return a.id === st; })) return st; var d = x ? Core.settleAsset(B.S(), x, null) : null; return d ? d.id : (l[0] || {}).id; }
  function eSelIds() { return Object.keys(E.sel || {}).filter(function (k) { return E.sel[k]; }); }
  function eReset() { E.plan = null; E.res = null; }
  B.acts.entopen = function () { E.open = true; if (!E.sel) { E.sel = {}; accList().forEach(function (a) { E.sel[a.id] = true; }); } eReset(); ST.page = 'amal'; };
  B.acts.entclose = function () { E.open = false; eReset(); };
  B.acts.entmode = function (el) { E.mode = el.getAttribute('data-v'); eReset(); };
  B.acts.entsel = function (el) { var id = el.getAttribute('data-v'); E.sel[id] = !E.sel[id]; eReset(); };
  B.acts.entall = function (el) { var on = el.getAttribute('data-v') === '1'; E.sel = {}; if (on) accList().forEach(function (a) { E.sel[a.id] = true; }); eReset(); };
  ['en_aid', 'en_st', 'en_side', 'en_ot', 'en_ex', 'en_from', 'en_to', 'en_feeSym', 'en_fee', 'en_id', 'en_t', 'en_note'].forEach(function (k) { B.onbind[k] = function () { eReset(); if (k === 'en_aid') { delete ST.f.en_price; delete ST.f.en_total; delete ST.f.en_st; delete ST.f.en_ex; delete ST.f.en_feeSym; } B.rerender(); }; });
  function rnd(v) { return String(+(+v).toPrecision(12)); }
  /* yozayotganda: Jami = narx × miqdor; Jami yozilsa narx yoki miqdor hisoblanadi */
  function calc(name) { return function () { var had = !!E.plan || !!E.res; eReset(); var p = +ST.f.en_price, a = +ST.f.en_amount, t = +ST.f.en_total, ch = false;
    if (name === 'en_total') { if (t > 0 && a > 0) { ST.f.en_price = rnd(t / a); ch = true; } else if (t > 0 && p > 0) { ST.f.en_amount = rnd(t / p); ch = true; } }
    else if (p > 0 && a > 0) { ST.f.en_total = rnd(p * a); ch = true; }
    return ch || had; }; }
  ['en_price', 'en_amount', 'en_total'].forEach(function (k) { B.oninput[k] = calc(k); });
  ['en_id', 'en_fee', 'en_note'].forEach(function (k) { B.oninput[k] = function () { var had = !!E.plan || !!E.res; eReset(); return had; }; });
  function eRow() {
    var x = eAsset(), f = ST.f, move = E.mode === 'move', side = move ? 'MOVE' : eSide(), ex = eVenue(x), row = { n: 1, id: (f.en_id || '').trim(), sym: x ? x.sym : '', t: f.en_t ? new Date(f.en_t).getTime() : Date.now(), side: side, amount: +f.en_amount, note: (f.en_note || '').trim() };
    if (f.en_fee !== undefined && f.en_fee !== '') { row.fee = +f.en_fee; row.feeSym = f.en_feeSym || (move ? (x ? x.sym : '') : (x ? Core.feeCur(B.S(), x, side, ex) : '')); }
    if (move) { row.from = Core.normVenue(f.en_from || (Core.venueList(B.S()).indexOf('Bank') >= 0 ? 'Bank' : '')); row.to = Core.normVenue(f.en_to || ''); return row; }
    row.ex = ex;
    if (side === 'BUY' || side === 'SELL') { var st = D().assets.filter(function (a) { return a.id === eStable(x); })[0]; row.stable = st ? st.sym : ''; row.ot = f.en_ot || 'limit'; row.price = +f.en_price; row.total = f.en_total !== undefined && f.en_total !== '' ? +f.en_total : undefined; }
    return row;
  }
  B.acts.entpreview = function () {
    var ids = eSelIds(); if (!ids.length) { B.toast('Hisoblarni tanlang.', true); return false; }
    E.busy = true; return B.api('POST', '/api/import/preview', { rows: [eRow()], accs: ids, src: 'manual' }).then(function (p) { E.plan = p; E.res = null; E.busy = false; B.rerender(); }).catch(function (e) { E.busy = false; E.plan = null; B.toast(e.message, true); B.rerender(); });
  };
  B.acts.entrun = function () {
    var p = E.plan; if (!p || !p.ok) return false;
    return B.run(B.api('POST', '/api/import/run', { rows: [eRow()], accs: eSelIds(), src: 'manual' }), 'Yozuv saqlandi').then(function (r) { E.res = r; E.plan = null; ['en_id', 'en_amount', 'en_total', 'en_fee', 'en_note', 'en_t'].forEach(function (k) { delete ST.f[k]; }); B.rerender(); });
  };
  function eTable(plan) {
    var h = '<div class="tw"><table style="min-width:640px"><thead><tr><th>Nima</th><th>Joy</th><th class="n">Komissiya</th><th>Hisoblar</th><th>Holat</th></tr></thead><tbody>';
    plan.rows.forEach(function (r) { var b = BADGE[r.status] || ['', r.status]; h += '<tr><td>' + esc(r.what || ((r.side || '') + ' ' + (r.sym || ''))) + '</td><td>' + esc(r.ex || '') + '</td><td class="n">' + (r.fee > 0 ? esc(+(+r.fee).toPrecision(8)) + ' ' + esc(r.feeSym || '') + (r.autoFee ? '<div class="muted mini">avtomatik</div>' : '') : '—') + '</td><td class="n">' + (r.n_acc || '') + (r.by ? '<div class="muted mini">' + esc(r.by) + '</div>' : '') + '</td><td><span class="pill ' + b[0] + '">' + b[1] + '</span>' + (r.msg ? '<div class="' + (r.status === 'error' ? 'bad' : 'muted') + ' mini">' + esc(r.msg) + '</div>' : '') + (r.warn || []).map(function (w) { return '<div class="muted mini">⚠ ' + esc(w) + '</div>'; }).join('') + '</td></tr>'; });
    return h + '</tbody></table></div>';
  }
  B.entryCard = function () {
    if (!E.open) return '';
    var x = eAsset(); if (!x) return '';
    var f = ST.f, move = E.mode === 'move', side = eSide(), ex = eVenue(x), tr = !move && (side === 'BUY' || side === 'SELL'), vs = Core.venueList(B.S()).map(function (v) { return [v, v]; });
    var aopts = eAssets().map(function (a) { return [a.id, a.sym + ' — ' + a.name]; }), sopts = eAssets().filter(function (a) { return a.group === 'naqd' && a.id !== x.id; }).map(function (a) { return [a.id, a.sym]; });
    var h = '<section class="card stack"><div class="row sb"><h2>Yagona kiritish</h2><button class="btn ghost small" data-act="entclose">Yopish</button></div>';
    h += '<div class="seg tabs" role="tablist"><button data-act="entmode" data-v="trade" aria-pressed="' + !move + '">Bitim (buy / sell, kirim / chiqim)</button><button data-act="entmode" data-v="move" aria-pressed="' + move + '">O‘tkazma (joydan joyga)</button></div>';
    var feeHint = '';
    if (tr) { var cfg = Core.feeCfg(B.S(), ex), fc = Core.feeCur(B.S(), x, side, ex); feeHint = 'bo‘sh = avtomatik: ' + ex + ' ' + cfg.rate + '%, ' + (fc === x.sym ? x.sym + ' (aktivning o‘zida)' : fc); }
    var feeOpts = [['', move ? x.sym + ' (o‘tkazilayotgan aktivning o‘zida)' : 'Avtomatik (' + ex + ' qoidasi)']].concat(eAssets().map(function (a) { return [a.sym, a.sym]; }));
    var g = fld('ID (ixtiyoriy)', '<input type="text" placeholder="masalan 8063"' + bind('en_id') + '>') + fld(move ? 'Aktiv' : 'Cripto (aktiv)', sel('en_aid', aopts, x.id));
    if (tr) g += fld('Stable (hisob-kitob puli)', sel('en_st', sopts, eStable(x)));
    g += fld('Sana va vaqt (bo‘sh = hozir)', '<input type="datetime-local"' + bind('en_t', '') + '>');
    if (!move) g += fld('Buy / Sell', sel('en_side', [['BUY', 'BUY — sotib olish'], ['SELL', 'SELL — sotish'], ['DEPOZIT', 'DEPOZIT — kirim'], ['WITHDRAW', 'WITHDRAW — chiqim']], side));
    if (tr) g += fld('Order / Market', sel('en_ot', [['limit', 'limit'], ['market', 'market']], f.en_ot || 'limit')) + fld('Narx (' + esc(x.curr) + ')', '<input type="number" step="any" min="0"' + bind('en_price') + '>');
    g += fld('Miqdor (' + esc(x.sym) + ')', '<input type="number" step="any" min="0"' + bind('en_amount') + '>');
    if (tr) g += fld('Jami (narx × miqdor)', '<input type="number" step="any" min="0"' + bind('en_total') + '>');
    g += fld('Komissiya' + (feeHint ? ' (' + esc(feeHint) + ')' : ''), '<input type="number" step="any" min="0"' + bind('en_fee') + '>') + fld('Komissiya aktivi', sel('en_feeSym', feeOpts, f.en_feeSym || ''));
    if (move) { var fr = Core.normVenue(f.en_from || (Core.venueList(B.S()).indexOf('Bank') >= 0 ? 'Bank' : vs[0][0])), to = f.en_to || (vs.filter(function (v) { return v[0].toLowerCase() !== fr.toLowerCase(); })[0] || [''])[0]; g += fld('Qayerdan (1-hisob)', sel('en_from', vs, fr)) + fld('Qayerga (2-hisob)', sel('en_to', vs, to)); }
    else g += fld('Birja / joy', sel('en_ex', vs, ex));
    g += fld('Izoh', '<input type="text" maxlength="200"' + bind('en_note') + '>');
    h += '<div class="form-grid">' + g + '</div>';
    var rows = accList().map(function (a) { return '<tr class="rowlink" data-act="entsel" data-v="' + a.id + '"><td style="width:34px"><input type="checkbox"' + (E.sel && E.sel[a.id] ? ' checked' : '') + ' style="pointer-events:none" tabindex="-1"></td><td><b>' + esc(a.owner) + '</b> <span class="muted">· ' + esc(a.name) + '</span></td></tr>'; }).join('');
    h += '<div class="row"><b>Qaysi hisoblarga taqsimlansin?</b><button class="btn ghost small" data-act="entall" data-v="1">Hammasi</button><button class="btn ghost small" data-act="entall" data-v="0">Tozalash</button></div><div class="tw" style="max-height:180px;overflow:auto"><table style="min-width:320px"><tbody>' + rows + '</tbody></table></div>';
    h += '<div class="row"><button class="btn" data-act="entpreview">Ko‘rib chiqish</button><span class="muted mini">Tasdiqlamaguncha hech narsa yozilmaydi. Miqdor hisoblarga ularning qoldig‘iga qarab bo‘linadi.</span></div>';
    if (E.busy) h += '<p class="muted">Tekshirilmoqda…</p>';
    if (E.plan) { h += eTable(E.plan); h += E.plan.ok ? '<div class="row"><button class="btn" data-act="entrun">Tasdiqlash va yozish</button></div>' : '<p class="bad">Xato bor: tuzating va qayta ko‘rib chiqing. Hech narsa yozilmadi.</p>'; }
    if (E.res) h += '<div class="note"><b>Natija:</b> ' + (E.res.ok ? 'yozuv saqlandi.' : 'yozilmadi.') + '</div>' + eTable(E.res);
    return h + '</section>';
  };
})(window.B || window.BARLOS);
