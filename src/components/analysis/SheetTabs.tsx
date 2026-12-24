export type SheetTab = 'dividende' | 'risque' | 'entreprise' | 'prix';

/** The tabs of a line's sheet in « Analyse des titres ». */
export default function SheetTabs({ tab, onTab, noDividend = false }: { tab: SheetTab; onTab: (t: SheetTab) => void; noDividend?: boolean }) {
  const b = (t: SheetTab, label: string, title: string) => (
    <button type="button" role="tab" onClick={() => onTab(t)} title={title} aria-selected={tab === t}
      className={`rounded-lg px-3 py-1.5 text-[13px] ${tab === t ? 'bg-brand font-semibold text-on-brand' : 'text-ink-muted hover:bg-bg-hover hover:text-ink'}`}>{label}</button>
  );
  return (
    <div className="-mt-1 mb-3 flex gap-1" role="tablist">
      {b('risque', 'Cours et risque', 'Où en est le cours, combien il bouge, sa lecture technique et ses concurrents')}
      {b('entreprise', 'Entreprise', 'Ce que disent les comptes officiels : prix (PER), dette, solidité, points forts et faibles')}
      {b('prix', 'Chère ou pas ?', 'Le cours d’aujourd’hui face à son prix habituel sur 10 ans, et les zones de prix à surveiller')}
      {!noDividend && b('dividende', 'Dividende', 'Ce dividende est-il intéressant ?')}
    </div>
  );
}
