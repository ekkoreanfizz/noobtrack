import { paramsForIncomeOf, embeddedRates, taxParamsFrom } from '@/rates';
import { perAdvice, type PerAdviceInput } from '@/perAdvice';
import { perCapFor } from '@/taxReview';

/** Montant conseillé sur un PER et plafond (minimum, 10 %, années d'avant). Données fictives, barème 2027. */
let ok = 0, ko = 0;
const eq = (name: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.log('KO', name, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); } };
const P = paramsForIncomeOf(taxParamsFrom(embeddedRates, 2027), 2027).params, jan = new Date(2027, 0, 2), oct = new Date(2027, 9, 5);
const ask = (income: number, cap: number, more: Partial<PerAdviceInput> = {}, day = jan) => {
  const a = perAdvice({ income, status: 'salarie', parts: 1, paid: 0, cap, ...more }, P, day);
  return a?.kind === 'amount' ? [a.total, a.left, a.months, a.perMonth, Math.round(a.save), a.limit, a.nextRate] : a && (a.kind === 'low' ? [a.kind, a.rate, a.tryPay, Math.round(a.trySave)] : [a.kind, a.total]);
};
// 45 000 € : 40 500 € après abattement, 10 270 € taxés à 30 %.
eq('le plafond arrête avant la tranche', ask(45000, 4806), [4806, 4806, 12, 400, 1442, 'cap', 11]);
eq('assez de plafond : arrêt à la fin de la tranche à 30 %', ask(45000, 20000), [10270, 10270, 12, 855, 3081, 'bracket', 11]);
eq('juste au-dessus du seuil : petit montant', ask(34000, 4806), [370, 370, 12, 30, 111, 'bracket', 11]);
eq('déjà versé, en octobre', ask(45000, 4806, { paid: 1806 }, oct), [4806, 3000, 3, 1000, 900, 'cap', 11]);
eq('conseil atteint', ask(45000, 4806, { paid: 5000 }), ['done', 4806]);
eq('tranche à 11 % : pas de montant, le vrai gain (décote comprise)', ask(25000, 4806), ['low', 11, 1000, 160]);
eq('pas d’impôt ou pas de revenu : rien', [ask(15000, 4806), ask(0, 4806)], [null, null]);
eq('41 % : descend jusqu’au bas des 30 %', ask(110000, 99999), [68770, 68770, 12, 5730, Math.round(12562 * 0.41 + 56208 * 0.3), 'bracket', 11]);
eq('couple, 2 parts', ask(90000, 99999, { parts: 2, household: { couple: true } }), [20540, 20540, 12, 1711, 6162, 'bracket', 11]);

// Plafond : 10 % des revenus de l'année d'avant, minimum 4 806 €, maximum 38 448 €, plus les 3 années d'avant.
const cap = (income: number, more = {}) => Math.round(perCapFor({ income, status: 'salarie', parts: 1, perPayment: 0, ...more }, P, embeddedRates, 2027).cap);
eq('minimum, 10 %, maximum', [cap(45000), cap(60000), cap(600000)], [4806, 5400, 38448]);
eq('revenu de l’année d’avant', cap(45000, { lastIncome: 60000 }), 5400);
const from = (lastIncome?: number) => { const c = perCapFor({ income: 40000, status: 'salarie', parts: 1, perPayment: 0, lastIncome }, P, embeddedRates, 2027); return [c.basisYear, c.doubtful]; };
eq('revenu d’un seul mois noté pour l’an dernier : signalé', [from(3000), from(38000), from()], [[2026, true], [2026, false], [2027, false]]);
eq('2024 à 2026 comptent, 2023 est perdu', cap(45000, { perUnused: { 2023: 9000, 2024: 1000, 2025: 2000, 2026: 3000 } }), 10806);
eq('chiffre de l’avis : années d’avant déjà dedans', cap(45000, { perCapNotice: 12500, perUnused: { 2025: 2000 } }), 12500);

console.log(`PER conseillé : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
