import Amount from '@/components/Amount';
import { useState } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { NetWorthSnapshot } from '@/localSnapshots';
import { at, periodFrom } from '@/netWorthPeriod';
import { chartTip } from '@/components/ChartTip';
import { eur0, fr } from '@/format';
import PeriodButtons from '@/components/PeriodButtons';
import { dayMonth, dayMs, msDay, openPeriod, timeAxis, type CurvePeriod } from '@/chartDates';

const WORDS: Record<CurvePeriod, string> = { '1w': 'sur 7 jours', '1m': 'sur 1 mois', '6m': 'sur 6 mois', '1y': 'sur 1 an', all: '' };
/** Colours of the posts on the dark band (light enough to read on it). */
const POST_COLORS = ['#e8d5c0', '#8fc1d6', '#c4cf8f', '#e3b5d3', '#f0c674'];
const fmtDate = (iso: string) => iso.split('-').reverse().join('/');
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;

export interface Post { label: string; value: number }

/**
 * The overview's band: net worth, what the investments earned this month, the split in one bar,
 * and the curve of the recorded days (1 month / 6 months / 1 year / all).
 */
export default function DashHero({ netWorth, debt = 0, earned, posts, snaps, carried }: {
  netWorth: number;
  /** Loans that are not on a property, taken off the net worth. */
  debt?: number;
  earned: { gain: number; label: string } | null;
  posts: Post[];
  /** Days the curve is read on (`settled`), and the last one completed with a property or an object typed in after it. */
  snaps: NetWorthSnapshot[];
  carried: string;
}) {
  const first = snaps[0]?.date ?? '', last = snaps[snaps.length - 1]?.date ?? '';
  const [asked, setPeriod] = useState<CurvePeriod>('1y');
  const period = openPeriod(asked, first, last);
  const total = posts.reduce((s, p) => s + p.value, 0);
  const from = snaps.length ? periodFrom(period, last, first) : '';
  const a = snaps.length ? at(snaps, from) : undefined;
  // Today's record is up to 30 seconds behind a refresh of the prices: its point is the figure written in large.
  const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const curve = snaps.filter((s) => a && s.date >= a.date).map((s) => ({ date: s.date, t: dayMs(s.date), value: s.date === today ? netWorth : s.total }));
  // A few euros on a large net worth must not fill the height of the band: at least 0,2 % of it from bottom to top.
  const values = curve.map((c) => c.value), low = Math.min(...values), high = Math.max(...values);
  const room = Math.max((high - low) * 0.06, (Math.max(Math.abs(low), Math.abs(high)) * 0.002 - (high - low)) / 2);
  const flat = !!earned && Math.abs(earned.gain) < 0.5;
  const change = curve.length >= 2 ? curve[curve.length - 1].value - curve[0].value : null;
  const start = curve[0]?.date ?? '';
  const words = period === 'all' ? (start ? `depuis le ${dayMonth(start)}` : '') : WORDS[period];
  const axis = timeAxis(start || last, curve.at(-1)?.date ?? last);
  // The same figure as the pill, over the same days: nothing was paid in, so it is not written twice.
  const twice = change !== null && !!earned && Math.abs(change - earned.gain) < 1;

  return (
    <section aria-label="Patrimoine net" className="page-band grid gap-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] px-6 py-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col">
        <div className="text-[13px] text-[#e9dccd]">Patrimoine net</div>
        <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]"><Amount value={netWorth} /></div>
        {earned && (
          <div className="num mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]"
            title="Ce que tes placements ont rapporté (hausse ou baisse des cours, ventes, dividendes). L’argent que tu as versé n’est pas compté : ce n’est pas un gain.">
            <span className={`rounded-full bg-white/15 px-2.5 py-0.5 font-semibold ${flat ? 'text-white' : earned.gain > 0 ? 'text-[#c9f0d6]' : 'text-[#ffc9c2]'}`}>{flat ? '' : earned.gain > 0 ? '▲ ' : '▼ '}{signed(earned.gain)} {earned.label}</span>
            <span className="text-[#e9dccd]">hors versements</span>
          </div>
        )}
        {total > 0 && (
          <>
            <div className="band-foot mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`Répartition : ${posts.map((p) => `${p.label} ${fr((p.value / total) * 100, 0)} %`).join(', ')}`}>
              {posts.map((p, i) => <i key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: POST_COLORS[i % POST_COLORS.length] }} />)}
            </div>
            <div className="num mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px] text-[#e9dccd]">
              {posts.map((p, i) => (
                <span key={p.label} className="whitespace-nowrap" title={`${p.label} : ${eur0(p.value)}`}>
                  <span style={{ color: POST_COLORS[i % POST_COLORS.length] }}>●</span> {p.label}{'\u00a0'}{fr((p.value / total) * 100, 0)}{'\u00a0'}%
                </span>
              ))}
              {debt > 0.5 && <span className="whitespace-nowrap" title="Tes crédits hors immobilier, retirés de ton patrimoine net (page Crédits)">Crédits −{eur0(debt)}</span>}
            </div>
          </>
        )}
      </div>
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="num text-[13px] text-[#e9dccd]" title="Différence de patrimoine entre le premier et le dernier jour de la courbe. Elle compte aussi l’argent versé : ce n’est pas un gain (le gain est dans la pastille « hors versements »). Les premiers jours, où tu as saisi tes comptes, ne sont pas comptés. Un bien ou un objet ajouté le premier mois est compté depuis le début de la courbe.">Évolution {words}{change !== null && !twice && <> · <b className="font-semibold text-white">{signed(change)}</b>, versements compris</>}</span>
          {snaps.length >= 2 && (
            <PeriodButtons value={period} onChange={setPeriod} first={first} last={last} />
          )}
        </div>
        {curve.length >= 2 ? (
          <div className="mt-2 min-h-[190px] flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={curve} margin={{ top: 8, right: 18, left: 0, bottom: 0 }}>
                <defs><linearGradient id="heroFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#fff" stopOpacity={0.28} /><stop offset="100%" stopColor="#fff" stopOpacity={0} /></linearGradient></defs>
                <XAxis {...axis} tick={{ fill: '#e0cfbd', fontSize: 11 }} minTickGap={24} axisLine={false} tickLine={false} />
                <YAxis hide domain={[low - room, high + room]} />
                <Tooltip content={chartTip({ title: (d) => fmtDate(msDay(Number(d))), value: (v) => eur0(v), name: (_, p) => (carried && String(p.payload?.date) <= carried ? 'Patrimoine net, ajouts compris' : 'Patrimoine net') })} />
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
