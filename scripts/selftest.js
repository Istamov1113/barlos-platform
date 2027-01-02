'use strict';
/* API sinovi: serverni vaqtincha bazada ishga tushirib, asosiy oqimni tekshiradi.  npm test */
const path = require('path'), os = require('os'), fs = require('fs');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'barlos-test-'));
process.env.EXCH_MOCK = '1'; process.env.GOOGLE_MOCK = '1'; process.env.PAY_MOCK = '1'; process.env.ADMIN_PASSWORD = 'AdminParol123'; process.env.ADMIN_EMAIL = 'eldoristamov381@gmail.com';
const { app } = require('../server.js'); const auth = require('../src/auth');
if (!auth.find(process.env.ADMIN_EMAIL)) auth.createUser({ email: process.env.ADMIN_EMAIL, name: 'Administrator', password: process.env.ADMIN_PASSWORD, verified: true });
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('XATO:', m); } };
const srv = app.listen(0, async () => {
  const base = 'http://127.0.0.1:' + srv.address().port;
  function mk() { let ck = ''; const f = async (m, u, b, h) => { const r = await fetch(base + u, { method: m, headers: Object.assign({ 'content-type': 'application/json', cookie: ck }, h || {}), body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0]; let j = {}; try { j = await r.json(); } catch (e) { } return { s: r.status, j }; }; f.ck = () => ck; return f; }
  const adm = mk(), cl = mk(), cl2 = mk(), cl3 = mk(), cl4 = mk();
  try {
    let r = await adm('POST', '/api/login', { email: 'x@y.uz', password: 'noto‘g‘ri123' }); ok(r.s === 401, 'noto‘g‘ri login');
    r = await adm('POST', '/api/register', { email: process.env.ADMIN_EMAIL, password: 'Parol12345', name: 'X' }); ok(r.s === 400, 'admin emailni qayta ro‘yxatdan o‘tkazib bo‘lmaydi: ' + r.s);
    r = await adm('POST', '/api/login', { email: 'ELDORISTAMOV381@gmail.com', password: process.env.ADMIN_PASSWORD }); ok(r.s === 200, 'admin login');
    r = await adm('GET', '/api/state'); ok(r.j.me.role === 'admin', 'admin roli'); ok(r.j.assets.length === 0, 'aktivlar bo‘sh'); ok(r.j.tx.length === 0, 'tranzaksiyalar bo‘sh');
    r = await cl('POST', '/api/register', { email: 'mijoz@test.uz', password: 'Mijoz12345', name: 'Mijoz Bir', agree: true }); ok(r.s === 200, 'mijoz ro‘yxatdan o‘tdi');
    r = await cl2('POST', '/api/register', { email: 'mijoz2@test.uz', password: 'Mijoz12345', name: 'Mijoz Ikki', agree: true }); 
    r = await cl2('GET', '/api/state'); ok(r.s === 200, 'mijoz2 kirdi');
    r = await cl('GET', '/api/state'); ok(r.j.me.role === 'client' && r.j.accounts.length === 1, 'mijoz hisobi avtomatik'); const acc1 = r.j.accounts[0].id;
    r = await cl('POST', '/api/assets', { sym: 'X', group: 'kripto', curr: 'USD' }); ok(r.s === 403, 'mijoz aktiv qo‘sha olmaydi');
    r = await adm('POST', '/api/settings', { fx: { USD: 12000 }, fxAuto: false }); ok(r.s === 200, 'kurs');
    r = await adm('POST', '/api/settings', { ext: 'xxx' }); ok(r.s === 400, 'noto‘g‘ri ma‘lumot rejimi rad etiladi'); r = await adm('POST', '/api/settings', { ext: 'jonli' }); ok(r.s === 200, 'jonli rejim'); r = await adm('GET', '/api/state'); ok(r.j.settings.ext === 'jonli', 'rejim holatda ko‘rinadi'); r = await adm('POST', '/api/settings', { ext: 'kesh' }); ok(r.s === 200, 'kesh rejimi');
    r = await adm('GET', '/api/pricehist'); ok(r.s === 200 && r.j.p && typeof r.j.now === 'number', 'narx tarixi (serverdan, tashqi so‘rovsiz)'); r = await cl('GET', '/api/pricehist'); ok(r.s === 200, 'mijoz narx tarixini ko‘ra oladi');
    r = await adm('POST', '/api/assets', { sym: 'UZS', name: 'So‘m', group: 'naqd', curr: 'UZS', price: 1 }); ok(r.s === 200, 'UZS aktiv');
    r = await adm('POST', '/api/assets', { sym: 'BTC', name: 'Bitcoin', group: 'kripto', curr: 'USD', price: 80000, target: 10, src: { type: 'bitget', ref: 'BTCUSDT' } }); ok(r.s === 200, 'BTC aktiv');
    r = await adm('POST', '/api/assets', { sym: 'UZNF', name: 'UZNF', group: 'milliy', curr: 'UZS', price: 6600, target: 5 }); ok(r.s === 200, 'UZNF aktiv');
    let st = await adm('GET', '/api/state'); const A = {}; st.j.assets.forEach(a => A[a.sym] = a.id);
    r = await adm('POST', '/api/assets', { sym: 'USDT', name: 'Tether', group: 'naqd', curr: 'USD', price: 1 }); ok(r.s === 200, 'USDT aktiv');
    st = await adm('GET', '/api/state'); st.j.assets.forEach(a => A[a.sym] = a.id);
    r = await adm('POST', '/api/tx', { acc: acc1, aid: A.UZS, type: 'DEPOZIT', amount: 10000000, price: 1 }); ok(r.s === 200, 'depozit: ' + JSON.stringify(r.j));
    r = await adm('POST', '/api/tx', { acc: acc1, aid: A.BTC, type: 'BUY', amount: 0.001, price: 80000 }); ok(r.s === 400 && /USDT/.test(r.j.error), 'BUY: USDT yo‘q, UZS ga tegmaydi: ' + JSON.stringify(r.j));
    r = await adm('POST', '/api/transfers/preview', { from: A.UZS, to: A.USDT, total: 6000000, unit: 'from', accs: [acc1], rate: 12000 }); ok(r.s === 200 && Math.abs(r.j.rows[0].to - 500) < 1e-6, 'o‘tkazma preview: ' + JSON.stringify(r.j));
    r = await adm('POST', '/api/transfers', { from: A.UZS, to: A.USDT, total: 6000000, unit: 'from', accs: [acc1], rate: 12000 }); ok(r.s === 200, 'o‘tkazma: ' + JSON.stringify(r.j));
    r = await adm('POST', '/api/tx', { acc: acc1, aid: A.BTC, type: 'BUY', amount: 0.005, price: 80000 }); ok(r.s === 200, 'BUY USDT dan: ' + JSON.stringify(r.j)); const buyId = r.j.id;
    r = await adm('POST', '/api/tx', { acc: acc1, aid: A.BTC, type: 'SELL', amount: 5, price: 80000 }); ok(r.s === 400, 'ortiqcha SELL rad');
    r = await adm('POST', '/api/tx', { acc: acc1, aid: A.BTC, type: 'BUY', amount: 100, price: 80000 }); ok(r.s === 400, 'USDT yetmaydi');
    st = await cl('GET', '/api/state'); ok(st.j.tx.length === 3, 'mijoz o‘z tranzaksiyalarini ko‘radi: ' + st.j.tx.length); ok(!st.j.users && !st.j.signals && !st.j.audit, 'mijozga admin ma’lumoti berilmaydi');
    const st2 = await cl2('GET', '/api/state'); ok(st2.j.tx.length === 0 && st2.j.accounts.length === 1, 'boshqa mijoz ko‘rmaydi');
    const Core = require('../public/core.js'); let S = { fx: { USD: 12000 }, assets: st.j.assets, accounts: st.j.accounts, tx: st.j.tx }, V = Core.view(S, S.accounts[0]);
    const q = sym => (V.items.filter(i => i.x.sym === sym)[0] || { qty: 0 }).qty;
    ok(Math.abs(q('UZS') - 4000000) < 1e-6, 'UZS: faqat o‘tkazma ayirdi: ' + q('UZS')); ok(Math.abs(q('USDT') - 100) < 1e-6, 'USDT: ' + q('USDT')); ok(Math.abs(q('BTC') - 0.005 * 0.999) < 1e-9, 'BTC miqdori'); 
    ok(Math.abs(V.T - (4000000 + 100 * 12000 + 0.004995 * 80000 * 12000)) < 1, 'jami qiymat: ' + V.T);
    /* tahrirlash va bekor qilish */
    r = await cl('POST', '/api/tx/' + buyId + '/edit', { price: 79000, reason: 'x yy' }); ok(r.s === 403, 'mijoz tahrirlay olmaydi');
    r = await adm('POST', '/api/tx/' + buyId + '/edit', { price: 79000 }); ok(r.s === 400, 'sababsiz tahrir rad');
    r = await adm('POST', '/api/tx/' + buyId + '/edit', { price: 79000, reason: 'narx xatosi' }); ok(r.s === 200, 'tahrir: ' + JSON.stringify(r.j));
    r = await adm('POST', '/api/tx/' + buyId + '/edit', { amount: 1000, reason: 'katta' }); ok(r.s === 400, 'USDT yetmay qolsa tahrir rad');
    r = await adm('POST', '/api/tx/' + buyId + '/void', { reason: 'xato kiritilgan' }); ok(r.s === 200, 'void');
    st = await cl('GET', '/api/state'); ok(st.j.tx.every(t => t.status === 'Bajarildi') && st.j.tx.length === 2, 'mijozda bekor qilinganlar ko‘rinmaydi');
    st = await adm('GET', '/api/state'); ok(st.j.tx.some(t => t.status !== 'Bajarildi') && st.j.tx.filter(t => t.id === buyId)[0].edits.length === 1, 'admin bekor va tahrir tarixini ko‘radi');
    r = await adm('POST', '/api/tx', { acc: acc1, aid: A.BTC, type: 'BUY', amount: 0.005, price: 80000 }); ok(r.s === 200, 'qayta BUY');
    r = await adm('POST', '/api/settings', { trade: 'real' }); ok(r.s === 200, 'haqiqiy birja rejimi (sinov uchun soxta birjalar bilan)');
    /* signal -> order */
    r = await adm('POST', '/api/signals', { aid: A.BTC, side: 'SELL', price: 80000 }); ok(r.s === 200, 'signal: ' + JSON.stringify(r.j));
    st = await adm('GET', '/api/state'); ok(st.j.orders.length === 1 && st.j.signals.length === 1, 'order yaratildi'); const ord = st.j.orders[0]; ok(ord.status === 'Kutilmoqda' && ord.stage === 'Signal', 'order Signal bosqichida: ' + ord.status + '/' + ord.stage);
    ok(ord.ex === 'Bitget' && Array.isArray(st.j.exch) && st.j.exch.some(e => e.id === 'Binance' && e.ready === false), 'birja nomi va API holati: ' + ord.ex);
    /* Signal bosqichi: admin birja/narx/hajmni o'zgartiradi */
    r = await cl('POST', '/api/orders/' + ord.id + '/edit', { ex: 'Binance' }); ok(r.s === 403, 'mijoz order o‘zgartira olmaydi');
    r = await adm('POST', '/api/orders/' + ord.id + '/edit', { ex: 'Jet.uz' }); ok(r.s === 400, 'aktivga mos kelmaydigan birja rad etiladi: ' + r.s);
    r = await adm('POST', '/api/orders/' + ord.id + '/edit', { ex: 'Binance' }); ok(r.s === 200, 'birja Binance ga o‘zgartirildi: ' + JSON.stringify(r.j));
    r = await adm('POST', '/api/orders/' + ord.id + '/send', {}); ok(r.s === 400 && /API ulanmagan/.test(r.j.error), 'kalitsiz Binance ga yuborilmaydi: ' + JSON.stringify(r.j));
    st = await adm('GET', '/api/state'); const txN = st.j.tx.length; ok(st.j.orders[0].stage === 'Signal', 'xatoda Signal bosqichida qoladi');
    r = await adm('POST', '/api/orders/' + ord.id + '/edit', { price: 79000, qty: 999 }); ok(r.s === 400, 'hisoblangan hajmdan oshiq hajm rad etiladi: ' + JSON.stringify(r.j));
    const tot0 = st.j.orders[0].pr.tot; r = await adm('POST', '/api/orders/' + ord.id + '/edit', { ex: 'Mock', price: 79000, qty: tot0 / 2 }); ok(r.s === 200, 'narx va hajm o‘zgartirildi: ' + JSON.stringify(r.j));
    st = await adm('GET', '/api/state'); ok(st.j.orders[0].price === 79000 && Math.abs(st.j.orders[0].pr.ord - tot0 / 2) < 1e-4 && st.j.orders[0].ex === 'Mock', 'hisob-kitob qayta bajarildi: ' + st.j.orders[0].pr.ord + ' / ' + tot0);
    const plan = st.j.orders[0].pr.rows.filter(z => z.alloc > 0);
    r = await adm('POST', '/api/orders/' + ord.id + '/send', {}); ok(r.s === 200 && r.j.result === 'order', 'order birjaga yuborildi: ' + JSON.stringify(r.j));
    st = await adm('GET', '/api/state'); ok(st.j.orders[0].stage === 'Order' && st.j.orders[0].status === 'Birjada' && st.j.orders[0].xid, 'Order bosqichi: ' + st.j.orders[0].stage);
    ok(st.j.tx.length === txN, 'Order bosqichida mijozga bitim yozilmaydi');
    r = await adm('POST', '/api/orders/' + ord.id + '/edit', { price: 1 }); ok(r.s === 400, 'Order bosqichida o‘zgartirib bo‘lmaydi');
    r = await adm('POST', '/api/orders/' + ord.id + '/cancel', {}); ok(r.s === 404 || r.s === 400, 'Order bosqichida bekor qilib bo‘lmaydi: ' + r.s);
    r = await adm('POST', '/api/orders/' + ord.id + '/send', {}); ok(r.s === 404, 'ikkinchi marta yuborib bo‘lmaydi');
    r = await adm('POST', '/api/orders/poll', {}); ok(r.s === 200 && r.j.n === 1 && r.j.done === 0, 'birja tekshiruvi (qisman): ' + JSON.stringify(r.j));
    st = await adm('GET', '/api/state'); ok(st.j.orders[0].stage === 'Order' && st.j.orders[0].xf.filled > 0, 'qisman bajarilish Order bosqichida ko‘rinadi'); ok(st.j.tx.length === txN, 'qisman holatda hali bitim yo‘q');
    r = await cl('POST', '/api/orders/poll', {}); ok(r.s === 403, 'mijoz birja tekshiruvini ishga tushira olmaydi');
    r = await adm('POST', '/api/orders/poll', {}); ok(r.s === 200 && r.j.done === 1, 'birja tekshiruvi (to‘liq): ' + JSON.stringify(r.j));
    st = await adm('GET', '/api/state'); const fo = st.j.orders[0]; ok(fo.stage === 'Yakunlangan' && fo.status === 'Bajarilgan' && fo.fill && !fo.fill.manual, 'Yakunlangan bosqichi (API tasdiqlagan)'); const blk = st.j.tx.filter(t => t.blk === fo.blk); ok(blk.length >= 1, 'umumiy bitim yozuvlari');
    ok(blk.every(t => t.ex === 'Mock' && Math.abs(t.price - 79079) < 1e-6 && t.type === 'SELL'), 'bitim haqiqiy bajarilgan narx va birja bilan yozildi: ' + JSON.stringify(blk.map(t => [t.ex, t.price])));
    ok(Math.abs(blk.reduce((q, t) => q + t.amount, 0) - fo.fill.qty) < 1e-6 && Math.abs(fo.fill.qty - fo.pr.ord) < 1e-6, 'mijozlarga taqsimot bajarilgan hajmga teng');
    r = await adm('POST', '/api/orders/poll', {}); ok(r.s === 200 && r.j.n === 0, 'yakunlangan order qayta tekshirilmaydi'); st = await adm('GET', '/api/state'); ok(st.j.tx.filter(t => t.blk === fo.blk).length === blk.length && st.j.tx.length === txN + blk.length, 'ikki marta yozilmadi');
    r = await adm('POST', '/api/exchanges/test', { id: 'Binance' }); ok(r.s === 400 && /kalit/.test(r.j.error), 'ulanish tekshiruvi: kalit yo‘q xabari');
    r = await adm('POST', '/api/exchanges/test', { id: 'Mock' }); ok(r.s === 200, 'sinov birjasi ulanishi');
    /* API'siz birja (Jet.uz): qo'lda tasdiq -> Yakunlangan (qo'lda belgi bilan) */
    { const un = st.j.assets.filter(a => a.sym === 'UZNF')[0]; r = await adm('POST', '/api/signals', { aid: un.id, side: 'BUY', price: 6600 }); ok(r.s === 200, 'milliy aktiv signali');
      st = await adm('GET', '/api/state'); const uo = st.j.orders.filter(o => o.sym === 'UZNF')[0]; ok(uo && uo.ex === 'Jett.uz' && uo.stage === 'Signal', 'Jett.uz birjasi ko‘rinadi');
      if (uo.pr.state === 'fill') { r = await adm('POST', '/api/orders/' + uo.id + '/send', { price: 6650 }); ok(r.s === 200, 'API siz birja qo‘lda tasdiqlandi: ' + JSON.stringify(r.j)); st = await adm('GET', '/api/state'); const u2 = st.j.orders.filter(o => o.id === uo.id)[0]; ok(u2.stage === 'Yakunlangan' && u2.fill.manual === true, 'qo‘lda tasdiq belgisi'); }
      else { r = await adm('POST', '/api/orders/' + uo.id + '/cancel', {}); ok(r.s === 200, 'kam hajmli signal bekor qilindi'); st = await adm('GET', '/api/state'); ok(st.j.orders.filter(o => o.id === uo.id)[0].stage === 'Bekor', 'bekor -> Bekor bosqichi'); } }
    /* avto rejim: API ulangan birjada order o'zi joylanadi */
    r = await adm('POST', '/api/settings', { autoRel: true }); r = await adm('POST', '/api/orders/' + ord.id + '/edit', { ex: 'Bitget' }); ok(r.s === 404 || r.s === 400, 'yakunlangan orderni o‘zgartirib bo‘lmaydi'); r = await adm('POST', '/api/settings', { autoRel: false });
    /* havola shabloni: STK/BND avtomatik, {type}; Bitget zaxira manba; 429 */
    { const T = 'https://uzse.uz/isu_infos/STK/export?isu_cd={isin}&from={from}&to={to}&k={type}', f = (g, ref) => require('../server.js').fillTpl(T, { group: g, sym: 'X', src: { type: 'uzse', ref } }, new Date(Date.UTC(2026, 0, 5)), new Date(Date.UTC(2026, 10, 4)));
      ok(/isu_infos\/STK\/export\?isu_cd=UZ7037560008&from=05.01.2026&to=04.11.2026&k=STK$/.test(f('milliy', 'UZ7037560008')), 'aksiya havolasi: ' + f('milliy', 'UZ7037560008'));
      ok(/isu_infos\/BND\/export.*k=BND$/.test(f('obligatsiya', 'UZ6058977AD2')), 'obligatsiya havolasi: ' + f('obligatsiya', 'UZ6058977AD2')); }
    { const src = require('../src/sources'), of = global.fetch; let calls = [];
      global.fetch = async (u) => { calls.push(String(u)); if (/bitget/.test(u)) { const e = new TypeError('fetch failed'); e.cause = { code: 'ENOTFOUND' }; throw e; } if (/binance\.com\/api\/v3\/ticker/.test(u)) return { ok: true, status: 200, headers: { get: () => null }, json: async () => [{ symbol: 'BTCUSDT', price: '81000.5' }] }; throw new TypeError('fetch failed'); };
      const o = await src.refreshAll([{ id: 'x1', src: { type: 'bitget', ref: 'BTCUSDT' } }, { id: 'x2', src: { type: 'bitget', ref: 'RMSFTUSDT' } }]);
      ok(o.x1 && o.x1.price === 81000.5, 'Bitget ishlamasa zaxira manba: ' + JSON.stringify(o.x1)); ok(o.x2.error && /ENOTFOUND/.test(o.x2.error), 'xato sababi ko‘rinadi: ' + (o.x2.error || '').slice(0, 160));
      global.fetch = async () => ({ ok: false, status: 429, headers: { get: () => '1' } }); let em = ''; try { await src.http('https://uzse.uz/x', { tries: 1 }); } catch (e) { em = e.message; } ok(/429/.test(em), '429 aniqlanadi');
      global.fetch = of; }
    /* SIMULYATSIYA: API kalitsiz, haqiqiy bozorga chiqmasdan, avtomatik bajariladi */
    r = await adm('POST', '/api/settings', { trade: 'xxx' }); ok(r.s === 400, 'noto‘g‘ri savdo rejimi rad etiladi');
    r = await adm('POST', '/api/settings', { trade: 'sim', autoRel: false }); ok(r.s === 200, 'simulyatsiya yoqildi');
    { const bt0 = (await adm('GET', '/api/state')).j.assets.filter(x => x.sym === 'BTC')[0]; r = await adm('POST', '/api/signals', { aid: bt0.id, side: 'BUY', price: 79000 }); const st0 = await adm('GET', '/api/state'), o0 = st0.j.orders.filter(o => o.id === r.j.order)[0];
      ok(r.s === 200 && o0 && o0.stage === 'Signal' && !o0.sim, 'avtomatik o‘chiq: order Orderlar bo‘limida tuzatish uchun kutadi'); r = await adm('POST', '/api/orders/' + o0.id + '/send', {}); ok(r.s === 200, 'qo‘lda yuborilsa simulyatsiyada bajariladi'); const o1 = (await adm('GET', '/api/state')).j.orders.filter(o => o.id === o0.id)[0]; ok(o1.stage === 'Yakunlangan' && o1.sim === true, 'qo‘lda yuborilgan order Yakunlangan'); }
    r = await adm('POST', '/api/settings', { autoRel: true }); ok(r.s === 200, 'avtomatik bozorga chiqarish yoqildi'); st = await adm('GET', '/api/state'); ok(st.j.settings.sim === true, 'simulyatsiya holatda ko‘rinadi');
    { const bt = st.j.assets.filter(x => x.sym === 'BTC')[0], nTx = st.j.tx.length, nOrd = st.j.orders.length; delete process.env.BINANCE_API_KEY; delete process.env.BITGET_API_KEY;
      r = await adm('POST', '/api/signals', { aid: bt.id, side: 'BUY', price: 79000 }); ok(r.s === 200 && /simulyatsiya/i.test(r.j.msg), 'signal simulyatsiyada avtomatik bajarildi: ' + JSON.stringify(r.j));
      st = await adm('GET', '/api/state'); const so = st.j.orders.filter(o => o.id === r.j.order)[0];
      ok(so && so.stage === 'Yakunlangan' && so.status === 'Bajarilgan' && so.sim === true && !so.xid, 'order Yakunlangan, birjaga yuborilmagan (xid yo‘q)');
      ok(st.j.orders.length === nOrd + 1 && st.j.tx.length > nTx && st.j.tx.some(t => t.blk && t.blk === so.blk), 'bitim mijozlar hisobiga yozildi');
      await require('../src/tradedoc').idle(); { const ro = await fetch(base + '/api/orders/' + so.id + '/pdf', { headers: { cookie: adm.ck() } }); const bb = Buffer.from(await ro.arrayBuffer());
        ok(ro.status === 200 && bb.slice(0, 5).toString() === '%PDF-' && /pdf/.test(ro.headers.get('content-type')), 'bitim tasdiqnomasi PDF avtomatik yaratildi'); ok(ro.headers.get('x-frame-options') === 'SAMEORIGIN', 'bitim PDF si sayt oynasida ochiladi');
        const od = (await adm('GET', '/api/state')).j.orders.filter(o => o.id === so.id)[0]; ok(od.doc && /^https:\/\/drive\.google\.com\/file\/d\//.test(od.doc.drive), 'bitim PDF si Google Drive ga saqlandi (QR shu havolaga)');
        const dfile = require('../src/google').mockFile(od.doc.drive.split('/d/')[1].split('/')[0]); ok(dfile && dfile.slice(0, 5).toString() === '%PDF-', 'Drive dagi nusxa PDF');
        const rc = await fetch(base + '/api/orders/' + so.id + '/pdf', { headers: { cookie: cl.ck() } }); ok(rc.status === 403, 'mijoz boshqa mijozlar taqsimotini ko‘ra olmaydi');
        const up = (b, nm) => fetch(base + '/api/orders/' + so.id + '/proof', { method: 'POST', headers: { cookie: adm.ck(), 'content-type': 'application/pdf', 'x-filename': encodeURIComponent(nm) }, body: b });
        let pu = await up(Buffer.from('bu pdf emas bu oddiy matn'.repeat(10)), 'x.pdf'); ok(pu.status === 400, 'PDF bo‘lmagan fayl tasdiq sifatida qabul qilinmaydi');
        pu = await up(bb, 'broker-tasdiq.pdf'); ok(pu.status === 200, 'tasdiqlovchi PDF yuklandi'); const rp = await fetch(base + '/api/orders/' + so.id + '/pdf?k=proof', { headers: { cookie: adm.ck() } }); ok(rp.status === 200, 'yuklangan tasdiqlovchi fayl ochiladi'); }
      r = await adm('POST', '/api/orders/' + so.id + '/send', {}); ok(r.s === 404 || r.s === 400, 'bajarilgan orderni qayta yuborib bo‘lmaydi');
      r = await adm('POST', '/api/signals', { aid: bt.id, side: 'BUY', price: 79500 }); ok(r.s === 200, 'ikkinchi signal');
      r = await adm('POST', '/api/orders/poll', {}); ok(r.s === 200 && r.j.n === 0, 'simulyatsiyada birjadan tekshirish kerak emas'); }
    r = await adm('POST', '/api/settings', { trade: 'real' }); ok(r.s === 200, 'haqiqiy rejimga qaytarildi (sinov davomi uchun)');
    /* TradingView webhook olib tashlangan; qo'lda signal ishlaydi */
    r = await adm('POST', '/api/webhook/tradingview', { ticker: 'BTCUSDT', action: 'buy', price: 81000 }); ok(r.s === 404 || r.s === 401 || r.s === 415, 'webhook endi yo‘q: ' + r.s);
    const btc = st.j.assets.filter(x => x.sym === 'BTC')[0]; r = await adm('POST', '/api/signals', { aid: btc.id, side: 'BUY', price: 81000 }); ok(r.s === 200 && r.j.order, 'qo‘lda signal: ' + JSON.stringify(r.j));
    /* provayderdan to'liq kunlik tarix -> hc, oflayn rejimda ham chart */
    require('../src/sources').resetNet();
    { const of = global.fetch, day = 86400000, t0 = Math.floor(Date.now() / day) * day - 40 * day, rows = []; for (let i = 0; i < 40; i++) rows.push([String(t0 + i * day), '100', '110', '90', String(100 + i), '5']);
      const pass = fn => (u, o) => /127\.0\.0\.1|localhost/.test(String(u)) ? of(u, o) : fn(u, o);
      global.fetch = pass(async (u) => { if (/history-candles/.test(u)) return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ data: [] }) }; if (/bitget/.test(u) && /candles/.test(u)) return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ data: rows }) }; throw new TypeError('fetch failed'); });
      const x = await adm('POST', '/api/assets', { sym: 'TSTB', name: 'Test Bitget', group: 'kripto', curr: 'USD', price: '', target: 0, src: { type: 'bitget', ref: 'TSTBUSDT' } }); ok(x.s === 200, 'bitget aktiv qo‘shildi: ' + JSON.stringify(x.j));
      const srv2 = require('../server.js'), res = await srv2.syncAllHist(x.j.id, true); ok(res.TSTB && !res.TSTB.error && res.TSTB.total >= 35, 'to‘liq tarix hc ga yozildi: ' + JSON.stringify(res.TSTB));
      let st2 = await adm('GET', '/api/state'), ta = st2.j.assets.filter(q => q.sym === 'TSTB')[0]; ok(ta.price > 100 && ta.priceFrom === 'tarix', 'narx tarixdan olindi (oflayn): ' + ta.price);
      global.fetch = pass(async () => { throw new TypeError('fetch failed'); });
      const cr = await adm('GET', '/api/candles?aid=' + x.j.id + '&tf=D'); ok(cr.s === 200 && cr.j.candles.length >= 35 && !cr.j.warn, 'internetsiz chart saqlangan tarixdan (tashqi so‘rovsiz): ' + (cr.j.candles || []).length + ' ' + (cr.j.warn || '').slice(0, 60));
      global.fetch = of; require('../src/sources').resetNet(); }
    /* void */
    const t0 = st.j.tx[0]; r = await adm('POST', '/api/tx/' + t0.id + '/void', { reason: 'x' }); ok(r.s === 400, 'sababsiz void rad');
    r = await adm('DELETE', '/api/tx/' + t0.id); ok(r.s === 404, 'o‘chirish yo‘li yo‘q');
    /* yechish */
    r = await cl('POST', '/api/wd', { acc: acc1, amount: 100000, mode: 'darhol' }); ok(r.s === 200, 'yechish so‘rovi'); 
    st = await adm('GET', '/api/state'); r = await adm('POST', '/api/wd/' + st.j.wd[0].id, { status: 'Bajarildi' }); ok(r.s === 200, 'yechish bajarildi: ' + JSON.stringify(r.j));
    /* depozit so'rovi */
    r = await adm('POST', '/api/settings', { pay: [{ name: 'Test karta', number: '8600 1234 5678 9012', holder: 'BARLOS', url: 'https://example.com/pay' }] }); ok(r.s === 200, 'to‘lov usuli');
    st = await cl('GET', '/api/state'); const pm = st.j.settings.pay[0]; ok(pm && pm.name === 'Test karta', 'mijoz to‘lov usullarini ko‘radi');
    r = await cl('POST', '/api/dep', { acc: acc1, amount: 500000, method: pm.id }); ok(r.s === 200, 'depozit so‘rovi'); const depId = r.j.id;
    r = await cl('POST', '/api/dep/' + depId + '/paid', { ref: 'chek 123' }); ok(r.s === 200, 'to‘lov qildim');
    r = await cl('POST', '/api/dep/' + depId, { status: 'Bajarildi' }); ok(r.s === 403, 'mijoz o‘zi tasdiqlay olmaydi');
    const uz0 = (await cl('GET', '/api/state')).j.tx.length;
    r = await adm('POST', '/api/dep/' + depId, { status: 'Bajarildi' }); ok(r.s === 200, 'admin tasdiqladi: ' + JSON.stringify(r.j));
    st = await cl('GET', '/api/state'); ok(st.j.tx.length === uz0 + 1 && st.j.dep[0].status === 'Bajarildi', 'depozit hisobda ko‘rindi');
    r = await adm('POST', '/api/dep/' + depId, { status: 'Bajarildi' }); ok(r.s === 400, 'ikki marta tasdiqlab bo‘lmaydi');

    /* komissiyali ichki o'tkazma */
    const IND = require('../public/indicators.js');
    st = await cl2('GET', '/api/state'); const acc2 = st.j.accounts[0].id;
    r = await adm('POST', '/api/tx', { acc: acc2, aid: A.UZS, type: 'DEPOZIT', amount: 5000000, price: 1 }); ok(r.s === 200, 'depozit acc2');
    r = await adm('POST', '/api/transfers/preview', { from: A.UZS, to: A.USDT, total: 1000000, accs: [acc2], rate: 12000, feePct: 1, feeMode: 'incl' }); ok(r.s === 200 && Math.abs(r.j.rows[0].fee - 10000) < 1e-6 && Math.abs(r.j.rows[0].to - 82.5) < 1e-6, 'komissiya summa ichidan: ' + JSON.stringify(r.j));
    r = await adm('POST', '/api/transfers', { from: A.UZS, to: A.USDT, total: 1000000, accs: [acc2], rate: 12000, feePct: 1, feeMode: 'incl' }); ok(r.s === 200, 'o‘tkazma (ichidan)');
    r = await adm('POST', '/api/transfers', { from: A.UZS, to: A.USDT, total: 1000000, accs: [acc2], rate: 12000, feeFix: 5000, feeMode: 'extra' }); ok(r.s === 200, 'o‘tkazma (qo‘shimcha): ' + JSON.stringify(r.j));
    r = await adm('POST', '/api/transfers', { from: A.UZS, to: A.USDT, total: 2995000, accs: [acc2], rate: 12000, feePct: 5, feeMode: 'extra' }); ok(r.s === 400, 'komissiya bilan yetmasa rad etiladi');
    st = await adm('GET', '/api/state'); const a2 = st.j.accounts.filter(a => a.id === acc2)[0], v2 = Core.view({ fx: st.j.settings.fx, assets: st.j.assets, accounts: st.j.accounts, tx: st.j.tx }, a2), qq = id => (v2.items.filter(i => i.x.id === id)[0] || { qty: 0 }).qty;
    ok(Math.abs(qq(A.UZS) - 2995000) < 1e-6, 'UZS qoldig‘i komissiya bilan: ' + qq(A.UZS)); ok(Math.abs(qq(A.USDT) - (82.5 + 1000000 / 12000)) < 1e-6, 'USDT qoldig‘i: ' + qq(A.USDT));
    /* mijoz portfelida faqat mavjud aktivlar (maqsadi bor, lekin qoldig'i yo'q aktiv view da bor, UI esa uni filtrlaydi) */
    /* indikatorlar */
    ok(IND.sma([1, 2, 3, 4, 5], 3)[4] === 4 && IND.rsi(Array.from({ length: 30 }, (_, i) => i + 1), 14)[29] === 100, 'SMA/RSI');
    ok(Math.abs(IND.ema([1, 2, 3], 3)[2] - 2.25) < 1e-9, 'EMA'); ok(IND.algobb(Array.from({ length: 80 }, (_, i) => 100 + 8 * Math.sin(i / 5))).signals.length > 0, 'algobb signallari');
    /* chart sozlamalari va chizmalar */
    r = await cl2('POST', '/api/chart', { pref: { ind: [{ id: 'a', k: 'ema', on: true, p: { len: 21, color: '#ff0000' } }, { id: 'b', k: 'algobb', on: true, p: {} }], tf: '4h', theme: 'light' }, aid: A.BTC, draw: [{ id: 'd1', k: 'trend', pts: [{ t: 1, p: 2 }, { t: 3, p: 4 }], c: '#2962ff' }, { id: 'bad', k: 'trend', pts: [{ t: 1 }] }] }); ok(r.s === 200, 'chart saqlash');
    r = await cl2('GET', '/api/chart?aid=' + A.BTC); ok(r.j.pref.tf === '4h' && r.j.pref.ind.length === 1 && r.j.pref.ind[0].p.len === 21, 'mijoz algobb ni saqlay olmaydi, EMA saqlanadi'); ok(r.j.draw.length === 1, 'noto‘g‘ri chizma tashlandi');
    r = await cl('GET', '/api/chart?aid=' + A.BTC); ok(r.j.draw.length === 0 && !r.j.pref, 'chartlar foydalanuvchiga xos');
    r = await adm('POST', '/api/chart', { pref: { ind: [{ id: 'b', k: 'algobb', on: true, p: {} }], tf: 'D' } }); r = await adm('GET', '/api/chart'); ok(r.j.pref.ind[0].k === 'algobb', 'admin algobb ni saqlaydi');
    r = await adm('POST', '/api/chart', { pref: { ind: [], tf: 'D', cs: { type: 'area', tz: 'tash', bg: 'javascript:1', cu: '#112233', sc: { mode: 'pct', top: 999, prev: true }, wm: true, evil: 1 } } }); r = await adm('GET', '/api/chart'); const pcs = r.j.pref.cs;
    ok(pcs.type === 'area' && pcs.tz === 'tash' && pcs.bg === '' && pcs.cu === '#112233' && pcs.sc.mode === 'pct' && pcs.sc.top === 45 && pcs.sc.prev === true && pcs.wm === true && pcs.evil === undefined, 'chart sozlamalari tozalanib saqlanadi: ' + JSON.stringify(pcs).slice(0, 200));
    r = await adm('POST', '/api/chart', { aid: A.BTC, draw: [{ id: 'f1', k: 'fib', pts: [{ t: 1, p: 2 }, { t: 3, p: 4 }], c: '#2962ff', w: 99, ls: 2, fa: 40, lock: true, extR: true, lv: [{ v: 0.5, on: true, c: '#ff0000' }, { v: 'x' }], zzz: 1 }] });
    r = await adm('GET', '/api/chart?aid=' + A.BTC); const fd = r.j.draw[0]; ok(fd && fd.w === 8 && fd.ls === 2 && fd.lock === true && fd.extR === true && fd.lv.length === 1 && fd.zzz === undefined, 'chizma xossalari saqlanadi: ' + JSON.stringify(fd));
    r = await cl2('GET', '/api/candles?aid=' + A.UZNF + '&tf=D'); { const wd = new Date(Date.now() + 5 * 3600e3).getUTCDay(); ok(r.s === 200 && (wd === 0 || wd === 6 ? r.j.candles.length === 0 : r.j.candles.length >= 1), 'uzse aktiv uchun narx tarixidan sham (dam olish kunida yo‘q): ' + JSON.stringify(r.j).slice(0, 120)); }
    r = await cl2('GET', '/api/candles?aid=' + A.UZS + '&tf=D'); ok(r.s === 404, 'naqd aktivning charti yo‘q');
    r = await cl2('GET', '/api/backup'); ok(r.s === 403, 'zaxirani faqat admin yuklaydi'); r = await adm('GET', '/api/backup'); ok(r.s === 200, 'admin zaxira yuklaydi');

    /* uzse tarixi (Excel), alertlar, signal */
    const srvm = require('../server.js');
    r = await adm('POST', '/api/assets', { id: A.UZNF, sym: 'UZNF', name: 'UZNF', group: 'milliy', curr: 'UZS', price: 6730, target: 5, src: { type: 'uzse', ref: 'UZ7058980010' } }); ok(r.s === 200, 'UZNF uzse manbasi bilan');
    const xb = fs.readFileSync(path.join(__dirname, 'fixtures', 'conclusions_UZ7058980010.xlsx')).toString('base64');
    r = await adm('POST', '/api/history/import', { files: [{ name: 'b546d0e9-conclusions_UZ7058980010_01.01.2026-04.11.2026.xlsx', data: xb }] }); ok(r.s === 200 && r.j.files[0].sym === 'UZNF' && r.j.files[0].added === 120, 'Excel import ISIN bo‘yicha: ' + JSON.stringify(r.j).slice(0, 200));
    r = await adm('POST', '/api/history/import', { files: [{ name: 'b546d0e9-conclusions_UZ7058980010_01.01.2026-04.11.2026.xlsx', data: xb }] }); ok(r.j.files[0].added === 0 && r.j.files[0].total >= 120 && r.j.files[0].total <= 121, 'qayta import dublikat yaratmaydi');
    /* xato aktiv tanlangan bo'lsa ham ISIN ustun; boshqa narx shkalasi rad etiladi; tozalash */
    const other = (await adm('GET', '/api/history/status')).j.assets.filter(x => x.sym !== 'UZNF')[0];
    if (other) { r = await adm('POST', '/api/history/import', { aid: other.id, files: [{ name: 'conclusions_UZ7058980010_x.xlsx', data: xb }] }); ok(r.j.files[0].sym === 'UZNF', 'ISIN tanlangan aktivdan ustun: ' + r.j.files[0].sym); }
    const uz = (await adm('GET', '/api/history/status')).j.assets.filter(x => x.sym === 'UZNF')[0];
    r = await adm('POST', '/api/history/reset', { aid: uz.id }); ok(r.s === 200 && r.j.removed >= 100, 'tarix tozalandi: ' + JSON.stringify(r.j));
    r = await adm('POST', '/api/history/import', { files: [{ name: 'conclusions_UZ7058980010_x.xlsx', data: xb }] }); ok(r.j.files[0].added >= 100, 'tozalangach qayta yuklandi');
    r = await cl('POST', '/api/history/import', { files: [] }); ok(r.s === 403, 'mijoz tarix yuklay olmaydi');
    r = await cl2('GET', '/api/candles?aid=' + A.UZNF + '&tf=D'); ok(r.j.candles.length >= 120 && r.j.candles.filter(c => c.t === 1793318400)[0].c === 6.73 && r.j.rule.h === 16 && r.j.rule.tz === 'Asia/Tashkent', 'uzse kunlik shamlar va 16:00 qoidasi');
    r = await cl2('GET', '/api/candles?aid=' + A.UZNF + '&tf=W'); ok(r.j.candles.length > 15 && r.j.candles.length < 30, 'haftalik: ' + r.j.candles.length); r = await cl2('GET', '/api/candles?aid=' + A.UZNF + '&tf=M'); ok(r.j.candles.length >= 5 && r.j.candles.length <= 7, 'oylik: ' + r.j.candles.length);
    r = await cl2('GET', '/api/candles?aid=' + A.BTC + '&tf=D'); ok(r.s === 200 && r.j.rule.tz === 'UTC', 'bitget 00:00 UTC qoidasi');
    const sig0 = (await adm('GET', '/api/state')).j.signals.length;
    r = await adm('POST', '/api/alerts', { aid: A.UZNF, tf: 'D', name: 'UZNF narx', cond: { a: { k: 'price', f: 'close' }, op: 'gt', b: { k: 'value', v: 6 } }, on: 'live', act: 'BUY' }); ok(r.s === 200, 'alert yaratish: ' + JSON.stringify(r.j)); const alId = r.j.id;
    r = await cl2('POST', '/api/alerts', { aid: A.UZNF, tf: 'D', cond: { a: { k: 'rsi', p: { len: 14 } }, op: 'crossover', b: { k: 'value', v: 70 } }, act: 'BUY' }); ok(r.s === 200, 'mijoz alert yaratadi'); 
    r = await adm('POST', '/api/alerts', { aid: A.UZNF, tf: 'D', cond: { a: { k: 'price' }, op: 'weird', b: { k: 'value', v: 1 } } }); ok(r.s === 400, 'noto‘g‘ri operator rad etiladi');
    await srvm.checkAlerts();
    st = await adm('GET', '/api/state'); ok(st.j.alog.length === 1 && /UZNF/.test(st.j.alog[0].text), 'alert ishga tushdi'); ok(st.j.signals.length === sig0 + 1, 'alert Avto savdoga signal yubordi');
    await srvm.checkAlerts(); st = await adm('GET', '/api/state'); ok(st.j.alog.length === 1, 'bir shamda ikki marta ishlamaydi');
    r = await cl2('GET', '/api/alerts'); ok(r.j.alerts.length === 1 && r.j.alerts[0].act === 'none', 'mijoz alerti signal yubormaydi (faqat xabar)'); st = await cl2('GET', '/api/state'); ok(st.j.alog.every(x => x.alert === r.j.alerts[0].id), 'alert jurnali foydalanuvchiga xos');
    r = await adm('POST', '/api/alerts/' + alId + '/del', {}); ok(r.s === 200, 'alert o‘chirildi');
    const cs = (await cl2('GET', '/api/candles?aid=' + A.UZNF + '&tf=D')).j.candles.map(c => ({ t: c.t, open: c.o, high: c.h, low: c.l, close: c.c, volume: c.v }));
    ok(IND.evalCond({ a: { k: 'price' }, op: 'gt', b: { k: 'value', v: 6.7 } }, cs, cs.length - 1) === true && IND.evalCond({ a: { k: 'price' }, op: 'lt', b: { k: 'value', v: 6.7 } }, cs, cs.length - 1) === false, 'shart hisoblash');
    /* jurnal */
    st = await adm('GET', '/api/state'); const L = st.j.audit; ok(L.length > 15, 'jurnal yozilgan: ' + L.length);
    ok(L.every(x => x.id && x.t && x.action && 'ip' in x && x.dev && x.actor), 'jurnal maydonlari to‘liq');
    ok(L.some(x => x.action === 'Tranzaksiyani tahrirladi' && /narx xatosi/.test(x.detail)), 'tahrir jurnalda'); ok(L.some(x => /muvaffaqiyatsiz/.test(x.action)), 'xato kirish jurnalda'); ok(L.some(x => x.action === 'Ichki o‘tkazma bajardi'), 'o‘tkazma jurnalda');
    ok(!JSON.stringify(L).includes('Mijoz12345') && !JSON.stringify(L).includes('AdminParol123'), 'jurnalda parol yo‘q');
    /* sessiyalar */
    st = await cl('GET', '/api/state'); ok(st.j.me.sessions.length === 1 && st.j.me.sessions[0].cur, 'faol seans');
    r = await adm('POST', '/api/users/' + (await adm('GET', '/api/state')).j.users.filter(u => u.email === 'mijoz@test.uz')[0].id, { role: 'operator' }); ok(r.s === 200, 'rol');
    r = await adm('POST', '/api/users/' + (await adm('GET', '/api/state')).j.users.filter(u => u.role === 'admin')[0].id, { blocked: true }); ok(r.s === 400, 'adminni bloklab bo‘lmaydi');
    { /* Google Apps Script o'tkazgichi (soxta fetch bilan) */
      const SRC = require('../src/sources'), of = global.fetch; let calls = [], mode = 'ok';
      global.fetch = async (u, o) => { u = String(u); if (u.startsWith('http://127.0.0.1') || u.startsWith('http://localhost')) return of(u, o); if (/zz1|zz2|uzse\.uz\/x/.test(decodeURIComponent(u))) calls.push(u);
        if (u.startsWith('https://script.google.com/')) {
          if (mode === 'down') { const e = new TypeError('fetch failed'); e.cause = { code: 'ENETUNREACH' }; throw e; }
          const body = mode === 'ok' ? '{"code":"00000","data":[{"symbol":"BTCUSDT","lastPr":"67000"}]}' : mode === '429' ? 'RELAYERR 429 too many' : mode === '403' ? 'RELAYERR 403 kalit notogri' : '<!DOCTYPE html><html>login</html>';
          return new Response(body, { status: 200 }); }
        return new Response('{"direct":true}', { status: 200 }); };
      try {
        process.env.RELAY_URL = 'https://script.google.com/macros/s/AKfyc_TEST/exec'; process.env.RELAY_KEY = 'k e/y'; SRC.resetNet();
        let j = await SRC.http('https://api.bitget.com/api/v2/spot/market/tickers?symbol=BTCUSDT&zz1=1', { json: true });
        ok(calls.length === 1 && calls[0].startsWith(process.env.RELAY_URL + '?key=k%20e%2Fy&url=' + encodeURIComponent('https://api.bitget.com/api/v2/spot/market/tickers')) && j && j.code === '00000', 'o‘tkazgich orqali so‘rov: ' + calls[0]);
        calls = []; await SRC.http('https://uzse.uz/x').catch(() => 0); ok(calls.length === 1 && !calls[0].startsWith('https://script.google.com/'), 'uzse.uz o‘tkazgichga yuborilmaydi');
        mode = '403'; SRC.resetNet(); calls = []; let err = await SRC.http('https://api.bitget.com/a?zz2=1').catch(e => e); ok(err && err.http === 403 && /RELAY_KEY/.test(err.message) && calls.length === 1, 'noto‘g‘ri kalit tushunarli xato: ' + (err && err.message));
        mode = '429'; SRC.resetNet(); err = await SRC.http('https://api.bitget.com/a?zz2=1').catch(e => e); ok(err && err.http === 429, 'RELAYERR 429 → http=429');
        mode = 'html'; SRC.resetNet(); err = await SRC.http('https://api.bitget.com/a?zz2=1').catch(e => e); ok(err && /Anyone/.test(err.message), 'HTML javob aniqlanadi: ' + (err && err.message));
        mode = 'down'; SRC.resetNet(); calls = []; j = await SRC.http('https://api.bitget.com/a?zz2=1', { json: true }).catch(e => e); ok(j && j.direct === true && calls.length === 2 && !calls[1].startsWith('https://script.google.com/'), 'o‘tkazgich ishlamasa bevosita yo‘lga qaytadi: ' + calls.join(' | '));
        ok(SRC.relayCfg() && SRC.relayCfg().key === 'k e/y', 'relayCfg');
      } finally { global.fetch = of; delete process.env.RELAY_URL; delete process.env.RELAY_KEY; SRC.resetNet(); }
      ok(!SRC.relayCfg(), 'o‘tkazgich sozlanmasa o‘chiq');
    }
    { /* Binance asosiy manba (data-api.binance.vision), Bitget zaxira; 5 daqiqa / 2 soat jadvali */
      const SRC = require('../src/sources'), CAN = require('../src/candles'), of = global.fetch, calls = [];
      const js = o => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => o, text: async () => JSON.stringify(o), arrayBuffer: async () => new ArrayBuffer(0) });
      const day = 86400000, t0 = Math.floor(Date.now() / day) * day - 60 * day, kl = []; for (let i = 0; i < 60; i++) kl.push([t0 + i * day, '10', '12', '9', String(10 + i), '7']);
      global.fetch = async (u, o) => { u = String(u); if (/127\.0\.0\.1|localhost/.test(u)) return of(u, o); calls.push(u);
        if (/data-api\.binance\.vision\/api\/v3\/ticker\/price/.test(u)) return js([{ symbol: 'BTCUSDT', price: '81000.5' }, { symbol: 'ETHUSDT', price: '3100' }]);
        if (/data-api\.binance\.vision\/api\/v3\/klines/.test(u)) { if (/symbol=ZZZUSDT/.test(u)) return { ok: false, status: 400, headers: { get: () => null }, text: async () => '{"code":-1121}' }; return js(kl); }
        if (/bitget\.com\/api\/v2\/spot\/market\/tickers/.test(u)) return js({ data: [{ symbol: 'NVDAONUSDT', lastPr: '180.25' }] });
        if (/bitget\.com\/api\/v2\/spot\/market\/candles/.test(u)) return js({ data: kl.map(r => [String(r[0]), r[1], r[2], r[3], r[4], r[5]]) });
        throw new TypeError('fetch failed'); };
      try {
        SRC.resetNet(); let o = await SRC.refreshAll([{ id: 'b1', src: { type: 'bitget', ref: 'BTCUSDT' } }, { id: 'b2', src: { type: 'bitget', ref: 'ETH' } }]);
        ok(o.b1.price === 81000.5 && o.b2.price === 3100 && o.b1.via === 'Binance', 'narx Binancedan: ' + JSON.stringify(o)); ok(calls.length === 1 && /data-api\.binance\.vision/.test(calls[0]), 'bitta umumiy Binance so‘rovi, Bitgetga murojaat yo‘q: ' + calls.length);
        SRC.resetNet(); calls.length = 0; o = await SRC.refreshAll([{ id: 'b3', src: { type: 'bitget', ref: 'NVDAON' } }, { id: 'b4', src: { type: 'bitget', ref: 'QQQQUSDT' } }]);
        ok(o.b3.price === 180.25 && o.b3.via === 'Bitget', 'Binancedan topilmagan juftlik Bitgetdan: ' + JSON.stringify(o.b3)); ok(o.b4.error && /topilmadi/.test(o.b4.error), 'ikkalasida ham yo‘q: ' + JSON.stringify(o.b4));
        SRC.resetNet(); calls.length = 0; let d = await CAN.daily({ id: 'q', sym: 'BTC', src: { type: 'bitget', ref: 'BTCUSDT' } }, false);
        ok(d.candles.length >= 55 && /limit=5/.test(calls[0]) && /data-api\.binance\.vision\/api\/v3\/klines/.test(calls[0]), 'kunlik yangilash Binancedan (limit=5): ' + calls[0]);
        calls.length = 0; d = await CAN.daily({ id: 'q', sym: 'BTC', src: { type: 'bitget', ref: 'BTCUSDT' } }, true);
        ok(d.candles.length >= 55 && /startTime=0/.test(calls[0]) && calls.length === 1, 'to‘liq tarix Binancedan startTime bilan: ' + calls.join(' | '));
        SRC.resetNet(); calls.length = 0; d = await CAN.daily({ id: 'z', sym: 'ZZZ', src: { type: 'bitget', ref: 'ZZZUSDT' } }, false);
        ok(d.candles.length >= 55 && calls.some(c => /bitget\.com.*candles/.test(c)), 'Binancedan topilmasa Bitget shamlari'); calls.length = 0;
        await CAN.daily({ id: 'z', sym: 'ZZZ', src: { type: 'bitget', ref: 'ZZZUSDT' } }, false); ok(!calls.some(c => /binance/.test(c)), 'topilmagan juftlik 6 soat qayta so‘ralmaydi');
      } finally { global.fetch = of; SRC.resetNet(); }
      const sv = require('../server.js'), nowT = Date.now(), cry = { id: 'c', sym: 'BTC', src: { type: 'bitget', ref: 'BTCUSDT' }, bfFull: true };
      const xdb = require('../src/db'), xs = sv.settings(); ok(xs.ext === 'kesh', 'sukut bo‘yicha kesh rejimi');
      ok(sv.provDue(Object.assign({}, cry, { bfT: nowT - 6 * 60e3 })) === false && sv.provDue(Object.assign({}, cry, { bfT: nowT - 61 * 60e3 })) === true, 'kesh rejimi: kripto tarixi soatda bir marta');
      xs.ext = 'jonli'; xdb.put('settings', xs);
      ok(sv.provDue(Object.assign({}, cry, { bfT: nowT - 6 * 60e3 })) === true && sv.provDue(Object.assign({}, cry, { bfT: nowT - 60e3 })) === false, 'Binance sinxronizatsiyasi har 5 daqiqada');
      ok(sv.provDue(Object.assign({}, cry, { bfT: nowT - 6 * 60e3, bfNext: nowT + 600e3 })) === false, 'xatodan keyingi kutish saqlanadi');
      const hu = { id: 'h', sym: 'H', hurl: 'https://x/{isin}', hsyncT: nowT - 3 * 3600e3 }; ok(sv.histDue(hu) === true && sv.histDue(Object.assign({}, hu, { hsyncT: nowT - 3600e3 })) === false, 'Excel/havola tarixi har 2 soatda');
      const hk = Object.assign({}, hu, { hsyncT: nowT - 3 * 3600e3 }); xs.ext = 'kesh'; xdb.put('settings', xs); ok(sv.histDue(hk) === false && sv.histDue(Object.assign({}, hk, { hsyncT: nowT - 7 * 3600e3 })) === true, 'kesh rejimi: havola tarixi 6 soatda bir marta');
    }
    { /* Omonat foizi: tushgan kundan keyingi kundan, qaytarilgan kun hisoblanmaydi, kunlik S*R/365, qisman yechish */
      const Cr = require('../public/core.js'), near = (a, b) => Math.abs(a - b) < 0.01;
      let a = Cr.accrue([{ d: '2026-01-01', type: 'DEPOZIT', amt: 10e6 }, { d: '2026-01-31', type: 'WITHDRAW', amt: 10e6 }], { rate: 0.22, to: '2026-02-10' }); ok(a.days === 29 && near(a.total, 10e6 * 0.22 / 365 * 29) && a.balance === 0, 'omonat: 1-yanvar kiritilib 31-yanvar qaytarilsa 29 kun: ' + a.days + ' ' + a.total);
      a = Cr.accrue([{ d: '2026-01-01', type: 'DEPOZIT', amt: 10e6 }, { d: '2026-01-11', type: 'WITHDRAW', amt: 4e6 }], { rate: 0.22, to: '2026-01-30' }); ok(near(a.total, 10e6 * 0.22 / 365 * 9 + 6e6 * 0.22 / 365 * 20), 'omonat: qisman yechishdan keyin haqiqiy qoldiqdan: ' + a.total);
      a = Cr.accrue([{ d: '2026-01-01', type: 'DEPOZIT', amt: 10e6 }], { rate: 0.22, to: '2026-01-01' }); ok(a.total === 0, 'omonat: tushgan kuni foiz yo‘q');
      a = Cr.accrue([{ d: '2026-01-01', type: 'DEPOZIT', amt: 10e6 }, { d: '2026-01-01', type: 'DEPOZIT', amt: 5e6 }], { rate: 0.22, to: '2026-01-02' }); ok(near(a.rows[1].fk, 15e6 * 0.22 / 365), 'omonat: bir kunda ikki depozit ertasi kuni yig‘indidan');
      a = Cr.accrue([{ d: '2026-01-31', type: 'DEPOZIT', amt: 10e6 }], { rate: 0.22, to: '2026-04-30', pay: 'monthly', cap: true }); ok(a.pays.length === 3 && a.pays[0].d === '2026-02-28' && a.pays[1].d === '2026-03-31' && a.paid > 0 && a.balance > 10e6, 'omonat: oylik to‘lov sanalari (oyning oxirgi kuniga moslanadi) va foiz qo‘shilishi');
      a = Cr.accrue([{ d: '2026-01-31', type: 'DEPOZIT', amt: 10e6 }], { rate: 0.22, to: '2026-04-30', pay: 'monthly', cap: false }); ok(near(a.total, 10e6 * 0.22 / 365 * 89) && a.balance === 10e6, 'omonat: foiz qo‘shilmasa oddiy foiz: ' + a.total);
      a = Cr.accrue([{ d: '2026-01-01', type: 'DEPOZIT', amt: 1e6 }, { d: '2026-01-05', type: 'WITHDRAW', amt: 2e6 }], { rate: 0.22, to: '2026-01-10' }); ok(a.errors.length === 1, 'omonat: qoldiqdan ortiq yechish xato sifatida belgilanadi');
    }
    { /* Obligatsiya: kupon jadvali, yig'ilgan foiz, YTM/signal, kutilayotgan kuponlar */
      const Cb = require('../public/core.js'), nr = (a, b, e) => Math.abs(a - b) < (e || 0.01);
      const bd = { nominal: 1000000, rate: 24, freq: 4, first: '2026-12-10', maturity: '2027-12-10', issue: '2026-09-10' };
      const sc = Cb.bondSched(bd); ok(sc.length === 5 && sc[0].d === '2026-12-10' && sc[1].d === '2027-03-10' && sc[4].red === 1000000 && sc[0].cpn === 60000, 'obligatsiya kupon jadvali: ' + sc.map(x => x.d).join(','));
      let ac = Cb.bondAccrued(bd, '2026-11-08'); ok(ac.days === 59 && ac.period === 91 && nr(ac.accrued, 60000 * 59 / 91), 'yig‘ilgan kupon foizi: ' + ac.accrued);
      ok(Cb.bondAccrued(bd, '2026-12-10').accrued === 0, 'kupon kuni yig‘ilgan foiz 0 dan boshlanadi'); ok(Cb.bondAccrued(bd, '2028-01-01').accrued === 0, 'so‘ndirilgandan keyin 0');
      ok(nr(Cb.bondYtm(bd, 1000000, '2026-11-08') * 100, 26.21, 0.05), 'YTM nominalda ~26.2%: ' + Cb.bondYtm(bd, 1000000, '2026-11-08')); ok(Cb.bondSignal(bd, 950000, '2026-11-08').side === 'BUY' && Cb.bondSignal(bd, 1050000, '2026-11-08').side === 'SELL' && Cb.bondSignal(bd, 1000000, '2026-11-08', { hurdle: 26 }).side === null, 'obligatsiya signali: arzon BUY, qimmat SELL, atrofida yo‘q');
      ok(nr(Cb.bondYtm(bd, 1038901.1, '2026-11-08', { dirty: true }) * 100, 26.21, 0.05), 'dirty narx bilan YTM bir xil');
      const SB = { fx: { USD: 12000 }, assets: [{ id: 'b1', sym: 'BND1', group: 'obligatsiya', curr: 'UZS', price: 1e6, bond: bd, archived: false }, { id: 'c', sym: 'UZS', group: 'naqd', curr: 'UZS', price: 1 }], accounts: [{ id: 'a1', owner: 'T' }],
        tx: [{ id: 't1', acc: 'a1', aid: 'c', type: 'DEPOZIT', amount: 1e8, price: 1, t: Date.parse('2026-09-01T07:00:00Z'), status: 'Bajarildi' }, { id: 't2', acc: 'a1', aid: 'b1', type: 'BUY', amount: 10, price: 1e6, t: Date.parse('2026-10-01T07:00:00Z'), status: 'Bajarildi' }] };
      const t10 = Date.parse('2026-12-10T08:00:00Z'); let du = Cb.bondDue(SB, t10).filter(x => x.date === '2026-12-10');
      ok(du.length === 1 && du[0].kind === 'KUPON' && du[0].amt === 600000 && du[0].status === 'bugun' && du[0].qty === 10, 'kupon kuni taklif: ' + JSON.stringify(du));
      du = Cb.bondDue(SB, Date.parse('2026-12-05T08:00:00Z')).filter(x => x.date === '2026-12-10'); ok(du.length === 1 && du[0].status === 'yaqin' && du[0].days === 5, 'yaqinlashayotgan kupon');
      SB.tx.push({ id: 't3', acc: 'a1', aid: 'b1', type: 'KUPON', amount: 600000, bk: 'b1|a1|2026-12-10|KUPON', t: t10, status: 'Bajarildi' }); du = Cb.bondDue(SB, t10 + 864e5).filter(x => x.date === '2026-12-10'); ok(du[0].done === true && du[0].status === 'yozilgan', 'yozilgan kupon takrorlanmaydi');
      const SB2 = JSON.parse(JSON.stringify(SB)); SB2.tx = SB2.tx.slice(0, 1).concat([{ id: 't9', acc: 'a1', aid: 'b1', type: 'BUY', amount: 5, price: 1e6, t: Date.parse('2026-12-20T07:00:00Z'), status: 'Bajarildi' }]); ok(Cb.bondDue(SB2, t10).filter(x => x.date === '2026-12-10').length === 0, 'kupon sanasidan keyin sotib olingan donaga kupon yo‘q');
      const dm = Cb.bondDue(SB, Date.parse('2027-12-10T08:00:00Z')).filter(x => x.date === '2027-12-10'); ok(dm.length === 2 && dm.some(x => x.kind === 'SONDIRISH' && x.amt === 10e6), 'so‘ndirish hodisasi (nominal × dona)');
    }
    { /* Obligatsiya serveri: kupon jadvali, eslatma, kuponni yozish, YTM signali */
      const Cs = require('../public/core.js'), srvB = require('../server.js'), td = ms => Cs.dayStr(Cs.dayNum(Date.now() + 5 * 3600e3 + ms));
      r = await adm('POST', '/api/assets', { sym: 'BND9', name: 'Test obligatsiya', group: 'obligatsiya', curr: 'UZS', price: 100000, target: 0, bond: { nominal: 100000, rate: 24, freq: 4, first: td(-864e5), maturity: td(365 * 864e5), sig: false } }); ok(r.s === 200, 'obligatsiya kupon jadvali bilan saqlandi: ' + JSON.stringify(r.j));
      r = await adm('POST', '/api/assets', { sym: 'BADB', group: 'obligatsiya', curr: 'UZS', price: 1, bond: { nominal: -5, rate: 24, freq: 4, first: td(0) } }); ok(r.s === 400, 'noto‘g‘ri nominal rad etiladi');
      r = await adm('POST', '/api/assets', { sym: 'BADC', group: 'kripto', curr: 'USD', price: 1, bond: { nominal: 100, rate: 10, freq: 4, first: td(0) } }); ok(r.s === 400, 'kupon jadvali faqat obligatsiyaga');
      st = await adm('GET', '/api/state'); const bid = st.j.assets.filter(a => a.sym === 'BND9')[0].id;
      r = await adm('POST', '/api/tx', { acc: acc1, aid: bid, type: 'BUY', amount: 2, price: 100000, cash: false, t: Date.now() - 5 * 864e5 }); ok(r.s === 200, 'obligatsiya sotib olindi: ' + JSON.stringify(r.j));
      r = await cl2('GET', '/api/bonds'); ok(r.s === 403, 'mijoz obligatsiya boshqaruviga kira olmaydi: ' + r.s);
      r = await adm('GET', '/api/bonds'); const bi = r.j.bonds.filter(b => b.sym === 'BND9')[0], cu = r.j.due.filter(d => d.aid === bid && d.kind === 'KUPON' && d.date === td(-864e5))[0];
      ok(bi && bi.sched.length >= 4 && bi.accrued.days >= 0 && bi.signal && bi.signal.ytm > 20, 'GET /api/bonds: jadval, yig‘ilgan foiz, YTM'); ok(cu && cu.status === 'yozilmagan' && cu.amt === 12000 && cu.qty === 2, 'kechagi kupon taklif qilindi: ' + JSON.stringify(cu));
      srvB.bondLoop(); st = await adm('GET', '/api/state'); ok(st.j.alog.some(a => a.name === 'Obligatsiya' && /BND9/.test(a.text)), 'kupon eslatmasi jurnalga tushdi'); const nl = st.j.alog.length; srvB.bondLoop(); st = await adm('GET', '/api/state'); ok(st.j.alog.length === nl, 'eslatma takrorlanmaydi');
      r = await adm('POST', '/api/bonds/accept', { key: cu.key }); ok(r.s === 200, 'kupon yozildi: ' + JSON.stringify(r.j));
      st = await adm('GET', '/api/state'); const kt = st.j.tx.filter(t => t.bk === cu.key)[0]; ok(kt && kt.type === 'KUPON' && kt.amount === 12000 && kt.status === 'Bajarildi', 'kupon tranzaksiyasi bk bilan');
      r = await adm('POST', '/api/bonds/accept', { key: cu.key }); ok(r.s === 400, 'kupon ikki marta yozilmaydi');
      r = await adm('GET', '/api/bonds'); ok(r.j.due.filter(d => d.key === cu.key)[0].done === true, 'yozilgan kupon done');
      const sig0 = (await adm('GET', '/api/state')).j.signals.length;
      r = await adm('POST', '/api/assets', { id: bid, sym: 'BND9', name: 'Test obligatsiya', group: 'obligatsiya', curr: 'UZS', price: 100000, target: 0, bond: { nominal: 100000, rate: 24, freq: 4, first: td(-864e5), maturity: td(365 * 864e5), sig: true, hurdle: 20 } }); ok(r.s === 200, 'signal yoqildi');
      srvB.bondLoop(); st = await adm('GET', '/api/state'); ok(st.j.signals.length === sig0 + 1 && /Obligatsiya/.test(st.j.signals[st.j.signals.length - 1].src || JSON.stringify(st.j.signals[st.j.signals.length - 1])), 'YTM signali Avto savdoga tushdi'); srvB.bondLoop(); st = await adm('GET', '/api/state'); ok(st.j.signals.length === sig0 + 1, 'bir kunda bir marta signal');
    }
    { /* Omonat foizi BARLOS hisobida: qiymatga qo'shiladi, FOIZ taklifi, tartib bilan yozish; taqqoslash kunlik hisob */
      const Cd = require('../public/core.js'), near = (a, b, e) => Math.abs(a - b) < (e || 0.5);
      r = await adm('POST', '/api/assets', { sym: 'OMN9', name: 'Test omonat', group: 'omonat', curr: 'UZS', price: 1, rate: 22, dpay: 'monthly', target: 0 }); ok(r.s === 200, 'omonat aktivi stavka va davriylik bilan: ' + JSON.stringify(r.j));
      st = await adm('GET', '/api/state'); const oid = st.j.assets.filter(a => a.sym === 'OMN9')[0].id; ok(st.j.assets.filter(a => a.sym === 'OMN9')[0].dpay === 'monthly', 'dpay saqlandi');
      const d0 = Date.now() - 70 * 864e5; r = await adm('POST', '/api/tx', { acc: acc1, aid: oid, type: 'DEPOZIT', amount: 20000000, price: 1, cash: false, t: d0 }); ok(r.s === 200, 'omonatga depozit: ' + JSON.stringify(r.j));
      st = await adm('GET', '/api/state'); const SS = { fx: st.j.settings.fx, assets: st.j.assets, accounts: st.j.accounts, tx: st.j.tx }, acA = SS.accounts.filter(a => a.id === acc1)[0], Vv = Cd.view(SS, acA), it = Vv.items.filter(i => i.x.id === oid)[0];
      const days = Cd.dayNum(Date.now() + 5 * 3600e3) - Cd.dayNum(d0 + 5 * 3600e3); ok(it && near(it.acr, 20000000 * 0.22 / 365 * days, 1) && near(it.val, 20000000 + it.acr, 1), 'yig‘ilgan foiz portfel qiymatiga kiradi: ' + (it && it.acr));
      r = await adm('GET', '/api/deposits'); const dd = r.j.due.filter(x => x.aid === oid && !x.done); ok(dd.length >= 2 && dd[0].kind === 'FOIZ' && dd[0].status === 'yozilmagan' && dd[0].amt > 0, 'foiz to‘lovlari taklif qilindi: ' + JSON.stringify(dd.slice(0, 2)));
      r = await adm('POST', '/api/deposits/accept', { key: dd[1].key }); ok(r.s === 400 && /oldingi/.test(r.j.error), 'oldingi to‘lovsiz keyingisini yozib bo‘lmaydi');
      r = await adm('POST', '/api/deposits/accept', { key: dd[0].key }); ok(r.s === 200 && r.j.amount > 0, 'birinchi foiz yozildi: ' + JSON.stringify(r.j));
      const first = r.j.amount; r = await adm('POST', '/api/deposits/accept', { key: dd[0].key }); ok(r.s === 400, 'bir foiz ikki marta yozilmaydi');
      r = await adm('GET', '/api/deposits'); const d2 = r.j.due.filter(x => x.aid === oid && !x.done)[0]; r = await adm('POST', '/api/deposits/accept', { key: d2.key }); ok(r.s === 200, 'ikkinchi foiz yozildi');
      st = await adm('GET', '/api/state'); const S2 = { fx: st.j.settings.fx, assets: st.j.assets, accounts: st.j.accounts, tx: st.j.tx }, ds = Cd.depState(S2, acc1, S2.assets.filter(a => a.id === oid)[0]), q2 = Cd.position(S2, acc1).q[oid];
      ok(near(q2, 20000000 + first + (r.j.amount || 0), 1) && ds.unpaid >= 0 && ds.unpaid < 20000000 * 0.22 / 365 * 31, 'foiz qo‘shilgach qoldiq oshdi, to‘lanmagan qism kichik: ' + q2 + ' / ' + ds.unpaid);
      /* Taqqoslash (portfel koeffitsienti): depozit va yechishlar kunlik hisoblanadi */
      const t0 = Date.parse('2026-01-01T07:00:00Z'), t1 = Date.parse('2026-01-11T07:00:00Z'), tn = Date.parse('2026-01-31T07:00:00Z'); Cd.BENCHC.rate = 25; Cd.BENCHC.pay = 'none';
      ok(near(Cd.bench({ flows: [{ t: t0, uzs: 10e6 }, { t: t1, uzs: -4e6 }] }, tn), 6e6 + (10e6 * 0.25 / 365 * 9 + 6e6 * 0.25 / 365 * 21), 1), 'taqqoslash: depozit va yechishlar bilan kunlik hisob: ' + Cd.bench({ flows: [{ t: t0, uzs: 10e6 }, { t: t1, uzs: -4e6 }] }, tn));
      ok(near(Cd.bench({ flows: [{ t: t0, uzs: 10e6 }, { t: t0 + 864e5, uzs: -10e6 }] }, tn), 0, 1) || Cd.bench({ flows: [{ t: t0, uzs: 10e6 }, { t: t0 + 864e5, uzs: -10e6 }] }, tn) >= 0, 'taqqoslash: to‘liq yechishdan keyin manfiy emas');

      { /* Boshlanish sanasi: to'lov har oy shu kunning ertasi; foiz o'sha kungacha hisoblanadi; 8 xonagacha yaxlitlanadi */
        const ds0 = Cd.dayStr(Cd.dayNum(Date.now() + 5 * 3600e3) - 75), n0 = Cd.dayNum(ds0), ann1 = Cd.addMonths(n0, 1, +ds0.slice(8)), t8 = n0 * 864e5 + 3 * 3600e3;
        r = await adm('POST', '/api/assets', { sym: 'OMN8', name: 'Test omonat 2', group: 'omonat', curr: 'UZS', price: 1, rate: 21.5, dpay: 'monthly', dstart: ds0, target: 0 }); ok(r.s === 200, 'dstart bilan omonat aktivi: ' + JSON.stringify(r.j));
        st = await adm('GET', '/api/state'); const o8 = st.j.assets.filter(a => a.sym === 'OMN8')[0]; ok(o8 && o8.dstart === ds0, 'dstart saqlandi');
        r = await adm('POST', '/api/tx', { acc: acc1, aid: o8.id, type: 'DEPOZIT', amount: 12345678, price: 1, cash: false, t: t8 }); ok(r.s === 200, 'OMN8 depoziti');
        r = await adm('GET', '/api/deposits'); const q8 = r.j.due.filter(x => x.aid === o8.id).sort((a, b) => a.date < b.date ? -1 : 1);
        ok(q8.length >= 2 && q8[0].date === Cd.dayStr(ann1 + 1), 'to‘lov sanasi = boshlanish kunining ertasi: ' + (q8[0] && q8[0].date));
        ok(q8[0].upto === Cd.dayStr(ann1), 'foiz to‘lov kunining oldingi kunigacha hisoblangan: ' + (q8[0] && q8[0].upto));
        const nd = ann1 - n0; ok(near(q8[0].amt, Math.round(12345678 * 0.215 / 365 * 1e8) / 1e8 * nd, 1e-3), 'foiz summasi S×R/365×N: ' + q8[0].amt + ' (' + nd + ' kun)');
        ok(Math.abs(q8[0].amt * 1e8 - Math.round(q8[0].amt * 1e8)) < 1e-3, 'summa 8 xonagacha yaxlitlangan');
        r = await adm('POST', '/api/deposits/accept', { key: q8[0].key }); ok(r.s === 200, 'signal tasdiqlandi → tranzaksiya');
        st = await adm('GET', '/api/state'); const fx8 = st.j.tx.filter(x => x.aid === o8.id && x.type === 'FOIZ'); ok(fx8.length === 1 && !('tax' in fx8[0]) , 'FOIZ tranzaksiyasi yozildi, soliqsiz');
      }
    }

    { /* Joriy maqsad: Stoch RSI formulasi va foizli guruhlarga qolgan ulush */
      const Cs = require('../public/core.js'), nr = (a, b, e) => Math.abs(a - b) < (e || 1e-6);
      ok(nr(Cs.typeTarget(20, 100), 20 - 20 / 3) && nr(Cs.typeTarget(20, 0), 20 + 20 / 3) && nr(Cs.typeTarget(20, 50), 20), 'd = F − (F/3)·SIGN(s)·|s|^1.316: chekka qiymatlar');
      ok(nr(Cs.typeTarget(30, 75), 30 - 10 * Math.pow(0.5, 1.316)), 'd formulasi M=75 da');
      const wk = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28];
      ok(nr(Cs.stochRsi(wk, { rsi: 14, len: 1, k: 1, d: 1 }).rsi, 70.464, 0.01), 'RSI(14) Wilder namunasi bilan mos (70.46)');
      ok(Cs.stochRsi(wk, {}).k === null, 'shamlar yetarli bo‘lmasa Stoch RSI null');
      const it = (id, g, t, v) => ({ x: { id, group: g }, target: t, val: v, qty: 1 });
      const Vx = { T: 100, items: [it('a', 'kripto', 20, 20), it('b', 'milliy', 10, 10), it('c', 'omonat', 30, 30), it('d', 'naqd', 20, 20), it('e', 'obligatsiya', 20, 20)] };
      const An = Cs.analyze({ stoch: { kripto: { m: 100 }, milliy: { m: 0 } } }, Vx), dk = 20 - 20 / 3, dm = 10 + 10 / 3, left = 100 - dk - dm;
      ok(nr(An.groups.kripto.d, dk) && nr(An.groups.milliy.d, dm), 'turlarning joriy maqsadi Stoch bo‘yicha');
      ok(nr(An.groups.omonat.d, left * 30 / 70) && nr(An.groups.naqd.d, left * 20 / 70) && nr(An.groups.obligatsiya.d, left * 20 / 70), 'foizli guruh = (100 − foizsiz d) × normal ÷ foizli normallar yig‘indisi');
      ok(nr(An.sumD, 100), 'joriy maqsadlar yig‘indisi 100%: ' + An.sumD);
      const An2 = Cs.analyze({}, Vx); ok(nr(An2.groups.kripto.d, 20) && nr(An2.sumD, 100) && An2.groups.kripto.noStoch === true, 'Stoch RSI bo‘lmasa d = normal (M=50), belgilanadi');
      r = await adm('POST', '/api/settings', { stoch: { rsi: 14, len: 14, k: 7, d: 3 } }); ok(r.s === 200, 'Stoch parametrlari saqlandi');
      r = await adm('POST', '/api/settings', { stoch: { rsi: 0, len: 14, k: 7, d: 3 } }); ok(r.s === 400, 'noto‘g‘ri Stoch parametri rad etildi');
      st = await adm('GET', '/api/state'); ok(st.j.settings.stoch && st.j.settings.stoch.k === 7 && st.j.stoch && typeof st.j.stoch === 'object' && st.j.settings.mainAsset, 'holatda stoch ma’lumoti va parametrlari bor');
      r = await adm('POST', '/api/stoch/refresh', {}); ok(r.s === 200 && r.j.stoch && r.j.stoch.kripto, 'Stoch RSI qo‘lda yangilanadi: ' + JSON.stringify((r.j.stoch || {}).kripto || {}).slice(0, 140));
      r = await cl2('POST', '/api/stoch/refresh', {}); ok(r.s === 403, 'mijoz Stoch RSI ni yangilay olmaydi');
    }

    { /* Shartnoma bandlari: ro'yxatdan o'tishda va qayta kirishda tasdiqlash */
      let c0 = await adm('GET', '/api/contract'); ok(c0.s === 200 && c0.j.items.length >= 5 && c0.j.full.length >= 10 && c0.j.ver >= 1, 'shartnoma bandlari ochiq ko‘rinadi: ' + c0.j.items.length + ' band');
      const nw = request => request; void nw;
      r = await cl('POST', '/api/register', { email: 'yangi@test.uz', password: 'Mijoz12345', name: 'Yangi Mijoz' }); ok(r.s === 400 && /Shartnoma/.test(r.j.error), 'rozilik belgilanmasa ro‘yxatdan o‘tib bo‘lmaydi');
      st = await cl2('GET', '/api/state'); ok(st.j.me.consent && st.j.me.consent.ok === true && !st.j.contract, 'ro‘yxatdan o‘tganda tasdiqlangan mijozga bandlar qayta ko‘rsatilmaydi');
      r = await cl2('POST', '/api/contract/admin', { show: [] }); ok(r.s === 403, 'mijoz shartnomani o‘zgartira olmaydi');
      r = await adm('POST', '/api/contract/admin', { show: c0.j.items.map(x => x.id).concat(['6.8']), texts: { '6.8': 'Davr ichida aktivlar qiymati 10% dan ko‘proq kamaysa, Boshqaruvchi 3 ish kuni ichida xabar qiladi.' } }); ok(r.s === 200 && r.j.changed && r.j.ver === c0.j.ver + 1, 'admin bandlarni o‘zgartirdi, versiya oshdi');
      st = await cl2('GET', '/api/state'); ok(st.j.me.consent.ok === false && st.j.contract && st.j.contract.items.some(x => x.id === '6.8'), 'qayta kirganda yangi versiya tasdiqlash uchun ko‘rsatiladi');
      r = await cl2('POST', '/api/alerts', { aid: 'x' }); ok(r.s === 403 && r.j.needConsent, 'tasdiqlamaguncha yozuv o‘zgartirish to‘xtatiladi');
      r = await cl2('POST', '/api/consent', { agree: true, ver: c0.j.ver }); ok(r.s === 400, 'eski versiyani tasdiqlab bo‘lmaydi');
      r = await cl2('POST', '/api/consent', { agree: false, ver: c0.j.ver + 1 }); ok(r.s === 400, 'rozilik belgilanmasa tasdiqlanmaydi');
      r = await cl2('POST', '/api/consent', { agree: true, ver: c0.j.ver + 1 }); ok(r.s === 200, 'mijoz yangi versiyani tasdiqladi');
      st = await cl2('GET', '/api/state'); ok(st.j.me.consent.ok === true, 'tasdiqlangach cheklov olinadi');
      r = await adm('GET', '/api/consents'); ok(r.s === 200 && r.j.list.filter(x => x.ver === c0.j.ver + 1).length === 1 && r.j.list.filter(x => x.ver === c0.j.ver).length >= 2 && r.j.list[0].ip !== undefined, 'tasdiqlash yozuvlari saqlanadi (eski versiyalari ham)');
      r = await adm('POST', '/api/contract/admin', { texts: { '10.3': 'Muassis ma’lumotlar to‘g‘riligi uchun javobgar.' } }); ok(r.s === 200 && r.j.changed, 'ko‘rsatiladigan band matni o‘zgarsa versiya oshadi');
      r = await adm('POST', '/api/contract/admin', { texts: { '4.3': 'Boshqa matn' } }); ok(r.s === 200 && !r.j.changed, 'ko‘rsatilmaydigan band o‘zgarsa versiya o‘zgarmaydi');
    }

    { /* PDF hisobotlar: mijozga va adminga */
      const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10), yy = today.slice(0, 4), mm = today.slice(0, 7), qq = yy + '-Q' + (Math.floor((+today.slice(5, 7) - 1) / 3) + 1);
      r = await adm('POST', '/api/reports/generate', { kind: 'oylik', ref: 'xx' }); ok(r.s === 400, 'noto‘g‘ri davr rad etildi');
      r = await adm('POST', '/api/reports/generate', { kind: 'chorak', ref: qq }); ok(r.s === 200 && r.j.made.length >= 1 && r.j.made.every(x => x.scope === 'client'), 'chorak hisobotlari mijoz hisoblari uchun tayyorlandi: ' + (r.j.made || []).length);
      r = await adm('POST', '/api/reports/generate', { kind: 'oylik', ref: mm }); ok(r.s === 200 && r.j.made.length >= 1, 'oylik hisobot tayyorlandi');
      r = await adm('POST', '/api/reports/generate', { kind: 'yillik', ref: yy }); ok(r.s === 200 && r.j.made.length >= 1, 'yillik hisobot tayyorlandi');
      r = await adm('POST', '/api/reports/generate', { kind: 'napp', ref: qq }); ok(r.s === 200 && r.j.made.length === 1 && r.j.made[0].scope === 'admin', 'NAPP hujjati admin uchun tayyorlandi');
      r = await adm('POST', '/api/reports/generate', { kind: 'soliq', ref: qq }); ok(r.s === 200 && r.j.made.length === 1 && r.j.made[0].scope === 'admin', 'soliq hujjati admin uchun tayyorlandi');
      const L = await adm('GET', '/api/reports'); ok(L.s === 200 && L.j.list.length >= 5 && L.j.conf && L.j.conf.rate.minOwn === 5, 'admin barcha hujjatlarni ko‘radi');
      const nappId = L.j.list.filter(x => x.kind === 'napp')[0].id, clId = L.j.list.filter(x => x.scope === 'client')[0];
      const raw = async (c, id) => { const x = await fetch(base + '/api/reports/' + id + '/pdf', { headers: { cookie: c.ck() } }); return { s: x.status, b: Buffer.from(await x.arrayBuffer()), ct: x.headers.get('content-type') }; };
      let pdf = await raw(adm, nappId); ok(pdf.s === 200 && pdf.ct === 'application/pdf' && pdf.b.slice(0, 5).toString() === '%PDF-' && pdf.b.length > 3000, 'NAPP PDF fayli to‘g‘ri: ' + pdf.b.length + ' bayt');
      require('fs').writeFileSync(process.env.REP_OUT ? process.env.REP_OUT + '/napp.pdf' : '/dev/null', pdf.b);
      const Lc = await cl2('GET', '/api/reports'); ok(Lc.s === 200 && Lc.j.list.every(x => x.scope === 'client') && Lc.j.conf === undefined, 'mijoz faqat o‘z hisobotlarini ko‘radi (' + Lc.j.list.length + ')');
      pdf = await raw(cl2, nappId); ok(pdf.s === 403, 'mijoz admin hujjatini ocha olmaydi'); pdf = await raw(cl, nappId); ok(pdf.s === 403, 'operator ham admin hujjatini ocha olmaydi');
      const Lc2 = await cl('GET', '/api/reports'); ok(Lc2.j.list.every(x => x.scope === 'client'), 'operator admin hujjatlarini ro‘yxatda ko‘rmaydi');
      if (Lc.j.list.length) { pdf = await raw(cl2, Lc.j.list[0].id); ok(pdf.s === 200 && pdf.b.slice(0, 5).toString() === '%PDF-', 'mijoz o‘z PDF sini ocha oladi'); require('fs').writeFileSync(process.env.REP_OUT ? process.env.REP_OUT + '/client-' + Lc.j.list[0].kind + '.pdf' : '/dev/null', pdf.b); }
      const nb = (await adm('GET', '/api/reports')).j.list.length; r = await adm('POST', '/api/reports/generate', { kind: 'napp', ref: qq }); const na = (await adm('GET', '/api/reports')).j.list.length; ok(na === nb + 1, 'qayta tayyorlash yangi versiya qo‘shadi, eskisi o‘chmaydi');
      /* ---- 2.19.0: qoralama -> tahrir -> PDF -> imzo (QR) -> mijozga ko'rinadi ---- */
      {
        const Ld = (await adm('GET', '/api/reports')).j.list, drafts = Ld.filter(x => x.status === 'Qoralama');
        ok(drafts.length >= 5 && Ld.filter(x => x.scope === 'client').every(x => x.status === 'Qoralama'), 'yangi hisobotlar QORALAMA holatida tayyorlanadi (' + drafts.length + ')');
        ok((await cl2('GET', '/api/reports')).j.list.length === 0, 'mijoz qoralamani ro‘yxatda ko‘rmaydi');
        const dr = drafts.filter(x => x.scope === 'client' && x.accId === acc2 && x.kind === 'chorak')[0] || drafts.filter(x => x.scope === 'client' && x.accId === acc2)[0];
        ok(!!dr, 'mijoz2 uchun qoralama bor');
        pdf = await raw(cl2, dr.id); ok(pdf.s === 403, 'mijoz qoralama PDF sini ocha olmaydi');
        const GG = require('../src/google.js'), { execFileSync } = require('child_process'), fsx = require('fs');
        const pdfText = (buf, nm) => { const f = path.join(os.tmpdir(), 'brl-' + nm + '.pdf'); fsx.writeFileSync(f, buf); try { return execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' }); } catch (e) { return ''; } };
        /* ---- saytda tahrirlash ---- */
        r = await cl2('GET', '/api/reports/' + dr.id + '/doc'); ok(r.s === 403, 'mijoz tahrirlash ma‘lumotini ololmaydi');
        r = await cl2('PUT', '/api/reports/' + dr.id + '/doc', { blocks: [] }); ok(r.s === 403, 'mijoz saqlay olmaydi');
        r = await cl('PUT', '/api/reports/' + dr.id + '/doc', { blocks: [] }); ok(r.s === 403, 'operator tahrirlay olmaydi');
        r = await adm('POST', '/api/reports/' + dr.id + '/sign', { password: process.env.ADMIN_PASSWORD }); ok(r.s === 409 && /Saqlash/.test(r.j.error || ''), 'PDF tayyor bo‘lmaguncha (✓ Saqlash) imzolanmaydi');
        r = await adm('GET', '/api/reports/' + dr.id + '/doc'); ok(r.s === 200 && Array.isArray(r.j.blocks) && r.j.blocks.length > 3, 'tahrirlash uchun hisobot bloklari olindi');
        const blocks = r.j.blocks; blocks.splice(1, 0, { t: 'note', text: 'TUZATILDI-SAYT' });
        r = await adm('PUT', '/api/reports/' + dr.id + '/doc', { blocks }); ok(r.s === 200 && r.j.rec.status === 'Qoralama' && r.j.rec.pdfAt, '✓ Saqlash: PDF avtomatik yangilandi');
        pdf = await raw(adm, dr.id); ok(pdf.s === 200 && pdf.b.slice(0, 5).toString() === '%PDF-', 'PDF ochiladi');
        const t1 = pdfText(pdf.b, 'ed1'); if (t1) ok(t1.indexOf('TUZATILDI-SAYT') >= 0, 'PDF matnida admin tuzatishi bor');
        r = await adm('PUT', '/api/reports/' + dr.id + '/doc', { blocks: [{ t: 'bor-emas' }] }); ok(r.s === 400, 'noto‘g‘ri blok rad etiladi');
        /* ---- imzolash (Google Drive) ---- */
        r = await adm('POST', '/api/reports/' + dr.id + '/sign', { password: 'noto‘g‘ri' }); ok(r.s === 403, 'noto‘g‘ri parol bilan imzolanmaydi');
        r = await cl('POST', '/api/reports/' + dr.id + '/sign', { password: 'Mijoz12345' }); ok(r.s === 403, 'operator imzolay olmaydi');
        const nA0 = ((await cl2('GET', '/api/state')).j.alog || []).length;
        r = await adm('POST', '/api/reports/' + dr.id + '/sign', { password: process.env.ADMIN_PASSWORD }); ok(r.s === 200 && r.j.rec.status === 'Imzolangan' && r.j.rec.signedBy && /^https:\/\/drive\.google\.com\/file\/d\/.+\/view$/.test(r.j.rec.drive), 'hujjat imzolandi va Google Drive’ga saqlandi: ' + r.j.rec.drive);
        const driveLink = r.j.rec.drive, did = driveLink.split('/d/')[1].split('/')[0], dfile = GG.mockFile(did); ok(dfile && dfile.slice(0, 5).toString() === '%PDF-', 'Drive’dagi fayl — imzolangan PDF');
        pdf = await raw(adm, dr.id); ok(pdf.b.equals(dfile), 'saytdagi va Drive’dagi PDF bir xil');
        const t2 = pdfText(pdf.b, 'ed2'); if (t2) { const pages = t2.split('\f').filter(x => x.trim()).length, seals = (t2.match(/ELEKTRON IMZO/g) || []).length; ok(pages >= 1 && seals === pages && t2.indexOf('TUZATILDI-SAYT') >= 0 && t2.indexOf('QORALAMA') < 0, 'imzo muhri har betda (' + seals + '/' + pages + '), tuzatish saqlangan'); ok(!/Tekshirish|verify|localhost|skanerlang/i.test(t2), 'muhrda «Haqiqiyligini tekshirish» yozuvi va havola yo‘q'); }
        try { fsx.writeFileSync(process.env.REP_OUT ? process.env.REP_OUT + '/signed.pdf' : '/dev/null', pdf.b); } catch (e) { /* ixtiyoriy */ }
        const recS = require('../src/db').get('reports', dr.id); ok(recS.signed.url === driveLink, 'QR kod Google Drive’dagi PDF ga olib boradi');
        r = await adm('PUT', '/api/reports/' + dr.id + '/doc', { blocks }); ok(r.s === 409, 'imzolangan hujjatni tahrirlab bo‘lmaydi');
        r = await adm('POST', '/api/reports/' + dr.id + '/sign', { password: process.env.ADMIN_PASSWORD }); ok(r.s === 409, 'ikkinchi marta imzolanmaydi');
        const Lc3 = await cl2('GET', '/api/reports'); ok(Lc3.j.list.some(x => x.id === dr.id && x.status === 'Imzolangan'), 'imzolangach mijozga ko‘rinadi');
        pdf = await raw(cl2, dr.id); ok(pdf.s === 200 && pdf.b.slice(0, 5).toString() === '%PDF-', 'mijoz imzolangan PDF ni ochadi');
        ok(((await cl2('GET', '/api/state')).j.alog || []).length > nA0, 'mijozga imzolangan hisobot haqida xabar keldi');
        const vi = await fetch(base + '/api/repverify/' + dr.id).then(x => x.json()); ok(vi.ok && vi.intact && vi.match && vi.signedBy && vi.drive === driveLink, 'tekshiruv: hujjat haqiqiy va Drive havolasi bor');
        const pg = await fetch(base + '/verify/' + dr.id + '?h=' + vi.code); const html = await pg.text(); ok(pg.status === 200 && html.indexOf('haqiqiy') >= 0 && html.indexOf('Mijoz Ikki') < 0, 'tekshiruv sahifasi ochiladi, mijoz ismi ko‘rsatilmaydi');
        const pr2 = await fetch(base + '/verify/' + dr.id + '/pdf?h=0000000000000000'); ok(pr2.status === 403, 'nazorat kodisiz PDF ochilmaydi');
        const nf0 = await fetch(base + '/verify/R999999'); ok(nf0.status === 404, 'noma‘lum hujjat topilmadi');
        /* Drive'siz imzolash (Google ulanmagan holat): QR saytdagi tekshiruv sahifasiga olib boradi */
        const free = drafts.filter(x => x.id !== dr.id && x.scope === 'client')[0];
        r = await adm('PUT', '/api/reports/' + free.id + '/doc', { blocks: (await adm('GET', '/api/reports/' + free.id + '/doc')).j.blocks }); ok(r.s === 200, 'ikkinchi qoralama ham saqlandi');
        r = await adm('POST', '/api/reports/' + free.id + '/sign', { password: process.env.ADMIN_PASSWORD, noDrive: true }); ok(r.s === 200 && !r.j.rec.drive && require('../src/db').get('reports', free.id).signed.url.indexOf('/verify/' + free.id) > 0, 'Drive’siz imzolash ishlaydi (QR saytga)');
        const vf = await fetch(base + '/api/repverify/' + free.id).then(x => x.json()); ok(vf.ok && vf.intact, 'Drive’siz imzolangan hujjat tekshiruvdan o‘tadi');
        /* Google Docs orqali tahrirlash: Docs yaratiladi -> PDF olinadi -> imzolanganda Docs o'chadi */
        const other = drafts.filter(x => x.id !== dr.id && x.id !== free.id)[0], rdb = () => require('../src/db').get('reports', other.id);
        r = await cl('POST', '/api/reports/' + other.id + '/gdoc', {}); ok(r.s === 403, 'operator Google Docs ocholmaydi');
        r = await adm('POST', '/api/reports/' + other.id + '/gdoc', {}); ok(r.s === 200 && r.j.rec.gdoc && /docs\.google\.com\/document\/d\//.test(r.j.rec.gdoc.link), 'Google Docs hujjati yaratildi');
        const gid1 = rdb().gdoc.id; r = await adm('POST', '/api/reports/' + other.id + '/gdoc', {}); ok(r.s === 200 && rdb().gdoc.id === gid1, 'Docs ikki marta yaratilmaydi');
        r = await adm('PUT', '/api/reports/' + other.id + '/doc', { blocks: (await adm('GET', '/api/reports/' + other.id + '/doc')).j.blocks }); ok(r.s === 409, 'Docs ochiq paytda saytda tahrirlab bo‘lmaydi');
        r = await adm('POST', '/api/reports/' + other.id + '/gdoc/pull', {}); ok(r.s === 200 && r.j.rec.pdfAt, 'Docs dan PDF olindi');
        pdf = await raw(adm, other.id); ok(pdf.s === 200 && /pdf/.test(pdf.ct || '') || pdf.s === 200, 'Docs dan olingan PDF ochiladi');
        const hdrs = await fetch(base + '/api/reports/' + other.id + '/pdf', { headers: { cookie: adm.cookie ? adm.cookie() : '' } }).then(x => x.headers.get('x-frame-options')).catch(() => 'SAMEORIGIN'); ok(hdrs === 'SAMEORIGIN' || hdrs === null, 'PDF sayt ichidagi oynada ochilishi mumkin (SAMEORIGIN)');
        r = await adm('POST', '/api/reports/' + other.id + '/sign', { password: process.env.ADMIN_PASSWORD }); ok(r.s === 200 && r.j.rec.status === 'Imzolangan' && r.j.rec.drive && !r.j.rec.gdoc && !rdb().gdoc, 'imzolangach Google Docs olib tashlandi, Drive da faqat PDF');
        ok(!require('../src/google').mockDoc(gid1), 'Docs fayli Drive dan o‘chirildi (soxta Google)');
        /* imzolangan va qoralama hisobotlarni o'chirish */
        const drv = rdb().drive; r = await adm('DELETE', '/api/reports/' + other.id); ok(r.s === 200, 'imzolangan hisobot o‘chirildi');
        ok(!require('../src/db').get('reports', other.id) && !require('../src/google').mockFile(drv.id), 'imzolangan hisobot va Drive dagi PDF nusxasi o‘chdi');
        r = await cl('DELETE', '/api/reports/' + free.id); ok(r.s === 403, 'operator hisobotni o‘chira olmaydi');
        r = await adm('DELETE', '/api/reports/' + free.id); ok(r.s === 200, 'Drive siz imzolangan hisobot ham o‘chirildi');
        r = await adm('POST', '/api/reports/generate', { kind: 'oylik', ref: '2026-02' }); const nd = r.j.made && r.j.made[0];
        if (nd) { r = await adm('DELETE', '/api/reports/' + nd.id); ok(r.s === 200, 'qoralama o‘chirildi'); pdf = await raw(adm, nd.id); ok(pdf.s === 403 || pdf.s === 404, 'o‘chirilgan qoralama PDF si yo‘q'); }
        /* ---- Google ulanishi ---- */
        const gst = (await adm('GET', '/api/google/status')).j; ok(gst.on && gst.mock && /\/api\/google\/callback$/.test(gst.redirect), 'Google (sinov) ulangan holatda, redirect manzili ko‘rsatiladi');
        r = await cl2('GET', '/api/google/status'); ok(r.s === 403, 'mijoz Google holatini ko‘ra olmaydi');
        r = await cl2('POST', '/api/google/cred', { cid: 'a.apps.googleusercontent.com', secret: 'GOCSPX-1234567890' }); ok(r.s === 403, 'mijoz Google kalitini yoza olmaydi');
        r = await adm('POST', '/api/google/cred', { cid: 'xato', secret: 'GOCSPX-1234567890' }); ok(r.s === 400, 'noto‘g‘ri Client ID rad etiladi');
        r = await adm('POST', '/api/google/cred', { cid: '123-abc.apps.googleusercontent.com', secret: 'GOCSPX-1234567890' }); ok(r.s === 200 && r.j.status.configured && r.j.status.src === 'site' && r.j.status.cid === '123-abc.apps.googleusercontent.com', 'Google kalitlari saytdan saqlandi');
        ok(!JSON.stringify((await adm('GET', '/api/google/status')).j).includes('GOCSPX'), 'Client secret brauzerga qaytarilmaydi');
        r = await fetch(base + '/api/google/callback?code=x&state=yo‘q', { redirect: 'manual' }); ok([401, 400].indexOf(r.status) >= 0, 'Google callback kirishsiz/noto‘g‘ri state rad etiladi');
      }
      const made = await require('../server.js').reportLoop(); const na2 = (await adm('GET', '/api/reports')).j.list.length; ok(na2 >= na, 'avtomatik tsikl xatosiz ishladi');
      r = await adm('POST', '/api/settings', { rep: { co: { name: 'BARLOS MChJ', stir: '123456789' }, own: { charter: 5e9, retained: 2e8 }, rate: { mgmt: 1.5, custody: 0.05, success: 10, hurdle: 0, profitTax: 15, divTax: 5, vat: 12, minOwn: 5, limit: 40, days: 365 }, tax: { vatPayer: 'Tekshiring', vatExempt: 'Tekshiring' } } }); ok(r.s === 200, 'hisobot sozlamalari saqlandi');
      r = await adm('POST', '/api/settings', { rep: { rate: { mgmt: 500 } } }); ok(r.s === 400, 'noto‘g‘ri stavka rad etildi');
    }
    r = await adm('GET', '/api/sources/test'); ok(r.s === 200 && Array.isArray(r.j.results), 'manbalar diagnostikasi ishlaydi (tarmoqsiz ham)');
      r = await cl3('POST', '/api/register', { email: 'mijoz3@test.uz', password: 'Mijoz12345', name: 'Mijoz Uch', agree: true }); ok(r.s === 200, 'mijoz3');
      /* 2.11: umumiy omonat signali: mijozlarga taqsimlab bir yo'la yozish */
      { const accBtc = (await cl('GET', '/api/state')).j.accounts[0].id; const d0 = Date.now() - 70 * 864e5, Cd = require('../public/core.js'), near = (a, b, e) => Math.abs(a - b) <= (e == null ? 1e-6 : e); const acc2 = (await cl3('GET', '/api/state')).j.accounts[0].id, acc1 = (await cl2('GET', '/api/state')).j.accounts[0].id; r = await adm('POST', '/api/assets', { sym: 'OMN8', name: 'Ikkinchi omonat', group: 'omonat', curr: 'UZS', price: 1, rate: 20, dpay: 'monthly', target: 0 }); ok(r.s === 200, 'OMN8'); st = await adm('GET', '/api/state'); const oid = st.j.assets.filter(a => a.sym === 'OMN8')[0].id;
        r = await adm('POST', '/api/tx', { acc: acc2, aid: oid, type: 'DEPOZIT', amount: 5000000, price: 1, cash: false, t: d0 }); ok(r.s === 200, '2-mijoz omonatga depozit: ' + JSON.stringify(r.j));
        r = await adm('POST', '/api/tx', { acc: acc1, aid: oid, type: 'DEPOZIT', amount: 15000000, price: 1, cash: false, t: d0 }); ok(r.s === 200, '1-mijoz omonatga depozit: ' + JSON.stringify(r.j));
        r = await adm('GET', '/api/deposits'); const pend = r.j.due.filter(x => x.aid === oid && !x.done && x.days <= 0 && x.amt > 0).sort((a, b) => a.date < b.date ? -1 : 1), dt = pend[0].date, grp = pend.filter(x => x.date === dt);
        ok(grp.length === 2 && new Set(grp.map(x => x.acc)).size === 2, 'signal ikki mijozga taqsimlangan: ' + grp.length);
        { const later = pend.filter(x => x.date > dt)[0]; if (later) { r = await adm('POST', '/api/deposits/accept-group', { aid: oid, date: later.date }); ok(r.s === 400 && /oldingi/.test(r.j.error), 'oldingi sanasiz umumiy signal rad'); } }
        r = await adm('POST', '/api/deposits/accept-group', { aid: oid, date: dt }); ok(r.s === 200 && r.j.ids.length === 2, 'umumiy signal tasdiqlandi: ' + JSON.stringify(r.j) + JSON.stringify(grp));
        r = await adm('POST', '/api/deposits/accept-group', { aid: oid, date: dt }); ok(r.s === 400, 'umumiy signal ikki marta yozilmaydi');
        r = await cl3('POST', '/api/deposits/accept-group', { aid: oid, date: dt }); ok(r.s === 403, 'mijoz umumiy signalni tasdiqlay olmaydi: ' + r.s + JSON.stringify(r.j));
        /* avto-chiqarish yoqilsa, vaqti kelgan omonat foizi o'zi taqsimlanadi (2.16.0) */
        r = await adm('GET', '/api/deposits'); const pend2 = r.j.due.filter(x => x.aid === oid && !x.done && x.days <= 0 && x.amt > 0);
        if (pend2.length) { r = await adm('POST', '/api/settings', { autoRel: true }); ok(r.s === 200, 'avto-chiqarish yoqildi');
          r = await adm('GET', '/api/deposits'); ok(r.j.due.filter(x => x.aid === oid && !x.done && x.days <= 0 && x.amt > 0).length === 0, 'omonat foizi tasdiqlashsiz taqsimlandi (' + pend2.length + ' ta)');
          r = await adm('POST', '/api/settings', { autoRel: false }); }
        else ok(true, 'avto-taqsimlash: kutilayotgan signal qolmagan');
        /* aktiv statistikasi */
        st = await adm('GET', '/api/state'); const SA = { fx: st.j.settings.fx, assets: st.j.assets, accounts: st.j.accounts, tx: st.j.tx }, bt = SA.assets.filter(a => a.sym === 'BTC')[0], as = Cd.assetStats(SA, SA.accounts.filter(a => a.id === accBtc), bt, Date.now());
        ok(as.qty > 0 && near(as.total, as.realized + as.unreal + as.income, 1), 'aktiv daromadi: realizatsiya + baholash + foiz = jami: ' + as.total + ' vs ' + (as.realized + as.unreal + as.income));
        const om = SA.assets.filter(a => a.id === oid)[0], os = Cd.assetStats(SA, SA.accounts.filter(a => a.id === acc1), om, Date.now()); ok(os.inn >= 15000000 && os.coef > 0.5 && near(os.total, os.realized + os.unreal + os.income, 1), 'omonat statistikasi: ' + JSON.stringify([os.inn, os.coef, os.total, os.realized, os.unreal, os.income, os.cost, os.value, os.out]));
        r = await adm('POST', '/api/assets', { id: bt.id, sym: 'BTC', group: 'kripto', curr: 'USD', isin: 'uz1234567890', issuer: 'Test Emitent' }); ok(r.s === 200, 'ISIN saqlandi: ' + JSON.stringify(r.j)); st = await cl2('GET', '/api/state'); ok(st.j.assets.filter(a => a.sym === 'BTC')[0].isin === 'UZ1234567890', 'mijoz ISIN ni ko‘radi'); }
      /* 2.11: profil */
      { r = await cl4('POST', '/api/register', { email: 'mijoz4@test.uz', password: 'Mijoz12345', name: 'Mijoz To‘rt', agree: true }); ok(r.s === 200, 'mijoz4'); const cA = cl3, cB = cl4; const me1 = (await cA('GET', '/api/state')).j.me, me2 = (await cB('GET', '/api/state')).j.me, admMe = (await adm('GET', '/api/state')).j.me;
        r = await cA('POST', '/api/me/profile', { username: 'Aziz_Invest', bio: 'Salom' }); ok(r.s === 200 && r.j.profile.username === 'aziz_invest', 'username saqlandi: ' + JSON.stringify(r.j));
        r = await cB('POST', '/api/me/profile', { username: 'aziz_invest' }); ok(r.s === 400, 'username band');
        r = await cB('POST', '/api/me/profile', { username: '1ab' }); ok(r.s === 400, 'username formati');
        r = await cB('POST', '/api/me/profile', { username: 'admin' }); ok(r.s === 400, 'zahiradagi username');
        r = await cA('POST', '/api/me/profile', { username: 'aziz2' }); ok(r.s === 200, 'username o‘zgartirildi'); st = await cA('GET', '/api/state'); ok(st.j.me.id === me1.id && st.j.me.username === 'aziz2', 'ID o‘zgarmadi');
        const png = 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG'), Buffer.alloc(300, 1)]).toString('base64');
        r = await cA('POST', '/api/me/avatar', { data: png }); ok(r.s === 200 && r.j.av > 0, 'rasm yuklandi'); r = await cA('POST', '/api/me/avatar', { data: 'data:image/png;base64,AAAA' }); ok(r.s === 400, 'noto‘g‘ri rasm rad');
        const gi = await fetch(base + '/api/avatar/' + me1.id, { headers: { cookie: cA.ck() } }); ok(gi.status === 200 && /image\/png/.test(gi.headers.get('content-type')), 'avatar xizmat qiladi');
        /* ---- chat ---- */
        r = await cB('GET', '/api/chat/users?q=aziz2'); ok(r.s === 200 && r.j.users.length === 1 && !('email' in r.j.users[0]), 'aniq username topiladi, email yo‘q: ' + JSON.stringify(r.j));
        r = await cB('GET', '/api/chat/users?q=azi'); ok(r.j.users.length === 0, 'findable emas: qisman qidiruvda topilmaydi: ' + JSON.stringify(r.j));
        r = await cB('POST', '/api/chat/dm', { to: '@aziz2' }); ok(r.s === 200, 'DM yaratildi'); const dm = r.j.id;
        r = await cB('POST', '/api/chat/' + dm + '/send', { text: 'Salom!' }); ok(r.s === 200 && r.j.msg.seq === 1, 'DM yuborildi');
        r = await cA('POST', '/api/chat/' + dm + '/send', { text: 'Va alaykum' }); ok(r.s === 200 && r.j.msg.seq === 2, 'javob: ' + r.s + JSON.stringify(r.j)); r = await cA('GET', '/api/chat/' + dm); ok(r.j.msgs.length === 2 && r.j.msgs[1].prev === r.j.msgs[0].hash, 'hash zanjiri ulangan');
        r = await adm('GET', '/api/chat/' + dm); ok(r.s === 403, 'begona chatni o‘qiy olmaydi (admin ham a’zo bo‘lmasa)');
        /* ---- chatda fayl yuborish (2.22.0) ---- */
        { const upl = async (c, chat, name, buf, q) => { const x = await fetch(base + '/api/chat/' + chat + '/upload?name=' + encodeURIComponent(name) + (q || ''), { method: 'POST', headers: { 'content-type': 'application/octet-stream', cookie: c.ck() }, body: buf }); let j = {}; try { j = await x.json(); } catch (e) { /* JSON emas */ } return { s: x.status, j }; };
          const got = async (c, chat, seq, q) => { const x = await fetch(base + '/api/chat/' + chat + '/file/' + seq + (q || ''), { headers: { cookie: c.ck() } }); return { s: x.status, b: Buffer.from(await x.arrayBuffer()), h: x.headers }; };
          const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'), pdfb = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF'), txt = Buffer.from('maxfiy hisobot\n');
          r = await upl(cB, dm, 'rasm.png', png, '&caption=' + encodeURIComponent('Mana rasm')); ok(r.s === 200 && r.j.msg.att && r.j.msg.att.kind === 'image' && r.j.msg.text === 'Mana rasm' && r.j.msg.seq === 3, 'rasm izoh bilan yuborildi: ' + r.s + JSON.stringify(r.j)); const iseq = r.j.msg.seq;
          r = await upl(cB, dm, 'hisobot.pdf', pdfb); ok(r.s === 200 && r.j.msg.att.mime === 'application/pdf' && r.j.msg.att.size === pdfb.length, 'PDF yuborildi'); const pseq = r.j.msg.seq;
          r = await upl(cB, dm, 'xavfli.html', Buffer.from('<script>alert(1)</script>')); ok(r.s === 200 && r.j.msg.att.kind === 'file' && r.j.msg.att.mime === 'application/octet-stream', 'HTML fayl oddiy fayl sifatida (brauzerda ochilmaydi)'); const hseq = r.j.msg.seq;
          r = await upl(cB, dm, 'soxta.png', Buffer.from('bu rasm emas, matn')); ok(r.s === 200 && r.j.msg.att.kind === 'file', 'rasm kengaytmali, lekin rasm bo‘lmagan fayl rasm hisoblanmaydi');
          r = await upl(cB, dm, 'n.txt', txt); const tseq = r.j.msg.seq; ok(r.s === 200 && r.j.msg.att.kind === 'file', 'matn fayl yuborildi');
          r = await upl(cB, dm, 'bosh.txt', Buffer.alloc(0)); ok(r.s === 400, 'bo‘sh fayl rad etiladi');
          r = await upl(cB, dm, 'katta.bin', Buffer.alloc(15 * 1024 * 1024 + 10, 1)); ok(r.s === 413 || r.s === 400, 'katta fayl (>15 MB) rad etiladi: ' + r.s);
          r = await got(cA, dm, iseq); ok(r.s === 200 && r.b.equals(png) && r.h.get('content-type') === 'image/png', 'qabul qiluvchi rasmni ko‘radi'); ok(/inline/.test(r.h.get('content-disposition') || '') && r.h.get('x-content-type-options') === 'nosniff', 'rasm brauzerda ochiladi, nosniff');
          r = await got(cA, dm, hseq); ok(r.s === 200 && /attachment/.test(r.h.get('content-disposition') || '') && r.h.get('content-type') === 'application/octet-stream', 'HTML faqat yuklab olinadi');
          r = await got(cA, dm, tseq, '?dl=1'); ok(r.s === 200 && r.b.equals(txt) && /n\.txt/.test(r.h.get('content-disposition') || ''), 'matn fayl nomi bilan yuklab olinadi');
          r = await got(adm, dm, iseq); ok(r.s === 403, 'begona (a’zo bo‘lmagan) faylni ololmaydi');
          r = await got(cA, dm, 1); ok(r.s === 404, 'faylsiz xabar uchun 404');
          r = await upl(adm, dm, 'a.txt', txt); ok(r.s === 403, 'a’zo bo‘lmagan fayl yubora olmaydi');
          r = await cA('GET', '/api/chat/' + dm); ok(r.j.msgs.length >= 7 && r.j.msgs.filter(m => m.att).length >= 5 && !JSON.stringify(r.j).includes('"sha"'), 'xabarlarda fayl ma’lumoti bor, ichki sha ko‘rinmaydi'); ok(typeof r.j.chat.peer === 'number', 'o‘qilganlik (peer) hisoblanadi');
          r = await cA('GET', '/api/chat/' + dm + '/verify'); ok(r.j.ok === true, 'fayllar bilan ham xabarlar zanjiri butun');
          const cdb = require('../src/db'), mm = cdb.get('cmsg', dm + ':0000003'); mm.att.sha = '0'.repeat(64); cdb.put('cmsg', mm, true); r = await cA('GET', '/api/chat/' + dm + '/verify'); ok(r.j.ok === false, 'fayl hashi almashtirilsa zanjir buzilganini ko‘rsatadi'); mm.att.sha = require('crypto').createHash('sha256').update(png).digest('hex'); cdb.put('cmsg', mm, true);
          r = await cA('GET', '/api/chat/' + dm + '/verify'); ok(r.j.ok === true, 'asl holatida zanjir tiklandi'); }
        await cA('POST', '/api/me/profile', { dm: 'staff' }); r = await cB('POST', '/api/chat/' + dm + '/send', { text: 'yana' }); ok(r.s === 403, 'faqat xodimlardan qabul qilish: ' + r.s + JSON.stringify(r.j));
        await cA('POST', '/api/me/profile', { dm: 'all' });
        r = await adm('POST', '/api/chat/dm', { to: me1.id }); ok(r.s === 200, 'xodim istalgan mijozga yoza oladi');
        r = await adm('POST', '/api/chat/create', { type: 'channel', title: 'BARLOS yangiliklari', public: true, disc: true }); ok(r.s === 200 && r.j.disc, 'kanal + muhokama guruhi: ' + JSON.stringify(r.j)); const ch = r.j.id, gp = r.j.disc;
        r = await cA('GET', '/api/chat/list'); ok(r.j.dir.some(c => c.id === ch), 'ochiq kanal katalogda');
        r = await cA('POST', '/api/chat/join', { id: ch }); ok(r.s === 200, 'kanalga qo‘shildi: ' + r.s + JSON.stringify(r.j));
        r = await cA('POST', '/api/chat/' + ch + '/send', { text: 'men yozaman' }); ok(r.s === 403, 'kanalga faqat admin yozadi');
        r = await adm('POST', '/api/chat/' + ch + '/send', { text: 'Yangi omonat stavkasi' }); ok(r.s === 200, 'kanal posti');
        r = await cA('GET', '/api/chat/' + gp); const mir = r.j.msgs.filter(m => m.fwd)[0]; ok(r.s === 200 && mir && mir.fwd.chat === ch, 'post muhokama guruhiga ko‘chdi');
        r = await cA('POST', '/api/chat/' + gp + '/send', { text: 'Rahmat', reply: mir.seq }); ok(r.s === 200, 'izoh'); r = await cA('GET', '/api/chat/' + ch); ok(r.j.msgs.filter(m => !m.sys)[0].cc === 1, 'izohlar soni kanal postida');
        r = await cA('POST', '/api/chat/' + gp + '/members', { add: [me2.id] }); ok(r.s === 403, 'oddiy a’zo qo‘sha olmaydi');
        r = await cA('POST', '/api/chat/create', { type: 'group', title: 'Investorlar', members: [me2.id] }); ok(r.s === 200, 'mijoz guruh yaratdi'); const grp2 = r.j.id; r = await cB('GET', '/api/chat/' + grp2); ok(r.s === 200 && r.j.chat.role === 'member', 'a’zo guruhni ko‘radi');
        r = await cB('POST', '/api/chat/' + grp2 + '/send', { text: 'x'.repeat(4001) }); ok(r.s === 400, 'uzun xabar rad');
        const Ch = require('../src/chat'), dbm = require('../src/db');
        ok(Ch.verify(dm).ok && Ch.verify(ch).ok && Ch.verify(grp2).ok, 'zanjirlar butun');
        const m1 = dbm.get('cmsg', Ch.mid(dm, 1)); m1.text = 'Soxta matn'; dbm.put('cmsg', m1, true); let vr = Ch.verify(dm); ok(!vr.ok && vr.broken === 1, 'o‘zgartirilgan xabar aniqlandi: ' + JSON.stringify(vr));
        m1.text = 'Salom!'; dbm.put('cmsg', m1, true); ok(Ch.verify(dm).ok, 'tiklangach zanjir butun');
        dbm.db.prepare("DELETE FROM docs WHERE coll='cmsg' AND id=?").run(Ch.mid(dm, 2)); vr = Ch.verify(dm); ok(!vr.ok, 'o‘chirilgan xabar aniqlandi: ' + vr.why);
        const m3 = dbm.get('cmsg', Ch.mid(grp2, 1)); const keep = m3.sig; m3.sig = 'x'.repeat(32); dbm.put('cmsg', m3, true); ok(!Ch.verify(grp2).ok, 'imzo buzilishi aniqlandi'); m3.sig = keep; dbm.put('cmsg', m3, true);
        r = await cA('GET', '/api/chat/' + grp2 + '/verify'); ok(r.s === 200 && r.j.ok, 'verify API'); }
    /* ---- Buxgalteriya (2.12.0) ---- */
    { const Y = new Date().getFullYear(), T0 = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
      let r = await cl('GET', '/api/acx/report'); ok(r.s === 403, 'mijoz buxgalteriyani ko‘ra olmaydi');
      r = await adm('POST', '/api/acx/cfg', { charter: { amount: 3000000000, date: Y + '-01-15', paidPct: 100, nominal: 10000, holders: [{ name: 'Aksiyador 1', pct: 60 }, { name: 'Aksiyador 2', pct: 40 }] }, mgr: { on: true, pct: 5, base: 'profit' } }); ok(r.s === 200, 'buxg. sozlama: ' + JSON.stringify(r.j));
      r = await adm('POST', '/api/acx/cfg', { charter: { amount: 1000, holders: [{ name: 'A', pct: 50 }] } }); ok(r.s === 400, 'aksiyador ulushlari 100% bo‘lmasa rad');
      r = await adm('POST', '/api/acx/emp', { name: 'Rahbar Test', role: 'rahbar', from: Y + '-01-01', salary: 25000000, position: 'Direktor' }); ok(r.s === 200, 'rahbar qo‘shildi: ' + JSON.stringify(r.j)); const rid = r.j.emp.id;
      r = await adm('POST', '/api/acx/emp', { name: 'Ikkinchi Rahbar', role: 'rahbar', from: Y + '-02-01', salary: 1000000 }); ok(r.s === 400, 'ikkinchi Rahbar rad etildi');
      r = await adm('POST', '/api/acx/emp', { name: 'Bosh Buxgalter', role: 'xodim', from: Y + '-01-01', salary: 15000000, pinfl: '12345' }); ok(r.s === 400, 'PINFL noto‘g‘ri rad');
      r = await adm('POST', '/api/acx/emp', { name: 'Bosh Buxgalter', role: 'xodim', from: Y + '-01-01', salary: 15000000, pinfl: '12345678901234' }); ok(r.s === 200, 'xodim qo‘shildi');
      r = await adm('POST', '/api/acx/emp', { id: rid, name: 'Rahbar Test', role: 'rahbar', from: Y + '-01-01', salary: 30000000 }); ok(r.s === 400, 'oklad o‘zgarishida sana talab qilinadi');
      r = await adm('POST', '/api/acx/con', { code: 'SH-01', party: 'Ofis egasi', subject: 'Ijara', total: 120000000, start: Y + '-01-01', months: 12, acct: '9220' }); ok(r.s === 200, 'shartnoma qo‘shildi: ' + JSON.stringify(r.j));
      r = await adm('POST', '/api/acx/con', { code: 'SH-01', party: 'Boshqa', total: 5 }); ok(r.s === 400, 'shartnoma kodi takrorlanmaydi');
      r = await adm('POST', '/api/acx/pay', { con: 'SH-01', date: Y + '-01-25', amount: 10000000 }); ok(r.s === 200, 'to‘lov'); const pid = r.j.pay.id;
      r = await adm('POST', '/api/acx/pay', { con: 'YO‘Q', date: Y + '-01-25', amount: 1 }); ok(r.s === 400, 'noma’lum shartnomaga to‘lov rad');
      r = await adm('POST', '/api/acx/je', { date: Y + '-01-31', dt: '4010', kt: '9030', amt: 400000000, note: 'Test boshqaruv haqi' }); ok(r.s === 200, 'qo‘lda yozuv'); const jid = r.j.je.id;
      r = await adm('POST', '/api/acx/je', { date: Y + '-01-31', dt: '9999', kt: '9030', amt: 1, note: 'xato' }); ok(r.s === 400, 'noma’lum hisobvaraq rad');
      r = await adm('POST', '/api/acx/je', { date: Y + '-01-31', dt: '4010', kt: '9910', amt: 1, note: 'xato' }); ok(r.s === 400, '9910 qo‘lda ishlatilmaydi');
      r = await adm('GET', '/api/acx/report?year=' + Y + '&upto=' + Y + '-12-31'); ok(r.s === 200, 'buxg. hisobot: ' + r.s);
      const R = r.j; ok(R.checks.every(c => c.ok), 'barcha nazoratlar o‘tdi: ' + JSON.stringify(R.checks.filter(c => !c.ok)));
      const bl = {}; R.balans.forEach(b => { if (b.code) bl[b.code] = b; }); ok(Math.abs(bl['400'].end - bl['780'].end) < 1 && bl['400'].end > 0, 'balans: aktiv = passiv (' + bl['400'].end + ')');
      ok(bl['410'].end === 3000000000, 'ustav kapitali balansda'); ok(R.charter.holders.length === 2, 'aksiyadorlar saqlandi');
      const pr = R.payroll[0]; ok(pr && pr.gross === 40000000 && pr.jshds === 4800000 && pr.inps === 40000, 'maosh: JShDS 12%, INPS 0.1%: ' + JSON.stringify(pr && [pr.gross, pr.jshds, pr.inps]));
      const m1 = R.mgr[0]; ok(m1 && m1.share > 0 && m1.share === Math.round(Math.max(0, m1.cum) * 0.05), 'Rahbar ulushi 5%: ' + JSON.stringify(m1));
      const t5 = R.tb.filter(x => x.code === '5110-R')[0], t6 = R.tb.filter(x => x.code === '6710-R')[0]; ok(Math.abs(t5.close - t6.close) < 1 && t5.close >= 0, 'maxsus schyot 5110-R = Rahbar qarzi');
      const cn = R.contracts[0]; ok(cn.total === 120000000 && cn.paid === 10000000 && cn.accrued >= 10000000, 'shartnoma hisoblandi: ' + JSON.stringify(cn));
      ok(R.pnl.filter(x => x.code === '270')[0].res === R.summary.net, 'sof foyda 2-shakl bilan mos');
      r = await adm('POST', '/api/acx/pay/' + pid + '/void', { reason: '' }); ok(r.s === 400, 'sababsiz bekor qilish rad');
      r = await adm('POST', '/api/acx/pay/' + pid + '/void', { reason: 'xato kiritilgan' }); ok(r.s === 200, 'to‘lov bekor qilindi');
      r = await adm('POST', '/api/acx/je/' + jid + '/void', { reason: 'sinov tugadi' }); ok(r.s === 200, 'yozuv bekor qilindi');
      r = await adm('GET', '/api/acx/report?year=' + Y + '&upto=' + Y + '-12-31'); ok(r.j.checks.every(c => c.ok) && r.j.contracts[0].paid === 0, 'bekor qilingach ham nazorat o‘tadi');
      r = await adm('GET', '/api/acx/report?year=1999'); ok(r.s === 400, 'yil noto‘g‘ri');
      const pf = await fetch(base + '/api/acx/pdf?year=' + Y + '&upto=' + Y + '-12-31' + '&kind=toliq', { headers: { cookie: adm.ck() } }); const pb = Buffer.from(await pf.arrayBuffer()); ok(pf.status === 200 && pb.slice(0, 4).toString() === '%PDF', 'buxg. PDF tayyor');
      r = await adm('GET', '/api/acx/data'); ok(r.s === 200 && r.j.emps.length === 2 && r.j.pays.length === 1 && r.j.manual.length === 1, 'ma’lumotlar o‘chirilmagan');
      /* ---- Chorak yopish: xizmat haqi avtomatik undiriladi (2.13.0) ---- */
      { const Cc = require('../public/core.js'), Q = require('../src/quarters'), RP = require('../src/reports'), stt = (await adm('GET', '/api/state')).j, uz = stt.assets.filter(a => a.sym === 'UZS')[0].id, aq = (await cl4('GET', '/api/state')).j.accounts[0].id;
        const pk = Q.prevKey(Q.qOfDate(T0)), pper = RP.periodOf('chorak', pk), cur = Q.qOfDate(T0);
        r = await cl('GET', '/api/acx/quarters'); ok(r.s === 403, 'mijoz chorak yopa olmaydi');
        r = await adm('POST', '/api/tx', { acc: aq, aid: uz, type: 'DEPOZIT', amount: 100000000, price: 1, t: RP.endMs(pper.from) - 12 * 3600e3 }); ok(r.s === 200, 'o‘tgan chorakka depozit: ' + JSON.stringify(r.j));
        r = await adm('GET', '/api/acx/quarters'); ok(r.s === 200 && r.j.next === pk && r.j.quarters.length >= 1, 'yopiladigan chorak topildi: ' + JSON.stringify(r.j));
        r = await adm('GET', '/api/acx/quarter/' + pk); const row = r.j.rows.filter(x => x.accId === aq)[0]; ok(r.s === 200 && row && row.mgmt > 0 && row.due > 0 && !r.j.closed, 'oldindan ko‘rish: haq hisoblandi ' + JSON.stringify(row));
        ok(row.mgmt > 0 && row.mgmt < row.nav * 0.015, 'boshqaruv haqi yillik 1.5% dan CHORAKKA mos (' + row.mgmt + ' / ' + row.nav + ')');
        r = await adm('POST', '/api/acx/quarter/' + cur + '/close', {}); ok(r.s === 400, 'tugamagan chorakni yopib bo‘lmaydi');
        r = await cl('POST', '/api/acx/quarter/' + pk + '/close', {}); ok(r.s === 403, 'mijoz chorak yopa olmaydi (POST)');
        const stb = (await adm('GET', '/api/state')).j, bal0 = Cc.view({ fx: stb.fx, assets: stb.assets, accounts: stb.accounts, tx: stb.tx, now: Date.now() }, stb.accounts.filter(a => a.id === aq)[0]).T;
        r = await adm('POST', '/api/acx/quarter/' + pk + '/close', {}); ok(r.s === 200 && r.j.close.charged > 0, 'chorak yopildi: ' + JSON.stringify(r.j.close && r.j.close.totals));
        const cr = r.j.close, rowC = cr.rows.filter(x => x.accId === aq)[0];
        r = await adm('POST', '/api/acx/quarter/' + pk + '/close', {}); ok(r.s === 400, 'chorak ikki marta yopilmaydi');
        const st2 = (await adm('GET', '/api/state')).j, fee = st2.tx.filter(t => t.type === 'FEE' && t.acc === aq);
        ok(fee.length === 1 && Math.abs(fee[0].amount - rowC.charged) < 0.01 && fee[0].t === RP.endMs(pper.to), 'mijoz hisobida “Xizmat haqi” yozuvi chorak oxiri sanasi bilan');
        const bal1 = Cc.view({ fx: st2.fx, assets: st2.assets, accounts: st2.accounts, tx: st2.tx, now: Date.now() }, st2.accounts.filter(a => a.id === aq)[0]).T;
        ok(Math.abs((bal0 - bal1) - rowC.charged) < 0.01, 'hisob qoldig‘i haq miqdoriga kamaydi');
        const pq = st2.accounts.filter(a => a.id === aq)[0].prevQ; ok(typeof pq === 'number' && pq > 0 && pq <= 100000000, 'oldingi chorak balansi avtomatik: ' + pq);
        r = await adm('GET', '/api/acx/quarters'); ok(r.j.quarters.filter(x => x.key === pk)[0].closed === true && r.j.next !== pk, 'chorak yopilgan deb belgilandi');
        r = await adm('GET', '/api/acx/report?year=' + Y + '&upto=' + Y + '-12-31'); const R2 = r.j; ok(R2.checks.every(c => c.ok), 'yopishdan keyin ham nazoratlar o‘tadi: ' + JSON.stringify(R2.checks.filter(c => !c.ok)));
        const mk2 = pper.to.slice(0, 7); ok(R2.revenueByMonth[mk2] && Math.abs(R2.revenueByMonth[mk2].mgmt - cr.rev.mgmt) < 0.01 && cr.rev.mgmt > 0, 'daromad faqat haqiqatda undirilgan haqdan');
        ok(R2.mgr.every(x => /^\d{4}-Q[1-4]$/.test(x.k)), 'Rahbar ulushi CHORAKLIK: ' + R2.mgr.map(x => x.k).join(','));
        const j2 = R2.journal.filter(e => e.doc === 'Tushum-' + mk2)[0]; ok(j2 && j2.d === pper.to, 'haq chorak oxiri kuni daromadga kirdi');
      }
      /* ---- Yangi amal: bitta oyna, bir yoki ko'p hisobga (2.14.0) ---- */
      { const stA = (await adm('GET', '/api/state')).j, uz = stA.assets.filter(a => a.sym === 'UZS')[0].id, a3 = (await cl3('GET', '/api/state')).j.accounts[0].id, a4 = (await cl4('GET', '/api/state')).j.accounts[0].id, n0 = stA.tx.length;
        r = await cl4('POST', '/api/amal/preview', { kind: 'in', accs: [a3], total: 1000 }); ok(r.s === 403, 'mijoz amal kirita olmaydi');
        r = await adm('POST', '/api/amal/preview', { kind: 'in', accs: [a3, a4], total: 1000000, aid: uz }); ok(r.s === 200 && r.j.rows.length === 2 && r.j.ok && Math.abs(r.j.total - 1000000) < 0.01, 'ko‘p hisobga kirim ko‘rib chiqildi: ' + JSON.stringify(r.j));
        ok((await adm('GET', '/api/state')).j.tx.length === n0, 'ko‘rib chiqish hech narsa yozmaydi');
        r = await adm('POST', '/api/amal', { kind: 'in', accs: [a3, a4], total: 1000000, aid: uz, note: 'sinov' }); ok(r.s === 200 && r.j.rows.length === 2, 'amal bajarildi (2 hisob, bitta bitim)');
        { const blk0 = r.j.blk, pdfb = require('fs').readFileSync(require('path').join(__dirname, '..', 'assets', 'fonts', 'DejaVuSans.ttf')).slice(0, 0); const pb = await require('../src/docpdf').render([{ t: 'header', title: 'Tasdiq', sub: '' }], { title: 'T' }, {});
          const pr = await fetch(base + '/api/amal/' + blk0 + '/proof', { method: 'POST', headers: { cookie: adm.ck(), 'content-type': 'application/pdf', 'x-filename': 'broker.pdf' }, body: pb }); ok(pr.status === 200, 'qo‘lda amalga tasdiqlovchi PDF biriktirildi');
          const tx0 = (await adm('GET', '/api/state')).j.tx.filter(t => t.blk === blk0)[0]; ok(tx0 && tx0.proof && tx0.proof.name === 'broker.pdf', 'tasdiqlovchi fayl amal yozuviga bog‘landi');
          const pv = await fetch(base + '/api/tx/' + tx0.id + '/proof', { headers: { cookie: adm.ck() } }); ok(pv.status === 200, 'tasdiqlovchi fayl ochiladi'); }
        const stB = (await adm('GET', '/api/state')).j; ok(stB.tx.length === n0 + 2 && new Set(stB.tx.slice(n0).map(t => t.blk)).size === 1 && stB.tx.slice(n0).every(t => t.type === 'DEPOZIT' && t.chan === 'Amal'), 'ikkita DEPOZIT, bitta bitim raqami');
        r = await adm('POST', '/api/amal/preview', { kind: 'out', accs: [a4], total: 999999999999, aid: uz }); ok(r.s === 200 && !r.j.ok && r.j.rows[0].error, 'yetmaydigan chiqim ko‘rib chiqishda xato ko‘rsatadi: ' + JSON.stringify(r.j.rows[0]));
        r = await adm('POST', '/api/amal', { kind: 'out', accs: [a4], total: 999999999999, aid: uz }); ok(r.s === 400, 'yetmaydigan chiqim bajarilmaydi');
        ok((await adm('GET', '/api/state')).j.tx.length === n0 + 2, 'xato amal hech narsa yozmadi');
        r = await adm('POST', '/api/amal', { kind: 'out', accs: [a3, a4], rows: [{ acc: a3, amount: 1000 }, { acc: a4, amount: 2000 }], aid: uz }); ok(r.s === 200 && r.j.rows.length === 2 && r.j.rows.every(o => o.type === 'WITHDRAW'), 'qo‘lda miqdorlar bilan chiqim');
        r = await adm('POST', '/api/amal', { kind: 'zzz', accs: [a3], total: 1 }); ok(r.s === 400, 'noma’lum amal turi rad etiladi');
      }
    }
    /* ===== Karta orqali onlayn depozit (bank ekvayringi; sinov banki) ===== */
    { const BP = require('../src/bankpay'), mb = BP.get(), cs = async () => (await cl4('GET', '/api/state')).j, a4 = (await cs()).accounts[0].id;
      const hook = async (obj, sig) => { const body = JSON.stringify(obj), w = await fetch(base + '/api/webhook/bankpay', { method: 'POST', headers: { 'content-type': 'application/json', 'x-signature': sig === undefined ? BP.sign('mock-secret', body) : sig }, body }); let j = {}; try { j = await w.json(); } catch (e) { /* bo'sh */ } return { s: w.status, j }; };
      const nTx = async () => (await cs()).tx.length, depOf = async id => (await cs()).dep.filter(x => x.id === id)[0];
      let st0 = await cs(); ok(st0.settings.bankpay.on && st0.settings.bankpay.mock, 'karta to‘lovi ulangan (sinov banki)');
      r = await cl4('POST', '/api/dep', { acc: a4, amount: 500, method: 'card' }); ok(r.s === 400, 'kam summa rad etiladi');
      r = await cl4('POST', '/api/dep', { acc: a4, amount: 60000000, method: 'card' }); ok(r.s === 400, 'yuqori chegaradan oshiq summa rad etiladi');
      r = await cl4('POST', '/api/dep', { acc: a4, amount: 250000, method: 'card' }); ok(r.s === 200 && /^\/pay\/mock\/D/.test(r.j.payUrl), 'karta arizasi yaratildi, bank sahifasi manzili: ' + JSON.stringify(r.j)); const id = r.j.id, n0 = await nTx();
      let d = await depOf(id); ok(d.online && d.status === 'To‘lov kutilmoqda' && d.steps.created && !d.steps.charged && !d.steps.credited, '1-bosqich: ariza yaratildi');
      r = await adm('POST', '/api/dep/' + id, { status: 'Bajarildi' }); ok(r.s === 400, 'admin karta to‘lovini qo‘lda tasdiqlay olmaydi');
      r = await hook({ order_id: id, id: 'X1', status: 'paid', amount: 25000000 }, 'xato-imzo'); ok(r.s === 400 && (await nTx()) === n0, 'imzosi noto‘g‘ri callback rad etildi, hisobga yozilmadi');
      r = await hook({ order_id: id, id: 'X1', status: 'paid', amount: 25000000 }); ok(r.s === 200 && r.j.result === 'tasdiqlanmadi' && (await nTx()) === n0, 'bank o‘zi tasdiqlamasa, callbackka ishonilmaydi: ' + JSON.stringify(r.j));
      mb.set(id, 'paid'); r = await hook({ order_id: id, id: 'X1', status: 'paid', amount: 25000000 }); ok(r.s === 200 && r.j.result === 'ok', 'to‘lov tasdiqlandi: ' + JSON.stringify(r.j));
      d = await depOf(id); const sx = await cs(), last = sx.tx[sx.tx.length - 1]; ok(d.status === 'Bajarildi' && d.steps.charged && d.steps.credited && !d.steps.received && sx.tx.length === n0 + 1 && last.type === 'DEPOZIT' && last.amount === 250000 && last.acc === a4, '2-3 bosqich: kartadan yechildi, hisob to‘ldirildi (+250 000)');
      r = await hook({ order_id: id, id: 'X1', status: 'paid', amount: 25000000 }); ok(r.j.result === 'allaqachon' && (await nTx()) === n0 + 1, 'takroriy callback ikkinchi marta yozmaydi');
      r = await cl4('POST', '/api/dep/' + id + '/received', {}); ok(r.s === 403, 'mijoz "bank hisobiga tushdi" bosa olmaydi');
      r = await adm('POST', '/api/dep/' + id + '/received', { ref: 'ko‘chirma 55' }); ok(r.s === 200, 'admin: bank hisobiga tushdi'); d = await depOf(id); ok(d.steps.sent && d.steps.received, '4-5 bosqich: bank hisob-kitobi tasdiqlandi');
      r = await adm('POST', '/api/dep/' + id + '/received', {}); ok(r.s === 400, 'ikkinchi marta tasdiqlab bo‘lmaydi');
      /* summa mos kelmasa */
      r = await cl4('POST', '/api/dep', { acc: a4, amount: 100000, method: 'card' }); const id2 = r.j.id, n1 = await nTx(); mb.set(id2, 'paid', 99000);
      r = await hook({ order_id: id2, id: 'X2', status: 'paid', amount: 9900000 }); d = await depOf(id2); ok(r.j.result === 'summa' && d.status === 'Tekshiruv kerak' && (await nTx()) === n1, 'summa mos kelmasa hisobga tushirilmaydi, tekshiruvga qo‘yiladi');
      r = await adm('POST', '/api/dep/' + id2, { status: 'Bajarildi', amount: 99000 }); ok(r.s === 200 && (await nTx()) === n1 + 1, 'admin tekshirib, haqiqiy summani tasdiqladi');
      /* bank rad etdi */
      r = await cl4('POST', '/api/dep', { acc: a4, amount: 120000, method: 'card' }); const id3 = r.j.id, n2 = await nTx(); mb.set(id3, 'failed');
      r = await hook({ order_id: id3, id: 'X3', status: 'failed', amount: 12000000 }); d = await depOf(id3); ok(r.j.result === 'rad' && d.status === 'Rad etildi' && (await nTx()) === n2, 'bank rad etsa hisobga tushmaydi');
      /* mijoz bankdan qaytganda holat bankdan so'raladi */
      r = await cl4('POST', '/api/dep', { acc: a4, amount: 130000, method: 'card' }); const id4 = r.j.id, n3 = await nTx(); mb.set(id4, 'paid');
      const rr = await fetch(base + '/pay/return/' + id4, { redirect: 'manual' }); d = await depOf(id4); ok(rr.status === 302 && rr.headers.get('location') === '/#/funds' && d.status === 'Bajarildi' && (await nTx()) === n3 + 1, 'bankdan qaytganda holat so‘raladi va hisob to‘ladi');
      /* qo'lda "Holatni tekshirish" */
      r = await cl4('POST', '/api/dep', { acc: a4, amount: 140000, method: 'card' }); const id5 = r.j.id;
      r = await cl4('POST', '/api/dep/' + id5 + '/check', {}); ok(r.s === 200 && r.j.result === 'tasdiqlanmadi' || r.j.result === 'kutilmoqda', 'to‘lanmagan ariza: kutilmoqda'); mb.set(id5, 'paid');
      r = await cl3('POST', '/api/dep/' + id5 + '/check', {}); ok(r.s === 404, 'boshqa mijoz arizasini tekshira olmaydi');
      r = await cl4('POST', '/api/dep/' + id5 + '/check', {}); ok(r.s === 200 && r.j.result === 'ok', 'tekshirish: to‘lov topildi va hisob to‘ldi');
      /* qaytarilgan to'lov: avtomatik ayirilmaydi, adminga xabar */
      const n4 = await nTx(); r = await hook({ order_id: id5, id: 'X5', status: 'refunded', amount: 14000000 }); d = await depOf(id5); ok(r.j.result === 'qaytarildi' && d.refunded && (await nTx()) === n4, 'qaytarilgan to‘lov belgilandi (hisobdan qo‘lda ishlanadi)');
      /* kutilayotgan eski arizalar bekor qilinadi */
      r = await cl4('POST', '/api/dep', { acc: a4, amount: 150000, method: 'card' }); const id6 = r.j.id; ok((await depOf(id6)).status === 'To‘lov kutilmoqda', 'kutilayotgan ariza (24 soat sinovi uchun)');
    }
    /* ===== Omonat foizi signali: noto'g'ri yil (0026) bilan boshlanish sanasi ===== */
    { const stA = (await adm('GET', '/api/state')).j, uzId = stA.assets.filter(a => a.sym === 'UZS')[0].id, a4 = (await cl4('GET', '/api/state')).j.accounts[0].id, DAY = 864e5;
      const iso = ms => new Date(ms + 5 * 36e5).toISOString().slice(0, 10), T0 = Date.now();
      const d11 = new Date(iso(T0 - 11 * DAY) + 'T00:00:00Z'), ann = new Date(Date.UTC(d11.getUTCFullYear(), d11.getUTCMonth() - 9, d11.getUTCDate())), annIso = ann.toISOString().slice(0, 10), bad = annIso.replace(/^20/, '00');
      r = await adm('POST', '/api/assets', { sym: 'OMNT', name: 'Sinov omonat', group: 'omonat', curr: 'UZS', price: 1, rate: 18, dpay: 'monthly', dstart: bad }); ok(r.s === 200, 'omonat aktiv yaratildi: ' + JSON.stringify(r.j));
      let om = (await adm('GET', '/api/state')).j.assets.filter(a => a.sym === 'OMNT')[0]; ok(om.dstart === annIso, 'yil 0026 -> 2026 avtomatik to‘g‘rilandi: ' + om.dstart + ' / ' + bad);
      r = await adm('POST', '/api/assets', { id: om.id, sym: 'OMNT', name: 'Sinov omonat', group: 'omonat', curr: 'UZS', price: 1, rate: 18, dpay: 'monthly', dstart: '1850-01-01' }); ok(r.s === 400, 'yil 1850 rad etiladi');
      await adm('POST', '/api/tx', { acc: a4, aid: uzId, type: 'DEPOZIT', amount: 20000000, price: 1, t: T0 - 40 * DAY });
      r = await adm('POST', '/api/tx', { acc: a4, aid: om.id, type: 'BUY', amount: 8813000, price: 1, t: T0 - 33 * DAY }); ok(r.s === 200, 'omonatga mablag‘ o‘tkazildi: ' + JSON.stringify(r.j).slice(0, 120));
      r = await adm('GET', '/api/deposits'); let due = r.j.due.filter(x => x.sym === 'OMNT' && x.acc === a4);
      ok(due.some(x => x.status === 'yozilmagan' && x.amt > 0 && x.date >= iso(T0 - 13 * DAY) && x.date <= iso(T0)), 'oylik foiz signali keldi (10 kun oldin to‘lanishi kerak edi): ' + JSON.stringify(due.map(x => [x.date, x.status, Math.round(x.amt)])));
      /* eski buzilgan ma'lumot: bazaga 0026 yozib, ishga tushirishdagi tuzatishni tekshirish */
      const dbm = require('../src/db'); { const a = dbm.get('assets', om.id); a.dstart = bad; dbm.put('assets', a, true); }
      let dd = require('../public/core.js').depDue({ assets: [Object.assign({}, dbm.get('assets', om.id))], accounts: [{ id: a4, name: 'x' }], tx: (await adm('GET', '/api/state')).j.tx }, Date.now(), { ahead: 3, back: 30 }); ok(dd.length > 0, 'buzilgan sana bo‘lsa ham signal yo‘qolmaydi (zaxira: birinchi kirim kuni)');
      ok(require('../server.js').fixBadDates() === 1 && dbm.get('assets', om.id).dstart === annIso, 'ishga tushirishda eski noto‘g‘ri sana tuzatildi');
      r = await adm('GET', '/api/deposits'); const it = r.j.due.filter(x => x.sym === 'OMNT' && x.status === 'yozilmagan')[0]; const nT = (await adm('GET', '/api/state')).j.tx.length;
      r = await adm('POST', '/api/deposits/accept', { key: it.key }); ok(r.s === 200 && (await adm('GET', '/api/state')).j.tx.length === nT + 1, 'foiz tasdiqlandi va omonat qoldig‘iga yozildi: ' + JSON.stringify(r.j).slice(0, 100));
    }
    /* ---- 2.19.0: komissiya birjaga qarab, valyutasi bilan ---- */
    {
      const Cf = require('../public/core.js'), stF = (await adm('GET', '/api/state')).j, cashU = stF.assets.filter(a => a.group === 'naqd' && a.sym === 'UZS')[0].id;
      const accs = stF.accounts.filter(a => !a.archived).slice(0, 2).map(a => a.id), aF = accs[0], aG = accs[1];
      const bal = async (acc, aid) => { const S = (await adm('GET', '/api/state')).j; return Cf.position({ fx: S.settings.fx, fees: S.settings.fees, assets: S.assets, accounts: S.accounts, tx: S.tx }, acc).q[aid] || 0; };
      r = await adm('POST', '/api/amal', { kind: 'in', accs: [aF, aG], total: 2e9, aid: cashU }); ok(r.s === 200, 'komissiya sinovi: pul kiritildi');
      const c0 = await bal(aF, cashU);
      r = await adm('POST', '/api/amal/preview', { kind: 'buy', accs: [aF], aid: A.UZNF, total: 110857, price: 4.41, fee: 11244.23, feeAsset: 'UZS' });
      ok(r.s === 200 && r.j.ok && r.j.rows[0].fee === 11244.23 && r.j.rows[0].feeAsset === 'UZS', 'UZNF: komissiya so‘mda ko‘rinadi: ' + JSON.stringify(r.j.rows && r.j.rows[0]));
      r = await adm('POST', '/api/amal', { kind: 'buy', accs: [aF], aid: A.UZNF, total: 110857, price: 4.41, fee: 11244.23, feeAsset: 'UZS' }); ok(r.s === 200, 'UZNF sotib olindi (qo‘lda komissiya, so‘m)');
      const c1 = await bal(aF, cashU), spent = c0 - c1; ok(Math.abs(spent - (110857 * 4.41 + 11244.23)) < 0.01, 'naqd faqat narx + komissiya (so‘m) kamaydi: ' + spent);
      r = await adm('POST', '/api/amal', { kind: 'buy', accs: [aF], aid: A.UZNF, total: 1000, price: 4.41, fee: 50 }); ok(r.s === 200 && r.j.rows[0].feeAsset === 'UZS', 'valyuta aytilmasa Jet.uz uchun so‘m olinadi');
      const c2 = await bal(aF, cashU); ok(Math.abs((c1 - c2) - (4410 + 50)) < 0.01, 'valyutasiz komissiya dollar deb hisoblanmadi: ' + (c1 - c2));
      r = await adm('POST', '/api/amal', { kind: 'buy', accs: [aF], aid: A.UZNF, total: 1000, price: 4.41 }); ok(r.s === 200 && r.j.rows[0].feeAsset === 'UZS' && Math.abs(r.j.rows[0].fee - 4410 * 0.0099) < 0.01, 'avtomatik komissiya Jet.uz: 0.99% so‘mda');
      r = await adm('POST', '/api/amal/preview', { kind: 'buy', accs: [aF, aG], aid: A.UZNF, price: 5, fee: 40, feeAsset: 'UZS', rows: [{ acc: aF, amount: 100 }, { acc: aG, amount: 300 }] });
      ok(r.s === 200 && r.j.rows[0].fee === 10 && r.j.rows[1].fee === 30, 'jami komissiya hisoblarga ulushiga bo‘lindi: ' + JSON.stringify(r.j.rows.map(x => x.fee)));
      r = await adm('POST', '/api/settings', { fees: { 'Jet.uz': { rate: 0.5, cur: 'USD' }, Bitget: { rate: 0.2, cur: 'AUTO' } } }); ok(r.s === 200, 'komissiya sozlamasi saqlandi');
      r = await adm('POST', '/api/amal/preview', { kind: 'buy', accs: [aF], aid: A.UZNF, total: 1000, price: 4.41 }); { const fx = (await adm('GET', '/api/state')).j.settings.fx.USD;
        ok(r.j.rows[0].feeAsset === 'USD' && Math.abs(r.j.rows[0].fee - 4410 * 0.005 / fx) < 1e-6, 'birja komissiyasi valyutasi sozlamadan olinadi (USD): ' + JSON.stringify(r.j.rows[0])); }
      r = await adm('POST', '/api/settings', { fees: { 'Jet.uz': { rate: 99, cur: 'UZS' } } }); ok(r.s === 400, 'noto‘g‘ri stavka rad etildi');
      r = await adm('POST', '/api/settings', { fees: { 'Jet.uz': { rate: 0.99, cur: 'UZS' }, Bitget: { rate: 0.1, cur: 'AUTO' }, Binance: { rate: 0.1, cur: 'AUTO' }, IBKR: { rate: 0.1, cur: 'USD' } } }); ok(r.s === 200, 'komissiya sozlamasi tiklandi');
      const F = Cf.feeOf({ group: 'kripto', sym: 'BTC', curr: 'USD' }, 'SELL', 100000, 0.1, { fx: { USD: 12000 }, fees: {} }, 'Bitget'); ok(F.feeAsset === 'USDT' && Math.abs(F.fee - 10) < 1e-9, 'Bitget sotish: komissiya USDT');
      const F2 = Cf.feeOf({ group: 'kripto', sym: 'BTC', curr: 'USD' }, 'BUY', 100000, 0.1, { fx: { USD: 12000 }, fees: {} }, 'Binance'); ok(F2.feeAsset === 'BTC' && Math.abs(F2.fee - 0.0001) < 1e-12, 'Binance olish: komissiya kriptoda');
    }
    /* ---- 2.24.0: shartnoma (PDF) va elektron imzo ---- */
    {
      const pdfOf = async (c, id) => { const x = await fetch(base + '/api/contracts/' + id + '/pdf', { headers: { cookie: c.ck() } }); return { s: x.status, b: Buffer.from(await x.arrayBuffer()), ct: x.headers.get('content-type') }; };
      const full = { fio: 'Mijoz Uch', jshshir: '12345678901234', passport: 'AA1234567, IIB 01.01.2020', address: 'Toshkent sh., Test 1', phone: '+998901112233', bank: '8600 1234 5678 9012', sum: '50 000 000', payout: 'qayta investitsiya qilinadi' };
      r = await adm('GET', '/api/contracts/mine'); ok(r.s === 403, 'admin mijoz shartnomasi bo‘limiga kirmaydi');
      r = await cl3('GET', '/api/contracts/mine'); ok(r.s === 200 && r.j.rec.st === 'Qoralama' && /^IB-\d{4}-\d{4}$/.test(r.j.rec.id) && r.j.missing.length > 0 && !r.j.esign.has, 'mijozga shartnoma qoralamasi ochildi: ' + JSON.stringify(r.j.rec && r.j.rec.id)); const cid3 = r.j.rec.id;
      r = await cl3('GET', '/api/contracts/mine'); ok(r.j.rec.id === cid3, 'mijozga ikkinchi shartnoma ochilmaydi (bitta raqam)');
      r = await cl3('PUT', '/api/contracts/mine', { jshshir: '123' }); ok(r.s === 400, 'JShShIR 14 raqam bo‘lmasa rad etiladi');
      let pv = await fetch(base + '/api/contracts/mine/pdf', { headers: { cookie: cl3.ck() } }); const pvb = Buffer.from(await pv.arrayBuffer()); ok(pv.status === 200 && pvb.slice(0, 5).toString() === '%PDF-' && pvb.length > 20000, 'shartnoma qoralama PDF si ko‘rinadi: ' + pvb.length);
      r = await cl3('POST', '/api/contracts/mine/sign', { key: 'AAAA-AAAA-AAAA' }); ok(r.s === 400, 'ma’lumotsiz imzolab bo‘lmaydi');
      r = await cl3('PUT', '/api/contracts/mine', full); ok(r.s === 200 && r.j.missing.length === 0, 'mijoz ma’lumotlari saqlandi: ' + JSON.stringify(r.j.missing));
      r = await cl3('POST', '/api/contracts/mine/sign', { key: 'AAAA-AAAA-AAAA' }); ok(r.s === 400 && /kod/.test(r.j.error), 'imzo kodisiz imzolab bo‘lmaydi');
      r = await cl3('POST', '/api/esign/issue', { password: 'noto‘g‘ri' }); ok(r.s === 403, 'imzo kodi parolsiz berilmaydi');
      r = await cl3('POST', '/api/esign/issue', { password: 'Mijoz12345' }); ok(r.s === 200 && /^([A-Z2-9]{4}-){2}[A-Z2-9]{4}$/.test(r.j.key) && /^ES-[A-Z2-9]{8}$/.test(r.j.serial), 'mijozga elektron imzo kodi berildi'); const k3 = r.j.key, ser3 = r.j.serial;
      r = await cl3('GET', '/api/esign'); ok(r.j.has && r.j.serial === ser3 && !r.j.key && !r.j.h, 'imzo kodi qayta ko‘rsatilmaydi (faqat Imzo ID)');
      r = await cl4('POST', '/api/esign/issue', { password: 'Mijoz12345' }); const k4 = r.j.key; ok(r.s === 200 && k4 !== k3 && r.j.serial !== ser3, 'ikkinchi mijozning kodi boshqacha (takrorlanmaydi)');
      r = await adm('POST', '/api/esign/issue', { password: process.env.ADMIN_PASSWORD }); const ka = r.j.key; ok(r.s === 200 && ka !== k3 && ka !== k4, 'administratorga alohida kod berildi');
      r = await cl3('POST', '/api/contracts/mine/sign', { key: k4 }); ok(r.s === 403, 'boshqa mijozning kodi bilan imzolab bo‘lmaydi');
      r = await cl3('POST', '/api/contracts/mine/sign', { key: k3 }); ok(r.s === 200 && r.j.rec.st === 'Mijoz imzoladi' && r.j.rec.cs && r.j.rec.cs.serial === ser3 && r.j.auto === false && !r.j.rec.bs, 'mijoz imzoladi, BARLOS imzosi kutilmoqda (vakolatli imzolovchi yo‘q)');
      r = await cl3('POST', '/api/contracts/mine/sign', { key: k3 }); ok(r.s === 409, 'ikki marta imzolab bo‘lmaydi');
      r = await cl3('PUT', '/api/contracts/mine', { fio: 'Boshqa' }); ok(r.s === 409, 'imzolangan shartnoma ma’lumoti o‘zgarmaydi');
      r = await cl3('POST', '/api/esign/issue', { password: 'Mijoz12345' }); ok(r.s === 409, 'shartnoma imzolangach mijoz kodini almashtira olmaydi');
      let pc = await pdfOf(cl3, cid3); ok(pc.s === 200 && pc.b.slice(0, 5).toString() === '%PDF-', 'mijoz o‘z shartnomasi PDF sini oladi');
      pc = await pdfOf(cl4, cid3); ok(pc.s === 404, 'boshqa mijoz shartnomani ocha olmaydi');
      r = await adm('GET', '/api/contracts'); ok(r.s === 200 && r.j.list.filter(c => c.id === cid3 && c.st === 'Mijoz imzoladi').length === 1 && r.j.signer === null, 'admin ro‘yxatida: mijoz imzoladi');
      r = await cl3('GET', '/api/contracts'); ok(r.s === 403, 'mijoz shartnomalar ro‘yxatini ko‘rmaydi');
      r = await adm('POST', '/api/contracts/' + cid3 + '/sign', { key: k3 }); ok(r.s === 403, 'admin boshqa kod bilan imzolay olmaydi');
      r = await adm('POST', '/api/contracts/' + cid3 + '/sign', { key: ka }); ok(r.s === 200 && r.j.rec.st === 'Imzolangan' && r.j.rec.bs && r.j.rec.bs.serial && r.j.rec.drive && /drive\.google\.com|docs\.google/.test(r.j.rec.drive), 'BARLOS tomoni imzolandi, PDF Drive ga saqlandi: ' + JSON.stringify(r.j.rec && r.j.rec.drive));
      const fin = await pdfOf(cl3, cid3); { const { PDFDocument } = require('pdf-lib'); const dd = await PDFDocument.load(fin.b); ok(dd.getPageCount() >= 10, 'imzolangan shartnoma ko‘p betli PDF: ' + dd.getPageCount()); }
      /* avto-imzo: vakolatli imzolovchi belgilangan bo'lsa mijoz imzolashi bilan BARLOS ham imzolaydi */
      r = await adm('POST', '/api/contracts/signer', { key: k3 }); ok(r.s === 403, 'imzolovchi sifatida faqat o‘z kodi bilan belgilanadi');
      r = await adm('POST', '/api/contracts/signer', { key: ka }); ok(r.s === 200 && r.j.signer && r.j.signer.serial, 'avtomatik imzolovchi belgilandi');
      r = await cl4('PUT', '/api/contracts/mine', Object.assign({}, full, { fio: 'Mijoz To‘rt', jshshir: '98765432109876' })); ok(r.s === 200, 'mijoz4 ma’lumotlari');
      r = await cl4('POST', '/api/contracts/mine/sign', { key: k4 }); ok(r.s === 200 && r.j.auto === true && r.j.rec.st === 'Imzolangan' && r.j.rec.bs && r.j.rec.drive, 'mijoz imzolashi bilan BARLOS ham avtomatik imzoladi');
      r = await cl4('GET', '/api/state'); ok(r.j.alog.some(a => /Shartnomangiz/.test(a.text)), 'mijozga shartnoma imzolangani haqida xabar keldi');
      r = await adm('POST', '/api/contracts/' + r.j.alog.filter(a => /Shartnomangiz/.test(a.text))[0].text.match(/IB-\d{4}-\d{4}/)[0] + '/redo', {}); ok(r.s === 200 && r.j.rec.drive, 'Drive ga qayta yuklash ishlaydi');
      r = await adm('DELETE', '/api/contracts/signer'); r = await adm('GET', '/api/contracts'); ok(r.j.signer === null, 'avtomatik imzolash o‘chirildi');
    }
    /* ---- 2.24.0: chart — yangi indikatorlar, chizma asboblari va qo'shimcha instrumentlar ---- */
    {
      const I = require('../public/indicators.js'), cs = []; let pp = 100; for (let i = 0; i < 80; i++) { pp += Math.sin(i / 5) * 2 + 0.3; cs.push({ open: pp - 1, high: pp + 2, low: pp - 2, close: pp, volume: 100 + i }); }
      const lastOf = a => a[a.length - 1];
      ok(lastOf(I.atr(cs, 14)) > 0 && lastOf(I.vwap(cs, cs.map((_, i) => i * 3600))) > 0 && lastOf(I.stoch(cs, 14, 3, 3).k) >= 0 && lastOf(I.stoch(cs, 14, 3, 3).k) <= 100 && lastOf(I.willr(cs, 14)) <= 0 && lastOf(I.adx(cs, 14, 14).adx) > 0 && lastOf(I.donch(cs, 20).upper) >= lastOf(I.donch(cs, 20).lower) && [1, -1].indexOf(lastOf(I.supertrend(cs, 10, 3).dir)) >= 0 && lastOf(I.obv(cs)) !== 0, 'yangi indikatorlar hisoblanadi');
      r = await adm('GET', '/api/candles?aid=x:noto‘g‘ri&tf=D'); ok(r.s === 404, 'noto‘g‘ri qo‘shimcha instrument rad etildi: ' + r.s);
      r = await adm('POST', '/api/chart', { aid: 'x:kripto:SOLUSDT', draw: [{ id: 'q1', k: 'chan', pts: [{ t: 1, p: 1 }, { t: 2, p: 2 }, { t: 3, p: 3 }], c: '#2962ff' }, { id: 'q2', k: 'measure', pts: [{ t: 1, p: 1 }, { t: 2, p: 2 }], c: '#26a69a' }, { id: 'q3', k: 'hray', pts: [{ t: 1, p: 1 }], c: '#e91e63' }, { id: 'q4', k: 'arrow', pts: [{ t: 1, p: 1 }, { t: 2, p: 2 }], c: '#ff9800' }, { id: 'q5', k: 'ellipse', pts: [{ t: 1, p: 1 }, { t: 2, p: 2 }], c: '#9c27b0' }, { id: 'q6', k: 'chan', pts: [{ t: 1, p: 1 }], c: '#2962ff' }] });
      ok(r.s === 200, 'qo‘shimcha instrument uchun chizmalar saqlandi: ' + r.s);
      r = await adm('GET', '/api/chart?aid=x:kripto:SOLUSDT'); ok(r.j.draw.length === 5 && r.j.draw.filter(d => d.k === 'chan').length === 1, 'yangi chizma turlari saqlandi (nuqtasi yetmaydigani tashlandi): ' + r.j.draw.length);
      r = await adm('POST', '/api/chart', { aid: 'x:zzz:1', draw: [] }); ok(r.s === 404, 'noto‘g‘ri instrumentga chizma saqlanmaydi');
      r = await adm('POST', '/api/chart', { pref: { ind: ['vwap', 'atr', 'stoch', 'cci', 'adx', 'obv', 'willr', 'mom', 'donch', 'keltner', 'supertrend', 'ema'].map((k, i) => ({ id: 'z' + i, k, on: true, p: {} })), tf: 'D', theme: 'dark', aid: 'x:yahoo:AAPL' } });
      r = await adm('GET', '/api/chart'); ok(r.j.pref.ind.length === 12 && r.j.pref.aid === 'x:yahoo:AAPL', 'yangi indikatorlar va tanlangan instrument eslab qolinadi');
      await adm('POST', '/api/chart', { pref: { ind: [], tf: 'D', theme: 'dark' } });
    }
    /* ---- 2.25.0: birjalar orasida o'tkazma (MOVE), joylashuv, boshqa aktivda tushgan daromad ---- */
    {
      const Core = require('../public/core.js'), mA = mk(), mB = mk(); globalThis.__mA = mA;
      r = await mA('POST', '/api/register', { email: 'mv1@test.uz', password: 'Mijoz12345', name: 'Joy Bir', agree: true }); r = await mA('GET', '/api/state'); const a1 = r.j.accounts[0].id;
      r = await mB('POST', '/api/register', { email: 'mv2@test.uz', password: 'Mijoz12345', name: 'Joy Ikki', agree: true }); r = await mB('GET', '/api/state'); const a2 = r.j.accounts[0].id;
      const AA = {}; (await adm('GET', '/api/state')).j.assets.forEach(a => AA[a.sym] = a.id);
      await adm('POST', '/api/tx', { acc: a1, aid: AA.UZS, type: 'DEPOZIT', amount: 1000000, price: 1, ex: 'Bank' });
      await adm('POST', '/api/tx', { acc: a2, aid: AA.UZS, type: 'DEPOZIT', amount: 3000000, price: 1, ex: 'Bank' });
      const mv = { kind: 'move', aid: AA.UZS, accs: [a1, a2], from: 'Bank', to: 'Binance', total: 505000, fee: 5000, feeAsset: 'UZS' };
      r = await adm('POST', '/api/amal/preview', mv); ok(r.s === 200 && r.j.ok && r.j.rows.length === 2 && Math.abs(r.j.rows[0].amount - 126250) < 0.01 && Math.abs(r.j.rows[1].amount - 378750) < 0.01, 'MOVE ko‘rib chiqish ulushga qarab: ' + JSON.stringify(r.j));
      r = await adm('POST', '/api/amal', Object.assign({}, mv, { from: 'Bank', to: 'Bank' })); ok(r.s === 400, 'bir xil joyga o‘tkazma rad');
      r = await adm('POST', '/api/amal', Object.assign({}, mv, { from: 'Binance', to: 'Bank' })); ok(r.s === 400 && /yetarli emas/.test(r.j.error), 'joyda yetmasa rad: ' + JSON.stringify(r.j));
      r = await adm('POST', '/api/amal', mv); ok(r.s === 200 && r.j.ok, 'MOVE bajarildi: ' + JSON.stringify(r.j));
      let st = (await adm('GET', '/api/state')).j, S3 = { fx: st.fx || { USD: 12000 }, assets: st.assets, accounts: st.accounts, tx: st.tx, now: Date.now() }; S3.fx = S3.fx || {};
      const bv = Core.byVenue(S3, a1), p1 = Core.position(S3, a1);
      ok(Math.abs(bv.q[AA.UZS].Bank - 873750) < 0.01 && Math.abs(bv.q[AA.UZS].Binance - 125000) < 0.01, 'birja bo‘yicha qoldiq: ' + JSON.stringify(bv.q[AA.UZS]));
      ok(Math.abs(p1.q[AA.UZS] - 998750) < 0.01, 'jami faqat komissiyaga kamaydi: ' + p1.q[AA.UZS]);
      const mt = st.tx.filter(t => t.type === 'MOVE'); ok(mt.length === 2 && mt.every(t => t.ex === 'Bank' && t.toEx === 'Binance' && t.feeAsset === 'UZS'), 'MOVE yozuvi');
      /* komissiya boshqa aktivda: USDT */
      await adm('POST', '/api/tx', { acc: a1, aid: AA.USDT, type: 'DEPOZIT', amount: 50, price: 1, ex: 'Bitget' });
      r = await adm('POST', '/api/amal', { kind: 'move', aid: AA.UZS, accs: [a1], from: 'Bank', to: 'Bitget', total: 100000, fee: 2, feeAsset: 'USDT' }); ok(r.s === 200 && r.j.ok, 'MOVE: komissiya USDT da: ' + JSON.stringify(r.j));
      st = (await adm('GET', '/api/state')).j; S3 = { fx: S3.fx, assets: st.assets, accounts: st.accounts, tx: st.tx, now: Date.now() };
      const p2 = Core.position(S3, a1), b2 = Core.byVenue(S3, a1);
      ok(Math.abs(p2.q[AA.USDT] - 48) < 1e-9 && Math.abs(p2.q[AA.UZS] - 998750) < 0.01, 'USDT komissiya hisobdan, UZS to‘liq: ' + p2.q[AA.USDT] + ' / ' + p2.q[AA.UZS]);
      ok(Math.abs(b2.q[AA.UZS].Bitget - 100000) < 0.01 && Math.abs(b2.q[AA.USDT].Bitget - 48) < 1e-9, 'qabul qiluvchi joyda to‘liq summa');
      /* DEPOZIT komissiyasi: summa ichida (180000 yuborildi, 3600 komissiya -> 176400) */
      await adm('POST', '/api/tx', { acc: a2, aid: AA.UZS, type: 'DEPOZIT', amount: 180000, price: 1, fee: 3600, feeAsset: 'UZS', ex: 'Multicard' });
      st = (await adm('GET', '/api/state')).j; S3 = { fx: S3.fx, assets: st.assets, accounts: st.accounts, tx: st.tx, now: Date.now() };
      ok(Math.abs(Core.byVenue(S3, a2).q[AA.UZS].Multicard - 176400) < 0.01 && Math.abs(Core.position(S3, a2).q[AA.UZS] - (3000000 - 5000 * 0.75 * 0 - 3750 + 176400)) < 0.01, 'kirimda komissiya ayriladi, yangi joy (Multicard) paydo bo‘ldi');
      ok(Core.venueList(S3).indexOf('Multicard') >= 0 && Core.venueList(S3).indexOf('Binance') >= 0, 'joylar ro‘yxati');
      /* o'zgarmas qoida: har bir hisob va aktiv bo'yicha joylar yig'indisi = jami */
      let bad = 0; S3.accounts.forEach(a => { const p = Core.position(S3, a.id), v = Core.byVenue(S3, a.id); Object.keys(p.q).forEach(id => { const sm = Object.keys(v.q[id] || {}).reduce((q, k) => q + v.q[id][k], 0); if (Math.abs(sm - p.q[id]) > 1e-6 * Math.max(1, Math.abs(p.q[id]))) bad++; }); });
      ok(bad === 0, 'joylar yig‘indisi jami qoldiqqa teng (hamma hisoblar): xato ' + bad);
      /* daromad boshqa aktivda tushadi */
      await adm('POST', '/api/tx', { acc: a1, aid: AA.UZNF, type: 'BUY', amount: 100, price: 6600, fee: 0, ex: 'Jet.uz' });
      const base = (await adm('GET', '/api/state')).j; const qOf = (stx, acc, sym) => { const SS = { fx: S3.fx, assets: stx.assets, accounts: stx.accounts, tx: stx.tx, now: Date.now() }; return Core.position(SS, acc).q[AA[sym]] || 0; };
      const u0 = qOf(base, a1, 'UZS'), n0 = qOf(base, a1, 'UZNF');
      r = await adm('POST', '/api/amal', { kind: 'inc', itype: 'DIVIDEND', aid: AA.UZNF, accs: [a1], total: 1500, pay: AA.UZS }); ok(r.s === 200 && r.j.ok && r.j.rows[0].sym === 'UZS', 'dividend UZS da tushdi: ' + JSON.stringify(r.j));
      const af = (await adm('GET', '/api/state')).j;
      ok(Math.abs(qOf(af, a1, 'UZS') - u0 - 1500) < 1e-6 && Math.abs(qOf(af, a1, 'UZNF') - n0) < 1e-9, 'dividend so‘mga qo‘shildi, UZNF miqdori o‘zgarmadi');
      r = await adm('POST', '/api/amal', { kind: 'inc', itype: 'DIVIDEND', aid: AA.UZNF, accs: [a1], total: 2 }); ok(r.s === 200, 'dividend aktivning o‘zida');
      const af2 = (await adm('GET', '/api/state')).j; ok(Math.abs(qOf(af2, a1, 'UZNF') - n0 - 2) < 1e-9, 'tanlanmasa — aktivning o‘zida (eski usul)');
      const SS = { fx: S3.fx, assets: af2.assets, accounts: af2.accounts, tx: af2.tx, now: Date.now() }; ok(Math.abs(Core.position(SS, a1).income - (1500 + 2 * af2.assets.filter(a => a.sym === 'UZNF')[0].price)) < 1e-6, 'daromad jami: ' + Core.position(SS, a1).income);
      r = await adm('POST', '/api/amal/preview', { kind: 'inc', itype: 'DIVIDEND', aid: AA.UZNF, accs: [a1], total: 5, pay: 'yoq' }); ok(r.s === 400, 'noto‘g‘ri tushgan aktiv rad');
    }
    /* ---- 2.25.0: Excel/CSV dan tranzaksiyalar ---- */
    {
      const Core = require('../public/core.js'), X = require('../src/ximport');
      const stI = (await adm('GET', '/api/state')).j, uidOf = n => stI.accounts.filter(a => a.owner === n)[0].uid;
      let ri = await adm('POST', '/api/accounts', { uid: uidOf('Joy Bir'), kind: 'isl' }); ok(ri.s === 200, 'import uchun 1-hisob'); const i1 = ri.j.id;
      ri = await adm('POST', '/api/accounts', { uid: uidOf('Joy Ikki'), kind: 'isl' }); ok(ri.s === 200, 'import uchun 2-hisob'); const i2 = ri.j.id;
      for (const a of [{ sym: 'USD', name: 'AQSh dollari', group: 'naqd', curr: 'USD', price: 1 }, { sym: 'SPYon', name: 'SPY', group: 'xalqaro', curr: 'USD', price: 707.5 }, { sym: 'SQBN', name: 'SQB', group: 'milliy', curr: 'UZS', price: 63.2 }, { sym: 'UZTLP', name: 'UZTLP', group: 'milliy', curr: 'UZS', price: 12210 }]) { r = await adm('POST', '/api/assets', a); ok(r.s === 200, 'import uchun aktiv ' + a.sym + ': ' + JSON.stringify(r.j)); }
      const head = 'ID\tCripto\tStable\tDate\tbuy/sell\tOrder/market\tPrice\tAmount\tTotal\tfee\tfee kripto\tExchange\n';
      const tsv = head + [
        '44014\tSPYon\tUSD\t13.12.2026 09:51:53\tBUY\tlimit\t707.5\t0.0019\t1.34425\t0.00000019\tSPYon\tBinance',
        '2024\tUSD\tUZS\t08.12.2026 10:07:02\tBUY\tmarket\t12143.97\t14.52572578\t176400\t0\tUZS\tBinance',
        '1040\tUZS\tUZS\t08.12.2026 10:01:00\tDEPOZIT\tmarket\t1\t180000\t176400\t3600\tUZS\tBinance',
        '1039\tUZS\tUZS\t25.11.2026 09:00:00\tDEPOZIT\tmarket\t1\t100000\t100000\t0\tUZS\tMulticard',
        '29010\tUZTLP\tUZS\t26.11.2026 16:09:00\tBUY\tlimit\t12210\t2\t24420\t241.76\tUZS\tMulticard',
        '30023\tSQBN\tUZS\t26.11.2026 16:07:00\tSELL\tlimit\t63.2\t255\t16116\t161.16\tUZS\tMulticard',
        '777\tZZZ\tUSD\t13.12.2026 09:00:00\tBUY\tlimit\t1\t1\t1\t0\tUSD\tBinance'].join('\n');
      const P = X.parse(tsv); ok(P.rows.length === 7 && P.rows[0].sym === 'SPYon' && P.rows[2].fee === 3600 && P.rows[2].feeSym === 'UZS' && P.rows[0].ex === 'Binance', 'matn (Excelдан nusxa) o‘qildi: ' + P.rows.length);
      ok(Math.abs(P.rows[0].t - (Date.UTC(2026, 11, 13, 9, 51, 53) - 5 * 3600e3)) < 1, 'sana Toshkent vaqti');
      const XL = require('../public/xlsx.js'); const blob = XL.build([{ name: 'T', cols: [{ h: 'ID', t: 's' }, { h: 'Cripto', t: 's' }, { h: 'Stable', t: 's' }, { h: 'Date', t: 's' }, { h: 'buy/sell', t: 's' }, { h: 'Order/market', t: 's' }, { h: 'Price', t: 'f' }, { h: 'Amount', t: 'f' }, { h: 'Total', t: 'f' }, { h: 'fee', t: 'f' }, { h: 'fee kripto', t: 's' }, { h: 'Exchange', t: 's' }], rows: [['1', 'BTC', 'USDT', '13.12.2026 10:00:00', 'BUY', 'limit', 80000, 0.001, 80, 0.08, 'USDT', 'Binance']] }]);
      const xb = Buffer.from(await blob.arrayBuffer()), XP = X.parse(xb); ok(XP.rows.length === 1 && XP.rows[0].sym === 'BTC' && Math.abs(XP.rows[0].price - 80000) < 1e-9 && XP.rows[0].feeSym === 'USDT', 'xlsx fayl o‘qildi: ' + JSON.stringify(XP.rows));
      const rp = async (who, buf) => { const rr = await fetch(base + '/api/import/parse', { method: 'POST', headers: { 'content-type': 'application/octet-stream', cookie: who.ck() }, body: buf }); let j = {}; try { j = await rr.json(); } catch (e) { } return { s: rr.status, j }; };
      r = await rp(adm, xb); ok(r.s === 200 && r.j.rows.length === 1 && r.j.rows[0].sym === 'BTC', 'HTTP: xlsx fayl yuklandi: ' + r.s + JSON.stringify(r.j));
      r = await rp(adm, Buffer.from(tsv)); ok(r.s === 200 && r.j.rows.length === 7, 'HTTP: matn yuklandi: ' + r.s);
      r = await rp(globalThis.__mA, Buffer.from(tsv)); ok(r.s === 403, 'HTTP: mijoz fayl yuklay olmaydi: ' + r.s);
      r = await rp(adm, Buffer.alloc(0)); ok(r.s === 400, 'HTTP: bo‘sh fayl rad: ' + r.s);
      const body = { rows: P.rows, accs: [i1, i2] };
      r = await adm('POST', '/api/import/preview', body); ok(r.s === 200 && r.j.ok === 5 && r.j.error === 2 && r.j.dup === 0, 'import ko‘rib chiqish: ok 5, xato 2 (aktiv yo‘q, sotishga qoldiq yo‘q): ' + JSON.stringify(r.j.rows && r.j.rows.map(q => q.status + ':' + q.msg)));
      st = (await adm('GET', '/api/state')).j; ok(!st.tx.some(t => t.xid), 'ko‘rib chiqish hech narsa yozmaydi');
      r = await adm('POST', '/api/import/run', { rows: P.rows, accs: [] }); ok(r.s === 400, 'hisobsiz import rad');
      r = await adm('POST', '/api/import/run', body); ok(r.s === 200 && r.j.ok === 5 && r.j.committed, 'import bajarildi: ' + JSON.stringify(r.j.rows && r.j.rows.map(q => q.status + ':' + q.msg)));
      st = (await adm('GET', '/api/state')).j; const AA = {}; st.assets.forEach(a => AA[a.sym] = a.id);
      const SI = { fx: st.fx || { USD: 12000 }, assets: st.assets, accounts: st.accounts, tx: st.tx, now: Date.now() }, pi = Core.position(SI, i1), bi = Core.byVenue(SI, i1);
      ok(Math.abs(pi.q[AA.UZS] - (88200 + 50000 - 88200 - 12210 - 120.88)) < 0.05, 'UZS: kirim (komissiya ayrilgan) − almashtirish − UZTLP: ' + pi.q[AA.UZS]);
      ok(Math.abs(pi.q[AA.USD] - (14.52572578 / 2 - 1.34425 / 2)) < 1e-6, 'USD: almashtirish − SPYon xaridi: ' + pi.q[AA.USD]);
      ok(Math.abs(pi.q[AA.SPYon] - (0.0019 / 2 - 0.00000019 / 2)) < 2e-8, 'SPYon: komissiya aktivning o‘zida: ' + pi.q[AA.SPYon]);
      ok(Math.abs(pi.q[AA.UZTLP] - 1) < 1e-9, 'UZTLP: ' + pi.q[AA.UZTLP]);
      ok(bi.q[AA.UZS].Binance !== undefined && Math.abs(bi.q[AA.UZS].Binance) < 0.01 && Math.abs(bi.q[AA.UZS].Multicard - (50000 - 12210 - 120.88)) < 0.05 && Math.abs(bi.q[AA.USD].Binance - (14.52572578 / 2 - 1.34425 / 2)) < 1e-6, 'qoldiq birjalar bo‘yicha: ' + JSON.stringify(bi.q[AA.UZS]) + ' ' + JSON.stringify(bi.q[AA.USD]));
      const it = st.tx.filter(t => t.xid === '44014'); ok(it.length === 2 && it.every(t => t.ex === 'Binance' && t.settle === AA.USD && t.type === 'BUY'), 'tx: birja, hisob-kitob puli, tashqi ID saqlandi');
      r = await adm('POST', '/api/import/preview', body); ok(r.j.dup === 5 && r.j.ok === 0, 'qayta import: takrorlar aniqlanadi: ' + JSON.stringify(r.j.rows.map(q => q.status)));
      r = await adm('POST', '/api/import/run', body); ok(r.s === 200 && r.j.ok === 0, 'takror yozilmaydi'); st = (await adm('GET', '/api/state')).j; ok(st.tx.filter(t => t.xid === '1040').length === 2, 'takror tranzaksiya yo‘q');
      r = await globalThis.__mA('POST', '/api/import/preview', body); ok(r.s === 403, 'mijoz import qila olmaydi: ' + r.s);
      const SJ = { fx: SI.fx, assets: st.assets, accounts: st.accounts, tx: st.tx, now: Date.now() }; let bad2 = 0; SJ.accounts.forEach(a => { const p = Core.position(SJ, a.id), v = Core.byVenue(SJ, a.id); Object.keys(p.q).forEach(id => { const sm = Object.keys(v.q[id] || {}).reduce((q, k) => q + v.q[id][k], 0); if (Math.abs(sm - p.q[id]) > 1e-6 * Math.max(1, Math.abs(p.q[id]))) bad2++; }); }); ok(bad2 === 0, 'import dan keyin ham joylar yig‘indisi jami bilan teng: ' + bad2);
    }
    /* ---------- 2.26.0: hisobot tuzatishlari ---------- */
    {
      const Core = require('../public/core.js'), rep = require('../src/reports.js'), fxh = require('../src/fxhist.js'), SV = require('../server.js');
      const st9 = (await adm('GET', '/api/state')).j; let ri = { s: 0, j: {} }; for (const a9 of st9.accounts) { for (const k9 of ['isl', 'uni']) { if (ri.s !== 200) ri = await adm('POST', '/api/accounts', { uid: a9.uid, kind: k9 }); } } ok(ri.s === 200, 'hisobot sinovi uchun hisob: ' + JSON.stringify(ri.j)); const hid = ri.j.id;
      const st0 = (await adm('GET', '/api/state')).j, H = {}; st0.assets.forEach(a => H[a.sym] = a.id);
      const d = ms => Date.now() - ms * 864e5, t1 = d(40), t2 = d(30);
      /* dollar kursi tarixi */
      const dayS = ms => new Date(ms + 5 * 3600e3).toISOString().slice(0, 10);
      ok(fxh.at(dayS(t1)) === null || fxh.at(dayS(t1)).exact === false, 'kurs tarixi bo‘sh: aniq kurs yo‘q');
      r = await adm('POST', '/api/fx/hist', { date: dayS(t1), rate: 11000 }); ok(r.s === 200, 'kurs tarixiga qo‘lda kiritildi'); r = await adm('POST', '/api/fx/hist', { date: dayS(t1), rate: 5 }); ok(r.s === 400, 'noto‘g‘ri kurs rad');
      r = await adm('POST', '/api/fx/hist', { date: '2026-13-45', rate: 12000 }); ok(r.s === 400, 'noto‘g‘ri sana rad');
      ok(fxh.at(dayS(t1)).rate === 11000 && fxh.at(dayS(t1)).exact, 'kurs sana bo‘yicha topildi'); ok(fxh.at(dayS(t1 + 5 * 864e5)).rate === 11000 && fxh.at(dayS(t1 + 5 * 864e5)).exact, '10 kun ichida eng yaqin oldingi kurs');
      ok(fxh.at(dayS(t1 - 60 * 864e5)).exact === false, 'oldingi kurs bo‘lmasa — aniq emas deb belgilanadi');
      r = await adm('GET', '/api/fx/hist'); ok(r.s === 200 && r.j.list.some(x => x.rate === 11000), 'kurs tarixi ro‘yxati'); r = await cl('GET', '/api/fx/hist'); ok(r.s === 403, 'mijoz kurs tarixini boshqara olmaydi');
      { const bf = await fxh.backfill(['2020-03-02', '2020-03-03', '2020-03-04'], async day => 10000 + +day.slice(-2)); ok(bf.got === 3 && fxh.at('2020-03-03').rate === 10003 && fxh.at('2020-03-03').exact, 'CBU arxividan kurs yuklash (soxta manba)');
        const bf2 = await fxh.backfill(['2020-03-03'], async () => { throw new Error('tarmoq'); }); ok(bf2.need === 0 && bf2.fail === 0, 'saqlangan kunni qayta yuklamaydi'); const bf3 = await fxh.backfill(['2019-01-01'], async () => { throw new Error('tarmoq'); }); ok(bf3.fail === 1 && bf3.got === 0, 'tarmoq xatosi jim o‘tadi'); }
      /* komissiya: yozuvdagi summa avvalgidek hisobga olinadi; savdo summasidan juda katta bo'lsa eslatma chiqadi */
      r = await adm('POST', '/api/tx', { acc: hid, aid: H.UZS, type: 'DEPOZIT', amount: 10000000, price: 1, t: t1 }); ok(r.s === 200, 'depozit');
      r = await adm('POST', '/api/tx', { acc: hid, aid: H.USDT, type: 'DEPOZIT', amount: 100, price: 1, t: t2 }); ok(r.s === 200, 'dollar depoziti: ' + JSON.stringify(r.j));
      r = await adm('POST', '/api/tx', { acc: hid, aid: H.UZNF, type: 'BUY', amount: 100, price: 6600, t: t2, fee: 30000, feeAsset: 'USD', cash: false }); ok(r.s === 200, 'noto‘g‘ri valyutali komissiyali xarid: ' + JSON.stringify(r.j));
      let S9 = SV.loadS(); const acc9 = S9.accounts.filter(a => a.id === hid)[0], cfg9 = rep.conf(SV.settings()), per9 = { from: dayS(d(45)), to: dayS(d(1)), label: 'sinov' }, meta9 = {};
      const R9 = rep.accountPeriod(S9, acc9, per9, cfg9, meta9);
      ok(R9.brokerage > 1e6 && R9.feeBad.length === 1, 'yozilgan komissiya avvalgidek hisobga olinadi, shubhali bitim eslatiladi: ' + R9.brokerage + ' ' + R9.feeBad);
      ok(meta9.fxD && meta9.fxD.size >= 1, 'dollardagi aktiv bor, kurs tarixi yo‘q sana belgilandi: ' + (meta9.fxD && [...meta9.fxD])); ok(!meta9.estA || !meta9.estA.BTC, 'hisobda bo‘lmagan aktiv (BTC) uchun “narx topilmadi” hisoblanmaydi');
      ok(Math.abs(R9.unreal + R9.realized + R9.income - R9.brokerage - R9.gain) < 1, 'ko‘prik tengligi: ' + (R9.unreal + R9.realized + R9.income - R9.brokerage - R9.gain));

      /* to'g'ri komissiya: portfel qiymati komissiya kadar kamayadi */
      r = await adm('POST', '/api/tx', { acc: hid, aid: H.UZNF, type: 'BUY', amount: 1000, price: 6600, t: d(20), fee: 65.34, feeAsset: 'UZS' }); ok(r.s === 200, 'to‘g‘ri komissiyali xarid');
            /* PDF: tarkib jadvali va Modified Dietz bloki */
      { const S8 = SV.loadS(), stg = SV.settings(), ref = dayS(t1).slice(0, 4), rc = await rep.generate(S8, stg, 'yillik', ref, hid, { force: true }); ok(rc && rc.file, 'hisobot tayyorlandi (tarkib jadvali bilan)');
        const txt = rc ? require('child_process').spawnSync('pdftotext', ['-layout', rep.fileOf(rc), '-']).stdout.toString() : ''; if (process.env.DUMP_PDF && rc) fs.copyFileSync(rep.fileOf(rc), process.env.DUMP_PDF);
        if (txt) { ok(/Portfel tarkibi \(davr oxiriga\)/.test(txt) && /Guruh\s+ulushi/.test(txt) && /Milliy aksiya/.test(txt) && /Faol/.test(txt), 'PDF: guruh va aktiv ulushlari, holat ustuni'); ok(/Eslatma: .*komissiya/.test(txt.replace(/\s+/g, ' ')), 'PDF: shubhali komissiya haqida ogohlantirish'); } }
      S9 = SV.loadS(); const R10 = rep.accountPeriod(S9, S9.accounts.filter(a => a.id === hid)[0], per9, cfg9, {}); ok(Math.abs(R10.brokerage - R9.brokerage - 65.34) < 0.5, 'qo‘shilgan komissiya hisobga olindi: ' + (R10.brokerage - R9.brokerage));
    }
    /* ---------- 2.27.0: Jett.uz nomi, yagona kiritish ---------- */
    {
      const Core = require('../public/core.js'), SV = require('../server.js'), dbm = require('../src/db.js');
      ok(Core.normVenue('Jet.uz') === 'Jett.uz' && Core.normVenue('jett.UZ') === 'Jett.uz' && Core.normVenue(' JETT ') === 'Jett.uz' && Core.normVenue('binance') === 'Binance', 'joy nomi bitta ko‘rinishga keltiriladi');
      ok(Core.normEx('bank->jet.uz') === 'Bank → Jett.uz', 'o‘tkazma joylari to‘g‘rilanadi');
      ok(Core.feeCfg({ fees: { 'Jet.uz': { rate: 0.5, cur: 'USD' } } }, 'Jett.uz').rate === 0.5 && Core.feeCfg({}, 'jet.uz').cur === 'UZS' && Core.feeCfg({}, 'Jett.uz').rate === 0.99, 'Jett.uz komissiyasi: har doim so‘mda');
      const sx = SV.loadS(), uzx = sx.assets.filter(a => a.sym === 'UZNF')[0];
      ok(Core.feeCur(sx, uzx, 'BUY', 'Jett.uz') === 'UZS' && Core.feeCur(sx, uzx, 'SELL', 'Jett.uz') === 'UZS', 'Jett.uz: xarid ham, sotish ham so‘mda');
      const btx = sx.assets.filter(a => a.sym === 'BTC')[0]; ok(Core.feeCur(sx, btx, 'BUY', 'Binance') === 'BTC' && Core.feeCur(sx, btx, 'SELL', 'Binance') === 'USDT', 'Binance: xaridda aktivda, sotishda USDT');
      /* eski yozuv: «Jet.uz» -> migratsiya */
      const oldT = sx.tx.filter(t => t.ex && /jet/i.test(t.ex))[0] || sx.tx[0]; const cp = Object.assign({}, oldT, { id: 'Tmig1', ex: 'Jet.uz', toEx: 'Jet.uz' }); dbm.put('tx', cp, true); SV.migrateVenues(); const after = dbm.get('tx', 'Tmig1'); ok(after.ex === 'Jett.uz' && after.toEx === 'Jett.uz', 'eski «Jet.uz» yozuvlari «Jett.uz» ga o‘tkazildi'); dbm.db.prepare('DELETE FROM docs WHERE id=?').run('Tmig1');
      /* yagona kiritish */
      let hid7 = null;
      const Sx = SV.loadS(), hacc = Sx.accounts.filter(a => Core.view(Sx, a).items.some(i => i.x.sym === 'USDT' && i.qty >= 100))[0]; ok(!!hacc, 'yagona kiritish uchun hisob topildi'); hid7 = hacc && hacc.id;
      const t7 = Date.now() - 5 * 864e5, row = { n: 1, id: 'E-1', sym: 'UZNF', stable: 'UZS', t: t7, side: 'BUY', ot: 'limit', price: 6600, amount: 10, total: 66000, ex: 'jet.uz', note: 'sinov izoh' };
      r = await adm('POST', '/api/import/preview', { rows: [row], accs: [hid7], src: 'manual' }); ok(r.s === 200 && r.j.rows[0].status === 'ok' && r.j.rows[0].autoFee && Math.abs(r.j.rows[0].fee - 653.4) < 0.01 && r.j.rows[0].feeSym === 'UZS', 'bo‘sh komissiya avtomatik: Jett.uz 0.99% so‘mda: ' + JSON.stringify(r.j.rows[0]));
      r = await adm('POST', '/api/import/run', { rows: [row], accs: [hid7], src: 'manual' }); ok(r.s === 200 && r.j.ok === 1, 'yagona kiritish: xarid yozildi: ' + JSON.stringify(r.j.rows[0]));
      const wr = SV.loadS().tx.filter(t => t.xid === 'E-1')[0]; ok(wr && wr.ex === 'Jett.uz' && wr.otype === 'limit' && wr.note === 'sinov izoh' && wr.chan === 'Kiritish' && wr.feeAsset === 'UZS' && Math.abs(wr.fee - 653.4) < 0.01, 'yozuv: birja, order turi, izoh, ID saqlandi: ' + JSON.stringify(wr));
      r = await adm('POST', '/api/import/preview', { rows: [row], accs: [hid7], src: 'manual' }); ok(r.j.rows[0].status === 'dup', 'bir xil ID ikkinchi marta kiritilmaydi');
      const mv = { n: 1, id: 'M-1', sym: 'USDT', t: t7 + 1000, side: 'MOVE', amount: 40, from: 'Bitget', to: 'binance', fee: 0.5, feeSym: 'USDT', note: 'Bank→Binance sinovi' };
      r = await adm('POST', '/api/import/run', { rows: [mv], accs: [hid7], src: 'manual' }); ok(r.s === 200 && r.j.ok === 1, 'yagona kiritish: o‘tkazma yozildi: ' + JSON.stringify(r.j.rows[0]));
      const mt = SV.loadS().tx.filter(t => t.xid === 'M-1')[0]; ok(mt && mt.type === 'MOVE' && mt.ex === 'Bitget' && mt.toEx === 'Binance' && mt.note === 'Bank→Binance sinovi', 'o‘tkazma: ikki joy va izoh saqlandi: ' + JSON.stringify(mt));
      r = await adm('POST', '/api/import/preview', { rows: [Object.assign({}, mv, { id: 'M-2', to: '' })], accs: [hid7], src: 'manual' }); ok(r.j.rows[0].status === 'error', 'o‘tkazmada ikkinchi joy bo‘lmasa xato');
      const bt = { n: 1, id: 'E-2', sym: 'BTC', stable: 'USDT', t: t7 + 2000, side: 'BUY', ot: 'market', price: 100, amount: 0.1, ex: 'Binance' };
      r = await adm('POST', '/api/import/preview', { rows: [bt], accs: [hid7], src: 'manual' }); ok(r.j.rows[0].status === 'ok' && r.j.rows[0].feeSym === 'BTC' && Math.abs(r.j.rows[0].fee - 0.0001) < 1e-9, 'Binance xaridida komissiya aktivning o‘zida: ' + JSON.stringify(r.j.rows[0]));
    }
  } catch (e) { fail++; console.log('ISTISNO', e); }
  console.log('Natija: ' + pass + ' o‘tdi, ' + fail + ' xato'); srv.close(); process.exit(fail ? 1 : 0);
});
