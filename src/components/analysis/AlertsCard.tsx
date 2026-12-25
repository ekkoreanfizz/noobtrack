import { useEffect, useReducer } from 'react';
import { Trash2 } from 'lucide-react';
import type { AppState } from '@/types';
import { allAlerts, dropAlert } from '@/alertList';
import EveningOff from '@/components/analysis/EveningOff';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { DRAWN_EVENT } from '@/titleChart/store';
import { useDaily } from '@/useDaily';
import { fr } from '@/format';

/** « Tes alertes de prix »: all of them in one place; nothing is shown before the first one. */
export default function AlertsCard({ state, onOpen }: { state: AppState; onOpen: (symbol: string, name: string) => void }) {
  const daily = useDaily(state), [, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { window.addEventListener(DRAWN_EVENT, again); return () => window.removeEventListener(DRAWN_EVENT, again); }, []);
  const list = allAlerts(state, daily);
  if (!list.length) return null;
  return (
    <section className={`${DASH_FRAME} px-5 py-4 sm:px-6`} aria-label="Tes alertes de prix">
      <h2 className="text-[15px] font-semibold text-ink">Tes alertes de prix · {list.length}</h2>
      <EveningOff className="mt-3" />
      <ul className="mt-2">
        {list.map((a) => (
          <li key={`${a.symbol}|${a.v}|${a.up}|${a.d}`} className="num flex items-center gap-3 border-t border-line py-2 text-[14px] first:border-0">
            <button type="button" onClick={() => onOpen(a.symbol, a.name)} title={`Ouvrir la fiche de ${a.name}`} className="min-w-0 flex-1 truncate text-left font-medium text-ink hover:underline">{a.name}</button>
            <span className="text-ink">{a.up ? 'au-dessus de' : 'sous'} <b className="font-semibold">{fr(a.v)}</b></span>
            <span className="hidden text-[12.5px] text-ink-muted sm:inline">posée le {a.d.split('-').reverse().join('/')}</span>
            <button type="button" onClick={() => dropAlert(a)} aria-label={`Supprimer l’alerte ${a.name} à ${fr(a.v)}`} title="Supprimer cette alerte" className="rounded p-1.5 text-ink-muted hover:bg-bg-hover hover:text-accent-red"><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}
