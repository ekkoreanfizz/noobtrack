import type { Zone } from '@/sectorRotation';

/**
 * The 11 big sectors of the page « Secteurs » (GICS), one SPDR fund each: MSCI Europe (Paris, Xetra for real estate)
 * and S&P 500. Tickers checked on Yahoo Finance in December 2026.
 */
export const MARKET = 'Marché';
export const SECTOR_FUNDS: Record<Zone, { label: string; market: string; funds: Record<string, string> }> = {
  europe: {
    label: 'Europe', market: 'ERO.PA',
    funds: { 'Technologie': 'STK.PA', 'Santé': 'STW.PA', 'Finance': 'STZ.PA', 'Industrie': 'STQ.PA', 'Conso. cyclique': 'STR.PA', 'Conso. de base': 'STS.PA',
      'Énergie': 'STN.PA', 'Matériaux': 'STP.PA', 'Communication': 'STT.PA', 'Services publics': 'STU.PA', 'Immobilier': 'ZPRP.DE' },
  },
  us: {
    label: 'États-Unis', market: 'SPY',
    funds: { 'Technologie': 'XLK', 'Santé': 'XLV', 'Finance': 'XLF', 'Industrie': 'XLI', 'Conso. cyclique': 'XLY', 'Conso. de base': 'XLP',
      'Énergie': 'XLE', 'Matériaux': 'XLB', 'Communication': 'XLC', 'Services publics': 'XLU', 'Immobilier': 'XLRE' },
  },
};

export type Family = 'défensif' | 'cyclique' | 'sensible';
export const FAMILY_HINT: Record<Family, string> = { défensif: 'tient mieux dans les crises', cyclique: 'suit l’économie, en mieux comme en pire', sensible: 'entre les deux' };

export interface SectorInfo { short: string; /** With its article, inside a sentence. */ named: string; plural?: boolean; family: Family; inside: string; moves: string }
/** Family: Morningstar's three groups. Content: the GICS sector's industries. */
export const SECTORS: Record<string, SectorInfo> = {
  'Technologie': { short: 'Technologie', named: 'la technologie', family: 'sensible', inside: 'logiciels, semi-conducteurs, matériel informatique', moves: 'investissements des entreprises, taux d’intérêt' },
  'Santé': { short: 'Santé', named: 'la santé', family: 'défensif', inside: 'médicaments, matériel médical, cliniques', moves: 'brevets et essais cliniques, prix des médicaments fixés par les États' },
  'Finance': { short: 'Finance', named: 'la finance', family: 'cyclique', inside: 'banques, assurances, gestion, Bourses', moves: 'taux d’intérêt, crédits non remboursés' },
  'Industrie': { short: 'Industrie', named: 'l’industrie', family: 'sensible', inside: 'aéronautique et défense, machines, transport, construction', moves: 'carnets de commandes, investissements des entreprises et des États' },
  'Conso. cyclique': { short: 'Conso. cyclique', named: 'la conso. cyclique', family: 'cyclique', inside: 'automobile, luxe, magasins, hôtels et loisirs', moves: 'pouvoir d’achat et moral des ménages' },
  'Conso. de base': { short: 'Conso. de base', named: 'la conso. de base', family: 'défensif', inside: 'alimentation, boissons, hygiène', moves: 'prix des matières premières, budget des ménages' },
  'Énergie': { short: 'Énergie', named: 'l’énergie', family: 'sensible', inside: 'pétrole, gaz, services pétroliers', moves: 'prix du pétrole et du gaz' },
  'Matériaux': { short: 'Matériaux', named: 'les matériaux', plural: true, family: 'cyclique', inside: 'chimie, mines, ciment, emballage', moves: 'prix des matières premières, demande de l’industrie' },
  'Communication': { short: 'Communication', named: 'la communication', family: 'sensible', inside: 'télécoms, médias, réseaux sociaux', moves: 'publicité, abonnements' },
  'Services publics': { short: 'Services publics', named: 'les services publics', plural: true, family: 'défensif', inside: 'électricité, gaz, eau', moves: 'taux d’intérêt, tarifs réglementés' },
  'Immobilier': { short: 'Immobilier', named: 'l’immobilier', family: 'cyclique', inside: 'bureaux, logements, centres commerciaux', moves: 'taux d’intérêt, loyers' },
};

/** [PER, prix / valeur comptable] of the sector divided by the market's. */
type Usual = [number, number];
/**
 * The usual level: median of the January readings 2014–2026 (no US file for 2020) computed from Aswath Damodaran's
 * yearly files (NYU Stern, free to use), whose industries were gathered into the 11 sectors.
 */
export const USUAL: Record<Zone, Record<string, Usual>> = {
  europe: {
    'Communication': [0.867, 1.106], 'Industrie': [1.1, 1.324], 'Conso. cyclique': [1.161, 1.369], 'Finance': [0.66, 0.539], 'Conso. de base': [1.36, 1.648],
    'Matériaux': [0.987, 0.961], 'Énergie': [0.89, 0.686], 'Technologie': [1.66, 2.193], 'Santé': [1.526, 1.949], 'Services publics': [0.982, 0.763], 'Immobilier': [0.643, 0.548],
  },
  us: {
    'Communication': [1.073, 1.181], 'Industrie': [1.01, 1.139], 'Conso. cyclique': [1.203, 1.605], 'Finance': [0.664, 0.457], 'Conso. de base': [1.065, 1.519],
    'Matériaux': [0.878, 0.812], 'Énergie': [0.726, 0.526], 'Technologie': [1.271, 2.091], 'Santé': [1.141, 1.45], 'Services publics': [1.021, 0.626], 'Immobilier': [1.307, 0.632],
  },
};

/** Worst fall in % during 2020 and 2022, on the monthly closes of the same funds (Yahoo Finance, dividends counted). */
export const FALLS: Record<Zone, Record<string, [number, number]>> = {
  europe: {
    [MARKET]: [22, 17], 'Communication': [24, 18], 'Industrie': [28, 27], 'Conso. cyclique': [29, 26], 'Finance': [33, 19], 'Conso. de base': [13, 10],
    'Matériaux': [24, 19], 'Énergie': [49, 10], 'Technologie': [17, 34], 'Santé': [11, 12], 'Services publics': [18, 17], 'Immobilier': [27, 40],
  },
  us: {
    [MARKET]: [19, 24], 'Communication': [18, 38], 'Industrie': [27, 21], 'Conso. cyclique': [21, 36], 'Finance': [32, 21], 'Conso. de base': [13, 13],
    'Matériaux': [26, 24], 'Énergie': [51, 17], 'Technologie': [15, 31], 'Santé': [13, 13], 'Services publics': [19, 11], 'Immobilier': [20, 29],
  },
};
