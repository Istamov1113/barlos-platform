'use strict';
/* BARLOS — "elektron imzo kodi". Har bir foydalanuvchiga (mijoz va administrator) alohida, takrorlanmaydigan kod beriladi.
   Bu parol EMAS: faqat hujjatni imzolash uchun. Kod bazada ochiq saqlanmaydi (HMAC), foydalanuvchiga faqat bir marta ko'rsatiladi.
   Ochiq "Imzo ID" (ES-XXXXXXXX) esa QR kodda ko'rinadi — u kod emas, faqat belgi. */
const crypto = require('crypto');
const db = require('./db');
const AL = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const rnd = n => { let s = ''; const b = crypto.randomBytes(n); for (let i = 0; i < n; i++) s += AL[b[i] % AL.length]; return s; };
function secret() {
  let r = db.db.prepare('SELECT v FROM meta WHERE k=?').get('esign_secret');
  if (!r) { const v = crypto.randomBytes(32).toString('hex'); db.db.prepare('INSERT INTO meta(k,v) VALUES(?,?)').run('esign_secret', v); return v; }
  return r.v;
}
const norm = k => String(k || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const hash = k => crypto.createHmac('sha256', secret()).update(norm(k)).digest('hex');
const fmt = s => s.match(/.{1,4}/g).join('-');
const get = uid => db.get('esign', uid) || null;
const pub = uid => { const r = get(uid); return r ? { has: true, serial: r.serial, t: r.t, n: r.n || 1 } : { has: false }; };
/* yangi kod: boshqa hech kimning kodi bilan (ham Imzo ID bilan) mos kelmasligi tekshiriladi; eskisi bekor bo'ladi */
function issue(uid) {
  const all = db.all('esign'), used = new Set(all.map(r => r.h)), ser = new Set(all.map(r => r.serial));
  let key, h, serial; do { key = rnd(12); h = hash(key); } while (used.has(h));
  do { serial = 'ES-' + rnd(8); } while (ser.has(serial));
  const prev = get(uid); db.put('esign', { id: uid, serial, h, t: Date.now(), n: (prev && prev.n || 0) + 1 });
  return { key: fmt(key), serial };
}
const bad = {};   /* noto'g'ri urinishlar: 5 tadan keyin 10 daqiqa kutish */
function check(uid, key) {
  const r = get(uid); if (!r) return false; const b = bad[uid] || { n: 0, until: 0 };
  if (b.until > Date.now()) { const e = new Error('Juda ko‘p noto‘g‘ri urinish. Bir necha daqiqadan keyin qayta urinib ko‘ring.'); e.http = 429; throw e; }
  const a = Buffer.from(hash(key)), c = Buffer.from(r.h), ok = a.length === c.length && crypto.timingSafeEqual(a, c);
  if (ok) { delete bad[uid]; return true; }
  b.n++; if (b.n >= 5) { b.until = Date.now() + 10 * 60e3; b.n = 0; } bad[uid] = b; return false;
}
module.exports = { issue, check, pub, get, fmt, norm };
