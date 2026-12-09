import { useEffect, useState, useMemo, useCallback } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import { Activity, Plus, X, TrendingUp, LineChart as LineChartIcon } from 'lucide-react';
import type { Snapshot } from '@/types';
import { useChartColors } from '@/theme';
import { supabase, type SnapshotRow } from '@/supabase';
import { useLocalStorage } from '@/useLocalStorage';

interface BenchmarkPoint {
  date: string;
  [ticker: string]: string | number | null;
}

interface ChartRow {
  date: string;
  [key: string]: string | number | null;
}

const RANGES = [
  { key: '1mo', label: '1M' },
  { key: '3mo', label: '3M' },
  { key: '6mo', label: '6M' },
  { key: '1y', label: '1A' },
  { key: '2y', label: '2A' },
  { key: '5y', label: '5A' },
  { key: '10y', label: '10A' },
  { key: '15y', label: '15A' },
  { key: '20y', label: '20A' },
] as const;

interface PresetDef {
  key: string;
  label: string;
  color: string;
}

const PRESETS: PresetDef[] = [
  { key: 'SPX', label: 'S&P 500', color: '#6366f1' },
  { key: 'SXXP', label: 'Euro Stoxx 600', color: '#f59e0b' },
  { key: 'WORLD', label: 'MSCI World', color: '#14b8a6' },
  { key: 'NDX', label: 'Nasdaq 100', color: '#ec4899' },
];

const PORTFOLIO_COLOR = '#22c55e';
const CUSTOM_COLORS = ['#8b5cf6', '#0ea5e9', '#f43f5e', '#eab308', '#a855f7', '#06b6d4'];

export default function PerformanceChart({ snapshots }: { snapshots: Snapshot[] }) {
  const [range, setRange] = useState<(typeof RANGES)[number]['key']>('1y');
  const [chartMode, setChartMode] = useLocalStorage<'perf' | 'cumul'>('perf-chart-mode', 'perf');
  const [benchmarks, setBenchmarks] = useState<BenchmarkPoint[]>([]);
  const [benchErrors, setBenchErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const colors = useChartColors();

  const [activePresets, setActivePresets] = useLocalStorage<string[]>('perf-presets', ['SPX', 'SXXP']);
  const [customTickers, setCustomTickers] = useLocalStorage<string[]>('perf-tickers', []);
  const [hiddenSeries, setHiddenSeries] = useLocalStorage<string[]>('perf-hidden', []);
  const [tickerInput, setTickerInput] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const togglePreset = (key: string) => {
    setActivePresets((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key],
    );
  };

  const addTicker = useCallback(() => {
    const t = tickerInput.trim().toUpperCase();
    if (!t) return;
    if (customTickers.includes(t) || activePresets.includes(t)) {
      setAddError('Déjà ajouté');
      return;
    }
    if (t.length > 10) {
      setAddError('Ticker trop long');
      return;
    }
    setCustomTickers((prev) => [...prev, t]);
    setTickerInput('');
    setAddError(null);
  }, [tickerInput, customTickers, activePresets, setCustomTickers]);

  const removeTicker = (t: string) => {
    setCustomTickers((prev) => prev.filter((x) => x !== t));
    setHiddenSeries((prev) => prev.filter((s) => s !== t));
  };

  const toggleSeries = (key: string) => {
    setHiddenSeries((prev) =>
      prev.includes(key) ? prev.filter((s) => s !== key) : [...prev, key],
    );
  };

  useEffect(() => {
    setLoading(true);
    setError(null);
    const ctrl = new AbortController();
    const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/benchmark-history`;
    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ range, presets: activePresets, tickers: customTickers }),
      signal: ctrl.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        if (!data?.benchmarks) throw new Error('format inattendu');
        setBenchmarks(data.benchmarks as BenchmarkPoint[]);
        setBenchErrors((data.errors ?? {}) as Record<string, string>);
      })
      .catch((e) => {
        if (e.name !== 'AbortError') {
          setError(e.message || 'échec du chargement');
          setBenchmarks([]);
          setBenchErrors({});
        }
      })
      .finally(() => setLoading(false));
    return () => ctrl.abort();
  }, [range, activePresets, customTickers]);

  const allSeries = useMemo(() => {
    const series: { key: string; label: string; color: string; isPortfolio: boolean }[] = [
      { key: 'portefeuille', label: 'Portefeuille', color: PORTFOLIO_COLOR, isPortfolio: true },
    ];
    for (const p of PRESETS) {
      if (activePresets.includes(p.key)) {
        series.push({ key: p.key, label: p.label, color: p.color, isPortfolio: false });
      }
    }
    customTickers.forEach((t, i) => {
      series.push({
        key: t,
        label: t,
        color: CUSTOM_COLORS[i % CUSTOM_COLORS.length],
        isPortfolio: false,
      });
    });
    return series;
  }, [activePresets, customTickers]);

  const rangeDays = useMemo(() => {
    switch (range) {
      case '1mo': return 30;
      case '3mo': return 90;
      case '6mo': return 180;
      case '1y': return 365;
      case '2y': return 730;
      case '5y': return 1825;
      case '10y': return 3650;
      case '15y': return 5475;
      case '20y': return 7300;
      default: return Infinity;
    }
  }, [range]);

  const filteredSnapshots = useMemo(() => {
    if (rangeDays === Infinity) return snapshots;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - rangeDays);
    const cutoffStr = cutoff.toISOString().slice(0, 10);
    return snapshots.filter((s) => s.date >= cutoffStr);
  }, [snapshots, rangeDays]);

  const filteredBenchmarks = useMemo(() => {
    if (rangeDays === Infinity) return benchmarks;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - rangeDays);
    const cutoffStr = cutoff.toISOString().slice(0, 10);
    return benchmarks.filter((b) => b.date >= cutoffStr);
  }, [benchmarks, rangeDays]);

  const chartData = useMemo<ChartRow[]>(() => {
    const validSnaps = filteredSnapshots.filter((s) => s.value != null && s.value > 0);
    const snapMap = new Map(validSnaps.map((s) => [s.date, s.value]));
    const lastPortfolioDate =
      validSnaps.length > 0 ? validSnaps[validSnaps.length - 1].date : null;

    const benchMap = new Map(filteredBenchmarks.map((b) => [b.date, b]));
    const allDates = Array.from(
      new Set([...snapMap.keys(), ...benchMap.keys()]),
    ).sort();

    let lastPortVal: number | null = null;
    const lastBenchVals: Record<string, number | null> = {};
    for (const s of allSeries) if (!s.isPortfolio) lastBenchVals[s.key] = null;

    const rows: ChartRow[] = allDates.map((date) => {
      const row: ChartRow = { date };
      if (lastPortfolioDate && date <= lastPortfolioDate) {
        const snapVal = snapMap.get(date);
        if (snapVal != null) lastPortVal = snapVal;
        row.portefeuille = lastPortVal;
      } else {
        row.portefeuille = null;
      }
      for (const s of allSeries) {
        if (!s.isPortfolio) {
          const benchVal = benchMap.get(date)?.[s.key] ?? null;
          if (benchVal != null) lastBenchVals[s.key] = benchVal as number;
          row[s.key] = lastBenchVals[s.key];
        }
      }
      return row;
    });

    const firstVals: Record<string, number | null> = {};
    for (const s of allSeries) {
      firstVals[s.key] =
        (rows.find((r) => r[s.key] != null)?.[s.key] as number | null) ?? null;
    }

    return rows.map((r) => {
      const out: ChartRow = { date: r.date };
      for (const s of allSeries) {
        const v = r[s.key];
        const first = firstVals[s.key];
        out[s.key] =
          first && v != null
            ? +(((v as number) / first - 1) * 100).toFixed(2)
            : null;
      }
      return out;
    });
  }, [filteredSnapshots, filteredBenchmarks, allSeries]);

  const periodicData = useMemo<ChartRow[]>(() => {
    if (chartData.length < 2) return chartData;
    const out: ChartRow[] = [chartData[0]];
    for (let i = 1; i < chartData.length; i++) {
      const prev = chartData[i - 1];
      const cur = chartData[i];
      const row: ChartRow = { date: cur.date };
      for (const s of allSeries) {
        const pv = prev[s.key];
        const cv = cur[s.key];
        row[s.key] = pv != null && cv != null ? +((cv as number) - (pv as number)).toFixed(2) : null;
      }
      out.push(row);
    }
    return out;
  }, [chartData, allSeries]);

  const activeData = chartMode === 'perf' ? periodicData : chartData;

  const perf = useMemo(() => {
    const last = chartData[chartData.length - 1];
    if (!last) return {} as Record<string, number | null>;
    const out: Record<string, number | null> = {};
    for (const s of allSeries) {
      const v = last[s.key];
      out[s.key] = v != null ? (v as number) : null;
    }
    return out;
  }, [chartData, allSeries]);

  const hasData = activeData.some((r) =>
    allSeries.some((s) => r[s.key] != null),
  );

  return (
    <section className="card flex flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-line-soft px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-brand" />
          <h2 className="text-sm font-semibold text-ink">Performance comparée</h2>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex gap-1 rounded-lg bg-bg-hover p-0.5">
            <button
              onClick={() => setChartMode('perf')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                chartMode === 'perf'
                  ? 'bg-bg-panel text-ink shadow-sm border border-line-soft'
                  : 'text-ink-faint hover:text-ink'
              }`}
            >
              <LineChartIcon className="h-3.5 w-3.5" />
              Performance
            </button>
            <button
              onClick={() => setChartMode('cumul')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                chartMode === 'cumul'
                  ? 'bg-bg-panel text-ink shadow-sm border border-line-soft'
                  : 'text-ink-faint hover:text-ink'
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" />
              Cumulée
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {RANGES.map((r) => (
              <button
                key={r.key}
                onClick={() => setRange(r.key)}
                className={`rounded-md px-2 py-1 text-xs font-medium transition ${
                  range === r.key
                    ? 'bg-brand-glow text-brand border border-brand/30'
                    : 'text-ink-faint hover:text-ink border border-transparent'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="px-5 pt-4 pb-2 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-ink-faint mr-1">Indices:</span>
        {PRESETS.map((p) => {
          const active = activePresets.includes(p.key);
          return (
            <button
              key={p.key}
              onClick={() => togglePreset(p.key)}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                active
                  ? 'border-transparent text-white'
                  : 'border-line-soft text-ink-faint hover:text-ink hover:border-line'
              }`}
              style={active ? { background: p.color } : undefined}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={active ? { background: 'white' } : { background: p.color }}
              />
              {p.label}
            </button>
          );
        })}
      </div>

      <div className="px-5 pb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={tickerInput}
            onChange={(e) => {
              setTickerInput(e.target.value);
              setAddError(null);
            }}
            onKeyDown={(e) => e.key === 'Enter' && addTicker()}
            placeholder="Ticker (ex: AAPL)"
            maxLength={10}
            className="w-28 rounded-md border border-line-soft bg-bg-input px-2.5 py-1 text-xs text-ink placeholder:text-ink-faint focus:outline-none focus:border-brand/40"
          />
          <button
            onClick={addTicker}
            className="flex items-center gap-1 rounded-md border border-line-soft px-2.5 py-1 text-xs font-medium text-ink-faint hover:text-ink hover:border-brand/30 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Ajouter
          </button>
        </div>
        {addError && <span className="text-xs text-accent-red">{addError}</span>}
        {customTickers.map((t, i) => {
          const color = CUSTOM_COLORS[i % CUSTOM_COLORS.length];
          return (
            <span
              key={t}
              className="flex items-center gap-1.5 rounded-full border border-line-soft py-1 pl-3 pr-1.5 text-xs font-medium text-ink"
            >
              <span className="h-2 w-2 rounded-full" style={{ background: color }} />
              {t}
              <button
                onClick={() => removeTicker(t)}
                className="ml-0.5 rounded-full p-0.5 text-ink-faint hover:text-accent-red hover:bg-accent-red/10 transition"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          );
        })}
      </div>

      <div className="px-5 pb-3 flex flex-wrap gap-3">
        {allSeries.map((s) => {
          const hidden = hiddenSeries.includes(s.key);
          const value = perf[s.key];
          const display = value != null ? `${value >= 0 ? '+' : ''}${value.toFixed(1)}%` : '—';
          return (
            <button
              key={s.key}
              onClick={() => toggleSeries(s.key)}
              className="flex items-center gap-1.5 transition"
              title={hidden ? 'Afficher' : 'Masquer'}
            >
              <span
                className="h-2.5 w-2.5 rounded-full transition"
                style={{
                  background: hidden ? 'transparent' : s.color,
                  border: hidden ? `1.5px solid ${s.color}` : 'none',
                }}
              />
              <span
                className={`text-xs transition ${hidden ? 'text-ink-faint line-through' : 'text-ink-faint'}`}
              >
                {s.label}
              </span>
              <span
                className={`text-xs font-semibold transition ${
                  hidden ? 'text-ink-faint' : value == null ? 'text-ink-faint' : value >= 0 ? 'text-brand' : 'text-accent-red'
                }`}
              >
                {display}
              </span>
            </button>
          );
        })}
      </div>

      <div className="px-5 pb-5">
        {loading && (
          <div className="flex items-center justify-center h-[400px] text-ink-faint text-sm">
            Chargement des données de marché…
          </div>
        )}
        {error && !loading && !hasData && (
          <div className="flex items-center justify-center h-[400px] text-accent-red text-sm">
            Erreur: {error}
          </div>
        )}
        {error && !loading && hasData && (
          <div className="flex items-center gap-2 px-1 pb-2 text-xs text-accent-red/80">
            Indices de comparaison indisponibles ({error})
          </div>
        )}
        {Object.keys(benchErrors).length > 0 && !loading && (
          <div className="flex flex-wrap items-center gap-2 px-1 pb-2 text-xs text-ink-faint">
            <span>Données indisponibles:</span>
            {Object.entries(benchErrors).map(([key, msg]) => (
              <span
                key={key}
                className="rounded-full bg-bg-hover px-2 py-0.5 text-ink-faint"
                title={msg}
              >
                {key}
              </span>
            ))}
          </div>
        )}
        {!loading && !hasData && (
          <div className="flex items-center justify-center h-[400px] text-ink-faint text-sm text-center">
            Pas encore d'historique. Le graphique se remplit au fur et à mesure
            que tu utilises l'app (un point par jour).
          </div>
        )}
        {!loading && hasData && (
          <ResponsiveContainer width="100%" height={400}>
            <LineChart data={activeData} margin={{ top: 10, right: 15, left: 5, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} />
              <XAxis
                dataKey="date"
                tick={{ fill: colors.text, fontSize: 11 }}
                tickFormatter={(d: string) => {
                  const dt = new Date(d);
                  if (rangeDays >= 3650) {
                    return String(dt.getFullYear());
                  }
                  const mon = dt.toLocaleString('fr-FR', { month: 'short' }).replace('.', '');
                  const yr = String(dt.getFullYear()).slice(2);
                  return `${mon} ${yr}`;
                }}
                minTickGap={40}
              />
              <YAxis
                tick={{ fill: colors.text, fontSize: 12 }}
                tickFormatter={(v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(0)}${chartMode === 'perf' ? 'pp' : '%'}`}
                domain={['dataMin - 5', 'dataMax + 5']}
                width={55}
              />
              <ReferenceLine y={0} stroke={colors.border} strokeWidth={1} />
              <Tooltip
                contentStyle={{
                  background: colors.tooltipBg,
                  border: `1px solid ${colors.grid}`,
                  borderRadius: 8,
                  fontSize: 13,
                  padding: '8px 12px',
                }}
                labelStyle={{ color: colors.text, fontWeight: 600 }}
                formatter={(v: number | string, name: string) => {
                  const n = Number(v);
                  return [v != null ? `${n >= 0 ? '+' : ''}${n.toFixed(1)}${chartMode === 'perf' ? 'pp' : '%'}` : '—', String(name)];
                }}
              />
              {allSeries.map((s) => (
                !hiddenSeries.includes(s.key) && (
                  <Line
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    stroke={s.color}
                    strokeWidth={s.isPortfolio ? 3 : 2}
                    dot={false}
                    connectNulls
                    name={s.label}
                    strokeDasharray={s.isPortfolio ? undefined : '5 3'}
                  />
                )
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
