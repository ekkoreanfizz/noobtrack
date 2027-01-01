import type { ReactNode } from 'react';
import type { TitleEngine } from '@/titleChart/engine';
import { ChartIcon } from '@/components/analysis/chart/ChartRail';
import { PENS, penColor } from '@/titleChart/palette';
import { nf, np, pc } from '@/titleChart/text';
import { onLine } from '@/titleChart/zones';

const BLUE = '#1F5FA8', RED = '#D32F2F';

/** « − » and « + » after a word. */
function Steps({ name, labels, onStep }: { name: string; labels: [string, string]; onStep: (k: 1 | -1) => void }) {
  return (
    <span role="group" aria-label={name} className="mx-1 flex items-center text-[12.5px] text-ink-muted">{name}
      {([[-1, '−', labels[0]], [1, '+', labels[1]]] as const).map(([k, sign, label]) => <button key={k} type="button" title={label} aria-label={label} onClick={() => onStep(k)} className="ml-1 grid h-7 w-7 place-items-center rounded-md border border-line text-[15px] font-medium leading-none text-ink hover:bg-bg-hover">{sign}</button>)}
    </span>
  );
}

/** The small bar of what is selected: what it is, its price today, its colour, and the way to remove it. */
export default function ChartBar({ e }: { e: TitleEngine }) {
  const { sel, now, d } = e, zone = e.long ? e.zoneOf(e.zsel) : null, line = e.long ? e.reading.lines.find((l) => l.role === e.zsel)?.line : undefined, gap = (v: number) => pc((v / now - 1) * 100);
  const slanted = !!sel && !('up' in sel) && !sel.h && !sel.ink, channel = slanted && !!sel.off;
  let name = '', text: ReactNode = '', hint = '';
  if (zone) { name = `Zone ${np(zone.lo)} – ${np(zone.hi)}${d.eu}`; hint = 'Glisse la zone ou un de ses bords'; }
  else if (line) { name = `${e.zsel === 'tendance' ? 'Bande de soutien' : 'Bande du haut'} · ${np(onLine(line, e.today))}${d.eu} aujourd’hui`; hint = line.brokenAt ? 'Glisse la bande' : 'Glisse la bande, ou un rond pour l’incliner'; }
  else if (sel && 'up' in sel) { name = 'Alerte'; text = `quand le cours ${sel.v < now ? 'descend' : 'monte'} à ${nf(sel.v)}${d.eu} (${gap(sel.v)}), dans « À regarder aujourd’hui »`; }
  else if (sel && sel.h) { name = 'Droite horizontale'; text = `${nf(sel.v!)}${d.eu} (${gap(sel.v!)})`; }
  else if (sel?.ink) { name = 'Trait au stylo'; text = 'Glisse-le pour le déplacer'; }
  else if (sel) {
    const at = e.rows.length - 1, v = e.valueAt(sel, at), w = sel.off ? e.valueAt(sel, at, sel.off) : null;
    name = w === null ? 'Droite' : 'Canal'; text = w === null ? `${nf(v)}${d.eu} aujourd’hui (${gap(v)})` : `${nf(Math.min(v, w))} – ${nf(Math.max(v, w))}${d.eu} aujourd’hui`;
  } else return null;
  /* A zone or a band: its colour follows the price until one is chosen. */
  const role = e.zsel, side = zone ? e.zones.find((z) => z.id === role) : line ? e.bands.find((l) => l.id === role) : undefined, mine = side?.ink;
  const color = side ? mine ?? (side.color === 's' ? BLUE : RED) : sel && !('up' in sel) ? sel.c ?? PENS[0][0] : null;
  return (
    <div role="group" aria-label="Tracé sélectionné" className="num absolute left-1/2 top-10 z-[4] -translate-x-1/2 whitespace-nowrap rounded-[10px] border border-line bg-bg-card py-1 pl-3 pr-1.5 text-[13px] text-ink shadow-lg">
      <div className="flex items-center gap-1">
      <b className="font-medium">{name}</b><span className="mx-1.5 text-[12.5px] text-ink-muted">{text}</span>
      {color && PENS.map(([c, label]) => (
        <button key={c} type="button" title={label} aria-label={label} aria-pressed={color === c} onClick={() => (side ? e.paintZone(c) : e.paint(c))} className="grid h-7 w-7 place-items-center rounded-md hover:bg-bg-hover">
          <i className="h-[15px] w-[15px] rounded-full" style={{ background: penColor(c, e.c), boxShadow: color === c ? `0 0 0 2px rgb(var(--bg-card)), 0 0 0 4px ${penColor(c, e.c)}` : undefined }} />
        </button>
      ))}
      {mine && <button type="button" title="Couleur automatique : bleu sous le cours, rouge au-dessus" onClick={() => e.paintZone(null)} className="h-7 rounded-md px-2 text-[12.5px] font-medium text-ink hover:bg-bg-hover">Auto</button>}
      {!(sel && 'up' in sel) && <Steps name={channel ? 'Trait' : 'Épaisseur'} labels={['Plus fin', 'Plus épais']} onStep={(k) => e.thicken(k)} />}
      <button type="button" title="Touche Suppr" onClick={() => e.remove()} className="flex h-7 items-center gap-1 rounded-md px-2 font-medium text-accent-red hover:bg-bg-hover"><ChartIcon name="corbeille" />Supprimer</button>
      </div>
      {hint && <div className="text-[12.5px] text-ink-muted">{hint}</div>}
      {slanted && (
        <div className="flex min-h-7 items-center justify-between gap-3 text-[12.5px] text-ink-muted">
          <span>{channel ? 'Glisse un rond pour l’incliner, un carré pour l’élargir' : 'Glisse un rond pour l’incliner, la ligne pour la déplacer'}</span>
          {channel && <Steps name="Largeur du canal" labels={['Canal plus étroit', 'Canal plus large']} onStep={(k) => e.widen(k)} />}
        </div>
      )}
    </div>
  );
}
