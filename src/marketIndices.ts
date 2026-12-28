/** The indices the app can read (Yahoo Finance), for the brown band of « Marché »: day and week. Read by the server too: no import here. */
export interface IndexInfo { id: string; label: string; short: string; symbol: string; zone: Zone; /** Search words for « pourquoi il bouge » (absent: no search). */ q?: string; unit?: string }
export type Zone = 'europe' | 'usa' | 'asie' | 'or';

export const ZONES: { id: Zone; label: string }[] = [
  { id: 'europe', label: 'Europe' }, { id: 'usa', label: 'États-Unis' }, { id: 'asie', label: 'Asie' }, { id: 'or', label: 'Or et crypto' },
];

export const MARKET_INDICES: IndexInfo[] = [
  { id: 'cac', label: 'CAC 40', short: 'CAC 40', symbol: '^FCHI', zone: 'europe', q: 'CAC 40' },
  { id: 'stoxx', label: 'Stoxx 600', short: 'Stoxx 600', symbol: '^STOXX', zone: 'europe', q: 'Bourses européennes' },
  { id: 'eurostoxx', label: 'Euro Stoxx 50', short: 'Euro Stoxx 50', symbol: '^STOXX50E', zone: 'europe', q: 'Euro Stoxx 50' },
  { id: 'dax', label: 'DAX (Allemagne)', short: 'DAX', symbol: '^GDAXI', zone: 'europe', q: 'Bourse de Francfort' },
  { id: 'ftse', label: 'FTSE 100 (Royaume-Uni)', short: 'FTSE 100', symbol: '^FTSE', zone: 'europe', q: 'Bourse de Londres' },
  { id: 'smi', label: 'SMI (Suisse)', short: 'SMI', symbol: '^SSMI', zone: 'europe', q: 'Bourse suisse SMI' },
  { id: 'ibex', label: 'IBEX 35 (Espagne)', short: 'IBEX 35', symbol: '^IBEX', zone: 'europe', q: 'Bourse de Madrid' },
  { id: 'mib', label: 'FTSE MIB (Italie)', short: 'FTSE MIB', symbol: 'FTSEMIB.MI', zone: 'europe', q: 'Bourse de Milan' },
  { id: 'sp', label: 'S&P 500', short: 'S&P 500', symbol: '^GSPC', zone: 'usa', q: 'Wall Street' },
  { id: 'nasdaq', label: 'Nasdaq', short: 'Nasdaq', symbol: '^IXIC', zone: 'usa', q: 'Nasdaq' },
  { id: 'dow', label: 'Dow Jones', short: 'Dow Jones', symbol: '^DJI', zone: 'usa', q: 'Dow Jones' },
  { id: 'russell', label: 'Russell 2000 (petites entreprises)', short: 'Russell 2000', symbol: '^RUT', zone: 'usa', q: 'Russell 2000' },
  { id: 'china', label: 'Shanghai (Chine)', short: 'Shanghai', symbol: '000001.SS', zone: 'asie', q: 'Bourse de Shanghai' },
  { id: 'kospi', label: 'KOSPI (Corée)', short: 'KOSPI', symbol: '^KS11', zone: 'asie', q: 'Bourse de Séoul' },
  { id: 'nikkei', label: 'Nikkei 225 (Japon)', short: 'Nikkei 225', symbol: '^N225', zone: 'asie', q: 'Bourse de Tokyo' },
  { id: 'hangseng', label: 'Hang Seng (Hong Kong)', short: 'Hang Seng', symbol: '^HSI', zone: 'asie', q: 'Bourse de Hong Kong' },
  { id: 'taiwan', label: 'TAIEX (Taïwan)', short: 'TAIEX', symbol: '^TWII', zone: 'asie', q: 'Bourse de Taïwan' },
  { id: 'inde', label: 'Nifty 50 (Inde)', short: 'Nifty 50', symbol: '^NSEI', zone: 'asie', q: 'Bourse de Bombay' },
  { id: 'gold', label: 'Or', short: 'Or', symbol: 'GC=F', zone: 'or', unit: '$' },
  { id: 'btc', label: 'Bitcoin', short: 'Bitcoin', symbol: 'BTC-EUR', zone: 'or', q: 'Bitcoin', unit: '€' },
  { id: 'eth', label: 'Ethereum', short: 'Ethereum', symbol: 'ETH-EUR', zone: 'or', q: 'Ethereum', unit: '€' },
];

/** Shown until the user chooses. */
export const DEFAULT_INDICES = ['cac', 'stoxx', 'sp', 'nasdaq', 'china', 'kospi', 'gold', 'btc'];

/** What was saved, cleaned: known indices only; the usual ones when nothing usable is left. */
export function chosenIndices(saved: unknown): string[] {
  const ids = Array.isArray(saved) ? MARKET_INDICES.filter((i) => saved.includes(i.id)).map((i) => i.id) : [];
  return ids.length ? ids : DEFAULT_INDICES;
}
