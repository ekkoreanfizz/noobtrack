import { fetchChartQuote } from './stockQuotes';

/**
 * Market of the day, for the daily recap (Yahoo Finance).
 *   POST /api/marche → { indices: [{ id, label, changePercent, price, marketTime }] }
 *   POST /api/actus { items: [{ key, symbol, name }] } → { news: { [key]: [{ title, publisher, link, time }] } }
 */
const INDICES: { id: string; label: string; symbol: string }[] = [
  { id: 'cac', label: 'CAC 40', symbol: '^FCHI' },
  { id: 'stoxx', label: 'Stoxx 600', symbol: '^STOXX' },
  { id: 'world', label: 'Monde (MSCI World)', symbol: 'URTH' },
  { id: 'sp', label: 'S&P 500', symbol: '^GSPC' },
  { id: 'nasdaq', label: 'Nasdaq', symbol: '^IXIC' },
  { id: 'gold', label: 'Or', symbol: 'GC=F' },
  { id: 'eurusd', label: 'Euro / dollar', symbol: 'EURUSD=X' },
  { id: 'vix', label: 'Indice de peur (VIX)', symbol: '^VIX' },
];

export async function handleMarket(): Promise<{ status: number; json: unknown }> {
  const res = await Promise.all(INDICES.map(async (i) => {
    const q = await fetchChartQuote(i.symbol, i.symbol);
    // Gold and the VIX are read in dollars as quoted: only their own change counts here.
    return { id: i.id, label: i.label, changePercent: q.changePercent, price: q.nativePrice ?? q.price, marketTime: q.marketTime ?? null };
  }));
  return { status: 200, json: { indices: res } };
}

interface YahooNews { title?: string; publisher?: string; link?: string; providerPublishTime?: number; relatedTickers?: string[] }
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36';
const MAX_AGE = 4 * 24 * 3600;

async function newsFor(symbol: string): Promise<{ title: string; publisher: string; link: string; time: string }[]> {
  const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(symbol)}&quotesCount=0&newsCount=6&lang=fr-FR&region=FR`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': UA } });
    if (!r.ok) return [];
    const data = await r.json();
    const now = Date.now() / 1000;
    return ((data?.news ?? []) as YahooNews[])
      .filter((n) => n.title && n.link && /^https:\/\//.test(n.link) && typeof n.providerPublishTime === 'number' && now - n.providerPublishTime < MAX_AGE)
      .slice(0, 2)
      .map((n) => ({ title: n.title!, publisher: n.publisher ?? '', link: n.link!, time: new Date(n.providerPublishTime! * 1000).toISOString() }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function handleNews(body: unknown): Promise<{ status: number; json: unknown }> {
  const items = ((body as { items?: unknown } | null)?.items ?? []) as { key?: string; symbol?: string }[];
  const list = (Array.isArray(items) ? items : []).filter((i) => typeof i?.key === 'string' && typeof i?.symbol === 'string' && /^[\w.^=-]{1,20}$/.test(i.symbol!)).slice(0, 5);
  const out: Record<string, unknown> = {};
  await Promise.all(list.map(async (i) => { out[i.key!] = await newsFor(i.symbol!); }));
  return { status: 200, json: { news: out } };
}
