import { paramsForIncomeOf, embeddedRates, taxParamsFrom } from '@/rates';
import { carCosts, realCosts, withRealCosts } from '@/workCosts';
import { computeIncomeTax } from '@/tax';

/** Frais réels face aux 10 % automatiques (barème kilométrique officiel, données inventées). */
let ok = 0, ko = 0;
const eq = (name: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.log('KO', name, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); } };
const P = paramsForIncomeOf(taxParamsFrom(embeddedRates, 2027), 2027).params, near = (x: number) => Math.round(x);
eq('trois tranches de km, 5 CV', [carCosts(4000, 5), carCosts(11000, 5), carCosts(25000, 5)].map(near), [2544, 5322, 10675]);
eq('bornes des chevaux, électrique +20 %', [carCosts(4000, 2), carCosts(4000, 9), carCosts(4000, 5, true)].map(near), [2116, 2788, 3053]);
// Aux bornes, les deux formules doivent presque se rejoindre : une faute de frappe dans le barème se verrait ici.
for (const cv of [3, 4, 5, 6, 7]) eq(`barème continu, ${cv} CV`, [Math.abs(carCosts(5000, cv) - carCosts(5001, cv)) < 5, Math.abs(carCosts(20000, cv) - carCosts(20001, cv)) < 25], [true, true]);
const trip = { km: 25, days: 220, cv: 5 };
const run = (p: Parameters<typeof realCosts>[0], couple = false) => { const r = realCosts(p, couple, P); return [near(r.net), near(r.auto), r.better]; };
eq('meilleurs que les 10 %', run({ income: 45000, realCosts: trip }), [5322, 4500, true]);
eq('moins bons', run({ income: 60000, realCosts: trip }), [5322, 6000, false]);
eq('remboursements retirés', run({ income: 45000, realCosts: { ...trip, paidBack: 1000 } }), [4322, 4500, false]);
eq('40 km au plus', realCosts({ income: 45000, realCosts: { ...trip, km: 70 } }, false, P).kmYear, 17600);
eq('sans chevaux : rien à comparer', realCosts({ income: 45000, realCosts: { km: 25, days: 220 } }, false, P).ready, false);
eq('couple sans son salaire : demandé', [realCosts({ income: 80000, realCosts: trip }, true, P).needSalary, run({ income: 80000, realCosts: trip }, true)[2]], [true, false]);
eq('couple : l’autre garde ses 10 %', near(computeIncomeTax(80000, withRealCosts(P, { income: 80000, realCosts: { ...trip, salary: 30000 } }, true), 'salarie', 2).abattement), 10322);
const tax = (p = P) => computeIncomeTax(45000, p, 'salarie').impotFinal;
eq('impôt en moins : 822 € de plus déduits à 30 %', near(tax() - tax(withRealCosts(P, { income: 45000, realCosts: trip }, false))), 247);
console.log(`Frais réels : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
