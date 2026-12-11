/* BARLOS 2.22.0: hisobotni saytning o'zida tahrirlash -> ✓ Saqlash (PDF avtomatik) -> parol bilan imzolash (QR -> Google Drive).
   Tahrirlagich to'liq ekranli qatlam; yuqorida faqat ikki ikon: Saqlash (✓) va Bekor qilish (✕). */
(function (B) {
  'use strict';
  var ST = B.ST, esc = B.esc;
  var E = null;          /* ochiq oyna: { id, rec, blocks, dirty, mode: 'edit'|'pdf', ov, busy, ts } */
  var P = {
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', dl: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    sign: '<path d="M4 20h16"/><path d="M5 16l2-.5L17 5.5a1.6 1.6 0 0 0-2.3-2.3L4.7 13.2z"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    drive: '<path d="M8 3h8l6 10-4 7H6l-4-7z"/><path d="M8 3l6 10M16 3L10 13M2 13h12"/>', ref: '<path d="M20 5v5h-5M4 19v-5h5"/><path d="M19 10a7 7 0 0 0-12-3L4 10M5 14a7 7 0 0 0 12 3l3-3"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>', pdf: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 17v-4h1.5a1.2 1.2 0 0 1 0 2.4H9"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    gdoc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 11h6M9 14h6M9 17h4"/>', up: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', unlink: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1M4 4l16 16"/>'
  };
  var ri = function (k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (P[k] || '') + '</svg>'; };
  B.ri = ri;
  /* ikonli tugma: sarlavha (title) ustiga olib borilganda ko'rinadi */
  B.rib = function (k, tip, attrs, cls) { return '<button type="button" class="ib ' + (cls || '') + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '" ' + (attrs || '') + '>' + ri(k) + '</button>'; };
  B.ria = function (k, tip, href, dl) { return '<a class="ib" title="' + esc(tip) + '" aria-label="' + esc(tip) + '" href="' + esc(href) + '" target="_blank" rel="noopener"' + (dl ? ' download' : '') + '>' + ri(k) + '</a>'; };
  /* 3 bosqich: Tayyor -> Saqlangan (PDF) -> Imzolangan (Drive'da) */
  B.repSteps = function (r) {
    var signed = r.status === 'Imzolangan', saved = signed || !!r.pdfAt, cur = signed ? -1 : (saved ? 2 : 1);
    var S = [['doc', 'Tayyorlandi'], ['pdf', 'Tahrirlandi, PDF tayyor'], ['sign', 'Imzolandi'], ['drive', 'Google Drive’da']], D = [true, saved, signed, signed && !!r.drive];
    return '<span class="stp">' + S.map(function (s, i) { return (i ? '<span class="sl' + (D[i] ? ' d' : '') + '"></span>' : '') + '<span class="si' + (D[i] ? ' d' : (i === cur ? ' c' : '')) + '" title="' + esc(s[1] + (D[i] ? ' ✓' : '')) + '">' + ri(s[0]) + '</span>'; }).join('') + '</span>';
  };
  function inp(attrs, v) { return '<input type="text" ' + attrs + ' value="' + esc(v == null ? '' : v) + '">'; }

  function blockHtml(b, i) {
    var h = '<div class="re-b" data-i="' + i + '"><div class="re-h"><span>' + ({ header: 'Sarlavha', h2: 'Bo‘lim sarlavhasi', note: 'Izoh', table: 'Jadval', kv: 'Ko‘rsatkichlar', sign: 'Imzo qatori' }[b.t] || b.t) + '</span><span>' +
      (b.t !== 'header' ? '<button class="btn small ghost" data-re="addnote" data-i="' + i + '" title="Shu blokdan keyin izoh qo‘shish">+ izoh</button><button class="re-x" data-re="delb" data-i="' + i + '" title="Blokni o‘chirish">×</button>' : '') + '</span></div>';
    if (b.t === 'header') h += inp('data-f="title" data-i="' + i + '"', b.title) + '<div style="height:6px"></div>' + inp('data-f="sub" data-i="' + i + '"', b.sub);
    else if (b.t === 'h2') h += inp('data-f="text" data-i="' + i + '"', b.text);
    else if (b.t === 'note') h += '<textarea data-f="text" data-i="' + i + '">' + esc(b.text) + '</textarea>';
    else if (b.t === 'kv') h += b.pairs.map(function (p, k) { return '<div class="re-kv">' + inp('data-f="pk" data-i="' + i + '" data-k="' + k + '"', p[0]) + inp('data-f="pv" data-i="' + i + '" data-k="' + k + '"', p[1]) + '<button class="re-x" data-re="delp" data-i="' + i + '" data-k="' + k + '">×</button></div>'; }).join('');
    else if (b.t === 'sign') h += b.who.map(function (w, k) { return '<div style="margin-bottom:4px">' + inp('data-f="who" data-i="' + i + '" data-k="' + k + '"', w) + '</div>'; }).join('');
    else if (b.t === 'table') {
      h += '<div class="re-tw"><table><thead><tr>' + b.cols.map(function (c, k) { return '<th>' + inp('data-f="hc" data-i="' + i + '" data-k="' + k + '"', c.h) + '</th>'; }).join('') + '<th></th></tr></thead><tbody>' +
        b.rows.map(function (r, j) { var cells = Array.isArray(r) ? r : r.cells; return '<tr' + (!Array.isArray(r) && r.shade ? ' class="re-s"' : '') + '>' + cells.map(function (c, k) { return '<td>' + inp('data-f="c" data-i="' + i + '" data-j="' + j + '" data-k="' + k + '"', c) + '</td>'; }).join('') + '<td><button class="re-x" data-re="delr" data-i="' + i + '" data-j="' + j + '" title="Qatorni o‘chirish">×</button></td></tr>'; }).join('') +
        '</tbody></table></div><div style="margin-top:6px"><button class="btn small ghost" data-re="addr" data-i="' + i + '">+ qator qo‘shish</button></div>';
    }
    return h + '</div>';
  }


  function msg(m) { B.toast(m); }
  function ov() { var o = document.createElement('div'); o.id = 'repEd'; document.body.appendChild(o); document.body.style.overflow = 'hidden'; o.addEventListener('click', onClick); o.addEventListener('input', onInput); return o; }
  function spin(t) { return '<div class="re-spin"><i></i><span>' + esc(t) + '</span></div>'; }
  function keep() { var b = E.ov.querySelector('.re-body'); return b ? b.scrollTop : 0; }
  function ibtn(k, tip, a, cls, dis) { return '<button type="button" class="ib ' + (cls || '') + '" data-re="' + a + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '"' + (dis ? ' disabled' : '') + '>' + ri(k) + '</button>'; }

  /* ---- bitta birlashgan oyna: chapda tahrirlagich, o'ngda PDF ko'rinishi, pastda imzo paneli ---- */
  function isEd() { return E.rec.status === 'Qoralama' && B.isAdmin(); }
  function build() {
    var r = E.rec, ed = isEd(), gd = !!r.gdoc, split = ed && !gd, busy = !!E.busy;
    var tools = '';
    if (ed) tools += (gd ? '' : ibtn('check', 'Saqlash (PDF yangilanadi)', 'save', 'ok', busy)) + ibtn('gdoc', gd ? 'Google Docs’ni ochish' : 'Google Docs’da tahrirlash', 'gdoc', gd ? 'pri' : '', busy);
    if (B.isAdmin()) tools += ibtn('trash', r.status === 'Qoralama' ? 'Hisobotni o‘chirish' : 'Hisobotni o‘chirish (Drive’dagi nusxasi ham o‘chadi)', 'del', 'bad', busy);
    tools += B.ria('dl', 'PDF ni yuklab olish', '/api/reports/' + r.id + '/pdf?dl=1', true) + ibtn('x', 'Yopish', 'close', '', false);
    E.ov.innerHTML = '<div class="re-top"><h2>' + esc(r.title) + (r.status === 'Qoralama' ? ' <span class="pill p-y">qoralama</span>' : ' <span class="pill p-g">imzolangan</span>') + '</h2>' + tools + '</div>' +
      (split ? '<div class="re-tabs"><button data-re="tab" data-v="edit" class="' + (E.tab === 'edit' ? 'on' : '') + '">Tahrirlash</button><button data-re="tab" data-v="pdf" class="' + (E.tab === 'pdf' ? 'on' : '') + '">PDF ko‘rinishi</button></div>' : '') +
      '<div class="re-main"><div class="re-split' + (split ? ' two' : '') + '" data-tab="' + E.tab + '">' + (split ? '<div class="re-pane re-pe"><div class="re-body"></div></div>' : '') + '<div class="re-pane re-pp"></div></div>' + (E.busy ? spin(E.busy) : '') + '</div>' + (ed ? '<div class="re-sign"></div>' : '');
    if (split) drawEdit(0); drawPdf(); if (ed) drawSign();
  }
  function drawEdit(sc) { var b = E.ov.querySelector('.re-pe .re-body'); if (!b) return; b.innerHTML = E.blocks.map(blockHtml).join(''); if (sc) b.scrollTop = sc; }
  function drawPdf() {
    var r = E.rec, p = E.ov.querySelector('.re-pp'); if (!p) return; var h = '';
    if (r.gdoc) h += '<div class="re-gd"><b>Google Docs’da tahrirlanmoqda.</b> <a href="' + esc(r.gdoc.link) + '" target="_blank" rel="noopener">Docs’ni ochish ↗</a><span class="sub"> Tahrirlab bo‘lgach <b>PDF’ni yangilash</b> ni bosing. Imzolaganingizda Docs avtomatik PDF’ga olinadi va Docs fayli o‘chiriladi — Drive’da faqat PDF qoladi.</span> ' + ibtn('ref', 'Docs’dan PDF’ni yangilash', 'gpull', 'pri', !!E.busy) + ibtn('unlink', 'Docs bilan tahrirlashni bekor qilish (Docs o‘chadi)', 'gdrop', 'bad', !!E.busy) + '</div>';
    if (r.pdfAt || r.status !== 'Qoralama') h += '<div class="re-fr"><iframe src="/api/reports/' + esc(E.id) + '/pdf?ts=' + E.ts + '" title="PDF"></iframe></div>';
    else h += '<div class="re-empty">PDF hali tayyor emas.<br>Chapda tahrirlab ✓ <b>Saqlash</b> ni bosing — PDF shu yerda ko‘rinadi.</div>';
    p.innerHTML = h;
  }
  function drawSign() {
    var s = E.ov.querySelector('.re-sign'); if (!s) return; var r = E.rec, gOk = !GS || GS.on, can = !!r.pdfAt && !E.dirty && !E.busy;
    s.innerHTML = '<span class="sub">' + (E.dirty ? '<b>Saqlanmagan o‘zgarishlar bor</b> — avval ✓ Saqlash ni bosing. ' : '') + 'Imzolasangiz har betga QR kod va elektron imzo qo‘yiladi, PDF Google Drive’ga saqlanadi va mijozga ko‘rinadi. Tasdiqlash uchun parolingizni kiriting.' + (gOk ? '' : ' <b>Google Drive ulanmagan.</b> <label style="white-space:nowrap"><input type="checkbox" id="reNoDrive"> Drive’siz imzolash</label>') + '</span><input type="password" id="reSignPw" placeholder="Parolingiz" autocomplete="current-password"><button class="ib pri" data-re="sign" title="Imzolash" aria-label="Imzolash"' + (can ? '' : ' disabled') + '>' + ri('sign') + '</button>';
    var pw = s.querySelector('#reSignPw'); if (pw) pw.addEventListener('keydown', function (e) { if (e.key === 'Enter') sign(); });
  }
  function busy(t) { E.busy = t; var m = E.ov.querySelector('.re-main'); if (m) { var o = m.querySelector('.re-spin'); if (o) o.remove(); if (t) m.insertAdjacentHTML('beforeend', spin(t)); } E.ov.querySelectorAll('.re-top .ib, .re-sign .ib, .re-gd .ib').forEach(function (b) { b.disabled = !!t || (b.getAttribute('data-re') === 'sign' && !E.rec.pdfAt); }); }
  function startEdit(id) {
    return Promise.all([B.api('GET', '/api/reports'), B.api('GET', '/api/reports/' + id + '/doc').catch(function () { return null; })]).then(function (a) {
      var rec = (a[0].list || []).filter(function (x) { return x.id === id; })[0]; if (!rec) throw new Error('Hujjat topilmadi.');
      E = { id: id, rec: rec, blocks: a[1] ? a[1].blocks : [], dirty: false, busy: '', mode: a[1] && rec.status === 'Qoralama' ? 'edit' : 'view', tab: rec.pdfAt ? 'pdf' : 'edit', ov: ov(), ts: Date.now() }; build(); if (E.mode === 'edit' && !rec.pdfAt && !rec.gdoc) save();
    }).catch(function (x) { msg(x.message); });
  }
  function onInput(e) {
    var t = e.target, f = t.getAttribute && t.getAttribute('data-f'); if (!f || !E || E.mode !== 'edit') return;
    var i = +t.getAttribute('data-i'), k = +t.getAttribute('data-k'), j = +t.getAttribute('data-j'), b = E.blocks[i], v = t.value; if (!b) return;
    if (f === 'title' || f === 'sub' || f === 'text') b[f] = v; else if (f === 'pk') b.pairs[k][0] = v; else if (f === 'pv') b.pairs[k][1] = v; else if (f === 'who') b.who[k] = v; else if (f === 'hc') b.cols[k].h = v;
    else if (f === 'c') { var r = b.rows[j]; (Array.isArray(r) ? r : r.cells)[k] = v; }
    if (!E.dirty) { E.dirty = true; drawSign(); }
  }
  function save() {
    if (E.busy || E.rec.gdoc) return; busy('Saqlanmoqda, PDF tayyorlanmoqda…');
    return B.api('PUT', '/api/reports/' + E.id + '/doc', { blocks: E.blocks }).then(function (r) { E.rec = r.rec; E.dirty = false; E.ts = Date.now(); E.tab = 'pdf'; ST.reps = undefined; busy(''); drawPdf(); drawSign(); syncTab(); msg('Saqlandi — PDF tayyor'); })
      .catch(function (x) { busy(''); msg(x.message); });
  }
  function syncTab() { var s = E.ov.querySelector('.re-split'); if (s) s.setAttribute('data-tab', E.tab); E.ov.querySelectorAll('.re-tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === E.tab); }); }
  function gdoc() {
    if (E.busy) return; if (E.rec.gdoc) { window.open(E.rec.gdoc.link, '_blank', 'noopener'); return; }
    if (GS && !GS.on) { msg('Google ulanmagan. Hisobotlar sahifasida Google’ni ulang.'); return; }
    var go = function () { busy('Google Docs hujjati yaratilmoqda…'); return B.api('POST', '/api/reports/' + E.id + '/gdoc', {}).then(function (r) { E.rec = r.rec; busy(''); build(); window.open(r.rec.gdoc.link, '_blank', 'noopener'); msg('Google Docs ochildi. Tahrirlab bo‘lgach «PDF’ni yangilash» ni bosing.'); }).catch(function (x) { busy(''); msg(x.message); }); };
    if (E.dirty) { busy('Saqlanmoqda…'); return B.api('PUT', '/api/reports/' + E.id + '/doc', { blocks: E.blocks }).then(function (r) { E.rec = r.rec; E.dirty = false; busy(''); return go(); }).catch(function (x) { busy(''); msg(x.message); }); }
    return go();
  }
  function gpull() {
    if (E.busy) return; busy('Google Docs’dan PDF olinmoqda…');
    return B.api('POST', '/api/reports/' + E.id + '/gdoc/pull', {}).then(function (r) { E.rec = r.rec; E.ts = Date.now(); ST.reps = undefined; busy(''); drawPdf(); drawSign(); msg('PDF yangilandi'); }).catch(function (x) { busy(''); msg(x.message); });
  }
  function gdrop() {
    if (E.busy || !confirm('Google Docs bilan tahrirlash bekor qilinsinmi? Docs fayli o‘chadi, oxirgi PDF saqlanadi.')) return; busy('Docs o‘chirilmoqda…');
    return B.api('DELETE', '/api/reports/' + E.id + '/gdoc').then(function (r) { E.rec = r.rec; busy(''); build(); msg('Docs bekor qilindi'); }).catch(function (x) { busy(''); msg(x.message); });
  }
  function sign() {
    var pw = E.ov.querySelector('#reSignPw'); if (!pw || !pw.value) { msg('Parolingizni kiriting.'); return; } if (E.busy || E.dirty || !E.rec.pdfAt) return;
    var nd = E.ov.querySelector('#reNoDrive'), noDrive = !!(nd && nd.checked), pv = pw.value;
    busy(noDrive ? 'Imzolanmoqda…' : 'Imzolanmoqda va Google Drive’ga saqlanmoqda…');
    return B.api('POST', '/api/reports/' + E.id + '/sign', { password: pv, noDrive: noDrive }).then(function (r) { E.rec = r.rec; E.ts = Date.now(); ST.reps = undefined; E.busy = ''; msg(r.rec.drive ? 'Hujjat imzolandi — Google Drive’ga saqlandi' : 'Hujjat imzolandi'); build(); B.rerender(); })
      .catch(function (x) { busy(''); msg(x.message); var n = E.ov.querySelector('#reSignPw'); if (n) n.value = pv; });
  }
  function del() {
    var r = E.rec, signed = r.status !== 'Qoralama';
    if (!confirm(signed ? 'Imzolangan hisobot o‘chirilsinmi?\n\nMijoz ham ko‘ra olmaydi, Google Drive’dagi PDF nusxasi ham o‘chiriladi. Bu amalni qaytarib bo‘lmaydi.' : 'Bu qoralama o‘chirilsinmi?')) return;
    var id = E.id; return B.run(B.api('DELETE', '/api/reports/' + id), 'Hisobot o‘chirildi').then(function () { closeAll(); });
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-re]') : null; if (!t || !E) return; var a = t.getAttribute('data-re'), i = +t.getAttribute('data-i'), j = +t.getAttribute('data-j'), k = +t.getAttribute('data-k'), sc = keep();
    if (a === 'save') save(); else if (a === 'sign') sign(); else if (a === 'close') closeAll(); else if (a === 'del') del(); else if (a === 'gdoc') gdoc(); else if (a === 'gpull') gpull(); else if (a === 'gdrop') gdrop();
    else if (a === 'tab') { E.tab = t.getAttribute('data-v'); syncTab(); }
    else if (a === 'delb') { if (confirm('Bu blok o‘chirilsinmi?')) { E.blocks.splice(i, 1); E.dirty = true; drawEdit(sc); drawSign(); } }
    else if (a === 'addnote') { E.blocks.splice(i + 1, 0, { t: 'note', text: 'Izoh…' }); E.dirty = true; drawEdit(sc); drawSign(); }
    else if (a === 'delr') { E.blocks[i].rows.splice(j, 1); E.dirty = true; drawEdit(sc); drawSign(); }
    else if (a === 'addr') { var b = E.blocks[i]; b.rows.push(b.cols.map(function () { return ''; })); E.dirty = true; drawEdit(sc); drawSign(); }
    else if (a === 'delp') { E.blocks[i].pairs.splice(k, 1); E.dirty = true; drawEdit(sc); drawSign(); }
  }
  function closeAll(quiet) {
    if (E && E.dirty && !quiet && !confirm('Saqlanmagan o‘zgarishlar yo‘qoladi. Yopilsinmi?')) return;
    var o = document.getElementById('repEd'); if (o && o.parentNode) o.parentNode.removeChild(o); E = null; document.body.style.overflow = ''; if (!quiet) { ST.reps = undefined; B.rerender(); }
  }

  /* PDF faylni xom ko'rinishda yuklash (tasdiqlovchi hujjatlar uchun) */
  B.upPdf = function (url, file) {
    if (!file) return Promise.resolve();
    if (file.size > 12 * 1024 * 1024) return Promise.reject(new Error('Fayl 12 MB dan oshmasin.'));
    return fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/pdf', 'x-filename': encodeURIComponent(file.name) }, body: file }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || ('Xato ' + r.status)); return j; }); });
  };
  /* tanlangan fayl uchun yashirin input orqali tanlash oynasi */
  B.pickPdf = function (cb) { var i = document.createElement('input'); i.type = 'file'; i.accept = 'application/pdf,.pdf'; i.onchange = function () { if (i.files && i.files[0]) cb(i.files[0]); }; i.click(); };
  B.repEditOpen = startEdit;
  B.repViewOpen = startEdit;

  /* ---- Google Drive kartasi: kalitlarni saytning o'zida kiritish, aniq qadamlar ---- */
  var GS = null, loading = false, wiz = false;
  function load(force) {
    if (loading) return; loading = true;
    B.api('GET', '/api/google/status').then(function (g) { GS = g; loading = false; if (force !== 'quiet') B.rerender(); }).catch(function () { GS = { on: false, configured: false, err: true }; loading = false; B.rerender(); });
  }
  B.googleCard = function () {
    if (!GS) { load(); return ''; }
    var h = '<section class="card"><div class="rint"><span class="ri"><span class="si">' + ri('drive') + '</span><span><span class="dot' + (GS.on ? ' on' : '') + '"></span> Google Drive' + (GS.on ? (GS.email ? ' · ' + esc(GS.email) : '') + (GS.mock ? ' (sinov)' : '') : ' ulanmagan') + '</span>';
    if (GS.on && !GS.mock) h += ' <button class="ib" data-act="gdisc" title="Google’ni uzish" aria-label="Google’ni uzish">' + ri('unlink') + '</button>';
    else if (!GS.on && GS.configured) h += ' <a class="ib pri" href="/api/google/connect" title="Google’ni ulash" aria-label="Google’ni ulash">' + ri('link') + '</a>';
    if (!GS.mock) h += ' <button class="ib" data-act="gwiz" title="Google kalitlari va yo‘riqnoma" aria-label="Google kalitlari va yo‘riqnoma">' + ri('edit') + '</button>';
    h += '</span></div>';
    if (wiz || (!GS.on && !GS.configured && !GS.mock)) h += wizard();
    return h + '</section>';
  };
  function copy(t) { return '<code class="cp" data-act="gcopy" data-v="' + esc(t) + '" title="Nusxalash uchun bosing" style="cursor:pointer">' + esc(t) + '</code>'; }
  function wizard() {
    var o = GS.origin || location.origin, https = /^https:|^http:\/\/localhost/.test(o);
    return '<div class="stack" style="margin-top:12px;font-size:13px"><b>Google Drive’ni ulash (bir marta, 5–10 daqiqa)</b><ol style="margin:0;padding-left:20px;line-height:1.7">' +
      '<li><a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noopener">console.cloud.google.com</a> → o‘z Google hisobingiz bilan kiring → yangi loyiha (nomi: BARLOS).</li>' +
      '<li><a href="https://console.cloud.google.com/apis/library/drive.googleapis.com" target="_blank" rel="noopener">Google Drive API</a> sahifasida <b>Enable</b> bosing.</li>' +
      '<li><a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noopener">OAuth consent screen</a> (Google Auth platform): ilova nomi BARLOS, Audience = <b>External</b>, o‘z Gmail’ingizni <b>Test users</b> ga qo‘shing. Keyin <b>Publish app</b> (In production) ni bosing — bosmasangiz ulanish 7 kundan keyin uzilib qoladi.</li>' +
      '<li><a href="https://console.cloud.google.com/auth/clients" target="_blank" rel="noopener">Clients</a> → Create client → <b>Web application</b>. «Authorized redirect URIs» ga aynan shuni yozing (nusxalash uchun bosing):<br>' + copy(GS.redirect || '') + (https ? '' : '<br><span class="bad">Diqqat: Google faqat https yoki localhost manzilni qabul qiladi. Haqiqiy domen uchun .env da PUBLIC_URL=https://domen.uz yozing.</span>') + '</li>' +
      '<li>Chiqqan <b>Client ID</b> va <b>Client secret</b> ni shu yerga kiriting va saqlang, so‘ng ulash (zanjir) ikonini bosing.</li></ol>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap"><input type="text" id="gCid" placeholder="Client ID (…apps.googleusercontent.com)" value="' + esc(GS.cid || '') + '" style="flex:2;min-width:240px"><input type="password" id="gSec" placeholder="Client secret" style="flex:1;min-width:180px" autocomplete="off"><button class="ib ok" data-act="gcred" title="Saqlash" aria-label="Saqlash">' + ri('check') + '</button>' + (GS.configured ? '<a class="ib pri" href="/api/google/connect" title="Google’ni ulash" aria-label="Google’ni ulash">' + ri('link') + '</a>' : '') + '</div>' +
      (GS.src === 'env' ? '<span class="muted mini">Hozir kalitlar serverdagi .env dan olinyapti.</span>' : '') + '</div>';
  }
  B.acts.gwiz = function () { wiz = !wiz; };
  B.acts.gcopy = function (el) { var t = el.getAttribute('data-v'); try { navigator.clipboard.writeText(t); msg('Nusxalandi'); } catch (e) { msg(t); } return false; };
  B.acts.gcred = function () {
    var c = document.getElementById('gCid'), s = document.getElementById('gSec'); if (!c || !s) return false;
    return B.run(B.api('POST', '/api/google/cred', { cid: c.value, secret: s.value }), 'Saqlandi — endi ulash ikonini bosing').then(function () { GS = null; B.rerender(); });
  };
  B.acts.gdisc = function () { if (!confirm('Google ulanishi uzilsinmi? Drive’dagi fayllar o‘chmaydi.')) return; return B.run(B.api('POST', '/api/google/disconnect', {}), 'Google uzildi').then(function () { GS = null; B.rerender(); }); };
  (function () {
    var m = /google=(ok|bekor|xato)(?:&m=([^&]*))?/.exec(location.hash); if (!m) return; var why = m[2] ? decodeURIComponent(m[2]) : '';
    setTimeout(function () { msg(m[1] === 'ok' ? 'Google hisobingiz ulandi' : m[1] === 'bekor' ? 'Google ulanishi bekor qilindi' + (why ? ': ' + why : '') : 'Google ulanmadi: ' + why); }, 1500);
    if (history.replaceState) history.replaceState(null, '', location.pathname + '#/hujjat');
  })();
  B.acts.repedit = function (el) { return startEdit(el.getAttribute('data-v')); };
  B.acts.repview = function (el) { return B.repViewOpen(el.getAttribute('data-v')); };
  B.acts.repdel = function (el) {
    var signed = !!el.getAttribute('data-s');
    if (!confirm(signed ? 'Imzolangan hisobot o‘chirilsinmi?\n\nMijoz ham ko‘ra olmaydi, Google Drive’dagi PDF nusxasi ham o‘chiriladi. Bu amalni qaytarib bo‘lmaydi.' : 'Bu qoralama o‘chirilsinmi?')) return false;
    return B.run(B.api('DELETE', '/api/reports/' + el.getAttribute('data-v')), 'Hisobot o‘chirildi').then(function () { ST.reps = undefined; B.rerender(); });
  };
  B.acts.repregen = function (el) {
    var b = { kind: el.getAttribute('data-k'), ref: el.getAttribute('data-r'), acc: el.getAttribute('data-a') || undefined };
    return B.run(B.api('POST', '/api/reports/generate', b), 'Yangi qoralama tayyorlandi').then(function () { ST.reps = undefined; B.rerender(); });
  };
})(window.B);
