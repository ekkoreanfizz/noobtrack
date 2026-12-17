import { useMemo, useState } from 'react';
import type { RealEstateAsset } from '@/types';
import { loanSchedule } from '@/realEstate';
import { eur0 } from '@/format';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

/** The loan's schedule (the capital still due and the share repaid are shown above it, once): payments made, the interest paid and to pay, then year by year (or month by month). */
export default function LoanSchedule({ asset, today = new Date(), inWindow = false }: { asset: RealEstateAsset; today?: Date; /** Shown in its own window: all the years at once, no title. */ inWindow?: boolean }) {
  const [open, setOpen] = useState<'none' | 'years' | 'months'>(inWindow ? 'years' : 'none');
  const rows = useMemo(() => loanSchedule(asset), [asset]);
  if (!rows?.length) return null;
  const now = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const paid = rows.filter((r) => r.month <= now);
  const left = rows.filter((r) => r.month > now);
  const interestPaid = paid.reduce((s, r) => s + r.interest, 0);
  const interestLeft = left.reduce((s, r) => s + r.interest, 0);

  const years = new Map<string, { principal: number; interest: number; remaining: number }>();
  for (const r of rows) {
    const y = r.month.slice(0, 4);
    const e = years.get(y) ?? { principal: 0, interest: 0, remaining: 0 };
    e.principal += r.principal; e.interest += r.interest; e.remaining = r.remaining;
    years.set(y, e);
  }
  const thisYear = String(today.getFullYear());
  const yearRows = [...years].filter(([y]) => open !== 'none' || y === thisYear || y === String(today.getFullYear() + 1));

  return (
    <div className={inWindow ? '' : 'mt-4 border-t border-line pt-4'}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        {!inWindow && <h3 className="text-sm font-semibold text-ink">Échéancier du crédit</h3>}
        <span className="text-xs text-ink-muted">calculé avec ton taux et ta mensualité</span>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[['Mensualités payées', `${paid.length} / ${rows.length}`], ['Intérêts payés', eur0(interestPaid)], ['Intérêts restants', eur0(interestLeft)], ['Fin du crédit', monthLabel(rows[rows.length - 1].month)]].map(([l, v]) => (
          <div key={l} className="rounded-xl border-[1.5px] border-line bg-bg-hover/60 px-3 py-2.5">
            <div className="text-xs text-ink-muted">{l}</div>
            <div className="num mt-0.5 text-[17px] font-semibold text-ink">{v}</div>
          </div>
        ))}
      </div>

      {open === 'months' ? (
        <div className="mt-3 max-h-[360px] overflow-y-auto rounded-lg border border-line">
          <table className="num w-full text-[13px]">
            <thead className="sticky top-0 bg-bg-card text-xs text-ink-muted"><tr><th className="px-3 py-2 text-left font-normal">Mois</th><th className="px-3 py-2 text-right font-normal">Capital</th><th className="px-3 py-2 text-right font-normal">Intérêts</th><th className="px-3 py-2 text-right font-normal">Restant dû</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.month} className={`border-t border-line ${r.month === now ? 'bg-bg-hover font-semibold' : r.month < now ? 'text-ink-muted' : 'text-ink'}`}>
                  <td className="px-3 py-1.5">{monthLabel(r.month)}</td><td className="px-3 py-1.5 text-right">{eur0(r.principal)}</td>
                  <td className="px-3 py-1.5 text-right">{eur0(r.interest)}</td><td className="px-3 py-1.5 text-right">{eur0(r.remaining)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <table className="num mt-3 w-full text-[13px]">
          <thead className="text-xs text-ink-muted"><tr><th className="py-1.5 text-left font-normal">Année</th><th className="py-1.5 text-right font-normal">Capital remboursé</th><th className="py-1.5 text-right font-normal">Intérêts</th><th className="py-1.5 text-right font-normal">Restant dû fin d’année</th></tr></thead>
          <tbody>
            {yearRows.map(([y, e]) => (
              <tr key={y} className={`border-t border-line ${y === thisYear ? 'font-semibold text-ink' : y < thisYear ? 'text-ink-muted' : 'text-ink'}`}>
                <td className="py-1.5">{y}</td><td className="py-1.5 text-right">{eur0(e.principal)}</td><td className="py-1.5 text-right">{eur0(e.interest)}</td><td className="py-1.5 text-right">{eur0(e.remaining)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="mt-2 flex gap-4 text-[13px] font-semibold text-brand">
        {open !== 'years' && (!inWindow || open === 'months') && <button onClick={() => setOpen('years')} className="hover:underline">Toutes les années</button>}
        {open !== 'months' && <button onClick={() => setOpen('months')} className="hover:underline">Mois par mois</button>}
        {open !== 'none' && !inWindow && <button onClick={() => setOpen('none')} className="text-ink-muted hover:underline">Réduire</button>}
      </div>
    </div>
  );
}
