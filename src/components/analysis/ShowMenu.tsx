import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export type ShowKey = 'm20' | 'm50' | 'm200' | 'm200w' | 'zones' | 'tendance' | 'canal' | 'figures' | 'consolidation' | 'signaux' | 'croisement' | 'volume';
export const DEFAULT_SHOWN: ShowKey[] = ['m20', 'm50', 'zones', 'tendance', 'canal', 'figures', 'consolidation', 'signaux', 'croisement'];
/** Kinds added in 1.7.2: switched on once for a choice saved before. */
export const NEW_172: ShowKey[] = ['consolidation', 'signaux'];
const GROUPS: { title: string; items: { k: ShowKey; label: string; hint: string }[] }[] = [
  { title: 'Moyennes', items: [
    { k: 'm20', label: 'Moyenne 20 jours', hint: 'Tendance courte' },
    { k: 'm50', label: 'Moyenne 50 jours', hint: 'Tendance de fond' },
    { k: 'm200', label: 'Moyenne 200 jours', hint: 'Tendance longue (près d’un an)' },
    { k: 'm200w', label: 'Moyenne 200 semaines', hint: 'Tendance très longue (près de 4 ans)' },
  ] },
  { title: 'Figures repérées', items: [
    { k: 'zones', label: 'Zones de support et de résistance', hint: 'Bandes où le cours s’est arrêté plusieurs fois' },
    { k: 'tendance', label: 'Lignes de tendance', hint: 'Support montant et résistance descendante de long terme' },
    { k: 'canal', label: 'Canal de tendance', hint: 'Deux lignes parallèles autour de la tendance de la période' },
    { k: 'figures', label: 'Figures classiques', hint: 'Doubles sommets, triangles, biseaux, épaule-tête-épaule, drapeaux, tasse avec anse' },
    { k: 'consolidation', label: 'Consolidation et compression', hint: 'Le cours fait du surplace ou bouge bien moins que d’habitude' },
    { k: 'signaux', label: 'Divergence RSI, pull-back, gaps', hint: 'Élan qui faiblit, retour sur une zone cassée, trous entre deux séances' },
    { k: 'croisement', label: 'Croisement des moyennes 50 / 200 jours', hint: 'Signalé pendant 60 séances' },
  ] },
  { title: 'Autre', items: [{ k: 'volume', label: 'Volume', hint: 'Nombre de titres échangés, en barres sous le cours' }] },
];

/** « Afficher »: what the chart shows, kept for every sheet. */
export default function ShowMenu({ shown, onChange, has200w }: { shown: ShowKey[]; onChange: (k: ShowKey[]) => void; has200w: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const flip = (k: ShowKey) => onChange(shown.includes(k) ? shown.filter((x) => x !== k) : [...shown, k]);
  return (
    <div className="relative" ref={ref}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-[12.5px] font-semibold text-ink hover:bg-bg-hover"
        title="Choisir ce que montre le graphique (moyennes, zones, lignes de tendance, canal, volume)">Afficher <ChevronDown size={13} /></button>
      {open && (
        <div role="menu" aria-label="Afficher sur le graphique" className="absolute right-0 z-20 mt-1 w-[300px] rounded-xl border border-line bg-bg-panel p-2 shadow-lg">
          {GROUPS.map((g) => (
            <div key={g.title} className="py-1">
              <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wide text-ink-faint">{g.title}</div>
              {g.items.map((it) => (
                <label key={it.k} className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1 hover:bg-bg-hover" title={it.hint}>
                  <input type="checkbox" role="menuitemcheckbox" aria-checked={shown.includes(it.k)} checked={shown.includes(it.k)} onChange={() => flip(it.k)} className="mt-0.5" />
                  <span className="text-[13px] text-ink">{it.label}<span className="block text-[11.5px] text-ink-muted">{it.k === 'm200w' && !has200w ? 'Pas assez d’historique (près de 4 ans)' : it.hint}</span></span>
                </label>
              ))}
            </div>
          ))}
          <button type="button" onClick={() => onChange(DEFAULT_SHOWN)} className="mt-1 w-full rounded-md px-2 py-1 text-left text-[12.5px] font-semibold text-brand hover:bg-bg-hover">Revenir au choix par défaut</button>
        </div>
      )}
    </div>
  );
}
