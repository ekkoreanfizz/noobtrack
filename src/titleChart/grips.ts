import type { TitleEngine } from '@/titleChart/engine';
import type { Drawn } from '@/titleChart/types';

/** Where a hand-drawn line or channel is taken: the rounds at both ends tilt it, the squares in the middle of a channel change its width. */
export interface Grip { x: number; y: number; part: 'a' | 'b' | 'mid'; /** On the parallel line of the channel. */ far: boolean }

/** The squares sit in the middle of what is on screen, so that a zoom never hides them. */
export function gripsOf(e: Pick<TitleEngine, 'X' | 'Y'>, d: Drawn, width: number): Grip[] {
  if (!d.a || !d.b) return [];
  const x0 = e.X(d.a.t), y0 = e.Y(d.a.v), x1 = e.X(d.b.t), y1 = e.Y(d.b.v), out: Grip[] = [];
  const from = Math.max(x0, 0), to = Math.min(x1, width), x = (from + (to - from < 60 ? Math.max(width, x1) : to)) / 2, y = y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  for (const far of d.off ? [false, true] : [false]) {
    const dy = far ? e.Y(d.a.v + d.off!) - y0 : 0;
    out.push({ x: x0, y: y0 + dy, part: 'a', far }, { x: x1, y: y1 + dy, part: 'b', far });
    if (d.off) out.push({ x, y: y + dy, part: 'mid', far });
  }
  return out;
}

/** The channel with one of its lines carried `dv` higher, the other left where it is; null when both would meet. */
export function widened(d: Drawn, far: boolean, dv: number, least: number): Pick<Drawn, 'a' | 'b' | 'off'> | null {
  const off = d.off! + (far ? dv : -dv), up = far ? 0 : dv;
  return Math.abs(off) < least || off > 0 !== d.off! > 0 ? null : { a: { t: d.a!.t, v: d.a!.v + up }, b: { t: d.b!.t, v: d.b!.v + up }, off };
}
