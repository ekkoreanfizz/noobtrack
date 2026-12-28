import { wholePercents } from '@/format';
import { linesOf } from '@/components/CustomCards';
import { widthsOf } from '@/components/DashboardLayout';
import { FUNDS_BLOCK, industryFr, subSectorItems } from '@/industries';
import type { ComputedPosition } from '@/positions';
import type { Holding } from '@/types';

let ok = 0, ko = 0;
const eq = (name: string, got: unknown, want: unknown) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) ok++; else { ko++; console.log(`KO ${name} : ${a} au lieu de ${b}`); } };
const widths = (...w: ('half' | 'full')[]) => [...linesOf(w.map((width, i) => ({ id: String(i), width }))).values()];

eq('deux moitiés voisines partagent la ligne', widths('half', 'half'), ['half', 'half']);
eq('une moitié seule prend toute la ligne', widths('half', 'full', 'half'), ['full', 'full', 'full']);
eq('trois moitiés : la dernière prend toute la ligne', widths('half', 'half', 'half'), ['half', 'half', 'full']);
const tall = (...w: ('half' | 'full')[]) => [...linesOf(w.map((width, i) => ({ id: String(i), width, tall: i === 0 }))).values()];
eq('longue carte : deux moitiés empilées à côté', tall('half', 'half', 'half', 'half', 'full'), ['tall', 'half', 'half', 'full', 'full']);
eq('longue carte suivie d’une seule moitié : une ligne à deux', tall('half', 'half', 'full'), ['half', 'half', 'full']);
eq('longue carte mise en pleine largeur', tall('full', 'half', 'half'), ['full', 'half', 'half']);
eq('largeurs lues : le reste est ignoré', widthsOf({ a: 'half', b: 'grand', c: 'full' }), { a: 'half', c: 'full' });
eq('largeurs jamais enregistrées', widthsOf(undefined), {});

eq('nom de Yahoo avec un tiret long', industryFr('Banks—Regional'), 'Banques');
eq('nom de Yahoo avec un tiret court', industryFr('Banks - Regional'), 'Banques');
eq('nom inconnu', industryFr('Something New'), 'Autre activité');
const pos = (ticker: string, value: number) => ({ ticker, name: ticker, envelopeId: 'p', value }) as unknown as ComputedPosition;
const hold = (ticker: string, type: string) => ({ ticker, name: `Nom ${ticker}`, envelopeId: 'p', type, sectors: [] }) as unknown as Holding;
const items = subSectorItems([pos('A', 100), pos('B', 50), pos('C', 300), pos('E', 500)], [hold('A', 'Action'), hold('B', 'Action'), hold('C', 'Action'), hold('E', 'ETF')],
  { A: 'Luxury Goods', B: 'Luxury Goods', C: 'Banks—Regional' });
eq('sous-secteurs : du plus gros au plus petit, les fonds à la fin', items.map((i) => [i.label, i.value]), [['Banques', 300], ['Luxe', 150], [FUNDS_BLOCK, 500]]);
eq('sous-secteurs : les titres de chacun', items[1].note, 'Nom A, Nom B');
eq('pourcentages entiers : toujours 100 au total', wholePercents([7291, 7930, 1560]), [44, 47, 9]);
eq('pourcentages : rien à répartir', wholePercents([0, 0]), [0, 0]);
console.log(`1.9.31 investissements : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
