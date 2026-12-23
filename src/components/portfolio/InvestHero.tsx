import { axisDate, dayMonth, monthTicks } from '@/chartDates';
import { useState, type ReactNode } from 'react';
import { Area, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { BrokerOrder, Holding } from '@/types';
import { chartTip } from '@/components/ChartTip';
import { eur0, fr } from '@/format';
import { useHeroPerf, type HeroPeriod } from '@/components/portfolio/useHeroPerf';

const PERIODS: { key: HeroPeriod; label: string; title: string; words: string }[] = [
  { key: '1m', label: '1 mois', title: 'Le dernier mois', words: 'sur 1 mois' },
  { key: '6m', label: '6 mois', title: 'Les 6 derniers mois', words: 'sur 6 mois' },
  { key: '1y', label: '1 an', title: 'La dernière année', words: 'sur 1 an' },
  { key: 'all', label: 'Tout', title: 'Depuis ton premier ordre enregistré', words: 'depuis le début' },
];
/** ETF, shares, cash: light enough to read on the dark band (same as the overview's band). */
export const MIX_COLORS = { etf: '#8fc1d6', stock: '#c4cf8f', cash: '#e8d5c0' };
const fmtDate = (iso: string) => iso.split('-').reverse().join('/');
const pct = (v: number, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fr(Math.abs(v), d)}\u00a0%`;
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur0(Math.abs(v))}`;

export interface Mix { etf: number; stock: number; cash: number }

/** A small framed box on the band (« Aujourd’hui », « Liquidités à placer »…). */
export function HeroBox({ label, value, tone, children, title }: { label: string; value: string; tone?: 'up' | 'down'; children?: ReactNode; title?: string }) {
  return (
    <div className="rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5" title={title}>
      <div className="text-[12px] text-[#e9dccd]">{label}</div>
      <div className={`font-display num mt-0.5 text-[19px] font-semibold ${tone === 'up' ? 'text-[#c9f0d6]' : tone === 'down' ? 'text-[#ffc9c2]' : 'text-white'}`}>{value}</div>
      {children && <div className="mt-0.5 text-[11.5px] text-[#e9dccd]">{children}</div>}
    </div>
  );
}

/**
 * Investissements' band (all accounts or one): the value, the unrealized gain, ETF / shares / cash in one bar,
 * two boxes, and the performance curve against the MSCI World.
 */
export default function InvestHero({ label, total, pnl, pnlPct, invested, mix, boxes, orders, holdings, curveLabel }: {
  label: string; total: number; pnl: number; pnlPct: number; invested: number; mix: Mix; boxes: ReactNode;
  orders: BrokerOrder[]; holdings: Holding[]; curveLabel: string;
}) {
  const [period, setPeriod] = useState<HeroPeriod>('1y');
  const perf = useHeroPerf(orders, holdings, period);
  const sum = mix.etf + mix.stock + mix.cash;
  const parts = ([['etf', 'ETF'], ['stock', 'Actions'], ['cash', 'À placer']] as const).filter(([k]) => mix[k] > 0.5);
  const start = perf?.rows[0]?.date ?? '';
  const words = period === 'all' && start ? `depuis le ${dayMonth(start)}` : PERIODS.find((p) => p.key === period)!.words;
  const tick = axisDate(start, perf?.rows.at(-1)?.date ?? '');
  return (
    <section aria-label={label} className="grid gap-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] px-6 py-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="text-[13px] text-[#e9dccd]">{label}</div>
        <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]">{eur0(total)}</div>
        {invested > 0 && (
          <div className="num mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]" title="Ce que tes lignes gagnent (ou perdent) par rapport à leur prix d’achat, frais compris. Pas encore encaissé.">
            <span className={`rounded-full bg-white/15 px-2.5 py-0.5 font-semibold ${pnl >= 0 ? 'text-[#c9f0d6]' : 'text-[#ffc9c2]'}`}>{pnl >= 0 ? '▲' : '▼'} {signed(pnl)} · {pct(pnlPct)}</span>
            <span className="text-[#e9dccd]">de plus-value sur {eur0(invested)} investis</span>
          </div>
        )}
        {sum > 0 && (
          <>
            <div className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={parts.map(([k, l]) => `${l} ${fr((mix[k] / sum) * 100, 0)} %`).join(', ')}>
              {parts.map(([k]) => <i key={k} style={{ width: `${(mix[k] / sum) * 100}%`, background: MIX_COLORS[k] }} />)}
            </div>
            <div className="num mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px] text-[#e9dccd]">
              {parts.map(([k, l]) => (
                <span key={k} className="whitespace-nowrap" title={`${l} : ${eur0(mix[k])}`}><span style={{ color: MIX_COLORS[k] }}>●</span> {l}{'\u00a0'}{fr((mix[k] / sum) * 100, 0)}{'\u00a0'}%</span>
              ))}
            </div>
          </>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2.5">{boxes}</div>
      </div>
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="num text-[13px] text-[#e9dccd]" title={`Ta performance, versements retirés (un achat n’est pas un gain), comparée au MSCI World (ETF Amundi CW8, en euros).${period === 'all' && start ? ` La courbe part de ton premier ordre noté (${dayMonth(start)}) : la plus-value, elle, compare au prix d’achat (PRU), d’où un chiffre différent si tu as noté tes lignes après les avoir achetées.` : ''}`}>
            {curveLabel} {words}{perf && <> · <b className="font-semibold text-white">{pct(perf.toi)}</b>{perf.world !== null && <> · MSCI World {pct(perf.world)}</>}</>}
          </span>
          <div className="flex gap-0.5 rounded-full bg-white/10 p-[3px]" role="group" aria-label="Période">
            {PERIODS.map((p) => (
              <button key={p.key} type="button" title={p.title} aria-pressed={period === p.key} onClick={() => setPeriod(p.key)}
                className={`rounded-full px-3 py-1 text-xs font-medium ${period === p.key ? 'bg-white text-[rgb(var(--band-1))]' : 'text-[#f1e6da] hover:bg-white/10'}`}>{p.label}</button>
            ))}
          </div>
        </div>
        {perf ? (
          <>
            <div className="mt-2 h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={perf.rows} margin={{ top: 8, right: 18, left: 0, bottom: 0 }}>
                  <defs><linearGradient id="investFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#fff" stopOpacity={0.25} /><stop offset="100%" stopColor="#fff" stopOpacity={0} /></linearGradient></defs>
                  <XAxis dataKey="date" ticks={monthTicks(perf.rows.map((r) => r.date))} tick={{ fill: '#e0cfbd', fontSize: 11 }} tickFormatter={tick} minTickGap={50} axisLine={false} tickLine={false} />
                  <YAxis hide domain={['auto', 'auto']} />
                  <Tooltip content={chartTip({ title: (d) => fmtDate(String(d)), value: (v) => pct(v, 2), name: (k) => (k === 'toi' ? 'Toi' : 'MSCI World') })} />
                  <Area type="monotone" dataKey="toi" stroke="#fff" strokeWidth={2.2} fill="url(#investFill)" dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="world" stroke="#e9c9a8" strokeWidth={1.6} strokeDasharray="5 4" dot={false} isAnimationActive={false} connectNulls />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-1 text-[11.5px] text-[#e9dccd]"><span className="text-white">━</span> toi · <span className="text-[#e9c9a8]">┅</span> MSCI World</div>
          </>
        ) : (
          <p className="mt-6 max-w-md text-[13px] text-[#e9dccd]">{orders.some((o) => o.ticker !== 'DEPOT' && o.ticker !== 'DCA') ? 'Courbe en cours de lecture… (il faut les cours de Yahoo et au moins 2 jours).' : 'La courbe apparaîtra avec ton premier achat : « Nouvel ordre ».'}</p>
        )}
      </div>
    </section>
  );
}
