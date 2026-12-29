import { COUNTRIES, SECTORS, type Weights } from '@/exposure';

/** What a source leaves out of its country list: grey, off the map, never inside "Autres (n)". */
export const OTHER_COUNTRIES = 'Autres pays (non détaillés)';
export const OTHER_SECTORS = 'Autres secteurs';

const key = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();

/** Names used by justETF, fund pages or pasted tables (French or English) → the app's names. */
const COUNTRY_ALIASES: Record<string, string> = {
  'grande bretagne': 'Royaume-Uni', 'royaume uni': 'Royaume-Uni', 'united kingdom': 'Royaume-Uni', uk: 'Royaume-Uni',
  'etats unis': 'États-Unis', 'united states': 'États-Unis', usa: 'États-Unis', 'etats unis d amerique': 'États-Unis',
  japan: 'Japon', canada: 'Canada', germany: 'Allemagne', switzerland: 'Suisse', netherlands: 'Pays-Bas', 'pays bas': 'Pays-Bas',
  france: 'France', italy: 'Italie', spain: 'Espagne', ireland: 'Irlande', sweden: 'Suède', denmark: 'Danemark', norway: 'Norvège',
  finland: 'Finlande', austria: 'Autriche', belgium: 'Belgique', australia: 'Australie', china: 'Chine', taiwan: 'Taïwan',
  korea: 'Corée du Sud', 'south korea': 'Corée du Sud', 'korea south': 'Corée du Sud', 'coree': 'Corée du Sud', 'coree du sud': 'Corée du Sud', 'republique de coree': 'Corée du Sud',
  india: 'Inde', brazil: 'Brésil', mexico: 'Mexique', 'south africa': 'Afrique du Sud', 'saudi arabia': 'Arabie saoudite',
  'hong kong': 'Hong Kong', singapore: 'Singapour', portugal: 'Portugal', poland: 'Pologne', greece: 'Grèce', luxembourg: 'Luxembourg',
  'united arab emirates': 'Émirats arabes unis', 'emirats arabes unis': 'Émirats arabes unis', malaysia: 'Malaisie', thailand: 'Thaïlande', indonesia: 'Indonésie',
  israel: 'Israël', 'new zealand': 'Nouvelle-Zélande', kuwait: 'Koweït', chile: 'Chili', hungary: 'Hongrie', turkey: 'Turquie', turkiye: 'Turquie', peru: 'Pérou',
  'czech republic': 'Tchéquie', czechia: 'Tchéquie', 'republique tcheque': 'Tchéquie', colombia: 'Colombie', egypt: 'Égypte',
};
const SECTOR_ALIASES: Record<string, string> = {
  'soins de sante': 'Santé', sante: 'Santé', 'health care': 'Santé', healthcare: 'Santé',
  telecommunication: 'Communication', telecommunications: 'Communication', 'services de communication': 'Communication', 'communication services': 'Communication', communication: 'Communication',
  'biens de consommation cycliques': 'Conso. cyclique', 'consommation discretionnaire': 'Conso. cyclique', 'consumer discretionary': 'Conso. cyclique', 'consumer cyclical': 'Conso. cyclique',
  'biens de consommation non cycliques': 'Conso. de base', 'biens de consommation de base': 'Conso. de base', 'consommation de base': 'Conso. de base', 'consumer staples': 'Conso. de base', 'consumer defensive': 'Conso. de base',
  'services aux collectivites': 'Services publics', 'services publics': 'Services publics', utilities: 'Services publics',
  'materiaux de base': 'Matériaux', materiaux: 'Matériaux', 'materiaux non energetiques': 'Matériaux', materials: 'Matériaux', 'basic materials': 'Matériaux',
  technologie: 'Technologie', 'technologies de l information': 'Technologie', 'information technology': 'Technologie', technology: 'Technologie',
  finance: 'Finance', financials: 'Finance', 'services financiers': 'Finance', industrie: 'Industrie', industrials: 'Industrie',
  energie: 'Énergie', energy: 'Énergie', immobilier: 'Immobilier', 'real estate': 'Immobilier',
};
// "Other", and the cash a fund page lists with the countries ("Cash and/or Derivatives", "Liquidités").
const isOther = (k: string) => /^(autres?|other|others|reste|divers|cash|liquidites|unassigned)( .*)?$/.test(k);

/** Country name in the app's words (unknown names are kept as written, so nothing is lost). */
export function countryName(raw: string): string {
  const k = key(raw);
  if (isOther(k)) return OTHER_COUNTRIES;
  return COUNTRY_ALIASES[k] ?? COUNTRIES.find((c) => key(c) === k) ?? raw.trim();
}
export function sectorName(raw: string): string {
  const k = key(raw);
  if (isOther(k)) return OTHER_SECTORS;
  return SECTOR_ALIASES[k] ?? SECTORS.find((s) => key(s) === k) ?? raw.trim();
}

/** Weights with the app's names (two source names for the same thing are added up). */
export function mapWeights(w: Record<string, number>, axis: 'countries' | 'sectors'): Weights {
  const out: Weights = {};
  for (const [n, v] of Object.entries(w)) { const m = axis === 'countries' ? countryName(n) : sectorName(n); out[m] = (out[m] ?? 0) + v; }
  return out;
}

/**
 * A table copied from a web page, as written: "France 41,2 %", "France<tab>41.2%", or the
 * name and the % on two lines. Lines without a % that follow nothing are ignored (titles).
 */
export function parsePasted(text: string, axis: 'countries' | 'sectors'): { rows: { name: string; pct: number }[]; total: number } {
  const rows: { name: string; pct: number }[] = [];
  let pending = '';
  for (const line of text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const m = /^(.*?)[\s:;|]*(\d{1,3}(?:[.,]\d+)?)\s*%?$/.exec(line);
    const name = m ? m[1].replace(/[\s:;|]+$/, '').trim() : '';
    if (m && (name || pending)) {
      const v = Number(m[2].replace(',', '.'));
      if (v > 0 && v <= 100) rows.push({ name: name || pending, pct: v });
      pending = '';
    } else if (!/\d/.test(line)) pending = line;
  }
  const merged = new Map<string, number>();
  for (const r of rows) { const n = axis === 'countries' ? countryName(r.name) : sectorName(r.name); merged.set(n, (merged.get(n) ?? 0) + r.pct); }
  const out = [...merged].map(([name, pct]) => ({ name, pct }));
  return { rows: out, total: out.reduce((s, r) => s + r.pct, 0) };
}
