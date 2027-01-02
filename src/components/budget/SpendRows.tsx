import { useState } from 'react';
import { Check } from 'lucide-react';
import { eur, eur0 } from '@/format';
import { REFUND, UNSORTED } from '@/statementImport';
import { canHaveGoal } from '@/budgetGoals';

export type SpendLine = { c: string; /** Planned. */ p: number; /** Spent. */ r: number; /** Its planned amount is a goal the user can move (not a rent or a loan). */ goal: boolean; /** Part of it already planned in the fixed expenses. */ fixed: number };

const GRID = 'num grid grid-cols-[minmax(0,130px)_minmax(0,1fr)_auto] items-center gap-3 border-t border-line py-2 text-[13px]';

function GoalForm({ c, p, fixed, usual, onSave, onClose }: { c: string; p: number; fixed: number; usual: { amount: number; months: number } | null; onSave: (v: number) => void; onClose: () => void }) {
  const near = usual ? Math.round(usual.amount / 10) * 10 : 0;
  const [v, setV] = useState(p ? String(p).replace('.', ',') : near ? String(near) : '');
  const goal = Number(v.replace(',', '.')) || 0, ok = goal > fixed;
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!ok) return; if (goal !== p) onSave(goal); onClose(); }} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
      className="num flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-bg-hover px-3 py-2 text-[13px]">
      <label className="flex items-center gap-2 text-ink">{c}, pas plus de
        <input autoFocus onFocus={(e) => e.target.select()} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value.replace(/[^\d.,]/g, ''))} aria-label={`Objectif ${c}`} className="w-[80px] rounded-md border border-line bg-bg-input px-2 py-1 text-right text-ink focus:border-brand focus:outline-none" />€ par mois</label>
      <button disabled={!ok} className="btn-primary disabled:opacity-50 !px-3 !py-1 text-[12.5px]">Valider</button>
      {p > 0 && <button type="button" onClick={() => { onSave(0); onClose(); }} className="text-[12.5px] font-medium text-ink-muted hover:underline">Retirer</button>}
      <button type="button" onClick={onClose} className="text-[12.5px] font-medium text-ink-muted hover:underline">Fermer</button>
      {fixed > 0 && <span className="w-full text-xs text-ink-muted">Dont {eur0(fixed)} déjà dans tes dépenses fixes : l’objectif doit être plus haut.</span>}
      {usual && usual.amount >= 1 && <span className="w-full text-xs text-ink-muted">Tu dépenses {eur0(usual.amount)} par mois en moyenne ({usual.months > 1 ? `${usual.months} derniers mois importés` : 'dernier mois importé'}).</span>}
    </form>
  );
}

/** Spending of a month by category: on the left the ones with a goal, on the right the others. */
export default function SpendRows({ lines, running, usual, onGoal, onHover }: {
  lines: SpendLine[]; /** The month is not over. */ running: boolean;
  usual: (c: string) => { amount: number; months: number } | null;
  onGoal: (c: string, amount: number) => void; onHover: (c: string, e: React.MouseEvent<HTMLElement>) => void;
}) {
  const [edit, setEdit] = useState<string | null>(null);
  const goals = lines.filter((x) => x.goal), rest = lines.filter((x) => !x.goal), most = Math.max(1, ...rest.map((x) => x.r));
  const over = (x: SpendLine) => x.p > 0 && x.r > x.p + 1, kept = goals.filter((x) => !over(x)).length;
  const form = (x: SpendLine) => <div key={x.c} className="border-t border-line py-2"><GoalForm c={x.c} p={x.goal ? x.p : 0} fixed={x.fixed} usual={usual(x.c)} onSave={(v) => onGoal(x.c, v)} onClose={() => setEdit(null)} /></div>;
  const bar = (x: SpendLine, share: number, color: string) => (
    <span className="h-2 overflow-hidden rounded bg-line-soft">
      {over(x) ? <span className="flex h-full gap-[3px]"><i className="rounded-l bg-accent-red/35" style={{ width: `${(x.p / x.r) * 100}%` }} /><i className="flex-1 rounded-r bg-accent-red" /></span>
        : <span className={`block h-full rounded ${color}`} style={{ width: `${Math.max(0, Math.min(100, share))}%` }} />}
    </span>
  );
  return (
    <div className="mt-4 grid gap-x-12 gap-y-6 lg:grid-cols-2">
      <div role="group" aria-label="Tes objectifs">
        <div className="num flex items-baseline justify-between gap-3 pb-2 text-[13px]"><h3 className="font-medium text-ink">Tes objectifs</h3>
          {goals.length > 0 && <span className="text-ink-muted">{kept} sur {goals.length} {running ? (kept > 1 ? 'tenus pour l’instant' : 'tenu pour l’instant') : kept > 1 ? 'tenus' : 'tenu'}</span>}</div>
        {!goals.length && <p className="border-t border-line py-2 text-[13px] text-ink-muted">Aucun pour l’instant : clique sur « Fixer un objectif » à côté d’une dépense, par exemple 300 € par mois de courses.</p>}
        {goals.map((x) => edit === x.c ? form(x) : (
          <div key={x.c} onMouseMove={(e) => onHover(x.c, e)} className={GRID}>
            <span className="truncate text-ink">{x.c}</span>
            {bar(x, (x.r / x.p) * 100, x.r > x.p * 0.85 && running ? 'bg-accent-amber' : 'bg-gain')}
            <span className="flex items-baseline justify-end gap-3 text-ink">
              <span className="min-w-[124px] text-right">{eur0(x.r)} <button type="button" onClick={() => setEdit(x.c)} title="Changer cet objectif" aria-label={`Changer l’objectif ${x.c}`} className="text-ink-muted underline decoration-dotted underline-offset-[3px] hover:text-brand">sur {eur0(x.p)}</button></span>
              <span className={`w-[76px] text-right font-medium ${over(x) ? 'text-accent-red' : running ? 'text-ink' : 'text-gain'}`}>{over(x) ? `+${eur0(x.r - x.p)}` : running ? `reste ${eur0(Math.max(0, x.p - x.r))}` : <span className="inline-flex items-center gap-1"><Check size={13} />tenu</span>}</span>
            </span>
          </div>
        ))}
      </div>
      <div role="group" aria-label="Tes autres dépenses">
        <div className="num flex items-baseline justify-between gap-3 pb-2 text-[13px]"><h3 className="font-medium text-ink">Tes autres dépenses</h3><span className="text-ink-muted">{eur0(rest.reduce((s, x) => s + x.r, 0))}</span></div>
        {rest.map((x) => edit === x.c ? form(x) : (
          <div key={x.c} onMouseMove={(e) => onHover(x.c, e)} className={GRID}>
            <span className={`truncate ${x.c === UNSORTED ? 'text-accent-amber' : 'text-ink'}`}>{x.c}</span>
            {bar(x, x.p > 0 ? (x.r / x.p) * 100 : (x.r / most) * 100, 'bg-cash')}
            <span className="flex items-baseline justify-end gap-3 text-ink">
              <span className="min-w-[72px] text-right">{over(x) && <b className="mr-3 font-medium text-accent-red">+{eur0(x.r - x.p)}</b>}{x.c === REFUND ? <span className="text-gain" title="Déduit de tes dépenses du mois">{eur(-x.r)} reçus</span> : eur(x.r)}</span>
              <span className="w-[112px] text-right">{x.p > 0 ? <span className="text-ink-muted">sur {eur0(x.p)} prévus</span> : canHaveGoal(x.c) ? <button type="button" onClick={() => setEdit(x.c)} className="font-medium text-brand hover:underline">Fixer un objectif</button> : <span className="text-ink-muted">{x.c === REFUND || x.c === UNSORTED ? '' : 'non prévu'}</span>}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
