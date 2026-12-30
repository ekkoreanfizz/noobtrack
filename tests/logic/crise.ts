import { CRISES, wealthCrisis, type CrisisLoss } from '../../src/portfolioRisk';

// « Et ton patrimoine entier ? »: the parts always add up to what is left. Made-up figures.
let ok = 0, ko = 0;
const eq = (name: string, a: unknown, b: unknown) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { ko++; console.log(`KO ${name} : ${JSON.stringify(a)} au lieu de ${JSON.stringify(b)}`); } };
const loss = (id: string, v: number): CrisisLoss => ({ id, loss: v, pct: -50, base: -v * 2, byIndex: [], left: [] });
const w = { investmentsTotal: 60000, realEstateGross: 200000, realEstateNet: 50000, savingsTotal: 10000, employeeSavingsTotal: 5000, valuablesTotal: 1000, otherDebt: 6000, netWorth: 120000 };

const a = wealthCrisis(w, loss('2008', -30000));
eq('2008 : le logement baisse sur toute sa valeur, pas sur la part possédée', Math.round(a.parts.find((p) => p.name.startsWith('Immobilier'))!.change!), -18600);
eq('2008 : reste et pourcentage', [a.after, a.change, a.pct], [71400, -48600, -40.5]);
for (const c of CRISES) { const r = wealthCrisis(w, loss(c.id, -20000)); eq(`${c.id} : le compte y est`, Math.round(r.parts.reduce((s, p) => s + p.now + (p.change ?? 0), 0)), Math.round(r.after)); }
eq('2020 : le logement ne bouge pas', wealthCrisis(w, loss('2020', -20000)).change, -20000);
eq('épargne salariale et objets : pas calculés', a.parts.filter((p) => p.change === null).map((p) => p.name), ['Épargne salariale', 'Objets de valeur']);
eq('un poste vide n’est pas montré', wealthCrisis({ ...w, realEstateGross: 0, realEstateNet: 0, employeeSavingsTotal: 0, valuablesTotal: 0, otherDebt: 0, netWorth: 70000 }, loss('2008', -30000)).parts.map((p) => p.name), ['Placements', 'Livrets']);
eq('logement qui vaut moins que son crédit : gardé', wealthCrisis({ ...w, realEstateNet: -5000, netWorth: 65000 }, loss('2008', -30000)).after, 16400);
eq('patrimoine négatif : pas de pourcentage', wealthCrisis({ ...w, netWorth: -10 }, loss('2008', -30000)).pct, null);
console.log(`\n${ok} OK, ${ko} KO`); if (ko) process.exit(1);
