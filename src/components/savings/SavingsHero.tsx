import Amount from '@/components/Amount';
import { axisDate, monthTicks } from '@/chartDates';
import { useMemo, useState } from 'react';
import { Area, AreaChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { SavingsAccount, SavingsDeposit } from '@/types';
import { chartTip } from '@/components/ChartTip';
import { eur0 } from '@/format';
import { monthsText, type Reserve } from '@/reserve';
import { biggestMove, paidInYear, savingsCurve, savingsFrom, type SavingsPeriod } from '@/components/savings/savingsHistory';

const PERIODS: { key: SavingsPeriod; label: string; words: string }[] = [
  { key: '6m', label: '6 mois', words: 'sur 6 mois' }, { key: '1y', label: '1 an', words: 'sur 1 an' }, { key: 'all', label: 'Tout', words: 'depuis le premier mouvement' },
];
const COLORS = ['#c4cf8f', '#8fc1d6', '#e8d5c0', '#e3b5d3', '#f0c674'];
const fmtDate = (iso: string) => iso.split('-').reverse().join('/');
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
const box = 'rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5';

/** Band of the Épargne page: total, yearly interest, rates, split between livrets, put aside this year, room left, and the curve. */
export default function SavingsHero({ accounts, deposits, interest, year, ratesTip, ratesOk, reserve }: {
  accounts: SavingsAccount[]; deposits: SavingsDeposit[]; interest: number; year: number;
  /** Rates line (shown on hover) and whether the livrets follow the official rates (null: no regulated livret). */
  ratesTip: string; ratesOk: boolean | null;
  /** Months of expenses covered (null: no expense in the budget). */
  reserve: Reserve | null;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [period, setPeriod] = useState<SavingsPeriod>('1y');
  const total = accounts.reduce((s, a) => s + a.balance, 0);
  const room = accounts.reduce((s, a) => s + (a.ceiling > 0 ? Math.max(0, a.ceiling - a.balance) : 0), 0);
  const hasCeiling = accounts.some((a) => a.ceiling > 0);
  const from = savingsFrom(period, today, deposits);
  const curve = useMemo(() => savingsCurve(accounts, deposits, from, today), [accounts, deposits, from, today]);
  const big = biggestMove(deposits.filter((d) => accounts.some((a) => a.id === d.accountId)), from, today);
  const change = curve.length >= 2 ? curve[curve.length - 1].value - curve[0].value : 0;
  const interestNoted = deposits.filter((d) => d.interest && d.date > from && d.date <= today).reduce((s, d) => s + d.amount, 0);
  const bigPoint = big ? curve.find((c) => c.date === big.date) : undefined;
  const flat = deposits.length === 0;

  return (
    <section aria-label="Épargne disponible" className="grid gap-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] px-6 py-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="text-[13px] text-[#e9dccd]">Épargne disponible · {accounts.length} livret{accounts.length > 1 ? 's' : ''}</div>
        <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]"><Amount value={total} /></div>
        <div className="num mt-1.5 flex flex-wrap gap-1.5 text-[12.5px]">
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-semibold text-[#c9f0d6]" title="Au taux actuel de chaque livret, sur le solde d’aujourd’hui. Les livrets réglementés versent leurs intérêts au 31 décembre.">≈ +{eur0(interest)} d’intérêts par an</span>
          {ratesOk !== null && <span className={`rounded-full px-2.5 py-0.5 ${ratesOk ? 'bg-white/10 text-[#f1e6da]' : 'bg-[#ffd8a8]/25 font-semibold text-[#ffe2bf]'}`} title={ratesTip}>{ratesOk ? 'taux à jour' : 'taux à mettre à jour'}</span>}
        </div>
        {total > 0 && (
          <>
            <div className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full">
              {accounts.filter((a) => a.balance > 0).map((a, i) => <i key={a.id} style={{ width: `${(a.balance / total) * 100}%`, background: COLORS[i % COLORS.length] }} />)}
            </div>
            <div className="num mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px] text-[#e9dccd]">
              {accounts.filter((a) => a.balance > 0).map((a, i) => <span key={a.id} className="whitespace-nowrap"><span style={{ color: COLORS[i % COLORS.length] }}>●</span> {a.name}{'\u00a0'}{Math.round((a.balance / total) * 100)}{'\u00a0'}%</span>)}
            </div>
          </>
        )}
        <div className={`num mt-4 grid gap-2.5 ${reserve ? 'grid-cols-3' : 'grid-cols-2'}`}>
          <div className={box} title="Versements moins retraits de l’année, sans les intérêts"><div className="text-xs text-[#e9dccd]">Versé en {year}</div><div className="mt-0.5 text-[19px] font-semibold">{signed(paidInYear(deposits, year))}</div></div>
          <div className={box} title="Ce que tu peux encore verser avant d’atteindre les plafonds de tes livrets"><div className="text-xs text-[#e9dccd]">Place restante</div><div className="mt-0.5 text-[19px] font-semibold">{hasCeiling ? eur0(room) : 'sans plafond'}</div></div>
          {reserve && <div className={box} title={`Tes livrets couvriraient ${monthsText(reserve.months)} de dépenses (${eur0(reserve.spend)} par mois d’après le Budget). Ton but : ${reserve.goal} mois.`}><div className="text-xs text-[#e9dccd]">Réserve</div><div className="mt-0.5 text-[19px] font-semibold">{monthsText(reserve.months)}</div></div>}
        </div>
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="num text-[13px] text-[#e9dccd]">Évolution {PERIODS.find((p) => p.key === period)!.words} · <b className="font-semibold text-white">{signed(change)}</b>
            {interestNoted > 0.5 && <> dont {eur0(interestNoted)} d’intérêts</>}</span>
          <div className="flex gap-0.5 rounded-full bg-white/10 p-[3px]" role="group" aria-label="Période">
            {PERIODS.map((p) => <button key={p.key} type="button" aria-pressed={period === p.key} onClick={() => setPeriod(p.key)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${period === p.key ? 'bg-white text-[rgb(var(--band-1))]' : 'text-[#f1e6da] hover:bg-white/10'}`}>{p.label}</button>)}
          </div>
        </div>
        {flat ? (
          <p className="mt-6 max-w-md text-[13px] text-[#e9dccd]">La courbe se dessinera avec tes versements et retraits : note-les avec « Verser » et « Retirer ».</p>
        ) : (
          <div className="relative mt-2 h-[200px]">
            {big && <span className="num pointer-events-none absolute left-2 top-0 z-10 rounded-lg bg-white/15 px-2 py-0.5 text-[11.5px]">plus gros mouvement : {big.amount >= 0 ? 'versement' : 'retrait'} de {eur0(Math.abs(big.amount))} le {fmtDate(big.date)}</span>}
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={curve} margin={{ top: 26, right: 18, left: 0, bottom: 0 }}>
                <defs><linearGradient id="savFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#fff" stopOpacity={0.28} /><stop offset="100%" stopColor="#fff" stopOpacity={0} /></linearGradient></defs>
                <XAxis dataKey="date" ticks={monthTicks(curve.map((r) => r.date))} tick={{ fill: '#e0cfbd', fontSize: 11 }} tickFormatter={axisDate(curve[0]?.date ?? '', curve.at(-1)?.date ?? '')} minTickGap={50} axisLine={false} tickLine={false} />
                <YAxis hide domain={['auto', 'auto']} />
                <Tooltip content={chartTip({ title: (d) => fmtDate(String(d)), value: (v) => eur0(v), name: () => 'Épargne' })} />
                <Area type="stepAfter" dataKey="value" stroke="#fff" strokeWidth={2.2} fill="url(#savFill)" dot={false} isAnimationActive={false} />
                {bigPoint && <ReferenceDot x={bigPoint.date} y={bigPoint.value} r={5} fill="#c9f0d6" stroke="rgba(0,0,0,0.35)" strokeWidth={2} />}
                <ReferenceDot x={curve[curve.length - 1].date} y={curve[curve.length - 1].value} r={5.5} fill="#fff" stroke="rgba(0,0,0,0.35)" strokeWidth={2.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}
