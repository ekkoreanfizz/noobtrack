/** Days off of the Paris exchange (Euronext): 1 January, Good Friday, Easter Monday, 1 May, 25 and 26 December. */
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Easter Sunday (Gregorian calendar, Meeus' method). */
export function easter(y: number): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return iso(new Date(Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1)));
}
const shift = (day: string, n: number) => iso(new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5));

/** Name of the holiday closing the Paris exchange that day; null on a trading day or a weekend. */
export function closedFor(day: string): string | null {
  const week = new Date(`${day}T00:00:00Z`).getUTCDay();
  if (week === 0 || week === 6) return null;
  const fixed: Record<string, string> = { '01-01': 'Jour de l’An', '05-01': 'Fête du Travail', '12-25': 'Noël', '12-26': 'Lendemain de Noël' };
  const e = easter(Number(day.slice(0, 4)));
  return fixed[day.slice(5)] ?? (day === shift(e, -2) ? 'Vendredi saint' : day === shift(e, 1) ? 'Lundi de Pâques' : null);
}
/** Shorter session on 24 and 31 December. */
export const halfDay = (day: string): boolean => { const w = new Date(`${day}T00:00:00Z`).getUTCDay(); return w > 0 && w < 6 && /-12-(24|31)$/.test(day); };
/** The next holiday within `days` days, today included. */
export function nextClosed(today: string, days = 4): { date: string; name: string } | null {
  for (let i = 0; i <= days; i++) { const date = shift(today, i), name = closedFor(date); if (name) return { date, name }; }
  return null;
}
