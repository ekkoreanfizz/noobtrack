/** A row of buttons, one chosen at a time. */
export function Seg<T extends string>({ items, value, onPick, label, titles, disabled }: { items: { id: T; label: string }[]; value: T; onPick: (id: T) => void; label: string; titles?: (id: T) => string; disabled?: (id: T) => boolean }) {
  return (
    <div role="group" aria-label={label} className="flex gap-0.5 rounded-[9px] bg-bg-hover p-[3px]">
      {items.map((x) => <button key={x.id} type="button" aria-pressed={x.id === value} title={titles?.(x.id)} disabled={disabled?.(x.id)} onClick={() => onPick(x.id)}
        className={`flex-1 whitespace-nowrap rounded-[7px] px-3 py-1 text-[13px] disabled:opacity-40 ${x.id === value ? 'bg-brand font-semibold text-on-brand' : 'text-ink-muted hover:text-ink'}`}>{x.label}</button>)}
    </div>
  );
}
