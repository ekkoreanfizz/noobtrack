import { Minus, Plus } from 'lucide-react';
import { ZOOM_STEPS, nextZoom, setUserZoom, useUserZoom } from '@/uiZoom';

/** − / + at the bottom of the menu: makes the whole app bigger or smaller, for who doesn't know Ctrl and +. */
export default function ZoomControl() {
  const zoom = useUserZoom();
  const btn = 'grid h-8 w-8 place-items-center rounded-[9px] text-white transition hover:bg-white/[0.16] disabled:opacity-30 disabled:hover:bg-transparent';
  return (
    <div role="group" aria-label="Taille de l’affichage" className="flex shrink-0 items-center rounded-xl border-[1.5px] border-white/[0.13] bg-white/[0.05] p-0.5">
      <button type="button" onClick={() => setUserZoom(nextZoom(zoom, -1))} disabled={zoom === ZOOM_STEPS[0]} aria-label="Réduire l’affichage" title="Zoom − : tout afficher en plus petit" className={btn}><Minus size={16} /></button>
      <button type="button" onClick={() => setUserZoom(100)} aria-label={`Zoom ${zoom} %, revenir à 100 %`} title={zoom === 100 ? 'Taille normale, adaptée à ton écran' : 'Revenir à la taille normale'}
        className="num h-8 w-[46px] rounded-[9px] text-center text-[13px] font-semibold text-white transition hover:bg-white/[0.16]">{zoom}{'\u00a0'}%</button>
      <button type="button" onClick={() => setUserZoom(nextZoom(zoom, 1))} disabled={zoom === ZOOM_STEPS[ZOOM_STEPS.length - 1]} aria-label="Agrandir l’affichage" title="Zoom + : tout afficher en plus grand" className={btn}><Plus size={16} /></button>
    </div>
  );
}
