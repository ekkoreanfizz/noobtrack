import { doubles } from '@/chartPatterns';
import { consolidation, cupHandle, flag, headShoulders, triangle } from '@/chartShapes';
import type { Candle } from '@/priceStats';
import { candleSigns, PATTERNS } from '@/titleChart/candles';
import type { Figure, Row } from '@/titleChart/types';

/**
 * Backtest of the figures on 57 large French shares, 10 years of daily candles, only what was known on the day:
 * [direction expected, cases, % right 20 sessions later, same % on any day, z, median move in that direction].
 */
export const SHARES: Record<string, [number, number, number, number, number, number]> = {
  'Avalement baissier': [-1, 612, 51, 48, 1.4, 0.1],
  'Avalement haussier': [1, 422, 59, 52, 2.7, 1.5],
  'Biseau sorti par le bas': [-1, 803, 48, 48, 0.0, -0.6],
  'Biseau sorti par le haut': [1, 734, 52, 52, -0.2, 0.4],
  'Consolidation sortie par le bas': [-1, 726, 42, 48, -3.4, -1.1],
  'Consolidation sortie par le haut': [1, 737, 55, 52, 1.6, 0.7],
  'Double creux': [1, 608, 55, 52, 1.6, 1.2],
  'Double sommet': [-1, 519, 40, 48, -3.5, -2],
  'Drapeau baissier': [-1, 739, 48, 48, 0.1, -0.4],
  'Drapeau haussier': [1, 1051, 49, 52, -1.8, -0.1],
  'Marteau': [1, 478, 53, 52, 0.2, 0.6],
  'Tasse avec anse': [1, 291, 52, 52, -0.2, 0.2],
  'Tasse inversée': [-1, 230, 39, 48, -2.8, -2.8],
  'Triangle sorti par le bas': [-1, 677, 44, 48, -2.2, -1.1],
  'Triangle sorti par le haut': [1, 729, 54, 52, 0.8, 0.8],
  'Épaule-tête-épaule': [-1, 142, 56, 48, 1.8, 0.6],
  'Épaule-tête-épaule inversée': [1, 184, 56, 52, 1.1, 1.0],
  'Étoile du matin': [1, 423, 54, 52, 0.8, 0.8],
  'Étoile du soir': [-1, 445, 50, 48, 0.7, -0.0],
  'Étoile filante': [-1, 467, 48, 48, -0.1, -0.3],
};
/** The sign did better than chance on the shares of the test. */
export const beatsChance = (name: string | null) => !!name && (SHARES[name]?.[4] ?? 0) >= 2;
/** What a sign is worth, in one sentence: its result on the shares of the test. Null when it was not tested. */
export function proofOf(name: string): { text: string; good: boolean } | null {
  const s = SHARES[name];
  if (!s) return null;
  const end = s[4] >= 2 ? 'Mieux que le hasard.' : s[4] <= -2 ? 'Moins bien que le hasard : à ne pas suivre seul.' : 'Pas de vraie différence.';
  return { text: `juste ${s[2]} fois sur 100, contre ${s[3]} un jour quelconque. ${end}`, good: s[4] >= 2 };
}
/** The same test on one title: cases, right, same % on any day, z (how far from chance). */
export interface Tested { cases: number; right: number; chance: number; z: number }
export interface TitleTest { since: string; by: Record<string, Tested> }

export const verdict = (n: number, z: number) => (n < 20 ? 'trop peu de cas pour conclure' : z >= 2 ? 'mieux que le hasard' : z <= -2 ? 'moins bien que le hasard' : 'pas de vraie différence');
const AFTER = 20, LOOK = 251;

/** Name of a figure in the test, null when it was not tested (a figure is tested once it is confirmed). */
export function testName(f: Figure): string | null {
  const out = /(?:sorti|sortie) par le (haut|bas)/.exec(f.chip)?.[1];
  switch (f.id) {
    case 'triangle': return out ? `${f.chip.startsWith('Biseau') ? 'Biseau' : 'Triangle'} sorti par le ${out}` : null;
    case 'consolidation': return out ? `Consolidation sortie par le ${out}` : null;
    case 'top': return 'Double sommet';
    case 'bottom': return 'Double creux';
    case 'ete': return 'Épaule-tête-épaule';
    case 'ete-inv': return 'Épaule-tête-épaule inversée';
    case 'drapeau': return f.chip.split(' : ')[0];
    case 'tasse': return f.chip.includes('invers') ? 'Tasse inversée' : 'Tasse avec anse';
    default: return null;
  }
}

/** Walk forward on the daily candles of a title, a slice at a time so that the window stays usable. Null when stopped or too short. */
export async function testTitle(d: Candle[], live: () => boolean): Promise<TitleTest | null> {
  const n = d.length;
  if (n < 500) return null;
  const hits: Record<string, [number, number]> = {}, seen = new Map<string, number>();
  let ups = 0;
  for (let i = LOOK; i + AFTER < n; i++) if (d[i + AFTER].close > d[i].close) ups++;
  const add = (id: string, dir: number, i: number) => { if (i + AFTER >= n) return; const h = (hits[id] ??= [0, 0]); h[0]++; if ((d[i + AFTER].close - d[i].close) * dir > 0) h[1]++; };
  /* A figure counts once, the day it is confirmed. */
  const once = (id: string, up: boolean, i: number) => { if (i - (seen.get(id) ?? -999) > 20) add(id, up ? 1 : -1, i); seen.set(id, i); };
  for (const s of candleSigns(d.map((p): Row => [p.date, p.open ?? p.close, p.high, p.low, p.close, 0]))) if (s.i >= LOOK) add(PATTERNS[s.kind].name, PATTERNS[s.kind].dir, s.i);
  let pause = performance.now();
  for (let i = LOOK; i < n; i++) {
    if (performance.now() - pause > 12) { await new Promise((r) => setTimeout(r)); if (!live()) return null; pause = performance.now(); }
    const w = d.slice(i - LOOK, i + 1);
    for (const x of doubles(w)) if (x.confirmed) once(x.kind === 'top' ? 'Double sommet' : 'Double creux', x.kind !== 'top', i);
    for (const x of headShoulders(w)) if (x.confirmed) once(`Épaule-tête-épaule${x.inverse ? ' inversée' : ''}`, x.inverse, i);
    const t = triangle(w), g = flag(w), k = consolidation(w), z = w.slice(-33).map((x) => x.close), last = z[32];
    if (t?.out) once(`${t.kind.startsWith('biseau') ? 'Biseau' : 'Triangle'} sorti par le ${t.out}`, t.out === 'haut', i);
    if (g?.out) once(`Drapeau ${g.up ? 'haussier' : 'baissier'}`, g.up, i);
    /* The way out of a cup is always the furthest close of 33 sessions. */
    const c = last >= Math.max(...z) || last <= Math.min(...z) ? cupHandle(w) : null;
    if (c?.out) once(c.inverse ? 'Tasse inversée' : 'Tasse avec anse', !c.inverse, i);
    if (k?.out) once(`Consolidation sortie par le ${k.out}`, k.out === 'haut', i);
  }
  const up = ups / (n - AFTER - LOOK), by: TitleTest['by'] = {};
  for (const [id, [cases, right]] of Object.entries(hits)) {
    const p = SHARES[id][0] > 0 ? up : 1 - up;
    by[id] = { cases, right, chance: Math.round(p * 100), z: +((right / cases - p) / Math.sqrt((p * (1 - p)) / cases)).toFixed(1) };
  }
  return { since: d[LOOK].date.slice(0, 4), by };
}
