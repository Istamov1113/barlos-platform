'use strict';
/* BARLOS — har bir mijoz bilan tuziladigan "Investitsiya aktivlarini ishonchli boshqarish SHARTNOMASI" (PDF).
   Matn namunaviy shartnomadan olingan (contract-template.json). Mijoz ma'lumotlari joylashtiriladi.
   Imzolash tartibi:
     1) mijoz (tasdiqlangan hisobidan) o'zining elektron imzo kodi bilan imzolaydi → mijoz QR kodi paydo bo'ladi (oddiy matn: mijoz ma'lumotlari);
     2) BARLOS tomoni vakolatli administrator nomidan avtomatik imzolanadi → BARLOS QR kodi (markazida logotip, oddiy matn: kim imzolagani);
     3) tayyor PDF mijoz uchun saqlanadi; har betdagi QR kod Google Drive'dagi shu PDFga olib boradi (Drive ulanmagan bo'lsa — nazorat kodi matni).
   Saytga ochiq havola kerak emas: BARLOS faqat localhost'da ishlashi mumkin. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');
const DP = require('./docpdf');
const TPL = require('./contract-template.json');

const dir = () => { const d = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'contracts'); fs.mkdirSync(d, { recursive: true }); return d; };
const fileOf = c => path.join(dir(), c.file);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const TZ = 5 * 3600e3, pad = n => String(n).padStart(2, '0');
const dmy = ms => { const d = new Date(ms + TZ); return pad(d.getUTCDate()) + '.' + pad(d.getUTCMonth() + 1) + '.' + d.getUTCFullYear(); };
const dt = ms => { const d = new Date(ms + TZ); return dmy(ms) + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); };
const money = n => { n = Math.round(+n || 0); return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); };
const BL = '________';
const clean = (v, n) => String(v == null ? '' : v).replace(/[\r\t]+/g, ' ').trim().slice(0, n || 200);

/* mijoz kiritadigan ma'lumotlar */
const FIELDS = [['fio', 'F.I.Sh.', 120], ['jshshir', 'JShShIR (14 raqam)', 14], ['passport', 'Pasport (seriya, raqam, kim va qachon bergan)', 200], ['address', 'Yashash manzili', 200], ['phone', 'Telefon', 40], ['bank', 'Hisobraqam / karta (daromad uchun)', 80], ['sum', 'Boshlang‘ich kiritiladigan summa (so‘m)', 20], ['payout', 'Daromadni to‘lash usuli', 40]];
const PAYOUT = ['chorakda to‘lanadi', 'qayta investitsiya qilinadi'];
function cleanData(b, prev) {
  b = b || {}; const d = Object.assign({}, prev || {});
  FIELDS.forEach(f => { if (b[f[0]] !== undefined) d[f[0]] = clean(b[f[0]], f[2]); });
  if (d.jshshir && !/^\d{14}$/.test(d.jshshir)) { const e = new Error('JShShIR aynan 14 ta raqamdan iborat bo‘lishi kerak.'); e.http = 400; throw e; }
  if (d.sum) { d.sum = String(d.sum).replace(/[^\d]/g, ''); }
  if (d.payout && PAYOUT.indexOf(d.payout) < 0) d.payout = PAYOUT[0];
  return d;
}
function missing(d) { d = d || {}; const m = []; ['fio', 'jshshir', 'passport', 'address', 'phone', 'bank'].forEach(k => { if (!d[k]) m.push(FIELDS.filter(f => f[0] === k)[0][1]); }); if (!/^\d{14}$/.test(d.jshshir || '')) { if (m.indexOf('JShShIR (14 raqam)') < 0) m.push('JShShIR (14 raqam)'); } return m; }

function create(u) {
  const old = db.all('contracts').filter(c => c.uid === u.id)[0]; if (old) return old;
  const y = new Date(Date.now() + TZ).getUTCFullYear(), no = 'IB-' + y + '-' + String(db.seq('contract_no')).padStart(4, '0');
  const c = { id: no, uid: u.id, data: { fio: u.name || '', phone: u.phone || '', payout: PAYOUT[0] }, st: 'Qoralama', t: Date.now(), ver: 1 };
  return db.put('contracts', c);
}
const ofUser = uid => db.all('contracts').filter(c => c.uid === uid)[0] || null;

/* ---------- matn: namunadagi belgilarni to'ldirish ---------- */
function fixText(s, ctx) {
  s = String(s);
  s = s.replace(/№___/, '№ ' + ctx.no).replace(/\[today\]/g, ctx.date);
  s = s.replace(/\s*\[(?:Yurist|buxgalter)[^\]]*\]/gi, '');
  s = s.replace(/\[F\.I\.Sh\.\]/g, ctx.d.fio || BL).replace(/\[seriya, raqam, kim tomonidan va qachon berilgan\]/g, ctx.d.passport || BL);
  s = s.replace(/\[imzo\]/g, ctx.signed ? 'elektron imzo (QR, 20-bo‘lim)' : '________');
  s = s.replace(/\[(\d+)\]/g, '$1').replace(/\[kk\.oo\.yyyy\]/g, BL).replace(/\[●\]/g, BL);
  s = s.replace(/\[([^\]\/,]{1,14})\]/g, '$1').replace(/\[[^\]]*\]/g, BL);
  return s;
}
/* 1.1-band: tomonlar ma'lumotlari tartib bo'yicha joylashtiriladi */
function preamble(s, ctx) {
  const v = [ctx.co.license, ctx.co.stir, ctx.co.address, ctx.d.jshshir, ctx.d.address, ctx.d.phone]; let k = 0;
  return s.replace(/\[●\]/g, () => v[k++] || BL).replace('[kk.oo.yyyy]', ctx.co.licenseDate || BL);
}
function tableBlock(b, ctx) {
  const d = ctx.d, co = ctx.co; let rows = b.rows.map(r => r.slice());
  if (b.i === 1) {   /* tomonlar rekvizitlari */
    const set = (r, c, v) => { if (rows[r]) rows[r][c] = v || BL; };
    set(1, 2, d.fio); set(2, 1, co.stir); set(2, 2, d.jshshir); set(3, 2, d.passport); set(4, 2, d.address); set(5, 1, co.bank); set(5, 2, d.bank);
    if (co.phone) rows[6][1] = co.phone + (rows[6][1].split('\n')[1] ? '\n' + rows[6][1].split('\n')[1] : ''); set(6, 2, [d.phone, ctx.email].filter(Boolean).join('\n'));
    if (co.address) rows[4][1] = co.address;
    rows[7][1] = ctx.bs ? 'elektron imzo (QR)' : BL; rows[7][2] = ctx.cs ? 'elektron imzo (QR)' : BL;
  } else if (b.i === 2) {   /* 1-ilova */
    rows[1][1] = (d.fio || BL) + ', ' + (d.jshshir || BL); rows[2][1] = d.bank || BL; rows[3][1] = d.sum ? money(d.sum) : BL; rows[4][1] = BL + ', ' + BL; rows[6][1] = d.payout || PAYOUT[0];
  }
  rows = rows.map(r => r.map(x => fixText(x, ctx)));
  const n = rows[0].length, W = { 3: [1.2, 2, 2], 2: [1.4, 2], 5: [1.3, 1, 1.4, 1.8, 1.5], 4: [1.2, 1.6, 1.3, 1.8] }[n] || rows[0].map(() => 1);
  return { t: 'table', cols: rows[0].map((h, i) => ({ h, w: W[i] || 1 })), rows: rows.slice(1), opt: { fs: n >= 4 ? 7.5 : 8.5 } };
}
/* QR matnlari — oddiy matn (hech qanday havolasiz) */
function clientQR(c, u) {
  const d = c.data || {}, s = c.cs; if (!s) return '';
  return ['BARLOS · SHARTNOMA ' + c.id, 'Naf oluvchi (mijoz): ' + (d.fio || ''), 'JShShIR: ' + (d.jshshir || ''), 'Pasport: ' + (d.passport || ''), 'Telefon: ' + (d.phone || ''), 'E-pochta: ' + ((u && u.email) || ''),
    'Imzolangan: ' + dt(s.t), 'Elektron imzo ID: ' + s.serial, 'Holat: tasdiqlangan hisobdan imzolangan'].join('\n');
}
function barlosQR(c, co) {
  const s = c.bs; if (!s) return '';
  return ['BARLOS · SHARTNOMA ' + c.id, 'Boshqaruvchi: ' + (co.name || 'BARLOS') + ' AJ', 'Imzolagan: ' + s.name + (s.title ? ' (' + s.title + ')' : ''), 'Imzolangan: ' + dt(s.t), 'Elektron imzo ID: ' + s.serial].join('\n');
}
function blocksOf(c, u, co) {
  const ctx = { no: c.id, date: dmy(c.cs ? c.cs.t : Date.now()), d: c.data || {}, co, email: u && u.email || '', cs: c.cs, bs: c.bs, signed: !!c.cs };
  const out = [];
  TPL.forEach((b, i) => {
    if (b.t === 'title') return out.push({ t: 'title', text: fixText(b.text.replace('№ [●]', '№ ' + ctx.no), ctx) });
    if (b.t === 'h2') return out.push({ t: 'h2', text: fixText(b.text, ctx) });
    if (b.t === 'p') return out.push({ t: 'p', bullet: !!b.bullet, runs: b.runs.map(r => [fixText(i === 3 ? preamble(r[0], ctx) : r[0], ctx), !!r[1]]) });
    if (b.t === 'tbl') {
      if (b.i === 0) return out.push({ t: 'p', bullet: false, runs: [[ctx.date + '          № ' + ctx.no + '          ' + (b.rows[0][2] || ''), true]] });
      out.push(tableBlock(b, ctx));
      if (b.i === 1) out.push({ t: 'esign', parties: [
        { title: 'BOSHQARUVCHI — ' + (co.name || 'BARLOS') + ' AJ', qr: barlosQR(c, co) || '', logo: true, wait: 'Mijoz imzolagandan keyin avtomatik imzolanadi',
          lines: c.bs ? [['Imzolagan:', c.bs.name, true], ['Lavozim:', c.bs.title || 'Administrator'], ['Sana:', dt(c.bs.t)], ['Imzo ID:', c.bs.serial]] : [['Holat:', 'imzo kutilmoqda']] },
        { title: 'NAF OLUVCHI — ' + (ctx.d.fio || 'mijoz'), qr: clientQR(c, u) || '', wait: 'Mijoz o‘z hisobidan imzolagach QR kod shu yerda paydo bo‘ladi',
          lines: c.cs ? [['Imzolagan:', ctx.d.fio, true], ['JShShIR:', ctx.d.jshshir], ['Sana:', dt(c.cs.t)], ['Imzo ID:', c.cs.serial]] : [['Holat:', 'imzo kutilmoqda']] }] });
    }
  });
  return out;
}
async function render(c, u, co) { return DP.render(blocksOf(c, u, co), { title: 'Shartnoma ' + c.id, author: co.name || 'BARLOS' }, { reserve: true, blank: true }); }

/* QR kodli (har betda) tayyor PDF. final=true bo'lsa va Drive ulangan bo'lsa fayl Drive'ga yuklanadi */
async function build(c, u, co, final) {
  const base = await render(c, u, co), code = sha(base).slice(0, 16), S = require('./stamp'), G = require('./google');
  const st = { name: 'BARLOS', dt: dt(c.t), id: c.id, ver: c.ver, code, head: 'SHARTNOMA № ' + c.id + ' · ' + (co.name || 'BARLOS'), l2: c.bs ? 'Ikki tomon imzolagan: ' + dt(c.bs.t) : c.cs ? 'Mijoz imzolagan, BARLOS imzosi kutilmoqda' : 'QORALAMA — imzolanmagan', l3: 'Naf oluvchi: ' + ((c.data || {}).fio || '—') };
  const txt = 'BARLOS shartnomasi № ' + c.id + ' | nazorat kodi: ' + code + ' | ' + ((c.data || {}).fio || '');
  let fid = '', drive = null, err = '';
  if (final && G.ready()) { try { fid = c.fid || await G.newId(); } catch (e) { fid = ''; err = e.message; } }
  let buf = await S.stampPdf(base, Object.assign({ url: fid ? 'https://drive.google.com/file/d/' + fid + '/view' : txt }, st));
  if (fid) {
    try { drive = await G.uploadPdf('Shartnoma ' + c.id + ' · ' + ((c.data || {}).fio || '') + '.pdf', buf, fid); }
    catch (e) { drive = null; err = e.message; buf = await S.stampPdf(base, Object.assign({ url: txt }, st)); }
  }
  return { buf, code, drive, fid: drive ? fid : '', err: String(err || '').slice(0, 200) };
}
async function save(c, u, co, final) {
  const r = await build(c, u, co, final), file = c.id + '.pdf'; fs.writeFileSync(path.join(dir(), file), r.buf);
  c.file = file; c.size = r.buf.length; c.hash = sha(r.buf).slice(0, 16); c.code = r.code; c.pt = Date.now();
  if (final) { c.drive = r.drive ? r.drive.link : ''; c.fid = r.fid; c.driveErr = r.drive ? '' : (r.err || (require('./google').ready() ? '' : 'Google Drive ulanmagan')); }
  return db.put('contracts', c);
}
const pubRec = c => ({ id: c.id, uid: c.uid, data: c.data || {}, st: c.st, t: c.t, cs: c.cs ? { t: c.cs.t, serial: c.cs.serial } : null, bs: c.bs ? { t: c.bs.t, serial: c.bs.serial, name: c.bs.name } : null, file: !!c.file, drive: c.drive || '', driveErr: c.driveErr || '', hash: c.hash || '', code: c.code || '' });

module.exports = { create, ofUser, cleanData, missing, FIELDS, PAYOUT, blocksOf, render, build, save, pubRec, fileOf, dir, dt, clientQR, barlosQR };
