import { bigLine, cleanMonths, lineAt, reading, trendLine } from '@/longTerm';
import { pickZones } from '@/zonePick';

// Repères long terme : gros supports et grandes droites, sur des bougies d’un mois inventées.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); } };
const date = (i: number) => `${2010 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`;
const candles = (closes: number[]) => closes.map((close, i) => { const open = closes[i - 1] ?? close; return { date: date(i), open, close, high: Math.max(open, close) + 0.5, low: Math.min(open, close) - 0.5, volume: 1 }; });
// Vagues de 24 mois dont les creux montent d’un euro par mois : 50, 74, 98, 122, 146…
const waves = candles(Array.from({ length: 121 }, (_, i) => 50 + i + 20 * (1 - Math.cos((i / 12) * Math.PI))));
const line = bigLine(waves, 'support')!;
eq('droite sous les creux : au moins 4 contacts', line.touches.length >= 4, true);
eq('elle monte d’environ 1 € par mois', Math.abs(line.perMonth - 1) < 0.1, true);
eq('prix de la droite à une date', Math.abs(lineAt(line, '2019-01-01') - lineAt(line, '2018-01-01') - 12 * line.perMonth) < 1e-9, true);
// Plafond à 100 touché trois fois, franchi, puis le cours vit au-dessus : ancienne résistance.
const leg = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * (i + 1)) / n);
const flip = candles([60, ...leg(60, 100, 10), ...leg(100, 65, 10), ...leg(65, 100, 10), ...leg(100, 65, 10), ...leg(65, 100, 10), ...leg(100, 70, 8), ...leg(70, 160, 14), ...leg(160, 101, 8), ...leg(101, 190, 14)]);
const picked = pickZones(flip), zone = picked.find((z) => z.lo <= 100.5 && z.hi >= 99.5)!;
eq('ancienne résistance à 100 trouvée, avec ses contacts', [!!zone, zone?.tips.length >= 3], [true, true]);
eq('3 zones au plus, sans chevauchement', [picked.length <= 3, picked.every((a) => picked.every((b) => a === b || a.hi <= b.lo || b.hi <= a.lo))], [true, true]);
eq('chaque note est entre 0 et 1, la meilleure d’abord', picked.every((z, i) => z.p > 0 && z.p < 1 && (!i || z.p <= picked[i - 1].p)), true);
eq('le même calcul en dollars ou en centimes', pickZones(flip.map((c) => ({ ...c, open: c.open * 100, close: c.close * 100, high: c.high * 100, low: c.low * 100 }))).map((z) => Math.round(z.lo)), picked.map((z) => Math.round(z.lo * 100)));
// Yahoo donne parfois un plus bas à zéro : il ne compte pas.
const zero = waves.map((c, i) => (i === 48 ? { ...c, low: 0 } : c));
eq('plus bas à zéro ignoré', bigLine(zero, 'support')!.touches.every((t) => t.price > 40), true);
eq('trop peu de mois : rien', [pickZones(waves.slice(0, 20)), bigLine(waves.slice(0, 20), 'support')], [[], null]);
// La lecture : au plus 4 tracés (un canal compte pour un), un seul par rôle, chacun avec sa raison.
const read = reading(flip);
eq('au plus 3 zones, la tendance et son canal, un par rôle', [read.length <= 5, new Set(read.map((r) => r.role)).size === read.length], [true, true]);
const past = read.find((r) => r.zone && r.zone.lo <= 100 && r.zone.hi >= 100)?.past;
eq('zone de 100 : plafond 3 fois, puis franchi vers le haut, puis plancher', [past?.ceilings, past?.crossed?.up, past?.sinceCross], [3, true, 1]);
eq('les planchers sont sous le cours', read.every((r) => !r.zone || r.role === 'obstacle' || r.role === 'apres' || (r.zone.lo + r.zone.hi) / 2 <= 190), true);
// Dernier grand sommet franchi sous le cours : c’est lui le premier plancher, pas une zone plus ancienne et plus basse.
const first = read.find((r) => r.role === 'arrivee')?.zone;
eq('premier plancher : le dernier grand sommet franchi, vers 160', !!first && first.lo <= 160.5 && first.hi >= 160.5, true);
// Les vagues montent entre deux droites parallèles : la tendance et son canal, 40 € plus haut.
const canal = trendLine(waves)!;
eq('canal : parallèle au-dessus des sommets', [!!canal.channel, Math.abs((canal.channel?.up ?? 0) - 40) < 4, (canal.channel?.touches.length ?? 0) >= 2], [true, true, true]);
const both = reading(waves);
eq('canal : le haut remplace la droite des sommets, même pente', both.find((r) => r.role === 'couvercle')?.line?.perMonth, both.find((r) => r.role === 'tendance')?.line?.perMonth);
eq('mois faux de Yahoo réparé', cleanMonths([{ date: '2007-01-01', open: 38, close: 38, high: 39, low: 37, volume: 1 }, { date: '2007-02-01', open: 20, close: 39, high: 40, low: 19, volume: 1 }])[1], { date: '2007-02-01', open: 38, close: 39, high: 40, low: 38, volume: 1 });
console.log(`v20 : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
