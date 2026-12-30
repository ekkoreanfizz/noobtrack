import { useState } from 'react';
import { PanelLeft } from 'lucide-react';
import type { SheetList } from '@/components/analysis/SheetNav';
import { fr } from '@/format';
import { store } from '@/store';

const KEY = 'noobtrack-fiche-liste';

/** The list of titles beside the sheet: closed at first, then as it was left on this computer. */
export function useTitlePanel(): [boolean, () => void] {
  const [open, setOpen] = useState(() => { try { return store.getItem(KEY) === '1'; } catch { return false; } });
  const toggle = () => { try { store.setItem(KEY, open ? '0' : '1'); } catch { /* kept until the sheet closes */ } setOpen(!open); };
  return [open, toggle];
}

/** The button of the sheet's head that opens or closes the list. */
export function PanelButton({ open, toggle }: { open: boolean; toggle: () => void }) {
  return (
    <button type="button" aria-pressed={open} onClick={toggle} title={open ? 'Cacher la liste de titres' : 'Afficher la liste de titres à gauche'}
      className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-medium transition ${open ? 'bg-[#fdfbf7] text-[rgb(var(--band-side))]' : 'bg-white/10 text-white hover:bg-white/20'}`}><PanelLeft className="h-4 w-4" />Liste</button>
  );
}

/** The titles the sheet was opened from, one click away from each other, with today's change when it is known. */
export default function TitlePanel({ list }: { list: SheetList }) {
  return (
    <nav aria-label={list.title ?? 'Tes titres'} className="sticky top-[76px] max-h-[calc(100vh/var(--ui-zoom,1)-92px)] w-[250px] shrink-0 overflow-y-auto rounded-2xl border-[1.5px] border-line bg-bg-card p-2">
      <h3 className="px-3 pb-2 pt-1.5 text-[15px] font-semibold text-ink">{list.title ?? 'Tes titres'}</h3>
      {list.items.map((t) => {
        const on = t.id === list.at, day = t.day == null ? null : Math.round(t.day * 100) / 100;
        return (
          <button key={t.id} type="button" aria-current={on || undefined} title={t.name} onClick={() => list.go(t.id)}
            className={`num flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13.5px] ${on ? 'bg-brand font-medium text-on-brand' : 'text-ink hover:bg-bg-hover'}`}>
            <span className="truncate">{t.name}</span>
            {day !== null && <span className={`shrink-0 ${on ? '' : day > 0 ? 'text-gain' : day < 0 ? 'text-accent-red' : 'text-ink-muted'}`}>{day > 0 ? '+' : day < 0 ? '−' : ''}{fr(Math.abs(day), 2)}{'\u00a0'}%</span>}
          </button>
        );
      })}
    </nav>
  );
}
