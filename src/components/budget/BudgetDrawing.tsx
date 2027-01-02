import BudgetFlow, { type FlowGroup, type FlowItem } from '@/components/BudgetFlow';
import BudgetRing from '@/components/budget/BudgetRing';
import { Check } from 'lucide-react';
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

type Block = FlowGroup['id'];
const BLOCKS: [Block, string][] = [['fixes', 'Fixes'], ['courantes', 'Courantes'], ['epargne', 'Épargne'], ['reste', 'Reste']];

/** Right side of the brown band: where the money goes (or went), as a ring or as a flow; the ring shows the blocks that are ticked. The choices are kept. */
export function BandDrawing({ title, hint, income, center, incomes, groups, short }: {
  title: string; /** Hover text of the title. */ hint?: string; income: number; /** Under the amount, in the middle of the whole ring. */ center?: string; incomes: FlowItem[]; groups: FlowGroup[]; /** Money is missing: a line of advice goes below, the flow is a little lower. */ short?: boolean;
}) {
  const [drawing, setDrawing] = useLocalStorage<'ring' | 'flow'>('noobtrack-budget-dessin', 'ring');
  const [off, setOff] = useLocalStorage<Block[]>('noobtrack-budget-decoches', []);
  const empty = !groups.some((g) => g.items.some((i) => i.value > 0));
  const only = off.length ? BLOCKS.map(([b]) => b).filter((b) => !off.includes(b)) : [];
  // The last ticked block unticked: everything comes back.
  const pick = (b: Block) => { const next = off.includes(b) ? off.filter((x) => x !== b) : [...off, b]; setOff(next.length < BLOCKS.length ? next : []); };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="text-[13px] font-normal text-[#e9dccd]" title={hint}>{title}</h2>
        {!empty && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {drawing === 'ring' && (
              <div role="group" aria-label="Montrer dans l’anneau" className="flex gap-3">
                {BLOCKS.map(([b, l]) => {
                  const on = !off.includes(b);
                  return (
                    <button key={b} type="button" role="checkbox" aria-checked={on} onClick={() => pick(b)} className={`flex items-center gap-1.5 text-[12.5px] ${on ? 'text-white' : 'text-[#e9dccd] hover:text-white'}`}>
                      <span className={`grid h-4 w-4 place-items-center rounded border ${on ? 'border-white bg-white text-[rgb(var(--band-1))]' : 'border-white/50'}`}>{on && <Check size={12} strokeWidth={3} />}</span>{l}
                    </button>
                  );
                })}
              </div>
            )}
            <Switch band label="Dessin" options={[['ring', 'Anneau'], ['flow', 'Flux']]} value={drawing} onPick={setDrawing} />
          </div>
        )}
      </div>
      <div className="mt-2 flex flex-1 items-center">
        {empty ? <p className="text-[13px] text-[#e9dccd]">Ajoute tes revenus et tes dépenses juste en dessous : le dessin se remplit tout seul.</p>
          : drawing === 'ring' ? <BudgetRing income={income} groups={groups} center={center} only={only} />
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
