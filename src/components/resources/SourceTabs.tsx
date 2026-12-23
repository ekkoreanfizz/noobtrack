import type { ReactNode } from 'react';

export type SourceId = 'vendredi' | 'mardi' | 'lectures';
export interface SourceTab { id: SourceId; icon: ReactNode; label: string; author: string; line: string; fresh: boolean; mine: number }

/** The three sources, side by side: what is new in each, and how many of the user's titles it names. */
export default function SourceTabs({ tabs, value, onPick }: { tabs: SourceTab[]; value: SourceId; onPick: (id: SourceId) => void }) {
  return (
    <div role="tablist" aria-label="Sources" className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr))]">
      {tabs.map((t) => {
        const on = t.id === value;
        return (
          <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => onPick(t.id)}
            className={`flex items-start gap-3 rounded-2xl border-[1.5px] px-4 py-3 text-left transition ${on ? 'border-brand bg-bg-card shadow-[0_3px_0_rgb(var(--brand))]' : 'border-line bg-bg-card/60 shadow-[0_2px_0_rgb(var(--line))] hover:bg-bg-card'}`}>
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${on ? 'bg-brand text-on-brand' : 'bg-bg-hover text-brand'}`}>{t.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-[14px] font-semibold text-ink"><span className="truncate">{t.label}</span>{t.fresh && <span className="shrink-0 rounded-full bg-gain/15 px-2 py-px text-xs font-semibold text-gain">nouveau</span>}</span>
              <span className="block truncate text-[12.5px] text-ink-muted">{t.author}</span>
              <span className="mt-0.5 block truncate text-[12.5px] text-ink">{t.line}</span>
              {t.mine > 0 && <span className="mt-1 inline-block rounded-full bg-brand/10 px-2 py-px text-[12px] font-semibold text-brand">{t.mine} à toi ou suivi{t.mine > 1 ? 's' : ''}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
