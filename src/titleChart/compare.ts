import type { TitleData } from '@/titleChart/data';
import { readTitle, type Detail } from '@/titleChart/reading';
import { nf, np } from '@/titleChart/text';
import type { Reading } from '@/titleChart/types';
import { middle, onLine } from '@/titleChart/zones';

/** Whose drawings the long-term chart shows, on a title drawn in a video. */
export type Whose = 'Tino' | 'Appli' | 'Les deux';
/** A line of the table: what he drew, what the app finds alone, and by how much they differ. */
export interface Gap { name: string; tino: string; appli: string; gap: string; /** Do they agree? */ look: 'proche' | 'différent' | 'en plus' }

/** Up to 5 % apart, the two say the same thing. */
const CLOSE = 0.05;
const look = (his: number, own: number): Gap['look'] => (Math.abs(own / his - 1) <= CLOSE ? 'proche' : 'différent');
/** Beyond this distance, two zones are not the same support. */
const NEAR = 0.15;
const words = (his: number, own: number) => { const g = Math.round((own / his - 1) * 100); return g ? `${nf(Math.abs(g), 0)}\u00a0% plus ${g > 0 ? 'haut' : 'bas'}` : 'pareil'; };

/** The supports of the video beside the ones the app finds without it, from the highest to the lowest, then the slanted band. What the user moved by hand is left out. */
export function gaps(d: TitleData, own: Reading, detail: Detail): Gap[] {
  const r = readTitle(d, detail, undefined, true), t = Date.parse(d.last[0]), text = (z: { lo: number; hi: number }) => `${np(z.lo)} – ${np(z.hi)}${d.eu}`;
  const his = r.zones.filter((z) => !z.above && z.zone.src === 'v').map((z) => z.zone), mine = own.zones.filter((z) => !z.above).map((z) => z.zone);
  const pairs = his.flatMap((a) => mine.map((b) => ({ a, b, far: Math.abs(middle(b) / middle(a) - 1) }))).filter((p) => p.far <= NEAR).sort((p, q) => p.far - q.far), kept: typeof pairs = [];
  for (const p of pairs) if (!kept.some((k) => k.a === p.a || k.b === p.b)) kept.push(p);
  const rows = [
    ...his.map((a) => { const b = kept.find((k) => k.a === a)?.b; return { at: middle(a), tino: text(a), appli: b ? text(b) : 'aucun', gap: b ? words(middle(a), middle(b)) : 'pas trouvé', look: b ? look(middle(a), middle(b)) : 'différent' as const }; }),
    ...mine.filter((b) => !kept.some((k) => k.b === b)).map((b) => ({ at: middle(b), tino: 'aucun', appli: text(b), gap: 'Tino ne l’a pas', look: 'en plus' as const })),
  ].sort((a, b) => b.at - a.at).map(({ tino, appli, gap, look }, i): Gap => ({ name: `Support ${i + 1}`, tino, appli, gap, look }));
  const a = r.lines.find((l) => l.role === 'tendance' && l.line.vid)?.line, b = own.lines.find((l) => l.role === 'tendance')?.line;
  if (!a) return rows;
  const x = onLine(a, t), y = b ? onLine(b, t) : 0;
  return [...rows, { name: 'Droite du bas', tino: `${np(x)}${d.eu}`, appli: b ? `${np(y)}${d.eu}` : 'aucune', gap: b ? words(x, y) : 'pas trouvée', look: b ? look(x, y) : 'différent' }];
}

/** The table in one sentence. */
export function inShort(rows: Gap[]): string {
  const his = rows.filter((r) => r.look !== 'en plus'), near = his.filter((r) => r.look === 'proche').map((r) => (r.name.startsWith('Droite') ? 'la droite du bas' : `le ${r.name.toLowerCase()}`));
  if (!his.length) return 'Tino n’a pas de support sous le cours : rien à comparer.';
  if (near.length === his.length) return 'L’appli et Tino disent la même chose.';
  return near.length ? `L’appli est d’accord avec Tino sur ${near.join(' et ')}, pas sur le reste.` : 'L’appli n’est pas d’accord avec Tino sur cette action.';
}
