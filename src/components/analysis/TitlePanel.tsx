import { useState } from 'react';
import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import type { TitleGroup } from '@/components/analysis/useSheetTitles';
import { fr } from '@/format';
import { store } from '@/store';

const KEY = 'noobtrack-fiche-liste';

/** The list of titles beside the sheet: closed at first, then as it was left on this computer. */
export function useTitlePanel(): [boolean, () => void] {
  const [open, setOpen] = useState(() => { try { return store.getItem(KEY) === '1'; } catch { return false; } });
  const toggle = () => { try { store.setItem(KEY, open ? '0' : '1'); } catch { /* kept until the sheet closes */ } setOpen(!open); };
  return [open, toggle];
}

/** The list put away: a strip that stays where the list was, to bring it back. */
export function PanelStrip({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} aria-label="Afficher la liste de titres" title="Afficher la liste de titres"
      className="sticky top-[76px] flex w-9 shrink-0 flex-col items-center gap-3 rounded-2xl border-[1.5px] border-line bg-bg-card py-3 text-ink-muted transition hover:bg-bg-hover hover:text-ink">
      <ChevronsRight className="h-4 w-4" /><span className="text-[13px] font-medium [writing-mode:vertical-rl]">Mes titres et watchlist</span>
    </button>
  );
}

/** The titles one click away from the sheet, with today's change when it is known: those held, and those followed. */
export default function TitlePanel({ groups, at, pick, failed, onClose }: { groups: TitleGroup[]; at: string; pick: (key: string) => void; /** The price of the title clicked could not be read. */ failed: boolean; onClose: () => void }) {
  const [seen, setSeen] = useState(() => groups.find((g) => g.items.some((t) => t.id === at))?.id ?? (groups.find((g) => g.items.length) ?? groups[0]).id);
  const group = groups.find((g) => g.id === seen) ?? groups[0];
  return (
    <nav aria-label={group.label} className="sticky top-[76px] max-h-[calc(100vh/var(--ui-zoom,1)-92px)] w-[270px] shrink-0 overflow-y-auto rounded-2xl border-[1.5px] border-line bg-bg-card p-2">
      <div className="mb-2 flex items-center gap-1">
        <div className="grid min-w-0 flex-1 auto-cols-fr grid-flow-col gap-1 rounded-lg bg-bg-hover p-1">
          {groups.map((g) => <button key={g.id} type="button" aria-pressed={g === group} onClick={() => setSeen(g.id)} className={`truncate rounded-md px-1 py-1 text-[13px] ${g === group ? 'bg-bg-card font-medium text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>{g.label}</button>)}
        </div>
        <button type="button" onClick={onClose} aria-label="Ranger la liste" title="Ranger la liste" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-bg-hover hover:text-ink"><ChevronsLeft className="h-4 w-4" /></button>
      </div>
      {!group.items.length && <p className="px-3 py-2 text-[13px] text-ink-muted">{group.id === 'watch' ? 'Aucun titre suivi pour l’instant.' : 'Aucun titre pour l’instant.'}</p>}
      {failed && <p role="alert" className="px-3 py-2 text-[13px] text-accent-red">Le cours de ce titre n’a pas pu être lu. Réessaie plus tard.</p>}
      {group.items.map((t) => {
        const on = t.id === at, day = t.day == null ? null : Math.round(t.day * 100) / 100;
        return (
          <button key={t.id} type="button" aria-current={on || undefined} title={t.name} onClick={() => pick(t.id)}
            className={`num flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13.5px] ${on ? 'bg-brand font-medium text-on-brand' : 'text-ink hover:bg-bg-hover'}`}>
            <span className="truncate">{t.name}</span>
            {day !== null && <span className={`shrink-0 ${on ? '' : day > 0 ? 'text-gain' : day < 0 ? 'text-accent-red' : 'text-ink-muted'}`}>{day > 0 ? '+' : day < 0 ? '−' : ''}{fr(Math.abs(day), 2)}{'\u00a0'}%</span>}
          </button>
        );
      })}
    </nav>
  );
}
