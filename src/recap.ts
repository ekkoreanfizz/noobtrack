import { believableDay, isManual, plausible } from '@/insurerQuotes';
import type { AppState, Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { computePositions } from '@/positions';
import { exposureOf, isFund } from '@/exposure';
import { continentOf } from '@/continents';
import { isCommodity } from '@/allocation';
import { fetchNativeBatch, fetchPricesBatch } from '@/services/priceService';
import { fr } from '@/format';
import { KIND_PHRASE, kindsOfDay, newsOfDay, type NewsLike } from '@/newsKind';

/** Daily recap: how the lines moved today, compared with their market. Worked out from prices only. */
export interface MarketIndex { id: string; label: string; changePercent: number | null; price: number | null; marketTime: string | null }
export interface DayQuote { pct: number; time: string | null; symbol: string | null }
export type Tag = 'suit' | 'mieux' | 'moins';
export interface RecapLine {
  key: string; name: string; value: number; pct: number; dayEur: number; symbol: string | null;
  bench: { id: string; label: string; pct: number } | null; tag: Tag | null; why: string;
  /** A fund or an ETF: its move comes from what it holds, no company news. */
  fund: boolean;
  /** Part of the day's move (sentence), added to the explanation. */
  weight: string;
}
export interface Recap { lines: RecapLine[]; dayEur: number; dayPct: number; covered: number; session: string | null }

/** Short company name: "Compagnie de Saint-Gobain S.A." → "Saint-Gobain", "EssilorLuxottica Société anonyme" → "EssilorLuxottica". */
export const cleanName = (name: string) => name
  .replace(/\b(soci[ée]t[ée] anonyme|s\.?a\.?|s\.?e\.?|se|sa|nv|n\.v\.|plc|inc\.?|corp\.?|corporation|ag)\b/gi, ' ')
  .replace(/^\s*compagnie (de |des |du )?/i, '').replace(/[.,]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim() || name;

export const keyOf = (p: { ticker: string; envelopeId: string }) => `${p.envelopeId}|${p.ticker}`;
const pctTxt = (v: number) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), 1)}\u00a0%`;

/** Daily change of each line (lines priced by hand are left out). */
export async function fetchDaily(state: AppState): Promise<Map<string, DayQuote>> {
  const holdingOf = (p: ComputedPosition) => state.holdings.find((h) => h.ticker === p.ticker && h.envelopeId === p.envelopeId);
  const manual = (p: ComputedPosition) => { const h = holdingOf(p); return !!h && isManual(state, h); };
  const positions = computePositions(state).filter((p) => p.qty > 0 && !manual(p));
  const usd = (p: ComputedPosition) => state.holdings.some((h) => h.ticker === p.ticker && h.envelopeId === p.envelopeId && h.currency === 'USD');
  const eur = positions.filter((p) => !usd(p)), us = positions.filter(usd);
  const [qm, nm] = await Promise.all([
    eur.length ? fetchPricesBatch(eur.map((p) => ({ ticker: p.ticker }))) : Promise.resolve(new Map()),
    us.length ? fetchNativeBatch(us.map((p) => p.ticker)) : Promise.resolve(new Map()),
  ]);
  const out = new Map<string, DayQuote>();
  for (const p of eur) {
    const q = qm.get(p.ticker);
    const h = holdingOf(p);
    if (q && typeof q.changePercent === 'number' && (!h || typeof q.price !== 'number' || plausible(state, h, q.price)) && believableDay(h, q.changePercent)) out.set(keyOf(p), { pct: q.changePercent, time: q.marketTime ?? null, symbol: q.resolvedSymbol ?? null });
  }
  for (const p of us) {
    const q = nm.get(p.ticker.toUpperCase());
    if (q && typeof q.changePercent === 'number') out.set(keyOf(p), { pct: q.changePercent, time: q.marketTime ?? null, symbol: q.resolvedSymbol ?? null });
  }
  return out;
}

/** Which market a line is compared with: its country (share) or where the fund invests. */
export function benchFor(h: Holding | undefined, name: string): string {
  if (isCommodity(h, name)) return 'gold';
  const c = exposureOf(h).countries;
  const share = (pred: (k: string) => boolean) => Object.entries(c).filter(([k]) => pred(k)).reduce((s, [, v]) => s + v, 0);
  if (share((k) => k === 'France') >= 60) return 'cac';
  if (share((k) => k === 'États-Unis') >= 60) return 'sp';
  if (share((k) => continentOf(k) === 'Europe') >= 60) return 'stoxx';
  return isFund(h) ? 'world' : share((k) => k === 'États-Unis') >= 50 ? 'sp' : 'world';
}

/** Moved like its market, better, or worse: a gap of more than 0.4 point and a third of the market's move. */
export function tagOf(pct: number, bench: number): Tag {
  const d = pct - bench;
  if (Math.abs(d) <= Math.max(0.4, Math.abs(bench) / 3)) return 'suit';
  return d > 0 ? 'mieux' : 'moins';
}

/** « monte », « baisse » or « est stable » (« 0,0 % » once rounded); `many`: the name is plural (« les bourses mondiales »). */
export const moveWord = (pct: number, many = false) => (Math.abs(pct) < 0.05 ? (many ? 'sont stables' : 'est stable') : pct > 0 ? (many ? 'montent' : 'monte') : many ? 'baissent' : 'baisse');

/** The market's name inside a sentence (« moins bien que le CAC 40 »). */
const THE: Record<string, string> = { cac: 'le CAC 40', stoxx: 'le Stoxx 600', sp: 'le S&P 500', nasdaq: 'le Nasdaq', world: 'les bourses mondiales (MSCI World)', gold: 'l’or' };
const the = (id: string, label: string) => THE[id] ?? label;

export const TAG_LABEL: Record<Tag, string> = { suit: 'suit le marché', mieux: 'mieux que son marché', moins: 'moins bien que son marché' };

export function buildRecap(positions: ComputedPosition[], holdings: Holding[], daily: Map<string, DayQuote>, indices: MarketIndex[]): Recap {
  const byId = new Map(indices.filter((i) => typeof i.changePercent === 'number').map((i) => [i.id, i]));
  const lines: RecapLine[] = [];
  for (const p of positions) {
    const q = daily.get(keyOf(p));
    if (!q || p.value <= 0) continue;
    const h = holdings.find((x) => x.ticker === p.ticker && x.envelopeId === p.envelopeId);
    const dayEur = p.value - p.value / (1 + q.pct / 100);
    const b = byId.get(benchFor(h, p.name));
    const bench = b ? { id: b.id, label: b.label, pct: b.changePercent! } : null;
    const tag = bench ? tagOf(q.pct, bench.pct) : null;
    const fund = isFund(h);
    const what = fund ? 'Le fonds' : 'L’action';
    let why = '';
    if (bench && tag === 'suit') why = moveWord(q.pct) === moveWord(bench.pct) ? `${what} ${moveWord(q.pct)} à peu près comme ${the(bench.id, bench.label)} (${pctTxt(bench.pct)}).`
      : `${what} reste proche de son marché : ${the(bench.id, bench.label)} (${pctTxt(bench.pct)}).`;
    else if (bench) why = `${what} fait ${tag === 'mieux' ? 'mieux' : 'moins bien'} que ${the(bench.id, bench.label)} (${pctTxt(bench.pct)}).`;
    lines.push({ key: keyOf(p), name: cleanName(p.name), value: p.value, pct: q.pct, dayEur, symbol: q.symbol, bench, tag, why, fund, weight: '' });
  }
  const dayEur = lines.reduce((s, l) => s + l.dayEur, 0);
  const covered = lines.reduce((s, l) => s + l.value, 0);
  const start = covered - dayEur;
  lines.sort((a, b) => Math.abs(b.dayEur) - Math.abs(a.dayEur));
  // Share of the day's move for the lines going the same way.
  const same = lines.filter((l) => Math.sign(l.dayEur) === Math.sign(dayEur)).reduce((s, l) => s + l.dayEur, 0);
  lines.forEach((l, i) => {
    if (i === 0 && Math.abs(dayEur) >= 1 && Math.sign(l.dayEur) === Math.sign(dayEur) && same !== 0) {
      l.weight = ` C’est la ligne qui a le plus pesé aujourd’hui (${Math.round((l.dayEur / same) * 100)}\u00a0% de ta ${dayEur >= 0 ? 'hausse' : 'baisse'}).`;
    } else if (Math.sign(l.dayEur) !== Math.sign(dayEur) && Math.abs(l.dayEur) >= 1) {
      l.weight = dayEur < 0 ? ' Cette ligne a amorti ta journée.' : ' Cette ligne a freiné ta journée.';
    }
  });
  const times = [...daily.values()].map((d) => d.time).filter((t): t is string => !!t).sort();
  return { lines, dayEur, dayPct: start > 0 ? (dayEur / start) * 100 : 0, covered, session: times[times.length - 1] ?? null };
}

/** Mood from the VIX: under 15 calm, 15–20 normal, 20–30 nervous, 30 and more fear. */
export function moodOf(vix: number | null): { label: string; tone: 'ok' | 'mid' | 'warn' | 'bad'; hint: string } | null {
  if (vix === null || !(vix > 0)) return null;
  const v = fr(vix, 0);
  if (vix < 15) return { label: 'calme', tone: 'ok', hint: `indice de peur VIX à ${v} (moins de 15 = calme)` };
  if (vix < 20) return { label: 'normale', tone: 'mid', hint: `indice de peur VIX à ${v} (de 15 à 20 = normal)` };
  if (vix < 30) return { label: 'nerveuse', tone: 'warn', hint: `indice de peur VIX à ${v} (au-dessus de 20 = nerveux)` };
  return { label: 'peur', tone: 'bad', hint: `indice de peur VIX à ${v} (30 et plus = forte peur)` };
}

/**
 * The day's summary of a line, put together without AI and kept short (the move is already on the row):
 * the main article of the day with its type, or one plain sentence when there is none.
 */
export function explainLine(l: RecapLine, news: NewsLike[], cutoff: string): { kind: string | null; main: NewsLike | null; more: number; text: string } {
  const vs = l.bench ? `${the(l.bench.id, l.bench.label)} ${pctTxt(l.bench.pct)}` : '';
  const share = l.weight.match(/\((\d+)\u00a0% de ta (hausse|baisse)\)/);
  const weight = share ? ` · ${share[1]}\u00a0% de ta ${share[2]}` : '';
  if (l.fund) return { kind: null, main: null, more: 0, text: `${l.tag === 'suit' ? 'Suit son marché' : l.tag === 'mieux' ? 'Fait mieux que son marché' : 'Fait moins bien que son marché'}${vs ? ` (${vs})` : ''}${weight}.` };
  const day = newsOfDay(news, cutoff);
  if (day.main) {
    // One sentence, from facts only: the move, the day's types of news and who reports them (no cause claimed).
    const kinds = kindsOfDay(day.list).slice(0, 2);
    const outlets = [...new Set(kinds.flatMap((k) => k.outlets))].slice(0, 3);
    const verb = l.pct >= 0 ? 'Monte' : 'Recule';
    const text = kinds.length
      ? `${verb} de ${fr(Math.abs(l.pct), 1)}\u00a0%${vs ? ` (${vs})` : ''} le jour où la presse parle ${kinds.map((k) => KIND_PHRASE[k.kind] ?? `de ${k.kind}`).join(' et ')} (${outlets.join(', ')})${weight}.`
      : `${verb} de ${fr(Math.abs(l.pct), 1)}\u00a0%${vs ? ` (${vs})` : ''}. Article du jour ci-dessous${weight}.`;
    return { kind: day.kind, main: day.main, more: Math.max(0, day.list.length - 1), text };
  }
  const why = l.tag === 'suit' ? 'suit le marché' : l.tag === 'mieux' ? 'fait mieux que le marché' : 'baisse plus que le marché';
  return { kind: null, main: null, more: 0, text: `Pas d’article du jour : ${l.pct >= 0 && l.tag === 'moins' ? 'monte moins que le marché' : why}${vs ? ` (${vs})` : ''}${weight}.` };
}
