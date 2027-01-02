import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AppState, BudgetExpense, RealOp } from '@/types';
import { eur, eur0 } from '@/format';
import { RowMenu } from '@/components/ui';
import { INCOME, TRANSFER, UNSORTED, merchantKey } from '@/statementImport';
import TipLines, { byLabel } from '@/components/TipLines';
import { answerSent, sentToAsk } from '@/budgetReal';
import { ownTransfers } from '@/ownTransfers';
import { spotIn, type BubbleSpot } from '@/components/LinesBubble';
import { opCategories } from '@/components/StatementImport';

const dateFr = (iso: string) => iso.split('-').reverse().join('/');
const norm = (c: string) => c.replace(/^Autre (Fixe|Variable)$/, 'Autre');

/** Planned vs real for one month: real = imported operations, by category (refunds count back). */
export default function RealVsPlanned({ state, set, ym, planned, onImport }: {
  state: AppState;
  set: (fn: (p: AppState) => AppState) => void;
  /** Month shown, AAAA-MM. */
  ym: string;
  planned: BudgetExpense[];
  onImport: () => void;
}) {
  const [showOps, setShowOps] = useState(false);
  const [tip, setTip] = useState<(BubbleSpot & { c: string }) | null>(null);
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
  const ask = sentToAsk(state, ym);
  const own = useMemo(() => ownTransfers(state.realOps ?? []), [state.realOps]);

  const real = new Map<string, number>();
  for (const o of ops) if (o.category !== INCOME && o.category !== TRANSFER) real.set(o.category, (real.get(o.category) ?? 0) - o.amount);
  const plan = new Map<string, number>();
  for (const e of planned) if (e.amount > 0) plan.set(norm(e.category), (plan.get(norm(e.category)) ?? 0) + e.amount);
  const rows = [...new Set([...plan.keys(), ...real.keys()])]
    .map((c) => ({ c, p: plan.get(c) ?? 0, r: real.get(c) ?? 0 }))
    .filter((x) => x.p > 0.005 || Math.abs(x.r) > 0.005)
    .sort((a, b) => (a.c === UNSORTED ? 1 : b.c === UNSORTED ? -1 : b.r - a.r));
  const maxReal = Math.max(1, ...rows.map((x) => x.r));
  const name = new Date(`${ym}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long' });

  const setCat = (o: RealOp, category: string) => set((p) => ({
    ...p,
    realOps: (p.realOps ?? []).map((x) => (merchantKey(x.label) === merchantKey(o.label) && x.date.startsWith(ym) ? { ...x, category } : x)),
    merchantRules: { ...(p.merchantRules ?? {}), [merchantKey(o.label)]: category },
  }));
  const remove = (o: RealOp) => set((p) => ({ ...p, realOps: (p.realOps ?? []).filter((x) => x.id !== o.id) }));

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">{ops.length ? `Tes dépenses ${/^[aeiou]/.test(name) ? 'd’' : 'de '}${name}` : 'Tes vraies dépenses'}</h2>
        <button onClick={onImport} className="text-[13px] font-medium text-brand hover:underline">Importer un relevé</button>
      </div>
      {!ops.length ? (
        <p className="mt-2 text-[13px] text-ink-muted">Importe le relevé de ton compte courant pour comparer tes vraies dépenses du mois à ce que tu avais prévu.</p>
      ) : (
        <>
          {ask && (
            <div role="group" aria-label="Virement envoyé à classer" title="Pour l’instant, pas compté dans tes dépenses" className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-bg-hover px-3 py-2 text-[13px]">
              <span className="num min-w-0 flex-1 text-ink">{ask.count > 1 ? `${ask.count} virements envoyés` : 'Virement envoyé'} à <b className="font-medium">{ask.label}</b>, {eur(ask.amount)} : c’est une dépense, comme un loyer ?</span>
              <select aria-label="Oui, c’est une dépense" value="" onChange={(e) => { const c = e.target.value; set((p) => answerSent(p, ask.label, c)); }} className="rounded-md border border-line bg-bg-input px-2 py-1 text-[12.5px] text-ink">
                <option value="" disabled>Oui, la ranger dans…</option>
                {cats.filter((c) => ![INCOME, TRANSFER, UNSORTED].includes(c)).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <button type="button" onClick={() => set((p) => answerSent(p, ask.label, TRANSFER))} title="Ce virement restera en dehors des dépenses, sur les prochains relevés aussi" className="btn-ghost !px-3 !py-1 text-[12.5px]">Non, ne pas le compter</button>
            </div>
          )}
          <div className="relative" onMouseLeave={() => setTip(null)}>
          <div className={`mt-3 space-y-0.5 ${rows.length > 5 ? 'lg:columns-2 lg:gap-12 [&>*]:break-inside-avoid' : ''}`}>
            {rows.map((x) => {
              // A few cents over is not a budget overrun.
              const over = x.p > 0 && x.r > x.p + 1;
              // Planned: share of the budget used. Not planned: size next to the biggest spending.
              const pct = x.p > 0 ? Math.min(100, Math.max(0, (x.r / x.p) * 100)) : Math.max(0, (x.r / maxReal) * 100);
              return (
                <div key={x.c} onMouseMove={(e) => setTip({ c: x.c, ...spotIn(e.currentTarget.parentElement!.parentElement!, e) })} className="num grid grid-cols-[minmax(0,130px)_minmax(0,1fr)_minmax(0,260px)] items-center gap-3 border-t border-line py-1.5 text-[13px]">
                  <span className={`truncate ${x.c === UNSORTED ? 'text-accent-amber' : 'text-ink'}`}>{x.c}</span>
                  <span className="h-2 overflow-hidden rounded bg-line-soft">
                    {over ? (
                      <span className="flex h-full gap-[3px]" title={`${eur0(x.r - x.p)} de plus que prévu`}>
                        <i className="rounded-l bg-accent-red/35" style={{ width: `${(x.p / x.r) * 100}%` }} /><i className="flex-1 rounded-r bg-accent-red" />
                      </span>
                    ) : <span className={`block h-full rounded ${x.p > 0 ? 'bg-gain' : 'bg-cash'}`} style={{ width: `${pct}%` }} />}
                  </span>
                  <span className="text-right text-ink">{over && <b className="mr-3 font-medium text-accent-red">+{eur0(x.r - x.p)}</b>}{eur(x.r)}{x.p > 0 ? <span className="text-ink-muted"> / {eur(x.p)}</span> : <span className="text-ink-muted"> · non prévu</span>}</span>
                </div>
              );
            })}
          </div>
          {tip && ops.some((o) => o.category === tip.c) && (
            <div className="tip-late num pointer-events-none absolute z-10 min-w-[190px] rounded-lg border border-line bg-bg-card px-3 py-2 text-xs leading-relaxed shadow-lg"
              style={{ left: tip.x + 14, top: tip.y + 14, transform: tip.x > tip.width * 0.7 ? 'translateX(calc(-100% - 28px))' : undefined }}>
              <div className="mb-1 text-[13px] font-medium text-ink">{tip.c}</div>
              <TipLines lines={byLabel(ops.filter((o) => o.category === tip.c).map((o) => ({ label: o.label, value: -o.amount })), true)} />
            </div>
          )}
          </div>
          <button onClick={() => setShowOps((v) => !v)} className="mt-2 text-[13px] font-medium text-brand hover:underline">{showOps ? 'Masquer' : `Voir les ${ops.length} opérations`}</button>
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
                  <span className="min-w-0 flex-1 truncate text-ink" title={o.raw}>{o.label}{own.has(o.id) && <span className="ml-1.5 text-xs text-ink-muted" title="Parti d’une de tes banques et arrivé dans l’autre : ni dépense, ni revenu">· entre tes comptes</span>}</span>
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
