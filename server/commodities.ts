import { fetchChartQuote } from './stockQuotes';
import { contractOf } from './futuresContract';

/**
 * Commodities of the day (Yahoo Finance futures, list checked on finance.yahoo.com/markets/commodities).
 *   POST /api/matieres { week? } → { items: [{ id, group, label, symbol, price, changePercent, marketTime, contract? }] }
 *   (`week`: also the contract being quoted, to follow the same one since Monday)
 * Prices are given as Yahoo quotes them (dollars or US cents, per barrel, ounce, pound, bushel…).
 */
export const COMMODITIES: { id: string; group: 'energie' | 'metaux' | 'agricole'; label: string; symbol: string; /** How Yahoo quotes the contract. */ unit: string }[] = [
  { id: 'brent', group: 'energie', label: 'Pétrole Brent', symbol: 'BZ=F', unit: 'dollars par baril' },
  { id: 'wti', group: 'energie', label: 'Pétrole WTI', symbol: 'CL=F', unit: 'dollars par baril' },
  { id: 'gaz', group: 'energie', label: 'Gaz naturel (US)', symbol: 'NG=F', unit: 'dollars par million de BTU' },
  { id: 'fioul', group: 'energie', label: 'Fioul', symbol: 'HO=F', unit: 'dollars par gallon' },
  { id: 'essence', group: 'energie', label: 'Essence', symbol: 'RB=F', unit: 'dollars par gallon' },
  { id: 'or', group: 'metaux', label: 'Or', symbol: 'GC=F', unit: 'dollars par once' },
  { id: 'argent', group: 'metaux', label: 'Argent', symbol: 'SI=F', unit: 'dollars par once' },
  { id: 'cuivre', group: 'metaux', label: 'Cuivre', symbol: 'HG=F', unit: 'dollars par livre (453 g)' },
  { id: 'platine', group: 'metaux', label: 'Platine', symbol: 'PL=F', unit: 'dollars par once' },
  { id: 'palladium', group: 'metaux', label: 'Palladium', symbol: 'PA=F', unit: 'dollars par once' },
  { id: 'ble', group: 'agricole', label: 'Blé', symbol: 'KE=F', unit: 'cents de dollar par boisseau' },
  { id: 'mais', group: 'agricole', label: 'Maïs', symbol: 'ZC=F', unit: 'cents de dollar par boisseau' },
  { id: 'soja', group: 'agricole', label: 'Soja', symbol: 'ZS=F', unit: 'cents de dollar par boisseau' },
  { id: 'huile', group: 'agricole', label: 'Huile de soja', symbol: 'ZL=F', unit: 'cents de dollar par livre (453 g)' },
  { id: 'cafe', group: 'agricole', label: 'Café', symbol: 'KC=F', unit: 'cents de dollar par livre (453 g)' },
  { id: 'cacao', group: 'agricole', label: 'Cacao', symbol: 'CC=F', unit: 'dollars par tonne' },
  { id: 'sucre', group: 'agricole', label: 'Sucre', symbol: 'SB=F', unit: 'cents de dollar par livre (453 g)' },
  { id: 'coton', group: 'agricole', label: 'Coton', symbol: 'CT=F', unit: 'cents de dollar par livre (453 g)' },
  { id: 'riz', group: 'agricole', label: 'Riz', symbol: 'ZR=F', unit: 'dollars par quintal américain (45 kg)' },
  { id: 'avoine', group: 'agricole', label: 'Avoine', symbol: 'ZO=F', unit: 'cents de dollar par boisseau' },
  { id: 'orange', group: 'agricole', label: 'Jus d’orange', symbol: 'OJ=F', unit: 'cents de dollar par livre (453 g)' },
];

export async function handleCommodities(body?: unknown): Promise<{ status: number; json: unknown }> {
  const week = (body as { week?: unknown } | null)?.week === true;
  const items = await Promise.all(COMMODITIES.map(async (c) => {
    const q = await fetchChartQuote(c.symbol, c.symbol);
    return { ...c, price: q.nativePrice ?? q.price, changePercent: q.changePercent, marketTime: q.marketTime ?? null, ...(week ? { contract: await contractOf(c.symbol, q.nativePrice ?? null, q.changePercent) } : {}) };
  }));
  return { status: 200, json: { items } };
}
