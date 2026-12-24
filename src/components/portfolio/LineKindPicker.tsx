import { store } from '@/store';
import { useSyncExternalStore } from 'react';
import { eur0 } from '@/format';
import type { LineKind } from '@/exposureLines';

const KEY = 'noobtrack-secteurs-pays-de';
const OPTIONS: { k: LineKind; label: string; title: string }[] = [
  { k: 'all', label: 'Tout', title: 'Secteurs et pays de toutes tes lignes' },
  { k: 'etf', label: 'ETF et fonds', title: 'Secteurs et pays de tes ETF, fonds et trackers seulement' },
  { k: 'stock', label: 'Actions', title: 'Secteurs et pays de tes actions seulement (hors ETF et fonds)' },
];

// One choice shared by the filter above the lines and the pills above the sectors and countries,
// remembered between visits.
const read = (): LineKind => { try { const v = store.getItem(KEY); return v === 'etf' || v === 'stock' ? v : 'all'; } catch { return 'all'; } };
let current: LineKind = read();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export function useLineKind() {
  const kind = useSyncExternalStore(subscribe, () => current);
  const choose = (k: LineKind) => {
    current = k;
    try { store.setItem(KEY, k); } catch { /* not kept */ }
    listeners.forEach((fn) => fn());
  };
  return [kind, choose] as const;
}

/** Pills above the sectors and countries: which lines they are worked out on (same choice as the filter above the lines). Composition and the rest don't change. */
export default function LineKindPicker({ kind, onChange, amounts }: { kind: LineKind; onChange: (k: LineKind) => void; amounts: Record<LineKind, number> }) {
  return (
    <div role="radiogroup" aria-label="Secteurs et pays de" className="col-span-full flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-[13px] text-ink-muted">Secteurs et pays de :</span>
      {OPTIONS.map((o) => (
        <button key={o.k} role="radio" aria-checked={kind === o.k} onClick={() => onChange(o.k)} title={o.title}
          className={`rounded-full border px-3 py-1 text-[13px] transition ${kind === o.k ? 'border-line-strong bg-bg-hover font-semibold text-ink' : 'border-line bg-bg-card text-ink-muted hover:text-ink'}`}>
          {o.label} <span className="num font-normal text-ink-muted">{eur0(amounts[o.k])}</span>
        </button>
      ))}
    </div>
  );
}
