import { MARKET_INDICES } from '@/marketIndices';
import { fr } from '@/format';
import { KIND_PHRASE, kindsOfDay, marketKindsOfDay, type NewsLike } from '@/newsKind';
import { moveWord, type MarketIndex, type RecapLine } from '@/recap';

/**
 * The recap in two short lines, readable at a glance and built without AI:
 *   line 1, the reason found in the day's headlines (or « aucun article trouvé ») ;
 *   line 2, the move against its market. The cause is never guessed.
 */
export interface TwoLines { headline: string; detail: string; kind: string | null; articles: NewsLike[] }

const pctTxt = (v: number) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), 1)}\u00a0%`;
const THE: Record<string, string> = { cac: 'le CAC 40', stoxx: 'le Stoxx 600', sp: 'le S&P 500', nasdaq: 'le Nasdaq', world: 'les bourses mondiales', gold: 'l’or' };
const the = (id: string, label: string) => THE[id] ?? label;
const cap = (s: string) => s.replace(/^est /, '').replace(/^./, (c) => c.toUpperCase());
const dayOf = (news: NewsLike[], cutoff: string) => news.filter((n) => n.time >= cutoff).sort((a, b) => b.time.localeCompare(a.time));

/** Line 2: the move against its market. */
export function versusMarket(l: Pick<RecapLine, 'pct' | 'bench' | 'tag' | 'fund'>): string {
  if (!l.bench) return l.pct >= 0 ? 'Monte, sans indice de comparaison lu aujourd’hui.' : 'Baisse, sans indice de comparaison lu aujourd’hui.';
  const b = `${the(l.bench.id, l.bench.label)} (${pctTxt(l.bench.pct)})`;
  const own = moveWord(l.pct), market = moveWord(l.bench.pct, l.bench.id === 'world');
  // Close to its market but the other way (−0,3 % when it gains 0,1 %) is not « comme » it.
  if (l.tag === 'suit' && own === moveWord(l.bench.pct)) return `${cap(own)} comme ${b}.`;
  if (own !== moveWord(l.bench.pct) && (l.tag === 'suit' || Math.abs(l.bench.pct) >= 0.1)) return `${cap(own)} alors que ${b} ${market}.`;
  const stronger = Math.abs(l.pct) > Math.abs(l.bench.pct);
  const verb = l.pct >= 0 ? (stronger ? 'Hausse bien plus forte' : 'Hausse plus faible') : stronger ? 'Baisse bien plus forte' : 'Baisse plus faible';
  return `${verb} que ${b}.`;
}

/** A line of « Ce qui a fait bouger ta journée ». */
export function lineTwo(l: RecapLine, news: NewsLike[], cutoff: string): TwoLines {
  const detail = versusMarket(l);
  if (l.fund) {
    const what = l.tag === 'suit' ? (l.bench && moveWord(l.pct) !== moveWord(l.bench.pct) ? 'reste proche de son marché' : `suit ${l.pct >= 0 ? 'la hausse' : 'la baisse'} de son marché`) : l.tag === 'mieux' ? 'fait mieux que son marché' : 'fait moins bien que son marché';
    return { headline: `${l.name} : ${what}.`, detail, kind: null, articles: [] };
  }
  const articles = dayOf(news, cutoff);
  const kinds = kindsOfDay(articles).slice(0, 2);
  if (kinds.length) {
    return { headline: `${l.name} : la presse parle ${kinds.map((k) => KIND_PHRASE[k.kind] ?? `de ${k.kind}`).join(' et ')}.`, detail, kind: kinds[0].kind, articles };
  }
  if (articles.length) return { headline: `${l.name} : ${articles.length} article${articles.length > 1 ? 's' : ''} du jour, sans raison claire dans les titres.`, detail, kind: null, articles };
  return { headline: `${l.name} : aucun article trouvé, la cause n’est pas connue.`, detail, kind: null, articles: [] };
}

/** Clicking an index: the day's themes in the press, and whether the move is worldwide or local. */
export function indexTwo(i: MarketIndex, all: MarketIndex[], news: NewsLike[], cutoff: string): TwoLines {
  const p = i.changePercent ?? 0;
  const articles = dayOf(news, cutoff);
  const kinds = marketKindsOfDay(articles).slice(0, 2);
  const head = `${i.label} ${pctTxt(p)} : `;
  const headline = kinds.length ? `${head}la presse parle surtout ${kinds.map((k) => k.kind.replace(/^les /, 'des ').replace(/^le /, 'du ').replace(/^la /, 'de la ').replace(/^l’/, 'de l’')).join(' et ')}.`
    : articles.length ? `${head}${articles.length} article${articles.length > 1 ? 's' : ''} du jour, sans thème clair dans les titres.` : `${head}pas d’article sur ce marché aujourd’hui.`;
  const big = ['cac', 'stoxx', 'sp', 'nasdaq'].map((id) => all.find((x) => x.id === id)).filter((x): x is MarketIndex => !!x && typeof x.changePercent === 'number');
  const others = big.filter((x) => x.id !== i.id);
  let detail = '';
  if (['cac', 'stoxx', 'sp', 'nasdaq'].includes(i.id) && others.length >= 2) {
    const same = others.filter((x) => Math.sign(x.changePercent!) === Math.sign(p) || Math.abs(x.changePercent!) < 0.1).length;
    const where = i.id === 'cac' ? 'à la France' : i.id === 'stoxx' ? 'à l’Europe' : 'aux États-Unis';
    detail = same === others.length
      ? `Toutes les grandes bourses ${p >= 0 ? 'montent' : 'baissent'} aujourd’hui : le mouvement est mondial, pas propre ${where}.`
      : same === 0 ? `Les autres grandes bourses vont dans l’autre sens : le mouvement est surtout propre ${where}.`
        : `Les grandes bourses sont partagées aujourd’hui (${others.map((x) => `${x.label} ${pctTxt(x.changePercent!)}`).join(', ')}).`;
  }
  return { headline, detail, kind: kinds[0]?.kind ?? null, articles };
}

/** What to search in the press for an index (null: no explanation for it). */
export const INDEX_QUERY: Record<string, { symbol: string; q: string } | undefined> = Object.fromEntries(MARKET_INDICES.filter((i) => i.q).map((i) => [i.id, { symbol: i.symbol, q: i.q! }]));
