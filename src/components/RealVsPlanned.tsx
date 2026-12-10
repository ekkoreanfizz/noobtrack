import { Search } from 'lucide-react';
import { useState } from 'react';
import type { AppState, BudgetExpense, RealOp } from '@/types';
import { eur } from '@/format';
import { RowMenu } from '@/components/ui';
import { INCOME, TRANSFER, UNSORTED, merchantKey } from '@/statementImport';
import { opCategories } from '@/components/StatementImport';

const dateFr = (iso: string) => iso.split('-').reverse().join('/');
const norm = (c: string) => c.replace(/^Autre (Fixe|Variable)$/, 'Autre');

/** Planned vs real for one month: real = imported operations, by category (refunds count back). */
export default function RealVsPlanned({ state, set, ym, planned, plannedIncome, onImport }: {
  state: AppState;
  set: (fn: (p: AppState) => AppState) => void;
  /** Month shown, AAAA-MM. */
  ym: string;
  planned: BudgetExpense[];
  plannedIncome: number;
  onImport: () => void;
}) {
  const [showOps, setShowOps] = useState(false);
  const [q, setQ] = useState('');
  const ops = (state.realOps ?? []).filter((o) => o.date.startsWith(ym)).sort((a, b) => b.date.localeCompare(a.date));
  // With a search: every imported statement, not just this month.
  const shown = (() => {
    const t = q.trim().toLowerCase();
    if (!t) return ops;
    const n = t.replace(/[\s\u00a0\u202f€+−-]/g, '').replace(',', '.');
    return (state.realOps ?? []).filter((o) => `${o.label} ${o.raw} ${o.category} ${dateFr(o.date)}`.toLowerCase().includes(t)
      || (/^\d+(\.\d+)?$/.test(n) && Math.abs(o.amount).toFixed(2).includes(n))).sort((a, b) => b.date.localeCompare(a.date));
  })();
  const cats = opCategories(state);

  const real = new Map<string, number>();
  for (const o of ops) if (o.category !== INCOME && o.category !== TRANSFER) real.set(o.category, (real.get(o.category) ?? 0) - o.amount);
  const plan = new Map<string, number>();
  for (const e of planned) if (e.amount > 0) plan.set(norm(e.category), (plan.get(norm(e.category)) ?? 0) + e.amount);
  const rows = [...new Set([...plan.keys(), ...real.keys()])]
    .map((c) => ({ c, p: plan.get(c) ?? 0, r: real.get(c) ?? 0 }))
    .filter((x) => x.p > 0.005 || Math.abs(x.r) > 0.005)
    .sort((a, b) => (a.c === UNSORTED ? 1 : b.c === UNSORTED ? -1 : b.r - a.r));
  const maxReal = Math.max(1, ...rows.map((x) => x.r));
  const realOut = [...real.values()].reduce((s, v) => s + v, 0);
  const planOut = [...plan.values()].reduce((s, v) => s + v, 0);
  const realIn = ops.filter((o) => o.category === INCOME).reduce((s, o) => s + o.amount, 0);

  const setCat = (o: RealOp, category: string) => set((p) => ({
    ...p,
    realOps: (p.realOps ?? []).map((x) => (merchantKey(x.label) === merchantKey(o.label) && x.date.startsWith(ym) ? { ...x, category } : x)),
    merchantRules: { ...(p.merchantRules ?? {}), [merchantKey(o.label)]: category },
  }));
  const remove = (o: RealOp) => set((p) => ({ ...p, realOps: (p.realOps ?? []).filter((x) => x.id !== o.id) }));

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Prévu / réel</h2>
        <button onClick={onImport} className="text-[13px] font-semibold text-brand hover:underline">Importer un relevé</button>
      </div>
      {!ops.length ? (
        <p className="mt-2 text-[13px] text-ink-muted">Importe le relevé PDF de ton compte courant pour comparer tes vraies dépenses du mois à ce que tu avais prévu.</p>
      ) : (
        <>
          <div className="num mt-2 grid grid-cols-2 gap-3 text-[13px] sm:grid-cols-3">
            <div><div className="text-xs text-ink-muted">Dépensé</div><div className={`text-[17px] font-semibold ${planOut > 0 && realOut > planOut ? 'text-accent-red' : 'text-ink'}`}>{eur(realOut)}</div><div className="text-xs text-ink-muted">prévu {eur(planOut)}</div></div>
            <div><div className="text-xs text-ink-muted">Entrées (revenus)</div><div className="text-[17px] font-semibold text-ink">{eur(realIn)}</div><div className="text-xs text-ink-muted">prévu {eur(plannedIncome)}</div></div>
          </div>
          <div className="mt-3 space-y-0.5">
            {rows.map((x) => {
              const over = x.p > 0 && x.r > x.p + 0.005;
              // Planned: share of the budget used. Not planned: size next to the biggest spending.
              const pct = x.p > 0 ? Math.min(100, Math.max(0, (x.r / x.p) * 100)) : Math.max(0, (x.r / maxReal) * 100);
              return (
                <div key={x.c} className="num grid grid-cols-[minmax(0,130px)_minmax(0,1fr)_minmax(0,150px)] items-center gap-3 border-t border-line py-1.5 text-[13px]">
                  <span className={`truncate ${x.c === UNSORTED ? 'text-accent-amber' : 'text-ink'}`}>{x.c}</span>
                  <span className="h-1.5 overflow-hidden rounded bg-line-soft"><span className={`block h-1.5 rounded ${over ? 'bg-accent-red' : x.p > 0 ? 'bg-gain' : 'bg-cash'}`} style={{ width: `${pct}%` }} /></span>
                  <span className={`text-right ${over ? 'text-accent-red' : 'text-ink'}`}>{eur(x.r)}{x.p > 0 ? <span className="text-ink-muted"> / {eur(x.p)}</span> : <span className="text-ink-muted"> · non prévu</span>}</span>
                </div>
              );
            })}
          </div>
          <button onClick={() => setShowOps((v) => !v)} className="mt-2 text-[13px] font-semibold text-brand hover:underline">{showOps ? 'Masquer' : `Voir les ${ops.length} opérations`}</button>
          {showOps && (
            <label className="relative mt-2 block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher dans tous tes relevés : nom, montant, catégorie…" aria-label="Chercher une opération" className="input-base w-full py-1.5 pl-8 text-[13px]" />
            </label>
          )}
          {showOps && q.trim() && <p className="mt-1 text-xs text-ink-muted">{shown.length} opération{shown.length > 1 ? 's' : ''} trouvée{shown.length > 1 ? 's' : ''} dans tous tes relevés{shown.length ? ` · ${eur(Math.abs(shown.reduce((s2, o) => s2 + o.amount, 0)))} au total` : ''}</p>}
          {showOps && (
            <ul className="num mt-1 divide-y divide-line border-t border-line text-[13px]">
              {shown.map((o) => (
                <li key={o.id} className="flex items-center gap-2 py-1.5">
                  <span className={`${q.trim() ? 'w-[78px]' : 'w-[44px]'} shrink-0 text-ink-muted`}>{q.trim() ? dateFr(o.date) : dateFr(o.date).slice(0, 5)}</span>
                  <span className="min-w-0 flex-1 truncate text-ink" title={o.raw}>{o.label}</span>
                  <select aria-label={`Catégorie de ${o.label}`} value={o.category} onChange={(e) => setCat(o, e.target.value)}
                    className={`max-w-[150px] rounded-md border bg-bg-input px-1.5 py-1 text-xs ${o.category === UNSORTED ? 'border-accent-amber text-ink' : 'border-line text-ink-muted'}`}>
                    {[...new Set([...cats, o.category])].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <span className={`w-[84px] shrink-0 text-right ${o.amount > 0 ? 'text-gain' : 'text-ink'}`}>{o.amount > 0 ? '+' : '−'}{eur(Math.abs(o.amount))}</span>
                  <RowMenu label={`Plus d’actions pour ${o.label}`} items={[{ label: 'Supprimer', danger: true, onClick: () => remove(o) }]} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
