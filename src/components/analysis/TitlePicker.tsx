import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import type { TitleGroup } from '@/components/analysis/useSheetTitles';
import { Day } from '@/components/analysis/TitleColumn';

/** The name of the sheet opens both lists, side by side: nothing beside the chart. */
export default function TitlePicker({ name, groups, at, pick, failed }: { name: string; groups: TitleGroup[]; at: string; pick: (id: string) => void; failed: boolean }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), box = useRef<HTMLDivElement>(null);
  const close = () => { setOpen(false); setQ(''); };
  useEffect(() => {
    if (!open) return;
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) close(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  const has = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase());
  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))} title="Changer de titre"
        className={`flex items-center gap-2 rounded-lg border border-white/25 px-3 py-0.5 text-[15px] font-semibold text-white hover:bg-white/20 ${open ? 'bg-white/20' : 'bg-white/10'}`}>{name}<ChevronDown className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} /></button>
      {failed && <span role="alert" className="ml-3 text-[13px]">Cours non lu, réessaie plus tard.</span>}
      {open && (
        <div className="absolute left-0 top-[calc(100%+8px)] z-30 w-[640px] rounded-2xl border-[1.5px] border-line bg-bg-card p-4 text-ink shadow-[0_16px_40px_rgb(43_33_24/0.3)]">
          <div className="relative mb-4"><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} aria-label="Trouver dans tes listes" placeholder="Trouver dans tes listes" className="input-base w-full pl-9"
              onKeyDown={(e) => { const first = groups.flatMap((g) => g.items).find((t) => has(t.name)); if (e.key === 'Enter' && q.trim() && first) { pick(first.id); close(); } }} /></div>
          <div className="grid max-h-[calc(70vh/var(--ui-zoom,1))] grid-cols-2 items-start gap-4 overflow-y-auto">
            {groups.map((g) => (
              <section key={g.id} aria-label={g.label}>
                <h3 className="px-3 pb-1 text-[15px] font-semibold">{g.label} <span className="num text-[13px] font-normal text-ink-muted">{g.items.length}</span></h3>
                {g.items.filter((t) => has(t.name)).map((t) => (
                  <button key={t.id} type="button" title={t.name} aria-current={t.id === at || undefined} onClick={() => { pick(t.id); close(); }}
                    className={`num flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13.5px] ${t.id === at ? 'bg-brand font-medium text-on-brand' : 'hover:bg-bg-hover'}`}>
                    <span className="truncate">{t.name}</span><Day v={t.day} on={t.id === at} />
                  </button>
                ))}
                {!g.items.some((t) => has(t.name)) && <p className="px-3 py-2 text-[13px] text-ink-muted">Aucun titre.</p>}
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
