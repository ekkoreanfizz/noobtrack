/** Scores of large companies (scores.json) and the day's news (actualite.json), checked before being shown. */
import { isoLocal } from '@/format';

export interface Source { text: string; source: string; url: string }
/** `read`: the day it was last checked. `next`: what to watch, with its date when known. */
export interface Analysis { read: string; does: string; helps: Source[]; warns: Source[]; next: { date: string | null; text: string } }
export interface CompanyScore {
  symbol: string; name: string; country: string; sector: string;
  /** Out of 100. Null when the accounts do not allow it. */
  global: number; long: number | null; short: number | null; basics: number | null; growth: number | null; price: number | null;
  verdict: string; good: string[]; bad: string[]; check: string[]; why: Source[];
  /** Written by reading its results and announcements; only for some companies. */
  analysis: Analysis | null;
}
export interface Scores { date: string; list: CompanyScore[] }
export type Trend = -1 | 0 | 1;
export interface IndexTrend { name: string; place: string; short: Trend; mid: Trend; long: Trend }
export interface NewsItem extends Source { title: string }
/** `time`: « 9 h 52 », when it was written, if the file says it. */
export interface NewsEdition { date: string; time: string | null; title: string; summary: string; day: NewsItem[] }
/** The last news written, and `other`, the one before it: the morning's beside the evening's. Null in a file that does not say it. No news in `day`: nothing new since the one before, its summary says it. */
export interface DayNews extends NewsEdition { background: NewsItem[]; indices: IndexTrend[]; other: NewsEdition | null }

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown): v is string => typeof v === 'string';
const web = (v: unknown): v is string => str(v) && v.startsWith('https://');
const mark = (v: unknown) => (typeof v === 'number' && v >= 0 && v <= 100 ? Math.round(v) : null);
const rows = (v: unknown): unknown[][] => (Array.isArray(v) ? v.filter(Array.isArray) : []);

const sources = (v: unknown): Source[] => rows(v).flatMap(([text, source, url]) => (str(text) && str(source) && web(url) ? [{ text, source, url }] : []));
function parseAnalysis(v: unknown): Analysis | null {
  if (!Array.isArray(v)) return null;
  const [read, does, plus, minus, next] = v as unknown[];
  const helps = sources(plus), warns = sources(minus), [date, text] = Array.isArray(next) ? (next as unknown[]) : [];
  if (!str(read) || !DATE.test(read) || !str(does) || !str(text) || !helps.length || !warns.length) return null;
  return { read, does, helps, warns, next: { date: str(date) && DATE.test(date) ? date : null, text } };
}

/** The file's own words for two sectors, shown under the name used everywhere else in the app. */
const SECTOR_NAME: Record<string, string> = { 'Conso. plaisir': 'Conso. cyclique', 'Conso. courante': 'Conso. de base' };

/** Null when the file is not the one expected; a line that is not right is left out. */
export function parseScores(json: unknown): Scores | null {
  const j = json as { v?: number; date?: unknown; phrases?: unknown; titres?: unknown } | null;
  if (j?.v !== 1 || !str(j.date) || !DATE.test(j.date) || !Array.isArray(j.phrases)) return null;
  const said = j.phrases as unknown[];
  const words = (v: unknown) => (Array.isArray(v) ? v.map((i) => said[i as number]).filter(str) : []);
  const list: CompanyScore[] = [];
  for (const [symbol, name, country, sector, g, lt, kt, fo, cr, va, av, pf, pm, vf, why, analysis] of rows(j.titres)) {
    const global = mark(g);
    if (!str(symbol) || !str(name) || !str(country) || !str(sector) || global === null) continue;
    list.push({ symbol, name, country, sector: SECTOR_NAME[sector] ?? sector, global, long: mark(lt), short: mark(kt), basics: mark(fo), growth: mark(cr), price: mark(va),
      verdict: words([av])[0] ?? '', good: words(pf), bad: words(pm), check: words(vf),
      why: sources(why), analysis: parseAnalysis(analysis) });
  }
  return list.length ? { date: j.date, list } : null;
}

const news = (v: unknown): NewsItem[] => rows(v).flatMap(([title, text, source, url]) => (str(title) && str(text) && str(source) && web(url) ? [{ title, text, source, url }] : []));
const trend = (v: unknown): v is Trend => v === -1 || v === 0 || v === 1;

function parseEdition(json: unknown): NewsEdition | null {
  const j = json as { date?: unknown; heure?: unknown; titre?: unknown; resume?: unknown; jour?: unknown } | null | undefined;
  if (!j || !str(j.date) || !DATE.test(j.date) || !str(j.titre) || !str(j.resume)) return null;
  return { date: j.date, time: str(j.heure) && /^\d{1,2} h \d{2}$/.test(j.heure) ? j.heure : null, title: j.titre, summary: j.resume, day: news(j.jour) };
}
/** Written before 14 h: the morning's. Without its hour, the evening's (the only one written at first). */
export const isMorning = (e: NewsEdition) => e.time !== null && parseInt(e.time, 10) < 14;
/** « Ce matin », « Hier soir », « Vendredi soir »: which news it is, seen from `today`. */
export function editionName(e: NewsEdition, today: string): string {
  const days = Math.round((Date.parse(today) - Date.parse(e.date)) / 86400000), part = isMorning(e) ? 'matin' : 'soir';
  if (days <= 0) return `Ce ${part}`;
  if (days === 1) return `Hier ${part}`;
  const day = new Date(`${e.date}T12:00:00`).toLocaleDateString('fr-FR', days < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long' });
  return `${day[0].toUpperCase()}${day.slice(1)} ${part}`;
}

/** What to say when nothing was written today yet: never « rien de nouveau », which only the one who looked can say. */
export function newsNote(last: NewsEdition, now: Date): string | null {
  if (last.date >= isoLocal(now)) return null;
  return now.getHours() < 11 ? 'L’actualité de ce matin est écrite vers 10 h. En attendant, voici la dernière.' : 'Aucune actualité n’a été écrite ce matin. Voici la dernière.';
}

export function parseDayNews(json: unknown): DayNews | null {
  const j = json as { v?: number; fond?: unknown; indices?: unknown; autre?: unknown } | null;
  const last = j?.v === 1 ? parseEdition(j) : null;
  if (!j || !last) return null;
  const other = parseEdition(j.autre);
  return { ...last, other: other && isMorning(other) !== isMorning(last) ? other : null, background: news(j.fond),
    indices: rows(j.indices).flatMap(([name, place, short, mid, long]) => (str(name) && str(place) && trend(short) && trend(mid) && trend(long) ? [{ name, place, short, mid, long }] : [])) };
}

export type ScoreKey = 'global' | 'long' | 'short' | 'basics' | 'growth' | 'price';
export const SCORE_NAMES: Record<ScoreKey, string> = { global: 'Générale', long: 'Long terme', short: 'Élan du mois', basics: 'Fondamentaux', growth: 'Croissance', price: 'Prix face aux gains' };
export const SCORE_HELP: Record<ScoreKey, string> = {
  global: 'Note sur 100 : fondamentaux 40 %, croissance 20 %, prix 20 %, graphique 20 %. Moins de 8 points d’écart entre deux entreprises ne veut rien dire.',
  long: 'La qualité et le prix de l’entreprise, sans regarder le graphique : fondamentaux pour la moitié, croissance et prix pour un quart chacun.',
  short: 'L’élan du cours et le risque de secousse dans le mois. Il ne dit pas si l’action va monter.',
  basics: 'Bénéfice en vrai cash, dette, nombre d’actions et marge. Pour une banque ou un assureur : ce qu’elle gagne sur l’argent des actionnaires.',
  growth: 'Rythme des ventes et du bénéfice sur les dernières années.',
  price: 'Le cours face au bénéfice et au cash d’aujourd’hui. L’onglet « Prix » compare l’action à son propre passé : les deux peuvent dire autre chose.',
};
export const toneOf = (v: number | null): 'good' | 'mid' | 'bad' | 'none' => (v === null ? 'none' : v >= 67 ? 'good' : v >= 34 ? 'mid' : 'bad');
/** The sentence on top of a sheet: the company only. Its price and its chart have their own tabs. */
export const shortVerdict = (v: string) => `${v.replace(/\.$/, '').split(/, |\. | et (?=prix|cours)/).filter((x) => !/^(prix|cours|donc|C['’]est|son cash)/.test(x)).join(', ')}.`;
/** What is about the price or the chart is left to their tabs. */
const ELSEWHERE = /\bprix\b|\bcours\b|se paie|L['’]action (bouge|est plutôt calme)/i;
export const companyPhrases = (c: CompanyScore) => ({ good: c.good.filter((t) => !ELSEWHERE.test(t)), bad: c.bad.filter((t) => !ELSEWHERE.test(t)) });
/** What sets a company apart in a list: its least common strength and its least common weakness, not the same sentence for all. */
export function factsOf(list: CompanyScore[]): (c: CompanyScore) => string {
  const seen = new Map<string, number>();
  for (const c of list) for (const t of [...c.good, ...c.bad]) seen.set(t, (seen.get(t) ?? 0) + 1);
  const rare = (l: string[]) => [...l].sort((a, b) => (seen.get(a) ?? 0) - (seen.get(b) ?? 0));
  return (c) => {
    const p = companyPhrases(c), good = rare(p.good), bad = rare(p.bad);
    return [good[0], bad[0] ?? good[1]].filter(Boolean).join(' ') || `${c.verdict.split('. ')[0].replace(/\.$/, '')}.`;
  };
}
/** The points each part brings to the score, out of what it can bring; they add up to it. Null when a part has no score of its own. */
export interface Part { key: 'basics' | 'growth' | 'price' | 'chart'; name: string; points: number; max: number; about: string }
export function partsOf(c: CompanyScore): Part[] | null {
  if (c.basics === null || c.growth === null || c.price === null) return null;
  const raw = [c.basics * 0.4, c.growth * 0.2, c.price * 0.2], known = raw.map(Math.round), chart = c.global - known[0] - known[1] - known[2];
  /* The file does not give the part of the chart: it is what is left. The other parts take the rounding when it does not fit. */
  if (chart < -2 || chart > 22) return null;
  const left = Math.max(0, Math.min(20, chart));
  known[0] += chart - left;
  const bank = /société financière/.test(c.verdict);
  return [
    { key: 'basics', name: 'Fondamentaux', points: known[0], max: 40, about: bank ? 'Ce qu’elle gagne sur l’argent des actionnaires, et la régularité de ses gains.' : 'Bénéfice en vrai cash, dette, nombre d’actions et marge.' },
    { key: 'growth', name: 'Croissance', points: known[1], max: 20, about: 'Rythme des ventes et du bénéfice sur les dernières années.' },
    { key: 'price', name: 'Prix', points: known[2], max: 20, about: 'Le cours face au bénéfice et au cash d’aujourd’hui. L’onglet « Prix », lui, compare l’action à son propre passé.' },
    { key: 'chart', name: 'Graphique', points: left, max: 20, about: 'Le cours face à ses moyennes de 10 mois et 10 semaines, et son chemin sur un an.' },
  ];
}
/** « elle perd surtout des points sur le graphique et le prix »: where more than half of a part is missing, the largest first. */
export function lostOn(parts: Part[]): string {
  const NAME = { basics: 'les fondamentaux', growth: 'la croissance', price: 'le prix', chart: 'le graphique' };
  const low = parts.filter((p) => p.points < p.max / 2).sort((a, b) => b.max - b.points - (a.max - a.points)).slice(0, 2).map((p) => NAME[p.key]);
  return low.length ? `elle perd surtout des points sur ${low.join(' et ')}` : 'aucune partie ne la tire vraiment vers le bas';
}
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export interface Filter { text: string; country: string; sector: string; sort: ScoreKey }
/** Every word asked must be in the name, the symbol, the country or the sector. */
export function findCompanies(list: CompanyScore[], f: Filter): CompanyScore[] {
  const asked = plain(f.text).split(/\s+/).filter(Boolean);
  const by = (c: CompanyScore) => c[f.sort] ?? -1;
  return list.filter((c) => (!f.country || c.country === f.country) && (!f.sector || c.sector === f.sector)
    && (!asked.length || ((all) => asked.every((w) => all.includes(w)))(plain(`${c.name} ${c.symbol} ${c.country} ${c.sector}`))))
    .sort((a, b) => by(b) - by(a) || b.global - a.global || a.name.localeCompare(b.name, 'fr'));
}
