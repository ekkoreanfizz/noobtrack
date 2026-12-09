import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const EXCHANGE_MAP: Record<string, string> = {
  EPA: ".PA", LON: ".L", AMS: ".AS", ETR: ".DE", SWX: ".SW",
  BIT: ".MI", BME: ".MC", TOR: ".TO", ASX: ".AX", TPE: ".TW",
  TSE: ".T", HKG: ".HK", NASDAQ: "", NYSE: "", AMEX: "",
};

function toYahooSymbol(ticker: string): string {
  if (!ticker.includes(":")) return ticker;
  const [exchange, symbol] = ticker.split(":");
  const suffix = EXCHANGE_MAP[exchange.toUpperCase()];
  return suffix !== undefined ? `${symbol}${suffix}` : `${exchange}.${symbol}`;
}

async function fetchPrice(ticker: string): Promise<number | null> {
  const yahooSymbol = toYahooSymbol(ticker);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1d&range=5d`;
  const resp = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36" },
  });
  if (!resp.ok) return null;
  const data = await resp.json();
  const result = data?.chart?.result?.[0];
  if (!result) return null;
  const meta = result.meta;
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  const price = meta.regularMarketPrice ?? closes[closes.length - 1] ?? null;
  return typeof price === "number" ? +price.toFixed(4) : null;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // ── Authorization: this job rewrites snapshots for every user, so it may only
  // be triggered by the scheduler, which presents a shared secret held in the
  // service-role-only `app_secrets` table. A project anon key is NOT enough.
  const provided = req.headers.get("x-cron-secret") ?? "";
  let expected = "";
  try {
    const { data } = await supabase
      .from("app_secrets").select("value").eq("key", "cron_snapshot_secret").maybeSingle();
    expected = data?.value ?? "";
  } catch {
    expected = "";
  }

  const ok =
    expected.length > 0 &&
    provided.length === expected.length &&
    timingSafeEqual(provided, expected);

  if (!ok) {
    return new Response(JSON.stringify({ error: "forbidden" }), {
      status: 403,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {    // ── 1. Discover all user_ids that have data ──
    const { data: holdingsUsers } = await supabase
      .from("holdings").select("user_id").not("user_id", "is", null);
    const { data: envUsers } = await supabase
      .from("broker_envelopes").select("user_id").not("user_id", "is", null);
    const { data: savingsUsers } = await supabase
      .from("savings_accounts").select("user_id").not("user_id", "is", null);
    const { data: reUsers } = await supabase
      .from("real_estate_assets").select("user_id").not("user_id", "is", null);
    const { data: empUsers } = await supabase
      .from("envelopes").select("user_id").not("user_id", "is", null);

    const userIds = new Set<string>();
    for (const row of [...(holdingsUsers ?? []), ...(envUsers ?? []), ...(savingsUsers ?? []), ...(reUsers ?? []), ...(empUsers ?? [])]) {
      if (row.user_id) userIds.add(row.user_id);
    }

    const today = new Date().toISOString().slice(0, 10);

    // ── 2. For each user, compute and upsert snapshots ──
    for (const user_id of userIds) {
      // Holdings
      const { data: holdings } = await supabase
        .from("holdings")
        .select("id, ticker, qty, pru, price, dividend")
        .eq("user_id", user_id);

      let investmentsStocks = 0;
      let totalCost = 0;
      let totalDividends = 0;
      if (holdings && holdings.length > 0) {
        const BATCH = 8;
        for (let i = 0; i < holdings.length; i += BATCH) {
          const batch = holdings.slice(i, i + BATCH);
          const results = await Promise.allSettled(
            batch.map(async (h) => {
              const price = await fetchPrice(h.ticker);
              return { id: h.id, price, qty: Number(h.qty), pru: Number(h.pru) };
            }),
          );
          for (let j = 0; j < results.length; j++) {
            const r = results[j];
            const h = batch[j];
            totalCost += Number(h.pru) * Number(h.qty);
            totalDividends += Number(h.dividend ?? 0) * Number(h.qty);
            if (r.status === "fulfilled" && r.value.price != null) {
              investmentsStocks += r.value.price * r.value.qty;
              await supabase.from("holdings").update({ price: r.value.price }).eq("id", r.value.id);
            } else {
              investmentsStocks += Number(h.price) * Number(h.qty);
            }
          }
        }
      }

      // Broker cash
      const { data: brokerEnvs } = await supabase
        .from("broker_envelopes").select("cash").eq("user_id", user_id);
      const brokerCashTotal = (brokerEnvs ?? []).reduce((s, e) => s + Number(e.cash), 0);

      // Savings
      const { data: savings } = await supabase
        .from("savings_accounts").select("balance").eq("user_id", user_id);
      const savingsTotal = (savings ?? []).reduce((s, a) => s + Number(a.balance), 0);

      // Employee savings
      const { data: envelopes } = await supabase
        .from("envelopes").select("kind, balance").eq("user_id", user_id);
      const employeeSavingsTotal = (envelopes ?? [])
        .filter((e) => e.kind === "entreprise")
        .reduce((s, e) => s + Number(e.balance), 0);

      // Real estate
      const { data: realEstate } = await supabase
        .from("real_estate_assets").select("estimated_value, remaining_credit").eq("user_id", user_id);
      const realEstateTotal = (realEstate ?? []).reduce(
        (s, a) => s + (Number(a.estimated_value) - Number(a.remaining_credit)),
        0,
      );

      const investmentsTotal = investmentsStocks + brokerCashTotal;
      const netWorth = savingsTotal + investmentsTotal + employeeSavingsTotal + realEstateTotal;

      await supabase.from("net_worth_snapshots").upsert({
        snap_date: today,
        total_net_worth: +netWorth.toFixed(2),
        savings: +savingsTotal.toFixed(2),
        investments: +investmentsTotal.toFixed(2),
        employee_savings: +employeeSavingsTotal.toFixed(2),
        real_estate: +realEstateTotal.toFixed(2),
        user_id,
      }, { onConflict: "snap_date,user_id" });

      await supabase.from("portfolio_snapshots").upsert({
        snap_date: today,
        total_value: +investmentsTotal.toFixed(2),
        total_cost: +totalCost.toFixed(2),
        dividends_annual: +totalDividends.toFixed(2),
        user_id,
      }, { onConflict: "snap_date,user_id" });
    }

    return new Response(JSON.stringify({
      success: true,
      users_snapshotted: userIds.size,
      date: today,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("daily-snapshot failed:", err);
    return new Response(
      JSON.stringify({ error: "internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
