/* BARLOS 2.24.0: shartnoma (PDF) va elektron imzo.
   Mijoz: ma'lumotlarini to'ldiradi → elektron imzo kodini oladi → imzolaydi (QR) → BARLOS tomoni avtomatik imzolanadi.
   Administrator: o'z imzo kodini oladi, "avtomatik imzolovchi" qiladi va mijoz shartnomalarini ko'radi. */
(function (B) {
  'use strict';
  var ST = B.ST, esc = B.esc, fld = B.fld, bind = B.bind, sel = B.sel;
  var PILL = { 'Qoralama': 'p-s', 'Mijoz imzoladi': 'p-b', 'Imzolangan': 'p-sb' };
  function pill(s) { return '<span class="pill ' + (PILL[s] || '') + '">' + esc(s) + '</span>'; }
  function refresh() { if (ST.mc !== undefined) mcLoad(true); if (ST.ac !== undefined) acLoad(true); B.rerender(); }
  function fail(e) { B.toast(e.message || 'Xato'); }
  function copyBtn(t) { return '<button type="button" class="btn ghost" data-act="cpkey" data-v="' + esc(t) + '">Nusxa olish</button>'; }
  B.acts.cpkey = function (el) { var v = el.getAttribute('data-v'); try { navigator.clipboard.writeText(v).then(function () { B.toast('Nusxa olindi'); }); } catch (e) { B.toast('Kodni qo‘lda ko‘chirib oling'); } return false; };
  B.acts.keyok = function () { ST.mcKey = null; };

  /* ---------- elektron imzo kodi: bir marta ko'rsatiladi ---------- */
  function keyBox(es) {
    if (ST.mcKey) return '<div class="notice" style="background:var(--accent-soft);color:var(--text)"><b>Elektron imzo kodingiz:</b> <code style="font-size:18px;letter-spacing:.08em">' + esc(ST.mcKey.key) + '</code> ' + copyBtn(ST.mcKey.key) +
      '<p class="sub">Bu kod faqat hozir ko‘rsatiladi. Uni xavfsiz joyga yozib qo‘ying va hech kimga bermang. Bu parol emas — faqat hujjat imzolash uchun. Imzo ID: <b>' + esc(ST.mcKey.serial) + '</b></p><button class="btn" data-act="keyok">Yozib oldim</button></div>';
    if (es && es.has) return '<p class="sub">Elektron imzo ID: <b>' + esc(es.serial) + '</b> · berilgan: ' + B.fdt(es.t) + '</p>';
    return '';
  }
  B.acts.esissue = function () {
    var pw = ST.f.es_pw || ''; if (!pw) { B.toast('Parolingizni kiriting'); return false; }
    return B.api('POST', '/api/esign/issue', { password: pw }).then(function (r) { ST.mcKey = r; ST.f.es_pw = ''; refresh(); B.toast('Elektron imzo kodi berildi'); }).catch(fail);
  };
  function issueRow(es, locked) {
    if (locked) return '';
    return '<div class="row" style="gap:8px;align-items:end;flex-wrap:wrap"><div class="field" style="min-width:200px"><label>' + (es && es.has ? 'Yangi kod olish (eskisi bekor bo‘ladi) — parolingiz' : 'Elektron imzo kodini olish — parolingiz') + '</label><input type="password" autocomplete="current-password"' + bind('es_pw') + '></div><button class="btn" data-act="esissue">' + (es && es.has ? 'Yangi kod' : 'Kod olish') + '</button></div>';
  }

  /* ---------- MIJOZ ---------- */
  function mcLoad(force) {
    if (!ST.mcBusy && (force || ST.mc === undefined)) {
      ST.mcBusy = 1; B.api('GET', '/api/contracts/mine').then(function (r) {
        ST.mc = r; ST.mcBusy = 0; r.fields.forEach(function (f) { var k = 'mc_' + f[0]; if (ST.f[k] === undefined && r.rec.data[f[0]] != null) ST.f[k] = r.rec.data[f[0]]; }); B.rerender();
      }).catch(function (e) { ST.mcBusy = 0; if (ST.mc === undefined) ST.mc = { err: e.message }; B.rerender(); });
    }
    return ST.mc || null;
  }
  function mcData() { var d = {}; ST.mc.fields.forEach(function (f) { d[f[0]] = ST.f['mc_' + f[0]]; }); return d; }
  B.acts.mcsave = function () {
    return B.api('PUT', '/api/contracts/mine', mcData()).then(function (r) { B.toast('Ma’lumotlar saqlandi'); ST.mc.rec = r.rec; ST.mc.missing = r.missing; }).catch(fail);
  };
  B.acts.mcsign = function () {
    var key = ST.f.mc_key || ''; if (!key) { B.toast('Elektron imzo kodini kiriting'); return false; }
    if (!window.confirm('Shartnomani elektron imzo kodingiz bilan imzolaysizmi? Imzolangach ma’lumotlarni o‘zgartirib bo‘lmaydi.')) return false;
    return B.api('PUT', '/api/contracts/mine', mcData()).then(function () { return B.api('POST', '/api/contracts/mine/sign', { key: key }); })
      .then(function (r) { ST.f.mc_key = ''; refresh(); B.toast(r.auto ? 'Shartnoma imzolandi. BARLOS tomoni ham imzoladi.' : 'Imzolandingiz. BARLOS imzosi kutilmoqda.'); }).catch(fail);
  };
  function clientCard() {
    var M = mcLoad(); if (!M) return '<section class="card"><p class="sub">Shartnoma yuklanmoqda…</p></section>';
    if (M.err) return '<section class="card"><h2>Shartnoma</h2><p class="sub">' + esc(M.err) + '</p></section>';
    var r = M.rec, d = r.data, open = r.st === 'Qoralama', h = '<section class="card stack"><div class="row sb"><h2>Shartnoma № ' + esc(r.id) + '</h2>' + pill(r.st) + '</div>';
    h += '<p class="sub">Investitsiya aktivlarini ishonchli boshqarish shartnomasi. Ma’lumotlaringizni to‘ldiring, elektron imzo kodini oling va imzolang. Imzolangach tayyor PDF shu yerda saqlanadi; har betda QR kod bo‘ladi.</p>';
    if (open) {
      h += '<div class="form-grid">' + M.fields.map(function (f) {
        var k = f[0], lab = f[1];
        if (k === 'payout') return fld(lab, sel('mc_payout', M.payout.map(function (x) { return [x, x]; }), d.payout || M.payout[0]));
        return fld(lab, '<input type="text"' + (k === 'jshshir' ? ' inputmode="numeric" maxlength="14"' : '') + bind('mc_' + k) + '>');
      }).join('') + '</div>';
      h += '<p class="sub">E-pochta: ' + esc(M.email) + ' (hisobingizdan olinadi)</p>';
      if (M.missing.length) h += '<p class="sub" style="color:var(--bad)">To‘ldirilmagan: ' + esc(M.missing.join(', ')) + '</p>';
      h += '<div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn ghost" data-act="mcsave">Saqlash</button>' + B.ria('eye', 'Qoralamani ko‘rish (PDF)', '/api/contracts/mine/pdf') + '</div>';
      h += keyBox(M.esign) + issueRow(M.esign, false);
      if (M.esign.has) h += '<div class="row" style="gap:8px;align-items:end;flex-wrap:wrap"><div class="field" style="min-width:220px"><label>Imzolash uchun elektron imzo kodi</label><input type="password" autocomplete="off" placeholder="XXXX-XXXX-XXXX"' + bind('mc_key') + '></div><button class="btn" data-act="mcsign">Imzolash</button></div>';
    } else {
      h += keyBox(M.esign);
      h += '<div class="stack"><p>Siz imzoladingiz: <b>' + B.fdt(r.cs.t) + '</b> · Imzo ID: <b>' + esc(r.cs.serial) + '</b></p>' +
        (r.bs ? '<p>BARLOS tomoni imzoladi: <b>' + esc(r.bs.name) + '</b> · ' + B.fdt(r.bs.t) + '</p>' : '<p class="sub">BARLOS tomonining imzosi kutilmoqda. Imzolangach shu yerda ko‘rinadi.</p>') + '</div>';
      h += '<div class="row" style="gap:8px">' + B.ria('eye', 'Shartnomani ko‘rish (PDF)', '/api/contracts/mine/pdf') + B.ria('dl', 'Yuklab olish', '/api/contracts/mine/pdf?dl=1', true) + (r.drive ? B.ria('drive', 'Google Drive’da ochish', r.drive) : '') + '</div>';
    }
    return h + '</section>';
  }

  /* ---------- ADMINISTRATOR ---------- */
  function acLoad(force) {
    if (!ST.acBusy && (force || ST.ac === undefined)) { ST.acBusy = 1; B.api('GET', '/api/contracts').then(function (r) { ST.ac = r; ST.acBusy = 0; B.rerender(); }).catch(function (e) { ST.acBusy = 0; if (ST.ac === undefined) ST.ac = { err: e.message, list: [] }; B.rerender(); }); }
    return ST.ac || null;
  }
  B.acts.acsigner = function () { var k = ST.f.ac_key || ''; if (!k) { B.toast('Kodingizni kiriting'); return false; } return B.api('POST', '/api/contracts/signer', { key: k }).then(function () { ST.f.ac_key = ''; refresh(); B.toast('Avtomatik imzolash yoqildi'); }).catch(fail); };
  B.acts.acsignerx = function () { return B.api('DELETE', '/api/contracts/signer').then(function () { refresh(); B.toast('Avtomatik imzolash o‘chirildi'); }).catch(fail); };
  B.acts.acsign = function (el) {
    var k = ST.f.ac_key || ''; if (!k) { B.toast('Avval yuqoridagi maydonga o‘z elektron imzo kodingizni kiriting'); return false; }
    return B.api('POST', '/api/contracts/' + el.getAttribute('data-v') + '/sign', { key: k }).then(function () { ST.f.ac_key = ''; refresh(); B.toast('Shartnoma imzolandi'); }).catch(fail);
  };
  B.acts.acredo = function (el) { return B.api('POST', '/api/contracts/' + el.getAttribute('data-v') + '/redo', {}).then(function () { refresh(); B.toast('Drive’ga yuklandi'); }).catch(fail); };
  function adminTab() {
    var A = acLoad(); if (!A) return '<section class="card"><p class="sub">Yuklanmoqda…</p></section>';
    if (A.err) return '<section class="card"><p class="sub">' + esc(A.err) + '</p></section>';
    var h = '<section class="card stack"><h2>Elektron imzo (BARLOS tomoni)</h2><p class="sub">Mijoz shartnomani imzolagach, BARLOS tomoni shu yerda belgilangan administrator nomidan avtomatik imzolanadi (QR kodda logotip va administrator F.I.Sh.).</p>';
    h += keyBox(A.me) + issueRow(A.me, false);
    h += '<div class="field" style="max-width:300px"><label>Elektron imzo kodingiz (imzolash / belgilash uchun)</label><input type="password" autocomplete="off" placeholder="XXXX-XXXX-XXXX"' + bind('ac_key') + '></div>';
    h += A.signer ? '<p>Avtomatik imzolovchi: <b>' + esc(A.signer.name) + '</b> (' + esc(A.signer.serial) + ') <button class="btn ghost" data-act="acsignerx">O‘chirish</button></p>' : '<p class="sub" style="color:var(--bad)">Avtomatik imzolovchi belgilanmagan — mijoz imzolagach shartnomani qo‘lda imzolaysiz.</p>';
    h += '<div class="row"><button class="btn" data-act="acsigner"' + (A.me.has ? '' : ' disabled') + '>Meni avtomatik imzolovchi qilish</button></div></section>';
    h += '<section class="card stack"><h2>Mijoz shartnomalari (' + A.list.length + ')</h2>';
    if (!A.list.length) return h + '<p class="muted">Hali shartnoma yo‘q. Mijoz Hisobotlar sahifasida ma’lumotini to‘ldirgach, shu yerda ko‘rinadi.</p></section>';
    h += '<div class="tw"><table><thead><tr><th>№</th><th>Mijoz</th><th>Holat</th><th>Mijoz imzosi</th><th>BARLOS imzosi</th><th></th></tr></thead><tbody>' + A.list.map(function (c) {
      var act = '';
      if (c.file) act += B.ria('eye', 'PDF', '/api/contracts/' + c.id + '/pdf') + B.ria('dl', 'Yuklab olish', '/api/contracts/' + c.id + '/pdf?dl=1', true);
      if (c.drive) act += B.ria('drive', 'Google Drive', c.drive);
      if (c.st === 'Mijoz imzoladi') act += '<button class="btn" data-act="acsign" data-v="' + esc(c.id) + '">Imzolash</button>';
      if (c.st === 'Imzolangan' && !c.drive) act += '<button class="btn ghost" data-act="acredo" data-v="' + esc(c.id) + '" title="' + esc(c.driveErr || '') + '">Drive’ga yuklash</button>';
      return '<tr><td>' + esc(c.id) + '</td><td>' + esc(c.name) + '</td><td>' + pill(c.st) + '</td><td>' + (c.cs ? B.fdt(c.cs.t) : '—') + '</td><td>' + (c.bs ? esc(c.bs.name) + ' · ' + B.fdt(c.bs.t) : '—') + '</td><td class="row" style="gap:4px">' + act + '</td></tr>';
    }).join('') + '</tbody></table></div></section>';
    return h;
  }
  B.clientContract = clientCard; B.adminContracts = adminTab;
})(window.B || window.BARLOS);
