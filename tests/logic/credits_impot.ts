import { taxCredits } from '@/taxCredits';

/** Crédits d'impôt : aide à domicile, garde hors domicile, syndicat (données inventées). */
let ok = 0, ko = 0;
const eq = (name: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.log('KO', name, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); } };
const run = (p: Parameters<typeof taxCredits>[0], kids = 0, couple = false, real = false) => { const r = taxCredits({ income: 30000, ...p }, kids, couple, real); return [r.home, r.care, r.union, r.total].map((x) => Math.round(x * 100) / 100); };
eq('rien de saisi', run({}), [0, 0, 0, 0]);
eq('aide à domicile : la moitié', run({ homeHelp: 1200 }), [600, 0, 0, 600]);
eq('plafond 12 000 €, +1 500 € par enfant, 15 000 € au plus', [0, 1, 2, 4].map((k) => run({ homeHelp: 20000 }, k)[0]), [6000, 6750, 7500, 7500]);
eq('garde : 3 500 € par enfant de moins de 6 ans', [run({ childcare: 5000 }, 2)[1], run({ childcare: 5000, under6: 2 }, 2)[1], run({ childcare: 5000 }, 0)[1]], [1750, 2500, 0]);
eq('exemple de service-public.gouv.fr : 20 000 € de salaire, 132 € au plus', run({ income: 20000, union: 300 })[2], 132);
eq('syndicat : pas avec les frais réels, sauf l’autre du couple', [run({ union: 100 }, 0, false, true)[2], run({ union: 100 }, 0, true, true)[2]], [0, 66]);
eq('syndicat : pas pour un indépendant', run({ union: 100, status: 'micro_bnc' })[2], 0);
eq('10 000 € au plus à elles deux, syndicat en plus', run({ homeHelp: 15000, childcare: 7000, under6: 2, union: 100 }, 2), [7500, 3500, 66, 10066]);
console.log(`Crédits d'impôt : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
