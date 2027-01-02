import type { Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import type { RepItem } from '@/components/Repartition';
import { exposureOf, isFund, presetById, presetFor, UNKNOWN } from '@/exposure';
import { assetClass } from '@/allocation';
import { fundIndex } from '@/indexFunds';
import { OTHER_SECTORS, sectorName } from '@/fundNames';
import { industryFr } from '@/industries';

/**
 * Sub-sectors of the funds. A fund rarely publishes them: each of its sectors is split like the same sector of its index
 * (`server/indexCompanies.ts`). Exact when the fund tracks that very index, an estimate when it tracks a variant (ESG…).
 */
export interface IndexActivities { fetchedAt: string; asOf: string; sectors: Record<string, Record<string, number>> }

/** GICS industries in French, with the words already used for the shares (`industries.ts`) when it is the same activity. */
export const GICS: Record<string, string> = {
  'communications equipment': 'Équipement télécom', 'electronic equipment instruments & components': 'Composants électroniques', 'it services': 'Services informatiques',
  'semiconductors & semiconductor equipment': 'Semi-conducteurs', 'software': 'Logiciels', 'technology hardware storage & peripherals': 'Ordinateurs et téléphones',
  'automobile components': 'Équipementiers automobiles', 'automobiles': 'Constructeurs automobiles', 'broadline retail': 'Commerce généraliste', 'distributors': 'Distributeurs',
  'diversified consumer services': 'Services aux particuliers', 'hotels restaurants & leisure': 'Hôtels, restaurants et loisirs', 'household durables': 'Équipement de la maison', 'leisure products': 'Articles de loisirs',
  'specialty retail': 'Magasins spécialisés', 'textiles apparel & luxury goods': 'Luxe et vêtements',
  'diversified telecommunication services': 'Télécoms', 'wireless telecommunication services': 'Télécoms', 'entertainment': 'Divertissement', 'interactive media & services': 'Internet et réseaux sociaux', 'media': 'Médias et publicité',
  'biotechnology': 'Biotechnologies', 'health care equipment & supplies': 'Matériel médical', 'health care providers & services': 'Soins et assurance santé', 'health care technology': 'Informatique de santé',
  'life sciences tools & services': 'Diagnostic et recherche', 'pharmaceuticals': 'Médicaments',
  'banks': 'Banques', 'capital markets': 'Bourses, courtiers et gestion', 'consumer finance': 'Crédit à la consommation', 'financial services': 'Services financiers', 'insurance': 'Assurance',
  'mortgage real estate investment trusts (reits)': 'Prêts immobiliers', 'energy equipment & services': 'Services pétroliers', 'oil gas & consumable fuels': 'Pétrole et gaz',
  'beverages': 'Boissons', 'consumer staples distribution & retail': 'Supermarchés', 'food products': 'Alimentation', 'household products': 'Produits ménagers', 'personal care products': 'Hygiène et beauté', 'tobacco': 'Tabac',
  'aerospace & defense': 'Aéronautique et défense', 'air freight & logistics': 'Fret et logistique', 'airlines': 'Compagnies aériennes', 'passenger airlines': 'Compagnies aériennes', 'building products': 'Matériaux de construction',
  'commercial services & supplies': 'Services aux entreprises', 'construction & engineering': 'Construction et ingénierie', 'electrical equipment': 'Équipement électrique', 'ground transportation': 'Trains et transport routier',
  'industrial conglomerates': 'Groupes diversifiés', 'machinery': 'Machines et équipements', 'marine transportation': 'Transport maritime', 'professional services': 'Conseil et services',
  'trading companies & distributors': 'Distribution industrielle', 'transportation infrastructure': 'Infrastructures de transport',
  'chemicals': 'Chimie', 'construction materials': 'Ciment et granulats', 'containers & packaging': 'Emballages', 'metals & mining': 'Mines et métaux', 'paper & forest products': 'Papier et bois',
  'diversified reits': 'Foncières diversifiées', 'health care reits': 'Foncières de santé', 'hotel & resort reits': 'Foncières d’hôtels', 'industrial reits': 'Foncières d’entrepôts', 'office reits': 'Foncières de bureaux',
  'real estate management & development': 'Services immobiliers', 'residential reits': 'Foncières de logements', 'retail reits': 'Foncières de commerces', 'specialized reits': 'Foncières spécialisées',
  'electric utilities': 'Électricité', 'gas utilities': 'Gaz', 'independent power and renewable electricity producers': 'Producteurs d’électricité', 'multi-utilities': 'Énergie et services', 'water utilities': 'Eau',
};
const gicsFr = (n: string) => GICS[n.toLowerCase().replace(/,/g, '').trim()] ?? 'Autre activité';

/** Yahoo cuts the shares finer than the indices do: put in the index's activity, so that the same business is one line. */
const WIDER: Record<string, string[]> = {
  'Semi-conducteurs': ['Machines pour semi-conducteurs'], 'Logiciels': ['Logiciels d’infrastructure'], 'Ordinateurs et téléphones': ['Ordinateurs et serveurs', 'Électronique grand public'],
  'Médicaments': ['Médicaments spécialisés et génériques'], 'Matériel médical': ['Appareils médicaux'], 'Soins et assurance santé': ['Assurance santé', 'Cliniques et soins', 'Distribution de médicaments'],
  'Assurance': ['Assurance vie', 'Assurance dommages', 'Assurance spécialisée', 'Réassurance', 'Courtiers en assurance'], 'Bourses, courtiers et gestion': ['Bourses et données financières', 'Gestion d’actifs', 'Banques d’affaires et courtiers'],
  'Luxe et vêtements': ['Luxe', 'Vêtements', 'Chaussures et accessoires', 'Textile'], 'Commerce généraliste': ['Commerce en ligne', 'Grands magasins'], 'Hôtels, restaurants et loisirs': ['Hôtels', 'Restaurants', 'Casinos et complexes hôteliers', 'Voyages', 'Jeux d’argent'],
  'Boissons': ['Bières', 'Boissons sans alcool', 'Vins et spiritueux'], 'Pétrole et gaz': ['Extraction de pétrole et gaz', 'Raffinage', 'Transport de pétrole et gaz'],
  'Machines et équipements': ['Engins agricoles et de chantier', 'Outillage'], 'Trains et transport routier': ['Trains', 'Transport routier'], 'Chimie': ['Chimie de spécialité'], 'Mines et métaux': ['Or', 'Cuivre', 'Acier', 'Aluminium', 'Argent (métal)', 'Métaux précieux'],
};
const WIDE = new Map(Object.entries(WIDER).flatMap(([wide, own]) => own.map((n) => [n, wide] as const)));
const shareActivity = (industry?: string) => { const n = industryFr(industry); return WIDE.get(n) ?? n; };

/** Index whose companies give the sub-sectors of a share fund, and whether that is an estimate. */
export function activityIndex(h?: Holding | null): { id: string; estimated: boolean } | undefined {
  if (!h || !isFund(h) || assetClass(h, h.name) !== 'Actions') return undefined;
  const ix = fundIndex(h);
  if (ix) return { id: ix.id, estimated: !!ix.near || !!h.exposure };
  const like = (presetById(h.exposure?.presetId) ?? presetFor(h))?.like;
  return like ? { id: like, estimated: true } : undefined;
}

/** sector → activity → share of that sector (adds up to 1), in the app's words. */
export function activityShares(a?: IndexActivities): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const [s, list] of Object.entries(a?.sectors ?? {})) {
    const total = Object.values(list).reduce((t, v) => t + v, 0), m = out.get(sectorName(s)) ?? new Map<string, number>();
    if (total > 0) for (const [n, v] of Object.entries(list)) m.set(gicsFr(n), (m.get(gicsFr(n)) ?? 0) + v / total);
    out.set(sectorName(s), m);
  }
  return out;
}

export const BONDS = 'Obligations', UNLISTED = 'Entreprises non cotées', NO_DETAIL = 'Sans détail';

/**
 * Each sector with its sub-sectors (`subs`) and the lines invested in each, the same totals as the sectors' view. What has none says why: money lent
 * (bonds), a fund of unlisted companies, or a fund whose index isn't known. `estimated`: the funds worked out from a close index.
 */
export function sectorDetail(positions: ComputedPosition[], holdings: Holding[], industries: Record<string, string>, indices: Record<string, IndexActivities>): { items: RepItem[]; estimated: string[]; asOf?: string } {
  const sectors = new Map<string, Map<string, Map<string, number>>>(), estimated = new Set<string>();
  const shares = new Map(Object.entries(indices).map(([id, a]) => [id, activityShares(a)]));
  let asOf: string | undefined;
  for (const p of positions) {
    const h = holdings.find((x) => x.ticker === p.ticker && x.envelopeId === p.envelopeId), ix = activityIndex(h), split = ix && shares.get(ix.id);
    if (ix && split) { if (ix.estimated) estimated.add(p.name); const d = indices[ix.id].asOf; if (!asOf || d < asOf) asOf = d; }
    const cls = assetClass(h, p.name), none = cls === 'Obligations' ? BONDS : cls === 'Non coté' ? UNLISTED : NO_DETAIL;
    for (const [sector, pct] of Object.entries(exposureOf(h).sectors)) {
      const value = (p.value * pct) / 100, m = sectors.get(sector) ?? new Map<string, Map<string, number>>();
      if (!(value > 0)) continue;
      const parts = isFund(h) ? split?.get(sector) ?? new Map([[none, 1]]) : new Map([[shareActivity(industries[p.ticker]), 1]]);
      for (const [name, part] of parts) { const own = m.get(name) ?? new Map<string, number>(); own.set(p.name, (own.get(p.name) ?? 0) + value * part); m.set(name, own); }
      sectors.set(sector, m);
    }
  }
  const rank = (l: string) => (l === UNKNOWN ? 2 : l === OTHER_SECTORS ? 1 : 0), last = (n: string) => ['Autre activité', NO_DETAIL].indexOf(n);
  const sorted = (m: Map<string, number>) => [...m].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  const items = [...sectors].map(([label, m]) => {
    const subs = [...m].map(([name, own]) => ({ name, value: [...own.values()].reduce((t, v) => t + v, 0), lines: sorted(own) })).sort((a, b) => last(a.name) - last(b.name) || b.value - a.value);
    const all = new Map<string, number>();
    for (const l of subs.flatMap((s) => s.lines)) all.set(l.name, (all.get(l.name) ?? 0) + l.value);
    return { label, value: subs.reduce((t, s) => t + s.value, 0), muted: rank(label) > 0, lines: sorted(all), subs: rank(label) ? [] : subs };
  }).filter((i) => i.value > 0.005).sort((a, b) => rank(a.label) - rank(b.label) || b.value - a.value);
  return { items, estimated: [...estimated], asOf };
}
