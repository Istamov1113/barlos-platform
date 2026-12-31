'use strict';
/* Dollar kursi tarixi (kunlik). Hisobotlar o'tgan sanalar uchun shu kursdan foydalanadi (avval hamma sana uchun joriy kurs olinardi).
   Manbalar: kundalik yozib borish (joriy kurs o'zgarganda), CBU arxivi (cbu.uz), admin qo'lda kiritganda. Saqlash: "hc" to'plami, id = FX:USD. */
const db = require('./db');
const hist = require('./hist');
const ID = 'FX:USD', DAYS = 86400, NEAR = 10 * DAYS;
const key = day => Math.floor(Date.parse(day + 'T00:00:00Z') / 1000);           /* hist.dayKey bilan bir xil: Toshkent kuni boshi emas, UTC kun belgisi */
const dayOf = t => new Date(t * 1000).toISOString().slice(0, 10);
const doc = () => db.get('hc', ID) || { id: ID, c: [] };
function list() { return doc().c.map(x => ({ date: dayOf(x.t), rate: x.c, src: x.s || '' })); }
/* kursni saqlash (sana bo'yicha almashtiradi) */
function set(day, rate, src) {
  rate = +rate; if (!(rate > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return false;
  const d = doc(), t = key(day), i = d.c.findIndex(x => x.t === t), c = { t, o: rate, h: rate, l: rate, c: rate, v: 0, s: src || 'qo‘lda' };
  if (i >= 0) { if (d.c[i].c === rate && d.c[i].s === c.s) return true; d.c[i] = c; } else { d.c.push(c); d.c.sort((a, b) => a.t - b.t); }
  d.upd = Date.now(); db.put('hc', d, true); return true;
}
/* bugungi kunni yozib borish: kun ichida o'zgarsa — oxirgisi qoladi */
function rec(rate, ms) { const day = new Date((ms || Date.now()) + 5 * 3600e3).toISOString().slice(0, 10); return set(day, rate, 'avto'); }
/* `day` uchun kurs: {rate, exact} — exact: 10 kun ichida saqlangan kurs bor; aks holda eng yaqin oldingi, bo'lmasa eng yaqin keyingi; umuman yo'q — null */
function at(day) {
  const c = doc().c; if (!c.length) return null; const t = key(day); let best = null, nxt = null;
  for (let i = 0; i < c.length; i++) { if (c[i].t <= t) best = c[i]; else { nxt = c[i]; break; } }
  if (best && t - best.t <= NEAR) return { rate: best.c, exact: true, on: dayOf(best.t) };
  const o = best || nxt; return o ? { rate: o.c, exact: false, on: dayOf(o.t) } : null;
}
/* CBU arxividan berilgan kunlar uchun yetishmayotgan kurslarni yuklash (xato bo'lsa jim o'tadi). fetch(day) → son */
async function backfill(days, fetch, max) {
  const need = [...new Set(days)].filter(d => { const a = at(d); return !a || !a.exact || a.on !== d && (key(d) - key(a.on)) > 3 * DAYS; }).sort().slice(0, max || 60); let got = 0, fail = 0;
  for (let i = 0; i < need.length; i += 5) await Promise.all(need.slice(i, i + 5).map(async d => { try { const r = await fetch(d); if (r > 0) { set(d, r, 'CBU'); got++; } else fail++; } catch (e) { fail++; } }));
  return { need: need.length, got, fail };
}
module.exports = { ID, list, set, rec, at, backfill, key, dayOf };
