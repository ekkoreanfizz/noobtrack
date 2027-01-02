import BudgetFlow, { type FlowGroup, type FlowItem } from '@/components/BudgetFlow';
import BudgetRing from '@/components/budget/BudgetRing';
import { useLocalStorage } from '@/useLocalStorage';

/** Two views of the same drawing, side by side in one small switch. */
export function Switch<T extends string>({ label, options, value, onPick, band }: { label: string; options: [T, string][]; value: T; onPick: (v: T) => void; band?: boolean }) {
  const look = (on: boolean) => (band
    ? (on ? 'bg-white/20 font-medium text-white' : 'text-[#e9dccd] hover:text-white')
    : on ? 'bg-bg-card font-medium text-ink shadow-sm' : 'text-ink-muted hover:text-ink');
  return (
    <div role="radiogroup" aria-label={label} className={`flex gap-1 rounded-lg p-0.5 text-[12.5px] ${band ? 'bg-white/10' : 'bg-bg-hover'}`}>
      {options.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onPick(v)} className={`rounded-md px-2 py-0.5 ${look(value === v)}`}>{l}</button>)}
    </div>
  );
}

/** Right side of the brown band: where the money goes, as a ring or as a flow (the choice is kept). */
export function BandDrawing({ income, incomes, groups, short }: { income: number; incomes: FlowItem[]; groups: FlowGroup[]; /** Money is missing: a line of advice goes below, the flow is a little lower. */ short: boolean }) {
  const [drawing, setDrawing] = useLocalStorage<'ring' | 'flow'>('noobtrack-budget-dessin', 'ring');
  const empty = !groups.some((g) => g.items.some((i) => i.value > 0));
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-normal text-[#e9dccd]">Où va ton argent</h2>
        {!empty && <Switch band label="Dessin" options={[['ring', 'Anneau'], ['flow', 'Flux']]} value={drawing} onPick={setDrawing} />}
      </div>
      <div className="mt-2 flex flex-1 items-center">
        {empty ? <p className="text-[13px] text-[#e9dccd]">Ajoute tes revenus et tes dépenses juste en dessous : le dessin se remplit tout seul.</p>
          : drawing === 'ring' ? <BudgetRing income={income} groups={groups} />
            : <BudgetFlow incomes={incomes} groups={groups} detailed height={short ? 240 : 270} band />}
      </div>
    </>
  );
}

/** The planned flow, in the folded card of a month whose statement is imported. */
export function FlowCard({ incomes, groups }: { incomes: FlowItem[]; groups: FlowGroup[] }) {
  const [view, setView] = useLocalStorage<'global' | 'detailed'>('budget-flow-view', 'detailed');
  return (
    <>
      <div className="flex justify-end"><Switch label="Vue du flux" options={[['global', 'Vue globale'], ['detailed', 'Vue détaillée']]} value={view} onPick={setView} /></div>
      <div className="mt-2"><BudgetFlow incomes={incomes} groups={groups} detailed={view === 'detailed'} /></div>
    </>
  );
}
