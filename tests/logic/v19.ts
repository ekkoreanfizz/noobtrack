import { fundsTotal, moveIntoFund } from '@/employee';
import { changeSinceMonday, mondayOf } from '@/sectorRotation';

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
// Semaine depuis lundi : contre la clôture du vendredi d’avant.
const c = (date: string, close: number) => ({ date, close, high: close, low: close, volume: null });
eq('lundi de jeudi 17 déc.', mondayOf('2026-12-17'), '2026-12-14');
eq('lundi d’un lundi', mondayOf('2026-12-14'), '2026-12-14');
eq('lundi d’un dimanche', mondayOf('2026-12-20'), '2026-12-14');
const wk = changeSinceMonday([c('2026-12-10', 90), c('2026-12-11', 100), c('2026-12-14', 101), c('2026-12-17', 105)]);
eq('jeudi : +5 % depuis la clôture de vendredi', [Math.round(wk!.pct * 100) / 100, wk!.from, wk!.monday], [5, '2026-12-11', '2026-12-14']);
eq('pas de cours avant lundi : rien', changeSinceMonday([c('2026-12-14', 101), c('2026-12-15', 102)]), null);
console.log(`v19 : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
