import Amount from '@/components/Amount';
import PeriodButtons from '@/components/PeriodButtons';
import { dayMonth, dayMs, msDay, timeAxis, type CurvePeriod } from '@/chartDates';
import { useState, type ReactNode } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { BrokerOrder } from '@/types';
import { chartTip } from '@/components/ChartTip';
import { wholePercents, eur0, fr, niceTicks } from '@/format';
import type { Flow } from '@/returnRate';
import { useHeroPerf } from '@/components/portfolio/useHeroPerf';

const WORDS: Record<CurvePeriod, string> = { '1w': 'sur 7 jours', '1m': 'sur 1 mois', '6m': 'sur 6 mois', '1y': 'sur 1 an', all: '' };
/** ETF, shares, cash: light enough to read on the dark band (same as the overview's band). */
export const MIX_COLORS = { etf: '#8fc1d6', stock: '#c4cf8f', cash: '#e8d5c0' };
const fmtDate = (iso: string) => iso.split('-').reverse().join('/');
const pct = (v: number, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fr(Math.abs(v), d)}\u00a0%`;
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur0(Math.abs(v))}`;

/** Sample of a curve's stroke, next to its name. */
const Mark = ({ color, dashed }: { color: string; dashed?: boolean }) => (
  <svg aria-hidden="true" width="18" height="8" className="mr-0.5 inline-block align-middle"><line x1="0" y1="4" x2="18" y2="4" stroke={color} strokeWidth="2.2" strokeDasharray={dashed ? '5 3' : undefined} /></svg>
);

export interface Mix { etf: number; stock: number; cash: number }

/** A small framed box on the band (« Aujourd’hui », « Dividendes »…). */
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
export default function InvestHero({ label, total, pnl, pnlPct, invested, mix, boxes, orders, dividends, curveLabel, leftOut = [] }: {
  label: string; total: number; pnl: number; pnlPct: number; invested: number; mix: Mix; boxes: ReactNode;
  orders: BrokerOrder[]; /** In euros. */ dividends: Flow[]; curveLabel: string;
  /** Names of the accounts that the curve does not follow. */
  leftOut?: string[];
}) {
  const [asked, setPeriod] = useState<CurvePeriod>('1y');
  const perf = useHeroPerf(orders, asked, dividends);
  const sum = mix.etf + mix.stock + mix.cash;
  const parts = ([['stock', 'Actions'], ['etf', 'ETF'], ['cash', 'Liquidités']] as const).filter(([k]) => mix[k] > 0.5);
  const pcts = wholePercents(parts.map(([k]) => mix[k]));
  const start = perf?.rows[0]?.date ?? '';
  const words = perf ? (perf.period === 'all' ? `depuis le ${dayMonth(start)}` : WORDS[perf.period]) : '';
  const sinceFirst = !!perf && start === perf.first;
  const rows = perf?.rows.map((r) => ({ ...r, t: dayMs(r.date) })) ?? [];
  const axis = perf ? timeAxis(start, perf.rows.at(-1)!.date) : null;
  // The scale: round percentages around both curves, 0 always in view (that is where they start).
  const values = [0, ...rows.flatMap((r) => [r.toi, r.world])].filter((v): v is number => typeof v === 'number');
  const low = Math.min(...values), high = Math.max(...values), air = (high - low) * 0.06 || 0.5;
  const domain: [number, number] = [low - air, high + air];
  const ticks = niceTicks(low, high, 4).filter((v) => v >= domain[0] && v <= domain[1]);
  const digits = ticks.every((v) => Number.isInteger(v)) ? 0 : 1;
  const gapNote = perf && sinceFirst && invested > 0 && Math.abs(pnlPct - perf.toi) >= 2
    ? `\nLa courbe part du ${dayMonth(start)} (premier ordre noté), la plus-value de ${pct(pnlPct)} part de tes prix d’achat.` : '';
  return (
    <section aria-label={label} className="page-band grid gap-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] px-6 py-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col">
        <div className="text-[13px] text-[#e9dccd]">{label}</div>
        <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]"><Amount value={total} /></div>
        {invested > 0 && (
          <div className="num mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]" title="Ce que tes lignes gagnent (ou perdent) par rapport à leur prix d’achat, frais compris. Pas encore encaissé.">
            <span className={`rounded-full bg-white/15 px-2.5 py-0.5 font-semibold ${pnl >= 0 ? 'text-[#c9f0d6]' : 'text-[#ffc9c2]'}`}>{pnl >= 0 ? '▲' : '▼'} {signed(pnl)} · {pct(pnlPct)}</span>
            <span className="text-[#e9dccd]">de plus-value sur {eur0(invested)} investis</span>
          </div>
        )}
        {sum > 0 && (
          <>
            <div className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={parts.map(([, l], i) => `${l} ${pcts[i]}\u00a0%`).join(', ')}>
              {parts.map(([k]) => <i key={k} style={{ width: `${(mix[k] / sum) * 100}%`, background: MIX_COLORS[k] }} />)}
            </div>
            <div className="num mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px] text-[#e9dccd]">
              {parts.map(([k, l], i) => (
                <span key={k} className="whitespace-nowrap" title={`${l} : ${eur0(mix[k])}`}><span style={{ color: MIX_COLORS[k] }}>●</span> {l}{'\u00a0'}{pcts[i]}{'\u00a0'}%</span>
              ))}
            </div>
          </>
        )}
        <div className="band-foot mt-4 grid grid-cols-2 gap-2.5">{boxes}</div>
      </div>
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="num text-[13px] text-[#e9dccd]" title={`Ta performance, versements retirés (un achat n’est pas un gain) et dividendes notés compris, comparée au MSCI World (ETF Amundi CW8, en euros, qui réinvestit ses dividendes).${gapNote}`}>
            <div>{curveLabel} {words}{leftOut.length > 0 && perf && <span title="Un compte lu sur relevé n’a pas d’ordres datés : sa performance jour par jour ne peut pas être calculée."> (hors {leftOut.join(' et ')})</span>}</div>
            {perf && (
              <div className="mt-0.5 flex flex-wrap gap-x-4">
                <span className="whitespace-nowrap"><Mark color="#fff" /> Toi <b className="font-semibold text-white">{pct(perf.toi)}</b></span>
                {perf.world !== null && <span className="whitespace-nowrap"><Mark color="#e9c9a8" dashed /> MSCI World <b className="font-semibold text-[#f3dcc3]">{pct(perf.world)}</b></span>}
              </div>
            )}
          </div>
          <PeriodButtons value={perf?.period ?? asked} onChange={setPeriod} first={perf?.first ?? ''} last={perf?.last ?? ''} />
        </div>
        {perf ? (
            <div className="mt-2 min-h-[200px] flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={rows} margin={{ top: 8, right: 18, left: 0, bottom: 0 }}>
                  <defs><linearGradient id="investFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#fff" stopOpacity={0.25} /><stop offset="100%" stopColor="#fff" stopOpacity={0} /></linearGradient></defs>
                  <XAxis {...axis} tick={{ fill: '#e0cfbd', fontSize: 11 }} minTickGap={24} axisLine={false} tickLine={false} />
                  <CartesianGrid syncWithTicks vertical={false} stroke="#fff" strokeOpacity={0.12} />
                  <YAxis ticks={ticks} domain={domain} interval={0} width={46} tick={{ fill: '#e0cfbd', fontSize: 11 }} tickFormatter={(v: number) => pct(v, digits)} axisLine={false} tickLine={false} />
                  {low < 0 && <ReferenceLine y={0} stroke="#fff" strokeOpacity={0.35} />}
                  <Tooltip content={chartTip({ title: (d) => fmtDate(msDay(Number(d))), value: (v) => pct(v, 2), name: (k) => (k === 'toi' ? 'Toi' : 'MSCI World') })} />
                  <Area type="linear" baseValue={domain[0]} dataKey="toi" stroke="#fff" strokeWidth={2.2} fill="url(#investFill)" dot={false} isAnimationActive={false} />
                  <Line type="linear" dataKey="world" stroke="#e9c9a8" strokeWidth={1.6} strokeDasharray="5 4" dot={false} isAnimationActive={false} connectNulls />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
        ) : (
          <p className="mt-6 max-w-md text-[13px] text-[#e9dccd]">{orders.some((o) => o.ticker !== 'DEPOT' && o.ticker !== 'DCA') ? 'Courbe en cours de lecture… (il faut les cours de Yahoo et au moins 2 jours).' : 'La courbe apparaîtra avec ton premier achat : ouvre un compte, puis « Nouvel ordre ».'}</p>
        )}
      </div>
    </section>
  );
}
