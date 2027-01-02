import { sectorRows } from '@/components/portfolio/SectorRing';

// 1.9.0 : la liste des secteurs a toujours un nombre pair de lignes (12 au plus), « Autres » compris.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); } };
const items = (n: number, muted = false) => [
  ...Array.from({ length: n }, (_, i) => ({ label: `S${i}`, value: 100 - i })),
  ...(muted ? [{ label: 'Non renseigné', value: 5, muted: true }] : []),
];
const rows = (n: number, muted = false) => sectorRows(items(n, muted), false);
eq('11 secteurs + non renseigné : tous, sous leur nom', rows(11, true).map((r) => r.label), [...Array.from({ length: 11 }, (_, i) => `S${i}`), 'Non renseigné']);
eq('13 secteurs : 11 + Autres', [rows(13).length, rows(13).at(-1)!.label, rows(13).at(-1)!.value], [12, 'Autres', 89 + 88]);
eq('4 secteurs : tous', rows(4).length, 4);
eq('5 secteurs : 3 + Autres', rows(5).map((r) => r.label), ['S0', 'S1', 'S2', 'Autres']);
eq('3 secteurs + non renseigné : 3 + Autres', rows(3, true).length, 4);
eq('1 secteur seul', rows(1).length, 1);
for (let n = 2; n <= 14; n++) for (const m of [false, true]) eq(`pair (${n}${m ? '+NR' : ''})`, rows(n, m).length % 2, 0);
eq('Tout voir : toutes les lignes', sectorRows(items(11, true), true).length, 12);
console.log(`v18 : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
{
  const line = (name: string, value: number) => ({ name, value });
  const many = Array.from({ length: 14 }, (_, i) => ({ label: `S${i}`, value: 100 - i, lines: [line('ETF Monde', 60 - i), line(`Action ${i}`, 40)] }));
  const r = sectorRows(many, false), last = r[r.length - 1];
  eq('« Autres » : les titres de ses secteurs, un ETF compté une fois', [last.lines[0], last.lines.length], [line('ETF Monde', 49 + 48 + 47), 4]);
}
