'use strict';
/* BARLOS — tayyor PDFning HAR BIR betiga QR kod va elektron imzo muhrini qo'yish (pdf-lib).
   ONLYOFFICE'dan olingan PDF ustiga ishlatiladi. QR kod Google Drive'dagi shu PDF faylga olib boradi. Muhr betning pastki o'ng qismida, sahifa chetidan 14–70 pt oralig'ida
   turadi (Google Docs'ning pastki bo'sh joyiga (margin) sig'adi). */
const fs = require('fs');
const path = require('path');
const FD = path.join(__dirname, '..', 'assets', 'fonts');

async function stampPdf(buf, s) {
  const { PDFDocument, rgb } = require('pdf-lib'), fontkit = require('@pdf-lib/fontkit');
  const doc = await PDFDocument.load(buf); doc.registerFontkit(fontkit);
  const fR = await doc.embedFont(fs.readFileSync(path.join(FD, 'DejaVuSans.ttf')), { subset: true }), fB = await doc.embedFont(fs.readFileSync(path.join(FD, 'DejaVuSans-Bold.ttf')), { subset: true });
  const qr = require('qrcode-generator')(0, 'M'); qr.addData(s.url); qr.make(); const n = qr.getModuleCount();
  const GOLD = rgb(0.72, 0.56, 0.18), INK = rgb(0.08, 0.07, 0.04), MUT = rgb(0.42, 0.39, 0.31), pages = doc.getPages(), Q = 46;
  pages.forEach((pg, pi) => {
    const { width: W } = pg.getSize(), x0 = 40, y0 = 14, w = W - 80, qx = W - 40 - Q - 6, qy = y0 + 4, c = Q / n;
    pg.drawRectangle({ x: x0, y: y0, width: w, height: Q + 8, color: rgb(1, 1, 1), borderColor: GOLD, borderWidth: 0.8, opacity: 0.96 });
    pg.drawRectangle({ x: qx - 2, y: qy - 2, width: Q + 4, height: Q + 4, color: rgb(1, 1, 1) });
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) pg.drawRectangle({ x: qx + k * c, y: qy + Q - (r + 1) * c, width: c + 0.1, height: c + 0.1, color: INK });
    const tx = x0 + 8, tw = qx - tx - 8, put = (t, y, f, sz, col) => { let u = t; while (u.length > 3 && f.widthOfTextAtSize(u, sz) > tw) u = u.slice(0, -2); pg.drawText(u === t ? t : u + '…', { x: tx, y, size: sz, font: f, color: col }); };
    put(s.head || 'ELEKTRON IMZO · BARLOS', y0 + Q - 6, fB, 8, GOLD);
    put(s.l2 || ('Imzolagan: ' + s.name + ' · ' + s.dt), y0 + Q - 18, fR, 7.5, INK);
    put((s.l3 || ('Hujjat № ' + s.id + ' · versiya ' + s.ver)) + ' · bet ' + (pi + 1) + '/' + pages.length, y0 + Q - 30, fR, 7.5, MUT);
    put('Nazorat kodi: ' + s.code, y0 + Q - 41, fR, 7, MUT);
  });
  return Buffer.from(await doc.save());
}
module.exports = { stampPdf };
