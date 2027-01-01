import type { AppState, BrokerOrder, Snapshot } from '@/types';
import type { NetWorthSnapshot } from '@/localSnapshots';
import { realizedGains } from '@/realized';
import { dividendEur } from '@/returnRate';

/**
 * « Évolution du patrimoine » between two recorded days: post by post (objets de valeur included),
 * and the change split in two: what the investments really earned, and the rest (money added, or
 * accounts and lines typed into the app).
 */
export type PostKey = 'savings' | 'investments' | 'valuables' | 'realEstate' | 'employeeSavings' | 'loans';
export const POSTS: { key: PostKey; label: string }[] = [
  { key: 'savings', label: 'Épargne' },
  { key: 'investments', label: 'Investissements' },
  { key: 'valuables', label: 'Objets de valeur' },
  { key: 'realEstate', label: 'Immobilier (net du crédit)' },
  { key: 'employeeSavings', label: 'Épargne salariale' },
  { key: 'loans', label: 'Autres crédits' },
];

/** A post of a day; the objets de valeur of the days recorded before they were kept apart are what the total has more. */
export function postOf(s: NetWorthSnapshot, k: PostKey): number {
  if (k !== 'valuables') return s[k] || 0;
  if (typeof s.valuables === 'number') return s.valuables;
  const rest = s.total - (s.savings || 0) - (s.investments || 0) - (s.realEstate || 0) - (s.employeeSavings || 0) - (s.loans || 0);
  return Math.abs(rest) < 0.5 ? 0 : rest;
}

/** The day asked, or the last day recorded before it (the app records a day only when it is opened). */
export const at = <T extends { date: string }>(rows: T[], d: string): T | undefined => [...rows].reverse().find((s) => s.date <= d) ?? rows[0];

const DAY = 864e5;
export type PeriodKey = '1w' | '1m' | '6m' | '1y' | 'all';
export function periodFrom(key: PeriodKey, last: string, first: string): string {
  if (key === 'all') return first;
  const d = new Date(`${last}T12:00:00Z`);
  if (key === '1w') d.setUTCDate(d.getUTCDate() - 7);
  else d.setUTCMonth(d.getUTCMonth() - (key === '1m' ? 1 : key === '6m' ? 6 : 12));
  const iso = d.toISOString().slice(0, 10);
  return iso < first ? first : iso;
}

/**
 * What the investments earned from day a to day b: change of (value − money put in) of the broker accounts,
 * plus the gains of the sales and the dividends noted in between. Added up day by day, so that a day when lines were
 * typed in (with the gain they already had) can be left out. Deposits count for nothing.
 */
export function investGain(state: InvestState, pf: Snapshot[], from: string, to: string): number | null {
  return investReturn(state, pf, from, to)?.gain ?? null;
}

type InvestState = Pick<AppState, 'brokerOrders' | 'dividends'> & Partial<Pick<AppState, 'brokerEnvelopes'>>;

/**
 * `gain`: see `investGain`. `pct`: the same gains day after day, each over the money that was there that day (what came in
 * included), then chained: money that arrives during the period, or lines typed in, never swell nor shrink it.
 * Null when there was nothing invested.
 */
export function investReturn(state: InvestState, pf: Snapshot[], from: string, to: string): { gain: number; pct: number | null } | null {
  const a = at(pf, from), b = at(pf, to);
  if (!a || !b || a.date >= b.date) return null;
  const upTo = (d: string) => realizedGains({ brokerOrders: state.brokerOrders.filter((o) => o.date <= d) }).total;
  const days = pf.filter((s) => s.date >= a.date && s.date <= b.date);
  let total = 0, index = 1, counted = false, soldBefore = upTo(a.date);
  for (let i = 1; i < days.length; i++) {
    const p = days[i - 1], n = days[i];
    const inside = (d: string) => d > p.date && d <= n.date;
    const sold = upTo(n.date);
    const realized = sold - soldBefore;
    soldBefore = sold;
    const divs = (state.dividends ?? []).filter((d) => inside(d.date)).reduce((s, d) => s + dividendEur(d, state.brokerEnvelopes), 0);
    const gain = (n.value - n.cost) - (p.value - p.cost) + realized + divs;
    const paidIn = state.brokerOrders.filter((o) => isCash(o) && !o.initial && inside(o.date)).reduce((s, o) => s + cashIn(o), 0);
    // Cost that no sale, dividend or noted deposit explains: money put in by hand, or lines typed into the app.
    if (isMarket(gain, n.cost - p.cost - realized - divs - paidIn, p, n)) {
      total += gain;
      const base = p.value + Math.max(0, n.value - p.value - gain);
      if (base > 1) { index *= Math.max(0, 1 + gain / base); counted = true; }
    }
  }
  return { gain: total, pct: counted ? (index - 1) * 100 : null };
}

const isCash = (o: BrokerOrder) => o.ticker === 'DEPOT' || o.ticker === 'DCA';
const cashIn = (o: BrokerOrder) => (o.side === 'sell' || /^retrait/i.test(o.name) ? -1 : 1) * o.qty * o.price;

/**
 * Whether the gain between two recorded days comes from the markets, however large, or from lines typed into the app
 * with the gain they already had (bought long before the first recorded day): not earned over the period.
 * `typed`: change of the money put in that nothing noted in the app explains.
 */
function isMarket(gain: number, typed: number, p: Snapshot, n: Snapshot): boolean {
  // Nothing typed: a fall or a rise of any size is real.
  if (Math.abs(typed) <= Math.max(1, 0.001 * n.value)) return true;
  // A line typed in cannot bring a loss larger than what it cost: beyond, the markets fell.
  if (typed > 0 && -gain > typed) return true;
  // An account or a line deleted without its sales takes its gain or loss away: the markets did nothing.
  if (typed < -0.005 * Math.max(p.value, n.value)) return false;
  const days = Math.max(1, (Date.parse(n.date) - Date.parse(p.date)) / DAY);
  return Math.abs(gain) <= Math.abs(p.value) * (Math.abs(typed) > 0.005 * n.value ? 0.04 : 0.08) * Math.sqrt(days);
}

/**
 * First day the history can be read from: the accounts are typed in over the first days, and each one makes the
 * total jump. The last jump of more than 10 % during the first month ends that setup. What the markets did (`pf`: the
 * lines moved, no money was put in) is no setup.
 */
export function trackingStart(rows: { date: string; total: number }[], pf: Snapshot[] = []): string {
  if (!rows.length) return '';
  const limit = Date.parse(rows[0].date) + 30 * DAY;
  let start = rows[0].date;
  const lines = new Map(pf.map((s) => [s.date, s]));
  for (let i = 1; i < rows.length && Date.parse(rows[i].date) <= limit; i++) {
    const a = rows[i - 1].total, b = rows[i].total;
    const p = lines.get(rows[i - 1].date), n = lines.get(rows[i].date);
    const market = p && n && Math.abs(n.cost - p.cost) <= Math.max(1, 0.001 * n.value) ? n.value - p.value : 0;
    if (Math.abs(b - a - market) > 0.1 * Math.max(Math.abs(a), Math.abs(b))) start = rows[i].date;
  }
  return start;
}

/** Posts the markets do not move from one day to the next: a large change is something typed into the app. */
const TYPED: PostKey[] = ['realEstate', 'valuables', 'employeeSavings', 'loans'];

/**
 * The days the curve can be read on. A property (or objects, a loan…) typed in, corrected or deleted during the first month
 * makes the total jump: it is counted from the first day, as it was already owned, instead of hiding the days before it.
 * The other jumps still end the setup (`trackingStart`), measured on the totals as recorded: a large
 * property would hide them. `all`: the days of the setup too. `carried`: last day whose figures were completed that way.
 */
export function settled(rows: NetWorthSnapshot[], pf: Snapshot[] = []): { days: NetWorthSnapshot[]; all: NetWorthSnapshot[]; carried: string } {
  const out = rows.map((r) => ({ ...r }));
  let carried = '', start = rows[0]?.date ?? '';
  if (!rows.length) return { days: out, all: out, carried };
  const limit = Date.parse(rows[0].date) + 30 * DAY;
  for (let i = 1; i < rows.length && Date.parse(rows[i].date) <= limit; i++) {
    const a = rows[i - 1], b = rows[i];
    if (trackingStart([a, b], pf) === a.date) continue;
    const moves = TYPED.map((k) => ({ k, by: postOf(b, k) - postOf(a, k) })).filter((m) => Math.abs(m.by) >= 0.5);
    const by = moves.reduce((s, m) => s + m.by, 0);
    // What is left once the typed posts are set aside is still a jump: accounts were typed in too.
    if (!moves.length || trackingStart([{ date: a.date, total: a.total + by }, b], pf) !== a.date
      || trackingStart([a, { date: b.date, total: b.total - by }], pf) !== a.date) { start = b.date; continue; }
    for (const r of out.slice(0, i)) {
      for (const m of moves) r[m.k] = postOf(r, m.k) + m.by;
      r.total += by;
    }
    carried = a.date;
  }
  return { days: out.filter((r) => r.date >= start), all: out, carried: carried >= start ? carried : '' };
}

/** No % while the history is under a month old from its first day: it would count what was typed as a gain. */
export const showPct = (first: string, from: string) => (new Date(from).getTime() - new Date(first).getTime()) / DAY >= 30;

/**
 * What the investments earned since the start of the month (sales, dividends and the rise or fall of the lines),
 * money put in left out. From the last day recorded before the month, or the first day of the history
 * (`notBefore`: the day the accounts were all typed in, see `trackingStart`).
 */
export function gainThisMonth(state: Pick<AppState, 'brokerOrders' | 'dividends'> & Partial<Pick<AppState, 'brokerEnvelopes'>>, pf: Snapshot[], today = new Date(), notBefore = ''): { gain: number; since: string } | null {
  if (!pf.length) return null;
  const monthStart = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
  const before = pf.filter((s) => s.date < monthStart).at(-1);
  const start = before?.date ?? pf.find((s) => s.date >= monthStart)?.date;
  const late = !!start && start < notBefore;
  const from = late ? pf.find((s) => s.date >= notBefore)?.date : start;
  const last = pf.at(-1)!.date;
  if (!from || from >= last) return null;
  const gain = investGain(state, pf, from, last);
  return gain === null ? null : { gain, since: before && !late ? monthStart : from };
}
