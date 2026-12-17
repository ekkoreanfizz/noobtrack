import type { BrokerEnvelope } from '@/types';
import type { ComputedPosition } from '@/positions';
import { eur, eur0, fr, plural } from '@/format';
import { usdFmt } from '@/fx';
import { SortTh, useSort } from '@/components/SortHeader';
import DayGain from '@/components/portfolio/DayGain';

const pnlCls = (v: number) => (v >= 0 ? 'text-gain' : 'text-accent-red');
const signedEur = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${eur(Math.abs(v), d)}`;
const COLS = { name: 'text', cash: 'number', stocks: 'number', pnl: 'number', total: 'number' } as const;

/** "Tous les comptes": one line per account, sortable by clicking the column titles. */
export default function AccountsTable({ envs, positionsOf, cashEur, totalValue, onOpen, dayOf }: {
  envs: BrokerEnvelope[]; positionsOf: (id: string) => ComputedPosition[]; cashEur: (e: BrokerEnvelope) => number;
  totalValue: number; onOpen: (id: string) => void; dayOf?: (id: string) => { eur: number; pct: number } | null;
}) {
  const { sort, toggle, apply } = useSort('comptes', COLS, null, true);
  const rows = apply(envs.map((e) => {
    const ps = positionsOf(e.id);
    const v = ps.reduce((s, p) => s + p.value, 0);
    const pnl = ps.reduce((s, p) => s + p.pnl, 0);
    const cost = ps.reduce((s, p) => s + p.cost, 0);
    return { e, ps, v, pnl, cost, cash: cashEur(e), total: cashEur(e) + v };
  }), (r, k) => k === 'name' ? r.e.name : k === 'cash' ? r.cash : k === 'stocks' ? r.v : k === 'pnl' ? (r.ps.length ? r.pnl : null) : r.total);
  const th = 'py-2 text-right font-normal';
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm num">
        <thead><tr className="border-b border-line text-left text-xs text-ink-muted">
          <SortTh k="name" label="Compte" sort={sort} onSort={toggle} className="py-2 font-normal" />
          <SortTh k="cash" label="Liquidités" sort={sort} onSort={toggle} right className={th} />
          <SortTh k="stocks" label="Titres" sort={sort} onSort={toggle} right className={th} />
          <SortTh k="pnl" label="Plus-value" sort={sort} onSort={toggle} right className={th} />
          <th className={th}>Aujourd’hui</th>
          <SortTh k="total" label="Total" sort={sort} onSort={toggle} right className={th} />
          <th className="w-[150px] py-2 pl-5 text-left font-normal">Poids</th></tr></thead>
        <tbody>
          {rows.map(({ e, ps, v, pnl, cost, cash, total }) => (
            <tr key={e.id} className="cursor-pointer border-b border-line last:border-0 hover:bg-bg-hover/60" onClick={() => onOpen(e.id)}>
              <td className="py-2.5"><div className="font-medium text-ink">{e.name}</div><div className="text-xs text-ink-muted">{e.kind}{e.currency === 'USD' ? ' en dollars' : ''} · {plural(ps.length, 'ligne')}</div></td>
              <td className="py-2.5 text-right text-ink">{eur0(cash)}{e.currency === 'USD' && <div className="text-xs text-ink-muted">{usdFmt(e.cash, 0)}</div>}</td>
              <td className="py-2.5 text-right text-ink">{eur0(v)}</td>
              <td className={`py-2.5 text-right ${pnlCls(pnl)}`}>{ps.length ? <>{signedEur(pnl, 0)} <span className="text-xs">({pnl >= 0 ? '+' : ''}{fr(cost ? (pnl / cost) * 100 : 0, 1)}{' '}%)</span></> : '—'}</td>
              <td className="py-2.5 text-right">{dayOf?.(e.id) ? <DayGain g={dayOf(e.id)} label="" /> : <span className="text-ink-muted">—</span>}</td>
              <td className="py-2.5 text-right font-semibold text-ink">{eur0(total)}</td>
              {/* Share of this account in all the accounts (lines and cash). */}
              <td className="py-2.5 pl-5">
                <div className="flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-line-soft"><div className="h-2 rounded-full bg-brand" style={{ width: `${totalValue > 0 ? (total / totalValue) * 100 : 0}%` }} /></div>
                  <span className="w-12 text-right text-xs text-ink-muted">{fr(totalValue > 0 ? (total / totalValue) * 100 : 0, 1)}{' '}%</span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
