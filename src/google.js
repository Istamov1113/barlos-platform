'use strict';
/* BARLOS — Google Docs va Google Drive bilan ishlash (admin o'z Google hisobini ulaydi).
   Oqim: hisobot -> Google Docs hujjati (admin tahrirlaydi) -> PDF -> har betga QR -> PDF Google Drive'ga saqlanadi.
   Kirish: OAuth (bir marta "Google'ni ulash"). Ruxsat doirasi: faqat BARLOS o'zi yaratgan fayllar (drive.file).
   .env: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, PUBLIC_URL;  ixtiyoriy: GOOGLE_PUBLIC=1 (Drive PDF "havola bilan ochiladi").
   Sinov rejimi (faqat GOOGLE_MOCK=1): Google o'rniga xotiradagi soxta Google. */
const crypto = require('crypto');
const db = require('./db');
const DP = require('./docpdf');

const env = n => (process.env[n] || '').trim();
const bad = (m, code) => { const e = new Error(m); e.http = code || 400; return e; };
const mockOn = () => process.env.GOOGLE_MOCK === '1';
const cfg = () => db.get('gcfg', 'main');
const configured = () => !!(env('GOOGLE_CLIENT_ID') && env('GOOGLE_CLIENT_SECRET'));
const ready = () => mockOn() || !!(cfg() && cfg().refresh);
const status = () => ({ on: ready(), configured: mockOn() || configured(), mock: mockOn(), email: mockOn() ? 'sinov@example.test' : ((cfg() || {}).email || ''), isPublic: env('GOOGLE_PUBLIC') === '1' });
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- hisobot bloklari -> Google Docs'ga o'tadigan HTML ---------- */
function htmlFromBlocks(blocks, meta) {
  const out = ['<html><head><meta charset="utf-8"><title>' + esc((meta && meta.title) || 'Hisobot') + '</title></head><body style="font-family:Arial;font-size:10pt">'];
  blocks.forEach(b => {
    if (b.t === 'header') out.push('<p style="font-size:9pt;color:#B8902E"><b>BARLOS</b> · Investitsiya aktivlarining ishonchli boshqaruvchisi</p><h1 style="font-size:16pt">' + esc(b.title) + '</h1>' + (b.sub ? '<p style="color:#6B6350">' + esc(b.sub) + '</p>' : ''));
    else if (b.t === 'h2') out.push('<h2 style="font-size:12pt;color:#B8902E">' + esc(b.text) + '</h2>');
    else if (b.t === 'note') out.push('<p style="font-size:8pt;color:' + (b.col || '#6B6350') + '">' + esc(b.text).replace(/\n/g, '<br>') + '</p>');
    else if (b.t === 'kv') out.push('<table style="border-collapse:collapse">' + b.pairs.map(p => '<tr><td style="color:#6B6350;padding:2px 8px 2px 0">' + esc(p[0]) + '</td><td><b' + (p[2] ? ' style="color:' + p[2] + '"' : '') + '>' + esc(p[1]) + '</b></td></tr>').join('') + '</table><p></p>');
    else if (b.t === 'table') {
      const al = c => c.a === 'r' ? 'right' : c.a === 'c' ? 'center' : 'left', fs = ((b.opt && b.opt.fs) || 8) + 1;
      out.push('<table style="border-collapse:collapse;width:100%;font-size:' + fs + 'pt" border="1" cellpadding="3"><tr>' + b.cols.map(c => '<td style="background:#15120B;color:#FFFFFF;text-align:' + al(c) + '"><b>' + esc(c.h) + '</b></td>').join('') + '</tr>' +
        b.rows.map(r => { const cells = Array.isArray(r) ? r : r.cells, o = Array.isArray(r) ? {} : r; return '<tr>' + cells.map((c, i) => '<td style="text-align:' + al(b.cols[i] || {}) + (o.shade ? ';background:#F6F1E3' : '') + (o.color ? ';color:' + o.color : '') + '">' + (o.b ? '<b>' + esc(c) + '</b>' : esc(c)) + '</td>').join('') + '</tr>'; }).join('') + '</table><p></p>');
    } else if (b.t === 'sign') out.push('<p><br></p><table style="width:100%"><tr>' + b.who.map(w => '<td style="border-top:1px solid #666;color:#6B6350;font-size:8pt">' + esc(w) + '</td><td>&nbsp;&nbsp;&nbsp;&nbsp;</td>').join('') + '</tr></table>');
  });
  return out.join('\n') + '</body></html>';
}

/* ---------- soxta Google (faqat sinov uchun) ---------- */
const mk = { docs: new Map(), files: new Map(), n: 0 };
const mock = {
  async createDoc(title, html, ctx) { const id = 'MOCKDOC' + (++mk.n); mk.docs.set(id, { title, html, blocks: JSON.parse(JSON.stringify(ctx.blocks)), meta: ctx.meta }); return { id, url: 'https://docs.google.com/document/d/' + id + '/edit' }; },
  async exportPdf(id) { const d = mk.docs.get(id); if (!d) throw bad('Google hujjati topilmadi.', 404); return DP.render(d.blocks, d.meta, { reserve: true, blank: true }); },
  async uploadPdf(name, buf) { const id = 'MOCKPDF' + (++mk.n); mk.files.set(id, { name, size: buf.length }); return { id, link: 'https://drive.google.com/file/d/' + id + '/view' }; },
  edit(id, fn) { fn(mk.docs.get(id).blocks); }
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
  const r = await gfetch(U.token(), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), refresh_token: c.refresh, grant_type: 'refresh_token' }) });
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
  async createDoc(title, html) {
    const f = await folder(), m = multipart({ name: title, mimeType: 'application/vnd.google-apps.document', parents: [f] }, 'text/html; charset=UTF-8', html);
    const j = await (await gfetch(U.up() + '/files?uploadType=multipart&fields=id', { method: 'POST', headers: Object.assign({ 'Content-Type': m.ct }, await auth()), body: m.body })).json();
    return { id: j.id, url: 'https://docs.google.com/document/d/' + j.id + '/edit' };
  },
  async exportPdf(id) { const r = await gfetch(U.drive() + '/files/' + encodeURIComponent(id) + '/export?mimeType=application%2Fpdf', { headers: await auth() }); return Buffer.from(await r.arrayBuffer()); },
  async uploadPdf(name, buf) {
    const f = await folder(), m = multipart({ name, mimeType: 'application/pdf', parents: [f] }, 'application/pdf', buf);
    const j = await (await gfetch(U.up() + '/files?uploadType=multipart&fields=id,webViewLink', { method: 'POST', headers: Object.assign({ 'Content-Type': m.ct }, await auth()), body: m.body })).json();
    if (env('GOOGLE_PUBLIC') === '1') await gfetch(U.drive() + '/files/' + j.id + '/permissions', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, await auth()), body: JSON.stringify({ role: 'reader', type: 'anyone' }) });
    return { id: j.id, link: j.webViewLink || ('https://drive.google.com/file/d/' + j.id + '/view') };
  }
};
const api = () => { if (!ready()) throw bad('Google ulanmagan. Hisobotlar sahifasida «Google’ni ulash» ni bosing.', 409); return mockOn() ? mock : real; };

/* ---------- OAuth: "Google'ni ulash" ---------- */
function authUrl(redirect, uid) {
  if (!configured()) throw bad('Avval .env fayliga GOOGLE_CLIENT_ID va GOOGLE_CLIENT_SECRET yozing (qo‘llanmaga qarang).', 409);
  const state = crypto.randomBytes(16).toString('hex'); db.put('gstate', { id: state, uid, exp: Date.now() + 10 * 60e3 });
  return AUTH + '?' + new URLSearchParams({ client_id: env('GOOGLE_CLIENT_ID'), redirect_uri: redirect, response_type: 'code', access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', scope: 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email', state }).toString();
}
async function callback(code, state, redirect, uid) {
  const st = db.get('gstate', String(state || '')); if (st) db.del('gstate', st.id);
  if (!st || st.exp < Date.now() || st.uid !== uid) throw bad('Ulanish so‘rovi eskirgan yoki noto‘g‘ri. Qaytadan urinib ko‘ring.', 400);
  const r = await gfetch(U.token(), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: String(code || ''), client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), redirect_uri: redirect, grant_type: 'authorization_code' }) });
  const j = await r.json(); const old = cfg() || {}; if (!j.refresh_token && !old.refresh) throw bad('Google yangilash kalitini bermadi. Google hisobingiz sozlamalarida BARLOS ruxsatini o‘chirib, qayta ulang.', 400);
  let email = ''; try { email = (await (await gfetch(U.user(), { headers: { Authorization: 'Bearer ' + j.access_token } })).json()).email || ''; } catch (e) { /* email ixtiyoriy */ }
  tokC = { t: j.access_token, exp: Date.now() + (j.expires_in || 3000) * 1000 };
  db.put('gcfg', { id: 'main', refresh: j.refresh_token || old.refresh, email, folder: old.folder || '', t: Date.now() });
}
function disconnect() { db.del('gcfg', 'main'); tokC = { t: '', exp: 0 }; }

module.exports = {
  status, ready, authUrl, callback, disconnect, htmlFromBlocks,
  createDoc: async (title, blocks, meta) => api().createDoc(title, htmlFromBlocks(blocks, meta), { blocks, meta }),
  exportPdf: async id => api().exportPdf(id), uploadPdf: async (name, buf) => api().uploadPdf(name, buf), mockEdit: (id, fn) => mock.edit(id, fn)
};
