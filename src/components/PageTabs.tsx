/** Tabs at the top of a page, same look as those of « Ressources ». */
export default function PageTabs<T extends string>({ label, tabs, value, onChange }: { label: string; tabs: { id: T; label: string; /** How many things the tab holds. */ count?: number }[]; value: T; onChange: (id: T) => void }) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap border-b-[1.5px] border-line">
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={t.id === value} onClick={() => onChange(t.id)}
          className={`-mb-[1.5px] border-b-[3px] px-4 pb-3 pt-1 text-[14.5px] ${t.id === value ? 'border-brand font-semibold text-ink' : 'border-transparent font-medium text-ink-muted hover:border-line-strong/60'}`}>{t.label}{!!t.count && <span className="num ml-1.5 font-normal text-ink-muted">{t.count}</span>}</button>
      ))}
    </div>
  );
}
