import type { SavingsAccount, SavingsDeposit } from '@/types';
import { earningBalance, interestOfYear, notedInterest } from '@/livretInterest';
import { eur0, fr } from '@/format';

/**
 * Savings year by year: money put in (net of withdrawals), interest estimated at each
 * account's current rate on its month-end balance, and the cumulative total.
 * Balances are rebuilt backwards from today's balance and the recorded moves.
 */
export default function SavingsYears({ accounts, deposits }: { accounts: SavingsAccount[]; deposits: SavingsDeposit[] }) {
  const now = new Date();
  const thisYear = now.getFullYear();
  const thisMonth = now.toISOString().slice(0, 7);
  const firstYear = Math.min(thisYear, ...deposits.map((d) => Number(d.date.slice(0, 4))));
  const years = Array.from({ length: thisYear - firstYear + 1 }, (_, k) => firstYear + k);
  const rows = years.map((y) => {
    let paid = 0, interest = 0, end = 0;
    for (const a of accounts) {
      const moves = deposits.filter((d) => d.accountId === a.id);
      paid += moves.filter((d) => !d.interest && d.date.startsWith(String(y))).reduce((s, d) => s + d.amount, 0);
      const balanceAt = (m: string) => a.balance - moves.filter((d) => d.date.slice(0, 7) > m).reduce((s, d) => s + d.amount, 0);
      // A finished year: what the bank paid when it is noted, else the real calculation (rates of each date, by fortnight).
      const known = y < thisYear ? (notedInterest(a.id, deposits, y)?.amount ?? interestOfYear(a, deposits, y)?.amount) : undefined;
      if (known !== undefined) interest += known;
      else for (let mo = 1; mo <= 12; mo++) {
        const m = `${y}-${String(mo).padStart(2, '0')}`;
        if (m > thisMonth) break;
        const b = Math.max(0, balanceAt(m));
        interest += (earningBalance(a, b) * a.rate) / 100 / 12;
      }
      end += Math.max(0, balanceAt(y === thisYear ? thisMonth : `${y}-12`));
    }
    return { y, paid, interest, end };
  });
  let cumInterest = 0;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Par année</h2>
        <span className="text-[12.5px] text-ink-muted">Intérêts estimés au taux actuel de chaque livret</span>
      </div>
      <table className="num mt-2 w-full text-[13px]">
        <thead className="text-ink-muted"><tr><th className="py-1 text-left font-normal">Année</th><th className="text-right font-normal">Versé (net)</th><th className="text-right font-normal">Intérêts estimés</th><th className="text-right font-normal">Intérêts cumulés</th><th className="text-right font-normal">Solde fin d’année</th></tr></thead>
        <tbody>
          {rows.map((r) => {
            cumInterest += r.interest;
            return (
              <tr key={r.y} className="border-t border-line">
                <td className="py-1.5 text-ink">{r.y}{r.y === thisYear ? <span className="text-ink-muted"> (en cours)</span> : ''}</td>
                <td className="text-right text-ink">{r.paid >= 0 ? '' : '−'}{eur0(Math.abs(r.paid))}</td>
                <td className="text-right text-gain">+{eur0(r.interest)}</td>
                <td className="text-right text-ink">{eur0(cumInterest)}</td>
                <td className="text-right text-ink">{eur0(r.end)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-ink-muted">Les banques calculent les intérêts par quinzaine et les versent au 31 décembre : c’est une estimation ({fr(accounts.reduce((s, a) => s + a.balance * a.rate, 0) / Math.max(1, accounts.reduce((s, a) => s + a.balance, 0)), 2)} % en moyenne aujourd’hui). Les intérêts notés comme « Intérêts » ne comptent pas dans « Versé ».</p>
    </div>
  );
}
