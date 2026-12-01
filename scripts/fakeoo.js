'use strict';
/* Sinov uchun SOXTA ONLYOFFICE serveri (haqiqiysi emas): healthcheck, api.js, ConvertService (docx -> PDF), CommandService (forcesave -> callback).
   JWT (HS256) sarlavhasi va tanasi tekshiriladi — BARLOS yuborgan imzo noto'g'ri bo'lsa 403 qaytaradi. */
const http = require('http'), PDFDocument = require('pdfkit'), { unzipSync, zipSync, strToU8, strFromU8 } = require('fflate');
module.exports = function fakeOO(secretFn, verify) {
  const S = { sessions: {}, files: {}, log: [], n: 0 };
  const text = docx => { const x = strFromU8(unzipSync(new Uint8Array(docx))['word/document.xml']); return x.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&'); };
  S.edit = docx => { const z = unzipSync(new Uint8Array(docx)), x = strFromU8(z['word/document.xml']); z['word/document.xml'] = strToU8(x.replace(/<w:sectPr/, '<w:p><w:r><w:t>TUZATILDI-OO</w:t></w:r></w:p><w:sectPr')); return Buffer.from(zipSync(z)); };
  const pdf = t => new Promise(ok => { const d = new PDFDocument({ margins: { top: 40, left: 40, right: 40, bottom: 100 } }), b = []; d.on('data', c => b.push(c)); d.on('end', () => ok(Buffer.concat(b))); d.fontSize(10).text(t.slice(0, 6000)); d.end(); });
  S.server = http.createServer((req, res) => {
    const ch = []; req.on('data', c => ch.push(c)); req.on('end', async () => {
      const raw = Buffer.concat(ch), u = new URL(req.url, 'http://x'), send = (c, b, t) => { res.writeHead(c, { 'content-type': t || 'application/json' }); res.end(Buffer.isBuffer(b) || typeof b === 'string' ? b : JSON.stringify(b)); };
      S.log.push(req.method + ' ' + u.pathname);
      if (u.pathname === '/healthcheck') return send(200, 'true', 'text/plain');
      if (u.pathname.endsWith('/api.js')) return send(200, 'window.DocsAPI={DocEditor:function(){}};', 'text/javascript');
      if (u.pathname.startsWith('/files/')) return S.files[u.pathname] ? send(200, S.files[u.pathname], 'application/octet-stream') : send(404, {});
      let body = {}; try { body = JSON.parse(raw.toString() || '{}'); } catch (e) { /* bo'sh */ }
      if (secretFn()) {                       /* JWT: sarlavha {payload: body}, tana tokeni — butun tana */
        const h = String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''), a = verify(h), b = verify(body.token);
        if (!a || !b) return send(403, { error: 6 });
      }
      if (u.pathname === '/ConvertService.ashx') {
        const r = await fetch(body.url); if (!r.ok) return send(200, { error: -4 });
        const d = Buffer.from(await r.arrayBuffer()); if (d.slice(0, 2).toString() !== 'PK') return send(200, { error: -8 });
        const k = '/files/cv' + (++S.n) + '.pdf'; S.files[k] = await pdf(text(d)); S.lastText = text(d);
        return send(200, { endConvert: true, percent: 100, fileUrl: S.base + k });
      }
      if (u.pathname === '/coauthoring/CommandService.ashx') {
        const s = S.sessions[body.key]; if (body.c !== 'forcesave') return send(200, { error: 1 });
        if (!s) return send(200, { error: 1, key: body.key }); if (!s.edited) return send(200, { error: 4, key: body.key });
        const k = '/files/ed' + (++S.n) + '.docx'; S.files[k] = s.edited; s.edited = null;
        send(200, { error: 0, key: body.key });
        setTimeout(() => { const cb = { status: 6, key: body.key, url: S.base + k, users: ['1'] }, hd = { 'content-type': 'application/json' }; if (secretFn()) { hd.authorization = 'Bearer ' + S.sign({ payload: cb }); } fetch(s.callbackUrl, { method: 'POST', headers: hd, body: JSON.stringify(cb) }).then(r => { S.cbStatus = r.status; }); }, 150);
        return;
      }
      send(404, {});
    });
  });
  S.listen = () => new Promise(ok => S.server.listen(0, '127.0.0.1', () => { S.base = 'http://127.0.0.1:' + S.server.address().port; ok(S); }));
  return S;
};
