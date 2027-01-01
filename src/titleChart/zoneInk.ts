import { penColor, type Palette } from '@/titleChart/palette';
import type { LineRole, ZoneEdits } from '@/titleChart/types';

/** The colour the user chose for a zone or a band, as offered in `PENS`. The calculation numbers its zones again with time: a colour only stays on the zone that still holds the price it was set at. */
export function inkOf(e: ZoneEdits | undefined, id: string | null, zone?: { lo: number; hi: number }): string | undefined {
  const k = id === null ? undefined : e?.col?.[id];
  return k && (!zone || k.at === undefined || (k.at >= zone.lo && k.at <= zone.hi)) ? k.c : undefined;
}
export const lineInk = (e: ZoneEdits | undefined, role: LineRole) => inkOf(e, role);
export const colored = (e?: ZoneEdits) => Object.keys(e?.col ?? {}).length > 0;

const rgba = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;
/** What a zone or a band is painted with: the user's colour, else blue under the price and red above. */
export function paints(c: Palette, color: 's' | 'r', ink?: string): { line: string; fill: string; edge: string; text: string; dot: string } {
  const own = ink === '#1F5FA8' ? 's' : ink === '#D32F2F' ? 'r' : ink ? null : color;
  if (own) return { line: c[own], fill: `rgba(${c.fill[own]},.4)`, edge: `rgba(${c.rgb[own]},.6)`, text: c.txt[own], dot: `rgb(${c.fill[own]})` };
  const p = penColor(ink, c);
  return { line: p, fill: rgba(p, 0.28), edge: rgba(p, 0.6), text: p, dot: p };
}
