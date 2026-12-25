import { infoOf } from './peers';
import { toYahooSymbol } from './stockQuotes';

/**
 * The industry of each share, as Yahoo names it (sub-sectors of the card « Secteurs »).
 *   POST /api/activites { tickers } → { industries: { [ticker]: string } }
 * Asked four at a time; a share Yahoo doesn't know, or gives no industry for, is left out.
 */
export async function handleIndustries(body: unknown): Promise<{ status: number; json: unknown }> {
  const list = (body as { tickers?: unknown } | null)?.tickers;
  const tickers = [...new Set((Array.isArray(list) ? list : []).map(String).filter((t) => /^[A-Za-z0-9.:^=-]{1,24}$/.test(t)))].slice(0, 60);
  const industries: Record<string, string> = {};
  for (let i = 0; i < tickers.length; i += 4) {
    await Promise.all(tickers.slice(i, i + 4).map(async (t) => {
      const info = await infoOf(toYahooSymbol(t)).catch(() => null);
      if (info?.type === 'EQUITY' && info.industry) industries[t] = info.industry;
    }));
  }
  return { status: 200, json: { industries } };
}
