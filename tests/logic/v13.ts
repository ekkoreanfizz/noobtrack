import { channel, doubles, levels, maCross, recordGap, toWeekly, watchSignals } from '@/chartPatterns';
import type { Candle } from '@/priceStats';

// 1.7.0 : figures chartistes sur des cours fictifs.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown, tol = 0.01) => {
  const pass = typeof want === 'number' && typeof got === 'number' ? Math.abs(got - want) <= tol : JSON.stringify(got) === JSON.stringify(want);
  if (pass) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); }
};
/** Séance par séance (jours ouvrés) à partir du 2024-01-01, cours donnés par f(i). */
const serie = (n: number, f: (i: number) => number): Candle[] => {
  const out: Candle[] = []; const d = new Date('2024-01-01T12:00:00Z');
  while (out.length < n) { if (d.getUTCDay() % 6) { const c = f(out.length); out.push({ date: d.toISOString().slice(0, 10), close: c, high: c, low: c, volume: null }); } d.setUTCDate(d.getUTCDate() + 1); }
  return out;
};
const lin = (K: [number, number][]) => (i: number) => { for (let k = 1; k < K.length; k++) if (i <= K[k][0]) { const [a, va] = K[k - 1], [b, vb] = K[k]; return va + (vb - va) * (i - a) / (b - a); } return K[K.length - 1][1]; };

// Double sommet à 100 (séances 60 et 120), creux à 88, cours final 94 : en formation.
const dt = serie(160, lin([[0, 80], [60, 100], [90, 88], [120, 100.5], [160, 94]]));
const d1 = doubles(dt);
eq('double sommet trouvé', d1.map((d) => d.kind), ['top']);
eq('double sommet : creux', d1[0]?.neck, 88, 0.01);
eq('double sommet : en formation', d1[0]?.confirmed, false);
const dt2 = serie(170, lin([[0, 80], [60, 100], [90, 88], [120, 100.5], [160, 86], [170, 85]]));
eq('double sommet confirmé sous le creux', doubles(dt2)[0]?.confirmed, true);
const dt3 = serie(160, lin([[0, 80], [60, 100], [90, 88], [120, 100.5], [160, 110]]));
eq('double sommet annulé au-dessus', doubles(dt3).filter((d) => d.kind === 'top').length, 0);
// Double creux symétrique.
const db = serie(160, lin([[0, 120], [60, 100], [90, 112], [120, 99.5], [160, 106]]));
eq('double creux trouvé', doubles(db).map((d) => d.kind), ['bottom']);

// Résistance à 100 et support à 88 dans la même série.
// Une zone fait l’épaisseur d’une bougie ordinaire : il faut donc des bougies avec des mèches.
const lv = levels(dt.map((p) => ({ ...p, high: p.close * 1.005, low: p.close * 0.995 })));
eq('résistance', lv.find((l) => l.kind === 'resistance')?.price, 100.25, 0.01);
eq('résistance : 2 contacts', lv.find((l) => l.kind === 'resistance')?.touches, 2);

// Canal : +20 % par an régulier ; bruit nul → r² = 1.
const up = serie(504, (i) => 50 * Math.pow(1.2, i / 252) * (1 + 0.02 * Math.sin(i / 9)));
const ch = channel(up);
eq('canal haussier', ch?.up, true);
eq('canal : pente ≈ +20 %/an', Math.round(ch?.slopePct ?? 0), 20, 1.5);
eq('pas de canal sur une série plate', channel(serie(300, (i) => 50 + Math.sin(i / 5))), null);

// Croisement 50/200 : baisse longue puis hausse.
const cr = serie(400, lin([[0, 100], [220, 60], [400, 120]]));
const c = maCross(cr);
eq('croisement à la hausse', c?.kind, 'hausse');
eq('plus haut historique', recordGap(cr)?.pct, 0, 0.001);
eq('écart au record', Math.round(recordGap(dt)?.pct ?? 0), -6);

// Semaines : 5 séances → 1 point.
eq('semaines', toWeekly(serie(50, () => 1)).length, 10);

// Pastille : RSI survendu après une chute brutale.
const crash = serie(120, lin([[0, 100], [100, 110], [120, 80]]));
eq('pastille RSI survendu', watchSignals(crash).some((s) => s.includes('survendu')), true);
eq('rien de spécial sur une hausse calme', watchSignals(serie(120, (i) => 100 + Math.sin(i / 2))).filter((s) => s.includes('RSI')).length, 0);

console.log(`v13 : ${ok} OK, ${ko} KO`);
