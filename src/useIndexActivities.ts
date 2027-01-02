import { useEffect, useReducer, useRef } from 'react';
import { useLocalStorage } from '@/useLocalStorage';
import type { IndexActivities } from '@/fundActivities';

const DAYS = 7;
/** The activities of the indices followed by the funds, read again after a week. An index that can't be read keeps its last figures, and is asked again at the next start. */
export function useIndexActivities(ids: string[], on: boolean): { indices: Record<string, IndexActivities>; reading: boolean; missing: boolean } {
  const [indices, setIndices] = useLocalStorage<Record<string, IndexActivities>>('noobtrack-activites-indices', {});
  const tried = useRef(new Set<string>()), failed = useRef(new Set<string>());
  const old = (id: string) => !indices[id] || Date.now() - new Date(indices[id].fetchedAt).getTime() > DAYS * 86400000;
  const key = [...new Set(ids)].filter(old).sort().join(',');
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!on) return;
    for (const id of key.split(',').filter((i) => i && !tried.current.has(i))) {
      tried.current.add(id);
      fetch('/api/indice-activites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (!d?.sectors) throw new Error('illisible'); setIndices((p) => ({ ...p, [id]: { asOf: d.asOf, sectors: d.sectors, fetchedAt: new Date().toISOString().slice(0, 10) } })); })
        .catch(() => { failed.current.add(id); redraw(); });
    }
  }, [key, on, setIndices, redraw]);
  return { indices, missing: on && ids.some((id) => !indices[id]), reading: on && ids.some((id) => !indices[id] && !failed.current.has(id)) };
}
