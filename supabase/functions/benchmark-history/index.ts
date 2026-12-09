import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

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
};

const MAX_SERIES = 20;
const MAX_CONCURRENT = 6;
const SYMBOL_RE = /^[A-Za-z0-9^.=:_-]{1,20}$/;

function isValidSymbol(s: string): boolean {
  return SYMBOL_RE.test(s);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const range = typeof body?.range === "string" ? body.range : "1y";
    const yahooRange = RANGE_MAP[range] ?? "1y";
    const interval = "1d";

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

    const fetches: { key: string; symbol: string }[] = [];
    for (const p of requestedPresets) {
      const sym = PRESETS[p.toUpperCase()];
      if (sym) fetches.push({ key: p.toUpperCase(), symbol: sym });
    }
    for (const t of customTickers) {
      fetches.push({ key: t, symbol: t });
    }

    const capped = fetches.slice(0, MAX_SERIES);
    const fetchResults: { key: string; data: { date: string; close: number }[] | null; error: string | null }[] = [];

    for (let i = 0; i < capped.length; i += MAX_CONCURRENT) {
      const batch = capped.slice(i, i + MAX_CONCURRENT);
      const settled = await Promise.all(
        batch.map(async (f) => {
          try {
            const data = await fetchBenchmark(f.symbol, yahooRange, interval);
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

    return new Response(JSON.stringify({ benchmarks: merged, errors }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("benchmark-history failed:", err);
    return new Response(
      JSON.stringify({ error: "internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});

const YAHOO_HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];

async function fetchBenchmark(
  symbol: string,
  range: string,
  interval: string,
): Promise<{ date: string; close: number }[]> {
  let lastErr: Error | null = null;

  for (const host of YAHOO_HOSTS) {
    const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const resp = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.5",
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

      return out;
    } catch (e) {
      clearTimeout(timeout);
      lastErr = e instanceof Error ? e : new Error(String(e));
      continue;
    }
  }

  throw lastErr ?? new Error(`failed to fetch ${symbol}`);
}
