// Commodities: the months Yahoo leaves out are made from the days, the days from the hours.
import { daysOf, fillMonths, isFuture, monthsOf } from '../../server/futuresHistory';

let ok = 0, ko = 0;
const eq = (n: string, a: unknown, b: unknown) => { if (JSON.stringify(a) === JSON.stringify(b)) { ok++; console.log('OK ', n); } else { ko++; console.log('KO ', n, JSON.stringify(a), JSON.stringify(b)); } };
const c = (date: string, open: number, high: number, low: number, close: number, volume: number | null = 10) => ({ date, open, high, low, close, volume });
const days = [c('2026-10-30', 5, 7, 4, 6), c('2026-11-02', 6, 9, 5, 8), c('2026-11-30', 8, 8, 2, 3), c('2026-12-01', 3, 4, 3, 4, null)];

eq('mois : premier cours, plus haut, plus bas, dernier cours, volume', monthsOf(days)[1], c('2026-11-01', 6, 9, 2, 3, 20));
eq('aucun mois oublié', monthsOf(days).map((m) => m.date), ['2026-10-01', '2026-11-01', '2026-12-01']);
eq('volume inconnu : reste inconnu', monthsOf(days)[2].volume, null);
eq('jours faits avec les heures', daysOf([c('2026-12-01T09:00', 1, 3, 1, 2), c('2026-12-01T10:00', 2, 5, 2, 4), c('2026-12-02T09:00', 4, 4, 4, 4)]), [c('2026-12-01', 1, 5, 1, 4, 20), c('2026-12-02', 4, 4, 4, 4)]);
const old = [c('2026-09-01', 1, 1, 1, 1), c('2026-10-01', 9, 9, 9, 9), c('2026-12-29', 9, 9, 9, 9)];
eq('trou comblé, mois sûrs repris, premier mois peut-être coupé laissé, un seul mois en cours', fillMonths(old, monthsOf(days)).map((m) => [m.date, m.close]), [['2026-09-01', 1], ['2026-10-01', 9], ['2026-11-01', 3], ['2026-12-01', 4]]);
eq('seulement les matières premières', ['BZ=F', '^FCHI', 'BTC-EUR'].map(isFuture), [true, false, false]);
console.log(`\n${ok} OK, ${ko} KO`); if (ko) process.exit(1);
