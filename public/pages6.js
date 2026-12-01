/* BARLOS 2.21.0: hisobotni ONLYOFFICE (Word kabi) da tahrirlash -> Saqlash (PDF avtomatik) -> parol bilan imzolash (QR -> Google Drive).
   Tahrirlagich to'liq ekranli qatlam sifatida ochiladi; yuqorida faqat ikki ikon: Saqlash (✓) va Bekor qilish (✕). */
(function (B) {
  'use strict';
  var ST = B.ST, esc = B.esc;
  var E = null;          /* ochiq oyna: { id, rec, mode: 'edit'|'pdf', ov, busy, ed } */
  var P = {
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', dl: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    sign: '<path d="M4 20h16"/><path d="M5 16l2-.5L17 5.5a1.6 1.6 0 0 0-2.3-2.3L4.7 13.2z"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    drive: '<path d="M8 3h8l6 10-4 7H6l-4-7z"/><path d="M8 3l6 10M16 3L10 13M2 13h12"/>', ref: '<path d="M20 5v5h-5M4 19v-5h5"/><path d="M19 10a7 7 0 0 0-12-3L4 10M5 14a7 7 0 0 0 12 3l3-3"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>', pdf: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 17v-4h1.5a1.2 1.2 0 0 1 0 2.4H9"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', unlink: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1M4 4l16 16"/>'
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
  function msg(m) { B.toast(m); }
  function ov() { var o = document.createElement('div'); o.id = 'repEd'; document.body.appendChild(o); document.body.style.overflow = 'hidden'; o.addEventListener('click', onClick); return o; }
  function spin(t) { return '<div class="re-spin"><i></i><span>' + esc(t) + '</span></div>'; }
  function bar(r, tools) { return '<div class="re-top"><h2>' + esc(r.title) + '</h2>' + tools + '</div>'; }

  /* ---- 1) tahrirlash: ONLYOFFICE ---- */
  function loadScript(src) {
    return new Promise(function (ok, no) { if (window.DocsAPI) return ok(); var s = document.createElement('script'); s.src = src; s.onload = function () { window.DocsAPI ? ok() : no(new Error('ONLYOFFICE tahrirlagichi yuklanmadi.')); }; s.onerror = function () { no(new Error('ONLYOFFICE serveriga ulanib bo‘lmadi. Server manzili va https ni tekshiring.')); }; document.head.appendChild(s); });
  }
  function killEditor() { if (E && E.ed) { try { E.ed.destroyEditor(); } catch (e) { /* allaqachon yopilgan */ } E.ed = null; } }
  function drawEdit() {
    E.ov.innerHTML = bar(E.rec, '<button class="ib ok" data-re="save" title="Saqlash" aria-label="Saqlash"' + (E.busy ? ' disabled' : '') + '>' + ri('check') + '</button><button class="ib bad" data-re="cancel" title="Bekor qilish" aria-label="Bekor qilish"' + (E.busy ? ' disabled' : '') + '>' + ri('x') + '</button>') +
      '<div class="re-main"><div id="ooHost"></div>' + (E.busy ? spin(E.busy) : '') + '</div>';
  }
  function startEdit(id) {
    var li = ((ST.reps && ST.reps.list) || []).filter(function (x) { return x.id === id; })[0], o = ov(); E = { id: id, rec: { title: li ? li.title : id }, mode: 'edit', ov: o, busy: 'Word hujjati ochilmoqda…' }; drawEdit();
    return B.api('POST', '/api/reports/' + id + '/edit', {}).then(function (d) {
      return loadScript(d.api).then(function () {
        if (!E || E.id !== id) return; E.busy = '';
        var cfg = d.config; cfg.events = Object.assign({}, cfg.events, { onAppReady: function () { /* tayyor */ }, onError: function (ev) { msg('ONLYOFFICE xatosi: ' + ((ev && ev.data && (ev.data.errorDescription || ev.data.error)) || '')); } });
        drawEdit(); E.ed = new window.DocsAPI.DocEditor('ooHost', cfg);
      });
    }).catch(function (x) { msg(x.message); closeAll(); });
  }
  function save() {
    if (E.busy) return; E.busy = 'Saqlanmoqda, PDF tayyorlanmoqda…'; var h = E.ov.querySelector('.re-main'); if (h) h.insertAdjacentHTML('beforeend', spin(E.busy)); E.ov.querySelectorAll('.re-top .ib').forEach(function (b) { b.disabled = true; });
    return B.api('POST', '/api/reports/' + E.id + '/save', {}).then(function (r) { killEditor(); E.rec = r.rec; E.busy = ''; E.mode = 'pdf'; msg('Saqlandi — PDF tayyor'); ST.reps = undefined; drawPdf(); })
      .catch(function (x) { E.busy = ''; msg(x.message); var sp = E.ov.querySelector('.re-spin'); if (sp) sp.parentNode.removeChild(sp); E.ov.querySelectorAll('.re-top .ib').forEach(function (b) { b.disabled = false; }); });
  }
  function reopen() { var id = E && E.id; if (!id) return; killEditor(); closeAll(true); startEdit(id); }
  function cancel() { if (E.busy) return; if (!confirm('Saqlanmagan o‘zgarishlar bekor qilinsinmi?')) return; closeAll(); }

  /* ---- 2) PDF ko'rinishi va parol bilan imzolash ---- */
  function drawPdf() {
    var r = E.rec, draft = r.status === 'Qoralama';
    E.ov.innerHTML = bar(r, (draft && B.isAdmin() ? '<button class="ib" data-re="again" title="Qayta tahrirlash" aria-label="Qayta tahrirlash">' + ri('edit') + '</button><button class="ib bad" data-re="del" title="Qoralamani o‘chirish" aria-label="Qoralamani o‘chirish">' + ri('trash') + '</button>' : '') + B.ria('dl', 'PDF ni yuklab olish', '/api/reports/' + r.id + '/pdf?dl=1', true) + '<button class="ib" data-re="close" title="Yopish" aria-label="Yopish">' + ri('x') + '</button>') +
      '<div class="re-main"><div class="re-fr"><iframe src="/api/reports/' + esc(E.id) + '/pdf?ts=' + Date.now() + '" title="PDF"></iframe></div>' + (E.busy ? spin(E.busy) : '') +
      (draft && B.isAdmin() ? '<div class="re-sign"><span class="sub">Imzolasangiz har betga QR kod va elektron imzo qo‘yiladi, PDF Google Drive’ga saqlanadi va mijozga ko‘rinadi. Tasdiqlash uchun parolingizni kiriting.</span><input type="password" id="reSignPw" placeholder="Parolingiz" autocomplete="current-password"><button class="ib pri" data-re="sign" title="Imzolash" aria-label="Imzolash"' + (E.busy ? ' disabled' : '') + '>' + ri('sign') + '</button></div>' : (r.drive ? '<div class="re-sign"><span class="sub">Imzolangan: ' + esc(r.signedBy || '') + '</span>' + B.ria('drive', 'Google Drive’da ochish', r.drive) + '</div>' : '')) + '</div>';
    var pw = E.ov.querySelector('#reSignPw'); if (pw) pw.addEventListener('keydown', function (e) { if (e.key === 'Enter') sign(); });
  }
  function sign() {
    var pw = E.ov.querySelector('#reSignPw'); if (!pw || !pw.value) { msg('Parolingizni kiriting.'); return; } if (E.busy) return;
    E.busy = 'Imzolanmoqda va Google Drive’ga saqlanmoqda…'; var pv = pw.value, m = E.ov.querySelector('.re-main'); if (m) m.insertAdjacentHTML('beforeend', spin(E.busy));
    return B.api('POST', '/api/reports/' + E.id + '/sign', { password: pv }).then(function (r) { E.rec = r.rec; E.busy = ''; ST.reps = undefined; msg('Hujjat imzolandi — Google Drive’ga saqlandi'); drawPdf(); B.rerender(); })
      .catch(function (x) { E.busy = ''; msg(x.message); drawPdf(); var n = E.ov.querySelector('#reSignPw'); if (n) { n.value = pv; } });
  }
  function del() { if (!confirm('Bu qoralama o‘chirilsinmi?')) return; var id = E.id; return B.run(B.api('DELETE', '/api/reports/' + id), 'Qoralama o‘chirildi').then(function () { closeAll(); }); }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-re]') : null; if (!t || !E) return; var a = t.getAttribute('data-re');
    if (a === 'save') save(); else if (a === 'cancel') cancel(); else if (a === 'sign') sign(); else if (a === 'close') closeAll(); else if (a === 'del') del(); else if (a === 'again') reopen();
  }
  function closeAll(quiet) { killEditor(); var o = document.getElementById('repEd'); if (o && o.parentNode) o.parentNode.removeChild(o); E = null; document.body.style.overflow = ''; if (!quiet) { ST.reps = undefined; B.rerender(); } }

  B.repEditOpen = startEdit;
  B.repViewOpen = function (id) {          /* saqlangan qoralama: PDF ko'rish + imzolash */
    return B.api('GET', '/api/reports').then(function (r) { var rec = (r.list || []).filter(function (x) { return x.id === id; })[0]; if (!rec) throw new Error('Hujjat topilmadi.'); E = { id: id, rec: rec, mode: 'pdf', ov: ov(), busy: '' }; drawPdf(); }).catch(function (x) { msg(x.message); });
  };

  /* ---- Integratsiyalar: Google Drive va ONLYOFFICE (ixcham) ---- */
  var GS = null, OS = null, loading = false;
  function load() {
    if (loading) return; loading = true;
    Promise.all([B.api('GET', '/api/google/status').catch(function () { return { on: false, configured: false }; }), B.api('GET', '/api/oo/status').catch(function () { return { on: false }; })]).then(function (a) { GS = a[0]; OS = a[1]; loading = false; B.rerender(); });
  }
  B.ooOn = function () { return !OS || OS.on; };
  B.googleCard = function () {
    if (!GS) { load(); return ''; }
    var g = GS.on ? '<span class="ri"><span class="si">' + ri('drive') + '</span><span><span class="dot on"></span> Google Drive' + (GS.email ? ' · ' + esc(GS.email) : '') + (GS.mock ? ' (sinov)' : '') + '</span>' + (GS.mock ? '' : ' <button class="ib" data-act="gdisc" title="Google’ni uzish" aria-label="Google’ni uzish">' + ri('unlink') + '</button>') + '</span>'
      : '<span class="ri"><span class="si">' + ri('drive') + '</span><span><span class="dot"></span> Google Drive ulanmagan</span>' + (GS.configured ? ' <a class="ib pri" href="/api/google/connect" title="Google’ni ulash" aria-label="Google’ni ulash">' + ri('link') + '</a>' : '') + '</span>';
    var o = '<span class="ri"><span class="si">' + ri('doc') + '</span><span><span class="dot' + (OS && OS.on && OS.ok ? ' on' : '') + '"></span> ONLYOFFICE' + (OS && OS.on ? (OS.ok ? '' : ' · javob bermayapti') : ' ulanmagan') + '</span></span>';
    var hint = (!GS.on && !GS.configured ? '<p class="mini muted" style="margin:6px 0 0">Google sozlanmagan: <code>.env</code> ga GOOGLE_CLIENT_ID va GOOGLE_CLIENT_SECRET yozing; Google’dagi redirect manzil: <code>' + esc(GS.redirect || '') + '</code></p>' : '') + (OS && !OS.on ? '<p class="mini muted" style="margin:6px 0 0">Tahrirlash uchun <code>.env</code> ga ONLYOFFICE_URL yozilishi kerak (QOLLANMA.md).</p>' : '');
    return '<section class="card"><div class="rint">' + g + o + '</div>' + hint + '</section>';
  };
  B.acts.gdisc = function () { if (!confirm('Google ulanishi uzilsinmi? Drive’dagi fayllar o‘chmaydi.')) return; return B.run(B.api('POST', '/api/google/disconnect', {}), 'Google uzildi').then(function () { GS = null; B.rerender(); }); };
  if (/google=ok/.test(location.hash)) setTimeout(function () { msg('Google hisobingiz ulandi'); }, 1500); else if (/google=bekor/.test(location.hash)) setTimeout(function () { msg('Google ulanishi bekor qilindi'); }, 1500);
  B.acts.repedit = function (el) { return startEdit(el.getAttribute('data-v')); };
  B.acts.repview = function (el) { return B.repViewOpen(el.getAttribute('data-v')); };
  B.acts.repregen = function (el) {
    var b = { kind: el.getAttribute('data-k'), ref: el.getAttribute('data-r'), acc: el.getAttribute('data-a') || undefined };
    return B.run(B.api('POST', '/api/reports/generate', b), 'Yangi qoralama tayyorlandi').then(function () { ST.reps = undefined; B.rerender(); });
  };
})(window.B);
