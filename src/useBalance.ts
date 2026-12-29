import { useEffect, useState } from 'react';
import { nextTry } from '@/again';
import { said } from '@/said';
import type { BalanceAnswer } from '../server/balance';

/** The last accounts published by a company, asked each time its sheet opens: none is kept here, so that none is out of date (the server keeps them 3 h). */
export function useBalance(symbol: string, isin: string | undefined): { data: BalanceAnswer | null; error: string | null; reload: () => void } {
  const [state, setState] = useState<{ data: BalanceAnswer | null; error: string | null }>({ data: null, error: null }), [force, setForce] = useState(0);
  useEffect(() => {
    let live = true, timer: ReturnType<typeof setTimeout> | undefined;
    setState({ data: null, error: null });
    const ask = (n: number): void => void fetch('/api/bilan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ symbol, isin }) })
      .then(async (r) => { const j = await r.json() as BalanceAnswer; if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`); return j; })
      .then((data) => { if (live) setState({ data, error: null }); })
      .catch((e: unknown) => {
        if (!live) return;
        setState({ data: null, error: said(e) });
        const wait = nextTry(n);
        if (wait) timer = setTimeout(() => ask(n + 1), wait);
      });
    ask(0);
    return () => { live = false; clearTimeout(timer); };
  }, [symbol, isin, force]);
  return { ...state, reload: () => setForce((f) => f + 1) };
}
