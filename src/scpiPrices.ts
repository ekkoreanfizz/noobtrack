import { useEffect, useState } from 'react';
import type { AppState, Holding } from '@/types';
import { SCPI_LIST, scpiTicker } from '@/scpi';
import bundled from '../scpi.json';

/**
 * What one share of an SCPI is worth when it is sold (« prix de retrait »), read each week on the site of its management company
 * (scripts/scpi-prices.mjs → scpi.json, read on GitHub). That price changes a few times a year at most: there is no live price.
 */
export interface ScpiPrice { name: string; price: number; /** Day it was last read there. */ read: string; source: string }

export function parseScpiPrices(j: unknown): ScpiPrice[] | null {
  const list = (j as { prices?: unknown } | null)?.prices;
  if (!Array.isArray(list)) return null;
  const good = list.filter((p): p is ScpiPrice => typeof p?.name === 'string' && typeof p.price === 'number' && p.price > 0 && /^\d{4}-\d\d-\d\d$/.test(p.read) && typeof p.source === 'string');
  return good.length ? good : null;
}
const DELIVERED = parseScpiPrices(bundled) ?? [];
let kept: ScpiPrice[] = DELIVERED, asked: Promise<ScpiPrice[]> | null = null;
/** Read once per launch; without Internet, the prices delivered with the app. */
export const loadScpiPrices = (): Promise<ScpiPrice[]> => (asked ??= fetch('/api/scpi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  .then((r) => r.json()).then((j: unknown) => { kept = parseScpiPrices(j) ?? kept; return kept; }).catch(() => { asked = null; return kept; }));
export function useScpiPrices(): ScpiPrice[] {
  const [list, setList] = useState(kept);
  useEffect(() => { let live = true; void loadScpiPrices().then((l) => { if (live) setList(l); }); return () => { live = false; }; }, []);
  return list;
}

type Named = Pick<Holding, 'name' | 'ticker' | 'isin'>;
/** The official price of a line: its code first (the name may have been changed), else exactly its name. */
export function officialPrice(h: Named, list: ScpiPrice[]): ScpiPrice | undefined {
  const s = SCPI_LIST.find((x) => scpiTicker(x) === h.ticker || (!!x.isin && (x.isin === h.isin || x.isin === h.ticker))) ?? SCPI_LIST.find((x) => scpiTicker({ name: x.name }) === scpiTicker({ name: h.name }));
  return s && list.find((p) => p.name === s.name);
}

/** The SCPI lines at the official price, except those whose value was typed by hand. A share split in ten would also change the number of shares: a big jump is left to the user. */
export function withScpiPrices(state: AppState, list: ScpiPrice[]): AppState {
  let changed = false;
  const holdings = state.holdings.map((h) => {
    if (h.type !== 'SCPI' || h.ownUnit) return h;
    const p = officialPrice(h, list);
    if (!p || p.price === h.price || (h.price > 0 && Math.abs(p.price / h.price - 1) > 0.25)) return h;
    changed = true;
    return { ...h, price: p.price, manualPrice: p.price };
  });
  return changed ? { ...state, holdings } : state;
}
