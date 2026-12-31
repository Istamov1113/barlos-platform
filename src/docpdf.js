'use strict';
/* BARLOS — hujjat chizish (PDF).
   Hujjat avval "bloklar" ro'yxati sifatida yozib olinadi (sarlavha, bo'lim, izoh, jadval, juftliklar, imzo qatori).
   Bloklarni admin saytda tahrirlay oladi; keyin ular PDFga aylantiriladi (render).
   Imzolanganda har bir betga QR kod va elektron imzo muhri qo'yiladi. */
const path = require('path');

let PDFDocument = null;
function pdfkit() { if (!PDFDocument) { try { PDFDocument = require('pdfkit'); } catch (e) { throw new Error('PDF uchun "pdfkit" o‘rnatilmagan: serverda "npm install" ni ishga tushiring.'); } } return PDFDocument; }
const FD = path.join(__dirname, '..', 'assets', 'fonts'), LOGO = path.join(__dirname, '..', 'public', 'logo.jpg');
const GOLD = '#B8902E', INK = '#15120B', MUTED = '#6B6350', LINE = '#D9D2BF', BAND = '#F6F1E3';

/* ---------- yozib olish: hujjat yaratuvchi kod shu funksiyalarni chaqiradi ---------- */
function newDoc(meta) { return { _m: meta, blocks: [] }; }
const header = (doc, title, sub) => { doc.blocks.push({ t: 'header', title: String(title || ''), sub: sub ? String(sub) : '' }); };
const h2 = (doc, text) => { doc.blocks.push({ t: 'h2', text: String(text || '') }); };
const note = (doc, text, col) => { doc.blocks.push({ t: 'note', text: String(text || ''), col: col || undefined }); };
const table = (doc, cols, rows, opt) => {
  doc.blocks.push({ t: 'table', cols: cols.map(c => ({ h: String(c.h == null ? '' : c.h), w: c.w || 1, a: c.a || undefined })), rows: rows.map(r => Array.isArray(r) ? r.map(cell) : { cells: r.cells.map(cell), b: r.b || undefined, shade: r.shade || undefined, color: r.color || undefined }), opt: opt || undefined });
};
const kv = (doc, pairs, w1) => { doc.blocks.push({ t: 'kv', pairs: pairs.map(p => [String(p[0]), String(p[1]), p[2] || undefined]), w1: w1 || undefined }); };
const signLine = (doc, who) => { doc.blocks.push({ t: 'sign', who: who.map(String) }); };
const cell = c => c == null ? '' : String(c);

/* ---------- QR kod (qrcode-generator) ---------- */
function drawQR(doc, text, x, y, size, ec) {
  const qr = require('qrcode-generator')(0, ec || 'M'); qr.addData(text); qr.make();
  const n = qr.getModuleCount(), c = size / n;
  doc.save(); doc.rect(x - 3, y - 3, size + 6, size + 6).fill('#FFFFFF');
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) doc.rect(x + k * c, y + r * c, c + 0.15, c + 0.15);
  doc.fill(INK); doc.restore();
}

/* ---------- chizish ---------- */
/* opts: { cfgNote, reserve (har betning pastida muhr uchun joy), draft (qoralama belgisi), sign: {name,at,id,ver,code,url} } */
function render(blocks, meta, opts) {
  opts = opts || {};
  const PD = pdfkit(), doc = new PD({ size: 'A4', margin: 40, bufferPages: true, info: { Title: meta.title || 'Hujjat', Author: meta.author || 'BARLOS', Subject: meta.subject || '', Creator: 'BARLOS' } });
  doc.registerFont('R', path.join(FD, 'DejaVuSans.ttf')); doc.registerFont('B', path.join(FD, 'DejaVuSans-Bold.ttf')); doc.font('R').fontSize(9).fillColor(INK);
  const BOT = opts.reserve ? 112 : 56, W = () => doc.page.width - 80;
  const ensure = h => { if (doc.y + h > doc.page.height - BOT) { doc.addPage(); doc.y = 46; } };

  const dHeader = b => {
    const w = W(); try { doc.image(LOGO, 40, 34, { width: 34, height: 34 }); } catch (e) { /* logotip ixtiyoriy */ }
    doc.font('B').fontSize(15).fillColor(GOLD).text('BARLOS', 82, 36, { characterSpacing: 2 }); doc.font('R').fontSize(8).fillColor(MUTED).text(meta.co && meta.co !== 'BARLOS' ? meta.co : 'Investitsiya aktivlarining ishonchli boshqaruvchisi', 82, 54);
    doc.moveTo(40, 78).lineTo(40 + w, 78).lineWidth(1.2).strokeColor(GOLD).stroke();
    doc.font('B').fontSize(14).fillColor(INK).text(b.title, 40, 90, { width: w }); if (b.sub) doc.font('R').fontSize(9).fillColor(MUTED).text(b.sub, 40, doc.y + 2, { width: w });
    doc.moveDown(0.8); doc.fillColor(INK);
  };
  const dH2 = b => { ensure(60); doc.moveDown(0.6); doc.font('B').fontSize(11).fillColor(GOLD).text(b.text, 40); doc.moveTo(40, doc.y + 1).lineTo(doc.page.width - 40, doc.y + 1).lineWidth(0.5).strokeColor(LINE).stroke(); doc.moveDown(0.4); doc.font('R').fontSize(9).fillColor(INK); };
  const dNote = b => { ensure(30); doc.font('R').fontSize(8).fillColor(b.col || MUTED).text(b.text, 40, doc.y + 2, { width: W() }); doc.fillColor(INK).fontSize(9); doc.moveDown(0.3); };
  const dTable = b => {
    const cols = b.cols, rows = b.rows, opt = b.opt || {}, Wd = W(), tot = cols.reduce((s, c) => s + (c.w || 1), 0), xs = []; let x = 40; const ws = cols.map(c => (c.w || 1) / tot * Wd); ws.forEach(w => { xs.push(x); x += w; });
    const fs = opt.fs || 8, pad = 3;
    const drawRow = (cells, o) => {
      o = o || {}; doc.font(o.b ? 'B' : 'R').fontSize(fs);
      let h = 0; cells.forEach((c, i) => { const hh = doc.heightOfString(String(c == null ? '' : c), { width: ws[i] - pad * 2 }); if (hh > h) h = hh; }); h += pad * 2;
      if (doc.y + h > doc.page.height - BOT) { doc.addPage(); doc.y = 46; if (!o.head) drawRow(cols.map(c => c.h), { head: true, b: true }); doc.font(o.b ? 'B' : 'R').fontSize(fs); }
      const y = doc.y; if (o.head) doc.rect(40, y, Wd, h).fill(INK); else if (o.shade) doc.rect(40, y, Wd, h).fill(BAND);
      cells.forEach((c, i) => { if (i >= cols.length) return; doc.fillColor(o.head ? '#FFFFFF' : (o.color || INK)).text(String(c == null ? '' : c), xs[i] + pad, y + pad, { width: ws[i] - pad * 2, align: (cols[i].a === 'r' ? 'right' : cols[i].a === 'c' ? 'center' : 'left') }); });
      doc.y = y + h; if (!o.head) doc.moveTo(40, doc.y).lineTo(40 + Wd, doc.y).lineWidth(0.3).strokeColor(LINE).stroke(); doc.fillColor(INK);
    };
    drawRow(cols.map(c => c.h), { head: true, b: true });
    rows.forEach(r => { if (Array.isArray(r)) drawRow(r); else drawRow(r.cells, r); });
    doc.font('R').fontSize(9); doc.y += 4;
  };
  const dKv = b => {
    const w1 = b.w1 || 230, w2 = doc.page.width - 80 - w1;
    b.pairs.forEach(p => {
      doc.font('R').fontSize(9); const h1 = doc.heightOfString(String(p[0]), { width: w1 }); doc.font('B'); const h2 = doc.heightOfString(String(p[1]), { width: w2 }), h = Math.max(h1, h2, 11);
      ensure(h + 3); const y = doc.y;      /* uzun yozuv keyingi qatorga o'tsa, qator balandligi shunga moslanadi (yozuvlar qo'shilib ketmasin) */
      doc.font('R').fontSize(9).fillColor(MUTED).text(p[0], 40, y, { width: w1 }); doc.font('B').fillColor(p[2] || INK).text(String(p[1]), 40 + w1, y, { width: w2 }); doc.y = y + h + 3;
    }); doc.font('R').fillColor(INK); doc.moveDown(0.3);
  };
  const dSign = b => { ensure(50); doc.moveDown(1.2); const y = doc.y; b.who.forEach((w, i) => { const x = 40 + i * 250; doc.moveTo(x, y + 14).lineTo(x + 170, y + 14).lineWidth(0.5).strokeColor(MUTED).stroke(); doc.font('R').fontSize(8).fillColor(MUTED).text(w, x, y + 17); }); doc.y = y + 34; doc.fillColor(INK).fontSize(9); };
  /* shartnoma bloklari: sarlavha, asosiy matn (qalin so'zlar bilan, ikki tomonga tekislangan) va elektron imzo qutilari */
  const dTitle = b => { ensure(60); doc.moveDown(0.4); doc.font('B').fontSize(13).fillColor(INK).text(b.text, 40, doc.y, { width: W(), align: 'center' }); doc.moveDown(0.5); doc.font('R').fontSize(9); };
  const dP = b => {
    const w = W(), ind = b.bullet ? 14 : 0, x0 = 40 + ind; ensure(24); const runs = b.runs && b.runs.length ? b.runs : [[b.text || '', false]];
    const y0 = doc.y; if (b.bullet) doc.font('R').fontSize(9).fillColor(INK).text('•', 40 + 2, y0, { lineBreak: false });
    doc.y = y0;
    runs.forEach((r, i) => { doc.font(r[1] ? 'B' : 'R').fontSize(9).fillColor(INK).text(r[0], i === 0 ? x0 : undefined, i === 0 ? y0 : undefined, { width: w - ind, align: 'justify', continued: i < runs.length - 1, lineGap: 1.2 }); });
    doc.moveDown(0.35);
  };
  const dEsign = b => {
    const qs0 = 112, gap = 12, bw = (W() - gap) / 2, bh = 166; ensure(bh + 10); const y = doc.y + 4;
    b.parties.forEach((pt, i) => {
      const x = 40 + i * (bw + gap); doc.save(); doc.roundedRect(x, y, bw, bh, 4).lineWidth(0.8).strokeColor(pt.qr ? GOLD : LINE).stroke(); doc.restore();
      doc.font('B').fontSize(9).fillColor(GOLD).text(pt.title, x + 10, y + 8, { width: bw - 20 });
      doc.font('R').fontSize(8).fillColor(INK); let ty = y + 24; pt.lines.forEach(l => { doc.font(l[2] ? 'B' : 'R').fillColor(l[3] || INK).text(l[0] ? l[0] + ' ' + l[1] : l[1], x + 10, ty, { width: bw - qs0 - 30, lineGap: 0.5 }); ty = doc.y + 1; });
      const qs = 112, qx = x + bw - qs - 10, qy = y + 28;
      if (pt.qr) { drawQR(doc, pt.qr, qx, qy, qs, pt.logo ? 'Q' : 'M'); if (pt.logo) { doc.save(); doc.rect(qx + qs / 2 - 11, qy + qs / 2 - 11, 22, 22).fill('#FFFFFF'); try { doc.image(LOGO, qx + qs / 2 - 9.5, qy + qs / 2 - 9.5, { width: 19, height: 19 }); } catch (e) { /* logotip ixtiyoriy */ } doc.restore(); } doc.font('R').fontSize(6.5).fillColor(MUTED).text('QR kodni skanerlang', qx - 8, qy + qs + 4, { width: qs + 16, align: 'center', lineBreak: false }); }
      else { doc.save(); doc.roundedRect(qx, qy, qs, qs, 3).lineWidth(0.6).dash(3, { space: 3 }).strokeColor(LINE).stroke(); doc.undash(); doc.restore(); doc.font('R').fontSize(7).fillColor(MUTED).text(pt.wait || 'Imzo kutilmoqda', qx + 6, qy + qs / 2 - 14, { width: qs - 12, align: 'center' }); }
      doc.fillColor(INK);
    });
    doc.y = y + bh + 8; doc.font('R').fontSize(9);
  };
  const D = { header: dHeader, h2: dH2, note: dNote, table: dTable, kv: dKv, sign: dSign, title: dTitle, p: dP, esign: dEsign };

  return new Promise((resolve, reject) => {
    try {
      const chunks = []; doc.on('data', c => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject);
      blocks.forEach(b => { const f = D[b.t === 'sign' ? 'sign' : b.t]; if (f) f(b); });
      const rg = doc.bufferedPageRange(), n = rg.count, PW = doc.page.width, PH = doc.page.height, s = opts.sign;
      for (let i = 0; i < n; i++) {
        doc.switchToPage(rg.start + i); doc.page.margins.bottom = 0;
        if (opts.draft) { doc.save(); doc.fillOpacity(0.07).font('B').fontSize(86).fillColor('#000000'); doc.rotate(-38, { origin: [PW / 2, PH / 2] }); doc.text('QORALAMA', PW / 2 - 230, PH / 2 - 40, { width: 460, align: 'center', lineBreak: false }); doc.restore(); }
        if (opts.reserve && !opts.blank) {
          const y0 = PH - 104, h = 56;
          if (s) {
            doc.save(); doc.roundedRect(40, y0, PW - 80, h, 3).lineWidth(0.8).strokeColor(GOLD).stroke(); doc.restore();
            drawQR(doc, s.url, PW - 40 - 8 - 44, y0 + 6, 44);
            doc.font('B').fontSize(8).fillColor(GOLD).text('ELEKTRON IMZO · BARLOS', 50, y0 + 6, { width: PW - 190, lineBreak: false });
            doc.font('R').fontSize(7.5).fillColor(INK).text('Imzolagan: ' + s.name + ' · ' + s.dt, 50, y0 + 18, { width: PW - 190, lineBreak: false });
            doc.fillColor(MUTED).text('Hujjat № ' + s.id + ' · versiya ' + s.ver + ' · nazorat kodi: ' + s.code, 50, y0 + 29, { width: PW - 190, lineBreak: false });
            doc.text('Haqiqiyligini tekshirish: QR kodni skanerlang yoki ' + s.url.replace(/^https?:\/\//, '').slice(0, 70), 50, y0 + 40, { width: PW - 190, lineBreak: false });
          } else {
            doc.save(); doc.roundedRect(40, y0, PW - 80, h, 3).lineWidth(0.6).dash(3, { space: 3 }).strokeColor(LINE).stroke(); doc.undash(); doc.restore();
            doc.font('R').fontSize(7.5).fillColor(MUTED).text('QORALAMA — hali imzolanmagan. Administrator imzolagach, shu joyda QR kod va elektron imzo muhri avtomatik paydo bo‘ladi.', 50, y0 + 20, { width: PW - 100, lineBreak: false });
          }
        }
        if (!opts.blank) { doc.font('R').fontSize(7.5).fillColor(MUTED); doc.text('BARLOS avtomatik hisoboti · ' + (meta.stamp || '') + (opts.cfgNote ? ' · ' + opts.cfgNote : ''), 40, PH - 34, { width: PW - 160, lineBreak: false }); doc.text((i + 1) + ' / ' + n, PW - 100, PH - 34, { width: 60, align: 'right', lineBreak: false }); }
      }
      doc.end();
    } catch (e) { reject(e); }
  });
}
/* eski interfeys: yaratuvchi kod `finish(doc)` ni chaqirsa PDF baytlari qaytadi */
function finish(doc, cfgNote, opts) { return render(doc.blocks, doc._m, Object.assign({ cfgNote }, opts)); }

/* ---------- bloklarni tekshirish (admin tahriridan keyin) ---------- */
const COLOR = /^#[0-9A-Fa-f]{6}$/, str = (v, n) => String(v == null ? '' : v).slice(0, n || 2000);
function cleanBlocks(input) {
  if (!Array.isArray(input) || !input.length || input.length > 600) throw new Error('Hujjat tarkibi noto‘g‘ri.');
  return input.map(b => {
    b = b || {};
    if (b.t === 'header') return { t: 'header', title: str(b.title, 300), sub: str(b.sub, 600) };
    if (b.t === 'h2') return { t: 'h2', text: str(b.text, 300) };
    if (b.t === 'note') return { t: 'note', text: str(b.text, 3000), col: COLOR.test(b.col || '') ? b.col : undefined };
    if (b.t === 'kv') { if (!Array.isArray(b.pairs) || b.pairs.length > 200) throw new Error('Juftliklar noto‘g‘ri.'); return { t: 'kv', pairs: b.pairs.map(p => [str(p[0], 300), str(p[1], 600), COLOR.test((p || [])[2] || '') ? p[2] : undefined]), w1: +b.w1 > 0 ? +b.w1 : undefined }; }
    if (b.t === 'sign') { if (!Array.isArray(b.who) || b.who.length > 4) throw new Error('Imzo qatori noto‘g‘ri.'); return { t: 'sign', who: b.who.map(w => str(w, 200)) }; }
    if (b.t === 'table') {
      if (!Array.isArray(b.rows) || b.rows.length > 5000) throw new Error('Jadval noto‘g‘ri.');
      const cols = (Array.isArray(b.cols) ? b.cols : []).map(c => ({ h: str((c || {}).h, 200), w: +(c || {}).w > 0 ? +c.w : 1, a: ['r', 'c'].indexOf((c || {}).a) >= 0 ? c.a : undefined })); if (!cols.length || cols.length > 20) throw new Error('Jadval ustunlari noto‘g‘ri.');
      const fix = cells => { const a = (Array.isArray(cells) ? cells : []).slice(0, cols.length).map(c => str(c, 600)); while (a.length < cols.length) a.push(''); return a; };
      return { t: 'table', cols, rows: b.rows.map(r => Array.isArray(r) ? fix(r) : { cells: fix((r || {}).cells), b: r && r.b ? true : undefined, shade: r && r.shade ? true : undefined, color: r && COLOR.test(r.color || '') ? r.color : undefined }), opt: b.opt && +b.opt.fs > 0 && +b.opt.fs < 20 ? { fs: +b.opt.fs } : undefined };
    }
    throw new Error('Noma’lum blok turi.');
  });
}

module.exports = { newDoc, header, h2, note, table, kv, signLine, finish, render, cleanBlocks, drawQR };
