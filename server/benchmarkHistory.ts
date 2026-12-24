

import { toYahooSymbol } from "./stockQuotes";
import { closesInEur, currencyOf, type DayClose } from "./currency";

interface BenchmarkPoint {
  date: string;
  [ticker: string]: string | number | null;
}

const PRESETS: Record<string, string> = {
  "SPX": "^GSPC",
  "SXXP": "^STOXX50E",
  "NDX": "^NDX",
  "WORLD": "CW8.PA",
};

const RANGE_MAP: Record<string, string> = {
  "1mo": "1mo",
  "3mo": "3mo",
  "6mo": "6mo",
  "1y": "1y",
  "2y": "2y",
  "5y": "5y",
  "10y": "10y",
  "15y": "max",
  "20y": "max",
  "max": "max",
};

// The lines of the portfolio, then the index they are compared to.
const MAX_SERIES = 60;
const MAX_CONCURRENT = 6;
const SYMBOL_RE = /^[A-Za-z0-9^.=:_-]{1,20}$/;

function isValidSymbol(s: string): boolean {
  return SYMBOL_RE.test(s);
}

export async function handleBenchmarkHistory(input: unknown): Promise<{ status: number; json: unknown }> {

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const body = (input ?? {}) as any;
    const range = typeof body?.range === "string" ? body.range : "1y";
    const yahooRange = RANGE_MAP[range] ?? "1y";
    // Monthly closes for the yearly performance; daily otherwise.
    const interval = ["1d", "1wk", "1mo"].includes(body?.interval) ? body.interval : "1d";

    const requestedPresets: string[] = Array.isArray(body?.presets)
      ? body.presets.filter((p: unknown) => typeof p === "string").slice(0, MAX_SERIES)
      : ["SPX", "SXXP"];
    const customTickers: string[] = Array.isArray(body?.tickers)
      ? body.tickers
          .filter((t: unknown) => typeof t === "string" && t.trim().length > 0)
          .map((t: string) => t.trim().toUpperCase())
          .filter(isValidSymbol)
          .slice(0, MAX_SERIES)
      : [];

    // Series the caller wants in euros (its own lines); an index stays in its own currency.
    const inEur = new Set<string>(Array.isArray(body?.inEur) ? body.inEur.filter((t: unknown) => typeof t === "string").map((t: string) => t.trim().toUpperCase()) : []);
    const rates = new Map<string, Promise<DayClose[]>>();
    const euros = async (s: Series): Promise<DayClose[]> => {
      const c = currencyOf(s.currency);
      if (!c) throw new Error("devise inconnue");
      if (c.code === "EUR") return s.points;
      if (!rates.has(c.code)) rates.set(c.code, fetchBenchmark(`EUR${c.code}=X`, yahooRange, interval).then((r) => r.points));
      return closesInEur(s.points, await rates.get(c.code)!, c.per);
    };

    const fetches: { key: string; symbol: string }[] = [];
    for (const p of requestedPresets) {
      const sym = PRESETS[p.toUpperCase()];
      if (sym) fetches.push({ key: p.toUpperCase(), symbol: sym });
    }
    for (const t of customTickers) {
      fetches.push({ key: t, symbol: toYahooSymbol(t) });
    }

    const capped = fetches.slice(0, MAX_SERIES);
    const fetchResults: { key: string; data: { date: string; close: number }[] | null; error: string | null }[] = [];

    for (let i = 0; i < capped.length; i += MAX_CONCURRENT) {
      const batch = capped.slice(i, i + MAX_CONCURRENT);
      const settled = await Promise.all(
        batch.map(async (f) => {
          try {
            const series = await fetchBenchmark(f.symbol, yahooRange, interval);
            const data = inEur.has(f.key) ? await euros(series) : series.points;
            return { key: f.key, data, error: null as string | null };
          } catch (e) {
            return { key: f.key, data: null, error: e instanceof Error ? e.message : String(e) };
          }
        }),
      );
      fetchResults.push(...settled);
    }

    const seriesMaps: { key: string; map: Map<string, number> }[] = [];
    const errors: Record<string, string> = {};
    for (const r of fetchResults) {
      if (r.data && r.data.length > 0) {
        seriesMaps.push({ key: r.key, map: new Map(r.data.map((d) => [d.date, d.close])) });
      } else if (r.error) {
        errors[r.key] = r.error;
      }
    }

    const allDates = new Set<string>();
    for (const s of seriesMaps) for (const d of s.map.keys()) allDates.add(d);
    const sortedDates = Array.from(allDates).sort();

    const merged: BenchmarkPoint[] = sortedDates.map((date) => {
      const row: BenchmarkPoint = { date };
      for (const s of seriesMaps) {
        row[s.key] = s.map.get(date) ?? null;
      }
      return row;
    });

    return { status: 200, json: { benchmarks: merged, errors } };
  } catch (err) {
    console.error("benchmark-history failed:", err);
    return { status: 500, json: { error: "internal error" } };
  }
}


interface Series { currency: string | null; points: DayClose[] }
const YAHOO_HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];

async function fetchBenchmark(
  symbol: string,
  range: string,
  interval: string,
): Promise<Series> {
  let lastErr: Error | null = null;

  for (const host of YAHOO_HOSTS) {
    const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const resp = await fetch(url, {
        signal: controller.signal,
        headers: {
          // Same short User-Agent as the quotes (which Yahoo answers): a full browser
          // User-Agent without Yahoo's cookies gets HTTP 429 (seen on 9 December 2026).
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
          "Accept": "application/json",
        },
      });
      clearTimeout(timeout);

      if (!resp.ok) {
        lastErr = new Error(`HTTP ${resp.status} for ${symbol}@${host}`);
        continue;
      }

      const data = await resp.json();
      const result = data?.chart?.result?.[0];
      if (!result) {
        lastErr = new Error(`no data for ${symbol}@${host}`);
        continue;
      }

      const timestamps: number[] = result.timestamp ?? [];
      const closes: (number | null)[] = result.indicators?.quote?.[0]?.close ?? [];
      const out: { date: string; close: number }[] = [];
      for (let i = 0; i < timestamps.length; i++) {
        const c = closes[i];
        if (typeof c === "number" && c > 0) {
          const d = new Date(timestamps[i] * 1000);
          out.push({ date: d.toISOString().slice(0, 10), close: +c.toFixed(4) });
        }
      }

      if (out.length === 0) {
        lastErr = new Error(`no valid closes for ${symbol}@${host}`);
        continue;
      }

      return { currency: typeof result.meta?.currency === "string" ? result.meta.currency : null, points: out };
    } catch (e) {
      clearTimeout(timeout);
      lastErr = e instanceof Error ? e : new Error(String(e));
      continue;
    }
  }

  throw lastErr ?? new Error(`failed to fetch ${symbol}`);
}
