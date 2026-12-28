import Amount from '@/components/Amount';
import AmountCurve from '@/components/AmountCurve';
import PeriodButtons from '@/components/PeriodButtons';
import { openPeriod, type CurvePeriod } from '@/chartDates';
import { useMemo, useState } from 'react';
import type { SavingsAccount, SavingsDeposit } from '@/types';
import { isoLocal, eur0, wholePercents } from '@/format';
import { bandColor } from '@/components/savings/livretColors';
import { paidPerMonth, paidInYear, monthlyCurve, savingsCurve, savingsFrom } from '@/components/savings/savingsHistory';

const WORDS: Record<CurvePeriod, string> = { '1w': 'sur 7 jours', '1m': 'sur 1 mois', '6m': 'sur 6 mois', '1y': 'sur 1 an', all: 'depuis le premier mouvement' };
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
const box = 'rounded-xl border border-white/15 bg-white/[0.08] px-3 py-2.5';

/** Band of the Épargne page: total, yearly interest, rates, split between livrets, put aside this year, room left, and the curve. */
export default function SavingsHero({ accounts, deposits, interest, year, ratesTip, ratesOk }: {
  accounts: SavingsAccount[]; deposits: SavingsDeposit[]; interest: number; year: number;
  /** Rates line (shown on hover) and whether the livrets follow the official rates (null: no regulated livret). */
  ratesTip: string; ratesOk: boolean | null;
}) {
  const today = isoLocal();
  const [asked, setPeriod] = useState<CurvePeriod>('1y');
  const first = savingsFrom('all', today, deposits), period = openPeriod(asked, first, today);
  const total = accounts.reduce((s, a) => s + a.balance, 0), pcts = wholePercents(accounts.map((a) => a.balance));
  const room = accounts.reduce((s, a) => s + (a.ceiling > 0 ? Math.max(0, a.ceiling - a.balance) : 0), 0);
  const hasCeiling = accounts.some((a) => a.ceiling > 0);
  // A year or more: one point a month. Shorter: each payment on its day.
  const monthly = period === '1y' || period === 'all';
  const from = savingsFrom(period, today, deposits);
  const curve = useMemo(() => (monthly ? monthlyCurve : savingsCurve)(accounts, deposits, from, today), [monthly, accounts, deposits, from, today]);
  const perMonth = paidPerMonth(deposits.filter((d) => accounts.some((a) => a.id === d.accountId)), from, today);
  const change = curve.length >= 2 ? curve[curve.length - 1].value - curve[0].value : 0;
  const interestNoted = deposits.filter((d) => d.interest && d.date > from && d.date <= today).reduce((s, d) => s + d.amount, 0);
  const flat = deposits.length === 0;

  return (
    <section aria-label="Épargne disponible" className="page-band grid gap-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] px-6 py-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col">
        <div className="text-[13px] text-[#e9dccd]">Épargne disponible · {accounts.length} livret{accounts.length > 1 ? 's' : ''}</div>
        <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]"><Amount value={total} /></div>
        <div className="num mt-1.5 flex flex-wrap gap-1.5 text-[12.5px]">
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-semibold text-[#c9f0d6]" title="Au taux actuel de chaque livret, sur le solde d’aujourd’hui. Les livrets réglementés versent leurs intérêts au 31 décembre.">≈ +{eur0(interest)} d’intérêts par an</span>
          {ratesOk !== null && <span className={`rounded-full px-2.5 py-0.5 ${ratesOk ? 'bg-white/10 text-[#f1e6da]' : 'bg-[#ffd8a8]/25 font-semibold text-[#ffe2bf]'}`} title={ratesTip}>{ratesOk ? 'taux à jour' : 'taux à mettre à jour'}</span>}
        </div>
        {total > 0 && (
          <>
            <div className="mt-5 flex h-3 shrink-0 gap-0.5 overflow-hidden rounded-full">
              {accounts.map((a, i) => a.balance > 0 && <i key={a.id} className="transition-[width] duration-500" style={{ width: `${(a.balance / total) * 100}%`, background: bandColor(i) }} />)}
            </div>
            <ul className="num mt-1.5 flex flex-1 flex-col divide-y divide-white/15 text-[14px] text-[#e9dccd]">
              {accounts.map((a, i) => a.balance > 0 && (
                <li key={a.id} className="flex min-h-[23px] flex-1 items-center gap-2.5">
                  <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: bandColor(i) }} />
                  <span className="min-w-0 flex-1 truncate">{a.name}</span>
                  <span className="text-[15px] font-semibold text-white">{eur0(a.balance)}</span>
                  <span className="w-11 shrink-0 text-right">{pcts[i]}{'\u00a0'}%</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="num amount-boxes mt-3 gap-2.5">
          <div className={box} title="Versements moins retraits de l’année, sans les intérêts"><div className="text-xs text-[#e9dccd]">Versé en {year}</div><div className="mt-0.5 text-[19px] font-semibold">{signed(paidInYear(deposits, year))}</div></div>
          <div className={box} title="Ce que tu peux encore verser avant d’atteindre les plafonds de tes livrets"><div className="text-xs text-[#e9dccd]">Place restante</div><div className="mt-0.5 text-[19px] font-semibold">{hasCeiling ? eur0(room) : 'sans plafond'}</div></div>
        </div>
      </div>
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <span className="num text-[13px] text-[#e9dccd]">Évolution {WORDS[period]} · <b className="font-semibold text-white">{signed(change)}</b>
            {interestNoted > 0.5 && <> dont {eur0(interestNoted)} d’intérêts</>}
            {perMonth !== null && <span className="block" title="Versements moins retraits, sans les intérêts, divisés par le nombre de mois depuis le premier mouvement de la période">en moyenne <b className="font-semibold text-white">{eur0(Math.abs(perMonth))}</b> {perMonth < 0 ? 'retirés' : 'versés'} par mois</span>}</span>
          <PeriodButtons value={period} onChange={setPeriod} first={first} last={today} />
        </div>
        {flat ? (
          <p className="mt-6 max-w-md text-[13px] text-[#e9dccd]">La courbe se dessinera avec tes versements et retraits : note-les avec « Verser » et « Retirer ».</p>
        ) : (
          <div className="relative mt-2 min-h-[200px] flex-1">
            <AmountCurve steps={!monthly} monthly={monthly} rows={curve} today={today} name={() => 'Épargne'} />
          </div>
        )}
      </div>
    </section>
  );
}
