import Amount from '@/components/Amount';
import { useState } from 'react';
import type { NetWorthSnapshot } from '@/localSnapshots';
import { at, periodFrom, postOf, POSTS } from '@/netWorthPeriod';
import AmountCurve from '@/components/AmountCurve';
import { eur0, wholePercents } from '@/format';
import PeriodButtons from '@/components/PeriodButtons';
import { dayMonth, openPeriod, type CurvePeriod } from '@/chartDates';

const WORDS: Record<CurvePeriod, string> = { '1w': 'sur 7 jours', '1m': 'sur 1 mois', '6m': 'sur 6 mois', '1y': 'sur 1 an', all: '' };
/** Colours of the posts on the dark band (light enough to read on it). */
const POST_COLORS = ['#e8d5c0', '#8fc1d6', '#c4cf8f', '#e3b5d3', '#f0c674'];
/** Posts whose amount is on a card just below: only their share is written here. */
const CARDS = ['Immobilier net', 'Investissements', 'Épargne disponible'];
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;

export interface Post { label: string; value: number }

/**
 * The overview's band: net worth, what the investments earned this month, the split in one bar,
 * and the curve of the recorded days (1 month / 6 months / 1 year / all).
 */
export default function DashHero({ netWorth, debt = 0, earned, posts, snaps, carried, tall }: {
  netWorth: number;
  /** Tall window: the two cards of the day are longer, the band leaves them the room. */
  tall: boolean;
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
  const lines = posts.length + (debt > 0.5 ? 1 : 0);
  const total = posts.reduce((s, p) => s + p.value, 0), pcts = wholePercents(posts.map((p) => p.value));
  const from = snaps.length ? periodFrom(period, last, first) : '';
  const a = snaps.length ? at(snaps, from) : undefined;
  // Today's record is up to 30 seconds behind a refresh of the prices: its point is the figure written in large.
  const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const curve = snaps.filter((s) => a && s.date >= a.date).map((s) => ({ date: s.date, value: s.date === today ? netWorth : s.total }));
  // The posts that moved between two days of the curve.
  const why = (date: string, before: string) => {
    const x = snaps.find((s) => s.date === date), y = snaps.find((s) => s.date === before);
    return x && y ? POSTS.map((p) => ({ label: p.label, value: postOf(x, p.key) - postOf(y, p.key) })).filter((l) => Math.abs(l.value) >= 0.5) : [];
  };
  const flat = !!earned && Math.abs(earned.gain) < 0.5;
  const change = curve.length >= 2 ? curve[curve.length - 1].value - curve[0].value : null;
  const start = curve[0]?.date ?? '';
  const words = period === 'all' ? (start ? `depuis le ${dayMonth(start)}` : '') : WORDS[period];
  // The same figure as the pill, over the same days: nothing was paid in, so it is not written twice.
  const twice = change !== null && !!earned && Math.abs(change - earned.gain) < 1;

  return (
    <section aria-label="Patrimoine net" className={`page-band dash-band ${tall ? 'dash-tall' : ''} grid gap-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] p-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] lg:gap-12 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]`}>
      <div className="flex min-w-0 flex-col">
        <div className="text-[13px] text-[#e9dccd]">Patrimoine net</div>
        <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[56px]"><Amount value={netWorth} /></div>
        {earned && (
          <div className="num mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]"
            title="Ce que tes placements ont rapporté (hausse ou baisse des cours, ventes, dividendes). L’argent que tu as versé n’est pas compté : ce n’est pas un gain.">
            <span className={`rounded-full bg-white/15 px-2 py-0.5 font-medium ${flat ? 'text-white' : earned.gain > 0 ? 'text-[#c9f0d6]' : 'text-[#ffc9c2]'}`}>{flat ? '' : earned.gain > 0 ? '▲ ' : '▼ '}{signed(earned.gain)} {earned.label}</span>
            <span className="text-[#e9dccd]">sur tes placements, hors versements</span>
          </div>
        )}
        {total > 0 && (
          <>
            {/* The lines share the height left in the band, up to 80 px each; in a taller band, the split rests at the bottom. */}
            <div className="min-h-6 flex-1" />
            <div className="flex h-2.5 shrink-0 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`Répartition : ${posts.map((p, i) => `${p.label} ${pcts[i]} %`).join(', ')}`}>
              {posts.map((p, i) => <i key={p.label} className="transition-[width] duration-500" style={{ width: `${(p.value / total) * 100}%`, background: POST_COLORS[i % POST_COLORS.length] }} />)}
            </div>
            <ul className="num mt-2 flex flex-[100] flex-col divide-y divide-white/10 text-[15px] text-[#e9dccd]" style={{ maxHeight: 80 * lines }}>
              {posts.map((p, i) => (
                <li key={p.label} className="flex min-h-[25px] flex-1 items-center gap-2">
                  <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: POST_COLORS[i % POST_COLORS.length] }} />
                  <span className="min-w-0 flex-1 truncate">{p.label}</span>
                  {!CARDS.includes(p.label) && <span>{eur0(p.value)}</span>}
                  <span className="w-11 shrink-0 text-right font-medium text-white">{pcts[i]}{'\u00a0'}%</span>
                </li>
              ))}
              {debt > 0.5 && <li className="flex min-h-[25px] flex-1 items-center gap-2" title="Tes crédits hors immobilier, retirés de ton patrimoine net (page Crédits)"><span className="flex-1 pl-5">Crédits</span><span className="font-medium text-white">−{eur0(debt)}</span><span className="w-11 shrink-0" /></li>}
            </ul>
          </>
        )}
      </div>
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="num text-[13px] text-[#e9dccd]" title="Différence de patrimoine entre le premier et le dernier jour de la courbe. Elle compte aussi l’argent versé : ce n’est pas un gain (le gain est dans la pastille « hors versements »). Les premiers jours, où tu as saisi tes comptes, ne sont pas comptés. Un bien ou un objet ajouté le premier mois est compté depuis le début de la courbe.">Évolution {words}{change !== null && !twice && <> : <b className="font-medium text-white">{signed(change)}</b>, versements compris</>}</span>
          {snaps.length >= 2 && (
            <PeriodButtons value={period} onChange={setPeriod} first={first} last={last} />
          )}
        </div>
        {curve.length >= 2 ? (
          <div className="mt-2 min-h-[190px] flex-1">
            <AmountCurve noExtremes why={why} rows={curve} today={today} name={(d) => (carried && d <= carried ? 'Patrimoine net, ajouts compris' : 'Patrimoine net')} />
          </div>
        ) : (
          <p className="mt-6 max-w-md text-[13px] text-[#e9dccd]">La courbe apparaîtra dès demain : l’appli enregistre ton patrimoine une fois par jour d’ouverture.</p>
        )}
      </div>
    </section>
  );
}
