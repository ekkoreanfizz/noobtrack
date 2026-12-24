/**
 * Days and hours of an exchange, whatever the languages Node knows: the Node.js packed in Noobtrack.exe only has English,
 * so that `en-CA` or `sv-SE` (AAAA-MM-JJ elsewhere) wrote « 12/24/2026 » there. Always built from the parts.
 */
export function zoneDay(timeZone: string, withHour = false): (ms: number) => string {
  const f = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', ...(withHour ? { hour: '2-digit', hourCycle: 'h23' } as const : {}) });
  return (ms) => {
    const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}${withHour ? `T${p.hour.padStart(2, '0')}:00` : ''}`;
  };
}

/** « 1 234,5 »: at most `digits` decimals, written the French way without relying on Node's languages. */
export function frNumber(v: number, digits = 2): string {
  const [int, dec = ''] = Math.abs(v).toFixed(digits).split('.'), end = dec.replace(/0+$/, '');
  return `${v < 0 ? '−' : ''}${int.replace(/\B(?=(\d{3})+$)/g, '\u202f')}${end ? `,${end}` : ''}`;
}
