import { FIRST } from '@/format';
import type { Unit } from '@/titleChart/types';

/** Numbers, dates and words of the title's chart. */
export const nf = (v: number, d = 2) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
/** A price with only the decimals that matter for its size. */
export const np = (v: number) => nf(v, v >= 1000 ? 0 : v >= 10 ? 1 : 2);
export const pc = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${nf(Math.abs(v), d)}\u00a0%`;
export const MY: Intl.DateTimeFormatOptions = { month: 'short', year: 'numeric' };
export const day = (iso: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', o).replace(...FIRST);
export const times = (n: number) => (n > 1 ? `${n} fois` : 'une fois');
/** Different years of some dates, in order. */
export const years = (l: { date: string }[]) => l.map((q) => q.date.slice(0, 4)).filter((y, i, a) => a.indexOf(y) === i).join(', ');

export const UNITS: { id: Unit; label: string; word: string; start: string }[] = [
  { id: 'h', label: '1H', word: 'heure', start: '1 mois' }, { id: 'j', label: '1J', word: 'jour', start: '1 an' },
  { id: 's', label: '1S', word: 'semaine', start: '5 ans' }, { id: 'm', label: '1M', word: 'mois', start: 'tout l’historique' },
];
export const unitOf = (u: Unit) => UNITS.find((x) => x.id === u)!;

const DAY = 864e5;
/** A length of time in words: « 3 mois », « 2 ans et 4 mois ». */
export function span(ms: number): string {
  const j = Math.round(Math.abs(ms) / DAY), pl = (n: number, w: string) => `${n} ${w}${n > 1 && w !== 'mois' ? 's' : ''}`;
  if (!j) return pl(Math.round(Math.abs(ms) / 36e5), 'heure');
  if (j < 60) return pl(j, 'jour');
  const m = Math.round(j / 30.44);
  return m < 24 ? pl(m, 'mois') : pl(Math.floor(m / 12), 'an') + (m % 12 ? ` et ${pl(m % 12, 'mois')}` : '');
}
/** 3 400 000 → 3,4 M */
export const compact = (v: number) => v.toLocaleString('fr-FR', { notation: 'compact', maximumFractionDigits: 1 });
