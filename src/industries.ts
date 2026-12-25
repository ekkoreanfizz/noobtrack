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

/** Each sector's content: its shares by sub-sector, then what comes from the funds (they only publish their big sectors). */
export function subSectorsOf(positions: ComputedPosition[], holdings: Holding[]) {
  const out = new Map<string, Map<string, { value: number; muted?: boolean }>>();
  for (const p of positions) {
    const h = holdings.find((x) => x.ticker === p.ticker && x.envelopeId === p.envelopeId), fund = isFund(h);
    const label = fund ? 'Par tes ETF, non détaillé' : INDUSTRIES[h?.industry ?? ''] ?? 'Autre activité';
    for (const [sector, pct] of Object.entries(exposureOf(h).sectors)) {
      const m = out.get(sector) ?? new Map(); out.set(sector, m);
      m.set(label, { value: (m.get(label)?.value ?? 0) + (p.value * pct) / 100, muted: fund });
    }
  }
  return new Map([...out].filter(([k, m]) => k !== UNKNOWN && [...m.values()].some((x) => !x.muted)).map(([k, m]) => [k, [...m].map(([label, x]) => ({ label, ...x })).filter((x) => x.value > 0.005).sort((a, b) => Number(a.muted ?? false) - Number(b.muted ?? false) || b.value - a.value)]));
}
