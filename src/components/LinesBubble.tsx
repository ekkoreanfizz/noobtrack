import { currentUiZoom } from '@/uiZoom';
import { eur0, fr, plural } from '@/format';

/** Where a bubble opens, in the app's units, inside the `relative` box that holds it (and that box's width). */
export interface BubbleSpot { x: number; y: number; width: number }
export function spotIn(box: Element, e: { clientX: number; clientY: number }): BubbleSpot {
  const b = box.getBoundingClientRect(), z = currentUiZoom();
  return { x: (e.clientX - b.left) / z, y: (e.clientY - b.top) / z, width: b.width / z };
}

/**
 * The bubble of a country (map) or a sector (ring): its share and amount on hover, and once pinned by a double-click,
 * the lines invested there. An ETF counts for its share only.
 */
export default function LinesBubble({ label, value, total, lines, note, spot, pinned, onClose, onEnter, onLeave }: {
  label: string; value: number; total: number; lines: { name: string; value: number }[]; /** What a grouped slice holds. */ note?: string;
  spot: BubbleSpot; pinned: boolean; onClose: () => void;
  /** The mouse on the pinned bubble, which then stays open (`usePinClose`). */ onEnter?: () => void; onLeave?: () => void;
}) {
  return (
    <div onMouseEnter={onEnter} onMouseLeave={onLeave} role={pinned ? 'dialog' : undefined} aria-label={pinned ? `Tes lignes : ${label}` : undefined}
      className={`num absolute z-10 min-w-[170px] rounded-lg border border-line bg-bg-card px-3 py-2 text-xs leading-relaxed shadow-lg ${pinned ? 'max-w-[360px]' : 'pointer-events-none max-w-[300px]'}`}
      style={{ left: spot.x + 14, top: spot.y + 14, transform: spot.x > spot.width * 0.55 ? 'translateX(calc(-100% - 28px))' : undefined }}>
      <div className="flex items-start justify-between gap-3">
        <div className="text-[13px] font-medium text-ink">{label}</div>
        {pinned && <button onClick={onClose} aria-label="Fermer" className="-mr-1 rounded px-1 text-ink-muted hover:text-ink">×</button>}
      </div>
      <div className="text-ink">{fr((value / total) * 100, 1)}&nbsp;% · {eur0(value)}</div>
      {note && <div className="text-ink-muted">{note}</div>}
      {pinned ? (
        <ul className="mt-2 max-h-[220px] space-y-0.5 overflow-y-auto overflow-x-hidden border-t border-line pt-2">
          {lines.map((l) => (
            <li key={l.name} className="flex justify-between gap-3"><span className="min-w-0 truncate text-ink" title={l.name}>{l.name}</span><span className="shrink-0 text-ink-muted">{eur0(l.value)}</span></li>
          ))}
        </ul>
      ) : lines.length > 0 && <div className="text-ink-muted">{plural(lines.length, 'ligne')} · double-clic pour le détail</div>}
    </div>
  );
}
