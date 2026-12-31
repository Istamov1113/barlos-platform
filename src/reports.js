'use strict';
/* Avtomatik hisobotlar (PDF). Shakllar: BARLOS_hisobot_shakllari.xlsx (F1-F9).
   Mijozga (hisobiga saqlanadi): oylik (F9+F4), chorak (F3+F4+F5+F9+F7), yillik (F3+F5+F7).
   Adminga: NAPP uchun (F1+F2+F8), soliq uchun (F6+F7 jamlanma).
   Hisob-kitob tranzaksiyalar jurnalidan va saqlangan tarixiy narxlardan olinadi. Tarixiy narx topilmasa joriy narx ishlatiladi va hisobotda belgilanadi. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');
const hist = require('./hist');
const fxh = require('./fxhist');
const Core = require('../public/core.js');

const DAY = 864e5, TZ = 5 * 3600e3;
const dstr = ms => new Date(ms + TZ).toISOString().slice(0, 10);
const dnum = s => Core.dayNum(s);
const endMs = s => (dnum(s) + 1) * DAY - TZ - 1;      /* kun oxiri (Toshkent) */
const addD = (s, n) => Core.dayStr(dnum(s) + n);
const dmy = s => s.slice(8, 10) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4);
const dir = () => { const d = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'reports'); fs.mkdirSync(d, { recursive: true }); return d; };

/* ---------- sozlamalar (admin kiritadi; standart qiymatlar xlsx "Kirish" varag'idan) ---------- */
const DEF = {
  co: { name: 'BARLOS', stir: '', license: '', head: '', accountant: '', address: '', phone: '' },
  own: { charter: 0, added: 0, reserve: 0, retained: 0, target: 0, provisions: 0, intangible: 0 },
  rate: { mgmt: 0, custody: 0, success: 10, hurdle: 0, profitTax: 15, divTax: 5, vat: 12, minOwn: 5, limit: 40, days: 365 },
  tax: { vatPayer: 'Tekshiring', vatExempt: 'Tekshiring', direct: 0, general: 0 },
  f8: {}
};
function conf(st) {
  const r = (st && st.rep) || {}, m = (a, b) => Object.assign({}, a, b || {});
  const c = { co: m(DEF.co, r.co), own: m(DEF.own, r.own), rate: m(DEF.rate, r.rate), tax: m(DEF.tax, r.tax), f8: r.f8 || {} };
  if (module.exports.confHook) { try { module.exports.confHook(c); } catch (e) { /* ixtiyoriy */ } }   /* buxgalteriya: ustav kapitali, foyda solig'i, Rahbar F.I.Sh. — bitta joyda */
  return c;
}

/* ---------- davrlar ---------- */
function periodOf(kind, ref) {
  let m;
  if (kind === 'oylik' && (m = /^(\d{4})-(\d{2})$/.exec(ref))) { const y = +m[1], mo = +m[2], from = ref + '-01', to = Core.dayStr(Math.floor(Date.UTC(y, mo, 0) / DAY)); return { from, to, label: mo + '-oy ' + y }; }
  if ((kind === 'chorak' || kind === 'napp' || kind === 'soliq') && (m = /^(\d{4})-Q([1-4])$/.exec(ref))) { const y = +m[1], q = +m[2], from = y + '-' + String(q * 3 - 2).padStart(2, '0') + '-01', to = Core.dayStr(Math.floor(Date.UTC(y, q * 3, 0) / DAY)); return { from, to, label: q + '-chorak ' + y }; }
  if (kind === 'yillik' && (m = /^(\d{4})$/.exec(ref))) return { from: ref + '-01-01', to: ref + '-12-31', label: ref + '-yil' };
  throw new Error('Davr noto‘g‘ri: ' + kind + ' ' + ref);
}
function prevMonth(today) { const y = +today.slice(0, 4), m = +today.slice(5, 7); return m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0'); }
function prevQuarter(today) { const y = +today.slice(0, 4), q = Math.floor((+today.slice(5, 7) - 1) / 3) + 1; return q === 1 ? (y - 1) + '-Q4' : y + '-Q' + (q - 1); }
function quarterBefore(ref, n) { let y = +ref.slice(0, 4), q = +ref.slice(6); q -= n; while (q < 1) { q += 4; y--; } return y + '-Q' + q; }

/* ---------- baholash ---------- */
function priceAt(x, day, meta) {
  if (x.group === 'naqd' || x.group === 'omonat' || x.group === 'obligatsiya') return x.price;
  const t = dnum(day) * 86400, c = hist.get(x.id); let best = null;
  for (let i = c.length - 1; i >= 0; i--) if (c[i].t <= t) { best = c[i]; break; }
  if (best && t - best.t <= 10 * 86400) return best.c;
  if (meta) { meta.est = (meta.est || 0) + 1; ((meta.estA = meta.estA || {})[x.sym] = (meta.estA[x.sym] || new Set())).add(day); }      /* qaysi aktiv va qaysi sana uchun narx topilmadi */
  return x.price;
}
/* Dollar kursi `day` kuniga: saqlangan tarix (fxhist) bo'yicha; topilmasa joriy kurs va hisobotda belgilanadi */
function fxAt(S, day, meta) {
  const cur = (S.fx && S.fx.USD) || 0; if (day >= dstr(Date.now())) return cur;
  const a = fxh.at(day); if (a && a.exact) return a.rate;
  if (meta) (meta.fxD = meta.fxD || new Set()).add(day);
  return a ? a.rate : cur;
}
/* hisob qiymati va tarkibi `day` kuni oxiriga. mod — tranzaksiyani o'zgartiruvchi funksiya (masalan komissiyasiz hisoblash uchun) */
function viewAt(S, acc, day, meta, mod) {
  const T = endMs(day), m2 = {}, m3 = {}, fx = Object.assign({}, S.fx, { USD: fxAt(S, day, m3) || (S.fx && S.fx.USD) || 0 });
  let tx = S.tx.filter(t => t.t <= T); if (mod) tx = tx.map(mod);
  const S2 = Object.assign({}, S, { now: T, fx, tx, assets: S.assets.map(x => Object.assign({}, x, { price: priceAt(x, day, m2) })) });
  const V = Core.view(S2, acc); V.S2 = S2; V.day = day;
  /* "narx topilmadi" faqat shu kuni hisobda haqiqatan bor aktivlar uchun hisoblanadi (hisobda hech qachon bo'lmagan aktivlarning narxi hisobotga ta'sir qilmaydi) */
  const held = new Set(V.items.filter(i => Math.abs(i.qty) > 1e-12 || i.val > 0.5).map(i => i.x.sym)); V.estSyms = new Set(Object.keys(m2.estA || {}).filter(k => held.has(k)));
  if (meta && V.estSyms.size) { const A = meta.estA = meta.estA || {}; V.estSyms.forEach(k => { m2.estA[k].forEach(d => (A[k] = A[k] || new Set()).add(d)); }); meta.est = (meta.est || 0) + V.estSyms.size; }
  if (meta && m3.fxD && V.items.some(i => i.x.curr === 'USD' && (Math.abs(i.qty) > 1e-12 || i.val > 0.5))) m3.fxD.forEach(d => (meta.fxD = meta.fxD || new Set()).add(d));      /* kurs faqat dollardagi aktiv bo'lsa muhim */
  return V;
}
const fxU = S => Core.fxOf(S, 'USD');
const toUzs = (S, x, amt, price) => amt * (price != null ? price : (x.price || 1)) * Core.fxOf(S, x.curr);

/* ---------- bitta hisob bo'yicha davr hisobi (F3/F9/F5/F7 uchun) ---------- */
function accountPeriod(S, acc, per, cfg, meta) {
  const open = viewAt(S, acc, addD(per.from, -1), meta), close = viewAt(S, acc, per.to, meta), T0 = endMs(addD(per.from, -1)), T1 = endMs(per.to);
  const am = Core.assetMap(S), inP = S.tx.filter(t => t.acc === acc.id && t.status === 'Bajarildi' && t.t > T0 && t.t <= T1).sort((a, b) => a.t - b.t);
  const flows = [], r = { acc, per, open: open.T, close: close.T, openV: open, closeV: close, flows, dep: 0, wd: 0, div: 0, omInt: 0, coupon: 0, realized: 0, brokerage: 0, buys: 0, sells: 0, fees: 0, n: inP.length, est: 0, feeDecl: 0, feeBad: [] };
  inP.forEach(t => {
    const x = am[t.aid]; if (!x) return; const fx = x.curr === 'UZS' ? 1 : x.curr === 'USD' ? (fxAt(S, dstr(t.t), meta) || Core.fxOf(S, x.curr)) : Core.fxOf(S, x.curr);      /* bitim kunidagi kurs */
    if (t.type === 'DEPOZIT') { flows.push({ t: t.t, uzs: t.uzs || 0 }); r.dep += t.uzs || 0; }
    else if (t.type === 'WITHDRAW') { flows.push({ t: t.t, uzs: -(t.uzs || 0) }); r.wd += t.uzs || 0; }
    else if (t.pay && am[t.pay] && ['DIVIDEND', 'FOIZ', 'KUPON'].indexOf(t.type) >= 0) { const pa = am[t.pay], v = t.amount * (Core.fxOf(S, pa.curr) || 1) * (pa.price || 1); if (t.type === 'DIVIDEND') r.div += v; else if (t.type === 'FOIZ') r.omInt += v; else r.coupon += v; }
    else if (t.type === 'DIVIDEND') r.div += t.amount * fx * (x.price || 1);
    else if (t.type === 'FOIZ') r.omInt += t.amount * fx * (x.price || 1);
    else if (t.type === 'KUPON') r.coupon += t.amount * fx;
    else if (t.type === 'FEE') r.fees += t.amount * fx * (x.price || 1);       /* chorak oxirida undirilgan xizmat haqi */
    else if (t.type === 'SELL') {
      const pre = Core.position(Object.assign({}, S, { tx: S.tx.filter(q => q.acc === acc.id && q.status === 'Bajarildi' && q.t < t.t) }), acc.id).avg[x.id];
      if (pre != null) r.realized += (t.price - pre) * t.amount * fx; r.sells += t.amount * t.price * fx;
    } else if (t.type === 'BUY') r.buys += t.amount * t.price * fx;
    if (t.fee) {      /* yozuvda ko'rsatilgan komissiya (faqat tekshirish uchun): hisobotdagi summa pastda — portfeldan haqiqatda ayirilgan qismi */
      const fs2 = Core.feeSplit(S, t, x, am), fv = fs2.feeIn ? fs2.feeIn * (t.price || x.price || 1) * fx : fs2.feeUzs * (x.curr === 'USD' ? fx / (Core.fxOf(S, 'USD') || fx || 1) : 1);
      r.feeDecl += fv; const gross = (t.type === 'BUY' || t.type === 'SELL') ? t.amount * t.price * fx : 0;
      if (gross > 0 && fv > 0.2 * gross) r.feeBad.push(t.id);
    }
  });
  /* Brokerlik va birja komissiyasi = portfel qiymatining komissiya sababli haqiqiy kamayishi: davrdagi bitimlarni komissiyasiz hisoblab, farqini olamiz.
     Shunda komissiya noto'g'ri birlikda yozilgan yoki hisobdan ushlanmagan bo'lsa ham, summa portfel qiymatiga mos keladi va "qayta baholash" buzilmaydi. */
  const noFee = t => (t.acc === acc.id && t.t > T0 && t.t <= T1 && (t.fee || t.xfee)) ? Object.assign({}, t, { fee: 0, xfee: 0 }) : t;
  r.brokerage = Math.max(0, viewAt(S, acc, per.to, null, noFee).T - close.T);
  r.feeWarn = r.feeBad.length > 0 || Math.abs(r.feeDecl - r.brokerage) > Math.max(1000, 0.05 * Math.max(r.feeDecl, r.brokerage));
  const days = dnum(per.to) - dnum(per.from) + 1, net = r.dep - r.wd, income = r.div + r.omInt + r.coupon;
  r.days = days; r.net = net; r.income = income;
  r.unreal = r.close - r.open - net - income - r.realized + r.brokerage + r.fees;   /* undirilgan xizmat haqi qayta baholash emas */      /* qayta baholash natijasi: qolgan farq */
  r.gain = r.close - r.open - net;                                          /* kiritish-yechishsiz sof natija */
  let wcap = r.open; flows.forEach(f => { wcap += f.uzs * (T1 - f.t) / Math.max(1, T1 - T0); });
  r.wcap = wcap; r.dietz = wcap > 0 ? r.gain / wcap : 0;
  r.bench = (Core.BENCHC.rate || 0) / 100 * days / cfg.rate.days;
  r.gross = wcap > 0 ? (income + r.realized + r.unreal) / wcap : 0;
  /* xarajatlar (F5) */
  const nav = (r.open + r.close + r.fees) / 2, y = cfg.rate.days;     /* haq undirilishidan oldingi qiymat: haq yozilgach ham raqam o'zgarmaydi */
  r.nav = nav; r.mgmt = nav * cfg.rate.mgmt / 100 * days / y; r.custody = nav * cfg.rate.custody / 100 * days / y;
  r.excess = (r.gross - cfg.rate.hurdle / 100 * days / y) * nav; r.succBase = Math.max(0, r.excess); r.succ = r.succBase * cfg.rate.success / 100;
  r.costs = r.mgmt + r.succ + r.custody + r.brokerage; r.costPct = nav > 0 ? r.costs / nav : 0; r.costYear = r.days > 0 ? r.costPct * y / r.days : 0;
  r.dropped = r.open > 0 && (r.open - r.close) / r.open > 0.10;
  return r;
}
function assetLevel(x) { return (x.group === 'kripto' || x.group === 'xalqaro' || x.group === 'milliy' || x.group === 'metall' || x.group === 'naqd') ? 1 : 2; }
function methodOf(x) { return { kripto: 'Birja narxi (Binance/Bitget)', xalqaro: 'Birja narxi', milliy: 'UzSE o‘rtacha narxi', metall: 'Birja narxi', omonat: 'Nominal + hisoblangan foiz', obligatsiya: 'Bozor narxi / nominal', naqd: 'Nominal' }[x.group] || '—'; }
function typeF1(x) { return { milliy: 'Aksiya (listingdagi)', xalqaro: 'Aksiya (listingdagi)', obligatsiya: 'Korporativ obligatsiya', omonat: 'Pul mablag‘i', naqd: 'Pul mablag‘i' }[x.group] || 'Boshqa'; }

/* ---------- PDF yordamchilari ---------- */
const DP = require('./docpdf');
const GOLD = '#B8902E', INK = '#15120B', MUTED = '#6B6350', LINE = '#D9D2BF', BAND = '#F6F1E3', RED = '#A3281F', GREEN = '#1B7A4B';
const nf = (v, d) => { if (v == null || !isFinite(v)) return '—'; const s = Math.abs(v).toFixed(d == null ? 0 : d), p = s.split('.'); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' '); return (v < 0 && +s !== 0 ? '−' : '') + p.join('.'); };
const pc = (v, d) => v == null || !isFinite(v) ? '—' : nf(v * 100, d == null ? 2 : d) + '%';
const qx = (x, v) => (x.group === 'omonat' || x.group === 'naqd' || x.group === 'obligatsiya') ? (v == null ? '—' : nf(v, 2).replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '')) : qf(v);
const qf = v => { if (v == null) return '—'; let s = (+v).toFixed(8); s = s.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, ''); const p = s.split('.'); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' '); return p.join('.'); };

const { newDoc, header, h2, note, table, kv, signLine, finish } = DP;
/* Hisobot qoralama ko'rinishda chiziladi (QORALAMA belgisi + imzo muhri uchun joy); bloklar tahrir uchun saqlanadi */
const draftOpts = { reserve: true, blank: true };      /* pastki bo'sh joy QR muhr uchun; boshlang'ich PDF toza */
async function seal(doc) { return { blocks: doc.blocks, meta: doc._m, buf: await DP.render(doc.blocks, doc._m, draftOpts) }; }

/* ---------- mijoz hisobotlari ---------- */
function bridgeRows(r) {
  const rows = [['Davr boshidagi qiymat', nf(r.open)], ['+ Kiritilgan mablag‘lar', nf(r.dep)], ['− Yechib olingan mablag‘lar', nf(-r.wd)], ['+ Dividend daromadi', nf(r.div)], ['+ Foiz daromadi (omonat)', nf(r.omInt)], ['+ Kupon daromadi (obligatsiya)', nf(r.coupon)],
    ['+ Realizatsiya qilingan foyda / (zarar)', nf(r.realized)], ['+ Qayta baholash natijasi (realizatsiya qilinmagan)', nf(r.unreal)], ['− Brokerlik va birja komissiyasi (bitimlarda ushlangan)', nf(-r.brokerage)]];
  rows.push({ cells: ['Davr oxiridagi qiymat', nf(r.close)], b: true, shade: true });
  return rows;
}
function portfolioTable(doc, V, cfg, title) {
  h2(doc, title);
  const items = V.items.filter(i => Math.abs(i.qty) > 1e-12 || i.val > 0.5).sort((a, b) => b.val - a.val), T = V.T || 1, A = Core.assetMap(V.S2);
  const lim = cfg.rate.limit / 100, rows = [];
  items.forEach((i, k) => { const x = i.x, cost = i.avg ? i.qty * i.avg * Core.fxOf(V.S2, x.curr) : null, sh = i.val / T, over = x.group !== 'naqd' && sh > lim;
    rows.push([k + 1, x.sym + (x.name && x.name !== x.sym ? '\n' + x.name : ''), Core.GROUPS[x.group].name, qx(x, i.qty), cost != null ? nf(cost) : '—', nf(i.val), cost != null ? nf(i.val - cost) : '—', pc(sh), assetLevel(x), over ? 'LIMITDAN OSHDI' : '']); });
  rows.push({ cells: ['', 'JAMI', '', '', '', nf(V.T), '', pc(items.reduce((s, i) => s + i.val, 0) / T), '', ''], b: true, shade: true });
  table(doc, [{ h: '№', w: 0.4 }, { h: 'Aktiv', w: 1.9 }, { h: 'Turi', w: 1.3 }, { h: 'Soni', w: 1.4, a: 'r' }, { h: 'Tannarx (so‘m)', w: 1.5, a: 'r' }, { h: 'Baholangan qiymat (so‘m)', w: 1.7, a: 'r' }, { h: 'Qayta baholash', w: 1.4, a: 'r' }, { h: 'Ulush', w: 1.2, a: 'r' }, { h: 'Daraja', w: 0.95, a: 'c' }, { h: 'Limit', w: 1.2 }], rows, { fs: 7.5 });
  const lv = { 1: 0, 2: 0, 3: 0 }; items.forEach(i => { lv[assetLevel(i.x)] += i.val; });
  table(doc, [{ h: 'Baholash ierarxiyasi', w: 3 }, { h: 'Qiymat (so‘m)', w: 2, a: 'r' }, { h: 'Ulush', w: 1, a: 'r' }], [1, 2, 3].map(l => [l + (l === 1 ? ' — kotirovka / nominal' : l === 2 ? ' — kuzatiladigan' : ' — kuzatilmaydigan'), nf(lv[l]), pc(lv[l] / T)]));
  note(doc, 'Limit: bitta pozitsiya portfelning ' + cfg.rate.limit + '% idan oshmasligi kerak (pul mablag‘i hisobga olinmaydi). Aktivlar saqlangan tarixiy narxlarda baholandi.');
}
/* Portfel tarkibi: guruhlar (kripto, aksiya, omonat…) ulushi va har guruh ichidagi aktivlar ulushi; aktiv va guruh holati bilan */
function compositionTable(doc, V, cfg, title) {
  h2(doc, title);
  const items = V.items.filter(i => Math.abs(i.qty) > 1e-12 || i.val > 0.5), T = V.T || 1, lim = cfg.rate.limit / 100, est = V.estSyms || new Set(), G = {};
  items.forEach(i => { (G[i.x.group] = G[i.x.group] || { g: i.x.group, val: 0, list: [] }); G[i.x.group].val += i.val; G[i.x.group].list.push(i); });
  const gs = Object.keys(G).map(k => G[k]).sort((a, b) => b.val - a.val), rows = [];
  gs.forEach((g, gi) => {
    const info = Core.GROUPS[g.g] || { name: g.g, type: '' }, over = g.list.filter(i => g.g !== 'naqd' && i.val / T > lim).length, noPx = g.list.filter(i => est.has(i.x.sym)).length, arch = g.list.filter(i => i.x.archived).length;
    rows.push({ cells: [gi + 1, info.name, 'Guruh' + (info.type ? ' (' + info.type + ')' : ''), 'Faol: ' + (g.list.length - arch) + ' ta aktiv' + (arch ? ', arxivda: ' + arch : '') + (over ? ' · limitdan oshgan: ' + over : ' · limit ichida') + (noPx ? ' · joriy narx: ' + noPx : ''), '', nf(g.val), pc(g.val / T), '100.00%'], b: true, shade: true });
    g.list.sort((a, b) => b.val - a.val).forEach((i, k) => {
      const x = i.x, basis = (x.group === 'naqd' || x.group === 'omonat' || x.group === 'obligatsiya') ? 'nominal' : est.has(x.sym) ? 'joriy narx' : 'tarixiy narx', ov = x.group !== 'naqd' && i.val / T > lim;
      rows.push([(gi + 1) + '.' + (k + 1), x.sym + (x.name && x.name !== x.sym ? ' — ' + x.name : ''), info.name, (x.archived ? 'Arxivlangan' : 'Faol') + ' · ' + basis + (ov ? ' · LIMITDAN OSHDI' : ''), qx(x, i.qty), nf(i.val), pc(i.val / T), pc(g.val > 0 ? i.val / g.val : 0)]);
    });
  });
  rows.push({ cells: ['', 'JAMI', '', gs.length + ' ta guruh, ' + items.length + ' ta aktiv', '', nf(V.T), pc(gs.reduce((q, g) => q + g.val, 0) / T), ''], b: true, shade: true });
  table(doc, [{ h: '№', w: 0.55 }, { h: 'Guruh / aktiv', w: 2.2 }, { h: 'Turi', w: 1.3 }, { h: 'Holati', w: 2.3 }, { h: 'Soni', w: 1.5, a: 'r' }, { h: 'Qiymat (so‘m)', w: 1.5, a: 'r' }, { h: 'Portfel ulushi', w: 1.15, a: 'r' }, { h: 'Guruh ulushi', w: 1.15, a: 'r' }], rows, { fs: 7.5 });
  note(doc, 'Guruh qatorida — guruhning butun portfeldagi ulushi, aktiv qatorida — aktivning portfeldagi ulushi va o‘z guruhi ichidagi ulushi. Holat: «tarixiy narx» — hisobot sanasiga saqlangan narx; «joriy narx» — tarixiy narx topilmadi; «nominal» — pul, omonat va obligatsiya nominal bo‘yicha.');
}
function f3(doc, r, cfg, S) {
  h2(doc, '1. Portfel qiymati harakati (so‘m)'); table(doc, [{ h: 'Ko‘rsatkich', w: 4 }, { h: 'Summa', w: 2, a: 'r' }], bridgeRows(r));
  h2(doc, '2. Daromadlilik (Modified Dietz)');
  const big = v => !isFinite(v) || Math.abs(v) > 10, pcs = v => big(v) ? 'hisoblab bo‘lmaydi' : pc(v), clr = v => big(v) ? RED : v >= 0 ? GREEN : RED;
  kv(doc, [['Sof foyda (kiritish va yechishsiz)', nf(r.gain) + ' so‘m', r.gain >= 0 ? GREEN : RED], ['Vaznli kapital', nf(r.wcap) + ' so‘m'], ['Komissiyagacha daromad (gross)', pcs(r.gross), big(r.gross) ? RED : undefined], ['Sof daromad (Modified Dietz)', pcs(r.dietz), clr(r.dietz)],
    ['Bazaviy ko‘rsatkich (omonat, yiliga ' + (Core.BENCHC.rate || 0) + '%)', pc(r.bench)], ['Sof daromad − bazaviy', pcs(r.dietz - r.bench), clr(r.dietz - r.bench)]]);
  note(doc, 'Vaznli kapital — kapital portfelda bo‘lgan kunlarga moslab hisoblangan o‘rtacha kapital. Kapital davrning faqat bir qismida bo‘lgan bo‘lsa, foiz shu o‘rtacha (kichikroq) kapitalga nisbatan chiqadi va yillik ko‘rinishda katta bo‘lishi mumkin.' + (big(r.gross) || big(r.dietz) ? ' Ko‘rsatkich 1 000% dan oshgani uchun ishonchsiz deb belgilandi: kapital juda oz yoki ma’lumotda xato bor.' : ''));
  h2(doc, '3. Mablag‘ harakati (kiritish +, yechish −)');
  if (r.flows.length) table(doc, [{ h: 'Sana', w: 2 }, { h: 'Summa (so‘m)', w: 2, a: 'r' }, { h: 'Vazn', w: 1, a: 'r' }], r.flows.map(f => [dmy(dstr(f.t)), nf(f.uzs), (Math.max(0, (endMs(r.per.to) - f.t) / Math.max(1, endMs(r.per.to) - endMs(addD(r.per.from, -1))))).toFixed(4)])); else note(doc, 'Davr ichida mablag‘ kiritilmagan va yechilmagan.');
  h2(doc, '4. Qo‘shimcha ma’lumot');
  kv(doc, [['Davrda portfel qiymati 10% dan ko‘p pasaydimi?', r.dropped ? 'Ha (mijozga xabar beriladi)' : 'Yo‘q', r.dropped ? RED : INK], ['Davrdagi bitimlar soni', r.n]]);
}
function f5(doc, r, cfg) {
  h2(doc, 'Xarajat va haqlar (F5)');
  kv(doc, [['Davr kunlari', r.days], ['O‘rtacha NAV (boshi va oxiri o‘rtachasi)', nf(r.nav) + ' so‘m']]);
  table(doc, [{ h: 'Xarajat turi', w: 2.2 }, { h: 'Hisoblash asosi', w: 3 }, { h: 'Stavka', w: 1, a: 'r' }, { h: 'Summa (so‘m)', w: 1.6, a: 'r' }], [
    ['Boshqaruv haqi', 'Yillik % × o‘rtacha NAV × kun / ' + cfg.rate.days, cfg.rate.mgmt + '%', nf(r.mgmt)],
    ['Muvaffaqiyat haqi', 'Ulush × (daromad − hurdle ' + cfg.rate.hurdle + '%) × NAV', cfg.rate.success + '%', nf(r.succ)],
    ['Saqlash / depozitariy', 'Yillik % × o‘rtacha NAV × kun / ' + cfg.rate.days, cfg.rate.custody + '%', nf(r.custody)],
    ['Brokerlik va birja komissiyasi', 'Bitimlarda haqiqatda ushlangan', '', nf(r.brokerage)],
    { cells: ['JAMI xarajat', '', '', nf(r.costs)], b: true, shade: true }]);
  kv(doc, [['Jami xarajat / o‘rtacha NAV (davr)', pc(r.costPct, 4)], ['Yillik ekvivalent (jami xarajat koeffitsienti)', pc(r.costYear, 4)]]);
  note(doc, 'Boshqaruv va muvaffaqiyat haqi hisoblangan summa sifatida ko‘rsatilgan; u portfel qiymatidan avtomatik ushlanmaydi. Stavkalar shartnomaning 3-ilovasiga mos kiritiladi.');
}
function f7(doc, r, cfg, S) {
  h2(doc, 'Daromadlar bo‘yicha soliq ma’lumotnomasi (F7)');
  const divTax = r.div * cfg.rate.divTax / 100;
  table(doc, [{ h: 'Daromad turi', w: 3 }, { h: 'Summa (so‘m)', w: 2, a: 'r' }, { h: 'Soliq (taxminiy)', w: 2, a: 'r' }], [
    ['Dividendlar', nf(r.div), nf(divTax) + ' (' + cfg.rate.divTax + '%)'], ['Obligatsiya kuponi', nf(r.coupon), 'Soliq kodeksi bo‘yicha tekshiring'], ['Omonat foizi', nf(r.omInt), 'Soliq solinmaydi'],
    ['Realizatsiya foydasi / (zarari)', nf(r.realized), 'Soliq kodeksi bo‘yicha tekshiring'], { cells: ['Jami daromad', nf(r.div + r.omInt + r.coupon + r.realized), nf(divTax)], b: true, shade: true }]);
  kv(doc, [['Ushlab qolingan soliq (haqiqiy)', nf(0) + ' so‘m'], ['Soliqdan keyingi daromad (taxminiy)', nf(r.div + r.omInt + r.coupon + r.realized - divTax) + ' so‘m']]);
  note(doc, 'Omonat foiziga soliq solinmaydi, shuning uchun hisoblanmadi. Boshqa stavkalar va soliq agenti majburiyati Soliq kodeksiga qarab buxgalter bilan tasdiqlanadi.');
}
function f9(doc, S, acc, per, cfg, meta) {
  h2(doc, 'Oylik harakat (F9)');
  const ms = []; let d = dnum(per.from); const end = dnum(per.to);
  while (d <= end) { const f = Core.dayStr(d), y = +f.slice(0, 4), mo = +f.slice(5, 7), to = Core.dayStr(Math.floor(Date.UTC(y, mo, 0) / DAY)); ms.push(accountPeriod(S, acc, periodOf('oylik', f.slice(0, 7)), cfg, meta)); d = dnum(to) + 1; }
  const cols = [{ h: 'Ko‘rsatkich (so‘m)', w: 3 }].concat(ms.map(m => ({ h: m.per.label, w: 1.6, a: 'r' }))); if (ms.length > 1) cols.push({ h: 'Davr jami', w: 1.6, a: 'r' });
  const L = [['Oy boshidagi qiymat', m => m.open, ms[0].open], ['+ Kiritilgan', m => m.dep], ['− Yechib olingan', m => -m.wd], ['+ Dividend', m => m.div], ['+ Foiz va kupon', m => m.omInt + m.coupon], ['+ Realizatsiya', m => m.realized], ['+ Qayta baholash', m => m.unreal], ['− Komissiya', m => -m.brokerage]];
  const rows = L.map(l => [l[0]].concat(ms.map(m => nf(l[1](m)))).concat(ms.length > 1 ? [nf(l[2] != null ? l[2] : ms.reduce((s, m) => s + l[1](m), 0))] : []));
  rows.push({ cells: ['Oy oxiridagi qiymat'].concat(ms.map(m => nf(m.close))).concat(ms.length > 1 ? [nf(ms[ms.length - 1].close)] : []), b: true, shade: true });
  rows.push(['Sof foyda (kiritish-yechishsiz)'].concat(ms.map(m => nf(m.gain))).concat(ms.length > 1 ? [nf(ms.reduce((s, m) => s + m.gain, 0))] : []));
  rows.push(['Daromadlilik (Dietz)'].concat(ms.map(m => pc(m.dietz))).concat(ms.length > 1 ? [pc(ms.reduce((p, m) => p * (1 + m.dietz), 1) - 1)] : []));
  table(doc, cols, rows);
}
function estNote(doc, meta) {
  if (meta.est) {
    const A = meta.estA || {}, parts = Object.keys(A).sort().slice(0, 8).map(k => k + ' (' + [...A[k]].sort().slice(0, 3).map(d => dmy(d)).join(', ') + ([...A[k]].length > 3 ? ' va yana ' + ([...A[k]].length - 3) + ' sana' : '') + ')'), more = Object.keys(A).length - parts.length;
    note(doc, 'Diqqat: ' + Object.keys(A).length + ' ta aktiv uchun saqlangan tarixiy narx topilmadi, joriy narx ishlatildi: ' + parts.join('; ') + (more > 0 ? ' va yana ' + more + ' ta aktiv' : '') + '.', RED);
  }
  if (meta.fxD && meta.fxD.size) { const d = [...meta.fxD].sort(); note(doc, 'Diqqat: dollar kursi ' + d.length + ' ta sana uchun saqlanmagan (' + d.slice(0, 4).map(dmy).join(', ') + (d.length > 4 ? ' va boshqalar' : '') + '). Ular uchun eng yaqin saqlangan yoki joriy kurs ishlatildi. Kurslarni Sozlamalar → «Dollar kursi tarixi» bo‘limida kiritish yoki CBU dan yuklash mumkin.', RED); }
}
function feeNote(doc, r) {
  if (r.feeWarn) note(doc, 'Diqqat: bitimlarda yozilgan komissiya (' + nf(r.feeDecl) + ' so‘m) portfel qiymatidan haqiqatda ayirilgan komissiyadan (' + nf(r.brokerage) + ' so‘m) farq qiladi' + (r.feeBad.length ? '; ' + r.feeBad.length + ' ta bitimda komissiya savdo summasining 20% idan oshgan (' + r.feeBad.slice(0, 5).join(', ') + ')' : '') + '. Hisobotda haqiqatda ayirilgan summa olindi. Tranzaksiyalar jurnalida komissiya summasi va valyutasini tekshiring.', RED);
}

async function clientDoc(S, acc, kind, ref, cfg, stamp, owner) {
  const per = periodOf(kind, ref), meta = {}, r = accountPeriod(S, acc, per, cfg, meta), title = { oylik: 'Oylik hisobot', chorak: 'Chorak hisoboti', yillik: 'Yillik hisobot va soliq ma’lumotnomasi' }[kind];
  const doc = newDoc({ title: title + ' · ' + owner + ' · ' + per.label, stamp, co: cfg.co.name });
  header(doc, title + ': ' + per.label, 'Mijoz: ' + owner + ' · Hisob: ' + acc.name + ' (' + acc.id + ') · Shartnoma № IB-' + acc.id + '/' + per.to.slice(0, 4) + ' · Davr: ' + dmy(per.from) + ' – ' + dmy(per.to));
  if (kind === 'oylik') { f3(doc, r, cfg, S); compositionTable(doc, r.closeV, cfg, 'Portfel tarkibi (davr oxiriga)'); portfolioTable(doc, r.closeV, cfg, 'Aktivlar bo‘yicha baholash (F4)'); f9(doc, S, acc, per, cfg, meta); }
  else if (kind === 'chorak') { f3(doc, r, cfg, S); compositionTable(doc, r.closeV, cfg, 'Portfel tarkibi (davr oxiriga)'); portfolioTable(doc, r.closeV, cfg, 'Aktivlar bo‘yicha baholash (F4)'); f5(doc, r, cfg); f9(doc, S, acc, per, cfg, meta); f7(doc, r, cfg, S); }
  else { f3(doc, r, cfg, S); f5(doc, r, cfg); f7(doc, r, cfg, S); compositionTable(doc, r.closeV, cfg, 'Portfel tarkibi (davr oxiriga)'); portfolioTable(doc, r.closeV, cfg, 'Yil oxiridagi portfel (F4)');
    h2(doc, 'Choraklar kesimida'); const qs = [1, 2, 3, 4].map(q => accountPeriod(S, acc, periodOf('chorak', ref + '-Q' + q), cfg, meta)); table(doc, [{ h: 'Chorak', w: 1 }, { h: 'Boshida', w: 1.6, a: 'r' }, { h: 'Kiritish − yechish', w: 1.6, a: 'r' }, { h: 'Oxirida', w: 1.6, a: 'r' }, { h: 'Sof foyda', w: 1.6, a: 'r' }, { h: 'Daromadlilik', w: 1.1, a: 'r' }], qs.map(q => [q.per.label.slice(0, 8), nf(q.open), nf(q.net), nf(q.close), nf(q.gain), pc(q.dietz)])); }
  feeNote(doc, r); estNote(doc, meta);
  note(doc, 'Hisobotni olgan kundan boshlab shartnomadagi muddat ichida e‘tiroz bildirilmasa, hisobot tasdiqlangan hisoblanadi (shartnoma 6.7-band). Bu hisobot avtomatik tayyorlangan, daromad kafolatlanmaydi.');
  signLine(doc, ['Boshqaruvchi: ' + (cfg.co.head || '____________') + '   M.O‘.', 'Sana: ' + dmy(dstr(Date.now()))]);
  return Object.assign({ r }, await seal(doc));
}

/* ---------- admin hujjatlari ---------- */
function clientAccounts(S) { return S.accounts.filter(a => !a.archived && (S.tx.some(t => t.acc === a.id))); }
async function nappDoc(S, ref, cfg, stamp) {
  const per = periodOf('napp', ref), meta = {}, accs = clientAccounts(S), qs = [0, 1, 2, 3].map(n => quarterBefore(ref, n)), endsA = qs.map(q => periodOf('napp', q).to);
  const doc = newDoc({ title: 'NAPP uchun hisobot · ' + per.label, stamp, co: cfg.co.name });
  header(doc, 'NAPPga hisobot: ' + per.label, cfg.co.name + ' · STIR: ' + (cfg.co.stir || '—') + ' · Litsenziya: ' + (cfg.co.license || '—') + ' · Chorak oxiri: ' + dmy(per.to));
  h2(doc, 'F1. Investitsiya aktivlarining o‘rtacha yillik qiymati');
  const rows = [], tot = [0, 0, 0, 0], byType = {}; let n = 0;
  accs.forEach(a => {
    const views = endsA.map(d => viewAt(S, a, d, meta)), owner = a.owner || a.uid, items = {};
    views.forEach((V, k) => V.items.forEach(i => { if (i.val > 0.5) { const e = items[i.x.id] || (items[i.x.id] = { x: i.x, qty: 0, v: [null, null, null, null] }); e.v[k] = (e.v[k] || 0) + i.val; if (k === 0) e.qty = i.qty; } }));
    Object.keys(items).sort().forEach(id => { const e = items[id], vs = e.v.filter(v => v != null), avg = vs.length ? vs.reduce((s, v) => s + v, 0) / vs.length : 0; n++;
      rows.push([n, owner, 'IB-' + a.id + '/' + per.to.slice(0, 4), typeF1(e.x), e.x.sym, qx(e.x, e.qty), methodOf(e.x), nf(e.v[0]), nf(e.v[1]), nf(e.v[2]), nf(e.v[3]), nf(avg)]);
      e.v.forEach((v, k) => { tot[k] += v || 0; }); byType[typeF1(e.x)] = (byType[typeF1(e.x)] || 0) + (e.v[0] || 0); });
  });
  const cnt = tot.map(v => v > 0 ? 1 : 0).reduce((s, v) => s + v, 0), avgAll = cnt ? tot.reduce((s, v) => s + v, 0) / cnt : 0;
  rows.push({ cells: ['', 'JAMI', '', '', '', '', '', nf(tot[0]), nf(tot[1]), nf(tot[2]), nf(tot[3]), nf(avgAll)], b: true, shade: true });
  table(doc, [{ h: '№', w: 0.4 }, { h: 'Muassis', w: 1.4 }, { h: 'Shartnoma', w: 1.5 }, { h: 'Aktiv turi', w: 1.4 }, { h: 'Nomi', w: 1 }, { h: 'Soni', w: 1.5, a: 'r' }, { h: 'Baholash usuli', w: 1.4 }, { h: 'A1 ' + qs[0], w: 1.3, a: 'r' }, { h: 'A2 ' + qs[1], w: 1.3, a: 'r' }, { h: 'A3 ' + qs[2], w: 1.3, a: 'r' }, { h: 'A4 ' + qs[3], w: 1.3, a: 'r' }, { h: 'O‘rtacha', w: 1.3, a: 'r' }], rows, { fs: 6.5 });
  note(doc, 'Ma’lumot bo‘lmagan chorak hisobga olinmaydi (maxraj kamayadi). Qiymatlar BARLOS jurnali va saqlangan tarixiy narxlardan, so‘mda. Aktiv turlari xaritasi: milliy/xalqaro aksiya → «Aksiya (listingdagi)», obligatsiya → «Korporativ obligatsiya», omonat va naqd → «Pul mablag‘i», qolganlari → «Boshqa». Rasmiy toifani NAPP shakliga qarab tekshiring.');
  const typeRows = Object.keys(byType).map(k => [k, nf(byType[k]), pc(tot[0] ? byType[k] / tot[0] : 0)]); typeRows.push({ cells: ['Jami', nf(tot[0]), pc(tot[0] ? 1 : 0)], b: true, shade: true });
  table(doc, [{ h: 'Aktiv turi (hisobot choragi)', w: 3 }, { h: 'Qiymat (so‘m)', w: 2, a: 'r' }, { h: 'Ulush', w: 1, a: 'r' }], typeRows);
  /* F2 */
  const o = cfg.own, own = (+o.charter || 0) + (+o.added || 0) + (+o.reserve || 0) + (+o.retained || 0) + (+o.target || 0) + (+o.provisions || 0) - (+o.intangible || 0), need = avgAll * cfg.rate.minOwn / 100, diff = own - need;
  h2(doc, 'F2. O‘z mablag‘lari va moslik testi');
  table(doc, [{ h: 'Tarkib', w: 4 }, { h: 'Summa (so‘m)', w: 2, a: 'r' }], [['Ustav kapitali', nf(o.charter)], ['Qo‘shilgan kapital', nf(o.added)], ['Zaxira kapital', nf(o.reserve)], ['Taqsimlanmagan foyda', nf(o.retained)], ['Maqsadli tushumlar', nf(o.target)], ['Kelgusi xarajatlar zaxiralari', nf(o.provisions)], ['− Nomoddiy aktivlar (chegiriladi)', nf(-o.intangible)], { cells: ['O‘z mablag‘lari jami', nf(own)], b: true, shade: true }]);
  kv(doc, [['Boshqaruvdagi aktivlarning o‘rtacha yillik qiymati (F1)', nf(avgAll) + ' so‘m'], ['Talab etilgan ulush', cfg.rate.minOwn + '%'], ['Talab etiladigan o‘z mablag‘lari', nf(need) + ' so‘m'], ['Mavjud o‘z mablag‘lari', nf(own) + ' so‘m'], ['Ortiqcha / (kamomad)', nf(diff) + ' so‘m', diff >= 0 ? GREEN : RED], ['Holat', diff >= 0 ? 'TALAB BAJARILGAN' : 'KAMOMAD: 1 oy ichida muvofiqlashtiring', diff >= 0 ? GREEN : RED]], 260);
  if (!(own > 0)) note(doc, 'O‘z mablag‘lari tarkibi Sozlamalar → Hisobot sozlamalarida kiritilmagan, test natijasiga ishonmang.', RED);
  /* F8 */
  const accRep = S.accounts.length, cl = accs.map(a => accountPeriod(S, a, per, cfg, meta)), drops = cl.filter(r => r.dropped).length;
  const overs = []; accs.forEach(a => { const V = viewAt(S, a, per.to, meta); V.items.forEach(i => { if (i.x.group !== 'naqd' && V.T > 0 && i.val / V.T > cfg.rate.limit / 100) overs.push(i.x.sym); }); });
  const hasClientRep = db.all('reports').some(r => r.scope === 'client' && r.kind === 'chorak' && r.ref === ref);
  const auto = { 1: diff >= 0 && own > 0 ? ['Ha', 'Avtomatik: F2'] : ['Yo‘q', 'Avtomatik: F2'], 2: ['Ha', 'Avtomatik: tarixiy narxlarda baholandi'], 3: ['Ha', 'Har mijoz alohida hisobda'], 6: [hasClientRep ? 'Ha' : 'Qisman', 'Avtomatik: mijoz hisobotlari'], 7: [drops ? 'Ha' : 'N/A', 'Avtomatik: ' + drops + ' ta hisobda 10% dan ko‘p pasayish'], 8: [overs.length ? 'Yo‘q' : 'Ha', overs.length ? 'Limitdan oshgan: ' + overs.join(', ') : 'Avtomatik: konsentratsiya limiti'], 11: ['Ha', 'Avtomatik: PDF F6'] };
  const items = [['O‘z mablag‘lari o‘rtacha yillik aktivlarning kamida ' + cfg.rate.minOwn + '% (F2)', '3729-son Nizom 2-band'], ['Aktivlar chorak oxiriga baholandi, usul hujjatlashtirildi (F1)', '3729-son Nizom 9, 13-19-bandlar'], ['Mijoz aktivlari boshqa aktivlardan alohida hisobda', 'Qimmatli qog‘ozlar bozori to‘g‘risida Qonun'], ['NAPPga chorak hisobot muddatida topshirildi', '2383-son Qoidalar 18-band (30 kun)'], ['Buxgalteriya balansi nusxasi ilova qilindi', '2383-son Qoidalar 18-band'], ['Mijozga davriy hisobot (F3) shartnoma muddatida yuborildi', 'Shartnoma; 3729-son Nizom 10-11-bandlar'], ['Portfel 10% dan ko‘p pasayganda mijoz xabardor qilindi', 'MiFID II Art. 62 amaliyoti'], ['Konsentratsiya va investitsiya cheklovlari bajarildi (F4)', 'Shartnoma / investitsiya siyosati'], ['Manfaatlar to‘qnashuvi va bog‘liq shaxslar bitimlari ko‘rib chiqildi', 'Ichki siyosat'], ['Ustav kapital, rahbariyat va mulkdor ulushi o‘zgarishi NAPP bilan kelishildi', 'NAPP litsenziyalash nizomi'], ['Shartnoma kesimida soliq hisobi yuritildi (F6)', 'Soliq kodeksi'], ['Shikoyatlar reyestri yuritildi va ko‘rib chiqildi', 'Ichki siyosat'], ['Jinoiy daromadlarni legallashtirishga qarshi ichki nazorat', 'AML/CFT qonunchiligi'], ['Yillik auditor xulosasi olindi', 'Moliyaviy hisobot talablari']];
  h2(doc, 'F8. Muvofiqlik va ichki nazorat ro‘yxati');
  const cntS = { 'Ha': 0, 'Yo‘q': 0, 'Qisman': 0, 'N/A': 0, 'To‘ldirilmagan': 0 };
  table(doc, [{ h: '№', w: 0.4 }, { h: 'Nazorat bandi', w: 4 }, { h: 'Asos', w: 2 }, { h: 'Holat', w: 1 }, { h: 'Izoh', w: 2.2 }], items.map((it, i) => { const m = cfg.f8[i + 1] || {}, a = auto[i + 1], st = m.status || (a && a[0]) || 'To‘ldirilmagan', cm = m.note || (a && a[1]) || ''; cntS[st] = (cntS[st] || 0) + 1; return [i + 1, it[0], it[1], st, cm]; }));
  table(doc, [{ h: 'Jamlanma', w: 2 }, { h: 'Soni', w: 1, a: 'r' }], Object.keys(cntS).map(k => [k, cntS[k]]));
  estNote(doc, meta);
  signLine(doc, ['Rahbar: ' + (cfg.co.head || '____________') + '   M.O‘.', 'Bosh buxgalter: ' + (cfg.co.accountant || '____________')]);
  return Object.assign({ avgAll, own }, await seal(doc));
}
async function soliqDoc(S, ref, cfg, stamp) {
  const per = periodOf('soliq', ref), meta = {}, accs = clientAccounts(S), doc = newDoc({ title: 'Soliq uchun hisobot · ' + per.label, stamp, co: cfg.co.name });
  header(doc, 'Soliq organiga hisob: ' + per.label, cfg.co.name + ' · STIR: ' + (cfg.co.stir || '—') + ' · Davr: ' + dmy(per.from) + ' – ' + dmy(per.to));
  h2(doc, 'F6. Soliq hisobi: shartnoma kesimida');
  const rs = accs.map(a => accountPeriod(S, a, per, cfg, meta)), rows = []; let sm = 0, ss = 0, sd = 0, sg = 0;
  const share = rs.length ? 1 / rs.length : 0;
  rs.forEach(r => { const inc = r.mgmt + r.succ, direct = r.custody + r.brokerage, gen = (+cfg.tax.general || 0) * share, dir2 = direct + (+cfg.tax.direct || 0) * share, base = inc - dir2 - gen; sm += r.mgmt; ss += r.succ; sd += dir2; sg += gen;
    rows.push(['IB-' + r.acc.id + '/' + per.to.slice(0, 4), r.acc.owner || r.acc.uid, nf(r.mgmt), nf(r.succ), nf(inc), nf(dir2), nf(gen), nf(base), nf(Math.max(0, base) * cfg.rate.profitTax / 100)]); });
  const baseAll = sm + ss - sd - sg, taxAll = Math.max(0, baseAll) * cfg.rate.profitTax / 100;
  rows.push({ cells: ['JAMI', '', nf(sm), nf(ss), nf(sm + ss), nf(sd), nf(sg), nf(baseAll), nf(taxAll)], b: true, shade: true });
  table(doc, [{ h: 'Shartnoma №', w: 1.3 }, { h: 'Muassis', w: 1.5 }, { h: 'Boshqaruv haqi daromadi', w: 1.4, a: 'r' }, { h: 'Muvaffaqiyat haqi daromadi', w: 1.4, a: 'r' }, { h: 'Jami daromad', w: 1.3, a: 'r' }, { h: 'To‘g‘ridan-to‘g‘ri xarajat', w: 1.3, a: 'r' }, { h: 'Umumiy xarajat ulushi', w: 1.2, a: 'r' }, { h: 'Soliq solinadigan foyda', w: 1.4, a: 'r' }, { h: 'Foyda solig‘i ' + cfg.rate.profitTax + '%', w: 1.3, a: 'r' }], rows, { fs: 6.8 });
  note(doc, 'Daromad: boshqaruv va muvaffaqiyat haqi (hisoblangan). To‘g‘ridan-to‘g‘ri xarajat: saqlash va bitimlarda ushlangan komissiya (+ Sozlamalardagi qo‘shimcha summa teng taqsimlanadi). Yig‘ma soliq bazasi, zararni hisobga olish tartibi va imtiyozlar buxgalter bilan tasdiqlanadi. Soliq stavkasi ikkilamchi manbadan olingan, Soliq kodeksining joriy tahriri bo‘yicha tekshiring.');
  const vat = cfg.tax.vatPayer === 'Ha' ? (cfg.tax.vatExempt === 'Yo‘q' ? nf((sm + ss) * cfg.rate.vat / 100) : cfg.tax.vatExempt === 'Ha' ? '0' : 'Tekshiring') : (cfg.tax.vatPayer === 'Tekshiring' ? 'Tekshiring' : '0');
  h2(doc, 'QQS holati'); kv(doc, [['QQS to‘lovchimi?', cfg.tax.vatPayer], ['Boshqaruv haqi QQSdan ozodmi?', cfg.tax.vatExempt], ['Hisoblangan QQS (baza: jami daromad)', vat + (/^\d/.test(vat) ? ' so‘m' : '')]], 270);
  h2(doc, 'Mijoz daromadlari jamlanmasi (F7)');
  const r7 = rs.map(r => [r.acc.owner || r.acc.uid, nf(r.div), nf(r.coupon), nf(r.omInt), nf(r.realized), nf(r.div * cfg.rate.divTax / 100)]), t7 = rs.reduce((a, r) => [a[0] + r.div, a[1] + r.coupon, a[2] + r.omInt, a[3] + r.realized], [0, 0, 0, 0]);
  r7.push({ cells: ['JAMI', nf(t7[0]), nf(t7[1]), nf(t7[2]), nf(t7[3]), nf(t7[0] * cfg.rate.divTax / 100)], b: true, shade: true });
  table(doc, [{ h: 'Mijoz', w: 2 }, { h: 'Dividendlar', w: 1.3, a: 'r' }, { h: 'Kupon', w: 1.2, a: 'r' }, { h: 'Omonat foizi (soliqsiz)', w: 1.4, a: 'r' }, { h: 'Realizatsiya', w: 1.3, a: 'r' }, { h: 'Dividend solig‘i ' + cfg.rate.divTax + '% (taxminiy)', w: 1.5, a: 'r' }], r7);
  h2(doc, 'Soliq va hisobot kalendari (muddatlarni tasdiqlang)');
  table(doc, [{ h: 'Hisobot / soliq', w: 2.2 }, { h: 'Davr', w: 1 }, { h: 'Muddat', w: 2.6 }, { h: 'Asos', w: 2.2 }, { h: 'Holat', w: 1 }], [['Yillik moliyaviy hisobot', 'Yillik', 'Hisobot yilidan keyingi 15-fevralgacha (umumiy qoida)', 'IMV buyrug‘i 08.10.2024 № 181', 'Tekshirish'], ['Choraklik moliyaviy hisobot', 'Chorak', 'Nizomdagi muddat bo‘yicha', 'IMV buyrug‘i 08.10.2024 № 181', 'Tekshirish'], ['Foyda solig‘i hisob-kitobi', 'Soliq kodeksi', 'Soliq kodeksi bo‘yicha', 'Soliq kodeksi', 'Tekshirish'], ['QQS hisoboti (to‘lovchi bo‘lsa)', 'Soliq kodeksi', 'Soliq kodeksi bo‘yicha', 'Soliq kodeksi', 'Tekshirish'], ['Shartnoma kesimida alohida hisob', 'Doimiy', '—', 'Soliq kodeksi (ishonchli boshqaruv)', 'Tasdiqlangan']]);
  estNote(doc, meta);
  signLine(doc, ['Rahbar: ' + (cfg.co.head || '____________') + '   M.O‘.', 'Bosh buxgalter: ' + (cfg.co.accountant || '____________')]);
  return await seal(doc);
}

/* ---------- saqlash va jadval ---------- */
function exists(scope, kind, ref, accId) { return db.all('reports').some(r => r.scope === scope && r.kind === kind && r.ref === ref && (accId ? r.accId === accId : true)); }
/* doc ({meta, blocks}) berilsa — qoralama (admin tahrirlaydi, imzolaydi); berilmasa — tayyor hujjat (buxgalteriya) */
function store(meta, buf, doc) {
  const prev = db.all('reports').filter(r => r.scope === meta.scope && r.kind === meta.kind && r.ref === meta.ref && (r.accId || '') === (meta.accId || '')), id = 'R' + (100000 + db.seq('rep')), file = id + '.pdf';
  fs.writeFileSync(path.join(dir(), file), buf);
  const rec = Object.assign({}, meta, { id, file, size: buf.length, t: Date.now(), ver: prev.length + 1, hash: crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16) });
  if (doc) { rec.status = 'Qoralama'; db.put('repdoc', { id, meta: doc.meta, blocks: doc.blocks }); }
  db.put('reports', rec); return rec;
}
const isFinal = r => r.status !== 'Qoralama';           /* statusi yo'q eski hujjatlar ham tayyor hisoblanadi */
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const contentHash = d => sha(JSON.stringify({ m: d.meta, b: d.blocks }));
function bad(m, code) { const e = new Error(m); e.http = code || 400; return e; }
const dtStr = ms => dmy(dstr(ms)) + ' ' + new Date(ms + TZ).toISOString().slice(11, 16);
function writeFile(rec, buf) { fs.writeFileSync(path.join(dir(), rec.file), buf); rec.size = buf.length; rec.hash = sha(buf).slice(0, 16); }

/* Saytda tahrirlash: bloklar saqlanadi, PDF avtomatik qayta yaratiladi (shundan keyingina imzolash mumkin) */
async function saveDraft(id, blocks, by) {
  const rec = db.get('reports', id), d = db.get('repdoc', id); if (!rec || !d) throw bad('Hujjat topilmadi.', 404);
  if (rec.status !== 'Qoralama') throw bad('Imzolangan hujjatni o‘zgartirib bo‘lmaydi. Yangi versiya tayyorlang.', 409);
  if (rec.gdoc) throw bad('Hujjat Google Docs’da tahrirlanmoqda. Avval Docs bilan tahrirlashni bekor qiling yoki imzolang.', 409);
  let clean; try { clean = DP.cleanBlocks(blocks); } catch (e) { throw bad(e.message); }
  d.blocks = clean; db.put('repdoc', d);
  writeFile(rec, await DP.render(d.blocks, d.meta, draftOpts)); rec.edited = { by: by || '', t: Date.now() }; rec.pdfAt = Date.now(); rec.t = rec.pdfAt; db.put('reports', rec); return rec;
}
/* Google Docs orqali tahrirlash: hujjat Docs'ga yuklanadi; tugagach PDF qilib olinadi. Imzolangach Docs o'chiriladi (Drive'da faqat PDF qoladi). */
async function gdocStart(id) {
  const rec = db.get('reports', id), d = db.get('repdoc', id); if (!rec || !d) throw bad('Hujjat topilmadi.', 404);
  if (rec.status !== 'Qoralama') throw bad('Imzolangan hujjatni tahrirlab bo‘lmaydi.', 409);
  if (rec.gdoc) return rec;
  const G = require('./google'); if (!G.ready()) throw bad('Google ulanmagan. Hisobotlar sahifasida Google’ni ulang.', 409);
  const doc = await G.createDoc(rec.id + ' · ' + rec.title + ' (tahrir)', require('./dochtml').toHtml(d.blocks, d.meta));
  rec.gdoc = { id: doc.id, link: doc.link, t: Date.now() }; db.put('reports', rec); return rec;
}
async function gdocPull(id) {
  const rec = db.get('reports', id); if (!rec || !rec.gdoc) throw bad('Bu hisobot Google Docs’da tahrirlanmayapti.', 409);
  const G = require('./google'), buf = await G.exportPdf(rec.gdoc.id);
  if (!buf || buf.length < 200 || buf.slice(0, 4).toString() !== '%PDF') throw bad('Google Docs PDF bermadi. Qaytadan urinib ko‘ring.', 502);
  writeFile(rec, buf); rec.pdfAt = Date.now(); rec.t = rec.pdfAt; rec.gdoc.pulled = rec.pdfAt; rec.edited = { by: 'Google Docs', t: rec.pdfAt }; db.put('reports', rec); return rec;
}
async function gdocDrop(id, keepPdf) {
  const rec = db.get('reports', id); if (!rec || !rec.gdoc) return rec;
  try { await require('./google').deleteFile(rec.gdoc.id); } catch (e) { if (!keepPdf) throw e; rec.gdocLeft = rec.gdoc.link; }
  delete rec.gdoc; db.put('reports', rec); return rec;
}
/* Imzolash: PDF har betiga QR (Google Drive'dagi shu PDF havolasi) va imzo muhri qo'yiladi, PDF Drive'ga saqlanadi */
async function sign(id, user, baseUrl, opt) {
  const rec = db.get('reports', id); if (!rec) throw bad('Hujjat topilmadi.', 404);
  if (rec.status !== 'Qoralama') throw bad('Hujjat allaqachon imzolangan.', 409);
  if (!rec.pdfAt && !rec.gdoc) throw bad('Avval hujjatni ochib ✓ «Saqlash» ni bosing — PDF tayyor bo‘lgach imzolanadi.', 409);
  const G = require('./google'), noDrive = !!(opt && opt.noDrive); if (!noDrive && !G.ready()) throw bad('Google Drive ulanmagan. Hisobotlar sahifasida Google’ni ulang (yoki «Drive’siz imzolash» ni tanlang).', 409);
  if (rec.gdoc) await gdocPull(id);   /* oxirgi tahrirlar Google Docs'dan PDF'ga olinadi */
  const rec2 = db.get('reports', id); rec.file = rec2.file; rec.pdfAt = rec2.pdfAt;
  const base = fs.readFileSync(path.join(dir(), rec.file)), at = Date.now(), who = user.name || user.email, code = sha(base);
  let fid = '', url;
  if (noDrive) url = String(baseUrl || '').replace(/\/$/, '') + '/verify/' + rec.id + '?h=' + code.slice(0, 16);
  else { fid = await G.newId(); url = 'https://drive.google.com/file/d/' + fid + '/view'; }
  const buf = await require('./stamp').stampPdf(base, { name: who, dt: dtStr(at), id: rec.id, ver: rec.ver, code: code.slice(0, 16), url });
  const up = noDrive ? null : await G.uploadPdf(rec.id + ' · ' + rec.title + (rec.ver > 1 ? ' · v' + rec.ver : '') + '.pdf', buf, fid);   /* Drive'ga yuklanmasa — imzolanmaydi */
  writeFile(rec, buf); Object.assign(rec, { status: 'Imzolangan', signed: { by: who, uid: user.id, t: at, code, url, src: noDrive ? 'site' : 'drive' }, t: at }); if (up) rec.drive = up;
  db.put('reports', rec);
  if (rec.gdoc) { try { await require('./google').deleteFile(rec.gdoc.id); delete rec.gdoc; } catch (e) { rec.gdocLeft = rec.gdoc.link; delete rec.gdoc; } db.put('reports', rec); }   /* Docs o'chiriladi — Drive'da faqat PDF */
  return rec;
}
function removeDraft(id) {
  const rec = db.get('reports', id); if (!rec) throw bad('Hujjat topilmadi.', 404); if (rec.status !== 'Qoralama') throw bad('Faqat qoralamani o‘chirish mumkin.', 409);
  try { fs.unlinkSync(path.join(dir(), rec.file)); } catch (e) { /* allaqachon yo'q */ }
  db.del('repdoc', id); db.del('reports', id); return rec;
}
/* Istalgan hisobotni (imzolangan ham) o'chirish: fayl, Docs va Drive'dagi PDF (imkon bo'lsa) o'chadi */
async function removeAny(id) {
  const rec = db.get('reports', id); if (!rec) throw bad('Hujjat topilmadi.', 404);
  const warn = [], G = require('./google');
  if (G.ready()) {
    if (rec.gdoc) { try { await G.deleteFile(rec.gdoc.id); } catch (e) { warn.push('Google Docs fayli o‘chmadi'); } }
    if (rec.drive) { const m = /\/d\/([^/]+)/.exec(String(rec.drive.link || rec.drive)); const fid = (rec.drive && rec.drive.id) || (m && m[1]); if (fid) { try { await G.deleteFile(fid); } catch (e) { warn.push('Drive’dagi PDF o‘chmadi'); } } }
  } else if (rec.gdoc || rec.drive) warn.push('Google ulanmagan — Drive’dagi fayllar qolgan bo‘lishi mumkin');
  try { fs.unlinkSync(path.join(dir(), rec.file)); } catch (e) { /* allaqachon yo'q */ }
  db.del('repdoc', id); db.del('reports', id); return { rec, warn };
}
/* ommaviy tekshiruv: QR kod ochadigan sahifa uchun ma'lumot (mijoz ismi va summalar ko'rsatilmaydi) */
function verifyInfo(id, h) {
  const rec = db.get('reports', id); if (!rec || rec.status !== 'Imzolangan' || !rec.signed) return { ok: false };
  let fileOk = false; try { fileOk = sha(fs.readFileSync(path.join(dir(), rec.file))).slice(0, 16) === rec.hash; } catch (e) { /* fayl yo'q */ }
  const d = db.get('repdoc', id), same = rec.signed.src ? true : (d ? contentHash(d) === rec.signed.code : false);
  return { ok: true, id: rec.id, kind: rec.kind, ref: rec.ref, ver: rec.ver, signedBy: rec.signed.by, signedAt: rec.signed.t, code: rec.signed.code.slice(0, 16), match: !h || h === rec.signed.code.slice(0, 16), intact: fileOk && same, drive: rec.drive ? rec.drive.link : '' };
}
/* Hisobot davri uchun yetishmayotgan dollar kurslarini CBU arxividan yuklashga urinadi (server `fxFetch` beradi); bo'lmasa jim o'tadi. Joriy kursni ham yozib qo'yadi. */
async function prepFx(S, st, kind, ref, accId) {
  try {
    const cur = st && st.fx && st.fx.USD; if (cur > 0) fxh.rec(cur);
    if (!module.exports.fxFetch) return;
    const per = periodOf(kind === 'napp' || kind === 'soliq' ? 'napp' : kind, ref), q0 = kind === 'napp' || kind === 'soliq' ? periodOf('napp', quarterBefore(ref, 3)).from : per.from, from = addD(q0, -1), today = dstr(Date.now());
    const days = []; for (let d = dnum(from); d <= dnum(per.to) && d <= dnum(today); d += 1) { const ds = Core.dayStr(d); if (ds === from || ds === per.to || ds.slice(8) === '01' || Core.dayStr(d + 1).slice(8) === '01') days.push(ds); }
    S.tx.filter(t => (!accId || t.acc === accId) && t.status === 'Bajarildi' && t.t >= endMs(from) && t.t <= endMs(per.to)).forEach(t => days.push(dstr(t.t)));
    await fxh.backfill(days, module.exports.fxFetch, 60);
  } catch (e) { /* kurs yuklash ixtiyoriy */ }
}
/* kind: oylik|chorak|yillik (mijoz, accId kerak) yoki napp|soliq (admin) */
async function generate(S, st, kind, ref, accId, opt) {
  opt = opt || {}; await prepFx(S, st, kind, ref, accId); const cfg = conf(st), stamp = dmy(dstr(Date.now())) + ' ' + new Date(Date.now() + TZ).toISOString().slice(11, 16);
  Core.BENCHC.rate = st.benchRate != null ? st.benchRate : 25; Core.BENCHC.pay = st.benchPay || 'none';
  if (kind === 'napp' || kind === 'soliq') {
    if (!opt.force && exists('admin', kind, ref)) return null;
    const per = periodOf(kind, ref), out = kind === 'napp' ? await nappDoc(S, ref, cfg, stamp) : await soliqDoc(S, ref, cfg, stamp);
    return store({ scope: 'admin', kind, ref, accId: '', uid: '', name: '', title: (kind === 'napp' ? 'NAPPga hisobot' : 'Soliq organiga hisob') + ' · ' + per.label }, out.buf, out);
  }
  const acc = S.accounts.filter(a => a.id === accId)[0]; if (!acc) throw new Error('Hisob topilmadi.');
  if (!opt.force && exists('client', kind, ref, accId)) return null;
  const per = periodOf(kind, ref), owner = acc.owner || acc.uid, out = await clientDoc(S, acc, kind, ref, cfg, stamp, owner);
  return store({ scope: 'client', kind, ref, accId, uid: acc.uid, name: owner, title: { oylik: 'Oylik hisobot', chorak: 'Chorak hisoboti', yillik: 'Yillik hisobot va soliq ma’lumotnomasi' }[kind] + ' · ' + per.label }, out.buf, out);
}
/* hisob shu davrda mavjud bo'lganmi (davr oxirigacha tranzaksiya bor) */
const hadActivity = (S, accId, to) => S.tx.some(t => t.acc === accId && t.status === 'Bajarildi' && t.t <= endMs(to));
/* Avtomatik tsikl: o'tgan oy / chorak / yil tugagach bir marta tayyorlaydi (qayta tayyorlamaydi) */
async function auto(S, st, now) {
  const today = dstr(now || Date.now()), made = [], accs = S.accounts.filter(a => !a.archived);
  const pm = prevMonth(today), pq = prevQuarter(today), py = String(+today.slice(0, 4) - 1);
  for (const a of accs) {
    if (!a.uid) continue;
    if (hadActivity(S, a.id, periodOf('oylik', pm).to)) { const r = await generate(S, st, 'oylik', pm, a.id); if (r) made.push(r); }
    if (hadActivity(S, a.id, periodOf('chorak', pq).to)) { const r = await generate(S, st, 'chorak', pq, a.id); if (r) made.push(r); }
    if (hadActivity(S, a.id, periodOf('yillik', py).to)) { const r = await generate(S, st, 'yillik', py, a.id); if (r) made.push(r); }
  }
  if (accs.some(a => hadActivity(S, a.id, periodOf('napp', pq).to))) { for (const k of ['napp', 'soliq']) { const r = await generate(S, st, k, pq, '', {}); if (r) made.push(r); } }
  return made;
}
function listFor(user, accIds) {
  const all = db.all('reports').sort((a, b) => b.t - a.t);
  if (user.role === 'admin') return all;
  if (user.role === 'operator') return all.filter(r => r.scope === 'client' && isFinal(r));
  return all.filter(r => r.scope === 'client' && isFinal(r) && accIds.indexOf(r.accId) >= 0);   /* mijoz faqat imzolangan hisobotni ko'radi */
}
function fileOf(rec) { return path.join(dir(), rec.file); }
module.exports = { gdocStart, gdocPull, gdocDrop, removeAny, endMs, generate, auto, listFor, fileOf, periodOf, prevMonth, prevQuarter, conf, DEF, accountPeriod, viewAt, nf, store, isFinal, saveDraft, sign, removeDraft, verifyInfo, pdf: { newDoc, header, h2, note, table, kv, signLine, finish, nf, dmy } };
