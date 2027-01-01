import { computeBilan } from '@/bilan';
import { accountEmptied, deleteAccount, deleteLivret, deletePlan } from '@/closedAccounts';
import { realMonth } from '@/budgetReal';
import { defaultYearState } from '@/defaults';
import { recordDailySnapshots, type NetWorthSnapshot } from '@/localSnapshots';
import { investGain, investReturn, settled } from '@/netWorthPeriod';
import { savedInYear } from '@/wealth';
import { yearLines, yearStory } from '@/yearStory';
import type { AppState, BrokerOrder, Snapshot } from '@/types';

/** Real-life sequences: an account emptied into another, deleted, the last one closed, a property typed in. Invented figures. */
let ok = 0, ko = 0;
const eq = (name: string, got: unknown, want: unknown) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) ok++; else { ko++; console.log(`KO ${name} : ${a} au lieu de ${b}`); } };
const round = (v: number | null | undefined) => (v === null || v === undefined ? v : Math.round(v));

const Real = Date, g = globalThis as unknown as Record<string, unknown>, before = { d: g.Date, l: g.localStorage, w: g.window, c: g.CustomEvent };
let now = '';
class Fake extends Real { constructor(...a: unknown[]) { super(...((a.length ? a : [now]) as [string])); } static now() { return new Real(now).getTime(); } }
const mem = new Map<string, string>();
g.Date = Fake; g.window = { dispatchEvent: () => true }; g.CustomEvent = class {};
g.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, key: () => null, length: 0 };

const order = (o: Partial<BrokerOrder>) => ({ id: `${o.date}${o.ticker}${o.side}`, side: 'buy', name: o.ticker, qty: 1, price: 0, envelopeId: 'pea', fees: 0, ttf: 0, ...o }) as BrokerOrder;
const start = (): AppState => ({
  ...defaultYearState(2026),
  savingsAccounts: [{ id: 'la', name: 'Livret A', rate: 1.7, ceiling: 22950, balance: 9000, isPreset: true }, { id: 'ld', name: 'LDDS', rate: 1.7, ceiling: 12000, balance: 3000, isPreset: true }], savingsDeposits: [],
  brokerEnvelopes: [{ id: 'pea', name: 'PEA', kind: 'PEA', cash: 500 }, { id: 'cto', name: 'CTO', kind: 'CTO', cash: 200 }],
  brokerOrders: [order({ date: '2026-09-01', ticker: 'AAA', qty: 100, price: 80, initial: true }), order({ date: '2026-09-01', ticker: 'BBB', qty: 20, price: 100, envelopeId: 'cto', initial: true })],
  holdings: [['AAA', 'pea', 100], ['BBB', 'cto', 103]].map(([t, e, price]) => ({ id: t, name: t, ticker: t, sectors: [], type: 'Action', qty: 0, pru: 0, price, dividend: 0, envelopeId: e })) as unknown as AppState['holdings'],
  realEstateAssets: [], loans: [], valuables: [], employeePlans: [], incomeSources: [{ id: 'i', name: 'Salaire', amount: 2500 }], budgetExpenses: [],
  budgetSavings: [{ id: 'b', name: 'Livret A', amount: 200, target: 'savings:la' }],
  realOps: [{ id: 'r', date: '2026-12-02', label: 'Salaire', raw: '', amount: 2500, category: 'Revenu', key: 'r' }, { id: 's', date: '2026-12-03', label: 'Courses', raw: '', amount: -600, category: 'Course', key: 's' }],
});
type Act = (s: AppState, d: string) => AppState;
const close = (price: number): Act => (s, d) => {
  const cash = 500 + 100 * price;
  return { ...s, brokerEnvelopes: s.brokerEnvelopes.map((e) => (e.id === 'pea' ? { ...e, cash: 0 } : e)), brokerOrders: [...s.brokerOrders, order({ date: d, ticker: 'AAA', side: 'sell', qty: 100, price }), order({ date: d, ticker: 'DEPOT', name: 'Retrait', side: 'sell', price: cash })] };
};
const pay = (id: string, amount: number): Act => (s, d) => ({ ...s, savingsAccounts: s.savingsAccounts.map((a) => (a.id === id ? { ...a, balance: a.balance + amount } : a)), savingsDeposits: [...s.savingsDeposits, { id: `${d}${id}${amount}`, date: d, accountId: id, amount }] });
function play(from: string, acts: Record<string, Act[]>, s = start()) {
  mem.clear();
  for (let t = Real.parse(`${from}T12:00:00Z`); t <= Real.parse('2026-12-25T12:00:00Z'); t += 864e5) {
    const d = new Real(t).toISOString().slice(0, 10); now = `${d}T12:00:00`;
    for (const a of acts[d] ?? []) s = a(s, d);
    recordDailySnapshots(s);
  }
  const rows = <T,>(k: string) => JSON.parse(mem.get(k) ?? '[]') as T[];
  return { s, nw: rows<NetWorthSnapshot>('networth-snapshots-v1'), pf: rows<Snapshot>('portfolio-snapshots-v1') };
}
const december = (x: ReturnType<typeof play>) => computeBilan(x.s, x.nw, 2026, 11, new Date(), x.pf);
const part = (x: ReturnType<typeof play>, label: RegExp) => round(december(x).parts.find((p) => label.test(p.label))?.value ?? 0);

const DAY = '2026-12-10', moved = play('2026-10-01', { [DAY]: [close(100), pay('la', 10500)] });
eq('PEA vers livret : rien de mis de côté', [round(december(moved).saved), december(moved).savingRate], [0, 0]);
eq('PEA vers livret : budget du mois', [realMonth(moved.s, 2026, 11, new Date())?.saved, realMonth(moved.s, 2026, 11, new Date())?.left], [0, 1900]);
const both = play('2026-10-01', { [DAY]: [close(100), pay('la', 10500)], '2026-12-15': [pay('la', 300)] });
eq('… et 300 € vraiment versés', [round(december(both).saved), realMonth(both.s, 2026, 11, new Date())?.saved], [300, 300]);
const aside = play('2026-10-01', { [DAY]: [pay('ld', 5000), pay('la', 200), (s, d) => ({ ...s, brokerOrders: [...s.brokerOrders, order({ date: d, ticker: 'DEPOT', name: 'Retrait', side: 'sell', price: 5000 })] })] });
eq('retrait parti sur un livret non relié : le versement relié reste compté', realMonth(aside.s, 2026, 11, new Date())?.saved, 200);

const gone = play('2026-10-01', { [DAY]: [close(100), pay('la', 10500)], '2026-12-12': [(s) => { eq('compte vidé', s.brokerEnvelopes.map((e) => accountEmptied(s, e)), [true, false]); return deleteAccount(s, 'pea'); }] });
eq('compte vidé puis supprimé', [round(december(gone).saved), savedInYear(gone.s, 2026).total, part(gone, /Saisies/), round(investGain(gone.s, gone.pf, '2026-10-01', '2026-12-25'))], [0, 0, 0, 0]);
const swap = play('2026-10-01', { [DAY]: [pay('la', -9000), pay('ld', 9000)], '2026-12-12': [(s) => deleteLivret(s, 'la')] });
eq('livret viré puis supprimé', [round(december(swap).saved), savedInYear(swap.s, 2026).total, part(swap, /Saisies/)], [0, 0, 0]);
eq('livret supprimé avec son argent : ses mouvements partent', deleteLivret(pay('la', 100)(start(), DAY), 'la').savingsDeposits.length, 0);
eq('compte supprimé avec ses lignes : ses ordres partent', deleteAccount(start(), 'pea').brokerOrders.length, 1);

const last = play('2026-10-01', { [DAY]: [close(97), pay('la', 10200)] }, deleteAccount(start(), 'cto'));
eq('dernier compte vidé : la perte du jour est dans les marchés', [part(last, /marchés/), part(last, /Saisies/), last.pf.at(-1)?.value, last.pf.at(-1)?.date], [-300, 0, 0, '2026-12-10']);
const dropped = play('2026-10-01', { [DAY]: [(s) => deleteAccount(s, 'cto')] });
eq('compte supprimé sans vendre : pas une baisse des marchés', part(dropped, /marchés/), 0);

const home = { id: 'h', name: 'Garage', kind: 'Autre', estimatedValue: 60000, purchasePrice: 0, purchaseDate: null, monthlyRent: 0, monthlyCharges: 0, loanInitialCapital: 0, loanRate: 0, loanDurationMonths: 0, loanMonthlyPayment: 0, loanMonthlyInsurance: 0, remainingCredit: 0 } as AppState['realEstateAssets'][number];
const typed = play('2026-12-02', { [DAY]: [(s) => ({ ...s, realEstateAssets: [home] })] });
eq('bien ajouté le 1er mois : pas une hausse', round(computeBilan(typed.s, settled(typed.nw, typed.pf).all, 2026, 11, new Date(), typed.pf).change), 0);

const loan = { ...home, name: 'Appartement', estimatedValue: 200000, loanInitialCapital: 150000, loanRate: 1.5, loanDurationMonths: 240, loanMonthlyPayment: 723.82, remainingCredit: 120000, loanStart: '2022-05' };
const paced = play('2026-10-01', {}, { ...start(), realEstateAssets: [loan] });
eq('même rythme : les mois suivis seulement', yearStory(paced.s, paced.nw, paced.pf, 2026, new Date()).pace, 6900);

const pee = play('2026-10-01', { [DAY]: [(s, d) => ({ ...s, employeePlans: [{ ...s.employeePlans![0], balance: 0 }], employeeMoves: [{ id: 'm', date: d, planId: 'pee', kind: 'retrait', amount: -4000 }] }), pay('la', 4000)], '2026-12-15': [pay('la', 300)] }, { ...start(), employeePlans: [{ id: 'pee', name: 'PEE', kind: 'PEE', balance: 4000 }] });
eq('épargne salariale vers livret, et 300 € vraiment versés', [round(december(pee).saved), savedInYear(pee.s, 2026).total, realMonth(pee.s, 2026, 11, new Date())?.saved], [300, 300, 300]);
eq('épargne salariale vidée puis supprimée : même total', savedInYear(deletePlan(pee.s, 'pee'), 2026).total, 300);
const sold = play('2026-10-01', { [DAY]: [(s) => ({ ...s, realEstateAssets: [] }), pay('la', 13000), pay('la', 300), (s) => ({ ...s, savingsDeposits: s.savingsDeposits.map((x) => (x.amount === 13000 ? { ...x, owned: true } : x)) })] }, { ...start(), realEstateAssets: [home] });
eq('bien vendu, argent marqué « déjà à toi »', [round(december(sold).saved), savedInYear(sold.s, 2026).total, realMonth(sold.s, 2026, 11, new Date())?.saved, part(sold, /Versements/)], [300, 300, 300, 13300]);
const invested = { ...start(), brokerOrders: [order({ date: DAY, ticker: 'DEPOT', name: 'Apport', price: 5000, owned: true }), order({ date: DAY, ticker: 'DEPOT', name: 'Apport', price: 100 })] };
eq('… sur un compte d’investissement', savedInYear(invested, 2026).total, 100);

// The accounts typed in over the first days, then money paid in: the % is over the money that was there, and the typing is no gain.
const price = (v: number): Act => (s) => ({ ...s, holdings: s.holdings.map((h) => (h.id === 'AAA' ? { ...h, price: v } : h)) });
const small = { ...start(), savingsAccounts: start().savingsAccounts.map((a) => ({ ...a, balance: 100 })), brokerEnvelopes: [{ id: 'pea', name: 'PEA', kind: 'PEA', cash: 1000 }], brokerOrders: [] } as AppState;
const filled = play('2026-12-02', {
  '2026-12-08': [(s) => ({ ...s, savingsAccounts: s.savingsAccounts.map((a) => ({ ...a, balance: 6000 })), brokerOrders: [order({ date: '2026-12-08', ticker: 'AAA', qty: 190, price: 100, initial: true })] })],
  '2026-12-15': [price(99)],
}, small);
const inv = investReturn(filled.s, filled.pf, '2026-12-02', '2026-12-25');
eq('performance : sur l’argent placé ce jour-là, pas celui du premier jour', [round(inv?.gain), Math.round((inv?.pct ?? 0) * 100) / 100], [-190, -0.95]);
const after = computeBilan(filled.s, settled(filled.nw, filled.pf).days, 2026, 11, new Date(), filled.pf);
eq('comptes remplis les premiers jours : pas une hausse du mois', [after.partialFrom, round(after.change), after.parts.some((p) => p.typed)], ['2026-12-08', -190, false]);
const late = play('2026-10-01', { '2026-12-20': [(s, d) => ({ ...s, brokerEnvelopes: s.brokerEnvelopes.map((e) => (e.id === 'pea' ? { ...e, cash: 50500 } : e)), brokerOrders: [...s.brokerOrders, order({ date: d, ticker: 'DEPOT', name: 'Apport', price: 50000 })] })], '2026-12-10': [price(110)] });
eq('un gros versement en fin de période ne change pas la performance', Math.round((investReturn(late.s, late.pf, '2026-11-30', '2026-12-25')?.pct ?? 0) * 100) / 100, 7.84);
eq('plus de retraits que de versements : dit « Retraits »', december(play('2026-10-01', { [DAY]: [pay('la', -700), pay('ld', 200)] })).parts.find((p) => /comptes$/.test(p.label)), { label: 'Retraits de tes comptes', value: -500 });
const pts = [['2026-11-30', 100], ['2026-12-18', 92], ['2026-12-24', 50]].map(([date, close]) => ({ date, open: close, high: close, low: close, close, volume: 1 })) as never;
const sell = (qty: number) => yearLines({ brokerOrders: [order({ date: '2026-09-01', ticker: 'AAA', qty: 10, price: 80, initial: true }), order({ date: '2026-12-18', ticker: 'AAA', side: 'sell', qty, price: 92 })] }, { AAA: pts }, '2026-12-01', '2026-12-25').map((l) => [round(l.pct), l.sold, l.held]);
eq('ligne vendue : arrêtée au prix de vente, et dite vendue', [sell(10), sell(5)], [[[-8, '2026-12-18', false]], [[-29, '2026-12-18', true]]]);

Object.assign(g, { Date: before.d, localStorage: before.l, window: before.w, CustomEvent: before.c });
console.log(`essais de la vraie vie : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
