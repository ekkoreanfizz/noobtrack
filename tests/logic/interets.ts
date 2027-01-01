import { earningBalance, interestOfYear, interestYearToNote, notedInterest, rateSteps } from '@/livretInterest';
import { embeddedRates } from '@/rates';
import type { SavingsAccount, SavingsDeposit } from '@/types';

const ok = (name: string, cond: boolean) => { console.log(cond ? 'OK' : 'KO', name); if (!cond) process.exitCode = 1; };
const acc = (balance: number, presetKey = 'livretA', ceiling = 22950) => ({ id: 'a', name: 'L', balance, rate: 1.7, ceiling, isPreset: true, presetKey }) as SavingsAccount;
const mv = (date: string, amount: number, x: Partial<SavingsDeposit> = {}): SavingsDeposit => ({ id: date + amount, accountId: 'a', date, amount, ...x });
const of = (a: SavingsAccount, d: SavingsDeposit[] = [], inc = false) => interestOfYear(a, d, 2026, inc, rateSteps(a.presetKey!, embeddedRates));

// 2026: 2 fortnights at 1,7 %, 12 at 1,5 %, 10 at 1,7 %: 1,6 % over the year. LEP: 2 at 2,7 %, 22 at 2,5 %.
ok('intérêts 2026 : Livret A 10 000 € toute l’année = 160 €', of(acc(10000))?.amount === 160);
ok('intérêts 2026 : LEP 10 000 € toute l’année = 251,67 €', of(acc(10000, 'lep', 10000))?.amount === 251.67);
ok('au-dessus du plafond : tout le solde rapporte', of(acc(23500))?.amount === 376 && earningBalance(acc(23500), 23500) === 23500 && earningBalance(acc(23500, ''), 23500) === 22950);
ok('5 000 € versés le 20 mars = 60,42 € (exemple de Selectra)', of(acc(5000), [mv('2026-03-20', 5000)])?.amount === 60.42);
ok('versement le 15 : compte du 16', of(acc(2400), [mv('2026-12-15', 2400)])?.amount === 1.7);
ok('versement le 16 : compte du 1er suivant, rien en décembre', of(acc(2400), [mv('2026-12-16', 2400)])?.amount === 0);
ok('retrait le 15 : la quinzaine est perdue', of(acc(0), [mv('2026-01-15', -2400)])?.amount === 0);
ok('retrait le 16 : la première quinzaine reste', of(acc(0), [mv('2026-01-16', -2400)])?.amount === 1.7);
ok('mouvement de 2027 : pas dans 2026', of(acc(10500), [mv('2027-01-02', 500)])?.amount === 160);
ok('intérêts de 2025 notés en janvier : dans le solde dès le 1er janvier', of(acc(10000), [mv('2026-01-08', 200, { interest: true })])?.amount === 160);
ok('déjà dans le solde : 10 160 € donnent 160 €', of(acc(10160), [], true)?.amount === 160 && of(acc(10160), [], true)?.start === 10000);
ok('mouvement manquant : pas de calcul', of(acc(100), [mv('2026-03-01', 500)]) === null);
ok('CEL, autre livret, année sans taux connu : pas de calcul', interestOfYear(acc(100, 'cel'), [], 2026) === null && interestOfYear(acc(100, ''), [], 2026) === null && interestOfYear(acc(100), [], 2025) === null);
ok('déjà notés : 31 décembre ou janvier', !!notedInterest('a', [mv('2026-12-31', 9, { interest: true })], 2026) && !!notedInterest('a', [mv('2027-01-04', 9, { interest: true })], 2026) && !notedInterest('a', [mv('2026-01-04', 9, { interest: true })], 2026));
ok('carte de janvier à mars', interestYearToNote('2027-01-01') === 2026 && interestYearToNote('2027-03-31') === 2026 && interestYearToNote('2027-04-01') === null);
