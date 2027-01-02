import { yahooSymbolsFromJustEtf } from "./justetf";
import { eurPerUnit } from "./currency";
import { askYahoo } from "./yahooAsk";
import { zoneDay } from "./zoneDay";


interface QuoteResult {
  ticker: string;
  price: number | null;
  change: number | null;
  changePercent: number | null;
  currency: string | null;
  name: string | null;
  isin?: string | null;
  resolvedSymbol?: string | null;
  /** Price and currency as quoted by the exchange, before any conversion. */
  nativePrice?: number | null;
  nativeCurrency?: string | null;
  /** Time of the price (ISO), to tell a closed market from today's session. */
  marketTime?: string | null;
  error?: string;
}

// Hard server-side caps: each lookup key costs at least one outbound request, so an
// unbounded array would let one request hold the function open for minutes.
const MAX_LOOKUPS = 60;

type LookupTask = { kind: "ticker"; value: string } | { kind: "native"; value: string } | { kind: "isin"; value: string; tickerHint?: string };
const TICKER_RE = /^[A-Za-z0-9^.=:_-]{1,20}$/;
const ISIN_RE = /^[A-Za-z0-9]{8,14}$/;

export async function handleStockQuotes(input: unknown): Promise<{ status: number; json: unknown }> {

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const body = (input ?? {}) as any;
    const tickers: string[] = Array.isArray(body?.tickers)
      ? body.tickers
          .filter((t: unknown): t is string => typeof t === "string" && t.trim().length > 0)
          .map((t: string) => t.trim())
          .filter((t: string) => TICKER_RE.test(t))
          .slice(0, MAX_LOOKUPS)
      : [];
    const isins: string[] = Array.isArray(body?.isins)
      ? body.isins
          .filter((t: unknown): t is string => typeof t === "string" && t.trim().length > 0)
          .map((t: string) => t.trim())
          .filter((t: string) => ISIN_RE.test(t))
          .slice(0, MAX_LOOKUPS)
      : [];
    // Optional ticker hints that parallel the isins array — used as a tiebreaker
    // when multiple EUR-denominated listings exist for the same ISIN.
    const isinTickers: string[] = Array.isArray(body?.isinTickers)
      ? body.isinTickers
          .filter((t: unknown): t is string => typeof t === "string")
          .map((t: string) => t.trim().toUpperCase())
      : [];

    // Tickers of lines held in a foreign currency (e.g. US shares on a CTO): the
    // symbol is fetched as typed, without probing the euro listings first.
    const nativeTickers: string[] = Array.isArray(body?.nativeTickers)
      ? body.nativeTickers
          .filter((t: unknown): t is string => typeof t === "string" && t.trim().length > 0)
          .map((t: string) => t.trim())
          .filter((t: string) => TICKER_RE.test(t))
          .slice(0, MAX_LOOKUPS)
      : [];

    if (tickers.length === 0 && isins.length === 0 && nativeTickers.length === 0) {
      return { status: 200, json: { quotes: [] } };
    }

    const results: QuoteResult[] = [];
    const BATCH = 8;

    // Build a combined list of lookup keys: ISINs are prefixed with "ISIN:" for internal routing
    const tasks: LookupTask[] = [
      ...nativeTickers.map((t) => ({ kind: "native" as const, value: t })),
      ...tickers.map((t) => ({ kind: "ticker" as const, value: t })),
      ...isins.map((i, idx) => ({ kind: "isin" as const, value: i, tickerHint: isinTickers[idx] || undefined })),
    ].slice(0, MAX_LOOKUPS);

    for (let i = 0; i < tasks.length; i += BATCH) {
      const batch = tasks.slice(i, i + BATCH);
      const settled = await Promise.allSettled(batch.map(async (task) => {
        return await fetchQuote(task);
      }));

      for (let j = 0; j < settled.length; j++) {
        const r = settled[j];
        if (r.status === "fulfilled") {
          results.push(r.value);
        } else {
          const task = batch[j];
          results.push({
            ticker: task.kind === "ticker" ? task.value : "",
            isin: task.kind === "isin" ? task.value : null,
            price: null,
            change: null,
            changePercent: null,
            currency: null,
            name: null,
            error: "fetch failed",
          });
        }
      }
    }

    return { status: 200, json: { quotes: results } };
  } catch (err) {
    console.error("stock-quotes failed:", err);
    return { status: 500, json: { error: "internal error" } };
  }
}


// Map common exchange prefixes to Yahoo Finance suffixes
const EXCHANGE_MAP: Record<string, string> = {
  EPA: ".PA",   // Euronext Paris
  LON: ".L",    // London
  AMS: ".AS",   // Amsterdam
  ETR: ".DE",   // XETRA / Frankfurt
  SWX: ".SW",   // Swiss
  BIT: ".MI",   // Milan
  BME: ".MC",   // Madrid
  TOR: ".TO",   // Toronto
  ASX: ".AX",   // Australia
  TPE: ".TW",   // Taiwan
  TSE: ".T",    // Tokyo
  HKG: ".HK",   // Hong Kong
  // US exchanges — no suffix needed
  NASDAQ: "",
  NYSE: "",
  AMEX: "",
};

export function toYahooSymbol(ticker: string): string {
  if (!ticker.includes(":")) return ticker;
  const [exchange, symbol] = ticker.split(":");
  const suffix = EXCHANGE_MAP[exchange.toUpperCase()];
  if (suffix !== undefined) return `${symbol}${suffix}`;
  return `${exchange}.${symbol}`;
}

async function fetchQuote(task: LookupTask): Promise<QuoteResult> {
  if (task.kind === "isin") {
    return await fetchQuoteByIsin(task.value, task.tickerHint);
  }
  if (task.kind === "native") {
    return await fetchChartQuote(toYahooSymbol(task.value).toUpperCase(), task.value);
  }
  return await fetchQuoteByTicker(task.value);
}

// Funds that Yahoo's search only knows by a wrong listing: their main one, checked on Yahoo.
const KNOWN_LISTING: Record<string, string> = { IE00BHZPJ908: "EDMU.DE" };

const SYMBOLS = new Map<string, string>();
/** Yahoo's symbol of a fund known by its ISIN, the one its price is read on (an insurer's support has no other ticker). */
export async function symbolOfIsin(isin: string): Promise<string> {
  const known = SYMBOLS.get(isin);
  if (known) return known;
  const q = await fetchQuoteByIsin(isin);
  // « no data » is an answer (a fund that is not listed); anything else will be asked again.
  if (!q.resolvedSymbol) throw new Error(q.error === "no symbol found for ISIN" ? `no data for ${isin}` : q.error ?? `no data for ${isin}`);
  SYMBOLS.set(isin, q.resolvedSymbol);
  return q.resolvedSymbol;
}

// Look up a symbol by ISIN using Yahoo Finance search, then fetch the chart quote.
// The same ISIN can be listed on multiple exchanges in different currencies;
// we fetch quotes for all candidates and prefer the EUR-denominated one.
async function fetchQuoteByIsin(isin: string, userTicker?: string): Promise<QuoteResult> {
  const isinUpper = isin.toUpperCase();
  const searchUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(isinUpper)}&quotesCount=8&newsCount=0`;

  try {
    const searchResp = await fetch(searchUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
      },
    });

    if (!searchResp.ok) {
      return { ticker: "", isin: isinUpper, price: null, change: null, changePercent: null, currency: null, name: null, error: `search HTTP ${searchResp.status}` };
    }

    const searchData = await searchResp.json();
    const quotes: Array<{ symbol?: string; quoteType?: string; exchange?: string; shortname?: string; longname?: string }> = searchData?.quotes ?? [];

    // Keep only EQUITY and ETF types with a symbol. London's international book (".IL") is left out: Yahoo leaves
    // its price unchanged for weeks (0ACQ.IL stayed at 7.45 € for a fund worth 12.37 €).
    const candidates = quotes.filter((q) => (q.quoteType === "EQUITY" || q.quoteType === "ETF") && q.symbol && !q.symbol.toUpperCase().endsWith(".IL"));
    if (candidates.length === 0) {
      // Yahoo's search doesn't know every ISIN (e.g. some iShares share classes): justETF lists
      // where the fund is quoted in euros (EDMU on Xetra → EDMU.DE); ask Yahoo for those symbols.
      const known = KNOWN_LISTING[isinUpper];
      for (const sym of known ? [known] : (await yahooSymbolsFromJustEtf(isinUpper)).slice(0, 4)) {
        const q = await fetchChartQuote(sym);
        if (typeof q.price === "number" && q.price > 0 && q.currency === "EUR") return { ...q, isin: isinUpper, resolvedSymbol: sym };
      }
      return { ticker: "", isin: isinUpper, price: null, change: null, changePercent: null, currency: null, name: null, error: "no symbol found for ISIN" };
    }

    // Fetch quotes for all candidates in parallel (max 8) — no exchange ranking,
    // no hardcoded suffixes. Selection is purely dynamic from the returned data.
    const candidateQuotes = await Promise.all(
      candidates.slice(0, 8).map(async (c) => {
        const q = await fetchChartQuote(c.symbol!);
        return { ...q, isin: isinUpper, name: c.shortname ?? c.longname ?? q.name ?? null, resolvedSymbol: c.symbol };
      })
    );

    // Dynamic filter — zero hardcoded ticker/ISIN values.
    // 1. Keep only quotes with a valid price.
    let priced = candidateQuotes.filter((q) => typeof q.price === "number" && q.price > 0);

    // 2. When the user provided a European ticker, reject non-European listings:
    //    any quote in dollars.
    if (userTicker) {
      const filtered = priced.filter(
        (q) => q.nativeCurrency !== "USD",
      );
      if (filtered.length > 0) priced = filtered;
    }

    // 3. Keep what is in euros (listed in euros, or converted).
    const eurQuotes = priced.filter((q) => q.currency === "EUR");

    // 4. Among EUR quotes, prefer the one whose resolved symbol starts with
    //    the ticker the user typed (e.g. "EDMU" matches "EDMU.DE").
    if (eurQuotes.length > 0 && userTicker) {
      const hint = userTicker.toUpperCase();
      const same = eurQuotes.filter((q) => (q.resolvedSymbol ?? "").toUpperCase().startsWith(hint));
      const match = same.find((q) => q.nativeCurrency === "EUR") ?? same[0];
      if (match) return match;
    }

    // 5. Otherwise prefer primary European venues over thin regional German
    //    exchanges (Frankfurt floor, Berlin, Stuttgart, Munich, Düsseldorf,
    //    Hamburg, Hanover), whose prices are often stale.
    if (eurQuotes.length > 0) {
      const rank = (sym: string | null | undefined): number => {
        const u = (sym ?? "").toUpperCase();
        const order = [".PA", ".AS", ".BR", ".MI", ".MC", ".DE", ".LS", ".HE", ".IR", ".VI"];
        const i = order.findIndex((sfx) => u.endsWith(sfx));
        if (i >= 0) return i;
        if ([".F", ".BE", ".SG", ".MU", ".DU", ".HM", ".HA"].some((sfx) => u.endsWith(sfx))) return 100;
        return 50;
      };
      return [...eurQuotes].sort((a, b) => rank(a.resolvedSymbol) - rank(b.resolvedSymbol))[0];
    }
    if (priced.length > 0) return priced[0];

    // Nothing worked — return the first candidate's error
    return candidateQuotes[0];
  } catch (err) {
    return { ticker: "", isin: isinUpper, price: null, change: null, changePercent: null, currency: null, name: null, error: err instanceof Error ? err.message : "ISIN search error" };
  }
}

// European fallback for a bare ticker, PEA-oriented: probe Euronext Paris first,
// then Amsterdam, then Xetra, then the bare symbol. The first EUR-denominated
// quote wins. Paris comes first so French tickers (e.g. "VIE") resolve to their
// primary listing rather than a Frankfurt duplicate or an unrelated security.
// To force a venue, type it explicitly: "VIE.PA", "EPA:VIE", "BESI.AS".
const EUR_FALLBACK_SUFFIXES = [".PA", ".AS", ".DE", ""];

async function fetchQuoteByTicker(ticker: string): Promise<QuoteResult> {
  const base = toYahooSymbol(ticker).toUpperCase();

  // If the ticker already carries an exchange suffix/prefix, honor it directly.
  if (base.includes(".") || ticker.includes(":")) {
    return await fetchChartQuote(base, ticker);
  }

  // Probe each candidate suffix in order; keep the first EUR-denominated quote.
  let lastProbe: QuoteResult | null = null;
  for (const sfx of EUR_FALLBACK_SUFFIXES) {
    const symbol = `${base}${sfx}`;
    const q = await fetchChartQuote(symbol, ticker);
    lastProbe = q;
    console.log(`[PRICE FETCH] ${symbol} -> ${q.price ?? "null"} ${q.currency ?? ""}`);
    if (typeof q.price === "number" && q.price > 0 && q.currency === "EUR") {
      return q;
    }
  }

  // No EUR quote found — return the bare-symbol probe so the caller sees the error.
  return lastProbe ?? (await fetchChartQuote(base, ticker));
}

const dayAt = (tz?: string) => { try { const f = zoneDay(tz || "UTC"); return (t: number) => f(t * 1000); } catch { return (t: number) => new Date(t * 1000).toISOString().slice(0, 10); } };
/**
 * Close of the session before the last price. The chart covers 5 days, so `chartPreviousClose` is the close
 * before those 5 days: the daily change is taken from the last close of an earlier day than the price.
 */
export function previousDayClose(meta: { regularMarketTime?: number; previousClose?: number; chartPreviousClose?: number; exchangeTimezoneName?: string }, timestamps: number[], closes: (number | null)[]): number | null {
  if (typeof meta.previousClose === "number") return meta.previousClose;
  const day = dayAt(meta.exchangeTimezoneName);
  const last = meta.regularMarketTime ?? timestamps[timestamps.length - 1];
  if (typeof last !== "number") return meta.chartPreviousClose ?? null;
  const today = day(last);
  for (let i = timestamps.length - 1; i >= 0; i--) {
    const c = closes[i];
    if (typeof c === "number" && day(timestamps[i]) < today) return c;
  }
  return meta.chartPreviousClose ?? null;
}

/**
 * True when Yahoo lists the previous session but without its close (seen on Shanghai and the KOSPI):
 * taking the close before it would compare to two sessions ago, so the caller reads the hourly bars instead.
 * A holiday has no bar at all, so it does not count.
 */
export function previousDayMissing(meta: { regularMarketTime?: number; previousClose?: number; exchangeTimezoneName?: string }, timestamps: number[], closes: (number | null)[]): boolean {
  if (typeof meta.previousClose === "number") return false;
  const day = dayAt(meta.exchangeTimezoneName);
  const last = meta.regularMarketTime ?? timestamps[timestamps.length - 1];
  if (typeof last !== "number") return false;
  const today = day(last);
  for (let i = timestamps.length - 1; i >= 0; i--) {
    if (day(timestamps[i]) < today) return typeof closes[i] !== "number";
  }
  return false;
}

/**
 * Day change of a futures contract, as Yahoo works it out on the same contract. The daily bars of a `=F` symbol jump from
 * one contract to the next (natural gas, 28/12/2026: -19.8 % read on the bars, -11.8 % on the February contract).
 */
export function futuresChange(symbol: string, meta: { regularMarketChangePercent?: number }): number | null {
  const pct = meta.regularMarketChangePercent;
  return symbol.endsWith("=F") && typeof pct === "number" && Number.isFinite(pct) && pct > -100 ? pct : null;
}

/** Close of the previous session read on the hourly bars (last hour of that day), or null. */
async function hourlyPreviousClose(yahooSymbol: string, meta: { regularMarketTime?: number; exchangeTimezoneName?: string }): Promise<number | null> {
  try {
    const resp = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=60m&range=5d`, {
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36" },
    });
    if (!resp.ok) return null;
    const r = (await resp.json())?.chart?.result?.[0];
    if (!r) return null;
    return previousDayClose({ regularMarketTime: meta.regularMarketTime, exchangeTimezoneName: meta.exchangeTimezoneName }, r.timestamp ?? [], r.indicators?.quote?.[0]?.close ?? []);
  } catch {
    return null;
  }
}

export async function fetchChartQuote(yahooSymbol: string, originalTicker?: string): Promise<QuoteResult> {
  const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1d&range=5d`;
  const ticker = originalTicker ?? yahooSymbol;

  try {
    const resp = await askYahoo(chartUrl);

    if (!resp.ok) {
      // Try without exchange prefix as fallback
      if (ticker.includes(":")) {
        const bare = ticker.split(":")[1];
        return await fetchChartQuote(bare, bare);
      }
      return { ticker, price: null, change: null, changePercent: null, currency: null, name: null, error: `HTTP ${resp.status}` };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = (resp.data as any)?.chart?.result?.[0];
    if (!result) {
      return { ticker, price: null, change: null, changePercent: null, currency: null, name: null, error: "no data" };
    }

    const meta = result.meta;
    const quotes = result.indicators?.quote?.[0];
    const closes = quotes?.close ?? [];
    let price = meta.regularMarketPrice ?? closes[closes.length - 1] ?? null;
    let prevClose = previousDayClose(meta, result.timestamp ?? [], closes);
    if (previousDayMissing(meta, result.timestamp ?? [], closes)) prevClose = (await hourlyPreviousClose(meta.symbol ?? yahooSymbol, meta)) ?? prevClose;
    let currency = meta.currency ?? null;
    const nativePrice = typeof price === "number" ? +price.toFixed(4) : null;
    const nativeCurrency = currency;

    // Every other currency (dollars, pence, Swiss francs…) is put in euros, so the app always works in euros.
    if (typeof price === "number" && price > 0 && currency && currency !== "EUR") {
      const k = await eurPerUnit(currency);
      if (k) {
        price = +(price * k).toFixed(4);
        currency = "EUR";
      }
    }

    // Change worked out in the exchange's currency (the previous close is in it), then put on the euro price.
    // A futures contract without Yahoo's own change shows none: its previous close here can be another contract's (gas, 30/12/2026: -22.9 % for -1.2 %).
    const changePercent = yahooSymbol.endsWith("=F") ? futuresChange(yahooSymbol, meta) : (nativePrice != null && prevClose != null && prevClose > 0 ? ((nativePrice - prevClose) / prevClose) * 100 : null);
    const change = price != null && changePercent != null ? price - price / (1 + changePercent / 100) : null;

    return {
      ticker,
      price: typeof price === "number" ? +price.toFixed(4) : null,
      change: typeof change === "number" ? +change.toFixed(4) : null,
      changePercent: typeof changePercent === "number" ? +changePercent.toFixed(2) : null,
      currency,
      nativePrice,
      nativeCurrency,
      resolvedSymbol: meta.symbol ?? yahooSymbol,
      name: meta.longName ?? meta.shortName ?? meta.symbol ?? null,
      marketTime: typeof meta.regularMarketTime === "number" ? new Date(meta.regularMarketTime * 1000).toISOString() : null,
    };
  } catch (err) {
    return { ticker, price: null, change: null, changePercent: null, currency: null, name: null, error: err instanceof Error ? err.message : "fetch error" };
  }
}
