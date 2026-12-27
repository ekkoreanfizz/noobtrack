import type { Tone, Verdict } from '@/glance';

export type SheetTab = 'dividende' | 'risque' | 'entreprise' | 'prix';
export interface TabRead { id: SheetTab; label: string; verdict: Verdict; hint: string }

const DOT: Record<Tone, string> = { info: 'bg-brand', good: 'bg-gain', mid: 'bg-accent-amber', bad: 'bg-accent-red', none: 'bg-line-strong' };

/** The tabs of a title's sheet, each with its verdict in a word: said here, and nowhere else on top of the sheet. */
export { DOT };
export default function SheetTabs({ tab, tabs, onTab }: { tab: SheetTab; tabs: TabRead[]; onTab: (t: SheetTab) => void }) {
  return (
    <div role="tablist" aria-label="La fiche" className="flex gap-2">
      {tabs.map(({ id, label, verdict, hint }) => (
        <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => onTab(id)} title={`${verdict.word} : ${verdict.why}.\n${hint}`}
          className={`flex flex-auto items-center justify-between gap-x-3 whitespace-nowrap rounded-xl border-[1.5px] px-3.5 py-1.5 text-left text-[14px] ${tab === id ? 'border-brand bg-bg-card font-semibold text-ink' : 'border-line text-ink-muted hover:bg-bg-hover hover:text-ink'}`}>
          <span>{label}</span><span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-ink"><i aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${DOT[verdict.tone]}`} />{verdict.word}</span>
        </button>
      ))}
    </div>
  );
}
