import type { EmployeePlan } from '@/types';
import { eur, eur0, fr } from '@/format';

const COLORS = ['#76804c', '#24566f', '#b5764a', '#8e6386', '#c19a3e', '#5f8f8a'];

/** « Tes fonds » in a plan's card: each fund with its units, the value of one unit, its amount and its share of the plan. */
export default function PlanFunds({ plan, onEdit }: { plan: EmployeePlan; onEdit: () => void }) {
  const funds = plan.funds ?? [];
  if (!funds.length) return (
    <button onClick={onEdit} className="mt-3.5 flex w-full items-center justify-between gap-3 rounded-xl border-[1.5px] border-dashed border-line px-3.5 py-2.5 text-left text-[13px] text-ink-muted hover:bg-bg-hover/60">
      <span>Tes fonds ne sont pas détaillés : recopie-les de ton relevé pour voir leur répartition.</span>
      <span className="shrink-0 font-semibold text-brand">Les ajouter ›</span>
    </button>
  );
  const total = funds.reduce((s, f) => s + f.units * f.unitValue, 0);
  return (
    <div className="mt-3.5 border-t-[1.5px] border-line pt-3">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">Tes fonds</h3>
        <button onClick={onEdit} className="text-[13px] font-semibold text-brand hover:underline">Modifier ›</button>
      </div>
      {total > 0 && (
        <div className="mb-2 flex h-2 gap-0.5 overflow-hidden rounded-full">
          {funds.map((f, i) => <i key={f.id} style={{ width: `${((f.units * f.unitValue) / total) * 100}%`, background: COLORS[i % COLORS.length] }} />)}
        </div>
      )}
      {funds.map((f, i) => {
        const v = f.units * f.unitValue;
        return (
          <div key={f.id} className="num grid grid-cols-[10px_minmax(0,1fr)_auto] items-center gap-x-2.5 py-1 text-[13px]">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
            <div className="min-w-0">
              <div className="truncate font-medium text-ink" title={f.code ? `${f.name} · ${f.code}` : f.name}>{f.name}</div>
              <div className="text-xs text-ink-muted">{fr(f.units, 2)} parts × {eur(f.unitValue)}</div>
            </div>
            <div className="text-right"><div className="font-semibold text-ink">{eur0(v)}</div><div className="text-xs text-ink-muted">{total > 0 ? `${Math.round((v / total) * 100)}\u00a0%` : ''}</div></div>
          </div>
        );
      })}
    </div>
  );
}
