import { PAGES, parseFundPage } from '../../server/sectorValues';
import { parseCandles } from '../../server/priceHistory';
import { dayMoves, dayPeriod, type DayQuotes } from '@/useDayMoves';
import type { Candle } from '@/priceStats';
import { SUBS, subSeries, subTickers } from '@/subSectors';
import { FALLS, SECTOR_FUNDS, SECTORS, USUAL } from '@/sectorFunds';
import { gapLine, gapOnly, sectorCurve, sectorGap, SECTOR_PERIODS, sectorSentence, sectorView, verdictOf } from '@/sectorMoves';
import { timeTicks } from '@/components/sectors/SectorCurve';

// Page « Secteurs » : mouvements, cher ou pas, lecture des pages de fonds. Chiffres inventés.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); } };

const END = Date.UTC(2026, 11, 23);
/** One close a day; `f` gives the close from the number of days before the end. */
const serie = (f: (ago: number) => number, n = 800): Candle[] => Array.from({ length: n + 1 }, (_, i) => { const c = f(n - i); return { date: new Date(END - (n - i) * 864e5).toISOString().slice(0, 10), close: c, high: c, low: c, volume: null }; });
const flat = serie(() => 100);
const m1 = SECTOR_PERIODS[1];
const kink = (before: number, now: number) => serie((ago) => (ago >= 60 ? 100 : ago >= 30 ? 100 + (before * (60 - ago)) / 30 : (100 + before) * (1 + ((now / 100) * (30 - ago)) / 30)));
eq('repart : derrière avant, devant maintenant', sectorGap(kink(-5, 5), flat, m1)?.move, 'entre');
eq('toujours devant', sectorGap(kink(5, 5), flat, m1)?.move, 'tete');
eq('décroche', sectorGap(kink(5, -5), flat, m1)?.move, 'sort');
eq('toujours derrière', sectorGap(kink(-5, -5), flat, m1)?.move, 'retard');
eq('moins de 1 point : pas net', sectorGap(kink(5, 0.9), flat, m1)?.move, 'stable');
eq('écart en points', +sectorGap(kink(-5, 5), flat, m1)!.gap.toFixed(4), 5);
eq('écart d’avant', +sectorGap(kink(-5, 5), flat, m1)!.before.toFixed(4), -5);
// +4 en partant du bon jour, négatif si on part 3 jours plus tôt : pas net.
eq('signe qui s’inverse en décalant : pas net', sectorGap(serie((a) => (a > 31 ? 120 : a >= 30 ? 100 : 104)), flat, m1)?.move, 'stable');
eq('cours trop courts : rien', sectorGap(serie(() => 100, 40), flat, m1), null);
eq('le marché est retiré', +sectorGap(flat, kink(0, 5), m1)!.gap.toFixed(4), -5);

const c = sectorCurve(kink(0, 5), flat, 30);
eq('courbe : part de 0', [c[0].sector, c[0].market], [0, 0]);
eq('courbe : finit à +5 %', +c[c.length - 1].sector.toFixed(4), 5);
const l = gapLine(kink(0, 5), flat, 365);
eq('petite courbe : 40 à 80 points, coupée au milieu', l.values.length >= 40 && l.values.length <= 80 && Math.abs(l.split - l.values.length / 2) <= 1, true);

eq('graduations : jours sur 1 semaine', timeTicks(['2026-12-16', '2026-12-17', '2026-12-22'], 7).map((t) => t.label), ['mer.', 'jeu.', 'mar.']);
eq('graduations : lundis sur 1 mois', timeTicks(['2026-11-23', '2026-12-23'], 30).map((t) => t.label.replace('\u00a0', ' ')), ['23 nov.', '30 nov.', '7 déc.', '14 déc.', '21 déc.']);
eq('graduations : un mois sur deux sur 1 an', timeTicks(['2025-12-23', '2026-12-23'], 365).map((t) => t.label), ['janv.', 'mars', 'mai', 'juil.', 'sept.', 'nov.']);

const [per, book] = USUAL.europe['Santé'];
const vals = (a: number, b: number) => ({ 'Marché': { forward: 10, book: 2, trailing: null }, 'Santé': { forward: 10 * per * a, book: 2 * book * b, trailing: null } });
eq('moins cher : les deux repères bas', verdictOf('europe', 'Santé', vals(0.7, 0.8))?.verdict, 'bas');
eq('plus cher : les deux hauts', verdictOf('europe', 'Santé', vals(1.3, 1.2))?.verdict, 'haut');
eq('un seul s’éloigne : partagés', verdictOf('europe', 'Santé', vals(1.4, 0.7))?.verdict, 'mixte');
eq('proche : comme d’habitude', verdictOf('europe', 'Santé', vals(1.02, 0.97))?.verdict, 'normal');
eq('un chiffre manque : pas d’avis', verdictOf('us', 'Santé', vals(1, 1)), null);

const candles = { ...Object.fromEntries(Object.values(SECTOR_FUNDS.europe.funds).map((t) => [t, flat])), 'ERO.PA': flat, 'STN.PA': kink(-5, 8), 'STK.PA': kink(-5, 6), 'STP.PA': kink(5, -6) };
const view = sectorView('europe', candles, null)!;
eq('phrase', sectorSentence(view, '1M'), 'L’énergie et la technologie repartent. Les matériaux décrochent.');
eq('phrase : rien', sectorSentence(sectorView('europe', { ...candles, 'STN.PA': flat, 'STK.PA': flat, 'STP.PA': flat }, null)!, '1M'), 'Aucun secteur ne repart nettement. Aucun ne décroche nettement.');
eq('fonds manquant signalé', sectorView('europe', { ...candles, 'STW.PA': undefined }, null)!.missing, ['Santé']);
eq('sans le fonds du marché : rien', sectorView('europe', { 'STN.PA': flat }, null), null);
const names = Object.keys(SECTORS).sort().join();
for (const z of ['europe', 'us'] as const) {
  eq(`${z} : les 11 secteurs partout`, [SECTOR_FUNDS[z].funds, USUAL[z]].every((o) => Object.keys(o).sort().join() === names), true);
  eq(`${z} : les 11 et le marché`, [FALLS[z], PAGES[z]].every((o) => Object.keys(o).sort().join() === [...Object.keys(SECTORS), 'Marché'].sort().join()), true);
}

const page = (d: string) => `<style>Price/Book 9.99</style><h2>Fund Characteristics</h2> as of ${d} <table><tr><td>Price/Earnings Ratio FY1</td><td>The weighted harmonic average of the fund&#39;s current share prices in the portfolio.</td><td>12.34</td></tr><tr><td>Price/Book Ratio</td><td>2.10</td></tr></table>`;
eq('page Europe', parseFundPage(page('22 Dec 2026')), { value: { forward: 12.34, book: 2.1, trailing: null }, date: '2026-12-22' });
eq('page États-Unis : date à l’américaine', parseFundPage(page('Dec 2 2026'))?.date, '2026-12-02');
eq('page sans ces chiffres', parseFundPage('<p>Fund Characteristics as of 22 Dec 2026</p>'), null);

// Sous-secteurs : un fonds, ou un panier à poids égal en euros.
const sub = (tickers: string) => ({ name: 'x', tickers: tickers.split(' '), label: 'x' });
const at = (c: Candle[]) => c.map((x) => +x.close.toFixed(4));
const from = (...v: number[]) => serie((ago) => v[v.length - 1 - ago], v.length - 1);
eq('un fonds : ses cours', at(subSeries(sub('A.PA'), { 'A.PA': from(10, 11) })), [10, 11]);
eq('panier : moyenne des variations', at(subSeries(sub('A.PA B.PA'), { 'A.PA': from(10, 11), 'B.PA': from(500, 500) })), [100, 105]);
eq('livres : converties en euros', at(subSeries(sub('A.PA B.L'), { 'A.PA': from(10, 10), 'B.L': from(100, 100), 'EURGBP=X': from(1, 0.8) })), [100, 112.5]);
eq('panier : départ au plus jeune', at(subSeries(sub('A.PA B.PA'), { 'A.PA': from(10, 20, 20), 'B.PA': from(5, 5) })), [100, 100]);
eq('une entreprise sans cours : rien', subSeries(sub('A.PA B.PA'), { 'A.PA': from(10, 11) }), []);
eq('taux absent : rien', subSeries(sub('B.L'), { 'B.L': from(10, 11) }), []);
const young = serie((a) => (a === 0 ? 110 : 100), 500), y1 = SECTOR_PERIODS[4];
eq('fonds jeune : écart sur 1 an sans mouvement', [sectorGap(young, flat, y1), +gapOnly(young, flat, y1)!.toFixed(4)], [null, 10]);
eq('trop jeune : rien', gapOnly(serie(() => 100, 200), flat, y1), null);
for (const z of ['europe', 'us'] as const) {
  eq(`${z} : chaque grand secteur a son détail`, Object.keys(SUBS[z]).sort().join(), names);
  eq(`${z} : aucun ticker en double dans la liste lue`, new Set(subTickers(z)).size, subTickers(z).length);
}

// Secteurs, « Aujourd'hui » : variation de la séance, jamais deux jours différents.
const D = '2026-12-23T16:30:00.000Z';
const quotes: DayQuotes = new Map([...subTickers('europe'), ...Object.values(SECTOR_FUNDS.europe.funds), 'ERO.PA'].map((t) => [t, { changePercent: 1, marketTime: D }]));
quotes.set('EUDF.DE', { changePercent: 4, marketTime: D });
quotes.set('MC.PA', { changePercent: -9, marketTime: D });
quotes.set('EXV1.DE', { changePercent: 8, marketTime: '2026-12-22T16:30:00.000Z' });
const dm = dayMoves('europe', quotes)!, gapsOf = (n: string) => [...dm.subs].filter(([k]) => k.endsWith(`-${n}`)).map(([, g]) => g);
eq('séance : marché et date', [dm.pct, dm.date, dm.big.size], [1, '2026-12-23', 11]);
eq('séance : défense devant, luxe derrière (moyenne du panier)', [gapsOf('Défense'), gapsOf('Luxe')], [[3], [-2]]);
eq('séance : cours d’un autre jour écarté', gapsOf('Banques'), []);
eq('séance : marché non lu', dayMoves('europe', new Map()), null);
eq('séance : mots selon le jour', [dayPeriod('2026-12-23', '2026-12-23').now, dayPeriod('2026-12-23', '2026-12-24').now.replace('\u00a0', ' ')], ['aujourd’hui', 'à la séance du 23 déc.']);

// Yahoo laisse parfois la dernière séance sans clôture alors que son cours est là.
const day = (d: string) => Date.parse(`${d}T08:00:00Z`) / 1000;
const bars = (meta: object, close: (number | null)[]) => parseCandles({ chart: { result: [{ meta: { exchangeTimezoneName: 'Europe/Paris', ...meta }, timestamp: [day('2026-12-21'), day('2026-12-22'), day('2026-12-23')], indicators: { quote: [{ close }] } }] } }).points.map((c) => [c.date, c.close]);
eq('dernière séance sans clôture : cours du jour', bars({ regularMarketPrice: 12, regularMarketTime: day('2026-12-23') }, [10, 11, null]), [['2026-12-21', 10], ['2026-12-22', 11], ['2026-12-23', 12]]);
eq('dernière séance complète : inchangée', bars({ regularMarketPrice: 12, regularMarketTime: day('2026-12-23') }, [10, 11, 11.5]).at(-1), ['2026-12-23', 11.5]);

console.log(`v23 : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
