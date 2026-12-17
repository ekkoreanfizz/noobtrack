import { fundsTotal, moveIntoFund } from '@/employee';

// Refonte : fonds d’un plan d’épargne salariale (parts × valeur d’une part, saisis à la main).
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); } };
const funds = [{ id: 'a', units: 10, unitValue: 50 }, { id: 'b', units: 4, unitValue: 25 }];
eq('total des fonds', fundsTotal(funds), 600);
eq('versement de 100 € dans a : +2 parts', moveIntoFund(funds, 'a', 100)[0].units, 12);
eq('l’autre fonds ne bouge pas', moveIntoFund(funds, 'a', 100)[1].units, 4);
eq('retrait de 50 € dans b : −2 parts', moveIntoFund(funds, 'b', -50)[1].units, 2);
eq('retrait plus grand que le fonds : 0 part, jamais négatif', moveIntoFund(funds, 'b', -500)[1].units, 0);
eq('total après versement', fundsTotal(moveIntoFund(funds, 'a', 100)), 700);
console.log(`v19 : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
