import type { TitleData } from '@/titleChart/data';
import { readTitle, type Detail } from '@/titleChart/reading';
import { nf, np } from '@/titleChart/text';
import type { Reading } from '@/titleChart/types';
import { middle, onLine } from '@/titleChart/zones';

/** Whose drawings the long-term chart shows, on a title drawn in a video. */
export type Whose = 'Tino' | 'Appli' | 'Les deux';
/** A line of the table: what he drew, what the app finds alone, and by how much they differ. */
export interface Gap { name: string; tino: string; appli: string; gap: string }

/** Beyond this distance, two zones are not the same support. */
const NEAR = 0.15;
const words = (his: number, own: number) => { const g = Math.round((own / his - 1) * 100); return g ? `${nf(Math.abs(g), 0)}\u00a0% plus ${g > 0 ? 'haut' : 'bas'}` : 'pareil'; };

/** The supports of the video beside the ones the app finds without it, from the highest to the lowest, then the slanted band. What the user moved by hand is left out. */
export function gaps(d: TitleData, own: Reading, detail: Detail): Gap[] {
  const r = readTitle(d, detail), t = Date.parse(d.last[0]), text = (z: { lo: number; hi: number }) => `${np(z.lo)} – ${np(z.hi)}${d.eu}`;
  const his = r.zones.filter((z) => !z.above && z.zone.src === 'v').map((z) => z.zone), mine = own.zones.filter((z) => !z.above).map((z) => z.zone);
  const pairs = his.flatMap((a) => mine.map((b) => ({ a, b, far: Math.abs(middle(b) / middle(a) - 1) }))).filter((p) => p.far <= NEAR).sort((p, q) => p.far - q.far), kept: typeof pairs = [];
  for (const p of pairs) if (!kept.some((k) => k.a === p.a || k.b === p.b)) kept.push(p);
  const rows = [
    ...his.map((a) => { const b = kept.find((k) => k.a === a)?.b; return { at: middle(a), tino: text(a), appli: b ? text(b) : 'aucun', gap: b ? words(middle(a), middle(b)) : 'pas trouvé' }; }),
    ...mine.filter((b) => !kept.some((k) => k.b === b)).map((b) => ({ at: middle(b), tino: 'aucun', appli: text(b), gap: 'en plus' })),
  ].sort((a, b) => b.at - a.at).map(({ tino, appli, gap }, i): Gap => ({ name: `Support ${i + 1}`, tino, appli, gap }));
  const a = r.lines.find((l) => l.role === 'tendance' && l.line.vid)?.line, b = own.lines.find((l) => l.role === 'tendance')?.line;
  if (!a) return rows;
  const x = onLine(a, t), y = b ? onLine(b, t) : 0;
  return [...rows, { name: 'Droite du bas', tino: `${np(x)}${d.eu}`, appli: b ? `${np(y)}${d.eu}` : 'aucune', gap: b ? words(x, y) : 'pas trouvée' }];
}
