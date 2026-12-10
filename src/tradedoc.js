'use strict';
/* BARLOS — bitim tasdiqnomasi (PDF). Order yakunlanganda (simulyatsiya, birja API yoki qo'lda) avtomatik yaratiladi:
   umumiy hajm, narx, komissiya va har bir mijozga qanchadan taqsimlangani. Har betda QR kod (Google Drive'dagi nusxa, Drive ulanmagan
   bo'lsa — hujjat nazorat kodi matni). Hujjat tahrirlanmaydi: tayyor PDF fayl sifatida saqlanadi. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');
const DP = require('./docpdf');

const dir = () => { const d = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'tradedocs'); fs.mkdirSync(d, { recursive: true }); return d; };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const TZ = 5 * 3600e3, dt = ms => new Date(ms + TZ).toISOString().replace('T', ' ').slice(0, 16).replace(/^(\d{4})-(\d{2})-(\d{2})/, '$3.$2.$1');
const nf = (n, d) => { n = +n || 0; const f = Math.abs(n).toFixed(d); const [a, b] = f.split('.'); return (n < 0 ? '−' : '') + a.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (b ? '.' + b : ''); };
const fileOf = (o, kind) => path.join(dir(), (kind === 'proof' ? o.proof : o.doc).file);
const pending = new Set();

async function generate(oid, S, st) {
  const o = db.get('orders', oid); if (!o || o.stage !== 'Yakunlangan' || !o.blk) return null;
  const txs = db.all('tx').filter(t => t.blk === o.blk && t.status === 'Bajarildi' && (t.type === 'BUY' || t.type === 'SELL'));
  const x = S.assets.filter(a => a.id === o.aid)[0] || { sym: o.sym, name: o.sym };
  const sum = (k) => txs.reduce((a, t) => a + (+t[k] || 0), 0), qty = sum('amount'), price = o.fill && o.fill.price || o.price, total = txs.reduce((a, t) => a + (+t.amount || 0) * (+t.price || 0), 0), fee = sum('fee');
  const mode = o.sim ? 'Simulyatsiya (haqiqiy bozorga yuborilmagan)' : (o.fill && o.fill.manual ? 'Qo‘lda tasdiqlangan' : 'Birja API orqali');
  const co = ((st.rep || {}).co || {}).name || 'BARLOS';
  const blocks = [
    { t: 'header', title: 'Bitim tasdiqnomasi · ' + o.id, sub: 'Bajarilgan: ' + dt(o.fin || Date.now()) + ' · Rejim: ' + mode },
    { t: 'kv', pairs: [['Order raqami', o.id], ['Aktiv', x.sym + (x.name && x.name !== x.sym ? ' — ' + x.name : '')], ['Yo‘nalish', o.side === 'BUY' ? 'Sotib olish (BUY)' : 'Sotish (SELL)'], ['Birja / kanal', o.ex || '—'],
      ['Order turi', o.ot === 'MARKET' ? 'Bozor narxida' : 'Limit'], ['Bajarilgan narx', nf(price, price < 1 ? 6 : 2)], ['Umumiy hajm (miqdor)', nf(qty, 6)], ['Umumiy bitim summasi', nf(total, 2) + ' ' + (x.curr || '')],
      ['Komissiya jami', nf(fee, 4) + (txs[0] && txs[0].feeAsset ? ' ' + txs[0].feeAsset : '')], ['Hisob-kitob bloki', o.blk], ['Bajargan', o.by || '—']] },
    { t: 'h2', text: 'Mijozlar hisoblariga taqsimot (' + txs.length + ' ta hisob)' },
    { t: 'table', cols: [{ h: '№', w: 0.4 }, { h: 'Mijoz', w: 2 }, { h: 'Hisob', w: 1.1 }, { h: 'Miqdor', w: 1.3, a: 'r' }, { h: 'Ulushi', w: 0.8, a: 'r' }, { h: 'Summa', w: 1.4, a: 'r' }, { h: 'Komissiya', w: 1.1, a: 'r' }],
      rows: txs.map((t, i) => { const a = S.accounts.filter(z => z.id === t.acc)[0] || {}; return [String(i + 1), a.owner || '—', t.acc, nf(t.amount, 6), qty ? nf(t.amount / qty * 100, 2) + '%' : '', nf(t.amount * t.price, 2), nf(t.fee || 0, 4)]; })
        .concat([{ cells: ['', 'Jami', '', nf(qty, 6), '100%', nf(total, 2), nf(fee, 4)], b: true, shade: true }]) },
    { t: 'note', text: 'Bu hujjat ' + co + ' tizimi tomonidan avtomatik yaratilgan va tahrirlanmaydi. Narxlar va miqdorlar hisob-kitob jurnalidagi yozuvlarga mos.' + (o.sim ? ' Simulyatsiya rejimida buyurtma haqiqiy birjaga yuborilmagan.' : '') }
  ];
  const base = await DP.render(blocks, { title: 'Bitim tasdiqnomasi ' + o.id, author: co }, { reserve: true, blank: true });
  const G = require('./google'); let fid = '', url; const code = sha(base).slice(0, 16);
  if (G.ready()) { try { fid = await G.newId(); url = 'https://drive.google.com/file/d/' + fid + '/view'; } catch (e) { fid = ''; } }
  if (!url) url = 'BARLOS bitim tasdiqnomasi ' + o.id + ' | nazorat kodi: ' + code + ' | ' + dt(o.fin || Date.now());
  const buf = await require('./stamp').stampPdf(base, { name: 'BARLOS tizimi', dt: dt(o.fin || Date.now()), id: o.id, ver: 1, code, url, head: 'BITIM TASDIQNOMASI · ' + co, l2: 'Avtomatik yaratilgan · ' + dt(Date.now()), l3: 'Order № ' + o.id });
  let drive = null; if (fid) { try { drive = await G.uploadPdf('Bitim ' + o.id + ' · ' + x.sym + ' ' + o.side + '.pdf', buf, fid); } catch (e) { drive = null; if (/^https:\/\/drive/.test(url)) { /* QR Drive havolasiga olib boradi, lekin fayl yuklanmadi — matnli QR bilan qayta tamg'alanadi */ url = 'BARLOS bitim tasdiqnomasi ' + o.id + ' | nazorat kodi: ' + code; } } }
  const final = drive ? buf : (fid ? await require('./stamp').stampPdf(base, { name: 'BARLOS tizimi', dt: dt(o.fin || Date.now()), id: o.id, ver: 1, code, url, head: 'BITIM TASDIQNOMASI · ' + co, l2: 'Avtomatik yaratilgan · ' + dt(Date.now()), l3: 'Order № ' + o.id }) : buf);
  const file = o.id + '.pdf'; fs.writeFileSync(path.join(dir(), file), final);
  const c = db.get('orders', oid); c.doc = { file, size: final.length, hash: sha(final).slice(0, 16), code, t: Date.now(), drive: drive ? drive.link : '', err: undefined }; db.put('orders', c); return c;
}
/* orderni yakunlagach chaqiriladi: xato bo'lsa order holatiga ta'sir qilmaydi (keyin qayta yaratish mumkin) */
function schedule(oid, loadS, settings) {
  if (pending.has(oid)) return; pending.add(oid);
  setImmediate(async () => {
    try { await generate(oid, loadS(), settings()); } catch (e) { const c = db.get('orders', oid); if (c) { c.docErr = String(e.message || e).slice(0, 200); db.put('orders', c); } console.error('Bitim PDF:', e.message); }
    finally { pending.delete(oid); }
  });
}
const idle = () => new Promise(r => { const t = setInterval(() => { if (!pending.size) { clearInterval(t); r(); } }, 20); });
const isPdf = b => Buffer.isBuffer(b) && b.length > 100 && b.slice(0, 5).toString() === '%PDF-';
function saveProof(kind, id, buf, name, by) {
  if (!isPdf(buf)) { const e = new Error('Faqat PDF fayl yuklash mumkin.'); e.http = 400; throw e; }
  const file = (kind === 'tx' ? 'tx-' : 'p-') + id + '.pdf'; fs.writeFileSync(path.join(dir(), file), buf);
  return { file, size: buf.length, hash: sha(buf).slice(0, 16), name: String(name || 'tasdiq.pdf').slice(0, 120), by: by || '', t: Date.now() };
}
module.exports = { generate, schedule, idle, saveProof, dir, fileOf, isPdf };
