/**
 * Dates of « Agenda ».
 *   POST /api/agenda { tickers } → { results: [{ ticker, date, when }] | null, official: {…agenda.json} | null }
 * Results of companies: Yahoo Finance's calendar, over the next 200 days (yearly results of June seen in December). Only dates it does not flag as an estimate are kept.
 * Rates and figures of the economy: agenda.json at the root of the project (official calendars), read on GitHub so
 * that a changed date shows up without updating the app.
 */
const OFFICIAL = 'https://raw.githubusercontent.com/ekkoreanfizz/noobtrack/main/agenda.json';
const CALENDAR = 'https://query1.finance.yahoo.com/ws/screeners/v1/finance/calendar-events';
const DAY = 24 * 3600 * 1000;
const AHEAD = 200;
const BATCH = 40;
const MAX = 160;

export interface ResultDate { ticker: string; date: string; /** Before the market opens, after it closes, or not said. */ when: 'before' | 'after' | null }
interface Row { ticker?: string; dateIsEstimate?: boolean; startDateTimeType?: string }

/** Yahoo's answer → one date per share: the first one, estimates left out. Null when it is not a calendar. */
export function parseCalendar(json: unknown): ResultDate[] | null {
  const days = (json as { finance?: { result?: { earnings?: { timestampString?: string; records?: Row[] }[] } | null } } | null)?.finance?.result?.earnings;
  if (!Array.isArray(days)) return null;
  const first = new Map<string, ResultDate>();
  for (const d of days) {
    const date = d.timestampString ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    for (const r of d.records ?? []) {
      if (!r.ticker || r.dateIsEstimate !== false) continue;
      const old = first.get(r.ticker);
      if (old && old.date <= date) continue;
      first.set(r.ticker, { ticker: r.ticker, date, when: r.startDateTimeType === 'BMO' ? 'before' : r.startDateTimeType === 'AMC' ? 'after' : null });
    }
  }
  return [...first.values()].sort((a, b) => a.date.localeCompare(b.date));
}

async function getJson(url: string): Promise<unknown> {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function readResults(tickers: string[]): Promise<ResultDate[] | null> {
  const start = Math.floor(Date.now() / DAY) * DAY;
  const batches: string[][] = [];
  for (let i = 0; i < tickers.length; i += BATCH) batches.push(tickers.slice(i, i + BATCH));
  try {
    const read = await Promise.all(batches.map(async (b) => parseCalendar(await getJson(
      `${CALENDAR}?countPerDay=100&modules=earnings&startDate=${start}&endDate=${start + AHEAD * DAY}&tickersFilter=${b.map(encodeURIComponent).join(',')}`))));
    // A batch missing would show companies as « without a date »: all or nothing.
    return read.every((r) => r !== null) ? read.flatMap((r) => r!) : null;
  } catch { return null; }
}

export async function handleAgenda(input: unknown): Promise<{ status: number; json: unknown }> {
  const asked = (input as { tickers?: unknown } | null)?.tickers;
  const tickers = [...new Set((Array.isArray(asked) ? asked : []).filter((t): t is string => typeof t === 'string' && /^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(t)))].slice(0, MAX);
  const [results, official] = await Promise.all([readResults(tickers), getJson(OFFICIAL).catch(() => null)]);
  return { status: 200, json: { results, official } };
}
