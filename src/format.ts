export const eur = (n: number, digits = 2): string => {
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  const fixed = abs.toFixed(digits);
  const [int, dec] = fixed.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
  const decPart = dec ? `,${dec}` : '';
  return `${sign}${grouped}${decPart}\u00a0€`;
};

export const eur0 = (n: number): string => eur(n, 0);

/** French number: comma decimal, narrow no-break space between thousands. */
export const fr = (n: number, digits = 2): string => {
  if (!Number.isFinite(n)) return '—';
  const sign = n < 0 ? '-' : '';
  const [int, dec] = Math.abs(n).toFixed(digits).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
  return `${sign}${grouped}${dec ? `,${dec}` : ''}`;
};

/** Signed percentage, e.g. "+2,75 %". */
export const pct = (n: number, digits = 2): string => `${n >= 0 ? '+' : ''}${fr(n, digits)}\u00a0%`;

/** Unsigned percentage, e.g. "18,6 %". */
export const pctu = (n: number, digits = 1): string => `${fr(n, digits)}\u00a0%`;

/** Quantity: no useless trailing zeros ("80", "0,5", "12,375"). */
export const qty = (n: number, maxDigits = 4): string => {
  const s = fr(n, maxDigits);
  return s.includes(',') ? s.replace(/,?0+$/, '') : s;
};

/** Kept for compatibility: French-formatted number with fixed decimals. */
export const num = (n: number, digits = 2): string => fr(n, digits);

export const uid = (): string =>
  crypto.randomUUID();

/** "1 position", "3 positions"; irregular plural optional. */
export const plural = (n: number, one: string, many = `${one}s`): string => `${n}\u00a0${n > 1 ? many : one}`;

/** Date 'AAAA-MM-JJ' at the computer's local time (toISOString gives London's: the day before between midnight and 1–2 am). */
export const isoLocal = (d: Date = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** « 1 juin » → « 1er juin », to put after a date written by the browser: `.replace(...FIRST)`. */
export const FIRST: [RegExp, string] = [/(?<=^|\s)1(?=\s\p{L}{3})/u, '1er'];

/**
 * Round axis graduations (steps of 1, 2, 2.5 or 5 × 10ⁿ) covering [min, max], about `count` of them;
 * 0 is always a graduation when the range crosses it.
 */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) { const d = Math.abs(min) * 0.05 || 1; min -= d; max += d; }
  const raw = (max - min) / Math.max(1, count - 1);
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? 10 * p;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(+v.toFixed(10));
  return out;
}

/** Whole percentages of a list of amounts, which always add up to 100 (the largest remainders are rounded up). */
export function wholePercents(values: number[]): number[] {
  const sum = values.reduce((a, b) => a + Math.max(0, b), 0);
  if (sum <= 0) return values.map(() => 0);
  const raw = values.map((v) => (Math.max(0, v) / sum) * 100);
  const out = raw.map(Math.floor);
  const order = raw.map((v, i) => ({ i, rest: v - out[i] })).sort((a, b) => b.rest - a.rest);
  const missing = 100 - out.reduce((a, b) => a + b, 0);
  for (let n = 0; n < missing; n++) out[order[n].i]++;
  return out;
}
