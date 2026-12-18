import { fetchChartQuote } from './stockQuotes';

/**
 * Commodities and rates of the day (Yahoo Finance futures, list checked on finance.yahoo.com/markets/commodities).
 *   POST /api/matieres → { items: [{ id, group, label, symbol, price, changePercent, marketTime }] }
 * Prices are given as Yahoo quotes them (dollars or US cents, per barrel, ounce, pound, bushel…).
 */
export const COMMODITIES: { id: string; group: 'energie' | 'metaux' | 'agricole' | 'taux'; label: string; symbol: string }[] = [
  { id: 'brent', group: 'energie', label: 'Pétrole Brent', symbol: 'BZ=F' },
  { id: 'wti', group: 'energie', label: 'Pétrole WTI', symbol: 'CL=F' },
  { id: 'gaz', group: 'energie', label: 'Gaz naturel (US)', symbol: 'NG=F' },
  { id: 'fioul', group: 'energie', label: 'Fioul', symbol: 'HO=F' },
  { id: 'essence', group: 'energie', label: 'Essence', symbol: 'RB=F' },
  { id: 'or', group: 'metaux', label: 'Or', symbol: 'GC=F' },
  { id: 'argent', group: 'metaux', label: 'Argent', symbol: 'SI=F' },
  { id: 'cuivre', group: 'metaux', label: 'Cuivre', symbol: 'HG=F' },
  { id: 'platine', group: 'metaux', label: 'Platine', symbol: 'PL=F' },
  { id: 'palladium', group: 'metaux', label: 'Palladium', symbol: 'PA=F' },
  { id: 'ble', group: 'agricole', label: 'Blé', symbol: 'KE=F' },
  { id: 'mais', group: 'agricole', label: 'Maïs', symbol: 'ZC=F' },
  { id: 'soja', group: 'agricole', label: 'Soja', symbol: 'ZS=F' },
  { id: 'huile', group: 'agricole', label: 'Huile de soja', symbol: 'ZL=F' },
  { id: 'cafe', group: 'agricole', label: 'Café', symbol: 'KC=F' },
  { id: 'cacao', group: 'agricole', label: 'Cacao', symbol: 'CC=F' },
  { id: 'sucre', group: 'agricole', label: 'Sucre', symbol: 'SB=F' },
  { id: 'coton', group: 'agricole', label: 'Coton', symbol: 'CT=F' },
  { id: 'riz', group: 'agricole', label: 'Riz', symbol: 'ZR=F' },
  { id: 'avoine', group: 'agricole', label: 'Avoine', symbol: 'ZO=F' },
  { id: 'orange', group: 'agricole', label: 'Jus d’orange', symbol: 'OJ=F' },
  { id: 'us10', group: 'taux', label: 'États-Unis 10 ans', symbol: '^TNX' },
];

export async function handleCommodities(): Promise<{ status: number; json: unknown }> {
  const items = await Promise.all(COMMODITIES.map(async (c) => {
    const q = await fetchChartQuote(c.symbol, c.symbol);
    return { ...c, price: q.nativePrice ?? q.price, changePercent: q.changePercent, marketTime: q.marketTime ?? null };
  }));
  return { status: 200, json: { items } };
}
