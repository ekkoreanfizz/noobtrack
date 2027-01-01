import { useEffect, useState } from 'react';
import type { AppState } from '@/types';
import type { LineDividend } from '@/dividendStats';
import { tradeOf } from '@/trades';

export interface Peer { ticker: string; name: string; suggested?: boolean }
/** Where the peers of a title are kept when it is not a line (the watchlist keeps them with the followed title). */
export interface PeerStore { peers: Peer[]; auto?: boolean | 2 | 3; save: (next: Peer[]) => void }
export interface PeerList { peers: Peer[]; suggesting: boolean; save: (next: Peer[]) => void }

/**
 * The competitors of a title: those the user chose, else the large companies of its trade (`trades.ts`), else Yahoo's suggestions.
 * Proposed once per title (`peersAuto`: 3 since the list by trade), so that one taken away does not come back.
 */
export function usePeers({ line, symbol, state, set, store }: { line: LineDividend; symbol: string; state: AppState; set: (fn: (p: AppState) => AppState) => void; store?: PeerStore }): PeerList {
  const holding = state.holdings.find((h) => h.ticker === line.ticker && h.envelopeId === line.envelopeId);
  /* Kept here too while the sheet is open: a title neither held nor followed has no other place, and the watchlist is read again only when it opens. */
  const [loose, setLoose] = useState<{ of: string; peers: Peer[] } | null>(null), here = loose?.of === symbol ? loose.peers : null;
  const [suggesting, setSuggesting] = useState(false);
  const peers = (holding && !store ? holding.peers : here ?? store?.peers) ?? [];
  const known = holding && !store ? holding.peersAuto : here ? 3 : store?.auto;
  const save = (next: Peer[]) => {
    if (store || !holding) { setLoose({ of: symbol, peers: next }); store?.save(next); return; }
    set((p) => ({ ...p, holdings: p.holdings.map((h) => (h.ticker === line.ticker && h.envelopeId === line.envelopeId ? { ...h, peers: next, peersAuto: 3 } : h)) }));
  };
  const trade = tradeOf(symbol), chosen = peers.some((p) => !p.suggested);
  /* Proposed before the list by trade: changed for it once, unless the user has made a list of their own. Without a trade, the former rule. */
  const done = known === 3 || (trade.length ? chosen : known === 2 || (!!known && !peers.some((p) => p.suggested)) || (!known && peers.length > 0));

  useEffect(() => {
    if (done) return;
    const add = (found: Peer[]) => { const kept = peers.filter((p) => !p.suggested); save([...kept, ...found.filter((p) => !kept.some((k) => k.ticker === p.ticker)).map((p) => ({ ...p, suggested: true }))].slice(0, 6)); };
    if (trade.length) { add(trade); return; }
    let live = true;
    setSuggesting(true);
    fetch('/api/concurrents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ symbol }) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: { peers?: Peer[] }) => { if (live) add((j.peers ?? []).map(({ ticker, name }) => ({ ticker, name }))); })
      .catch(() => { /* tried again next time the sheet opens */ })
      .finally(() => live && setSuggesting(false));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, done]);
  return { peers, suggesting, save };
}
