import type { Time, UTCTimestamp } from 'lightweight-charts';
import type { Row, Unit } from '@/titleChart/types';

export const DAY = 864e5;
/** Hourly candles carry a local time, the others a date. */
export const timeOf = (iso: string): Time => (iso.length > 10 ? ((Date.parse(`${iso}Z`) / 1000) as UTCTimestamp) : iso);
export const isoOf = (t: Time): string => (typeof t === 'number' ? new Date(t * 1000).toISOString().slice(0, 16) : String(t));
export const msOf = (iso: string) => Date.parse(iso + (iso.length > 10 ? 'Z' : ''));

/** Empty dates after today, to scroll into the future: a month of hours, a year of days, 4 years of weeks, 8 years of months. */
export function future(unit: Unit, lastIso: string): string[] {
  const d = new Date(`${lastIso.slice(0, 10)}T12:00:00Z`), out: string[] = [], iso = () => d.toISOString().slice(0, 10), open = () => d.getUTCDay() % 6 !== 0, next = () => d.setUTCDate(d.getUTCDate() + 1);
  const hour = (h: number) => out.push(`${iso()}T${String(h).padStart(2, '0')}:00`);
  if (unit === 'm') for (let i = 1; i <= 96; i++) out.push(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + i, 1)).toISOString().slice(0, 10));
  else if (unit === 's') { d.setUTCDate(d.getUTCDate() + 12 - (d.getUTCDay() || 7)); for (let i = 0; i < 208; i++) { out.push(iso()); d.setUTCDate(d.getUTCDate() + 7); } }
  else if (unit === 'j') while (out.length < 260) { next(); if (open()) out.push(iso()); }
  else { for (let h = +lastIso.slice(11, 13) + 1; h < 18; h++) hour(h); while (out.length < 200) { next(); if (open()) for (let h = 9; h < 18; h++) hour(h); } }
  return out;
}

/** Position on the candles (and beyond) <-> time, to keep the same dates on screen when the candles change size. */
export function scaleOf(rows: Row[]) {
  const t = rows.map((r) => msOf(r[0])), n = t.length - 1, step = (t[n] - t[0]) / Math.max(n, 1);
  return {
    time: (x: number) => { if (x <= 0) return t[0] + x * step; if (x >= n) return t[n] + (x - n) * step; const i = Math.floor(x); return t[i] + (x - i) * (t[i + 1] - t[i]); },
    pos: (ms: number) => { if (ms <= t[0]) return (ms - t[0]) / step; if (ms >= t[n]) return n + (ms - t[n]) / step; const i = t.findIndex((x) => x > ms) - 1; return i + (ms - t[i]) / (t[i + 1] - t[i]); },
  };
}
