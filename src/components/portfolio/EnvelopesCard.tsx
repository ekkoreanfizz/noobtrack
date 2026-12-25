import { ChevronRight } from 'lucide-react';
import type { BrokerEnvelope, Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';
import { lineKind } from '@/exposureLines';
import { eur0, fr, plural } from '@/format';

/** ETF, shares, cash on the light cards (the band uses lighter shades of the same). */
export const SUPPORT_COLORS = { etf: '#24566f', stock: '#76804c', cash: '#d9ccb8' };
/** Same columns for the accounts and the total: everything lines up. */
const GRID = 'grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 md:grid-cols-[minmax(0,250px)_minmax(60px,150px)_minmax(150px,1fr)_minmax(128px,auto)_20px]';
const LABELS = { etf: 'ETF', stock: 'Actions', cash: 'À placer' } as const;
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur0(Math.abs(v))}`;
const tone = (v: number) => (v >= 0 ? 'text-gain' : 'text-accent-red');
/** « +630 € · +8,7 % »: the gain, then what it is compared with the price paid. */
const gainText = (pnl: number, cost: number) => `${signed(pnl)}${cost > 0 ? ` · ${pnl >= 0 ? '+' : '−'}${fr(Math.abs((pnl / cost) * 100), 1)}\u00a0%` : ''}`;
const GAIN_TIP = 'Plus-value en cours : ce que valent tes lignes, moins ce que tu les as payées';
const short = (name: string) => name.replace(/[^A-Za-zÀ-ÿ0-9]/g, '').slice(0, 3).toUpperCase() || '?';

/**
 * « Tes comptes » (all accounts): one framed row per account, its share of the total, its supports
 * (ETF, shares, cash), its value and gain. A click on the row opens the account and its lines.
 */
export default function EnvelopesCard({ envs, positionsOf, holdingOf, cashEur, brokerName, onOpen, onAdd }: {
  envs: BrokerEnvelope[]; positionsOf: (id: string) => ComputedPosition[]; holdingOf: (p: ComputedPosition) => Holding | undefined;
  cashEur: (e: BrokerEnvelope) => number; brokerName: (e: BrokerEnvelope) => string | null;
  onOpen: (id: string) => void; onAdd: () => void;
}) {
  const rows = envs.map((e) => {
    const ps = positionsOf(e.id).filter((p) => p.qty > 0);
    const mix = { etf: 0, stock: 0, cash: cashEur(e) };
    for (const p of ps) mix[lineKind(holdingOf(p))] += p.value;
    const pnl = ps.reduce((s, p) => s + p.pnl, 0);
    const cost = ps.reduce((s, p) => s + p.cost, 0);
    return { e, ps, mix, pnl, cost, total: mix.etf + mix.stock + mix.cash };
  }).sort((a, b) => b.total - a.total);
  const all = rows.reduce((s, r) => s + r.total, 0);
  const sums = rows.reduce((s, r) => ({ etf: s.etf + r.mix.etf, stock: s.stock + r.mix.stock, cash: s.cash + r.mix.cash }), { etf: 0, stock: 0, cash: 0 });
  const pnlAll = rows.reduce((s, r) => s + r.pnl, 0), costAll = rows.reduce((s, r) => s + r.cost, 0);
  const kinds = (['etf', 'stock', 'cash'] as const).filter((k) => sums[k] > 0.5);
  return (
    <DashCard label="Tes comptes">
      <DashTitle title="Tes comptes" right={
        <span className="flex items-center gap-3">
          <span className="hidden text-[12.5px] text-ink-muted sm:inline">Clique sur un compte pour voir ses lignes</span>
          <button onClick={onAdd} className="rounded-full border-[1.5px] border-dashed border-line-strong px-3 py-1 text-[12.5px] font-semibold text-ink hover:bg-bg-hover">+ Ajouter un compte</button>
        </span>} />
      <div className="mt-3 flex flex-col gap-2.5">
        {rows.map(({ e, ps, mix, pnl, cost, total }) => {
          const parts = (['etf', 'stock', 'cash'] as const).filter((k) => mix[k] > 0.5);
          const share = all > 0 ? (total / all) * 100 : 0;
          const broker = brokerName(e);
          return (
            <button key={e.id} onClick={() => onOpen(e.id)} title={`Ouvrir ${e.name} et ses lignes`}
              className={`${GRID} rounded-xl border-[1.5px] border-line bg-bg-base/40 py-3 text-left hover:border-line-strong hover:bg-bg-hover/50`}>
              <span className="flex min-w-0 items-center gap-3">
                <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] bg-brand text-[11px] font-bold text-white">{short(e.kind === 'CTO' ? 'CTO' : e.name)}</span>
                <span className="min-w-0">
                  <span className="block truncate text-[14.5px] font-semibold text-ink">{e.name}</span>
                  <span className="block truncate text-[12px] text-ink-muted">{[broker, plural(ps.length, 'ligne'), e.openedOn ? `ouvert le ${e.openedOn.split('-').reverse().join('/')}` : null, e.currency === 'USD' ? 'en dollars' : null].filter(Boolean).join(' · ')}</span>
                </span>
              </span>
              <span className="hidden md:block">
                <span className="num block text-[11.5px] text-ink-muted">Part du total · <b className="text-ink">{fr(share, 0)}&nbsp;%</b></span>
                <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-line-soft"><span className="block h-full rounded-full bg-brand" style={{ width: `${share}%` }} /></span>
              </span>
              <span className="col-span-3 row-start-2 min-w-0 md:col-span-1 md:row-start-auto">
                <span className="flex h-2 gap-0.5 overflow-hidden rounded-full">{parts.map((k) => <i key={k} style={{ width: `${(mix[k] / total) * 100}%`, background: SUPPORT_COLORS[k] }} />)}</span>
                <span className="num mt-1 flex flex-wrap gap-x-3 text-[11.5px] text-ink-muted">{parts.map((k) => <span key={k} className="whitespace-nowrap"><span style={{ color: SUPPORT_COLORS[k] }}>●</span> {LABELS[k]}&nbsp;{fr((mix[k] / total) * 100, 0)}&nbsp;%</span>)}</span>
              </span>
              <span className="text-right">
                <span className="font-display num block text-[17px] font-semibold text-ink">{eur0(total)}</span>
                {ps.length > 0 && <span title={GAIN_TIP} className={`num mt-0.5 block whitespace-nowrap text-[12.5px] font-semibold ${tone(pnl)}`}>{gainText(pnl, cost)}</span>}
              </span>
              <ChevronRight className="h-5 w-5 text-brand" aria-hidden />
            </button>
          );
        })}
      </div>
      {rows.length > 1 && (
        <div className={`${GRID} num mt-3 border-t-[1.5px] border-line pt-3`}>
          <span className="text-[14.5px] font-semibold text-ink">Total</span>
          <span className="hidden text-[12.5px] text-ink-muted md:block">{plural(rows.length, 'compte')}</span>
          <span className="col-span-3 row-start-2 flex flex-wrap gap-x-4 text-[12.5px] text-ink-muted md:col-span-1 md:row-start-auto">{kinds.map((k) => <span key={k} className="whitespace-nowrap"><span style={{ color: SUPPORT_COLORS[k] }}>●</span> {LABELS[k]} <b className="font-semibold text-ink">{eur0(sums[k])}</b></span>)}</span>
          <span className="text-right">
            <span className="font-display block text-[17px] font-semibold text-ink">{eur0(all)}</span>
            <span title={GAIN_TIP} className={`mt-0.5 block whitespace-nowrap text-[12.5px] font-semibold ${tone(pnlAll)}`}>{gainText(pnlAll, costAll)}</span>
          </span>
          <span />
        </div>
      )}
    </DashCard>
  );
}
