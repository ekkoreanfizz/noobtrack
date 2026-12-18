import type { Candle } from '@/priceStats';

/**
 * « Où va l'argent en ce moment »: how each sector did against the whole market, from a fund that follows
 * the sector (prices read on Yahoo Finance, checked in December 2026). `app` = the app's sector name, to show
 * the user's own share of it. Europe: iShares STOXX Europe 600 sector funds (Xetra); United States: SPDR sector funds.
 */
export interface SectorFund { ticker: string; label: string; app: string; defensive: boolean }
export const ZONES = {
  europe: {
    label: 'Europe', market: 'EXSA.DE', marketLabel: 'STOXX Europe 600',
    funds: [
      { ticker: 'EXV3.DE', label: 'Tech', app: 'Technologie', defensive: false },
      { ticker: 'EXV1.DE', label: 'Banques', app: 'Finance', defensive: false },
      { ticker: 'EXH1.DE', label: 'Énergie (pétrole, gaz)', app: 'Énergie', defensive: false },
      { ticker: 'EXV4.DE', label: 'Santé', app: 'Santé', defensive: true },
      { ticker: 'EXV5.DE', label: 'Automobile', app: 'Conso. cyclique', defensive: false },
      { ticker: 'EXH4.DE', label: 'Industrie', app: 'Industrie', defensive: false },
      { ticker: 'EXH9.DE', label: 'Services publics (électricité, eau)', app: 'Services publics', defensive: true },
      // 1.6.1: the other STOXX Europe 600 sectors (iShares funds listed on Xetra, the 19 sector ISINs DE000A0…).
      { ticker: 'EXH2.DE', label: 'Services financiers (gestion, Bourse)', app: 'Finance', defensive: false },
      { ticker: 'EXH5.DE', label: 'Assurance', app: 'Finance', defensive: false },
      { ticker: 'EXH8.DE', label: 'Distribution (magasins)', app: 'Conso. cyclique', defensive: false },
      { ticker: 'EXV9.DE', label: 'Voyages et loisirs', app: 'Conso. cyclique', defensive: false },
      { ticker: 'EXH3.DE', label: 'Alimentation et boissons', app: 'Conso. de base', defensive: true },
      { ticker: 'EXH7.DE', label: 'Biens de consommation (luxe, beauté, hygiène)', app: 'Conso. de base', defensive: false },
      { ticker: 'EXV8.DE', label: 'Construction et matériaux', app: 'Industrie', defensive: false },
      { ticker: 'EXV6.DE', label: 'Matières premières (mines)', app: 'Matériaux', defensive: false },
      { ticker: 'EXV7.DE', label: 'Chimie', app: 'Matériaux', defensive: false },
      { ticker: 'EXV2.DE', label: 'Télécoms', app: 'Communication', defensive: true },
      { ticker: 'EXH6.DE', label: 'Médias', app: 'Communication', defensive: false },
      { ticker: 'EXI5.DE', label: 'Immobilier', app: 'Immobilier', defensive: true },
    ] as SectorFund[],
  },
  us: {
    label: 'États-Unis', market: '^GSPC', marketLabel: 'S&P 500',
    funds: [
      { ticker: 'XLK', label: 'Tech', app: 'Technologie', defensive: false },
      { ticker: 'XLF', label: 'Finance', app: 'Finance', defensive: false },
      { ticker: 'XLE', label: 'Énergie', app: 'Énergie', defensive: false },
      { ticker: 'XLV', label: 'Santé', app: 'Santé', defensive: true },
      { ticker: 'XLY', label: 'Conso (voitures, loisirs, commerce)', app: 'Conso. cyclique', defensive: false },
      { ticker: 'XLP', label: 'Conso de base (alimentation, hygiène)', app: 'Conso. de base', defensive: true },
      { ticker: 'XLI', label: 'Industrie', app: 'Industrie', defensive: false },
      { ticker: 'XLB', label: 'Matériaux', app: 'Matériaux', defensive: false },
      { ticker: 'XLU', label: 'Services publics', app: 'Services publics', defensive: true },
      { ticker: 'XLRE', label: 'Immobilier', app: 'Immobilier', defensive: true },
      { ticker: 'XLC', label: 'Communication', app: 'Communication', defensive: false },
    ] as SectorFund[],
  },
} as const;
export type Zone = keyof typeof ZONES;
/** `days: 1` = the day's session: the last price against the close of the session before. */
export const PERIODS = [{ days: 1, label: 'Aujourd’hui', long: 'Aujourd’hui' }, { days: 7, label: '1 sem.', long: 'Sur une semaine' }, { days: 30, label: '1 mois', long: 'Sur un mois' }, { days: 91, label: '3 mois', long: 'Sur 3 mois' }] as const;
const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
/** The words of the period in the sentence; for the day, « Lors de la séance de vendredi » when the market is closed today. */
export function periodWords(days: number, lastDay: string, today = new Date()): string {
  const p = PERIODS.find((x) => x.days === days) ?? PERIODS[2];
  if (days !== 1) return p.long;
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return lastDay === iso ? 'Aujourd’hui' : `Lors de la séance de ${WEEKDAYS[new Date(`${lastDay}T12:00:00`).getDay()]}`;
}

/** Monday of the week of this day (ISO dates). */
export function mondayOf(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10);
}

/** Change in % since Monday: the last close against the last close before the Monday of its week (Friday's, usually). */
export function changeSinceMonday(pts: Candle[]): { pct: number; from: string; to: string; monday: string } | null {
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  const monday = mondayOf(last.date);
  let i = pts.length - 1;
  while (i > 0 && pts[i].date >= monday) i--;
  if (pts[i].date >= monday) return null;
  return { pct: (last.close / pts[i].close - 1) * 100, from: pts[i].date, to: last.date, monday };
}

/** Change in % between the last close and the last close at least `days` days before it (null if too short). */
export function changeOverDays(pts: Candle[], days: number): { pct: number; from: string; to: string } | null {
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  const limit = new Date(new Date(last.date).getTime() - days * 86400000).toISOString().slice(0, 10);
  let i = pts.length - 1;
  while (i > 0 && pts[i].date > limit) i--;
  if (pts[i].date > limit) return null;
  return { pct: (last.close / pts[i].close - 1) * 100, from: pts[i].date, to: last.date };
}

export interface SectorRow extends SectorFund { pct: number; gap: number; /** A big sector made of several funds (Europe): its funds, best first. */ members?: SectorRow[] }
export interface Rotation { rows: SectorRow[]; market: number; from: string; to: string; missing: string[] }

/** Each sector's change minus the market's, best first. */
export function rotation(zone: Zone, days: number, candles: Record<string, Candle[] | undefined>): Rotation | null {
  const z = ZONES[zone];
  const m = changeOverDays(candles[z.market] ?? [], days);
  if (!m) return null;
  const rows: SectorRow[] = [];
  const missing: string[] = [];
  for (const f of z.funds) {
    const c = changeOverDays(candles[f.ticker] ?? [], days);
    if (c) rows.push({ ...f, pct: c.pct, gap: c.pct - m.pct }); else missing.push(f.label);
  }
  if (rows.length < 3) return null;
  return { rows: rows.sort((a, b) => b.gap - a.gap), market: m.pct, from: m.from, to: m.to, missing };
}

/**
 * 1.6.3: the same 11 big sectors on both sides (those of the SPDR funds). In Europe a big sector made of several
 * iShares funds gets the simple average of their changes (each fund counts the same: their sizes are not known
 * here), and its funds are kept as `members` to unfold.
 */
export function groupRotation(r: Rotation): Rotation {
  const canon = new Map(ZONES.us.funds.map((f) => [f.app, f]));
  const byApp = new Map<string, SectorRow[]>();
  for (const x of r.rows) byApp.set(x.app, [...(byApp.get(x.app) ?? []), x]);
  const rows: SectorRow[] = [...byApp].map(([app, list]) => {
    if (list.length === 1 && !canon.has(app)) return list[0];
    const c = canon.get(app);
    const pct = list.reduce((s, x) => s + x.pct, 0) / list.length;
    const gap = list.reduce((s, x) => s + x.gap, 0) / list.length;
    return { ticker: list.length === 1 ? list[0].ticker : `groupe:${app}`, label: c?.label ?? list[0].label, app, defensive: c?.defensive ?? list[0].defensive,
      pct, gap, members: list.length > 1 ? [...list].sort((a, b) => b.gap - a.gap) : undefined };
  });
  return { ...r, rows: rows.sort((a, b) => b.gap - a.gap) };
}

/** The sector's name inside a sentence, with its article. */
const NAMED: Record<string, string> = {
  Tech: 'la Tech', Banques: 'les banques', Énergie: 'l’énergie', Santé: 'la santé', Automobile: 'l’automobile', Industrie: 'l’industrie',
  'Services publics': 'les services publics', Finance: 'la finance', Conso: 'la conso', 'Conso de base': 'la conso de base',
  Matériaux: 'les matériaux', Immobilier: 'l’immobilier', Communication: 'la communication',
  'Services financiers': 'les services financiers', Assurance: 'l’assurance', Distribution: 'la distribution', 'Voyages et loisirs': 'les voyages et loisirs',
  'Alimentation et boissons': 'l’alimentation', 'Biens de consommation': 'les biens de consommation', 'Construction et matériaux': 'la construction',
  'Matières premières': 'les matières premières', Chimie: 'la chimie', Télécoms: 'les télécoms', Médias: 'les médias',
};
export const lower = (label: string) => { const k = label.replace(/ \(.*\)$/, ''); return NAMED[k] ?? k.toLowerCase(); };
const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}` : names[0]);
const fmt = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1).replace('.', ',')}\u00a0%`;

/**
 * One sentence, fixed rules (no AI): the 2 sectors furthest ahead and behind (at least 1 point from the market),
 * and when the leaders are all « defensive » (health, utilities, staples, real estate), that the market plays safe.
 */
export function rotationSentence(r: Rotation, periodLong: string): string {
  const ahead = r.rows.filter((x) => x.gap >= 1).slice(0, 2);
  const behind = r.rows.filter((x) => x.gap <= -1).slice(-2).reverse();
  const short = (x: SectorRow) => lower(x.label);
  if (!ahead.length && !behind.length) return `${periodLong}, tous les secteurs suivent à peu près le marché (${fmt(r.market)}) : pas de rotation nette.`;
  const parts: string[] = [];
  if (ahead.length) parts.push(`${list(ahead.map(short))} ${ahead.length > 1 ? 'font' : 'fait'} mieux que le marché`);
  if (behind.length) parts.push(`${list(behind.map(short))} ${behind.length > 1 ? 'font' : 'fait'} moins bien`);
  const mood = ahead.length && ahead.every((x) => x.defensive) ? ' : le marché joue la prudence' : ahead.length && ahead.every((x) => !x.defensive) && behind.some((x) => x.defensive) ? ' : le marché reprend des risques' : '';
  const s = `${periodLong}, ${parts.join(' ; ')} (marché ${fmt(r.market)})${mood}.`;
  return s.charAt(0).toUpperCase() + s.slice(1);
}
