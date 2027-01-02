import type { Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { fundIndex, indexFromName } from '@/indexFunds';

/**
 * What a position is exposed to, in % of its value: sectors (GICS, 11) and
 * countries (mutually exclusive). A share has one sector and one country; an ETF
 * spreads over many, from the composition of the index it tracks.
 */

export const SECTORS = [
  'Technologie', 'Finance', 'Industrie', 'Santé', 'Conso. cyclique', 'Conso. de base',
  'Communication', 'Énergie', 'Matériaux', 'Services publics', 'Immobilier',
] as const;

export const COUNTRIES = [
  'France', 'États-Unis', 'Allemagne', 'Pays-Bas', 'Royaume-Uni', 'Suisse', 'Italie', 'Espagne',
  'Belgique', 'Irlande', 'Luxembourg', 'Suède', 'Danemark', 'Norvège', 'Finlande', 'Autriche',
  'Portugal', 'Pologne', 'Grèce', 'Canada', 'Japon', 'Australie', 'Hong Kong', 'Singapour',
  'Chine', 'Taïwan', 'Corée du Sud', 'Inde', 'Brésil', 'Mexique', 'Afrique du Sud',
  'Arabie saoudite', 'Émirats arabes unis', 'Malaisie', 'Thaïlande', 'Indonésie',
  'Israël', 'Nouvelle-Zélande', 'Koweït', 'Qatar', 'Chili', 'Hongrie', 'Turquie', 'Pérou', 'Philippines', 'Tchéquie', 'Colombie', 'Égypte',
  'Autres pays développés', 'Autres pays émergents', 'Autres pays', 'Autres pays (non détaillés)',
] as const;

export const UNKNOWN = 'Non renseigné';
/** A zone whose countries the fund does not publish (shown in the zone, off the map). */
export const EUROPE_UNDETAILED = 'Europe (pays non détaillés)';

/** Yahoo Finance's 11 sectors → the app's (same GICS split). */
const YAHOO_SECTORS: Record<string, (typeof SECTORS)[number]> = {
  'Technology': 'Technologie', 'Financial Services': 'Finance', 'Industrials': 'Industrie', 'Healthcare': 'Santé',
  'Consumer Cyclical': 'Conso. cyclique', 'Consumer Defensive': 'Conso. de base', 'Communication Services': 'Communication',
  'Energy': 'Énergie', 'Basic Materials': 'Matériaux', 'Utilities': 'Services publics', 'Real Estate': 'Immobilier',
};
export const sectorFromYahoo = (s?: string) => (s ? YAHOO_SECTORS[s.trim()] : undefined);

/** Country where a share is registered, from the first two letters of its ISIN (FR, US…). */
const ISIN_COUNTRIES: Record<string, (typeof COUNTRIES)[number]> = {
  FR: 'France', US: 'États-Unis', DE: 'Allemagne', NL: 'Pays-Bas', GB: 'Royaume-Uni', CH: 'Suisse', IT: 'Italie', ES: 'Espagne',
  BE: 'Belgique', IE: 'Irlande', LU: 'Luxembourg', SE: 'Suède', DK: 'Danemark', NO: 'Norvège', FI: 'Finlande', AT: 'Autriche',
  PT: 'Portugal', PL: 'Pologne', GR: 'Grèce', CA: 'Canada', JP: 'Japon', AU: 'Australie', HK: 'Hong Kong', SG: 'Singapour',
  CN: 'Chine', TW: 'Taïwan', KR: 'Corée du Sud', IN: 'Inde', BR: 'Brésil', MX: 'Mexique', ZA: 'Afrique du Sud',
  SA: 'Arabie saoudite', AE: 'Émirats arabes unis', MY: 'Malaisie', TH: 'Thaïlande', ID: 'Indonésie',
};
export const countryFromIsin = (isin?: string) => (isin && /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin) ? ISIN_COUNTRIES[isin.slice(0, 2)] : undefined);

export type Weights = Record<string, number>;

export interface Exposure {
  sectors: Weights;
  countries: Weights;
  /** Where the figures come from, shown to the user. */
  source?: string;
  /** Date of the figures (AAAA-MM-JJ). */
  asOf?: string;
  /** Preset the figures were taken from, if any. */
  presetId?: string;
}

export interface IndexPreset extends Exposure {
  id: string;
  label: string;
  /** ISINs of ETFs checked to track this index (fund pages / factsheets). */
  isins: string[];
  /** Something about the figures the user should check (shows « à vérifier » on the line). */
  caveat?: string;
  /** Broad index whose companies are close (`server/indexCompanies.ts`): gives the sub-sectors, estimated from the fund's own sectors. */
  like?: string;
  /** Information on where the figures come from and their limits (nothing to check). */
  note?: string;
}

/**
 * Index compositions taken from the official factsheets (index provider or
 * Amundi monthly reporting), noted on 9 December 2026. Synthetic (swap) ETFs
 * hold a basket but deliver the index: the index composition is the exposure.
 */
export const INDEX_PRESETS: IndexPreset[] = [
  {
    id: 'msci-world', label: 'MSCI World', isins: ['FR001400U5Q4', 'FR0011869353'],
    source: 'Fiche MSCI World Index (USD), MSCI', asOf: '2026-11-30',
    sectors: { Technologie: 27.78, Finance: 16.48, Industrie: 10.92, Santé: 10.43, 'Conso. cyclique': 9.35, Communication: 7.75, 'Conso. de base': 5.61, Énergie: 4.19, Matériaux: 3.2, 'Services publics': 2.61, Immobilier: 1.66 },
    countries: { 'États-Unis': 72.85, Japon: 5.67, 'Royaume-Uni': 3.52, Canada: 3.42, Suisse: 2.37, 'Autres pays développés': 12.17 },
  },
  {
    id: 'cac40', label: 'CAC 40', isins: ['FR0013380607', 'FR001400ZGQ9'],
    source: 'Reporting Amundi CAC 40 UCITS ETF Acc', asOf: '2026-11-30',
    sectors: { Industrie: 28.56, Finance: 13.72, 'Conso. cyclique': 10.78, Santé: 9.84, 'Conso. de base': 9.62, Énergie: 8.91, Matériaux: 8.05, 'Services publics': 3.78, Technologie: 3.18, Communication: 2.96, Immobilier: 0.59 },
    countries: { France: 98.72, 'Pays-Bas': 1.28 },
  },
  {
    id: 'msci-em-esg', like: 'em', label: 'MSCI EM (ESG Broad CTB Select)', isins: ['FR0013412020'],
    source: 'Reporting Amundi PEA Emergent ESG Transition', asOf: '2026-07-31',
    sectors: { Technologie: 37.83, Finance: 21.62, 'Conso. cyclique': 9.24, Communication: 6.84, Industrie: 6.35, Matériaux: 5.54, 'Conso. de base': 3.63, Énergie: 3.29, Santé: 2.55, 'Services publics': 1.66, Immobilier: 1.45 },
    countries: { Taïwan: 26.25, Chine: 22.81, 'Corée du Sud': 17.69, Inde: 12.32, Brésil: 4.2, 'Afrique du Sud': 3.45, 'Arabie saoudite': 2.5, Mexique: 1.89, Malaisie: 1.31, 'Émirats arabes unis': 1.27, Pologne: 1.23, Thaïlande: 1.0, Grèce: 0.6, 'Autres pays émergents': 3.47 },
  },
  {
    id: 'msci-water', label: 'MSCI ACWI IMI Water (ESG Filtered)', isins: ['FR0011882364'],
    source: 'Reporting Amundi PEA Eau (MSCI Water)', asOf: '2026-11-30',
    caveat: 'Secteurs à confirmer : la fiche ne relie pas clairement chaque secteur à son pourcentage.',
    sectors: { Industrie: 73.29, 'Services publics': 21.07, 'Conso. de base': 3.3, Technologie: 2.34 },
    countries: { 'États-Unis': 61.48, 'Royaume-Uni': 8.82, Japon: 4.79, Suisse: 4.21, Brésil: 3.34, Chine: 3.25, France: 2.59, Suède: 2.44, Allemagne: 2.31, Canada: 2.21, Australie: 1.95, Italie: 0.9, Taïwan: 0.73, Malaisie: 0.6, 'Autres pays': 0.39 },
  },
  {
    id: 'stoxx600', like: 'europe', label: 'STOXX Europe 600', isins: ['LU0908500753', 'LU0908500837'],
    source: 'Reporting Amundi Core Stoxx Europe 600 UCITS ETF', asOf: '2026-11-30',
    sectors: { Finance: 25.24, Industrie: 18.04, Santé: 13.86, 'Conso. de base': 8.75, Technologie: 7.57, 'Conso. cyclique': 6.58, Énergie: 5.67, Matériaux: 5.42, 'Services publics': 5.04, Communication: 2.77, Immobilier: 1.05 },
    countries: { 'Royaume-Uni': 23.45, France: 14.86, Suisse: 14.74, Allemagne: 12.95, 'Pays-Bas': 7.06, Espagne: 5.88, Italie: 5.35, Suède: 4.87, Danemark: 2.77, Belgique: 1.97, Finlande: 1.8, Norvège: 1.25, Pologne: 0.97, Irlande: 0.71, Autriche: 0.58, 'Autres pays': 0.79 },
  },
  {
    id: 'nasdaq100', label: 'Nasdaq-100', isins: ['IE00B53SZB19'],
    source: 'Page du fonds iShares NASDAQ 100 UCITS ETF (BlackRock) ; pays : justETF', asOf: '2026-12-28',
    note: 'Secteurs : page du fonds, 10 affichés (99,9 %). Pays : les 4 premiers donnés par justETF, le reste non détaillé.',
    sectors: { Technologie: 54.48, Communication: 15.33, 'Conso. cyclique': 11.89, 'Conso. de base': 7.32, Santé: 4.69, Industrie: 3.4, 'Services publics': 1.14, Matériaux: 1.02, Énergie: 0.42, Finance: 0.21 },
    countries: { 'États-Unis': 94.64, 'Royaume-Uni': 1.69, 'Pays-Bas': 1.3, Canada: 1.06, 'Autres pays (non détaillés)': 1.31 },
  },
  {
    id: 'stoxx600-insurance', label: 'STOXX Europe 600 Insurance', isins: ['LU1834987973'],
    source: 'Reporting Amundi STOXX Europe 600 Insurance', asOf: '2026-11-30',
    sectors: { Finance: 100 },
    countries: { Allemagne: 32.78, Suisse: 24.44, 'Royaume-Uni': 12.25, France: 10.28, Italie: 7.08, 'Pays-Bas': 4.92, Finlande: 3.0, Norvège: 1.54, Belgique: 1.39, Pologne: 1.04, Danemark: 0.83, 'Autres pays': 0.45 },
  },
  // ── Funds of the PER (iShares CTB Enhanced ESG and ESG SRI ranges): sectors from each fund's page
  // (BlackRock, "Exposure breakdowns", 8 Dec 2026). Countries from the "Geography" tab of the same pages
  // (10 largest; the rest, with cash, counted in the zone without detail).
  // The pages show 10 sectors: what they leave out is "Autres secteurs".
  {
    id: 'ishares-usa-ctb', like: 'usa', label: 'MSCI USA ESG Enhanced CTB (iShares)', isins: ['IE00BHZPJ908', 'IE000U7L59A3'],
    source: 'Page du fonds iShares MSCI USA CTB Enhanced ESG UCITS ETF (BlackRock)', asOf: '2026-12-08',
    note: 'Page du fonds : 10 secteurs affichés (97,8 %), le reste n’est pas détaillé. Pays : indice des seules actions américaines.',
    sectors: { Technologie: 34.43, Finance: 12.41, Santé: 10.82, Communication: 9.67, 'Conso. cyclique': 9.63, Industrie: 8.68, 'Conso. de base': 4.63, Énergie: 2.95, 'Services publics': 2.31, Immobilier: 2.24, 'Autres secteurs': 2.23 },
    countries: { 'États-Unis': 100 },
  },
  {
    id: 'ishares-europe-ctb', like: 'europe', label: 'MSCI Europe ESG Enhanced CTB (iShares)', isins: ['IE00BHZPJ783'],
    source: 'Page du fonds iShares MSCI Europe CTB Enhanced ESG UCITS ETF (BlackRock)', asOf: '2026-12-08',
    note: 'Page du fonds : 10 secteurs affichés (98,2 %) et 10 pays (onglet « Geography »), le reste (5,7 % avec les liquidités) compté en Europe sans détail.',
    sectors: { Finance: 25.77, Industrie: 18.32, Santé: 15.08, 'Conso. de base': 8.36, Technologie: 7.72, 'Conso. cyclique': 5.79, 'Services publics': 5.57, Matériaux: 4.97, Énergie: 3.54, Communication: 3.11, 'Autres secteurs': 1.77 },
    countries: { 'Royaume-Uni': 21.32, Suisse: 15.42, France: 14.95, Allemagne: 12.53, 'Pays-Bas': 8.69, Espagne: 6.1, Italie: 5.51, Suède: 5.35, Danemark: 2.38, Belgique: 2.04, [EUROPE_UNDETAILED]: 5.71 },
  },
  {
    id: 'ishares-em-ctb', like: 'em', label: 'MSCI EM ESG Enhanced CTB (iShares)', isins: ['IE00BHZPJ239'],
    source: 'Page du fonds iShares MSCI EM CTB Enhanced ESG UCITS ETF (BlackRock)', asOf: '2026-12-08',
    note: 'Page du fonds : 10 secteurs affichés (97,8 %) et 10 pays (onglet « Geography »), le reste (6,7 % avec les liquidités) compté en pays émergents sans détail.',
    sectors: { Technologie: 38.72, Finance: 21.64, 'Conso. cyclique': 7.71, Industrie: 6.55, Communication: 6.22, Matériaux: 5.42, Énergie: 3.44, Santé: 3.31, 'Conso. de base': 2.84, 'Services publics': 1.97, 'Autres secteurs': 2.18 },
    countries: { Taïwan: 25.97, Chine: 20.26, 'Corée du Sud': 18.87, Inde: 14.28, Brésil: 3.71, 'Afrique du Sud': 3.14, 'Arabie saoudite': 2.45, Mexique: 1.77, 'Émirats arabes unis': 1.69, Pologne: 1.21, 'Autres pays émergents': 6.65 },
  },
  {
    id: 'ishares-japan-ctb', like: 'japan', label: 'MSCI Japan ESG Enhanced CTB (iShares)', isins: ['IE00BHZPJ452', 'IE0002SCQ8X0'],
    source: 'Page du fonds iShares MSCI Japan CTB Enhanced ESG UCITS ETF (BlackRock)', asOf: '2026-12-08',
    note: 'Page du fonds : 9 secteurs affichés plus 0,69 % de liquidités. Pays : indice des seules actions japonaises.',
    sectors: { Finance: 24.04, Industrie: 20.02, Technologie: 18.16, 'Conso. cyclique': 13.65, Santé: 9.87, Communication: 5.39, Immobilier: 4.24, Matériaux: 1.97, 'Conso. de base': 1.56, 'Autres secteurs': 1.1 },
    countries: { Japon: 100 },
  },
  {
    id: 'ishares-usd-corp-sri', label: 'Obligations d’entreprises en dollars (Bloomberg MSCI US Corporate ESG SRI)', isins: ['IE00BH4G7D40'],
    source: 'Page du fonds iShares $ Corp Bond ESG SRI UCITS ETF (BlackRock)', asOf: '2026-12-08',
    note: 'Secteurs des émetteurs (Banques + Assurance → Finance, Biens d’équipement → Industrie…), 10 affichés. Pays des émetteurs au 01/10/2026 (onglet « Geography ») : 10 pays, le reste (1,4 % avec les liquidités) non détaillé.',
    sectors: { Finance: 37.09, Technologie: 14.26, Santé: 11.7, Communication: 9.13, 'Conso. cyclique': 8.65, Industrie: 4.53, 'Conso. de base': 4.17, Immobilier: 2.72, Matériaux: 1.96, 'Autres secteurs': 5.79 },
    countries: { 'États-Unis': 83.66, 'Royaume-Uni': 4.84, Japon: 2.95, Canada: 2.71, Australie: 0.92, Espagne: 0.84, Irlande: 0.78, Suisse: 0.78, 'Pays-Bas': 0.61, Allemagne: 0.54, 'Autres pays (non détaillés)': 1.38 },
  },
  {
    id: 'ishares-eur-corp-sri', label: 'Obligations d’entreprises en euros (Bloomberg MSCI Euro Corporate ESG SRI)', isins: ['IE00BYZTVT56'],
    source: 'Page du fonds iShares € Corp Bond ESG SRI UCITS ETF (BlackRock)', asOf: '2026-12-08',
    note: 'Secteurs des émetteurs (Banques + Assurance → Finance, Transport → Industrie…), 10 affichés (90,4 %). Pays des émetteurs (onglet « Geography ») : 10 pays, le reste (14,2 % avec les liquidités) non détaillé.',
    sectors: { Finance: 44.27, Communication: 8.48, 'Conso. cyclique': 7.75, Santé: 7.41, 'Conso. de base': 6.06, Industrie: 9.39, Technologie: 3.96, Immobilier: 3.1, 'Autres secteurs': 9.58 },
    countries: { 'États-Unis': 23.13, France: 18.99, Allemagne: 10.48, 'Royaume-Uni': 9.36, Espagne: 5.7, 'Pays-Bas': 4.96, Suisse: 3.82, Italie: 3.81, Suède: 2.96, Japon: 2.6, 'Autres pays (non détaillés)': 14.2 },
  },
  {
    id: 'eurazeo-pv-europe-3', label: 'Eurazeo Private Value Europe 3 (capital-investissement et dette privée)', isins: ['FR0013301553'],
    source: 'Rapport annuel du FCPR Eurazeo Private Value Europe 3 (répartition selon la valorisation des sociétés)', asOf: '2025-06-30',
    note: 'Fonds non coté : répartition publiée une fois par an (rapport au 30/06/2025). Transport compté en Industrie ; pays arrondis par le rapport (total 101 %).',
    sectors: { Industrie: 26, Technologie: 23, Santé: 19, 'Conso. cyclique': 10, Communication: 9, Finance: 7, 'Conso. de base': 4, 'Services publics': 1, 'Autres secteurs': 1 },
    countries: { France: 45, Allemagne: 15, 'Pays-Bas': 7, Italie: 6, 'Royaume-Uni': 6, Suède: 5, Espagne: 4, Norvège: 3, Luxembourg: 3, 'États-Unis': 2, 'Autres pays': 5 },
  },
];

export const presetById = (id?: string) => INDEX_PRESETS.find((p) => p.id === id);
export const presetForIsin = (isin?: string | null) => {
  const i = (isin ?? '').trim().toUpperCase();
  return i ? INDEX_PRESETS.find((p) => p.isins.includes(i)) : undefined;
};

/**
 * Index recognised from a fund's name when its ISIN is unknown: only the broad indices,
 * never their variants (ESG, small caps, sectors, leveraged…), whose composition differs.
 */
const CAC = /CAC\s*40/i, NOT_CAC = /ESG|LEVERAGED|DAILY|SHORT|2X|INVERSE|MID|NEXT/i;
export function presetForName(name?: string | null): IndexPreset | undefined {
  const n = (name ?? '').trim();
  if (indexFromName(n)?.id === 'world') return presetById('msci-world');
  return CAC.test(n) && !NOT_CAC.test(n) ? presetById('cac40') : undefined;
}
/** Index of a fund: by ISIN first, else by its name. */
export const presetFor = (h?: { isin?: string | null; name?: string | null } | null) => presetForIsin(h?.isin) ?? presetForName(h?.name);

/** Country guessed from where a share is listed (VIE.PA → France), when its ISIN is unknown. */
const SUFFIX_COUNTRIES: Record<string, (typeof COUNTRIES)[number]> = {
  PA: 'France', AS: 'Pays-Bas', DE: 'Allemagne', F: 'Allemagne', MI: 'Italie', MC: 'Espagne', BR: 'Belgique', L: 'Royaume-Uni',
  SW: 'Suisse', ST: 'Suède', CO: 'Danemark', OL: 'Norvège', HE: 'Finlande', VI: 'Autriche', LS: 'Portugal', IR: 'Irlande',
  TO: 'Canada', T: 'Japon', AX: 'Australie', HK: 'Hong Kong', KS: 'Corée du Sud', TW: 'Taïwan', NS: 'Inde', SA: 'Brésil',
};
export function countryFromTicker(ticker?: string | null): (typeof COUNTRIES)[number] | undefined {
  const t = (ticker ?? '').trim().toUpperCase();
  if (!t) return undefined;
  if (t.includes(':')) { const ex = t.split(':')[0]; return ex === 'EPA' ? 'France' : ex === 'NASDAQ' || ex === 'NYSE' ? 'États-Unis' : undefined; }
  const m = /\.([A-Z]{1,2})$/.exec(t);
  if (m) return SUFFIX_COUNTRIES[m[1]];
  return /^[A-Z]{1,5}$/.test(t) ? 'États-Unis' : undefined;
}
export const presetExposure = (p: IndexPreset): Exposure => ({ sectors: { ...p.sectors }, countries: { ...p.countries }, source: p.source, asOf: p.asOf, presetId: p.id });

/** Former free labels → GICS sector (themes such as "Environnement" have no sector). */
const LEGACY_SECTOR: Record<string, string> = {
  Tech: 'Technologie', Technologie: 'Technologie', Santé: 'Santé', Énergie: 'Énergie', Matériaux: 'Matériaux',
  Industrie: 'Industrie', Finance: 'Finance', Télécom: 'Communication', Immobilier: 'Immobilier',
  Consommation: 'Conso. cyclique',
};

const FUND_TYPES = new Set(['ETF', 'Fonds', 'Tracker', 'SCPI']);
export const isFund = (h?: Pick<Holding, 'type'> | null) => !!h && FUND_TYPES.has(h.type);

/** Normalise weights to 100 % (missing part goes to "Non renseigné"). */
function complete(w: Weights): Weights {
  const out: Weights = {};
  let sum = 0;
  for (const [k, v] of Object.entries(w)) if (v > 0) { out[k] = v; sum += v; }
  // Over 100, or short by rounding only (factsheets give 2 decimals): rescale to exactly 100.
  if (sum > 100 || (sum >= 99.5 && sum > 0)) for (const k of Object.keys(out)) out[k] = (out[k] / sum) * 100;
  else out[UNKNOWN] = (out[UNKNOWN] ?? 0) + (100 - sum);
  return out;
}

/** What was read of the fund's own index (State Street), if any: all the sectors and countries, a few days old at most. */
export function indexReading(h: Holding) {
  const f = h.fetched, ix = f?.index ? fundIndex(h) : undefined;
  return f && ix && ix.id === f.index ? { ...f, ix } : undefined;
}
/** An index chosen in the list, not touched since: the app's own figures, which are updated, rather than the copy kept that day. */
const chosenPreset = (e?: Exposure) => (e && !/\(modifié\)/.test(e.source ?? '') ? presetById(e.presetId) : undefined);

/** Exposure of one line, from the most precise information available: pasted/typed, its index, verified preset, justETF. */
export function exposureOf(h?: Holding | null): Exposure {
  if (!h) return { sectors: { [UNKNOWN]: 100 }, countries: { [UNKNOWN]: 100 } };
  if (h.exposure) { const e = isFund(h) ? chosenPreset(h.exposure) ?? h.exposure : h.exposure; return { ...e, presetId: h.exposure.presetId, sectors: complete(e.sectors), countries: complete(e.countries) }; }
  if (isFund(h)) {
    const live = indexReading(h);
    if (live) return { sectors: complete(live.sectors ?? {}), countries: complete(live.countries ?? {}), source: `Indice ${live.ix.label} (fonds SPDR, State Street)`, asOf: live.asOf };
    const p = presetFor(h);
    if (p) { const e = presetExposure(p); return { ...e, sectors: complete(e.sectors), countries: complete(e.countries) }; }
    const f = h.fetched;
    if (f && !f.notFound) return { sectors: complete(f.sectors ?? {}), countries: complete(f.countries ?? {}), source: 'justETF (4–5 premiers pays et secteurs)', asOf: f.fetchedAt };
  }
  const sector = h.sector ?? (h.sectors ?? []).map((s) => LEGACY_SECTOR[s]).find(Boolean);
  const country = h.country ?? ((h.regions ?? []).includes('France') && (h.regions ?? []).length === 1 ? 'France' : undefined);
  return {
    sectors: { [sector ?? UNKNOWN]: 100 },
    countries: { [country ?? UNKNOWN]: 100 },
  };
}

export interface Slice { name: string; value: number; pct: number }

/** Value of the positions spread over sectors or countries (each position counted once, in full). */
export function breakdown(positions: ComputedPosition[], holdings: Holding[], axis: 'sectors' | 'countries'): Slice[] {
  const map = new Map<string, number>();
  let total = 0;
  for (const p of positions) {
    const h = holdings.find((x) => x.ticker === p.ticker && x.envelopeId === p.envelopeId);
    const w = exposureOf(h)[axis];
    for (const [k, pct] of Object.entries(w)) map.set(k, (map.get(k) ?? 0) + (p.value * pct) / 100);
    total += p.value;
  }
  return Array.from(map.entries())
    .map(([name, value]) => ({ name, value, pct: total > 0 ? (value / total) * 100 : 0 }))
    .sort((a, b) => (a.name === UNKNOWN ? 1 : b.name === UNKNOWN ? -1 : b.value - a.value));
}

/** Pie data: the largest slices, the rest grouped in "Autres" ("Non renseigné" kept apart, last). */
export function pieSlices(slices: Slice[], palette: string[], max = 8, unknownColor = '#857E73') {
  const known = slices.filter((s) => s.name !== UNKNOWN && s.value > 0.005);
  const unknown = slices.find((s) => s.name === UNKNOWN);
  const head = known.slice(0, max);
  const rest = known.slice(max);
  const out = head.map((s, i) => ({ ...s, color: palette[i % palette.length] }));
  if (rest.length) {
    const value = rest.reduce((a, s) => a + s.value, 0);
    out.push({ name: `Autres (${rest.length})`, value, pct: rest.reduce((a, s) => a + s.pct, 0), color: palette[max % palette.length] });
  }
  if (unknown && unknown.value > 0.005) out.push({ ...unknown, color: unknownColor });
  return out;
}

/** Editable fields of a line (see ExposureEditor). */
export function draftOf(h?: Holding | null): { type: Holding['type']; sector: string; country: string; exposure?: Exposure } {
  if (!h) return { type: 'Action', sector: '', country: '' };
  const e = exposureOf(h);
  const one = (w: Weights) => { const k = Object.keys(w); return k.length === 1 && k[0] !== UNKNOWN ? k[0] : ''; };
  return { type: h.type, sector: h.sector ?? (isFund(h) ? '' : one(e.sectors)), country: h.country ?? (isFund(h) ? '' : one(e.countries)), exposure: h.exposure };
}

export function draftToHolding(d: { type: Holding['type']; sector: string; country: string; exposure?: Exposure }): Pick<Holding, 'type' | 'sector' | 'country' | 'exposure'> {
  return isFund(d)
    ? { type: d.type, sector: undefined, country: undefined, exposure: d.exposure }
    : { type: d.type, sector: d.sector || undefined, country: d.country || undefined, exposure: undefined };
}

/**
 * Former free labels → structured fields, once. A line tagged "ETF" was often
 * saved as an "Action" (the order form always did so): it becomes an ETF.
 * "Environnement", "Services", "SCPI"… have no GICS equivalent and are left
 * for the user to fill in ("Non renseigné" meanwhile).
 */
export function upgradeLegacyExposure(h: Holding): Holding {
  const out = { ...h };
  const tags = out.sectors ?? [];
  if (out.type === 'Action' && tags.includes('ETF')) out.type = 'ETF';
  if (!isFund(out)) {
    if (!out.sector) {
      const s = tags.map((t) => LEGACY_SECTOR[t]).find(Boolean);
      if (s) out.sector = s;
    }
    if (!out.country && (out.regions ?? []).length === 1 && out.regions![0] === 'France') out.country = 'France';
  }
  return out;
}
