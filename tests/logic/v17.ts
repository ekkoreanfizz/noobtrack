import { bounces, maSupports, toMonthly } from '@/maSupports';
import type { Candle } from '@/priceStats';

// 1.8.2 : supports historiques sur une moyenne (cours fictifs).
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); } };
const serie = (n: number, f: (i: number) => number): Candle[] => { const out: Candle[] = []; const d = new Date('2016-01-04T12:00:00Z');
  while (out.length < n) { if (d.getUTCDay() % 6) { const c = f(out.length); out.push({ date: d.toISOString().slice(0, 10), close: c, high: c, low: c, volume: null }); } d.setUTCDate(d.getUTCDate() + 1); } return out; };
// Hausse de fond, avec tous les ~14 mois une baisse qui revient sur la tendance puis repart.
const f = (i: number) => { const t = 50 * Math.exp(0.0006 * i); const ph = (i % 300) / 300; return t * (ph < 0.8 ? 1.25 + 0.1 * Math.sin(ph * 12) : 1.25 - Math.sin((ph - 0.8) / 0.2 * Math.PI) * 0.1); };
const daily = serie(2520, f);
eq('mois : un point par mois', toMonthly(daily).length, 116);
const all = maSupports(daily);
console.log(all.map((a) => `${a.id} ${a.bounces}/${a.breaks} ${a.gapPct.toFixed(1)}`).join(' | '));
eq('la MM200 jours sert de support', all.some((a) => a.id === 'mm200d'), true);
eq('rebonds comptés ≥ 3', all.every((a) => a.bounces >= 3), true);
eq('baisse régulière : aucun support', maSupports(serie(2520, (i) => 200 * Math.exp(-0.0005 * i) * (1 + 0.05 * Math.sin(i / 40)))), []);
const m = serie(120, (i) => 100 + i);
eq('pas de rebond sans retour sur la moyenne', bounces(m, 20, 0.08, 6), null);
// Tout l'historique en bougies mensuelles : le plus bas du mois vient toucher la MM50 mensuelle 3 fois, chaque fois suivi d'une forte hausse.
const mo: Candle[] = [];
for (let i = 0; i < 300; i++) { const t = 10 * Math.exp(0.02 * i), ph = i % 70; const k = ph < 55 ? 1.6 : 1.6 - 0.6 * Math.sin((ph - 55) / 15 * Math.PI); const c = t * k;
  mo.push({ date: `${2000 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}-01`, close: c, high: c * 1.05, low: c * 0.9, volume: null }); }
const mm = maSupports(daily, mo).find((a) => a.id === 'mm50m');
console.log('MM50 mensuelle :', mm?.bounces, mm?.dates.join(' '));
eq('MM50 mensuelle sur tout l’historique', (mm?.bounces ?? 0) >= 3, true);
console.log(`v17 : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
