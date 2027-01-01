import { useState } from 'react';
import type { AppState } from '@/types';
import { asLine, type WatchItem } from '@/watchlist';
import type { PickedSecurity } from '@/components/TickerSearch';
import LineSheetModal from '@/components/analysis/LineSheetModal';
import { fetchPricesBatch } from '@/services/priceService';
import { eur } from '@/format';

export type Picked = Pick<PickedSecurity, 'symbol' | 'name' | 'isin' | 'type'>;

/** Opens the full sheet of a title that is not held: its price is read first; « Suivre » adds it to the watchlist. */
export function useTitleSheet({ state, set, watch, setWatch }: {
  state: AppState; set: (fn: (p: AppState) => AppState) => void; watch: WatchItem[]; setWatch: (v: WatchItem[] | ((p: WatchItem[]) => WatchItem[])) => void;
}) {
  const [open, setOpen] = useState<{ s: Picked; price: number; n: number } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  /** True once its sheet is there. */
  const pick = async (s: Picked): Promise<boolean> => {
    setStatus(`Lecture du cours de ${s.name}…`);
    try {
      const q = (await fetchPricesBatch([{ ticker: s.symbol, exact: true }])).get(s.symbol.toUpperCase());
      if (!q?.price) { setStatus(`Le cours de ${s.name} n’a pas pu être lu sur Yahoo Finance (connexion). Réessaie plus tard.`); return false; }
      const price = q.price;
      setStatus(null); setOpen((o) => ({ s, price, n: (o?.n ?? 0) + 1 }));
      return true;
    } catch { setStatus(`Le cours de ${s.name} n’a pas pu être lu (connexion). Réessaie plus tard.`); return false; }
  };
  const followed = open ? watch.some((w) => w.symbol === open.s.symbol) : false;
  const follow = () => open && !followed && setWatch((w) => [...w, { symbol: open.s.symbol, name: open.s.name, ...(open.s.isin ? { isin: open.s.isin } : {}), ...(open.s.type ? { type: open.s.type } : {}), added: new Date().toISOString().slice(0, 10) }]);
  const sheet = open && (
    <LineSheetModal key={open.n} line={asLine({ symbol: open.s.symbol, name: open.s.name, type: open.s.type, added: '' }, open.price)} dividend={null} state={state} set={set} accountName="Analyse" isin={open.s.isin}
      subtitle={`${open.s.symbol}${open.s.type ? ` · ${open.s.type}` : ''} · cours ${eur(open.price)}`}
      actions={<button type="button" onClick={follow} disabled={followed} className={followed ? 'rounded-full border border-white/40 px-4 py-1.5 text-[13px] text-white/80' : 'btn bg-[#FBF8F1] py-1.5 text-[13px] font-medium text-[#4A3021] hover:bg-white'}>{followed ? '✓ Dans ta watchlist' : '+ Suivre ce titre'}</button>}
      onClose={() => setOpen(null)} />
  );
  return { pick, status, sheet, close: () => { setOpen(null); setStatus(null); } };
}
