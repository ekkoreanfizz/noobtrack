/**
 * Rules of the French savings accounts that the user must not have to type.
 * Livret A, LDDS, LEP, CEL: rate and ceiling set by the State (official rates file).
 * Livret Jeune: ceiling 1 600 € set by law, rate set by each bank, never below the Livret A.
 * PEL: ceiling 61 200 €, rate fixed at opening for the whole life of the plan.
 * Sources (checked 9 December 2026): economie.gouv.fr (Livret Jeune, PEL),
 * service-public.gouv.fr (PEL 2025 / 2026), lafinancepourtous.com (PEL history).
 */

/** Rate and ceiling taken from the official rates file, never typed. */
export const STATE_SET = ['livretA', 'ldds', 'lep', 'cel'] as const;
export const isStateSet = (key?: string) => !!key && (STATE_SET as readonly string[]).includes(key);

export const LIVRET_JEUNE_CEILING = 1600;
export const PEL_CEILING = 61200;

/** PEL gross rate (without State bonus) by opening date: [first day, rate]. */
const PEL_RATES: [string, number][] = [
  ['1985-07-01', 4.75],
  ['1986-05-16', 4.62],
  ['1994-02-07', 3.84],
  ['1997-01-23', 3.1],
  ['1998-06-09', 2.9],
  ['1999-07-26', 2.61],
  ['2000-07-01', 3.27],
  ['2003-08-01', 2.5],
  ['2015-02-01', 2],
  ['2016-02-01', 1.5],
  ['2016-08-01', 1],
  ['2023-01-01', 2],
  ['2024-01-01', 2.25],
  ['2025-01-01', 1.75],
  ['2026-01-01', 2],
];

/** Rate of a PEL opened on `iso` (AAAA-MM-JJ); undefined before July 1985 or without a date. */
export function pelRate(iso?: string): number | undefined {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  let rate: number | undefined;
  for (const [from, r] of PEL_RATES) if (iso >= from) rate = r;
  return rate;
}

/** PEL opened since 1 March 2011 are closed automatically after 15 years. */
export function pelEnd(iso?: string): string | undefined {
  if (!iso || iso < '2011-03-01') return undefined;
  const [y, m, d] = iso.split('-').map(Number);
  return `${y + 15}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
