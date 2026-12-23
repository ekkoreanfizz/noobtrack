import { compression, consolidation, cupHandle, flag, headShoulders, triangle } from '@/chartShapes';
import { divergence, gaps, pullBack } from '@/chartSignals';
import { levels } from '@/chartPatterns';
import { buildFigures } from '../../src/components/analysis/chartFigures.ts';
import type { Candle } from '@/priceStats';

// 1.7.2 : triangles, ETE, tasse avec anse, drapeaux, consolidation, compression, divergence, pull-back, gaps (cours fictifs).
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown, tol = 0.01) => {
  const pass = typeof want === 'number' && typeof got === 'number' ? Math.abs(got - want) <= tol : JSON.stringify(got) === JSON.stringify(want);
  if (pass) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); }
};
const serie = (n: number, f: (i: number) => number, spread = 0): Candle[] => {
  const out: Candle[] = []; const d = new Date('2024-01-01T12:00:00Z');
  while (out.length < n) { if (d.getUTCDay() % 6) { const c = f(out.length); out.push({ date: d.toISOString().slice(0, 10), close: c, high: c * (1 + spread), low: c * (1 - spread), volume: null }); } d.setUTCDate(d.getUTCDate() + 1); }
  return out;
};
const lin = (K: [number, number][]) => (i: number) => { for (let k = 1; k < K.length; k++) if (i <= K[k][0]) { const [a, va] = K[k - 1], [b, vb] = K[k]; return va + (vb - va) * (i - a) / (b - a); } return K[K.length - 1][1]; };

const tri = serie(176, lin([[0, 80], [110, 95], [120, 100], [130, 84], [140, 97], [150, 87], [160, 94], [170, 90], [175, 92]]));
eq('triangle symétrique', triangle(tri)?.kind, 'symétrique');
eq('triangle : encore dedans', triangle(tri)?.out, null);
const asc = serie(176, lin([[0, 80], [110, 95], [120, 100], [130, 84], [140, 100.2], [150, 88], [160, 99.9], [170, 92], [175, 96]]));
eq('triangle ascendant', triangle(asc)?.kind, 'ascendant');
const wedge = serie(176, lin([[0, 60], [110, 75], [120, 80], [130, 70], [140, 84], [150, 78], [160, 87], [170, 84], [175, 86]]));
eq('biseau montant', triangle(wedge)?.kind, 'biseau montant');
eq('pas de triangle sur une tendance régulière', triangle(serie(176, (i) => 50 + i * 0.2)), null);

const ete = serie(160, lin([[0, 80], [60, 100], [80, 90], [100, 110], [120, 91], [140, 100.5], [159, 95]]));
const h = headShoulders(ete);
eq('ETE trouvée', h.map((x) => x.inverse), [false]);
eq('ETE : ligne de cou', h[0]?.neck, 90, 0.01);
eq('ETE en formation', h[0]?.confirmed, false);
const ete2 = serie(170, lin([[0, 80], [60, 100], [80, 90], [100, 110], [120, 91], [140, 100.5], [165, 87], [169, 86]]));
eq('ETE confirmée sous la ligne de cou', headShoulders(ete2).find((x) => !x.inverse)?.confirmed, true);
const inv = serie(160, lin([[0, 120], [60, 100], [80, 110], [100, 90], [120, 109], [140, 99.5], [159, 105]]));
eq('ETE inversée trouvée', headShoulders(inv).map((x) => x.inverse), [true]);

const cupF = (i: number) => (i <= 40 ? 70 + 30 * i / 40 : i <= 160 ? 100 - 25 * Math.sin(Math.PI * (i - 40) / 120) : lin([[160, 100], [172, 94], [180, 97]])(i));
const cup = cupHandle(serie(181, cupF));
eq('tasse avec anse trouvée', cup && !cup.inverse, true);
eq('tasse : bord vers 100', cup?.rim ?? 0, 99, 1.5);
eq('tasse : pas encore sortie', cup?.out, false);
eq('pas de tasse sur une baisse', cupHandle(serie(181, (i) => 100 - i * 0.2)), null);

const fl = flag(serie(100, lin([[0, 50], [70, 50], [78, 56], [85, 54.5], [90, 55.5], [95, 54.8], [99, 55.2]])));
eq('drapeau haussier', fl?.up, true);
eq('pas de drapeau sans mât', flag(serie(100, (i) => 50 + (i % 2) * 0.3)), null);

const zz = (i: number) => (i < 60 ? 80 + i / 3 : 99 + 4 * Math.abs(((i % 10) / 5) - 1));
const r1 = consolidation(serie(120, zz));
eq('consolidation : haut de bande', r1?.hi, 103);
eq('consolidation : bande de 6 % au plus', (r1!.hi / r1!.lo - 1) <= 0.062, true);
eq('consolidation : longueur', (r1?.sessions ?? 0) >= 55, true);
eq('consolidation : dedans', r1?.out, null);
eq('consolidation : sortie par le haut', consolidation(serie(122, (i) => (i >= 120 ? 108 : zz(i))))?.out, 'haut');
eq('pas de consolidation en tendance', consolidation(serie(120, (i) => 50 + i)), null);

const osc = (late: number) => serie(300, (i) => 100 * Math.exp((i % 2 ? 1 : -1) * (i >= 280 ? late : 0.02) / 2));
eq('compression trouvée', (compression(osc(0.005))?.ratio ?? 1) < 0.4, true);
eq('pas de compression', compression(osc(0.02)), null);

const dv = divergence(serie(200, lin([[0, 60], [150, 100], [165, 95], [185, 101], [199, 99]])));
eq('divergence baissière', dv?.bearish, true);
eq('divergence : RSI plus bas', dv ? dv.rsi2 < dv.rsi1 - 3 : false, true);

const pbS = serie(150, lin([[0, 85], [40, 100], [60, 90], [80, 100.3], [100, 92], [125, 99], [130, 105.5], [140, 101.5], [149, 101]]));
const pb = pullBack(pbS, levels(pbS));
eq('pull-back par le haut', pb?.up, true);
eq('pull-back : niveau (haut de la zone = le plus haut contact)', pb?.level ?? 0, 100.3, 0.05);

const gp = gaps(serie(260, (i) => (i < 200 ? 100 : 105 + (i % 3)), 0.005));
eq('un gap haussier non comblé', gp.map((g) => g.up), [true]);
eq('gap comblé = oublié', gaps(serie(260, (i) => (i < 200 ? 100 : i < 230 ? 105 : Math.max(99, 105 - (i - 230) * 0.4)), 0.005)).length, 0);

const figs = buildFigures(ete, ete, ' €').map((f) => f.id);
eq('fiche : ETE dans les figures', figs.includes('ete'), true);

console.log(`${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
