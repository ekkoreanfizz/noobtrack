import { defaultYearState } from '@/defaults';
import type { AppState, TaxProfile } from '@/types';
import { rightRate, yearWithheld } from '@/withheld';
import { declaredYear, isDone, lineMark, perCollectifPaid, profileForNewYear, taxReturn } from '@/taxReturn';

// 1.9.7 : préparer sa déclaration. Données fictives.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.log('KO', n, '→', got, 'attendu', want); } };
const order = (envelopeId: string, ticker: string, side: 'buy' | 'sell', qty: number, price: number, date: string, name = ticker) => ({ id: `${ticker}${side}${date}`, envelopeId, ticker, name, side, qty, price, fees: 0, ttf: 0, date });
const base: AppState = { ...defaultYearState(2026), realEstateAssets: [], brokerOrders: [], dividends: [], holdings: [], employeePlans: [], employeeMoves: [],
  savingsAccounts: [{ id: 'la', name: 'Livret A', rate: 1.5, ceiling: 22950, balance: 500, isPreset: true, presetKey: 'livretA' }, { id: 'lep', name: 'LEP', rate: 2, ceiling: 10000, balance: 0, isPreset: true, presetKey: 'lep' }],
  brokerEnvelopes: [{ id: 'pea', name: 'PEA', kind: 'PEA', cash: 0, openedOn: '2024-01-10' }, { id: 'cto', name: 'CTO', kind: 'CTO', cash: 0 }] };
const run = (s: Partial<AppState>, p: TaxProfile = {}, couple = false, year = 2026) => taxReturn({ ...base, ...s }, p, couple, year);
const find = (r: ReturnType<typeof run>, id: string) => [...r.todo, ...r.prefilled].find((l) => l.id === id);

const empty = run({});
eq('rien noté : rien à remplir', empty.todo.length, 0);
eq('rien noté : tout peut être ajouté', empty.addable.map((a) => a.field), ['perPayment', 'dons75', 'dons66', 'homeHelp', 'childcare', 'union']);
eq('livret vide absent, Livret A sans impôt', empty.nothing.map((n) => n.name), ['PEA', 'CTO', 'Livret A']);
eq('salaire à saisir', find(empty, 'salaires')?.toFill, true);

const sold = [order('cto', 'A', 'buy', 10, 50, '2026-02-01'), order('cto', 'A', 'sell', 10, 72.04, '2026-09-01'), order('cto', 'B', 'buy', 10, 50, '2026-02-01'), order('cto', 'B', 'sell', 10, 44, '2026-09-01'), order('pea', 'C', 'buy', 1, 10, '2026-02-01'), order('pea', 'C', 'sell', 1, 90, '2026-03-01')];
const g = run({ brokerOrders: sold });
eq('ventes CTO : gains moins pertes, à l’euro, sans le PEA', [find(g, 'gains')?.box, find(g, 'gains')?.amount], ['3VG', 160]);
eq('ventes : seulement l’année déclarée', find(run({ brokerOrders: sold }, {}, false, 2025), 'gains'), undefined);
const l = run({ brokerOrders: sold.slice(2, 4) });
eq('perte : 3VH, montant positif', [find(l, 'pertes')?.box, find(l, 'pertes')?.amount], ['3VH', 60]);
eq('dividende du CTO : à lire', find(run({ dividends: [{ id: 'd', date: '2026-05-01', envelopeId: 'cto', ticker: 'A', name: 'A', amount: 9 }] }), 'dividendes')?.amount, null);
eq('dividende du PEA : rien', find(run({ dividends: [{ id: 'd', date: '2026-05-01', envelopeId: 'pea', ticker: 'A', name: 'A', amount: 9 }] }), 'dividendes'), undefined);

const out = [order('pea', 'DEPOT', 'buy', 1, 300, '2026-06-01', 'Retrait')];
eq('PEA de moins de 5 ans, retrait : 3VT', find(run({ brokerOrders: out }), 'pea-pea')?.box, '3VT');
const old = run({ brokerOrders: out, brokerEnvelopes: [{ id: 'pea', name: 'PEA', kind: 'PEA', cash: 0, openedOn: '2015-01-10' }] });
eq('PEA de plus de 5 ans, retrait : rien', [find(old, 'pea-pea'), old.nothing[0].why], [undefined, 'retrait après 5 ans : gains non imposés']);
eq('apport : pas un retrait', find(run({ brokerOrders: [order('pea', 'DEPOT', 'buy', 1, 300, '2026-06-01', 'Apport')] }), 'pea-pea'), undefined);

const plans = { employeePlans: [{ id: 'p1', name: 'PERCOL', kind: 'PER collectif', balance: 1 }, { id: 'p2', name: 'PERCO', kind: 'PERCO', balance: 1 }], employeeMoves: [{ id: 'm1', planId: 'p1', kind: 'versement', amount: 300, date: '2026-04-01' }, { id: 'm2', planId: 'p2', kind: 'versement', amount: 500, date: '2026-04-01' }, { id: 'm3', planId: 'p1', kind: 'versement', amount: 40, date: '2025-04-01' }] } as unknown as Partial<AppState>;
eq('ancien PERCO : non déductible', perCollectifPaid({ ...base, ...plans }, 2026), 300);
eq('6NS : PER + PER collectif', find(run(plans, { perPayment: 2000 }), 'per')?.amount, 2300);
const duo = run({}, { perPayment: 2000, income: 60000, dons75: 3000 }, true);
eq('couple : deux cases, à partager', [find(duo, 'per')?.box, find(duo, 'per')?.both, find(duo, 'salaires')?.box], ['6NS · 6NT', true, '1AJ · 1BJ']);
eq('dons : total, même au-delà du plafond', find(duo, 'dons75')?.amount, 3000);
eq('micro : pas de case salaires', [find(run({}, { status: 'micro_bnc', income: 9 }), 'salaires'), find(run({}, { status: 'micro_bnc', income: 9 }), 'activite')?.amount], [undefined, null]);

const line = find(run({}, { dons75: 200 }), 'dons75')!;
eq('coche gardée', isDone(line, { dons75: lineMark(line) }), true);
eq('montant changé : à refaire', isDone({ ...line, amount: 250 }, { dons75: 200 }), false);

eq('avril : revenus de l’an dernier', declaredYear([2026, 2027], new Date(2027, 3, 15)), 2026);
eq('décembre : revenus de l’année', declaredYear([2025, 2026], new Date(2026, 11, 23)), 2026);
eq('avril, année passée absente', declaredYear([2027], new Date(2027, 3, 15)), 2027);
const next = profileForNewYear({ income: 45000, couple: true, children: 2, status: 'salarie', perPayment: 2000, dons75: 200, dons66: 10, withheld: 900, perCapNotice: 5000, declared: { per: 2000 } })!;
eq('nouvelle année : foyer gardé', [next.income, next.couple, next.children], [45000, true, 2]);
eq('nouvelle année : versements et coches remis à zéro', [next.perPayment, next.dons75, next.dons66, next.withheld, next.perCapNotice, next.declared], [undefined, undefined, undefined, undefined, undefined, undefined]);
eq('nouvelle année : taux gardé', profileForNewYear({ withheldRate: 5.6 })?.withheldRate, 5.6);

eq('versement PER par mois : continue l’année suivante', [profileForNewYear({ perPayment: 2400, perMonthly: 200 })?.perPayment, profileForNewYear({ perPayment: 3000, perMonthly: 200 })?.perPayment], [2400, undefined]);

// Prélèvement à la source : toujours l'année entière, jamais ce qui a été pris depuis janvier.
const jan = new Date(2027, 0, 2), dec = new Date(2027, 11, 20), w = (p: Parameters<typeof yearWithheld>[0], d = jan, y = 2027) => yearWithheld(p, y, d)?.amount ?? null;
eq('taux × revenu', w({ income: 32000, withheldRate: 5 }), 1600);
eq('montant du mois × 12', w({ income: 32000, withheldMonthly: 150 }), 1800);
eq('un cumul en janvier ne compte pas', w({ income: 32000, withheld: 150 }), null);
eq('le cumul de décembre remplace le taux', w({ income: 32000, withheld: 1750, withheldRate: 5 }, dec), 1750);
eq('année passée : son cumul', w({ income: 32000, withheld: 1750 }, jan, 2026), 1750);
eq('indépendant : pas de fiche de paie', w({ income: 32000, withheldRate: 5, status: 'micro_bnc' }), null);
eq('taux juste, sans écart', [rightRate(1792, 32000, 1800)?.rate.toFixed(2), rightRate(1792, 32000, 1800)?.off], ['5.60', false]);
eq('taux trop haut : à corriger', rightRate(1792, 32000, 3200)?.off, true);
console.log(`1.9.7 : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
