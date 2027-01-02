import Amount from '@/components/Amount';
import OldCloses from '@/components/OldCloses';
import PeriodButtons from '@/components/PeriodButtons';
import { dayMonth, dayMs, msDay, timeAxis, type CurvePeriod } from '@/chartDates';
import { useState, type ReactNode } from 'react';
import { Area, CartesianGrid, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { BrokerEnvelope, BrokerOrder } from '@/types';
import { chartTip } from '@/components/ChartTip';
import { wholePercents, eur0, fr, niceTicks } from '@/format';
import type { Flow } from '@/returnRate';
import { tickersOf } from '@/lineCloses';
import { useHeroPerf } from '@/components/portfolio/useHeroPerf';

const WORDS: Record<CurvePeriod, string> = { '1w': 'sur 7 jours', '1m': 'sur 1 mois', '6m': 'sur 6 mois', '1y': 'sur 1 an', all: '' };
/** ETF, shares, cash: light enough to read on the dark band (same as the overview's band). */
export const MIX_COLORS = { etf: '#8fc1d6', stock: '#c4cf8f', scpi: '#e0a98a', cash: '#e8d5c0' };
const fmtDate = (iso: string) => iso.split('-').reverse().join('/');
const pct = (v: number, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fr(Math.abs(v), d)}\u00a0%`;
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur0(Math.abs(v))}`;

export interface Mix { etf: number; stock: number; scpi: number; cash: number }

/** A small framed box on the band (« Aujourd’hui », « Dividendes »…). */
export function HeroBox({ label, value, tone, children, title }: { label: string; value: string; tone?: 'up' | 'down'; children?: ReactNode; title?: string }) {
  return (
    <div className="rounded-xl border border-white/15 bg-white/[0.08] px-3 py-2" title={title}>
      <div className="text-[12px] text-[#e9dccd]">{label}</div>
      <div className={`font-display num mt-0.5 text-[19px] font-semibold ${tone === 'up' ? 'text-[#c9f0d6]' : tone === 'down' ? 'text-[#ffc9c2]' : 'text-white'}`}>{value}</div>
      {children && <div className="mt-0.5 text-[11.5px] text-[#e9dccd]">{children}</div>}
    </div>
  );
}

/**
 * Investissements' band (all accounts or one): the value, the unrealized gain, ETF / shares / cash in one bar,
 * two boxes, and the performance curve.
 */
export default function InvestHero({ label, total, pnl, pnlPct, invested, mix, boxes, orders, dividends, envelopes, curveLabel, leftOut = [] }: {
  label: string; total: number; pnl: number; pnlPct: number; invested: number; mix: Mix; boxes: ReactNode;
  orders: BrokerOrder[]; /** In euros. */ dividends: Flow[]; envelopes: BrokerEnvelope[]; curveLabel: string;
  /** Names of the accounts that the curve does not follow. */
  leftOut?: string[];
}) {
  const [asked, setPeriod] = useState<CurvePeriod>('1y');
  const { perf, info } = useHeroPerf(orders, asked, envelopes, dividends);
  const sum = mix.etf + mix.stock + mix.scpi + mix.cash;
  const parts = ([['stock', 'Actions'], ['etf', 'ETF'], ['scpi', 'SCPI'], ['cash', 'Liquidités']] as const).filter(([k]) => mix[k] > 0.5);
  const pcts = wholePercents(parts.map(([k]) => mix[k]));
  const start = perf ? (perf.period === 'all' ? perf.first : perf.rows[0].date) : '';
  const words = perf ? (perf.period === 'all' ? `depuis le ${dayMonth(start)}` : WORDS[perf.period]) : '';
  const sinceFirst = !!perf && start === perf.first;
  const rows = perf?.rows.map((r) => ({ ...r, t: dayMs(r.date) })) ?? [];
  const axis = perf ? timeAxis(perf.rows[0].date, perf.rows.at(-1)!.date) : null;
  // The scale: round percentages around the curve, 0 always in view (that is where it starts).
  const values = [0, ...rows.map((r) => r.toi)];
  const low = Math.min(...values), high = Math.max(...values), air = (high - low) * 0.06 || 0.5;
  const domain: [number, number] = [low - air, high + air];
  const ticks = niceTicks(low, high, 4).filter((v) => v >= domain[0] && v <= domain[1]);
  const digits = ticks.every((v) => Number.isInteger(v)) ? 0 : 1;
  const gapNote = perf && sinceFirst && invested > 0 && Math.abs(pnlPct - perf.toi) >= 2
    ? `\nLa courbe part du ${dayMonth(start)} (premier ordre noté), la plus-value de ${pct(pnlPct)} part de tes prix d’achat.` : '';
  return (
    <section aria-label={label} className="page-band grid gap-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] p-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-6 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col">
        <div className="text-[13px] text-[#e9dccd]">{label}</div>
        <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]"><Amount value={total} /></div>
        {invested > 0 && (
          <div className="num mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px]" title="Ce que tes lignes gagnent (ou perdent) par rapport à leur prix d’achat, frais compris. Pas encore encaissé.">
            <span className={`rounded-full bg-white/15 px-3 py-1 text-[16px] font-semibold ${pnl >= 0 ? 'text-[#c9f0d6]' : 'text-[#ffc9c2]'}`}>{pnl >= 0 ? '▲' : '▼'} {signed(pnl)} · {pct(pnlPct)}</span>
            <span className="text-[#e9dccd]">de plus-value sur {eur0(invested)} investis</span>
          </div>
        )}
        {sum > 0 && (
          <>
            <div className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={parts.map(([, l], i) => `${l} ${pcts[i]}\u00a0%`).join(', ')}>
              {parts.map(([k]) => <i key={k} style={{ width: `${(mix[k] / sum) * 100}%`, background: MIX_COLORS[k] }} />)}
            </div>
            <div className="num mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-[#e9dccd]">
              {parts.map(([k, l], i) => (
                <span key={k} className="whitespace-nowrap" title={`${l} : ${eur0(mix[k])}`}><span style={{ color: MIX_COLORS[k] }}>●</span> {l}{'\u00a0'}{pcts[i]}{'\u00a0'}%</span>
              ))}
            </div>
          </>
        )}
        <div className="band-foot mt-4 grid grid-cols-2 gap-2">{boxes}</div>
      </div>
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="num text-[13px] text-[#e9dccd]" title={`Ta performance, versements retirés (un achat n’est pas un gain) et dividendes notés compris.${gapNote}`}>
            <div>{curveLabel} {words}{/* From the first order, only the gain on the left gives a percentage: two different ones side by side were confusing. */}{perf && !sinceFirst && <> <b className={`font-display ml-1.5 text-[22px] font-semibold leading-none ${perf.toi >= 0 ? 'text-[#c9f0d6]' : 'text-[#ffc9c2]'}`}>{pct(perf.toi)}</b></>}{leftOut.length > 0 && perf && <span title="Aucun de ses fonds n’est coté en Bourse : sa valeur ne change qu’à chaque relevé."> (hors {leftOut.join(' et ')})</span>}</div>
          </div>
          <PeriodButtons value={perf?.period ?? asked} onChange={setPeriod} first={perf?.first ?? ''} last={perf?.last ?? ''} />
        </div>
        {perf && info?.old && <OldCloses info={info} className="mt-1 text-[12px] text-[#e9dccd]" />}
        {perf ? (
            <div className="mt-2 min-h-[230px] flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={rows} margin={{ top: 8, right: 18, left: 0, bottom: 0 }}>
                  <defs><linearGradient id="investFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#fff" stopOpacity={0.25} /><stop offset="100%" stopColor="#fff" stopOpacity={0} /></linearGradient></defs>
                  <XAxis {...axis} tick={{ fill: '#e0cfbd', fontSize: 11 }} minTickGap={24} axisLine={false} tickLine={false} />
                  <CartesianGrid syncWithTicks vertical={false} stroke="#fff" strokeOpacity={0.12} />
                  <YAxis ticks={ticks} domain={domain} interval={0} width={Math.max(46, ...ticks.map((v) => pct(v, digits).length * 6.6 + 14))} tick={{ fill: '#e0cfbd', fontSize: 11 }} tickFormatter={(v: number) => pct(v, digits)} axisLine={false} tickLine={false} />
                  {low < 0 && <ReferenceLine y={0} stroke="#fff" strokeOpacity={0.35} />}
                  <Tooltip content={chartTip({ title: (d) => fmtDate(msDay(Number(d))), value: (v) => pct(v, 2), name: () => 'Toi' })} />
                  <Area type="linear" baseValue={domain[0]} dataKey="toi" stroke="#fff" strokeWidth={2.2} fill="url(#investFill)" dot={false} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
        ) : (
          <p className="mt-6 max-w-md text-[13px] text-[#e9dccd]">{orders.some((o) => o.ticker !== 'DEPOT' && o.ticker !== 'DCA') ? !tickersOf(orders).length ? 'Les fonds de ce contrat ne sont pas cotés en Bourse : sa valeur ne change qu’à chaque relevé importé, voir « Évolution du contrat » plus bas.' : info?.failed ? 'Les cours n’ont pas pu être lus. Vérifie ta connexion internet, puis reviens sur cette page.' : info ? 'La courbe apparaîtra après 2 jours de cotation.' : 'Lecture des cours…' : 'La courbe apparaîtra avec ton premier achat : ouvre un compte, puis « Nouvel ordre ».'}</p>
        )}
      </div>
    </section>
  );
}
