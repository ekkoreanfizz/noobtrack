import { useEffect, useRef } from 'react';
import { useLocalStorage } from '@/useLocalStorage';

/** The industry of each share (Yahoo's name), read once then kept: it hardly ever changes. A share without one is asked again at the next start. */
export function useIndustries(tickers: string[], on: boolean): { industries: Record<string, string>; missing: string[] } {
  const [industries, setIndustries] = useLocalStorage<Record<string, string>>('noobtrack-activites', {});
  const tried = useRef(new Set<string>());
  const missing = tickers.filter((t) => t && !industries[t]), key = [...new Set(missing)].sort().join(',');
  useEffect(() => {
    const todo = key.split(',').filter((t) => t && !tried.current.has(t));
    if (!on || !todo.length) return;
    todo.forEach((t) => tried.current.add(t));
    fetch('/api/activites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tickers: todo }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.industries && Object.keys(d.industries).length) setIndustries((p) => ({ ...p, ...d.industries })); })
      .catch(() => { /* offline: asked again at the next start */ });
  }, [key, on, setIndustries]);
  return { industries, missing };
}
