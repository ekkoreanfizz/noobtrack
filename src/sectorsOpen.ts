import { store } from '@/store';
import type { Zone } from '@/sectorRotation';
import type { SectorPeriod } from '@/sectorMoves';

const KEY = 'noobtrack-secteurs-ouvrir';
/** « Secteurs » will open on « Tout le détail » for this zone and period, at this line (or at the top). */
export function openSectors(zone: Zone, period: SectorPeriod, key = '') {
  store.setItem('noobtrack-secteurs-zone', JSON.stringify(zone));
  store.setItem('noobtrack-secteurs-periode', JSON.stringify(period));
  sessionStorage.setItem(KEY, key);
}
/** Asked by another page: the line to open ('' = none), once. null: nothing asked. */
export function takeOpen(): string | null {
  const v = sessionStorage.getItem(KEY);
  window.setTimeout(() => sessionStorage.removeItem(KEY), 0);
  return v;
}
