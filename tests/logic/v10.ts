import { computeBilan } from '@/bilan';
import { loanSchedule, currentRemaining } from '@/realEstate';
import { gainThisMonth } from '@/netWorthPeriod';
import { dayGain } from '@/dayGain';
import { sameNameTarget, loanExpenses } from '@/budgetPlan';
import { periodWords, PERIODS } from '@/sectorRotation';
import { pickPeers, type PeerInfo } from '../../server/peers';
import { sma200w } from '@/priceStats';
import { migrate160, arrange } from '@/components/DashboardLayout';
import { defaultYearState } from '@/defaults';
import type { AppState, RealEstateAsset, BrokerOrder } from '@/types';

// 1.6.0 : bilan, crédit, gain du mois, gain du jour, budget, concurrents, vue d'ensemble. Données fictives.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown, tol = 0.01) => {
  const pass = typeof want === 'number' && typeof got === 'number' ? Math.abs(got - want) <= tol : JSON.stringify(got) === JSON.stringify(want);
  if (pass) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); }
};
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);
const snap = (date: string, total: number, investments = total) => ({ date, total, savings: 0, investments, employeeSavings: 0, realEstate: 0 });
const base = defaultYearState(2026) as AppState;

// Bilan : le premier jour d'historique ne montre plus « +588 versés / −588 marchés ».
const dep: BrokerOrder = { id: 'o', envelopeId: 'e', ticker: 'DEPOT', name: 'Dépôt', side: 'buy', qty: 1, price: 588, fees: 0, ttf: 0, date: '2026-12-17' } as BrokerOrder;
const st: AppState = { ...base, brokerEnvelopes: [{ id: 'e', name: 'PEA', kind: 'PEA', cash: 588 }], brokerOrders: [dep] } as AppState;
const first = computeBilan(st, [snap('2026-12-17', 588)], 2026, 11, at(2026, 12, 17));
eq('bilan : un seul jour → pas de bilan', first.change, null);
eq('bilan : un seul jour → date du premier relevé', first.partialFrom, '2026-12-17');
const second = computeBilan(st, [snap('2026-12-17', 588), snap('2026-12-18', 600)], 2026, 11, at(2026, 12, 18));
eq('bilan : 2 jours → écart', second.change, 12);
eq('bilan : versement du premier jour pas recompté', second.deposits, 0);
eq('bilan : marchés = l’écart', second.markets, 12);

// Bilan : le crédit immobilier compte dans les dépenses prévues.
const flat: RealEstateAsset = { id: 'rp', name: 'Appartement', kind: 'Résidence principale', estimatedValue: 264000, purchasePrice: 230000, purchaseDate: '2022-05-01', monthlyRent: 0, monthlyCharges: 120, loanInitialCapital: 200000, loanRate: 1.5, loanDurationMonths: 300, loanMonthlyPayment: 799.87, loanMonthlyInsurance: 30, remainingCredit: 168713, creditCheckpoint: { date: '2026-12-01', value: 168713 } } as RealEstateAsset;
const withLoan = { ...st, realEstateAssets: [flat] } as AppState;
eq('crédit dans le budget', loanExpenses(withLoan).map((e) => e.amount), [829.87]);
eq('bilan : crédit dans les dépenses prévues', computeBilan(withLoan, [snap('2026-11-30', 500), snap('2026-12-17', 588)], 2026, 11, at(2026, 12, 17)).spentPlanned, 829.87);

// Crédit : le tableau finit le mois corrigé sur la valeur corrigée (fin 2026 = restant dû d'aujourd'hui).
const sched = loanSchedule(flat)!;
eq('tableau : décembre 2026 = valeur corrigée', sched.find((r) => r.month === '2026-12')?.remaining, 168713);
eq('restant dû aujourd’hui', currentRemaining(flat, at(2026, 12, 17)), 168713);
eq('tableau : janvier 2027 plus bas', (sched.find((r) => r.month === '2027-01')?.remaining ?? 1e9) < 168713, true);
eq('tableau : pas de mois en double', new Set(sched.map((r) => r.month)).size, sched.length);

// Gain du mois hors argent ajouté.
const pf = [{ date: '2026-11-30', value: 1000, cost: 1000 }, { date: '2026-12-10', value: 2100, cost: 2000 }, { date: '2026-12-17', value: 2150, cost: 2000 }];
eq('gain du mois : versement de 1 000 € pas compté', gainThisMonth({ brokerOrders: [], dividends: [] }, pf, at(2026, 12, 17)), { gain: 150, since: '2026-12-01' });
eq('gain du mois : historique commencé ce mois-ci', gainThisMonth({ brokerOrders: [], dividends: [] }, pf.slice(1), at(2026, 12, 17)), { gain: 50, since: '2026-12-10' });
eq('gain du mois : un seul jour → rien', gainThisMonth({ brokerOrders: [], dividends: [] }, pf.slice(2), at(2026, 12, 17)), null);

// Gain du jour.
const daily = new Map([['e|A', { pct: 10, time: null, symbol: null }], ['f|B', { pct: -5, time: null, symbol: null }]]);
const pos = [{ ticker: 'A', envelopeId: 'e', value: 110 }, { ticker: 'B', envelopeId: 'f', value: 95 }, { ticker: 'C', envelopeId: 'e', value: 50 }];
eq('gain du jour : total', dayGain(pos, daily)?.eur, 5);
eq('gain du jour : %', dayGain(pos, daily)?.pct, 2.5);
eq('gain du jour : par compte (€)', dayGain(pos, daily, 'e')?.eur, 10);
eq('gain du jour : par compte (lignes)', dayGain(pos, daily, 'e')?.count, 1);
eq('gain du jour : rien de lu', dayGain(pos, new Map()), null);

// Épargne prévue reliée au compte du même nom.
const targets = [{ id: 'broker:1', label: 'PEA' }, { id: 'savings:2', label: 'Livret A' }, { id: 'savings:3', label: 'LDDS' }, { id: 'savings:4', label: 'ldds' }];
eq('même nom : PEA', sameNameTarget('pea', targets)?.id, 'broker:1');
eq('même nom : accents et tirets', sameNameTarget(' livret-a ', targets)?.id, 'savings:2');
eq('même nom : deux comptes → aucun', sameNameTarget('LDDS', targets), null);
eq('même nom : rien', sameNameTarget('Voyage', targets), null);

// « Aujourd'hui » dans Où va l'argent.
eq('périodes : Aujourd’hui en premier', PERIODS[0].days, 1);
eq('séance du jour', periodWords(1, '2026-12-17', at(2026, 12, 17)), 'Aujourd’hui');
eq('marché fermé : séance de vendredi', periodWords(1, '2026-12-18', at(2026, 12, 20)), 'Lors de la séance de vendredi');
eq('1 mois inchangé', periodWords(30, '2026-12-17', at(2026, 12, 17)), 'Sur un mois');

// Concurrents : même industrie, puis même secteur ; actions seulement.
const info = (symbol: string, sector: string, industry: string, type = 'EQUITY'): PeerInfo => ({ symbol, name: symbol, type, sector, industry });
const tte = info('TTE.PA', 'Energy', 'Oil & Gas Integrated');
const cands = [info('AI.PA', 'Basic Materials', 'Specialty Chemicals'), info('SHEL', 'Energy', 'Oil & Gas Integrated'), info('FANG', 'Energy', 'Oil & Gas E&P'), info('EQNR', 'Energy', 'Oil & Gas Integrated'), info('XLE', 'Energy', 'Oil & Gas Integrated', 'ETF'), null, info('TTE.PA', 'Energy', 'Oil & Gas Integrated')];
eq('concurrents : industrie puis secteur', pickPeers(tte, cands).map((p) => `${p.ticker}:${p.same}`), ['SHEL:industry', 'EQNR:industry', 'FANG:sector']);

// Vue d'ensemble : une disposition gardée d'avant 1.6.0.
const old = migrate160({ order: ['todo', 'recap', 'rotation', 'lectures', 'allocation', 'evolution'], hidden: ['lectures', 'projection'] });
eq('disposition : cartes du marché retirées', old, { order: ['todo', 'allocation'], hidden: ['projection'] });
eq('disposition : Évolution remonte sous le marché', arrange(['marche', 'evolution', 'todo', 'allocation', 'projection'], old.order), ['marche', 'evolution', 'todo', 'allocation', 'projection']);

// Moyenne mobile 200 semaines : 5 séances par semaine, cours = numéro de la semaine.
const days: { date: string; close: number; high: number; low: number; volume: null }[] = [];
for (let w = 0; w < 210; w++) for (let d = 0; d < 5; d++) {
  const t = new Date(Date.UTC(2022, 0, 3) + (w * 7 + d) * 864e5).toISOString().slice(0, 10);
  days.push({ date: t, close: w + 1 + (d === 4 ? 0 : 0.5), high: 0, low: 0, volume: null });
}
const mm = sma200w(days);
eq('MM200 s : rien avant 200 semaines', mm[199 * 5 - 1], null);
eq('MM200 s : 200e semaine (vendredi) = moyenne de 1 à 200', mm[200 * 5 - 1], 100.5);
eq('MM200 s : dernière semaine = moyenne de 11 à 210', mm[mm.length - 1], 110.5);
eq('MM200 s : semaine en cours avec son dernier cours (lundi)', mm[200 * 5], (100.5 * 200 - 1 + 201.5) / 200);

console.log(`v10 : ${ok} OK, ${ko} KO`);
if (ko) process.exitCode = 1;
