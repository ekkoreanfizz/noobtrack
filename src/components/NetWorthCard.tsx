import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AppState } from '@/types';
import type { NetWorthSnapshot } from '@/localSnapshots';
import { usePortfolioSnapshots } from '@/localSnapshots';
import { chartTip } from '@/components/ChartTip';
import { useChartColors } from '@/theme';
import { eur0, fr } from '@/format';
import { dayMs, msDay, timeAxis } from '@/chartDates';
import { at, investGain, periodFrom, postOf, POSTS, showPct, type PeriodKey } from '@/netWorthPeriod';

const PERIODS: { key: PeriodKey; label: string; title: string }[] = [
  { key: '1w', label: '1 sem.', title: 'Les 7 derniers jours' }, { key: '1m', label: '1 mois', title: 'Le dernier mois' },
  { key: '6m', label: '6 mois', title: 'Les 6 derniers mois' }, { key: '1y', label: '1 an', title: 'La dernière année' },
  { key: 'all', label: 'Tout', title: 'Depuis le premier jour enregistré' },
];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const longDate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d === 1 ? '1ᵉʳ' : d} ${MONTHS[m - 1]}${y === new Date().getFullYear() ? '' : ` ${y}`}`; };
const fmtDate = (iso: string) => iso.split('-').reverse().join('/');
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
const tone = (v: number) => (v > 0.5 ? 'text-gain' : v < -0.5 ? 'text-accent-red' : 'text-ink');

/** « Évolution du patrimoine »: period buttons, the change split between gains and money added, the curve, post by post. */
export default function NetWorthCard({ state, snaps, netWorth }: { state: AppState; snaps: NetWorthSnapshot[]; netWorth: number }) {
  const cc = useChartColors();
  const pf = usePortfolioSnapshots();
  const [period, setPeriod] = useState<PeriodKey>('1m');
  const [custom, setCustom] = useState<{ from: string; to: string } | null>(null);
  const first = snaps[0]?.date ?? '', last = snaps[snaps.length - 1]?.date ?? '';
  const card = 'rounded-xl border border-line bg-bg-card px-5 py-4 sm:px-6';
  const head = (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-[15px] font-semibold text-ink">Évolution du patrimoine</h2>
        <div className="font-display num mt-1 text-[26px] font-semibold text-ink">{eur0(netWorth)}</div>
        <div className="text-xs text-ink-muted">patrimoine net aujourd’hui</div>
      </div>
      {snaps.length >= 2 && (
        <div className="flex flex-wrap gap-1" role="group" aria-label="Période">
          {PERIODS.map((p) => <button key={p.key} type="button" title={p.title} onClick={() => { setPeriod(p.key); setCustom(null); }} aria-pressed={!custom && period === p.key}
            className={`rounded-lg border px-2.5 py-1 text-[12.5px] ${!custom && period === p.key ? 'border-brand bg-brand font-semibold text-on-brand' : 'border-line text-ink-muted hover:text-ink'}`}>{p.label}</button>)}
          <button type="button" title="Choisir deux dates précises" onClick={() => setCustom(custom ? null : { from: periodFrom(period, last, first), to: last })} aria-pressed={!!custom}
            className={`rounded-lg border px-2.5 py-1 text-[12.5px] ${custom ? 'border-brand bg-brand font-semibold text-on-brand' : 'border-line text-ink-muted hover:text-ink'}`}>Dates</button>
        </div>
      )}
    </div>
  );
  if (snaps.length < 2) {
    return <section className={card}>{head}<p className="mt-3 text-[13px] text-ink-muted">La courbe et la comparaison apparaîtront dès demain : l’appli enregistre ton patrimoine une fois par jour d’ouverture.</p></section>;
  }
  const from = custom?.from ?? periodFrom(period, last, first);
  const to = custom?.to ?? last;
  const a = at(snaps, from)!, b = at(snaps, to)!;
  const change = b.total - a.total;
  const gain = investGain(state, pf, a.date, b.date);
  const rows = POSTS.map((p) => ({ ...p, a: postOf(a, p.key), b: postOf(b, p.key) })).filter((r) => Math.abs(r.a) >= 0.5 || Math.abs(r.b) >= 0.5);
  const hidden = POSTS.length - rows.length;
  const pct = showPct(first, a.date) && a.total ? (change / Math.abs(a.total)) * 100 : null;
  const curve = snaps.filter((s) => s.date >= a.date && s.date <= b.date).map((s) => ({ date: s.date, t: dayMs(s.date), value: s.total }));
  const tile = 'rounded-lg bg-bg-hover px-4 py-2.5';
  return (
    <section className={card} aria-label="Évolution du patrimoine">
      {head}
      {custom && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-ink">
          <span className="text-ink-muted">du</span>
          <input type="date" aria-label="Première date" value={custom.from} min={first} max={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} className="input-base py-1 text-[13px]" />
          <span className="text-ink-muted">au</span>
          <input type="date" aria-label="Seconde date" value={custom.to} min={custom.from} max={last} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} className="input-base py-1 text-[13px]" />
        </div>
      )}
      <div className="num mt-3 grid gap-2 sm:grid-cols-3">
        <div className={tile}><div className="text-xs text-ink-muted">Sur la période</div>
          <div className={`text-[20px] font-semibold ${tone(change)}`}>{signed(change)}{pct !== null && <span className="ml-1 text-xs font-normal">({pct >= 0 ? '+' : '−'}{fr(Math.abs(pct), 1)}&nbsp;%)</span>}</div>
          <div className="text-xs text-ink-muted">depuis le {longDate(a.date)}{a.date === first ? ' (début de ton suivi)' : ''}</div></div>
        <div className={tile} title="Versements, épargne mise de côté, comptes et lignes entrés dans l’appli : ce n’est pas un gain"><div className="text-xs text-ink-muted">Dont argent ajouté ou saisi</div>
          <div className="text-[20px] font-semibold text-ink">{gain === null ? '—' : signed(change - gain)}</div>
          <div className="text-xs text-ink-muted">versements, comptes et lignes entrés dans l’appli</div></div>
        <div className={tile} title="Hausse ou baisse des cours de tes investissements, ventes et dividendes notés. Les intérêts des livrets n’y sont pas : l’appli ne les distingue pas d’un versement."><div className="text-xs text-ink-muted">Dont gagné par tes placements</div>
          <div className={`text-[20px] font-semibold ${gain === null ? 'text-ink' : tone(gain)}`}>{gain === null ? '—' : signed(gain)}</div>
          <div className="text-xs text-ink-muted">cours, ventes et dividendes de tes investissements</div></div>
      </div>
      {curve.length >= 3 && (() => {
        // Narrow range (< 5 k€): one decimal, otherwise two ticks can both read « 128 k€ ».
        const vals = curve.map((c) => c.value);
        const dec = Math.max(...vals) - Math.min(...vals) < 5000 ? 1 : 0;
        return (
        <div className="mt-3 h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={curve} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
              <defs><linearGradient id="nwFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={cc.brand} stopOpacity={0.22} /><stop offset="100%" stopColor={cc.brand} stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke={cc.grid} vertical={false} />
              <XAxis {...timeAxis(curve[0].date, curve[curve.length - 1].date)} tick={{ fill: cc.muted, fontSize: 11 }} minTickGap={24} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: cc.muted, fontSize: 11 }} tickFormatter={(v: number) => `${fr(v / 1000, dec)}\u00a0k€`} domain={['auto', 'auto']} width={56} axisLine={false} tickLine={false} />
              <Tooltip content={chartTip({ title: (d) => fmtDate(msDay(Number(d))), value: (v) => eur0(v), name: () => 'Patrimoine net' })} />
              <Area type="monotone" dataKey="value" stroke={cc.brand} strokeWidth={2} fill="url(#nwFill)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        );
      })()}
      <table className="num mt-3 w-full text-[13px]">
        <thead className="text-xs text-ink-muted"><tr><th className="py-1.5 text-left font-normal">Poste</th><th className="py-1.5 text-right font-normal">{fmtDate(a.date)}</th><th className="py-1.5 text-right font-normal">{fmtDate(b.date)}</th><th className="py-1.5 text-right font-normal">Écart</th><th className="hidden py-1.5 text-right font-normal sm:table-cell">Part du patrimoine</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-line text-ink">
              <td className="py-1.5">{r.label}</td><td className="py-1.5 text-right text-ink-muted">{eur0(r.a)}</td><td className="py-1.5 text-right">{eur0(r.b)}</td>
              <td className={`py-1.5 text-right font-semibold ${tone(r.b - r.a)}`}>{signed(r.b - r.a)}</td>
              <td className="hidden py-1.5 text-right text-ink-muted sm:table-cell">{b.total ? `${fr((r.b / b.total) * 100, 0)}\u00a0%` : '—'}</td>
            </tr>
          ))}
          <tr className="border-t-2 border-line font-semibold text-ink"><td className="py-2">Total</td><td className="py-2 text-right">{eur0(a.total)}</td><td className="py-2 text-right">{eur0(b.total)}</td><td className={`py-2 text-right ${tone(change)}`}>{signed(change)}</td><td className="hidden sm:table-cell" /></tr>
        </tbody>
      </table>
      <p className="mt-2 text-[11.5px] text-ink-faint">{a.date !== from || b.date !== to ? `Jours enregistrés les plus proches : ${fmtDate(a.date)} et ${fmtDate(b.date)}. ` : ''}{hidden ? 'Les postes à 0 € sont cachés. ' : ''}{pct === null ? 'Pas de % tant que ton suivi a moins d’un mois : il compterait ce que tu as saisi comme un gain.' : ''}</p>
    </section>
  );
}
