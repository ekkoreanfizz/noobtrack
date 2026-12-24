import type { AppState, BrokerOrder } from '@/types';
import type { Candle } from '@/priceStats';
import { defaultYearState } from '@/defaults';
import { fillDays, missingDays } from '../../server/priceHistory';
import { proofOf, SHARES } from '@/titleChart/backtest';
import { positionOf, splitOf, type Mark } from '@/valuation';
import { computeTodos, perGain } from '@/todos';
import { sectorVerdict } from '@/useSectorRead';
import { placeOf } from '@/components/analysis/PriceNow';
import { yearLines } from '@/yearStory';
import { approachOf } from '@/approach';
import { dayFr } from '@/chartDates';

/** 1.9.22 : des signes et des chiffres qui ne disent que ce qu'ils savent. Données fictives. */
let ok = 0, ko = 0;
const eq = (name: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.log('KO', name, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); } };
const c = (date: string, close: number): Candle => ({ date, open: close, high: close + 1, low: close - 1, close, volume: 1 });
const nb = (s: string | undefined | null) => s?.replace(/\u00a0/g, ' ');

// Séances oubliées par Yahoo : refaites avec les heures, jamais inventées.
const daily = [c('2026-12-16', 10), c('2026-12-17', 11), c('2026-12-22', 13), c('2026-12-23', 14)];
eq('jours de semaine manquants', missingDays(daily), ['2026-12-18', '2026-12-21']);
const hours = [c('2026-12-17T09:00', 99), c('2026-12-18T09:00', 11.5), c('2026-12-18T17:00', 12), c('2026-12-22T09:00', 99)];
const full = fillDays(daily, hours);
eq('le 18 est refait, le 21 reste absent, les autres jours ne changent pas', full.map((x) => [x.date, x.close]), [['2026-12-16', 10], ['2026-12-17', 11], ['2026-12-18', 12], ['2026-12-22', 13], ['2026-12-23', 14]]);
eq('plus haut et plus bas du jour refait', [full[2].high, full[2].low], [13, 10.5]);
eq('Noël et le 1er janvier ne manquent pas', missingDays([c('2026-12-24', 1), c('2026-12-28', 1), c('2026-12-29', 1), c('2026-12-30', 1), c('2026-12-31', 1), c('2027-01-04', 1)]), []);

// Ce que vaut un signe.
eq('un signe jamais testé n’a pas de chiffre', proofOf('Signe inconnu'), null);
eq('mieux que le hasard seulement si c’est prouvé', Object.entries(SHARES).every(([n, s]) => proofOf(n)!.good === s[4] >= 2), true);
eq('phrase', proofOf('Double creux')?.text, 'juste 55 fois sur 100, contre 52 un jour quelconque. Pas de vraie différence.');

// Prix : le mot suit les repères.
const mark = (price: number, rank: number) => ({ key: 'x', name: 'x', price, rank, on: true }) as unknown as Mark;
eq('un peu sous, car la majorité dit prix normal', positionOf(75, [mark(80, 20), mark(90, 50), mark(100, 60)]).word, 'Un peu sous son prix habituel');
eq('plutôt bon marché, car la majorité le dit', positionOf(75, [mark(80, 20), mark(90, 10), mark(100, 60)]).word, 'Plutôt bon marché');
eq('détail', splitOf([mark(80, 20), mark(90, 50), mark(100, 60)]), '1 repère la dit pas chère, 2 la disent à un prix normal');

// PER : une alerte seulement si l'impôt baisse.
const st = (income: number, more = {}): AppState => ({ ...defaultYearState(2026), taxProfile: { income }, ...more }) as AppState;
eq('sans revenu : rien à dire', perGain(st(0), 2026), null);
eq('revenu sous le seuil d’impôt : aucun gain', perGain(st(12000), 2026)?.save, 0);
const g = perGain(st(50000), 2026)!;
eq('tranche à 30 % : 1 000 € font environ 300 € de moins', [g.pay, Math.round(g.save)], [1000, 300]);
const todos = (s: AppState) => computeTodos(s, { ratesToReview: 0, today: new Date(2026, 11, 24) } as never).filter((t) => t.id === 'per').map((t) => t.kind);
eq('alerte seulement si utile', [todos(st(50000)), todos(st(12000)), todos(st(0))], [['warn'], [], []]);

// Secteur : une information neutre.
const v = sectorVerdict('Industrie', 'europe', { gap: 1.24, before: 0, move: 'ahead' } as never);
eq('secteur : jamais vert ni rouge', [v.tone, v.word, nb(v.why)], ['info', 'Devant le marché', 'Industrie en Europe : +1,2 points sur 1 mois']);

// Cours et moyennes.
const line = (f: (i: number) => number) => Array.from({ length: 260 }, (_, i) => c(new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), f(i)));
eq('au-dessus de tout', placeOf(line((i) => 100 + i)), 'Au-dessus de ses moyennes de 20, 50 et 200 jours.');
eq('sous tout', placeOf(line((i) => 400 - i)), 'Sous ses moyennes de 20, 50 et 200 jours.');
eq('mélangé', placeOf(line((i) => (i < 250 ? 100 + i : 260))), 'Au-dessus de sa moyenne de 200 jours, sous celles de 20 et 50 jours.');

// 1.9.23 : la couleur dit le mouvement des 5 dernières séances, « Position » ce dont le cours est proche.
const near = (f: (i: number) => number) => { const a = approachOf(line(f))!; return [a.way, a.near.map(nb)]; }, wave = (i: number) => 90 + 10 * Math.sin(i / 12);
eq('monte, au plus haut', near((i) => 100 + i), ['up', ['à son plus haut depuis un an']]);
eq('baisse, au plus bas', near((i) => 400 - i), ['down', ['à son plus bas depuis un an']]);
eq('moins de 1 % : ni vert ni rouge', near(() => 100)[0], 'flat');
eq('descend vers un support', near((i) => (i < 250 ? wave(i) : 85 - (i - 250) * 0.4))[0], 'down');
eq('trop peu de cours : rien', approachOf(line(() => 100).slice(0, 40)), null);

// Même calcul par ligne partout, achats compris.
const o = (date: string, qty: number, price: number) => ({ id: date, date, side: 'buy', ticker: 'AAA', name: 'Alpha', envelopeId: 'e', qty, price, fees: 0 }) as unknown as BrokerOrder;
eq('une ligne achetée en cours de route part de son achat', yearLines({ brokerOrders: [o('2026-06-01', 10, 100)] }, { AAA: [c('2026-02-27', 50), c('2026-06-01', 100), c('2026-12-23', 110)] }, '2026-02-27', '2026-12-24').map((l) => [Math.round(l.pct * 10) / 10, l.since]), [[10, '2026-06-01']]);
eq('date en toutes lettres', [nb(dayFr('2026-10-01')), nb(dayFr('2026-02-27'))], ['1er octobre', '27 février']);

console.log(`1.9.22 : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
