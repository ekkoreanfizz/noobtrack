import { said } from '../src/said';
/**
 * Competitors suggested for a share (Analyse des titres › Face à ses concurrents).
 *   POST /api/concurrents { symbol } → { peers: [{ ticker, name, same: 'industry' }] }
 * Yahoo Finance gives the shares its visitors also look at (recommendationsbysymbol); only those of the
 * same industry are kept (read with Yahoo's search): a sector is too wide, it put spirits beside perfumes.
 */
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36';
const MAX = 4;

export interface PeerInfo { symbol: string; name: string; type: string; sector: string | null; industry: string | null }
export interface Suggested { ticker: string; name: string; same: 'industry' }

async function getJson(url: string): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(timer); }
}

/** Name, type, sector and industry of a symbol (exact match in Yahoo's search). */
export async function infoOf(symbol: string): Promise<PeerInfo | null> {
  const j = await getJson(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(symbol)}&quotesCount=5&newsCount=0`) as { quotes?: Array<Record<string, string | undefined>> };
  const q = (j.quotes ?? []).find((x) => x.symbol?.toUpperCase() === symbol.toUpperCase());
  if (!q) return null;
  return { symbol, name: q.longname ?? q.shortname ?? symbol, type: q.quoteType ?? '', sector: q.sector ?? null, industry: q.industry ?? null };
}

const firstWord = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/)?.[0] ?? '';
/** The same company on two markets: TTE.PA and TTE are, ITP.PA (Interparfums) and ITP (IT Tech Packaging) are not. */
export const sameCompany = (a: PeerInfo, b: PeerInfo) => !!a.industry && a.industry === b.industry && firstWord(a.name) === firstWord(b.name);

/** Same industry; shares only, at most 4, never the line itself nor another listing of it. */
export function pickPeers(own: PeerInfo, candidates: (PeerInfo | null)[]): Suggested[] {
  const shares = candidates.filter((c): c is PeerInfo => !!c && c.type === 'EQUITY' && c.symbol !== own.symbol && !sameCompany(c, own));
  return own.industry ? shares.filter((c) => c.industry === own.industry).slice(0, MAX).map((c) => ({ ticker: c.symbol, name: c.name, same: 'industry' as const })) : [];
}

async function recsOf(symbol: string): Promise<string[]> {
  try {
    const rec = await getJson(`https://query1.finance.yahoo.com/v6/finance/recommendationsbysymbol/${encodeURIComponent(symbol)}`) as
      { finance?: { result?: { recommendedSymbols?: { symbol: string }[] }[] } };
    return (rec.finance?.result?.[0]?.recommendedSymbols ?? []).map((x) => x.symbol).filter(Boolean);
  } catch { return []; }
}

/**
 * Yahoo's « also looked at » of a Paris share are often other big French shares of any sector
 * (TotalEnergies → Air Liquide, Engie, Sanofi…). So the list is widened with the same ticker without
 * its market (TTE, the New York listing → Shell, Equinor, Eni), and, if still short, with the
 * « also looked at » of those of the same sector. The filter on the industry keeps only real peers.
 */
export async function handlePeers(body: unknown): Promise<{ status: number; json: unknown }> {
  const symbol = String((body as { symbol?: unknown } | null)?.symbol ?? '').trim();
  if (!/^[A-Za-z0-9.^=-]{1,20}$/.test(symbol)) return { status: 400, json: { error: 'symbole invalide' } };
  try {
    const own = await infoOf(symbol);
    if (!own || own.type !== 'EQUITY') return { status: 200, json: { peers: [] } };
    const short = symbol.includes('.') ? symbol.split('.')[0] : null, twin = short ? await infoOf(short).catch(() => null) : null;
    const base = twin && sameCompany(twin, own) ? short : null;
    const first = [...new Set([...(await recsOf(symbol)), ...(base ? await recsOf(base) : [])])].filter((s) => s !== symbol && s !== base).slice(0, 10);
    const infos = new Map<string, PeerInfo | null>();
    await Promise.all(first.map(async (s) => infos.set(s, await infoOf(s).catch(() => null))));
    let peers = pickPeers(own, [...infos.values()]);
    if (peers.length < 2) {
      const sameSector = [...infos.values()].filter((c) => c && c.sector === own.sector).slice(0, 3) as PeerInfo[];
      const more = [...new Set((await Promise.all(sameSector.map((c) => recsOf(c.symbol)))).flat())].filter((s) => !infos.has(s) && s !== symbol && s !== base).slice(0, 8);
      await Promise.all(more.map(async (s) => infos.set(s, await infoOf(s).catch(() => null))));
      peers = pickPeers(own, [...infos.values()]);
    }
    return { status: 200, json: { peers } };
  } catch (e) {
    return { status: 502, json: { error: said(e) } };
  }
}
