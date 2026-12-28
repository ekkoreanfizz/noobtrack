import type { ReactNode } from 'react';
import type { TitleEngine, Tool } from '@/titleChart/engine';

const ICONS: Record<Tool | 'curseur' | 'aimant' | 'oeil' | 'annuler' | 'corbeille', ReactNode> = {
  curseur: <path d="M12 3v18M3 12h18" />,
  zone: <><path d="M3 8.500h18M3 15.500h18" /><path d="M3 8.500h18v7H3z" fill="currentColor" fillOpacity=".25" stroke="none" /></>,
  droite: <><path d="M6 18 18 6" /><circle cx="4.6" cy="19.4" r="1.9" /><circle cx="19.4" cy="4.6" r="1.9" /></>,
  horizontale: <><path d="M2.5 12h7M14.5 12h7" /><circle cx="12" cy="12" r="2.2" /></>,
  canal: <><path d="M3 14 17 4M7 20 21 10" /><circle cx="10" cy="9" r="1.7" fill="currentColor" /><circle cx="14" cy="15" r="1.7" fill="currentColor" /></>,
  stylo: <path d="M4 20l1-4.500L16.500 4a2.100 2.100 0 0 1 3 3L8 18.500zM14.500 6l3.500 3.500" />,
  mesure: <path d="M3 16.5 16.5 3 21 7.500 7.500 21zM7 12.500l2 2M10 9.500l2.500 2.500M13 6.500l2 2" />,
  alerte: <path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 21h4" />,
  aimant: <path d="M5 4v8a7 7 0 0 0 14 0V4h-4.500v8a2.500 2.500 0 0 1-5 0V4zM5 8h4.500M14.500 8H19" />,
  oeil: <><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" /><circle cx="12" cy="12" r="2.800" /></>,
  annuler: <path d="M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3" />,
  corbeille: <path d="M4 6.500h16M9 6.500V4h6v2.500M6 6.500 7 20.500h10l1-14M10 10.500v6M14 10.500v6" />,
};
export const ChartIcon = ({ name }: { name: keyof typeof ICONS }) => <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[21px] w-[21px]" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">{ICONS[name]}</svg>;

/** Each tool: its name, how to use it, then what to do at each click. */
export const TOOLS: Record<Tool, { name: string; how: string; steps: string[] }> = {
  zone: { name: 'Zone', how: '2 clics : le haut, puis le bas', steps: ['Clique le haut de la zone', 'Clique le bas de la zone'] },
  droite: { name: 'Droite', how: '2 clics : relie deux creux ou deux sommets', steps: ['Clique le premier point', 'Clique le deuxième point'] },
  horizontale: { name: 'Droite horizontale', how: '1 clic : marque un prix', steps: ['Clique le prix à marquer'] },
  canal: { name: 'Canal', how: '3 clics : deux droites parallèles', steps: ['Clique le premier point', 'Clique le deuxième point', 'Clique pour placer la parallèle'] },
  stylo: { name: 'Stylo', how: 'Garde le bouton appuyé et dessine', steps: ['Garde le bouton appuyé et dessine'] },
  mesure: { name: 'Mesurer', how: '2 clics, ou Maj + clic : écart en %, en prix et durée', steps: ['Clique le départ', 'Clique l’arrivée'] },
  alerte: { name: 'Alerte de prix', how: '1 clic : être prévenu à ce prix', steps: ['Clique le prix à surveiller'] },
};

/** The tools, on the left of the chart. */
export default function ChartRail({ e }: { e: TitleEngine }) {
  const button = (icon: keyof typeof ICONS, name: string, how: string, on: boolean | null, run: () => void, disabled = false) => (
    <button key={icon} type="button" aria-label={name} aria-pressed={on ?? undefined} disabled={disabled} onClick={(ev) => { ev.currentTarget.blur(); run(); }}
      className={`group relative grid h-[34px] w-9 place-items-center rounded-lg disabled:opacity-40 ${on ? 'bg-brand text-on-brand' : 'text-ink hover:bg-bg-hover'}`}>
      <ChartIcon name={icon} />
      <span className="pointer-events-none invisible absolute left-[43px] top-1/2 z-10 -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#2B2118] px-3 py-1.5 text-left text-[12.5px] leading-snug text-white group-hover:visible group-focus-visible:visible"><b className="block text-[13px] font-medium">{name}</b>{how}</span>
    </button>
  );
  const tool = (t: Tool) => { const no = t === 'zone' && !e.long; return button(t, TOOLS[t].name, no ? 'Seulement en bougies 1S ou 1M' : TOOLS[t].how, e.tool === t, () => e.setTool(t), no); };
  const rule = <hr className="my-1 w-[26px] border-line" />, traces = e.set.show.traces;
  return (
    <div role="toolbar" aria-label="Outils du graphique" aria-orientation="vertical" className="absolute inset-y-0 left-0 z-[5] flex w-[46px] flex-col items-center gap-px border-r border-line bg-bg-card py-1">
      {button('curseur', 'Curseur', 'Se déplacer, lire un prix, choisir un tracé', !e.tool, () => e.setTool(null))}
      {(['zone', 'droite', 'horizontale', 'canal', 'stylo'] as const).map(tool)}{rule}{(['mesure', 'alerte'] as const).map(tool)}{rule}
      {button('aimant', 'Aimant', e.magnet ? 'Activé : le point se colle à la bougie' : 'Désactivé : le point va où tu cliques', e.magnet, () => { e.magnet = !e.magnet; e.emit(); })}
      {button('oeil', traces ? 'Masquer mes tracés' : 'Afficher mes tracés', 'Droites, canaux, stylo et alertes, sans les supprimer', !traces, () => e.toggle('traces'))}
      {button('annuler', 'Annuler', 'Ctrl + Z : revient sur le dernier changement', null, () => e.undo(), !e.past.length)}
      {button('corbeille', 'Tout supprimer', 'Mes tracés et mes alertes sur ce titre. Annuler les remet', null, () => e.clear(), !e.store.droites.length && !e.store.alertes.length)}
    </div>
  );
}
