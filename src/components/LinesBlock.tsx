import { eur0 } from '@/format';

/** Under a sector or country: the lines invested there (opened by a click on its row). */
export default function LinesBlock({ label, lines, note, onClose }: {
  label: string; lines: { name: string; value: number }[]; note?: string; onClose: () => void;
}) {
  return (
    <div className="num mb-1 ml-1 border-l border-line py-1 pl-4 pr-1.5 text-[12px]">
      <div className="mb-0.5 flex items-center justify-between gap-2 text-ink-muted">
        <span className="min-w-0 truncate">Tes lignes dans « {label} »</span>
        <button onClick={onClose} aria-label="Fermer" title="Fermer" className="rounded px-1 hover:text-ink">×</button>
      </div>
      {note && <p className="mb-1 text-ink-faint">{note}</p>}
      <ul data-lines={label} className="max-h-[180px] space-y-0.5 overflow-y-auto overflow-x-hidden">
        {lines.map((l) => (
          <li key={l.name} className="flex justify-between gap-3"><span className="min-w-0 truncate text-ink" title={l.name}>{l.name}</span><span className="shrink-0 text-ink-muted">{eur0(l.value)}</span></li>
        ))}
      </ul>
    </div>
  );
}

/** Row props that open the lines: a click (a double-click too, it doesn't close them again) or Enter. */
export function linesRowProps(label: string, open: boolean, toggle: () => void) {
  return {
    role: 'button', tabIndex: 0, 'aria-expanded': open,
    title: open ? 'Cliquer pour refermer' : `${label} : cliquer pour voir tes lignes dedans`,
    onClick: (e: React.MouseEvent) => { if (e.detail <= 1) toggle(); },
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } },
  };
}
