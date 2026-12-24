/** A small « ? » next to a notion: its precise definition and how to read it, in the hover bubble. */
export default function Help({ text }: { text: string }) {
  return (
    <span role="img" aria-label={text} title={text}
      className="ml-1 inline-grid h-[15px] w-[15px] cursor-help place-items-center rounded-full border border-line-strong/70 align-[1px] text-[10px] font-semibold leading-none text-ink-muted hover:bg-bg-hover hover:text-ink">?</span>
  );
}

/** The colours of the verdicts, the same everywhere. */
export function VerdictLegend({ className = '', info = false }: { className?: string; /** Some boxes only inform (price, sector): their colour is explained too. */ info?: boolean }) {
  const items = [['bg-gain', 'plutôt favorable'], ['bg-accent-amber', 'mitigé'], ['bg-accent-red', 'fragile'], ...(info ? [['bg-brand', 'simple information']] : []), ['bg-line-strong', 'pas d’information']];
  return (
    <p className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-ink-faint ${className}`}>
      {items.map(([c, l]) => <span key={l} className="inline-flex items-center gap-1"><i className={`h-2 w-2 rounded-full ${c}`} />{l}</span>)}
      <span>· règles fixes, ni avis ni conseil</span>
    </p>
  );
}
