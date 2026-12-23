import { useState } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { NetWorthSnapshot } from '@/localSnapshots';
import { at, periodFrom, type PeriodKey } from '@/netWorthPeriod';
import { chartTip } from '@/components/ChartTip';
import { eur0, fr } from '@/format';
import { axisDate, periodWords, monthTicks } from '@/chartDates';

const PERIODS: { key: PeriodKey; label: string; title: string; words: string }[] = [
  { key: '1m', label: '1 mois', title: 'Le dernier mois', words: 'sur 1 mois' },
  { key: '6m', label: '6 mois', title: 'Les 6 derniers mois', words: 'sur 6 mois' },
  { key: '1y', label: '1 an', title: 'La dernière année', words: 'sur 1 an' },
  { key: 'all', label: 'Tout', title: 'Depuis le premier jour enregistré', words: 'depuis le début' },
];
/** Colours of the posts on the dark band (light enough to read on it). */
const POST_COLORS = ['#e8d5c0', '#8fc1d6', '#c4cf8f', '#e3b5d3', '#f0c674'];
const fmtDate = (iso: string) => iso.split('-').reverse().join('/');
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;

export interface Post { label: string; value: number }

/**
 * The overview's band: net worth, what the investments earned this month, the split in one bar,
 * and the curve of the recorded days (1 month / 6 months / 1 year / all).
 */
export default function DashHero({ netWorth, earned, posts, snaps }: {
  netWorth: number;
  earned: { gain: number; label: string } | null;
  posts: Post[];
  snaps: NetWorthSnapshot[];
}) {
  const first = snaps[0]?.date ?? '', last = snaps[snaps.length - 1]?.date ?? '';
  const [period, setPeriod] = useState<PeriodKey>('1y');
  const total = posts.reduce((s, p) => s + p.value, 0);
  const from = snaps.length ? periodFrom(period, last, first) : '';
  const a = snaps.length ? at(snaps, from) : undefined;
  const curve = snaps.filter((s) => a && s.date >= a.date).map((s) => ({ date: s.date, value: s.total }));
  const change = curve.length >= 2 ? curve[curve.length - 1].value - curve[0].value : null;
  const start = curve[0]?.date ?? '';
  const words = periodWords(PERIODS.find((p) => p.key === period)!.words, period === 'all' || !last ? null : periodFrom(period, last, '0000-00-00'), start);
  const tick = axisDate(start, curve.at(-1)?.date ?? '');

  return (
    <section aria-label="Patrimoine net" className="grid gap-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] px-6 py-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="text-[13px] text-[#e9dccd]">Patrimoine net</div>
        <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]">{eur0(netWorth)}</div>
        {earned && (
          <div className="num mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]"
            title="Ce que tes placements ont rapporté (hausse ou baisse des cours, ventes, dividendes). L’argent que tu as versé n’est pas compté : ce n’est pas un gain.">
            <span className={`rounded-full bg-white/15 px-2.5 py-0.5 font-semibold ${earned.gain >= 0 ? 'text-[#c9f0d6]' : 'text-[#ffc9c2]'}`}>{earned.gain >= 0 ? '▲' : '▼'} {signed(earned.gain)} {earned.label}</span>
            <span className="text-[#e9dccd]">hors versements</span>
          </div>
        )}
        {total > 0 && (
          <>
            <div className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`Répartition : ${posts.map((p) => `${p.label} ${fr((p.value / total) * 100, 0)} %`).join(', ')}`}>
              {posts.map((p, i) => <i key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: POST_COLORS[i % POST_COLORS.length] }} />)}
            </div>
            <div className="num mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px] text-[#e9dccd]">
              {posts.map((p, i) => (
                <span key={p.label} className="whitespace-nowrap" title={`${p.label} : ${eur0(p.value)}`}>
                  <span style={{ color: POST_COLORS[i % POST_COLORS.length] }}>●</span> {p.label}{'\u00a0'}{fr((p.value / total) * 100, 0)}{'\u00a0'}%
                </span>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="num text-[13px] text-[#e9dccd]" title="Différence de patrimoine entre le premier et le dernier jour de la courbe. Elle compte aussi l’argent versé et tout ce que tu as saisi entre-temps : ce n’est pas un gain (le gain est dans la pastille « hors versements »).">Évolution {words}{change !== null && <> · <b className="font-semibold text-white">{signed(change)}</b></>}</span>
          {snaps.length >= 2 && (
            <div className="flex gap-0.5 rounded-full bg-white/10 p-[3px]" role="group" aria-label="Période">
              {PERIODS.map((p) => (
                <button key={p.key} type="button" title={p.title} aria-pressed={period === p.key} onClick={() => setPeriod(p.key)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${period === p.key ? 'bg-white text-[rgb(var(--band-1))]' : 'text-[#f1e6da] hover:bg-white/10'}`}>{p.label}</button>
              ))}
            </div>
          )}
        </div>
        {curve.length >= 2 ? (
          <div className="mt-2 h-[190px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={curve} margin={{ top: 8, right: 18, left: 0, bottom: 0 }}>
                <defs><linearGradient id="heroFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#fff" stopOpacity={0.28} /><stop offset="100%" stopColor="#fff" stopOpacity={0} /></linearGradient></defs>
                <XAxis dataKey="date" ticks={monthTicks(curve.map((r) => r.date))} tick={{ fill: '#e0cfbd', fontSize: 11 }} tickFormatter={tick} minTickGap={50} axisLine={false} tickLine={false} />
                <YAxis hide domain={['auto', 'auto']} />
                <Tooltip content={chartTip({ title: (d) => fmtDate(String(d)), value: (v) => eur0(v), name: () => 'Patrimoine net' })} />
                <Area type="monotone" dataKey="value" stroke="#fff" strokeWidth={2.2} fill="url(#heroFill)" dot={false} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="mt-6 max-w-md text-[13px] text-[#e9dccd]">La courbe apparaîtra dès demain : l’appli enregistre ton patrimoine une fois par jour d’ouverture.</p>
        )}
      </div>
    </section>
  );
}
