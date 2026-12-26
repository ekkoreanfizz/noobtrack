import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import type { BrokerEnvelope, Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';
import { lineKind } from '@/exposureLines';
import { eur0, fr, wholePercents } from '@/format';

/** ETF, shares, cash on the light cards (the band uses lighter shades of the same). */
export const SUPPORT_COLORS = { etf: '#24566f', stock: '#76804c', cash: '#d9ccb8' };
const KINDS = [{ key: 'stock', label: 'Actions', ink: '#fff' }, { key: 'etf', label: 'ETF', ink: '#fff' }, { key: 'cash', label: 'Liquidités', ink: '#4a3b2c' }] as const;
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur0(Math.abs(v))}`;
const chip = (v: number) => (v >= 0 ? 'bg-gain/10 text-gain' : 'bg-accent-red/10 text-accent-red');
/** « +630 € (+8,7 %) »: the gain, then what it is compared with the price paid. */
const gainText = (pnl: number, cost: number) => `${signed(pnl)}${cost > 0 ? ` (${pnl >= 0 ? '+' : '−'}${fr(Math.abs((pnl / cost) * 100), 1)}\u00a0%)` : ''}`;
const short = (name: string) => name.replace(/[^A-Za-zÀ-ÿ0-9]/g, '').slice(0, 3).toUpperCase() || '?';

/**
 * « Tes comptes » (all accounts): one framed row per account, with one bar (shares, ETF, cash), its value and gain.
 * No total row: the band above already gives it. A click on the row opens the account and its lines.
 */
export default function EnvelopesCard({ envs, positionsOf, holdingOf, cashEur, onOpen, onAdd, children }: {
  envs: BrokerEnvelope[]; positionsOf: (id: string) => ComputedPosition[]; holdingOf: (p: ComputedPosition) => Holding | undefined;
  cashEur: (e: BrokerEnvelope) => number;
  onOpen: (id: string) => void; onAdd: () => void;
  /** Under the rows: the closed accounts. */
  children?: ReactNode;
}) {
  const rows = envs.map((e) => {
    const ps = positionsOf(e.id).filter((p) => p.qty > 0);
    const mix = { etf: 0, stock: 0, cash: cashEur(e) };
    for (const p of ps) mix[lineKind(holdingOf(p))] += p.value;
    const pnl = ps.reduce((s, p) => s + p.pnl, 0);
    const cost = ps.reduce((s, p) => s + p.cost, 0);
    return { e, ps, mix, pnl, cost, total: mix.etf + mix.stock + mix.cash };
  }).sort((a, b) => b.total - a.total);
  // The names are written in the bars where they fit: the colours are explained once, beside the title, for the narrow pieces.
  const kinds = KINDS.filter(({ key }) => rows.some((r) => r.mix[key] > 0.5));
  return (
    <DashCard label="Tes comptes">
      <DashTitle title="Tes comptes" right={
        <span className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
          {kinds.map((k) => <span key={k.key} className="hidden items-center gap-1.5 text-[12.5px] text-ink-muted sm:flex"><i className="h-2.5 w-2.5 rounded-full" style={{ background: SUPPORT_COLORS[k.key] }} />{k.label}</span>)}
          <button onClick={onAdd} className="rounded-full border-[1.5px] border-dashed border-line-strong px-3 py-1 text-[12.5px] font-semibold text-ink hover:bg-bg-hover">+ Ajouter un compte</button>
        </span>} />
      <div className="mt-3 flex flex-col gap-2.5">
        {rows.map(({ e, ps, mix, pnl, cost, total }) => {
          const parts = KINDS.filter((k) => mix[k.key] > 0.5);
          const pcts = wholePercents(parts.map((k) => mix[k.key]));
          return (
            <button key={e.id} onClick={() => onOpen(e.id)} title={`Ouvrir ${e.name} et ses lignes`}
              className="grid w-full grid-cols-[minmax(0,1fr)_auto_20px] items-center gap-x-5 gap-y-2.5 rounded-xl border-[1.5px] border-line bg-bg-base/40 px-4 py-3 text-left hover:border-line-strong hover:bg-bg-hover/50 md:grid-cols-[minmax(0,230px)_minmax(150px,1fr)_minmax(150px,280px)_20px]">
              <span className="flex min-w-0 items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-[12px] font-bold text-white">{short(e.kind === 'CTO' ? 'CTO' : e.name)}</span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold leading-5 text-ink">{e.name}</span>
                  {e.currency === 'USD' && <span className="block text-[12.5px] text-ink-muted">en dollars</span>}
                </span>
              </span>
              <span className="num order-last col-span-3 flex h-[18px] gap-0.5 overflow-hidden rounded-full text-[11.5px] font-semibold leading-[18px] md:order-none md:col-span-1">
                {parts.map((k, n) => (
                  <span key={k.key} title={`${k.label} : ${eur0(mix[k.key])} (${pcts[n]}\u00a0%)`} className="bar-piece" style={{ flex: `${mix[k.key]} 1 0`, background: SUPPORT_COLORS[k.key], color: k.ink }}>
                    <span className="bar-pct"><span className="bar-name">{k.label} </span>{pcts[n]}{'\u00a0'}%</span>
                  </span>
                ))}
              </span>
              <span className="flex flex-wrap items-center justify-end gap-x-4">
                <span className="font-display num text-[17px] font-semibold leading-6 text-ink">{eur0(total)}</span>
                <span className="flex w-[158px] justify-end">{ps.length > 0 && <span title="Plus-value en cours : ce que valent tes lignes, moins ce que tu les as payées" className={`num inline-block whitespace-nowrap rounded-full px-2 py-px text-[12.5px] font-semibold ${chip(pnl)}`}>{gainText(pnl, cost)}</span>}</span>
              </span>
              <ChevronRight className="h-5 w-5 text-brand" aria-hidden />
            </button>
          );
        })}
      </div>
      {children}
    </DashCard>
  );
}
