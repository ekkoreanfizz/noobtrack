import { useMemo, useState } from 'react';
import type { AllocView, AppState } from '@/types';
import { ALLOC_VIEWS, currentAllocation, nextContribution } from '@/allocation';
import { eur0, fr } from '@/format';

const COLORS = ['--brand', '--accent-blue', '--accent-teal', '--accent-amber', '--accent-violet', '--gain', '--accent-red'];
const num = (raw: string) => Math.max(0, Number(raw.replace(',', '.')) || 0);

/** Allocation today against the one wanted, and where to put the next contribution. */
export default function AllocationCard({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const goal = state.allocationGoal;
  const view: AllocView = goal?.view ?? 'type';
  const targets = goal?.targets?.[view] ?? {};
  const hasTargets = Object.values(targets).some((v) => v > 0);
  const { items, total } = useMemo(() => currentAllocation(state, view), [state, view]);
  const [edit, setEdit] = useState<Record<string, string> | null>(null);
  const defaultAmount = (state.dcaSchedules ?? []).filter((d) => d.active && d.frequency === 'monthly').reduce((s, d) => s + d.amount, 0)
    || (state.budgetSavings ?? []).reduce((s, b) => s + b.amount, 0);
  const amount = goal?.nextAmount ?? defaultAmount;
  const save = (patch: Partial<NonNullable<AppState['allocationGoal']>>) =>
    set((p) => ({ ...p, allocationGoal: { view, targets: {}, ...p.allocationGoal, ...patch } }));

  const cats = [...new Set([...[...items.keys()].sort((a, b) => (items.get(b) ?? 0) - (items.get(a) ?? 0)), ...Object.keys(targets)])]
    .filter((c) => c !== 'Non renseigné' || !edit);
  const color = (i: number, c: string) => (c === 'Non renseigné' || c === 'Autres' ? 'rgb(var(--cash))' : `rgb(var(${COLORS[i % COLORS.length]}))`);
  const editSum = edit ? Object.values(edit).reduce((s, v) => s + num(v), 0) : 0;
  const plan = hasTargets ? nextContribution(items, total, targets, amount) : [];

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Répartition : actuelle et voulue</h2>
          <p className="num mt-0.5 text-[13px] text-ink-muted">Sur {eur0(total)} · {ALLOC_VIEWS.find((v) => v.id === view)!.scope}</p>
        </div>
        <div className="flex items-center gap-3">
          <div role="group" aria-label="Vue de la répartition" className="flex rounded-lg bg-bg-hover p-0.5 text-xs">
            {ALLOC_VIEWS.map((v) => (
              <button key={v.id} aria-pressed={view === v.id} onClick={() => { setEdit(null); save({ view: v.id }); }}
                className={`rounded-md px-2.5 py-1 transition ${view === v.id ? 'bg-bg-card font-semibold text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>{v.label}</button>
            ))}
          </div>
          {!edit && <button onClick={() => setEdit(Object.fromEntries(cats.map((c) => [c, targets[c] ? String(targets[c]) : ''])))} className="text-[13px] font-semibold text-brand hover:underline">{hasTargets ? 'Modifier la cible' : 'Fixer une cible'}</button>}
        </div>
      </div>

      {total <= 0 ? <p className="mt-3 text-sm text-ink-faint">Rien à répartir pour l’instant.</p> : (
        <div className="num mt-4 grid grid-cols-[minmax(0,160px)_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 text-[13px]">
          {cats.map((c, i) => {
            const pct = ((items.get(c) ?? 0) / total) * 100;
            const t = targets[c];
            return (
              <div key={c} className="contents">
                <span className="truncate text-ink" title={c}>{c}</span>
                <div className="relative h-2.5 rounded-full bg-line-soft">
                  <div className="h-2.5 rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, pct)}%`, background: color(i, c) }} />
                  {!edit && t > 0 && <div title={`Cible : ${fr(t, 0)} %`} className="absolute -top-1 h-[18px] w-0.5 rounded bg-ink" style={{ left: `calc(${Math.min(100, t)}% - 1px)` }} />}
                </div>
                {edit ? (
                  <label className="flex items-center gap-1 text-ink-muted">
                    <span className="w-12 text-right text-ink">{fr(pct, 0)}&nbsp;%</span> → cible
                    <input inputMode="decimal" aria-label={`Cible pour ${c}`} value={edit[c] ?? ''} onChange={(e) => setEdit({ ...edit, [c]: e.target.value })} placeholder="0" className="input-base w-16 px-2 py-1 text-right text-[13px]" />%
                  </label>
                ) : (
                  <span className="whitespace-nowrap text-right text-ink">{fr(pct, 0)}&nbsp;%{t > 0 && <span className="text-ink-muted"> / {fr(t, 0)}</span>}</span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {edit && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <span className={`text-[13px] ${Math.abs(editSum - 100) < 0.01 ? 'text-gain' : 'text-accent-amber'}`}>
            Total des cibles : {fr(editSum, 0)} %{Math.abs(editSum - 100) >= 0.01 ? ` · il faut arriver à 100 % (${editSum < 100 ? `reste ${fr(100 - editSum, 0)}` : `${fr(editSum - 100, 0)} de trop`})` : ''}
          </span>
          <div className="flex gap-2">
            <button onClick={() => setEdit(null)} className="btn-ghost">Annuler</button>
            <button disabled={Math.abs(editSum - 100) >= 0.01} onClick={() => {
              const t = Object.fromEntries(Object.entries(edit).map(([k, v]) => [k, num(v)]).filter(([, v]) => (v as number) > 0));
              set((p) => ({ ...p, allocationGoal: { view, ...p.allocationGoal, targets: { ...p.allocationGoal?.targets, [view]: t } } }));
              setEdit(null);
            }} className="btn-primary disabled:opacity-40">Enregistrer la cible</button>
          </div>
        </div>
      )}

      {!edit && hasTargets && total > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-bg-base px-3.5 py-2.5 text-[13px] text-ink">
          <span>Ton prochain versement de</span>
          <input inputMode="decimal" aria-label="Montant du prochain versement" value={amount ? String(amount) : ''} onChange={(e) => save({ nextAmount: num(e.target.value) })} placeholder="0" className="input-base w-20 px-2 py-1 text-right text-[13px]" />
          <span>€ :</span>
          {plan.length ? <span className="font-semibold">{plan.map((x) => `${eur0(x.amount)} en ${x.cat.toLowerCase()}`).join(', ')}</span> : <span className="text-ink-muted">indique un montant.</span>}
        </div>
      )}
      {!edit && hasTargets && <p className="mt-2 text-xs text-ink-muted">Le trait noir marque ta cible. Le conseil ne dit jamais de vendre : seulement où mettre l’argent qui arrive.</p>}
      {!edit && !hasTargets && total > 0 && <p className="mt-3 text-xs text-ink-muted">Fixe une répartition voulue pour savoir où mettre ton prochain versement.</p>}
    </div>
  );
}
