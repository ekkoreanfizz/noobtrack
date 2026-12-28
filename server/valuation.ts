import { said } from '../src/said';
import type { SplitEvent } from './dividends';
import { currencyOf } from './currency';
import { emptySeries, FIELDS, orNone, perShare, readAccounts, readEsef, readRates, readSec, readSite, readSplits, sharesSince, yahoo, yearOf, type Field, type Series, type SiteData } from './valuationSources';

/**
 * Ten years of figures per share for « Chère ou pas ? » (Fiche › Chère ou pas ?).
 *   POST /api/valorisation { symbol, isin? } → { currency, sector, years, ttm, balance, sources } or { reason }
 * Yahoo gives the last 4 years. Older ones are added only from a source that tells the same thing as Yahoo on the years
 * they share: the SEC and the official European reports first, CompaniesMarketCap last. Per share, in today's shares and
 * in the currency of the price, each year at the rate of its end.
 */
export type SourceKey = 'yahoo' | 'sec' | 'esef' | 'cmc';
export interface ValueYear { end: string; eps?: number; fcf?: number; ocf?: number; bv?: number }
export interface Balance { end: string; netDebt?: number; currentAssets?: number; liabilities?: number }

/** The site of older years is searched page after page: the sheet does not wait for it longer. */
const SITE_MS = 15000;
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };

/**
 * How many times a source's figures are Yahoo's, on the years both have: 1 when they agree. At least two years, all but
 * one within 10 % of the same ratio; else null, the source is not used.
 */
export function ratioTo(base: Map<number, number>, other: Map<number, number>): number | null {
  const r = [...other].flatMap(([y, v]) => { const b = base.get(y); return b && v / b > 0 ? [v / b] : []; });
  if (r.length < 2) return null;
  const m = median(r), good = r.filter((x) => Math.abs(x / m - 1) < 0.1).length;
  return good >= Math.max(2, r.length - 1) ? m : null;
}
/** A source brought to Yahoo's basis, field by field (net assets with or without minority holders, American certificates…). */
export function aligned(base: Series, other: Series): Series {
  const out = emptySeries();
  for (const f of FIELDS) {
    const k = ratioTo(base[f], other[f]);
    // More than a third apart on cash or book value is another definition, not a rounding.
    if (k === null || (f !== 'eps' && (k < 0.67 || k > 1.5))) continue;
    for (const [y, v] of other[f]) out[f].set(y, Math.abs(k - 1) < 0.02 ? v : v / k);
  }
  return out;
}

/** The site's figures (dollars, whole company) per share and in the currency of the accounts. */
export function siteSeries(site: SiteData, splits: SplitEvent[], usd: (day: string) => number | null, base: Series, shares: Map<number, number>): Series {
  const local = (m: Map<number, number>, shift: number) => new Map([...m].flatMap(([y, v]) => { const r = usd(`${y}-12-31`); return r ? [[y + shift, v / r] as const] : []; }));
  // Its share counts are those of the time: brought to today's, unless they already are.
  const raw = site.shares, now = new Map([...raw].map(([y, n]) => [y, n * sharesSince(splits, `${y}-12-31`)] as const));
  const close = (m: Map<number, number>) => { const k = ratioTo(shares, m); return k !== null && Math.abs(k - 1) < 0.06; };
  const n = close(now) ? now : close(raw) ? raw : null;
  const by = (m: Map<number, number>) => new Map([...m].flatMap(([y, v]) => { const c = n?.get(y); return c ? [[y, v / c] as const] : []; }));
  // A year that ends early in the next one can carry either name.
  const pick = (f: Field, m: Map<number, number>) => { for (const s of [0, 1]) { const l = local(m, s); if (ratioTo(base[f], l) !== null) return l; } return new Map<number, number>(); };
  return { eps: pick('eps', site.eps), fcf: pick('fcf', by(site.fcf)), ocf: new Map(), bv: pick('bv', by(site.bv)) };
}

/** Yahoo's years, then the gaps filled by the other sources, the official ones first. */
export function crossed(base: Series, others: { key: SourceKey; s: Series }[]): { series: Series; used: SourceKey[]; checked: number } {
  const series = emptySeries(), used = new Set<SourceKey>(['yahoo']);
  let checked = 0;
  for (const f of FIELDS) {
    for (const [y, v] of base[f]) series[f].set(y, v);
    for (const { key, s } of others) for (const [y, v] of s[f]) if (!series[f].has(y)) { series[f].set(y, v); used.add(key); }
  }
  for (const [y, v] of series.eps) if ([base, ...others.map((o) => o.s)].filter((s) => { const x = s.eps.get(y); return x !== undefined && Math.abs(x / v - 1) < 0.1; }).length > 1) checked++;
  return { series, used: [...used], checked };
}

const NICE = [0.1, 0.125, 0.2, 0.25, 0.5, 1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 25];
const cache = new Map<string, { at: number; json: unknown }>();

export async function handleValuation(body: unknown): Promise<{ status: number; json: unknown }> {
  const b = body as { symbol?: unknown; isin?: unknown } | null, symbol = String(b?.symbol ?? '').trim(), isin = String(b?.isin ?? '').trim().toUpperCase();
  if (!/^[A-Za-z0-9.=^_-]{1,20}$/.test(symbol)) return { status: 400, json: { error: 'symbole invalide' } };
  const id = `${symbol}|${isin}`, hit = cache.get(id);
  if (hit && Date.now() - hit.at < 12 * 3600e3) return { status: 200, json: hit.json };
  try {
    const [acc, { splits, currency: listed }, found] = await Promise.all([
      readAccounts(symbol), readSplits(symbol),
      (yahoo(`/v1/finance/search?q=${encodeURIComponent(symbol)}&quotesCount=5&newsCount=0`) as Promise<{ quotes?: Record<string, string | undefined>[] }>).catch(() => null),
    ]);
    const info = found?.quotes?.find((q) => q.symbol?.toUpperCase() === symbol.toUpperCase()), name = info?.longname ?? info?.shortname ?? symbol, sector = info?.sector ?? null;
    if (!acc.years.length || !acc.currency || !listed) return { status: 200, json: { reason: 'Yahoo Finance ne donne pas les comptes de cette entreprise.' } };
    const base = emptySeries(), shares = new Map<number, number>(), ends = new Map<number, string>();
    for (const y of acc.years) {
      const k = yearOf(y.end), p = perShare(y.v);
      ends.set(k, y.end);
      if (y.v.OrdinarySharesNumber) shares.set(k, y.v.OrdinarySharesNumber);
      for (const f of FIELDS) if (p[f] !== undefined) base[f].set(k, p[f]!);
    }
    const quote = currencyOf(listed), safe = <T>(p: Promise<T | null>) => p.catch(() => null);
    // Without its name, the dollar or the site of older years, the answer is shorter: read again sooner.
    let partial = !found;
    const short = () => { partial = true; return null; }, inTime = <T>(p: Promise<T | null>) => Promise.race([p, new Promise<null>((done) => setTimeout(() => done(short()), SITE_MS))]);
    const [toUsd, toQuote, site, sec, esef] = await Promise.all([
      orNone(readRates(acc.currency, 'USD')).catch(short), quote ? orNone(readRates(acc.currency, quote.code)) : null, inTime(safe(readSite(symbol, name))),
      safe(readSec(symbol, name, splits, acc.currency)), /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(isin) ? safe(readEsef(isin, splits, acc.currency)) : null,
    ]);
    if (!toQuote || !quote) return { status: 200, json: { reason: 'Pas de taux de change pour comparer les comptes au cours.' } };
    const cmc = site && toUsd ? siteSeries(site, splits, toUsd, base, shares) : null;

    /* An American certificate can stand for half a share or for ten: only the site, on the very same symbol, tells how many. */
    let part = 1;
    if (!symbol.includes('.')) {
      const k = site?.exact && cmc ? ratioTo(base.eps, cmc.eps) : null, nice = k ? NICE.find((x) => Math.abs(k / x - 1) < 0.07) : undefined;
      if (acc.currency !== quote.code && !nice) return { status: 200, json: { reason: 'Certificat américain d’une entreprise étrangère : l’appli ne sait pas combien d’actions il représente. Regarde plutôt l’action sur sa Bourse d’origine.' } };
      part = nice ?? (k && (k < 0.9 || k > 1.1) ? k : 1);
    }
    const others = ([['sec', sec], ['esef', esef], ['cmc', cmc]] as const).flatMap(([key, s]) => (s ? [{ key, s: aligned(base, s) }] : []));
    const { series, used, checked } = crossed(base, others);
    const lastYear = Math.max(...ends.keys()), month = ends.get(lastYear)!.slice(4), out = (x: number | undefined, r: number | null) => (x === undefined || r === null ? undefined : +(x * r * quote.per * part).toFixed(5));
    const all = [...new Set(FIELDS.flatMap((f) => [...series[f].keys()]))].filter((y) => y > lastYear - 12 && y <= lastYear).sort((x, y) => x - y);
    const years = all.map((y): ValueYear => {
      const end = ends.get(y) ?? `${Number(ends.get(lastYear)!.slice(0, 4)) - (lastYear - y)}${month}`.replace('02-29', '02-28'), r = y === lastYear ? toQuote() : toQuote(end);
      return { end, ...Object.fromEntries(FIELDS.map((f) => [f, out(series[f].get(y), r)]).filter(([, v]) => v !== undefined)) };
    });
    const t = acc.trailing, tp = t && perShare(t.v);
    const json = {
      name, sector, industry: info?.industry ?? null, currency: listed, accounts: acc.currency, years,
      ttm: t && tp ? { end: t.end, eps: out(tp.eps, toQuote()), fcf: out(tp.fcf, toQuote()), ocf: out(tp.ocf, toQuote()) } : null,
      balance: acc.years.map((y): Balance => ({ end: y.end, netDebt: y.v.NetDebt, currentAssets: y.v.CurrentAssets, liabilities: y.v.TotalLiabilitiesNetMinorityInterest })),
      sources: used, checked, ...(partial ? { partial } : {}),
    };
    if (!partial) cache.set(id, { at: Date.now(), json });
    return { status: 200, json };
  } catch (e) {
    return { status: 502, json: { error: said(e) } };
  }
}
