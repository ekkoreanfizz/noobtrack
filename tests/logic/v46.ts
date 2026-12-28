import { parseReport } from '../../server/companyFacts';
import { debtOf, netDebtOf } from '../../src/company';

// The debt lines of real annual reports 2025 (millions of euros), each company naming them its own way.
let ok = 0, ko = 0;
const eq = (name: string, a: unknown, b: unknown) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { ko++; console.log(`KO ${name} : ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };
const read = (lines: Record<string, number>) => parseReport({ facts: Object.fromEntries([['Revenue', 1, '2025-01-01T00:00:00/2026-01-01T00:00:00'], ...Object.entries(lines).map(([c, v]) => [c, v, '2026-01-01T00:00:00'])]
  .map(([c, value, period], i) => [`f${i}`, { value, dimensions: { concept: `ifrs-full:${c}`, entity: 'x', period, unit: 'iso4217:EUR' } }])) }).years[0];

const saintGobain = read({ LongtermBorrowings: 12243, CurrentPortionOfLongtermBorrowings: 2091, ShorttermBorrowings: 590, NoncurrentLeaseLiabilities: 2495, CurrentLeaseLiabilities: 669, CashAndCashEquivalents: 7582 });
eq('Saint-Gobain : part à moins d’un an des emprunts longs comptée', [saintGobain.debtShort, netDebtOf(saintGobain)], [2681, 10506]);
const schneider = read({ LongtermBorrowings: 15021, OtherCurrentFinancialLiabilities: 2859, CashAndCashEquivalents: 4634 });
eq('Schneider : 13 246, chiffre du rapport', netDebtOf(schneider), 13246);
const vinci = read({ NoncurrentPortionOfNoncurrentBondsIssued: 24787, NoncurrentPortionOfOtherNoncurrentBorrowings: 5185, ShorttermBorrowings: 6740, NoncurrentLeaseLiabilities: 2112, CurrentLeaseLiabilities: 737, CashAndCashEquivalents: 17254 });
eq('Vinci : obligations et autres emprunts additionnés', [vinci.debtLong, netDebtOf(vinci)], [29972, 22307]);
// A single line for the whole: its parts are not added again.
eq('total publié : rien compté deux fois', debtOf(read({ LongtermBorrowings: 100, NoncurrentPortionOfNoncurrentBondsIssued: 80, CurrentBorrowingsAndCurrentPortionOfNoncurrentBorrowings: 30, CurrentPortionOfLongtermBorrowings: 20, ShorttermBorrowings: 10, OtherCurrentFinancialLiabilities: 5 })), 130);
eq('nom large ignoré si la dette courte est connue', read({ ShorttermBorrowings: 10, OtherCurrentFinancialLiabilities: 5 }).debtShort, 10);
eq('dette longue inconnue : rien plutôt que « sans dette »', netDebtOf(read({ ShorttermBorrowings: 10, CashAndCashEquivalents: 50 })), undefined);
console.log(`v46 : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
