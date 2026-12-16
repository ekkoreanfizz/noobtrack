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
