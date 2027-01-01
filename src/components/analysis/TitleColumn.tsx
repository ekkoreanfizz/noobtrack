import type { ReactNode } from 'react';
import { PanelLeftClose, PanelLeftOpen, Star } from 'lucide-react';
import type { TitleGroup } from '@/components/analysis/useTitleGroups';
import { fr } from '@/format';
import { useTitleColumn } from '@/components/analysis/useTitleColumn';

/** Where the list was, a plain button to bring it back. */
export function ListButton({ light }: { light?: boolean }) {
  const [shown, show] = useTitleColumn();
  if (shown) return null;
  return <button type="button" onClick={() => show(true)} title="Afficher la liste de tes titres et de ta watchlist" className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium ${light ? 'bg-white/10 text-white hover:bg-white/20' : 'border-[1.5px] border-line-strong/60 bg-bg-card text-ink hover:bg-bg-hover'}`}><PanelLeftOpen className="h-4 w-4" />Liste</button>;
}

const Day = ({ v, on }: { v?: number | null; on?: boolean }) => {
  if (v == null) return null;
  const day = Math.round(v * 100) / 100;
  return <span className={`shrink-0 ${on ? '' : day > 0 ? 'text-gain' : day < 0 ? 'text-accent-red' : 'text-ink-muted'}`}>{day > 0 ? '+' : day < 0 ? '−' : ''}{fr(Math.abs(day), 2)}{'\u00a0'}%</span>;
};
const on0 = 'bg-brand font-medium text-on-brand', off = 'text-ink hover:bg-bg-hover';

/**
 * The titles held and followed, one under the other, beside « Mes titres » and every sheet (choice of Aubin, 01/01/2027).
 * On the page, the search and the headings take the place of its tabs; elsewhere (`onView` absent) the headings are only titles.
 */
export default function TitleColumn({ groups, at, pick, view, onView, search, failed }: {
  groups: TitleGroup[]; at: string | null; pick: (id: string) => void; view: string | null; onView?: (v: 'mine' | 'watch' | 'find') => void; search?: ReactNode; failed?: boolean;
}) {
  const [, show] = useTitleColumn();
  const head = (id: 'mine' | 'watch' | 'find', label: string, n?: number, hint?: string) => (
    <button type="button" disabled={!onView} title={hint} aria-current={view === id || undefined} onClick={() => onView?.(id)}
      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[15px] font-semibold ${view === id ? 'bg-brand text-on-brand' : onView ? off : 'text-ink'}`}>
      <span className="flex items-center gap-2">{id === 'find' && <Star className="h-4 w-4" />}{label}</span>{n !== undefined && <span className={`num text-[13px] font-normal ${view === id ? '' : 'text-ink-muted'}`}>{n}</span>}
    </button>
  );
  return (
    <nav aria-label="Liste des titres" className="fixed inset-y-0 left-60 z-[41] flex w-[300px] flex-col gap-4 border-r-[1.5px] border-line bg-bg-card px-3 py-4">
      <div className="flex items-start gap-1 pl-1"><div className="min-w-0 flex-1">{search ?? <p className="px-2 py-2.5 text-[13px] text-ink-muted">Changer de titre</p>}</div>
        <button type="button" onClick={() => show(false)} aria-label="Replier la liste" title="Replier la liste" className="grid h-10 w-9 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-bg-hover hover:text-ink"><PanelLeftClose className="h-[18px] w-[18px]" /></button></div>
      {failed && <p role="alert" className="px-3 text-[13px] text-accent-red">Le cours de ce titre n’a pas pu être lu. Réessaie plus tard.</p>}
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
        {groups.map((g) => (
          <section key={g.id} aria-label={g.label}>
            {head(g.id, g.label, g.items.length, 'Voir toutes les cartes')}
            <div className="mt-1">
              {!g.items.length && <p className="px-3 py-1.5 text-[13px] text-ink-muted">{g.id === 'watch' ? 'Aucun titre suivi pour l’instant.' : 'Aucun titre pour l’instant.'}</p>}
              {g.items.map((t) => (
                <button key={t.id} type="button" title={t.name} aria-current={t.id === at || undefined} onClick={() => pick(t.id)}
                  className={`num flex w-full items-center justify-between gap-2 rounded-lg px-3 py-[7px] text-left text-[13.5px] ${t.id === at ? on0 : off}`}>
                  <span className="truncate">{t.name}</span><Day v={t.day} on={t.id === at} />
                </button>
              ))}
            </div>
          </section>
        ))}
        {onView && <div className="border-t border-line pt-3">{head('find', 'Entreprises notées')}</div>}
      </div>
    </nav>
  );
}
