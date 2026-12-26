import { closeAccount, closedGain, closingValue, isOpen, reopenAccount, reopenShort } from '@/closeAccount';
import { defaultYearState } from '@/defaults';
import { dividendLines } from '@/dividendsAuto';
import { computePositions, portfolioTotals } from '@/positions';
import { runDueSchedules } from '@/dcaRun';
import { savedInYear } from '@/wealth';
import { accountMoves } from '@/budgetPlan';
import type { AppState, BrokerOrder } from '@/types';

/** « Fermer ce compte » and « Rouvrir ». Invented figures. */
let ok = 0, ko = 0;
const eq = (name: string, got: unknown, want: unknown) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) ok++; else { ko++; console.log(`KO ${name} : ${a} au lieu de ${b}`); } };
const r2 = (v: number) => Math.round(v * 100) / 100;
const order = (o: Partial<BrokerOrder>) => ({ id: `${o.envelopeId}${o.ticker}`, date: '2026-03-02', side: 'buy', name: o.ticker, qty: 1, price: 0, envelopeId: 'pea', fees: 0, ttf: 0, ...o }) as BrokerOrder;
const start = (): AppState => ({
  ...defaultYearState(2026),
  savingsAccounts: [{ id: 'la', name: 'Livret A', rate: 1.7, ceiling: 22950, balance: 14000, isPreset: true }, { id: 'ld', name: 'LDDS', rate: 1.7, ceiling: 12000, balance: 3000, isPreset: true }], savingsDeposits: [],
  brokerEnvelopes: [{ id: 'pea', name: 'PEA', kind: 'PEA', cash: 500.55 }, { id: 'cto', name: 'CTO', kind: 'CTO', cash: 200 }, { id: 'usd', name: 'Dollars', kind: 'CTO', cash: 110, currency: 'USD', fxRate: 1.1 }],
  brokerOrders: [order({ ticker: 'AAA', qty: 100, price: 80 }), order({ ticker: 'BBB', qty: 3.5, price: 100, fees: 2 }), order({ ticker: 'CCC', qty: 10, price: 20, priceCcy: 22, currency: 'USD', fxRate: 1.1, envelopeId: 'usd' })],
  holdings: [['AAA', 'pea', 100], ['BBB', 'pea', 90], ['CCC', 'usd', 30]].map(([t, e, price]) => ({ id: t, name: t, ticker: t, sectors: [], type: 'Action', qty: 0, pru: 0, price, dividend: 0, envelopeId: e })) as unknown as AppState['holdings'],
  dividends: [{ id: 'dv', date: '2026-05-04', envelopeId: 'pea', ticker: 'AAA', name: 'AAA', amount: 40 }],
  dcaSchedules: [{ id: 'on', envelopeId: 'pea', amount: 100, frequency: 'monthly', dayOfMonth: 1, active: true, lastRun: '2026-12-01' }, { id: 'off', envelopeId: 'pea', amount: 50, frequency: 'monthly', dayOfMonth: 1, active: false, lastRun: null }],
});
const wealth = (s: AppState) => r2(portfolioTotals(s).totalValue + s.savingsAccounts.reduce((t, a) => t + a.balance, 0));

const s = start(), pea = s.brokerEnvelopes[0];
eq('valeur du compte', closingValue(s, pea), { lines: 10315, cash: 500.55, total: 10815.55 });
eq('prix corrigé', closingValue(s, pea, { AAA: 99 }).total, 10715.55);
const done = closeAccount(s, 'pea', { received: 10500, parts: [{ to: 'savings:la', amount: 8950 }, { to: 'savings:ld', amount: 1000 }, { to: 'broker:cto', amount: 550 }] }, '2026-12-25');
const shut = done.brokerEnvelopes[0];
eq('compte vidé et fermé', [shut.cash, isOpen(shut), computePositions(done).filter((p) => p.envelopeId === 'pea').length], [0, false, 0]);
eq('livrets et CTO crédités', [done.savingsAccounts.map((a) => a.balance), done.brokerEnvelopes[1].cash, done.savingsDeposits.length], [[22950, 4000], 750, 2]);
eq('le patrimoine ne perd que l’impôt et les frais', r2(wealth(s) - wealth(done)), 315.55);
eq('gain : ventes + dividende − impôt et frais', r2(closedGain(done, shut)), r2(2000 - 37 + 40 - 315.55));
eq('argent déplacé : pas d’épargne nouvelle', [r2(savedInYear(done, 2026).total), accountMoves(done, '2026-12')], [r2(savedInYear(s, 2026).total - 315.55), { put: 10500, out: 10815.55 }]);
eq('versements programmés arrêtés', [done.dcaSchedules.map((d) => d.active), runDueSchedules(done, new Date('2027-02-02T12:00:00')) === done], [[false, false], true]);
eq('plus de dividendes cherchés', dividendLines(done).map((l) => l.envelopeId), ['usd']);
eq('fermé deux fois : rien', closeAccount(done, 'pea', { received: 1, parts: [] }) === done, true);
eq('rouvert : tout revient', JSON.stringify(reopenAccount(done, 'pea')), JSON.stringify({ ...s, brokerOrders: reopenAccount(done, 'pea').brokerOrders }));
eq('rouvert : mêmes ordres', reopenAccount(done, 'pea').brokerOrders.map((o) => o.id).sort(), s.brokerOrders.map((o) => o.id).sort());
eq('réouverture possible', reopenShort(done, 'pea'), null);
eq('argent reparti du livret', reopenShort({ ...done, savingsAccounts: done.savingsAccounts.map((a) => ({ ...a, balance: 500 })) }, 'pea'), 'Livret A');

const out = closeAccount(s, 'pea', { received: 10500, parts: [{ to: 'courant', amount: 10500 }] }, '2026-12-25');
eq('compte courant : sort du patrimoine', [r2(wealth(s) - wealth(out)), out.savingsDeposits.length], [10815.55, 0]);
const usd = closeAccount(s, 'usd', { received: 400, parts: [{ to: 'savings:la', amount: 400 }] }, '2026-12-25');
eq('compte en dollars', [closingValue(s, s.brokerEnvelopes[2]).total, usd.brokerEnvelopes[2].cash, r2(wealth(s) - wealth(usd)), r2(closedGain(usd, usd.brokerEnvelopes[2]))], [400, 0, 0, 100]);
const toUsd = closeAccount(s, 'pea', { received: 1000, parts: [{ to: 'broker:usd', amount: 1000 }] }, '2026-12-25');
eq('vers un compte en dollars', [toUsd.brokerEnvelopes[2].cash, reopenAccount(toUsd, 'pea').brokerEnvelopes[2].cash], [1210, 110]);
const none = closeAccount({ ...s, brokerEnvelopes: [{ ...pea, id: 'vide', cash: 0 }] }, 'vide', { received: 0, parts: [] });
eq('compte vide', [isOpen(none.brokerEnvelopes[0]), none.brokerOrders.length], [false, 3]);
console.log(`fermer un compte : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
