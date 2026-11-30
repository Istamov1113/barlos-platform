/* BARLOS 2.19.0: hisobotni saytning o'zida tahrirlash (admin) -> saqlash -> avtomatik PDF -> imzolash (QR kod har betda).
   Tahrir oynasi alohida qatlam sifatida ochiladi, shuning uchun sahifa o'zi yangilanib ketsa ham yozgan matn yo'qolmaydi. */
(function (B) {
  'use strict';
  var ST = B.ST, esc = B.esc;
  var E = null;          /* ochiq tahrir: { id, rec, meta, blocks, dirty, busy, tab, ts, ov } */

  var CSS = '#repEd{position:fixed;inset:0;z-index:200;background:var(--bg);color:var(--ink);display:flex;flex-direction:column}' +
    '#repEd .re-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 14px;border-bottom:1px solid var(--line);background:var(--surface)}' +
    '#repEd .re-top h2{margin:0;font-size:16px;flex:1;min-width:160px}#repEd .re-body{flex:1;overflow:auto;padding:14px;max-width:1100px;width:100%;margin:0 auto;box-sizing:border-box}' +
    '#repEd .re-b{border:1px solid var(--line);border-radius:10px;padding:10px;margin-bottom:10px;background:var(--surface)}#repEd .re-h{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;font-size:12px;color:var(--muted)}' +
    '#repEd input[type=text],#repEd textarea{width:100%;box-sizing:border-box}#repEd textarea{min-height:60px;resize:vertical}' +
    '#repEd .re-tw{overflow:auto;max-height:520px}#repEd table{border-collapse:collapse;font-size:12px}#repEd th,#repEd td{padding:2px;border:1px solid var(--line);vertical-align:top}' +
    '#repEd td input,#repEd th input{min-width:70px;padding:4px 6px;font-size:12px;border:0;background:transparent;color:inherit}#repEd tr.re-s td{background:var(--accent-soft)}#repEd th{background:var(--surface2)}' +
    '#repEd .re-kv{display:grid;grid-template-columns:1fr 1fr auto;gap:6px;margin-bottom:4px}#repEd iframe{width:100%;height:100%;border:0;background:#fff;min-height:70vh}' +
    '#repEd .re-sign{border:1px solid var(--accent);border-radius:10px;padding:12px;margin-top:12px;background:var(--accent-soft)}#repEd .re-x{border:0;background:none;color:var(--bad);cursor:pointer;font-size:16px;padding:0 6px}';

  function css() { if (!document.getElementById('repEdCss')) { var s = document.createElement('style'); s.id = 'repEdCss'; s.textContent = CSS; document.head.appendChild(s); } }
  function msg(m) { B.toast(m); }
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

  function top() {
    var r = E.rec, st = r.status === 'Qoralama';
    return '<div class="re-top"><h2>' + esc(r.title) + ' <span class="pill p-w">' + (st ? 'Qoralama' : 'Imzolangan') + '</span></h2>' +
      '<div class="seg"><button data-re="tab" data-v="edit" aria-pressed="' + (E.tab === 'edit') + '">Tahrirlash</button><button data-re="tab" data-v="pdf" aria-pressed="' + (E.tab === 'pdf') + '">PDF ko‘rinishi</button></div>' +
      (E.tab === 'edit' ? '<button class="btn" data-re="save"' + (E.busy ? ' disabled' : '') + '>Saqlash va PDF qilish</button>' : '') +
      '<button class="btn ghost" data-re="close">Yopish</button></div>';
  }
  function signPanel() {
    return '<div class="re-sign"><b>Imzolash</b><p class="sub" style="margin:4px 0 8px">Imzolasangiz, hujjatning har bir betiga QR kod va elektron imzo muhri qo‘yiladi, hujjat qulflanadi (keyin o‘zgartirib bo‘lmaydi) va mijozga ko‘rinadi. Tasdiqlash uchun o‘z parolingizni kiriting.</p>' +
      '<div class="row"><input type="password" id="reSignPw" placeholder="Parolingiz" autocomplete="current-password" style="max-width:260px"><button class="btn" data-re="sign"' + (E.busy ? ' disabled' : '') + '>Imzolash</button></div></div>';
  }
  function draw() {
    if (!E) return; var ov = E.ov, body = ov.querySelector('.re-body'), sc = body ? body.scrollTop : 0, pw = ov.querySelector('#reSignPw'), pwv = pw ? pw.value : '';
    var h = top() + '<div class="re-body">';
    if (E.tab === 'edit' && E.rec.gdoc) h += '<div class="re-sign"><b>Hujjat Google Docs’da tahrirlanmoqda</b><p class="sub" style="margin:4px 0 8px">Google Docs’da matn va jadvallarni tuzating (Google avtomatik saqlaydi). Tugatgach shu yerga qaytib «Saqlash va PDF qilish» ni bosing — PDF avtomatik olinadi va imzolash qismi chiqadi.</p><a class="btn" href="' + esc(E.rec.gdoc) + '" target="_blank" rel="noopener">Google Docs’ni ochish</a></div>';
    else if (E.tab === 'edit') h += (E.google && E.google.on ? '<div class="re-sign" style="margin:0 0 12px"><b>Google Docs’da tahrirlash</b><p class="sub" style="margin:4px 0 8px">Google Docs’ga o‘tib tahrirlashni xohlasangiz, hujjat sizning Google Drive’ingizda ochiladi. Shundan keyin sayt ichida tahrirlash yopiladi.</p><button class="btn" data-re="gopen"' + (E.busy ? ' disabled' : '') + '>Google Docs’da ochish</button></div>' : '') + '<p class="sub" style="margin-top:0">Matn va jadval katakchalarini to‘g‘ridan-to‘g‘ri tuzating. Tugatgach «Saqlash va PDF qilish» ni bosing — PDF avtomatik yangilanadi va imzolash qismi chiqadi.</p>' + E.blocks.map(blockHtml).join('');
    else h += '<div style="height:70vh"><iframe src="/api/reports/' + esc(E.id) + '/pdf?ts=' + E.ts + '" title="PDF"></iframe></div><p class="muted" style="font-size:12px"><a href="/api/reports/' + esc(E.id) + '/pdf?dl=1" download>PDF ni yuklab olish</a> · <a href="/api/reports/' + esc(E.id) + '/pdf" target="_blank" rel="noopener">Yangi oynada ochish</a></p>' + (E.rec.status === 'Qoralama' ? (E.dirty ? '<p class="bad">O‘zgarishlar saqlanmagan. Avval «Tahrirlash» bo‘limida saqlang.</p>' : signPanel()) : '<p class="ok">Hujjat imzolangan: ' + esc(E.rec.signedBy || '') + '.' + (E.rec.drive ? ' PDF Google Drive’ga saqlandi: <a href="' + esc(E.rec.drive) + '" target="_blank" rel="noopener">Drive’da ochish</a>' : '') + '</p>');
    ov.innerHTML = h + '</div>'; var nb = ov.querySelector('.re-body'); if (nb) nb.scrollTop = sc; var np = ov.querySelector('#reSignPw'); if (np && pwv) np.value = pwv;
  }

  function onInput(e) {
    var t = e.target, f = t.getAttribute && t.getAttribute('data-f'); if (!f || !E) return;
    var i = +t.getAttribute('data-i'), k = +t.getAttribute('data-k'), j = +t.getAttribute('data-j'), b = E.blocks[i], v = t.value; if (!b) return;
    if (f === 'title' || f === 'sub' || f === 'text') b[f] = v; else if (f === 'pk') b.pairs[k][0] = v; else if (f === 'pv') b.pairs[k][1] = v; else if (f === 'who') b.who[k] = v; else if (f === 'hc') b.cols[k].h = v;
    else if (f === 'c') { var r = b.rows[j]; (Array.isArray(r) ? r : r.cells)[k] = v; }
    E.dirty = true;
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-re]') : null; if (!t || !E) return; var a = t.getAttribute('data-re'), i = +t.getAttribute('data-i'), j = +t.getAttribute('data-j'), k = +t.getAttribute('data-k');
    if (a === 'close') { if (E.dirty && !confirm('Saqlanmagan o‘zgarishlar bor. Baribir yopilsinmi?')) return; close(); }
    else if (a === 'tab') { E.tab = t.getAttribute('data-v'); draw(); }
    else if (a === 'delb') { if (confirm('Bu blok o‘chirilsinmi?')) { E.blocks.splice(i, 1); E.dirty = true; draw(); } }
    else if (a === 'addnote') { E.blocks.splice(i + 1, 0, { t: 'note', text: 'Izoh…' }); E.dirty = true; draw(); }
    else if (a === 'delr') { E.blocks[i].rows.splice(j, 1); E.dirty = true; draw(); }
    else if (a === 'addr') { var b = E.blocks[i]; b.rows.push(b.cols.map(function () { return ''; })); E.dirty = true; draw(); }
    else if (a === 'delp') { E.blocks[i].pairs.splice(k, 1); E.dirty = true; draw(); }
    else if (a === 'save') save(); else if (a === 'sign') sign(); else if (a === 'gopen') gopen();
  }
  function gopen() {
    if (E.busy) return; if (E.dirty && !confirm('Sayt ichidagi saqlanmagan o‘zgarishlar Google hujjatiga o‘tmaydi. Davom etilsinmi?')) return;
    var w = window.open('', '_blank'); E.busy = true; draw();
    return B.api('POST', '/api/reports/' + E.id + '/gdoc', {}).then(function (r) { E.rec = r.rec; E.busy = false; E.dirty = false; if (w) w.location.href = r.rec.gdoc; draw(); }).catch(function (x) { if (w) w.close(); E.busy = false; msg(x.message); draw(); });
  }
  function save() {
    if (E.busy) return; E.busy = true; draw();
    return B.api(E.rec.gdoc ? 'POST' : 'PUT', '/api/reports/' + E.id + (E.rec.gdoc ? '/gdoc/pdf' : '/doc'), E.rec.gdoc ? {} : { blocks: E.blocks }).then(function (r) { E.rec = r.rec; E.dirty = false; E.ts = Date.now(); E.tab = 'pdf'; E.busy = false; msg('Saqlandi, PDF yangilandi'); draw(); })
      .catch(function (x) { E.busy = false; msg(x.message); draw(); });
  }
  function sign() {
    var pw = E.ov.querySelector('#reSignPw'); if (!pw || !pw.value) { msg('Parolingizni kiriting.'); return; }
    if (E.busy) return; E.busy = true;
    return B.api('POST', '/api/reports/' + E.id + '/sign', { password: pw.value }).then(function (r) { E.rec = r.rec; E.busy = false; E.ts = Date.now(); msg('Hujjat imzolandi — mijozga ko‘rinadi'); ST.reps = undefined; draw(); B.rerender(); })
      .catch(function (x) { E.busy = false; msg(x.message); draw(); });
  }
  function close() { if (E && E.ov && E.ov.parentNode) E.ov.parentNode.removeChild(E.ov); E = null; document.body.style.overflow = ''; ST.reps = undefined; B.rerender(); }

  B.repEditOpen = function (id) {
    css();
    return B.api('GET', '/api/reports/' + id + '/doc').then(function (d) {
      var ov = document.createElement('div'); ov.id = 'repEd'; document.body.appendChild(ov); document.body.style.overflow = 'hidden';
      ov.addEventListener('input', onInput); ov.addEventListener('click', onClick);
      E = { id: id, rec: d.rec, meta: d.meta, blocks: d.blocks, google: d.google, dirty: false, busy: false, tab: d.rec.status === 'Qoralama' ? 'edit' : 'pdf', ts: Date.now(), ov: ov }; draw();
    }).catch(function (x) { msg(x.message); });
  };
  /* Google ulanishi kartasi (Hisobotlar sahifasi, admin) */
  var GS = null, gLoading = false;
  function gLoad() { if (gLoading) return; gLoading = true; B.api('GET', '/api/google/status').then(function (r) { GS = r; gLoading = false; B.rerender(); }).catch(function () { gLoading = false; GS = { on: false, configured: false, err: true }; }); }
  B.googleCard = function () {
    if (!GS) { gLoad(); return ''; }
    var h = '<section class="card stack"><h2>Google Docs va Google Drive</h2>';
    if (GS.on) h += '<p class="sub">Ulangan' + (GS.email ? ': <b>' + esc(GS.email) + '</b>' : '') + '. Hisobotlarni Google Docs’da tahrirlash mumkin; imzolangan PDF Drive’dagi «BARLOS hisobotlar» papkasiga saqlanadi.' + (GS.mock ? ' (sinov rejimi)' : '') + '</p>' + (GS.mock ? '' : '<div class="row"><button class="btn small ghost" data-act="gdisc">Uzish</button></div>');
    else if (GS.configured) h += '<p class="sub">Hisobotlarni Google Docs’da tahrirlash va imzolangan PDFni Google Drive’ga saqlash uchun o‘z Google hisobingizni ulang. BARLOS faqat o‘zi yaratgan fayllarga kira oladi.</p><div class="row"><a class="btn" href="/api/google/connect">Google’ni ulash</a></div>';
    else h += '<p class="sub">Google hali sozlanmagan. Serverdagi <code>.env</code> fayliga <code>GOOGLE_CLIENT_ID</code> va <code>GOOGLE_CLIENT_SECRET</code> yozilishi kerak (QOLLANMA.md → «Google’ni ulash»). Google’dagi «Authorized redirect URI» maydoniga quyidagi manzil yoziladi:<br><code>' + esc(GS.redirect || '') + '</code></p>';
    return h + '</section>';
  };
  B.acts.gdisc = function () { if (!confirm('Google ulanishi uzilsinmi? Drive’dagi fayllar o‘chmaydi.')) return; return B.run(B.api('POST', '/api/google/disconnect', {}), 'Google uzildi').then(function () { GS = null; B.rerender(); }); };
  if (/google=ok/.test(location.hash)) setTimeout(function () { msg('Google hisobingiz ulandi'); }, 1500); else if (/google=bekor/.test(location.hash)) setTimeout(function () { msg('Google ulanishi bekor qilindi'); }, 1500);
  B.acts.repedit = function (el) { return B.repEditOpen(el.getAttribute('data-v')); };
  B.acts.repdel = function (el) {
    if (!confirm('Bu qoralama o‘chirilsinmi?')) return;
    return B.run(B.api('DELETE', '/api/reports/' + el.getAttribute('data-v')), 'Qoralama o‘chirildi').then(function () { ST.reps = undefined; B.rerender(); });
  };
  B.acts.repregen = function (el) {
    var b = { kind: el.getAttribute('data-k'), ref: el.getAttribute('data-r'), acc: el.getAttribute('data-a') || undefined };
    return B.run(B.api('POST', '/api/reports/generate', b), 'Yangi qoralama tayyorlandi — «Tahrirlash va imzolash» ni bosing').then(function () { ST.reps = undefined; B.rerender(); });
  };
})(window.B);
