import { useState, type ReactNode } from 'react';
import { Check, SlidersHorizontal } from 'lucide-react';
import { MARKET_INDICES, ZONES } from '@/marketIndices';
import { chooseIndices, useChosenIndices } from '@/useChosenIndices';

export const INDEX_HINT = 'Clique sur un indice pour ouvrir son graphique';
export const INDEX_TILE = 'min-w-0 rounded-r-lg border-l-[3px] px-2 py-1.5 text-left hover:bg-white/10';

/** The indices of the band, by zone, and « Choisir » to pick them. `tile` draws one, or gives null when it was not read. */
export default function BandIndices({ title, hint, empty, tile }: { title: string; hint?: string; empty?: string; tile: (id: string) => ReactNode }) {
  const chosen = useChosenIndices();
  const [open, setOpen] = useState(false);
  const groups = ZONES.map((z) => ({ ...z, tiles: MARKET_INDICES.filter((i) => i.zone === z.id && chosen.includes(i.id)).map((i) => ({ id: i.id, node: tile(i.id) })).filter((t) => t.node) })).filter((g) => g.tiles.length);
  // The last one stays: an empty band would say nothing.
  const toggle = (id: string) => { if (!chosen.includes(id)) chooseIndices([...chosen, id]); else if (chosen.length > 1) chooseIndices(chosen.filter((x) => x !== id)); };
  return (
    <div className="mt-6 border-t border-white/15 pt-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-[#e9dccd]">
        <span className="mr-auto">{title}</span>
        {hint && groups.length > 0 && !open && <span className="text-xs text-[#e0cfbd]">{hint}</span>}
        <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} title="Choisir les indices affichés"
          className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[12.5px] font-medium text-white hover:bg-white/20">
          <SlidersHorizontal size={13} aria-hidden="true" /> {open ? 'Terminé' : `Choisir (${chosen.length})`}
        </button>
      </div>
      {open && (
        <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 rounded-xl border border-white/20 bg-black/15 p-4 md:grid-cols-4">
          {ZONES.map((z) => (
            <div key={z.id} role="group" aria-label={z.label}>
              <p className="mb-1 text-[12px] font-medium text-[#e0cfbd]">{z.label}</p>
              {MARKET_INDICES.filter((i) => i.zone === z.id).map((i) => {
                const on = chosen.includes(i.id);
                return (
                  <button key={i.id} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(i.id)} className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[13px] text-white hover:bg-white/10">
                    <span className={`grid h-4 w-4 shrink-0 place-items-center rounded border-[1.5px] ${on ? 'border-white bg-white text-[rgb(var(--band-1))]' : 'border-white/50'}`}>{on && <Check size={11} strokeWidth={3} />}</span>
                    {i.label}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
      {!groups.length ? empty && <p className="mt-3 text-[13px] text-[#e9dccd]">{empty}</p> : (
        <div className="num mt-3 flex flex-wrap gap-2">
          {groups.map((g) => (
            // Each zone's width follows the number of its indices: no hole when one has more than the others.
            <div key={g.id} className="min-w-0 rounded-xl border border-white/15 bg-white/[0.07] px-2 pb-2 pt-3" style={{ flex: `${Math.min(g.tiles.length, 4)} 1 ${Math.min(g.tiles.length, 4) * 118}px` }}>
              <div className="mb-2 px-2 text-[12px] font-medium text-[#e0cfbd]">{g.label}</div>
              <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(104px,1fr))]">{g.tiles.map((t) => <div key={t.id} className="grid min-w-0">{t.node}</div>)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
