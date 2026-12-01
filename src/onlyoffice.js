'use strict';
/* BARLOS — ONLYOFFICE Docs (Document Server) bilan bog'lanish: hisobot Word (.docx) fayli saytning ichida Word kabi tahrirlanadi.
   Ishlash tartibi: BARLOS faylni beradi -> ONLYOFFICE tahrirlash oynasini ko'rsatadi -> "Saqlash" bosilganda ONLYOFFICE tayyor faylni
   BARLOS'ga qaytaradi (callback) -> BARLOS uni PDFga aylantiradi (ONLYOFFICE konvertatsiya xizmati orqali).
   .env:
     ONLYOFFICE_URL=https://office.sizning-domen.uz      ONLYOFFICE serveri manzili (brauzer shu manzilni ochadi)
     ONLYOFFICE_JWT_SECRET=...                          ONLYOFFICE dagi JWT_SECRET bilan bir xil
     ONLYOFFICE_INNER_URL=http://onlyoffice               (ixtiyoriy) BARLOS serveri ONLYOFFICE ga shu manzil orqali murojaat qiladi
     BARLOS_INNER_URL=http://app:3000                     (ixtiyoriy) ONLYOFFICE serveri BARLOS ga shu manzil orqali murojaat qiladi (Docker ichida)
     ONLYOFFICE_LANG=ru                                   tahrirlagich tili */
const crypto = require('crypto');
const db = require('./db');

const env = n => (process.env[n] || '').trim();
const bad = (m, code) => { const e = new Error(m); e.http = code || 400; return e; };
const trim = s => String(s || '').replace(/\/+$/, '');
const on = () => !!env('ONLYOFFICE_URL');
const pubUrl = () => trim(env('ONLYOFFICE_URL'));
const innerUrl = () => trim(env('ONLYOFFICE_INNER_URL') || env('ONLYOFFICE_URL'));
const secret = () => env('ONLYOFFICE_JWT_SECRET');

/* ---------- JWT (HS256) ---------- */
const b64 = b => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
function jwtSign(payload) { const h = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' })), p = b64(JSON.stringify(payload)); return h + '.' + p + '.' + b64(crypto.createHmac('sha256', secret()).update(h + '.' + p).digest()); }
function jwtVerify(tok) {
  const a = String(tok || '').split('.'); if (a.length !== 3) return null;
  const want = b64(crypto.createHmac('sha256', secret()).update(a[0] + '.' + a[1]).digest()), x = Buffer.from(want), y = Buffer.from(a[2]);
  if (x.length !== y.length || !crypto.timingSafeEqual(x, y)) return null;
  try { return JSON.parse(Buffer.from(a[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch (e) { return null; }
}
/* ONLYOFFICE -> BARLOS so'rovi imzosini tekshirish (JWT yoqilgan bo'lsa): token tanada yoki Authorization sarlavhasida */
function verifyIncoming(req) {
  if (!secret()) return true;
  const h = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const p = jwtVerify((req.body && req.body.token) || h); return !!p;
}

/* ---------- BARLOS fayllariga vaqtinchalik havolalar (ONLYOFFICE serveri kirishsiz oladi) ---------- */
function linkKey() { let c = db.get('ooCfg', 'main'); if (!c) { c = { id: 'main', k: crypto.randomBytes(32).toString('hex') }; db.put('ooCfg', c); } return c.k; }
const linkSig = (id, kind, exp) => crypto.createHmac('sha256', linkKey()).update(id + '|' + kind + '|' + exp).digest('hex').slice(0, 40);
const link = (base, path, id, kind, ttl) => { const exp = Date.now() + (ttl || 12 * 3600e3); return trim(base) + path + '/' + id + '?e=' + exp + '&t=' + linkSig(id, kind, exp); };
function linkOk(id, kind, q) { const exp = +q.e; if (!(exp > Date.now())) return false; const a = Buffer.from(String(q.t || '')), b = Buffer.from(linkSig(id, kind, exp)); return a.length === b.length && crypto.timingSafeEqual(a, b); }

/* ---------- ONLYOFFICE xizmatlariga so'rov ---------- */
async function call(path, body) {
  if (!on()) throw bad('ONLYOFFICE ulanmagan. .env faylida ONLYOFFICE_URL ni yozing (QOLLANMA.md).', 409);
  const o = Object.assign({}, body), headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (secret()) { headers.Authorization = 'Bearer ' + jwtSign({ payload: o }); o.token = jwtSign(o); }
  let r; try { r = await fetch(innerUrl() + path, { method: 'POST', headers, body: JSON.stringify(o) }); } catch (e) { throw bad('ONLYOFFICE bilan aloqa yo‘q: ' + e.message, 502); }
  if (!r.ok) throw bad('ONLYOFFICE xatosi (HTTP ' + r.status + ')' + (r.status === 403 ? ' — JWT sirlari mos kelmaydi' : ''), 502);
  try { return await r.json(); } catch (e) { throw bad('ONLYOFFICE javobi tushunarsiz.', 502); }
}
/* ONLYOFFICE qaytargan fayl manzilini ichki manzilga moslash (Docker'da tashqi domen ichkaridan ochilmasligi mumkin) */
function inner(url) { try { const u = new URL(url), i = new URL(innerUrl()); if (env('ONLYOFFICE_INNER_URL')) { u.protocol = i.protocol; u.host = i.host; } return u.toString(); } catch (e) { return url; } }
async function download(url) { let r; try { r = await fetch(inner(url)); } catch (e) { throw bad('ONLYOFFICE faylini olib bo‘lmadi: ' + e.message, 502); } if (!r.ok) throw bad('ONLYOFFICE faylini olib bo‘lmadi (HTTP ' + r.status + ').', 502); return Buffer.from(await r.arrayBuffer()); }

/* docx -> PDF */
async function toPdf(docxUrl, title) {
  const key = 'cv' + crypto.randomBytes(8).toString('hex');
  const j = await call('/ConvertService.ashx', { async: false, filetype: 'docx', key, outputtype: 'pdf', title: String(title || 'hisobot') + '.docx', url: docxUrl });
  if (j.error) throw bad('ONLYOFFICE PDF ga aylantira olmadi (xato ' + j.error + ').', 502);
  if (!j.endConvert || !j.fileUrl) throw bad('ONLYOFFICE PDF ga aylantirishni tugatmadi.', 502);
  return download(j.fileUrl);
}
/* ochiq tahrir sessiyasini majburan saqlash: ONLYOFFICE tayyor faylni callback orqali yuboradi */
const forcesave = key => call('/coauthoring/CommandService.ashx', { c: 'forcesave', key });

async function ping() { if (!on()) return false; try { const r = await fetch(innerUrl() + '/healthcheck'); return r.ok && /true/i.test(await r.text()); } catch (e) { return false; } }
const status = () => ({ on: on(), url: pubUrl(), jwt: !!secret() });

/* brauzerdagi tahrirlagich sozlamasi */
function editorConfig(o) {
  const cfg = {
    document: { fileType: 'docx', key: o.key, title: o.title + '.docx', url: o.fileUrl, permissions: { edit: true, download: false, print: true, review: false, comment: false, copy: true } },
    documentType: 'word',
    editorConfig: {
      mode: 'edit', lang: env('ONLYOFFICE_LANG') || 'ru', callbackUrl: o.callbackUrl, user: { id: String(o.user.id), name: o.user.name || o.user.email },
      customization: { autosave: false, forcesave: true, compactHeader: true, compactToolbar: false, chat: false, comments: false, help: false, feedback: false, hideRightMenu: true, plugins: false, about: false, goback: { blank: false } }
    },
    height: '100%', width: '100%'
  };
  if (secret()) cfg.token = jwtSign(cfg);
  return { api: pubUrl() + '/web-apps/apps/api/documents/api.js', config: cfg };
}

module.exports = { on, status, ping, secret, jwtSign, jwtVerify, verifyIncoming, link, linkOk, toPdf, forcesave, download, editorConfig, trim };
