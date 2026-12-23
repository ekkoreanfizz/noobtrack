import type { Row } from '@/titleChart/types';

/** Candle patterns: the usual shapes, kept only after a clear move and at its extreme. `dir` 1 = often a turn up. */
export type Pattern = 'marteau' | 'filante' | 'avalh' | 'avalb' | 'matin' | 'soir';
export const PATTERNS: Record<Pattern, { name: string; dir: 1 | -1; body: string; rule: string }> = {
  marteau: { name: 'Marteau', dir: 1, body: 'Après une baisse, le cours a beaucoup reculé puis est presque revenu à son départ : les acheteurs ont repris la main pendant la bougie.', rule: 'Mèche basse d’au moins 2 fois le corps, presque pas de mèche haute.' },
  filante: { name: 'Étoile filante', dir: -1, body: 'Après une hausse, le cours est monté haut puis est presque retombé à son départ : les vendeurs ont repris la main pendant la bougie.', rule: 'Mèche haute d’au moins 2 fois le corps, presque pas de mèche basse.' },
  avalh: { name: 'Avalement haussier', dir: 1, body: 'Après une baisse, une grande bougie verte recouvre tout le corps de la bougie rouge précédente.', rule: 'Corps vert plus grand que le corps rouge d’avant, qu’il recouvre entièrement.' },
  avalb: { name: 'Avalement baissier', dir: -1, body: 'Après une hausse, une grande bougie rouge recouvre tout le corps de la bougie verte précédente.', rule: 'Corps rouge plus grand que le corps vert d’avant, qu’il recouvre entièrement.' },
  matin: { name: 'Étoile du matin', dir: 1, body: 'Trois bougies : une grande rouge, une petite hésitation, puis une grande verte qui reprend plus de la moitié de la première.', rule: 'Petit corps au milieu, puis clôture au-dessus du milieu du corps rouge.' },
  soir: { name: 'Étoile du soir', dir: -1, body: 'Trois bougies : une grande verte, une petite hésitation, puis une grande rouge qui efface plus de la moitié de la première.', rule: 'Petit corps au milieu, puis clôture sous le milieu du corps vert.' },
};
export interface Sign { i: number; kind: Pattern }

const height = (x: Row) => x[2] - x[3], bodyOf = (x: Row) => Math.abs(x[4] - x[1]), green = (x: Row) => x[4] > x[1], red = (x: Row) => x[4] < x[1];

export function candleSigns(s: Row[]): Sign[] {
  const out: Sign[] = [];
  for (let i = 20; i < s.length; i++) {
    const c = s[i], p = s[i - 1], q = s[i - 2];
    let avg = 0;
    for (let k = i - 20; k < i; k++) avg += height(s[k]) / 20;
    if (!(height(c) > avg * 0.8)) continue;
    const up = c[2] - Math.max(c[1], c[4]), dn = Math.min(c[1], c[4]) - c[3], body = bodyOf(c), ten = s.slice(i - 9, i + 1);
    const lowest = (n: number) => Math.min(...s.slice(i - n, i + 1).map((x) => x[3])) <= Math.min(...ten.map((x) => x[3]));
    const highest = (n: number) => Math.max(...s.slice(i - n, i + 1).map((x) => x[2])) >= Math.max(...ten.map((x) => x[2]));
    const fell = (e: number) => s[e - 5][4] - s[e][4] > 1.5 * avg, rose = (e: number) => s[e][4] - s[e - 5][4] > 1.5 * avg;
    let kind: Pattern | null = null;
    if (bodyOf(q) > avg * 0.5 && bodyOf(p) < bodyOf(q) * 0.35 && body > avg * 0.5) {
      const mid = (q[1] + q[4]) / 2;
      if (red(q) && green(c) && c[4] > mid && fell(i - 2) && lowest(2)) kind = 'matin';
      else if (green(q) && red(c) && c[4] < mid && rose(i - 2) && highest(2)) kind = 'soir';
    }
    if (!kind && body > bodyOf(p) && bodyOf(p) > avg * 0.15) {
      if (red(p) && green(c) && c[1] <= p[4] && c[4] >= p[1] && fell(i - 1) && lowest(1)) kind = 'avalh';
      else if (green(p) && red(c) && c[1] >= p[4] && c[4] <= p[1] && rose(i - 1) && highest(1)) kind = 'avalb';
    }
    if (!kind && body < height(c) * 0.35) {
      const b = Math.max(body, height(c) * 0.05);
      if (dn >= 2 * b && up <= height(c) * 0.15 && fell(i - 1) && lowest(0)) kind = 'marteau';
      else if (up >= 2 * b && dn <= height(c) * 0.15 && rose(i - 1) && highest(0)) kind = 'filante';
    }
    if (kind) out.push({ i, kind });
  }
  return out;
}

/** What became of a candle pattern: the first close beyond its high or its low decides. */
export function outcome(rows: Row[], x: Sign): 'confirmé' | 'annulé' | 'à confirmer' {
  const r = rows[x.i], y = rows.slice(x.i + 1).find((z) => z[4] > r[2] || z[4] < r[3]);
  return !y ? 'à confirmer' : y[4] > r[2] === PATTERNS[x.kind].dir > 0 ? 'confirmé' : 'annulé';
}
