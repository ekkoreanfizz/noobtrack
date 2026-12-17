import { useEffect, useState } from 'react';
import { fetchCandles } from '@/priceStats';
import { watchSignals } from '@/chartPatterns';

/** « à surveiller » next to a title when something happens (near a long-term level, 50/200 crossing, RSI 10 days out of 30–70). */
export default function WatchBadge({ signals }: { signals: string[] | undefined }) {
  if (!signals?.length) return null;
  return (
    <span title={`À surveiller : ${signals.join(' ; ')}. Repéré par des règles fixes, ni avis ni conseil.`}
      className="ml-2 whitespace-nowrap rounded-full bg-warn-bg px-2 py-0.5 align-middle text-[11px] font-semibold text-accent-amber">à surveiller</span>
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
