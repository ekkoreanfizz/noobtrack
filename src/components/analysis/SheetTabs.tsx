import type { Tone, Verdict } from '@/glance';

export type SheetTab = 'dividende' | 'risque' | 'entreprise' | 'prix' | 'concurrents';
export interface TabRead { id: SheetTab; label: string; verdict: Verdict; hint: string }

const DOT: Record<Tone, string> = { info: 'bg-brand', good: 'bg-gain', mid: 'bg-accent-amber', bad: 'bg-accent-red', none: 'bg-line-strong' };

/** « Prix » is beside it: « Au-dessus de son prix habituel » takes too much room with five tabs. The whole words are in the bubble. */
const short = (word: string) => word.replace('À son prix habituel', 'Habituel').replace(/sous son prix habituel/i, (m) => (m[0] === 'S' ? 'En dessous' : 'en dessous')).replace(' de son prix habituel', '');

/** The tabs of a title's sheet, each with its verdict in a word (under its name on a screen where five do not fit on one line): said here, and nowhere else on top of the sheet. */
export { DOT };
export default function SheetTabs({ tab, tabs, onTab, tight = false }: { /** The column of titles takes some of the width: the verdict stays under the name. */ tight?: boolean; tab: SheetTab; tabs: TabRead[]; onTab: (t: SheetTab) => void }) {
  return (
    <div role="tablist" aria-label="La fiche" className="flex flex-wrap gap-2">
      {tabs.map(({ id, label, verdict, hint }) => (
        <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => onTab(id)} title={`${verdict.word} : ${verdict.why}.\n${hint}`}
          className={`flex flex-auto flex-col justify-center whitespace-nowrap rounded-xl border-[1.5px] px-3.5 py-1 text-left text-[13px] leading-snug ${tight ? '' : 'min-[1850px]:flex-row min-[1850px]:items-center min-[1850px]:justify-between min-[1850px]:gap-x-3 min-[1850px]:px-4 min-[1850px]:py-1.5 min-[1850px]:text-[14px]'} ${tab === id ? 'border-brand bg-bg-card font-medium text-ink' : 'border-line text-ink-muted hover:bg-bg-hover hover:text-ink'}`}>
          <span>{label}</span><span className="flex items-center gap-1.5 font-medium text-ink"><i aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${DOT[verdict.tone]}`} />{short(verdict.word)}</span>
        </button>
      ))}
    </div>
  );
}
