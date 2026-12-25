import type { Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { exposureOf, isFund, UNKNOWN } from '@/exposure';

/** Yahoo's industries in French: the sub-sector of a share. One that is not here is shown as « Autre activité ». */
export const INDUSTRIES: Record<string, string> = {
  'Luxury Goods': 'Luxe', 'Semiconductors': 'Semi-conducteurs', 'Semiconductor Equipment & Materials': 'Machines pour semi-conducteurs',
  'Building Products & Equipment': 'Matériaux de construction', 'Utilities - Regulated Water': 'Eau', 'Waste Management': 'Eau et déchets',
  'Oil & Gas Integrated': 'Pétrole et gaz', 'Banks - Regional': 'Banques', 'Drug Manufacturers - General': 'Médicaments',
  'Specialty Industrial Machinery': 'Machines et équipements', 'Electrical Equipment & Parts': 'Équipement électrique',
};

/** One sub-sector of a sector: its value, and the shares behind it. */
export interface SubSector { label: string; value: number; names: string[] }

/** Each sector that holds shares: its sub-sectors, the biggest first. What the funds add is left out: they only publish their big sectors. */
export function subSectorsOf(positions: ComputedPosition[], holdings: Holding[]): Map<string, SubSector[]> {
  const out = new Map<string, Map<string, SubSector>>();
  for (const p of positions) {
    const h = holdings.find((x) => x.ticker === p.ticker && x.envelopeId === p.envelopeId);
    if (isFund(h)) continue;
    const label = INDUSTRIES[h?.industry ?? ''] ?? 'Autre activité', name = h?.name ?? p.name;
    for (const [sector, pct] of Object.entries(exposureOf(h).sectors)) {
      const m = out.get(sector) ?? new Map<string, SubSector>(), x = m.get(label) ?? { label, value: 0, names: [] };
      x.value += (p.value * pct) / 100;
      if (!x.names.includes(name)) x.names.push(name);
      m.set(label, x); out.set(sector, m);
    }
  }
  return new Map([...out].filter(([k]) => k !== UNKNOWN).map(([k, m]) => [k, [...m.values()].filter((x) => x.value > 0.005).sort((a, b) => b.value - a.value)]));
}
