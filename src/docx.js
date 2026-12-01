'use strict';
/* BARLOS — hisobot bloklaridan Word (.docx) fayl yasash. Shu fayl ONLYOFFICE'da Word kabi tahrirlanadi.
   Betning pastki chegarasi (2.9 sm) QR kod va imzo muhri uchun bo'sh qoldirilgan. */
const D = require('docx');

const INK = '15120B', GOLD = 'B8902E', MUTED = '6B6350', BAND = 'F6F1E3', LINE = 'D9D2BF', FONT = 'Arial';
const hex = c => String(c || '').replace('#', '').toUpperCase();
const run = (t, o) => new D.TextRun(Object.assign({ text: String(t == null ? '' : t), font: FONT, size: 18, color: INK }, o || {}));
const para = (kids, o) => new D.Paragraph(Object.assign({ children: kids, spacing: { after: 80 } }, o || {}));
const none = { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const thin = { style: D.BorderStyle.SINGLE, size: 4, color: LINE };
const W = 9900;   /* A4, 1.5 sm chetlar bilan ish maydoni kengligi (twip) */

function cell(text, w, o) {
  o = o || {};
  return new D.TableCell({
    width: { size: w, type: D.WidthType.DXA },
    shading: o.fill ? { type: D.ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined,
    margins: { top: 40, bottom: 40, left: 70, right: 70 },
    borders: o.plain ? { top: none, bottom: none, left: none, right: none } : { top: thin, bottom: thin, left: thin, right: thin },
    children: String(text == null ? '' : text).split('\n').map(line => para([run(line, { size: o.size || 16, bold: !!o.bold, color: o.color || INK })], { alignment: o.align || D.AlignmentType.LEFT, spacing: { after: 0 } }))
  });
}

function build(blocks, meta) {
  const kids = [];
  blocks.forEach(b => {
    if (b.t === 'header') {
      kids.push(para([run('BARLOS', { bold: true, size: 30, color: GOLD }), run('   Investitsiya aktivlarining ishonchli boshqaruvchisi', { size: 16, color: MUTED })], { spacing: { after: 120 }, border: { bottom: { style: D.BorderStyle.SINGLE, size: 8, color: GOLD, space: 4 } } }));
      kids.push(para([run(b.title, { bold: true, size: 28 })], { spacing: { before: 120, after: 60 } }));
      if (b.sub) kids.push(para([run(b.sub, { size: 17, color: MUTED })], { spacing: { after: 160 } }));
    } else if (b.t === 'h2') kids.push(para([run(b.text, { bold: true, size: 22, color: GOLD })], { spacing: { before: 200, after: 80 }, border: { bottom: { style: D.BorderStyle.SINGLE, size: 4, color: LINE, space: 2 } } }));
    else if (b.t === 'note') String(b.text).split('\n').forEach(line => kids.push(para([run(line, { size: 15, color: hex(b.col) || MUTED })], { spacing: { after: 60 } })));
    else if (b.t === 'kv') {
      const w1 = Math.min(7000, Math.max(2500, (b.w1 || 230) * 20)), w2 = W - w1;
      kids.push(new D.Table({ width: { size: W, type: D.WidthType.DXA }, columnWidths: [w1, w2], rows: b.pairs.map(p => new D.TableRow({ children: [cell(p[0], w1, { plain: true, color: MUTED, size: 18 }), cell(p[1], w2, { plain: true, bold: true, color: hex(p[2]) || INK, size: 18 })] })) }), para([run('')]));
    } else if (b.t === 'table') {
      const tot = b.cols.reduce((s, c) => s + (c.w || 1), 0), ws = b.cols.map(c => Math.max(500, Math.round((c.w || 1) / tot * W))), fs = ((b.opt && b.opt.fs) || 8) * 2, al = c => c.a === 'r' ? D.AlignmentType.RIGHT : c.a === 'c' ? D.AlignmentType.CENTER : D.AlignmentType.LEFT;
      const head = new D.TableRow({ tableHeader: true, children: b.cols.map((c, i) => cell(c.h, ws[i], { fill: INK, color: 'FFFFFF', bold: true, size: fs, align: al(c) })) });
      const rows = b.rows.map(r => { const cells = Array.isArray(r) ? r : r.cells, o = Array.isArray(r) ? {} : r; return new D.TableRow({ cantSplit: true, children: b.cols.map((c, i) => cell(cells[i], ws[i], { fill: o.shade ? BAND : undefined, bold: !!o.b, color: hex(o.color) || INK, size: fs, align: al(c) })) }); });
      kids.push(new D.Table({ width: { size: ws.reduce((s, v) => s + v, 0), type: D.WidthType.DXA }, columnWidths: ws, rows: [head].concat(rows) }), para([run('')]));
    } else if (b.t === 'sign') {
      const w = Math.floor(W / Math.max(1, b.who.length));
      kids.push(para([run('')], { spacing: { before: 300 } }), new D.Table({ width: { size: w * b.who.length, type: D.WidthType.DXA }, columnWidths: b.who.map(() => w), rows: [new D.TableRow({ children: b.who.map(x => new D.TableCell({ width: { size: w, type: D.WidthType.DXA }, borders: { top: { style: D.BorderStyle.SINGLE, size: 4, color: '666666' }, bottom: none, left: none, right: none }, margins: { left: 40, right: 400 }, children: [para([run(x, { size: 15, color: MUTED })])] })) })] }));
    }
  });
  return new D.Document({
    creator: 'BARLOS', title: (meta && meta.title) || 'Hisobot',
    styles: { default: { document: { run: { font: FONT, size: 18 } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 850, bottom: 1700, left: 1000, right: 1000, footer: 500 } } }, children: kids }]
  });
}
async function docxFromBlocks(blocks, meta) { return Buffer.from(await D.Packer.toBuffer(build(blocks, meta))); }
module.exports = { docxFromBlocks };
