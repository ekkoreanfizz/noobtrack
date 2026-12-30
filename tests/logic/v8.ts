import { dueDates, runDueSchedules } from '@/dcaRun';
import { shouldRefresh } from '@/useAutoQuotes';
import { isoLocal } from '@/format';
import { computeBilan } from '@/bilan';
import { linkSaving, getMonthData } from '@/budgetPlan';
import { defaultYearState } from '@/defaults';
import type { AppState, DcaSchedule } from '@/types';

// Améliorations de l'existant : versements programmés rattrapés, cours actualisés tout seuls, dates locales.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown, tol = 0.01) => {
  const pass = typeof want === 'number' && typeof got === 'number' ? Math.abs(got - want) <= tol : JSON.stringify(got) === JSON.stringify(want);
  if (pass) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); }
};
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

// Dates à l'heure locale (pas celle de Londres).
eq('date locale à 0h30', isoLocal(at(2027, 1, 1, 0, 30)), '2027-01-01');

// Versements mensuels : mois sautés rattrapés, chacun à sa date ; jour 31 → dernier jour du mois.
const monthly = (lastRun: string | null, dayOfMonth = 5) => ({ frequency: 'monthly' as const, dayOfMonth, lastRun });
eq('mensuel : 2 mois sautés', dueDates(monthly('2026-10-05'), at(2026, 12, 16)), ['2026-11-05', '2026-12-05']);
eq('mensuel : déjà fait ce mois', dueDates(monthly('2026-12-05'), at(2026, 12, 16)), []);
eq('mensuel : jour pas encore arrivé', dueDates(monthly('2026-11-05', 20), at(2026, 12, 16)), []);
eq('mensuel : passage d’année', dueDates(monthly('2026-12-05'), at(2027, 1, 6)), ['2027-01-05']);
eq('mensuel : le 31 en février', dueDates(monthly('2027-01-31', 31), at(2027, 3, 1)), ['2027-02-28']);
eq('mensuel : jamais lancé, seulement ce mois', dueDates(monthly(null), at(2026, 12, 16)), ['2026-12-05']);
eq('mensuel : ancien lastRun = jour d’ouverture', dueDates(monthly('2026-10-20'), at(2026, 12, 16)), ['2026-11-05', '2026-12-05']);
// Hebdo : toutes les semaines manquées.
const weekly = (lastRun: string | null) => ({ frequency: 'weekly' as const, dayOfMonth: 1, lastRun });
eq('hebdo : 2 semaines sautées', dueDates(weekly('2026-12-01'), at(2026, 12, 16)), ['2026-12-08', '2026-12-15']);
eq('hebdo : jamais lancé', dueDates(weekly(null), at(2026, 12, 16)), ['2026-12-16']);
eq('rattrapage plafonné à 24', dueDates(monthly('2020-01-05'), at(2026, 12, 16)).length, 24);

// runDueSchedules : liquidités et ordres datés du jour prévu.
const base = defaultYearState(2026) as AppState;
const sched: DcaSchedule = { id: 'd', envelopeId: 'e', amount: 100, frequency: 'monthly', dayOfMonth: 5, active: true, lastRun: '2026-10-05' } as DcaSchedule;
const st: AppState = { ...base, brokerEnvelopes: [{ id: 'e', name: 'PEA', kind: 'PEA', cash: 0 }], brokerOrders: [], dcaSchedules: [sched] };
const after = runDueSchedules(st, at(2026, 12, 16));
eq('versements : 2 ordres', after.brokerOrders.map((o) => o.date), ['2026-12-05', '2026-11-05']);
eq('versements : liquidités +200', after.brokerEnvelopes[0].cash, 200);
eq('versements : lastRun = dernier jour prévu', after.dcaSchedules[0].lastRun, '2026-12-05');
eq('versements : rien de plus le lendemain', runDueSchedules(after, at(2026, 12, 17)) === after, true);
// Le bilan de novembre compte bien le versement de novembre.
const nov = computeBilan(after, [{ date: '2026-10-31', total: 0, savings: 0, investments: 0, employeeSavings: 0, realEstate: 0 }, { date: '2026-11-30', total: 100, savings: 0, investments: 100, employeeSavings: 0, realEstate: 0 }], 2026, 10, at(2026, 12, 16));
eq('bilan de novembre : versement de novembre', nov.deposits, 100);

// Cours actualisés tout seuls.
const mn = 60_000;
const wed = (h: number, m = 0) => at(2026, 12, 16, h, m);
eq('ouverture : relu si vieux de 10 min', shouldRefresh(wed(8), wed(8).getTime() - 10 * mn, false, true), true);
eq('ouverture : pas relu si lu il y a 2 min', shouldRefresh(wed(8), wed(8).getTime() - 2 * mn, false, true), false);
eq('séance : relu après 30 min', shouldRefresh(wed(11), wed(10, 30).getTime(), false, false), true);
eq('séance : pas relu après 20 min', shouldRefresh(wed(11), wed(10, 40).getTime(), false, false), false);
eq('séance : relu après 20 min si réglé sur 15', shouldRefresh(wed(11), wed(10, 40).getTime(), false, false, 15), true);
eq('à l’ouverture seulement : rien en séance', shouldRefresh(wed(11), wed(9).getTime(), true, false, 0), false);
eq('à l’ouverture seulement : rien après la clôture', shouldRefresh(wed(17, 45), wed(9).getTime(), true, false, 0), false);
eq('à l’ouverture seulement : lu à l’ouverture', shouldRefresh(wed(11), wed(9).getTime(), true, true, 0), true);
eq('séance : pas relu après 5 min', shouldRefresh(wed(11), wed(10, 55).getTime(), false, false), false);
eq('après la clôture de Paris : une lecture', shouldRefresh(wed(17, 45), wed(17, 25).getTime(), false, false), true);
eq('après la clôture : pas deux fois', shouldRefresh(wed(18, 30), wed(17, 41).getTime(), false, false), false);
eq('soir sans dollars : rien', shouldRefresh(wed(21), wed(17, 41).getTime(), false, false), false);
eq('soir avec dollars : relu pendant New York', shouldRefresh(wed(21), wed(20, 30).getTime(), true, false), true);
eq('après la clôture de New York : une lecture', shouldRefresh(wed(22, 15), wed(21, 55).getTime(), true, false), true);
eq('week-end : rien (hors ouverture)', shouldRefresh(at(2026, 12, 19, 11), at(2026, 12, 18, 18).getTime(), true, false), false);
eq('nuit : rien', shouldRefresh(wed(3), wed(2).getTime() - 600 * mn, false, false), false);

// Budget : relier une épargne à un compte vaut pour tous les mois, sans créer de mois à part.
const bs: AppState = { ...base, budgetSavings: [{ id: 's1', name: 'PEA', amount: 300 }], budgetMonths: { 11: { incomeSources: [], budgetExpenses: [], budgetSavings: [{ id: 's1', name: 'PEA', amount: 250 }] } } };
const linked = linkSaving(bs, 's1', 'broker:e', 'PEA');
eq('lien : budget type', linked.budgetSavings[0].target, 'broker:e');
eq('lien : mois à part (décembre)', linked.budgetMonths[11]!.budgetSavings[0].target, 'broker:e');
eq('lien : montant de décembre gardé', linked.budgetMonths[11]!.budgetSavings[0].amount, 250);
eq('lien : janvier suit toujours le budget type', linked.budgetMonths[0], undefined);
eq('lien : janvier relié aussi', getMonthData(linked, 0).budgetSavings[0].target, 'broker:e');

console.log(`v8 : ${ok} OK, ${ko} KO`);
if (ko) process.exitCode = 1;
