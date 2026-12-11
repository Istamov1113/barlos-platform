'use strict';
/* Hisobot bloklari -> HTML (Google Docs'ga yuklash uchun; Drive HTML'ni Google Docs hujjatiga aylantiradi). */
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FONT = 'font-family:Arial,sans-serif;';
function toHtml(blocks, meta) {
  const out = [];
  const tbl = (head, rows, aligns, widths) => '<table style="border-collapse:collapse;width:100%;' + FONT + 'font-size:10pt" border="1" cellpadding="4">' +
    (head ? '<tr>' + head.map((h, i) => '<th style="background:#efe7cf;text-align:' + (aligns[i] === 'r' ? 'right' : aligns[i] === 'c' ? 'center' : 'left') + (widths[i] ? ';width:' + widths[i] + '%' : '') + '">' + esc(h) + '</th>').join('') + '</tr>' : '') +
    rows.map(r => '<tr style="' + (r.b ? 'font-weight:bold;' : '') + (r.shade ? 'background:#f6f1e1;' : '') + '">' + r.cells.map((c, i) => '<td style="text-align:' + (aligns[i] === 'r' ? 'right' : aligns[i] === 'c' ? 'center' : 'left') + '">' + esc(c) + '</td>').join('') + '</tr>').join('') + '</table>';
  (blocks || []).forEach(b => {
    if (b.t === 'header') out.push('<h1 style="' + FONT + 'font-size:18pt;margin:0 0 4pt">' + esc(b.title) + '</h1>' + (b.sub ? '<p style="' + FONT + 'font-size:10pt;color:#555">' + esc(b.sub) + '</p>' : ''));
    else if (b.t === 'h2') out.push('<h2 style="' + FONT + 'font-size:13pt;margin:14pt 0 4pt;color:#7a5a10">' + esc(b.text) + '</h2>');
    else if (b.t === 'note') out.push('<p style="' + FONT + 'font-size:9.5pt;color:' + (b.col || '#333') + '">' + esc(b.text) + '</p>');
    else if (b.t === 'kv') out.push(tbl(null, b.pairs.map(p => ({ cells: [p[0], p[1]] })), ['l', 'l'], [40, 60]));
    else if (b.t === 'sign') out.push('<table style="width:100%;' + FONT + 'font-size:10pt"><tr>' + b.who.map(w => '<td style="padding-top:28pt;border-top:1px solid #000;width:' + Math.floor(100 / b.who.length) + '%">' + esc(w) + '</td>').join('<td style="width:4%"></td>') + '</tr></table>');
    else if (b.t === 'table') out.push(tbl(b.cols.map(c => c.h), b.rows.map(r => Array.isArray(r) ? { cells: r } : r), b.cols.map(c => c.a || 'l'), []));
  });
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc((meta && meta.title) || 'Hisobot') + '</title></head><body style="' + FONT + '">' + out.join('\n') + '</body></html>';
}
module.exports = { toHtml };
