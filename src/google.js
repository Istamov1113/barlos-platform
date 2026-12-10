'use strict';
/* BARLOS — Google Drive: imzolangan PDF hujjatlar admin o'z Google hisobiga saqlanadi.
   QR kod shu Drive faylining havolasiga olib boradi, shuning uchun fayl "havola bilan hamma ochadi" qilib yuklanadi.
   Kirish: OAuth (bir marta "Google'ni ulash"). Ruxsat doirasi: faqat BARLOS o'zi yaratgan fayllar (drive.file).
   .env: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, PUBLIC_URL.  Sinov rejimi (faqat GOOGLE_MOCK=1): soxta Google. */
const crypto = require('crypto');
const db = require('./db');

const env = n => (process.env[n] || '').trim();
const bad = (m, code) => { const e = new Error(m); e.http = code || 400; return e; };
const mockOn = () => process.env.GOOGLE_MOCK === '1';
const cfg = () => db.get('gcfg', 'main');
/* Client ID / Secret: .env dan yoki saytdagi «Google'ni sozlash» oynasidan (bazada saqlanadi) */
const cred = () => { const c = db.get('gcfg', 'cred') || {}; return { id: env('GOOGLE_CLIENT_ID') || c.cid || '', secret: env('GOOGLE_CLIENT_SECRET') || c.secret || '', src: env('GOOGLE_CLIENT_ID') ? 'env' : (c.cid ? 'site' : '') }; };
const configured = () => { const c = cred(); return !!(c.id && c.secret); };
function saveCred(cid, secret) {
  cid = String(cid || '').trim(); secret = String(secret || '').trim();
  if (!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(cid)) throw bad('Client ID noto‘g‘ri. U «…apps.googleusercontent.com» bilan tugaydi.', 400);
  if (secret.length < 10 || /\s/.test(secret)) throw bad('Client secret noto‘g‘ri (odatda GOCSPX- bilan boshlanadi).', 400);
  db.put('gcfg', { id: 'cred', cid, secret, t: Date.now() }); tokC = { t: '', exp: 0 };
}
const ready = () => mockOn() || !!(cfg() && cfg().refresh);
const status = () => ({ on: ready(), configured: mockOn() || configured(), mock: mockOn(), src: cred().src, cid: cred().id, email: mockOn() ? 'sinov@example.test' : ((cfg() || {}).email || '') });
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- soxta Google (faqat sinov uchun) ---------- */
const mk = { files: new Map(), docs: new Map(), n: 0 };
const mock = {
  async newId() { return 'MOCKPDF' + (++mk.n); },
  async uploadPdf(name, buf, id) { mk.files.set(id, { name, buf }); return { id, link: 'https://drive.google.com/file/d/' + id + '/view' }; },
  file: id => (mk.files.get(id) || {}).buf,
  async createDoc(name, html) { const id = 'MOCKDOC' + (++mk.n); mk.docs.set(id, { name, html }); return { id, link: 'https://docs.google.com/document/d/' + id + '/edit' }; },
  async exportPdf(id) {
    const d = mk.docs.get(id); if (!d) throw bad('Google Docs hujjati topilmadi (o‘chirilgan bo‘lishi mumkin).', 404);
    const PDFDocument = require('pdfkit'), doc = new PDFDocument({ size: 'A4', margin: 72 }), chunks = []; doc.on('data', c => chunks.push(c));
    const done = new Promise(r => doc.on('end', r)); doc.fontSize(11).text(d.html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').slice(0, 3000)); doc.end(); await done; return Buffer.concat(chunks);
  },
  async deleteFile(id) { mk.files.delete(id); mk.docs.delete(id); }
};

/* ---------- haqiqiy Google ---------- */
/* GOOGLE_TEST_BASE — faqat sinov uchun: Google manzillari soxta serverga almashtiriladi */
const TB = () => env('GOOGLE_TEST_BASE'), AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const U = { token: () => TB() ? TB() + '/token' : 'https://oauth2.googleapis.com/token', drive: () => TB() ? TB() + '/drive/v3' : 'https://www.googleapis.com/drive/v3', up: () => TB() ? TB() + '/upload/drive/v3' : 'https://www.googleapis.com/upload/drive/v3', user: () => TB() ? TB() + '/userinfo' : 'https://www.googleapis.com/oauth2/v2/userinfo' };
let tokC = { t: '', exp: 0 };
async function gfetch(url, o) {
  let r; try { r = await fetch(url, o); } catch (e) { throw bad('Google bilan aloqa yo‘q: ' + e.message, 502); }
  if (!r.ok) { let m = ''; try { const j = await r.json(); m = (j.error && (j.error.message || j.error_description)) || j.error || ''; } catch (e) { /* javob JSON emas */ } throw bad('Google: ' + (m || ('HTTP ' + r.status)), r.status === 401 || r.status === 403 ? 502 : 502); }
  return r;
}
async function token() {
  if (tokC.t && Date.now() < tokC.exp - 60e3) return tokC.t;
  const c = cfg(); if (!c || !c.refresh) throw bad('Google ulanmagan. Hisobotlar sahifasida «Google’ni ulash» ni bosing.', 409);
  const r = await gfetch(U.token(), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: cred().id, client_secret: cred().secret, refresh_token: c.refresh, grant_type: 'refresh_token' }) });
  const j = await r.json(); tokC = { t: j.access_token, exp: Date.now() + (j.expires_in || 3000) * 1000 }; return tokC.t;
}
const auth = async () => ({ Authorization: 'Bearer ' + await token() });
function multipart(meta, type, data) {
  const b = 'brl' + crypto.randomBytes(8).toString('hex');
  return { ct: 'multipart/related; boundary=' + b, body: Buffer.concat([Buffer.from('--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + b + '\r\nContent-Type: ' + type + '\r\n\r\n'), Buffer.isBuffer(data) ? data : Buffer.from(data), Buffer.from('\r\n--' + b + '--')]) };
}
async function folder() {
  const c = cfg(), h = await auth();
  if (c.folder) { try { const j = await (await gfetch(U.drive() + '/files/' + c.folder + '?fields=id,trashed', { headers: h })).json(); if (!j.trashed) return c.folder; } catch (e) { /* papka o'chirilgan — yangisi yaratiladi */ } }
  const j = await (await gfetch(U.drive() + '/files?fields=id', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, h), body: JSON.stringify({ name: 'BARLOS hisobotlar', mimeType: 'application/vnd.google-apps.folder' }) })).json();
  c.folder = j.id; db.put('gcfg', c); return j.id;
}
const real = {
  async newId() { const j = await (await gfetch(U.drive() + '/files/generateIds?count=1&space=drive', { headers: await auth() })).json(); if (!j.ids || !j.ids[0]) throw bad('Google fayl raqami bermadi.', 502); return j.ids[0]; },
  async uploadPdf(name, buf, id) {
    const f = await folder(), m = multipart({ id, name, mimeType: 'application/pdf', parents: [f] }, 'application/pdf', buf);
    const j = await (await gfetch(U.up() + '/files?uploadType=multipart&fields=id', { method: 'POST', headers: Object.assign({ 'Content-Type': m.ct }, await auth()), body: m.body })).json();
    await gfetch(U.drive() + '/files/' + j.id + '/permissions', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, await auth()), body: JSON.stringify({ role: 'reader', type: 'anyone' }) });   /* QR kod ochilishi uchun */
    return { id: j.id, link: 'https://drive.google.com/file/d/' + j.id + '/view' };
  }
};
real.createDoc = async function (name, html) {
  const f = await folder(), m = multipart({ name, mimeType: 'application/vnd.google-apps.document', parents: [f] }, 'text/html', Buffer.from(html, 'utf8'));
  const j = await (await gfetch(U.up() + '/files?uploadType=multipart&fields=id', { method: 'POST', headers: Object.assign({ 'Content-Type': m.ct }, await auth()), body: m.body })).json();
  return { id: j.id, link: 'https://docs.google.com/document/d/' + j.id + '/edit' };
};
real.exportPdf = async function (id) { const r = await gfetch(U.drive() + '/files/' + id + '/export?mimeType=application%2Fpdf', { headers: await auth() }); return Buffer.from(await r.arrayBuffer()); };
real.deleteFile = async function (id) {
  let r; try { r = await fetch(U.drive() + '/files/' + id, { method: 'DELETE', headers: await auth() }); } catch (e) { throw bad('Google bilan aloqa yo‘q: ' + e.message, 502); }
  if (!r.ok && r.status !== 404) throw bad('Google faylni o‘chirmadi (' + r.status + ').', 502);
};
const api = () => { if (!ready()) throw bad('Google ulanmagan. Hisobotlar sahifasida «Google’ni ulash» ni bosing.', 409); return mockOn() ? mock : real; };

/* ---------- OAuth: "Google'ni ulash" ---------- */
function authUrl(redirect, uid) {
  if (!configured()) throw bad('Avval Google Client ID va Client secret ni kiriting (Hisobotlar sahifasidagi «Google» kartasida).', 409);
  const state = crypto.randomBytes(16).toString('hex'); db.put('gstate', { id: state, uid, exp: Date.now() + 10 * 60e3 });
  return AUTH + '?' + new URLSearchParams({ client_id: cred().id, redirect_uri: redirect, response_type: 'code', access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', scope: 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email', state }).toString();
}
async function callback(code, state, redirect, uid) {
  const st = db.get('gstate', String(state || '')); if (st) db.del('gstate', st.id);
  if (!st || st.exp < Date.now() || st.uid !== uid) throw bad('Ulanish so‘rovi eskirgan yoki noto‘g‘ri. Qaytadan urinib ko‘ring.', 400);
  const r = await gfetch(U.token(), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: String(code || ''), client_id: cred().id, client_secret: cred().secret, redirect_uri: redirect, grant_type: 'authorization_code' }) });
  const j = await r.json(); const old = cfg() || {}; if (!j.refresh_token && !old.refresh) throw bad('Google yangilash kalitini bermadi. Google hisobingiz sozlamalarida BARLOS ruxsatini o‘chirib, qayta ulang.', 400);
  let email = ''; try { email = (await (await gfetch(U.user(), { headers: { Authorization: 'Bearer ' + j.access_token } })).json()).email || ''; } catch (e) { /* email ixtiyoriy */ }
  tokC = { t: j.access_token, exp: Date.now() + (j.expires_in || 3000) * 1000 };
  db.put('gcfg', { id: 'main', refresh: j.refresh_token || old.refresh, email, folder: old.folder || '', t: Date.now() });
}
function disconnect() { db.del('gcfg', 'main'); tokC = { t: '', exp: 0 }; }

module.exports = {
  status, ready, authUrl, callback, disconnect, saveCred, forgetCred() { db.del('gcfg', 'cred'); },
  createDoc: async (n, h) => api().createDoc(n, h), exportPdf: async id => api().exportPdf(id), deleteFile: async id => api().deleteFile(id),
  newId: async () => api().newId(), uploadPdf: async (name, buf, id) => api().uploadPdf(name, buf, id), mockFile: id => mock.file(id), mockDoc: id => mk.docs.get(id)
};
