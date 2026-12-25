import { paidInYear, paidPerMonth, savingsCurve, savingsFrom } from '@/components/savings/savingsHistory';
import type { SavingsAccount, SavingsDeposit } from '@/types';

const ok = (name: string, cond: boolean) => console.log(cond ? 'OK' : 'KO', name);
const today = '2026-12-25';
const accounts = [{ id: 'a', name: 'Livret A', balance: 5300, rate: 1.7, ceiling: 22950 }] as SavingsAccount[];
const move = (id: string, date: string, amount: number, x: Partial<SavingsDeposit> = {}): SavingsDeposit => ({ id, accountId: 'a', date, amount, ...x });
const moves = [move('1', '2026-02-25', 2000, { inBalance: true }), move('2', '2026-06-10', 3500), move('3', '2026-08-01', -500), move('4', '2026-12-20', 300, { interest: true })];

const from = savingsFrom('all', today, moves);
const curve = savingsCurve(accounts, moves, from, today);
const change = curve[curve.length - 1].value - curve[0].value;
ok('évolution « Tout » : part de la veille du premier mouvement', from === '2026-02-24' && curve[0].value === 0);
ok('évolution = versé dans l’année + intérêts, premier versement compris', change === paidInYear(moves, 2026) + 300);
ok('moyenne par mois : retraits déduits, sans intérêts, depuis le premier mouvement', Math.round(paidPerMonth(moves, from, today) ?? 0) === 502);
ok('moyenne sur 6 mois : toute la période, même sans versement au début', Math.round(paidPerMonth(moves, savingsFrom('6m', today, moves), today) ?? 0) === -83);
ok('moyenne : rien avec moins de 2 mois ou sans mouvement', paidPerMonth([move('5', '2026-12-01', 900)], savingsFrom('1y', today, []), today) === null && paidPerMonth([], from, today) === null);
