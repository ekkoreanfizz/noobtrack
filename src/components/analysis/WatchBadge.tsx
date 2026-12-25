import { useEffect, useState } from 'react';
import { fetchCandles } from '@/priceStats';
import { watchSignals } from '@/chartPatterns';
import { badgeOf } from '@/watchBadge';
import { isoOf } from '@/agenda';

/** A label next to a title only when something happens, with its reason written on it (« Résultats jeudi »); every sign is in the tooltip. */
export default function WatchBadge({ signals, results }: { signals: string[] | undefined; /** Day of its next results. */ results?: string }) {
  const text = badgeOf(signals ?? [], results, isoOf(new Date()));
  if (!text) return null;
  return (
    <span title={`${[...(results ? [`résultats le ${results.split('-').reverse().join('/')}`] : []), ...(signals ?? [])].join(' ; ')}. Repéré par des règles fixes, ni avis ni conseil.`}
      className="ml-2 whitespace-nowrap rounded-full bg-warn-bg px-2 py-0.5 align-middle text-[11px] font-semibold text-accent-amber">{text}</span>
  );
}

/** Signals of these Yahoo symbols (5 years of daily closes, kept 30 minutes by fetchCandles). */
export function useSignals(symbols: string[]): Record<string, string[]> {
  const [out, setOut] = useState<Record<string, string[]>>({});
  const sig = [...new Set(symbols)].sort().join(',');
  useEffect(() => {
    if (!sig) return;
    let live = true;
    fetchCandles(sig.split(',')).then((r) => {
      if (!live) return;
      const m: Record<string, string[]> = {};
      for (const [t, x] of Object.entries(r)) if ('points' in x) m[t] = watchSignals(x.points);
      setOut(m);
    }).catch(() => {});
    return () => { live = false; };
  }, [sig]);
  return out;
}
