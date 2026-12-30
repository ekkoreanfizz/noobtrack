import { loansOf, toCome } from '../../src/loans';
import type { AppState, ConsumerLoan } from '../../src/types';

// Page « Crédits », a single loan: what is left to pay in interest and insurance. Made-up figures.
let ok = 0, ko = 0;
const t = (name: string, good: boolean, seen?: unknown) => { if (good) ok++; else { ko++; console.log(`KO ${name} ${JSON.stringify(seen)}`); } };
const today = new Date(2026, 11, 30);
const view = (x: Partial<ConsumerLoan>) => loansOf({ realEstateAssets: [], loans: [{ id: 'a', name: 'Prêt', kind: 'Auto', loanInitialCapital: 0, loanDurationMonths: 0, loanRate: 0, loanMonthlyPayment: 0, remainingCredit: 0, ...x } as ConsumerLoan] } as unknown as AppState, today).running[0];

// Without the start of the loan: counted from what is due today, up to the month shown as the end.
const bare = view({ remainingCredit: 1200, loanMonthlyPayment: 100, loanMonthlyInsurance: 5, loanRate: 0 }), a = toCome(bare, today);
t('sans intérêts : 12 mensualités, assurance comprise', a?.interest === 0 && a.insurance === 60 && a.next.principal === 100 && bare.end === '2027-12', [a, bare?.end]);
// 9 200 € at 4,9 % and 245 € a month: 40 full payments then a small one.
const auto = view({ remainingCredit: 9200, loanMonthlyPayment: 245, loanRate: 4.9 }), b = toCome(auto, today);
let due = 9200, sum = 0; while (due > 0.005) { const i = (due * 4.9) / 1200; sum += i; due -= Math.min(due, 245 - i); }
t('intérêts encore à payer', !!b && Math.abs(b.interest - sum) < 1 && Math.abs(b.next.interest - 37.57) < 0.01, [b, sum]);
t('mensualité trop faible : rien de dit', toCome(view({ remainingCredit: 100000, loanMonthlyPayment: 100, loanRate: 5 }), today) === null);
// Payment too low for the length typed: the end is the real one, not the length + 2 years.
const low = view({ loanStart: '2020-01', loanInitialCapital: 100000, loanDurationMonths: 120, loanMonthlyPayment: 500, loanRate: 0 });
t('durée trop courte : vraie fin', low.due > 0 && low.end === '2036-09' , [low.due, low.end]);

console.log(`${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
