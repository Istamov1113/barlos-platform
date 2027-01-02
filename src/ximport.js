'use strict';
/* Tranzaksiyalarni Excel (.xlsx) yoki matn (CSV / Excelдан nusxa) ko'rinishida o'qish. Tashqi kutubxonasiz: xlsx — oddiy zip + XML.
   Natija: [{ n, id, sym, stable, t, side, ot, price, amount, total, fee, feeSym, ex }] — ustun sarlavhalari bo'yicha, bo'lmasa o'rniga qarab. */
const zlib = require('zlib');

function unzip(buf) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Fayl .xlsx emas (zip topilmadi).');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const out = {};
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10), csz = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString('utf8'); p += 46 + nl + el + cl;
    const ln = buf.readUInt16LE(lo + 26), le = buf.readUInt16LE(lo + 28), st = lo + 30 + ln + le, raw = buf.slice(st, st + csz);
    if (!/^xl\/(worksheets\/sheet\d+\.xml|sharedStrings\.xml|workbook\.xml|_rels\/workbook\.xml\.rels)$/.test(name)) continue;
    out[name] = (method === 0 ? raw : zlib.inflateRawSync(raw)).toString('utf8');
  }
  return out;
}
const dec = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, d) => String.fromCharCode(+d)).replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCharCode(parseInt(h, 16))).replace(/&amp;/g, '&');
function colNo(ref) { const m = /^([A-Z]+)/.exec(ref) || ['', 'A']; let n = 0; for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; }
function readXlsx(buf) {
  const z = unzip(buf); const names = Object.keys(z).filter(k => /worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => parseInt(a.match(/(\d+)\.xml/)[1]) - parseInt(b.match(/(\d+)\.xml/)[1]));
  if (!names.length) throw new Error('Excel faylida varaq topilmadi.');
  const sst = []; if (z['xl/sharedStrings.xml']) (z['xl/sharedStrings.xml'].match(/<si\b[\s\S]*?<\/si>/g) || []).forEach(si => sst.push(dec((si.match(/<t\b[^>]*>[\s\S]*?<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join(''))));
  const xml = z[names[0]], rows = [];
  (xml.match(/<row\b[\s\S]*?<\/row>/g) || []).forEach(rw => {
    const arr = [];
    (rw.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []).forEach(c => {
      const ref = (/\br="([A-Z]+\d+)"/.exec(c) || [])[1], tp = (/\bt="(\w+)"/.exec(c) || [])[1]; if (!ref) return;
      let v = (/<v>([\s\S]*?)<\/v>/.exec(c) || [])[1];
      if (tp === 'inlineStr') v = (c.match(/<t\b[^>]*>[\s\S]*?<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join('');
      if (v === undefined) return;
      arr[colNo(ref)] = tp === 's' ? sst[+v] : tp === 'str' || tp === 'inlineStr' ? dec(v) : tp === 'b' ? (v === '1') : (v !== '' && isFinite(+v) ? +v : dec(v));
    });
    rows.push(arr);
  });
  return rows;
}
function readText(txt) {
  txt = String(txt).replace(/^﻿/, ''); const first = txt.split(/\r?\n/).find(l => l.trim()) || '';
  const delim = first.indexOf('\t') >= 0 ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (q) { if (ch === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => String(x).trim() !== '')) rows.push(row); row = []; }
    else cur += ch;
  }
  row.push(cur); if (row.some(x => String(x).trim() !== '')) rows.push(row);
  return rows;
}
function num(v) {
  if (typeof v === 'number') return isFinite(v) ? v : NaN; if (v === undefined || v === null) return NaN;
  let s = String(v).replace(/[\s ']/g, ''); if (s === '') return NaN;
  const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
  if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (c >= 0) s = (s.match(/,/g) || []).length > 1 ? s.replace(/,/g, '') : s.replace(',', '.');
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) ? +s : NaN;
}
/* Sana: Excel raqami, "13.12.2026 09:51:53", "2026-12-13 09:51", "13/12/2026". Toshkent vaqti (UTC+5) deb olinadi. */
function dateMs(v) {
  if (typeof v === 'number') { if (v > 20000 && v < 80000) return Math.round((v - 25569) * 86400e3) - 5 * 3600e3; return NaN; }
  const s = String(v || '').trim(); if (!s) return NaN;
  let m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s), y, mo, d;
  if (m) { d = +m[1]; mo = +m[2]; y = +m[3]; } else if ((m = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s))) { y = +m[1]; mo = +m[2]; d = +m[3]; } else { const x = num(s); return isNaN(x) ? NaN : dateMs(x); }
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return NaN;
  const t = Date.UTC(y, mo - 1, d, +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) - 5 * 3600e3; return isNaN(t) ? NaN : t;
}
const KEYS = [['id', /^(id|raqam|№|#|order ?id|trade ?id)$/], ['sym', /^(cripto|crypto|kripto|aktiv|asset|coin|symbol|ticker)$/], ['stable', /^(stable|stablecoin|valyuta|settle|quote|pul)$/], ['t', /^(date|sana|vaqt|time|datetime)$/],
  ['side', /^(buy ?\/ ?sell|side|tur|type|amal|buy-sell)$/], ['ot', /^(order ?\/ ?market|order|market|order type|order-market)$/], ['price', /^(price|narx)$/], ['amount', /^(amount|miqdor|qty|quantity|hajm)$/],
  ['total', /^(total|jami|summa|sum)$/], ['fee', /^(fee|komissiya|commission)$/], ['feeSym', /^(fee ?(kripto|crypto|asset|coin|currency|valyuta)|komissiya (aktivi|valyutasi))$/], ['ex', /^(exchange|birja|venue|joy|platform)$/], ['note', /^(izoh|note|comment|izohlar|eslatma)$/], ['from', /^(from|qayerdan|from account|hisob ?1)$/], ['to', /^(to|qayerga|to account|hisob ?2)$/]];
const ORDER = ['id', 'sym', 'stable', 't', 'side', 'ot', 'price', 'amount', 'total', 'fee', 'feeSym', 'ex'];
const side = s => { s = String(s || '').trim().toLowerCase(); return /^(buy|b|xarid|sotib ?olish|sotib olindi)$/.test(s) ? 'BUY' : /^(sell|s|sotish|sotildi)$/.test(s) ? 'SELL' : /^(dep[oa]zit|deposit|kirim|kirdi|in|topup|top-up)$/.test(s) ? 'DEPOZIT' : /^(withdraw|withdrawal|chiqim|chiqdi|yechish|out)$/.test(s) ? 'WITHDRAW' : /^(transfer|move|o['‘’`]?tkazma|o['‘’`]?tkazish|ko['‘’`]?chirish|ichki)$/.test(s) ? 'MOVE' : ''; };
function parseTable(tab) {
  tab = tab.filter(r => r && r.some(c => c !== undefined && String(c).trim() !== '')); if (!tab.length) throw new Error('Fayl bo‘sh.');
  const norm = c => String(c === undefined ? '' : c).trim().toLowerCase().replace(/\s+/g, ' '), head = tab[0].map(norm), map = {};
  head.forEach((h, i) => { for (const [k, re] of KEYS) if (map[k] === undefined && re.test(h)) { map[k] = i; break; } });
  const hasHead = map.sym !== undefined && map.side !== undefined && (map.amount !== undefined || map.price !== undefined);
  if (!hasHead) { ORDER.forEach((k, i) => { map[k] = i; }); } else {
    /* "fee" ustuni ikkita bo'lsa (fee, fee kripto): ikkinchisi — valyuta; sarlavhalar bir xil yozilganda ham ishlasin */
    const fi = head.map((h, i) => /^fee/.test(h) ? i : -1).filter(i => i >= 0); if (map.feeSym === undefined && fi.length >= 2) { map.fee = fi[0]; map.feeSym = fi[1]; }
  }
  const out = [], warn = [];
  tab.slice(hasHead ? 1 : 0).forEach((r, i) => {
    const g = k => r[map[k]], s = k => (g(k) === undefined || g(k) === null ? '' : String(g(k)).trim());
    const row = { n: i + (hasHead ? 2 : 1), id: s('id'), sym: s('sym'), stable: s('stable'), t: dateMs(g('t')), side: side(g('side')), sideRaw: s('side'), ot: s('ot').toLowerCase(), price: num(g('price')), amount: num(g('amount')), total: num(g('total')), fee: num(g('fee')), feeSym: s('feeSym'), ex: s('ex'), note: s('note'), from: s('from'), to: s('to'), tRaw: s('t') };
    if (!row.sym && !row.id && isNaN(row.amount)) return; out.push(row);
  });
  if (!hasHead) warn.push('Sarlavha qatori topilmadi — ustunlar tartibi bo‘yicha o‘qildi (ID, Cripto, Stable, Date, buy/sell, Order/market, Price, Amount, Total, fee, fee kripto, Exchange).');
  return { rows: out, warnings: warn };
}
function parse(buf) {
  const isZip = Buffer.isBuffer(buf) && buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b;
  return parseTable(isZip ? readXlsx(buf) : readText(Buffer.isBuffer(buf) ? buf.toString('utf8') : String(buf)));
}
module.exports = { parse, parseTable, readXlsx, readText, dateMs, num, side };
