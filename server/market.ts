import { fetchChartQuote } from './stockQuotes';
import { MARKET_INDICES } from '../src/marketIndices';

/**
 * Market of the day, for the daily recap (Yahoo Finance).
 *   POST /api/marche { ids? } → { indices: [{ id, label, changePercent, price, marketTime }] }
 *   POST /api/actus { items: [{ key, symbol, name }] } → { news: { [key]: [{ title, publisher, link, time }] } }
 *   (Google Actualités en français, flux de recherche public, puis Yahoo ; articles des 2 derniers jours)
 */
/** Always read: the mood, the comparison of each line, the usual band. */
const INDICES: { id: string; label: string; symbol: string }[] = [
  { id: 'cac', label: 'CAC 40', symbol: '^FCHI' },
  { id: 'stoxx', label: 'Stoxx 600', symbol: '^STOXX' },
  { id: 'world', label: 'Monde (MSCI World)', symbol: 'URTH' },
  { id: 'sp', label: 'S&P 500', symbol: '^GSPC' },
  { id: 'nasdaq', label: 'Nasdaq', symbol: '^IXIC' },
  { id: 'china', label: 'Chine (Shanghai)', symbol: '000001.SS' },
  { id: 'kospi', label: 'Corée (KOSPI)', symbol: '^KS11' },
  { id: 'gold', label: 'Or', symbol: 'GC=F' },
  { id: 'btc', label: 'Bitcoin', symbol: 'BTC-EUR' },
  { id: 'eurusd', label: 'Euro / dollar', symbol: 'EURUSD=X' },
  { id: 'vix', label: 'Indice de peur (VIX)', symbol: '^VIX' },
];

/** `ids`: the other indices the person chose for the band (src/marketIndices.ts). */
export async function handleMarket(body?: unknown): Promise<{ status: number; json: unknown }> {
  const asked = (body as { ids?: unknown } | null)?.ids;
  const more = Array.isArray(asked) ? MARKET_INDICES.filter((i) => asked.includes(i.id) && !INDICES.some((x) => x.id === i.id)) : [];
  const res = await Promise.all([...INDICES, ...more].map(async (i) => {
    const q = await fetchChartQuote(i.symbol, i.symbol);
    // Gold and the VIX are read in dollars as quoted: only their own change counts here.
    return { id: i.id, label: i.label, changePercent: q.changePercent, price: q.nativePrice ?? q.price, marketTime: q.marketTime ?? null };
  }));
  return { status: 200, json: { indices: res } };
}

interface YahooNews { title?: string; publisher?: string; link?: string; providerPublishTime?: number; relatedTickers?: string[] }
export interface NewsItem { title: string; publisher: string; link: string; time: string }
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36';
const MAX_AGE = 2 * 24 * 3600;

async function getText(url: string): Promise<string | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': UA } });
    return r.ok ? await r.text() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function yahooNews(symbol: string): Promise<NewsItem[]> {
  const txt = await getText(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(symbol)}&quotesCount=0&newsCount=8&lang=fr-FR&region=FR`);
  if (!txt) return [];
  try {
    const now = Date.now() / 1000;
    return ((JSON.parse(txt)?.news ?? []) as YahooNews[])
      .filter((n) => n.title && n.link && /^https:\/\//.test(n.link) && typeof n.providerPublishTime === 'number' && now - n.providerPublishTime < MAX_AGE)
      .map((n) => ({ title: n.title!, publisher: n.publisher ?? 'Yahoo Finance', link: n.link!, time: new Date(n.providerPublishTime! * 1000).toISOString() }));
  } catch {
    return [];
  }
}

const unxml = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, '&').trim();

/** Items of a Google News RSS answer: "Titre - Source" titles, the source apart. */
export function parseGoogleNews(xml: string, now = Date.now()): NewsItem[] {
  const out: NewsItem[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const it = m[1];
    const tag = (t: string) => { const x = new RegExp(`<${t}[^>]*>([\\s\\S]*?)<\\/${t}>`).exec(it); return x ? unxml(x[1]) : ''; };
    const source = tag('source');
    let title = tag('title');
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
    const link = tag('link');
    const t = Date.parse(tag('pubDate'));
    if (!title || !/^https:\/\//.test(link) || !Number.isFinite(t) || now - t > MAX_AGE * 1000) continue;
    out.push({ title, publisher: source || 'Google Actualités', link, time: new Date(t).toISOString() });
  }
  return out;
}

/** Company name as people search it: "Compagnie de Saint-Gobain S.A." → "Saint-Gobain". */
export function searchName(name: string): string {
  return name.replace(/\b(soci[ée]t[ée] anonyme|s\.?a\.?|s\.?e\.?|se|sa|nv|n\.v\.|plc|inc\.?|corp\.?|corporation|ag|group|groupe|holding)\b/gi, ' ')
    .replace(/^\s*compagnie (de |des |du )?/i, '').replace(/[-–]\s*[A-Z]$/, '').replace(/[.,]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Keeps the articles whose title names the company (its first long word). */
const mentions = (title: string, name: string) => {
  const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const word = norm(name).split(/[\s,]+/).find((w) => w.length >= 4) ?? norm(name);
  return norm(title).includes(word);
};

/** Financial outlets kept from Google News (a lifestyle or fashion site saying the name explains nothing). */
const FINANCE = /(zonebourse|marketscreener|boursorama|abc ?bourse|bfm|tradingsat|les ?[ée]chos|investir|le revenu|capital\b|reuters|\baof\b|\bafp\b|cercle finance|figaro|la tribune|option finance|id[ée]al investisseur|yahoo|bloomberg|boursier|agefi|challenges|le monde|fortuneo|easybourse|journal du net|\bjdn\b|morningstar|usine nouvelle|cnbc|financial times|wall street journal|\bwsj\b|barron|marketwatch|investing\.com|euronext|boursedirect|bourse direct|moneyvox|mieux vivre votre argent|l'express|lexpansion|les affaires|finanzen|handelsblatt|il sole|milano finanza|cinco d[ií]as|expansi[oó]n)/i;
export const isFinanceSource = (publisher: string) => FINANCE.test(publisher);

async function googleNews(name: string): Promise<NewsItem[]> {
  const q = `"${searchName(name)}" when:2d`;
  const xml = await getText(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=fr&gl=FR&ceid=FR:fr`);
  return xml ? parseGoogleNews(xml).filter((n) => isFinanceSource(n.publisher) && mentions(n.title, searchName(name))) : [];
}

/** Articles of the last two days about a line: Google News in French, then Yahoo; newest first. */
async function newsFor(symbol: string, name: string): Promise<NewsItem[]> {
  const [g, y] = await Promise.all([name ? googleNews(name) : Promise.resolve([]), yahooNews(symbol)]);
  const seen = new Set<string>();
  return [...g, ...y.filter((n) => !name || mentions(n.title, searchName(name)) || g.length === 0)]
    .sort((a, b) => b.time.localeCompare(a.time))
    .filter((n) => { const k = n.title.toLowerCase().slice(0, 60); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 6);
}

export async function handleNews(body: unknown): Promise<{ status: number; json: unknown }> {
  const items = ((body as { items?: unknown } | null)?.items ?? []) as { key?: string; symbol?: string; name?: string }[];
  const list = (Array.isArray(items) ? items : []).filter((i) => typeof i?.key === 'string' && typeof i?.symbol === 'string' && /^[\w.^=-]{1,20}$/.test(i.symbol!)).slice(0, 5);
  const out: Record<string, unknown> = {};
  await Promise.all(list.map(async (i) => { out[i.key!] = await newsFor(i.symbol!, typeof i.name === 'string' ? i.name.slice(0, 80) : ''); }));
  return { status: 200, json: { news: out } };
}
