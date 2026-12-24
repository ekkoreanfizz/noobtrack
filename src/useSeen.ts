import { store } from '@/store';
import { useEffect, useState } from 'react';

/** Articles and videos already opened (their link): their « nouveau » label goes away. Kept on this computer. */
const KEY = 'noobtrack-vus';
const MAX = 200;
const listeners = new Set<() => void>();

function read(): string[] {
  try { const v = JSON.parse(store.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; }
}

export function markSeen(link: string) {
  const list = read();
  if (list.includes(link)) return;
  try { store.setItem(KEY, JSON.stringify([link, ...list].slice(0, MAX))); } catch { /* not kept */ }
  listeners.forEach((fn) => fn());
}

/** Whether a link was opened, and updates when one is (in any card). */
export function useSeen(): (link: string) => boolean {
  const [seen, setSeen] = useState(() => new Set(read()));
  useEffect(() => {
    const fn = () => setSeen(new Set(read()));
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  }, []);
  return (link: string) => seen.has(link);
}
