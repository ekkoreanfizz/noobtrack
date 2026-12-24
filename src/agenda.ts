import { SECTORS } from '@/sectorFunds';
import { BIG, type Followed } from '@/agendaCompanies';

/** Logic of « Agenda »: the coming decisions on rates, figures of the economy and results of companies. */
export interface OfficialEvent { date: string; kind: 'taux' | 'eco'; name: string; when: string }
export interface ResultDate { ticker: string; date: string; when: 'before' | 'after' | null }
/** agenda.json. `results`: dates read on a company's own site, they win over Yahoo's. */
export interface Official { updated: string; events: OfficialEvent[]; results: ResultDate[] }
export interface AgendaEvent { date: string; kind: 'taux' | 'eco' | 'resultats'; name: string; when: string; ticker?: string; sector?: string | null; tie?: Followed['tie'] }
export type AgendaFilter = 'tout' | 'eco' | 'resultats' | 'miens';

const isDay = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
const at = (iso: string) => new Date(`${iso}T12:00:00`);
export const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const daysTo = (iso: string, today: string) => Math.round((at(iso).getTime() - at(today).getTime()) / 864e5);
export const inDays = (iso: string, today: string) => { const n = daysTo(iso, today); return n <= 0 ? 'aujourd’hui' : n === 1 ? 'demain' : `dans ${n} jours`; };
export const mondayOf = (iso: string) => { const d = at(iso); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoOf(d); };

/** What was read on GitHub, if it is well formed. */
export function validOfficial(v: unknown): Official | null {
  const o = v as Partial<Official> | null;
  if (!o || !isDay(o.updated) || !Array.isArray(o.events)) return null;
  const events = o.events.filter((e) => isDay(e?.date) && (e.kind === 'taux' || e.kind === 'eco') && typeof e.name === 'string' && typeof e.when === 'string');
  if (!events.length) return null;
  return { updated: o.updated, events, results: (Array.isArray(o.results) ? o.results : []).filter((r) => isDay(r?.date) && typeof r.ticker === 'string') };
}

/** The big companies, then the user's shares that are not among them. */
export function followedOf(own: { ticker: string; name: string; sector?: string | null; tie: 'mine' | 'watch' }[]): Followed[] {
  const list = new Map(BIG.map((c) => [c.ticker, c]));
  for (const o of own) {
    const ticker = o.ticker.toUpperCase();
    // Same company quoted elsewhere (Novo Nordisk in Copenhagen or New York): the user's line takes its place.
    const twin = [...list.values()].find((c) => !c.tie && c.ticker !== ticker && o.name.toLowerCase().startsWith(c.name.replace(/ \(.*/, '').toLowerCase()));
    const big = list.get(ticker) ?? twin;
    if (twin && big === twin) list.delete(twin.ticker);
    if (big?.tie === 'mine') continue;
    list.set(ticker, big ? { ...big, ticker, tie: o.tie } : { ticker, name: o.name, sector: o.sector && SECTORS[o.sector] ? o.sector : null, tie: o.tie });
  }
  return [...list.values()];
}

function whenOf(r: ResultDate): string {
  const place = r.ticker.includes('.') ? '' : ' de Wall Street';
  return r.when === 'before' ? `avant l’ouverture${place}` : r.when === 'after' ? `après la clôture${place}` : '';
}
const RANK = { taux: 0, eco: 1, resultats: 2 };

/** Everything from today on, day by day; and the companies without a date (null while Yahoo has not been read). */
export function buildAgenda(official: Official, results: ResultDate[] | null, followed: Followed[], today: string): { events: AgendaEvent[]; undated: Followed[] | null } {
  const dates = new Map<string, ResultDate>();
  for (const r of [...(results ?? []), ...official.results]) if (r.date >= today) dates.set(r.ticker, r);
  const events: AgendaEvent[] = official.events.filter((e) => e.date >= today).map((e) => ({ ...e }));
  for (const c of followed) {
    const r = dates.get(c.ticker);
    if (r) events.push({ date: r.date, kind: 'resultats', name: c.name, when: whenOf(r), ticker: c.ticker, sector: c.sector, tie: c.tie });
  }
  events.sort((a, b) => a.date.localeCompare(b.date) || RANK[a.kind] - RANK[b.kind] || Number(!a.tie) - Number(!b.tie) || a.name.localeCompare(b.name));
  return { events, undated: results ? followed.filter((c) => !dates.has(c.ticker)) : null };
}

export const filterAgenda = (events: AgendaEvent[], f: AgendaFilter) =>
  events.filter((e) => (f === 'eco' ? e.kind !== 'resultats' : f === 'resultats' ? e.kind === 'resultats' : f === 'miens' ? !!e.tie : true));

/** Weeks (their Monday) → days → events. */
export function byWeek(events: AgendaEvent[]): { monday: string; days: { date: string; events: AgendaEvent[] }[] }[] {
  const weeks: ReturnType<typeof byWeek> = [];
  for (const e of events) {
    const monday = mondayOf(e.date);
    if (weeks.at(-1)?.monday !== monday) weeks.push({ monday, days: [] });
    const days = weeks.at(-1)!.days;
    if (days.at(-1)?.date !== e.date) days.push({ date: e.date, events: [] });
    days.at(-1)!.events.push(e);
  }
  return weeks;
}

/** Results sector by sector, the first to publish first. */
export function bySector(events: AgendaEvent[], undated: Followed[] | null): { sector: string; list: AgendaEvent[]; undated: string[] }[] {
  return Object.keys(SECTORS).map((sector) => ({
    sector, list: events.filter((e) => e.kind === 'resultats' && e.sector === sector), undated: (undated ?? []).filter((c) => c.sector === sector).map((c) => c.name),
  })).filter((s) => s.list.length || s.undated.length).sort((a, b) => (a.list[0]?.date ?? '9').localeCompare(b.list[0]?.date ?? '9'));
}
