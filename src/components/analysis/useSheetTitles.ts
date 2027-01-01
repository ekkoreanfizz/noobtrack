import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AppState } from '@/types';
import { lineDividends, plainLine, watchDividendHistory, type DivResults, type LineDividend } from '@/dividendStats';
import { computePositions } from '@/positions';
import { isContractKind } from '@/contracts';
import { cleanName } from '@/recap';
import { useDaily } from '@/useDaily';
import { fetchPricesBatch, type PriceQuote } from '@/services/priceService';
import { asLine, savePeers, savedWatch } from '@/watchlist';
import type { SheetList } from '@/components/analysis/SheetNav';
import type { PeerStore } from '@/components/analysis/usePeers';
import { eur } from '@/format';

/** What a sheet shows of a title, whatever page it was opened from. */
export interface SheetOf { line: LineDividend; dividend: LineDividend | null; accountName: string; actions?: ReactNode; subtitle?: string; peerStore?: PeerStore; isin?: string }
export interface TitleGroup { id: 'mine' | 'watch'; label: string; items: SheetList['items'] }

/**
 * The titles beside every sheet, held and followed, and the one shown: the title the page asked for (`base`), then the one clicked in the list.
 * A title of the page's own list goes back to the page, which knows more of it (Acheter, Vendre).
 */
export function useSheetTitles(state: AppState, base: SheetOf, list: SheetList | undefined, open: boolean) {
  const [asked, setAsked] = useState<string | null>(null), [failed, setFailed] = useState(false);
  const [quotes, setQuotes] = useState<Map<string, PriceQuote>>(new Map());
  const [results, setResults] = useState<DivResults | null>(null);
  const daily = useDaily(state), baseKey = base.line.key;
  const lines = useMemo(() => {
    const listed = new Set(state.brokerEnvelopes.filter((e) => !isContractKind(e.kind)).map((e) => e.id));
    return computePositions(state).filter((p) => p.qty > 0 && listed.has(p.envelopeId)).map((p) => plainLine(state, p)).sort((a, b) => b.value - a.value);
  }, [state]);
  // Read again when the title changes: « Suivre » may have added one.
  const watch = useMemo(() => savedWatch(), [baseKey, asked, open]); // eslint-disable-line react-hooks/exhaustive-deps
  const sig = watch.map((w) => w.symbol).join(',');
  useEffect(() => {
    if (!open || !sig) return;
    let live = true;
    fetchPricesBatch(sig.split(',').map((ticker) => ({ ticker, exact: true }))).then((m) => { if (live) setQuotes(m); }, () => {});
    return () => { live = false; };
  }, [open, sig]);
  useEffect(() => { setAsked(null); setFailed(false); }, [baseKey]);

  const mineAsked = !!asked && !asked.startsWith('watch|');
  useEffect(() => (mineAsked ? watchDividendHistory(state, { got: setResults, failed: () => {} }) : undefined), [mineAsked]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups: TitleGroup[] = [
    { id: 'mine', label: 'Mes titres', items: lines.map((l) => ({ id: l.key, name: cleanName(l.name), day: daily?.get(l.key)?.pct })) },
    { id: 'watch', label: 'Watchlist', items: watch.map((w) => ({ id: `watch|${w.symbol}`, name: w.name, day: quotes.get(w.symbol.toUpperCase())?.changePercent })) },
  ];
  const own = (key: string) => list?.items.find((t) => t.id === key || `${base.line.envelopeId}|${t.id}` === key)?.id;
  const pick = (key: string) => {
    setFailed(false);
    if (key === baseKey) return setAsked(null);
    const known = own(key);
    if (known !== undefined) { setAsked(null); return list!.go(known); }
    if (!key.startsWith('watch|')) return setAsked(key);
    const symbol = key.slice(6), price = quotes.get(symbol.toUpperCase())?.price;
    if (price) return setAsked(key);
    fetchPricesBatch([{ ticker: symbol, exact: true }]).then((m) => { if (!m.get(symbol.toUpperCase())?.price) throw new Error('price'); setQuotes((q) => new Map([...q, ...m])); setAsked(key); }).catch(() => setFailed(true));
  };

  let shown = base;
  if (asked) {
    const line = lines.find((l) => l.key === asked), w = watch.find((x) => `watch|${x.symbol}` === asked), price = w && quotes.get(w.symbol.toUpperCase())?.price;
    if (line) {
      const dividend = (results && lineDividends(state, results).find((l) => l.key === asked)) || null;
      shown = { line: dividend ?? line, dividend, accountName: state.brokerEnvelopes.find((e) => e.id === line.envelopeId)?.name ?? '' };
    } else if (w && price) {
      shown = {
        line: asLine(w, price), dividend: null, accountName: 'Watchlist', isin: w.isin, subtitle: `Suivi depuis le ${w.added.split('-').reverse().join('/')} · cours ${eur(price)}`,
        peerStore: { peers: w.peers ?? [], auto: w.peersAuto, save: (next) => savePeers(w.symbol, next) },
      };
    }
  }
  const at = shown.line.key, inGroup = groups.find((g) => g.items.some((t) => t.id === at));
  /* ‹ and › walk the page's own list; once a title is taken from the panel, the list it is in. */
  const nav: SheetList | undefined = shown === base ? list : inGroup && { items: inGroup.items, at, go: pick };
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  return { shown, groups, at, pick, nav, failed, any: total > (inGroup ? 1 : 0) };
}
