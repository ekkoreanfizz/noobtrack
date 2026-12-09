import type { AppState, BrokerEnvelope, BrokerFeeProfileMap, BrokerTaxConfigMap, MultiYearState, ProfessionalStatus, SavingsAccount, TaxParams } from './types';
import { uid } from './format';

export const SAVINGS_ROWS = ['Eco', 'PEA', 'PER', 'Dons 75%', 'Dons 66%'] as const;
export const SAVINGS_MONTHS = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
] as const;

export const TX_CATEGORIES = [
  'Loisir', 'Course', 'Shopping', 'Essence', 'Fixe',
  'Restaurant', 'Café', 'Santé', 'Suisse', 'Transport',
] as const;

export const MONTHS = SAVINGS_MONTHS;

export const BUDGET_FIXED_EXPENSE_CATEGORIES = [
  'Loyer', 'Énergie', 'Eau', 'Assurances',
  'Internet/Tél', 'Impôts', 'Crédits', 'Autre Fixe',
] as const;

export const BUDGET_VARIABLE_EXPENSE_CATEGORIES = [
  'Courses', 'Transports', 'Restaurants', 'Loisirs',
  'Shopping', 'Santé', 'Autre Variable',
] as const;

export const BUDGET_EXPENSE_CATEGORIES = [
  ...BUDGET_FIXED_EXPENSE_CATEGORIES,
  ...BUDGET_VARIABLE_EXPENSE_CATEGORIES,
] as const;

export function getFixedCategories(custom: string[] = []): string[] {
  return [...BUDGET_FIXED_EXPENSE_CATEGORIES, ...custom];
}

export function getVariableCategories(custom: string[] = []): string[] {
  return [...BUDGET_VARIABLE_EXPENSE_CATEGORIES, ...custom];
}

export const BUDGET_CATEGORY_COLORS: Record<string, string> = {
  // Fixed — bordeaux / dark red
  Loyer: '#7f1d1d',
  Énergie: '#991b1b',
  Eau: '#b91c1c',
  Assurances: '#7f1d1d',
  'Internet/Tél': '#991b1b',
  Impôts: '#7f1d1d',
  Crédits: '#991b1b',
  'Autre Fixe': '#b91c1c',
  // Variable — coral / orange
  Courses: '#fb7185',
  Transports: '#f97316',
  Restaurants: '#fb7185',
  Loisirs: '#f97316',
  Shopping: '#fb7185',
  Santé: '#fda4af',
  'Autre Variable': '#fb7185',
};

export const BUDGET_FIXED_COLOR = '#7f1d1d';
export const BUDGET_VARIABLE_COLOR = '#fb7185';
export const BUDGET_INCOME_COLOR = '#3dd68c';
export const BUDGET_SAVING_COLOR = '#3b82f6';
export const BUDGET_DISPONIBLE_COLOR = '#94a3b8';

export const SECTORS = [
  'Tech', 'Santé', 'Énergie', 'ETF', 'Matériaux', 'Industrie',
  'Environnement', 'Obligations', 'SCPI', 'Immobilier', 'Finance',
  'Consommation', 'Télécom', 'Services', 'Crypto', 'Or',
] as const;

export const TARGET_SECTORS: string[] = [
  'Tech', 'Santé', 'Énergie', 'ETF', 'Matériaux',
  'Obligations', 'SCPI', 'Immobilier',
];

export const SECTOR_COLORS: Record<string, string> = {
  Tech: '#4d9eff', Santé: '#3dd68c', Énergie: '#f5a623', ETF: '#a78bfa',
  Matériaux: '#2dd4bf', Industrie: '#ff5c5c', Environnement: '#5eead4',
  Obligations: '#6366f1', SCPI: '#ec4899', Immobilier: '#f97316',
  Finance: '#0ea5e9', Consommation: '#facc15', Télécom: '#8b5cf6',
  Services: '#14b8a6', Crypto: '#e879f9', Or: '#d4af37',
};

export const CATEGORY_COLORS: Record<string, string> = {
  Loisir: '#a78bfa', Course: '#4d9eff', Shopping: '#f472b6', Essence: '#f5a623',
  Fixe: '#64748b', Restaurant: '#fb7185', Café: '#b45309', Santé: '#3dd68c',
  Suisse: '#2dd4bf', Transport: '#38bdf8',
};

export interface SavingsPreset {
  key: string;
  name: string;
  rate: number;
  ceiling: number;
}

export const SAVINGS_PRESETS: SavingsPreset[] = [
  { key: 'livretA', name: 'Livret A', rate: 3, ceiling: 22950 },
  { key: 'lep', name: 'LEP', rate: 4, ceiling: 10000 },
  { key: 'ldds', name: 'LDDS', rate: 3, ceiling: 12000 },
  { key: 'livretJeune', name: 'Livret Jeune', rate: 3, ceiling: 1600 },
  { key: 'cel', name: 'CEL', rate: 1.25, ceiling: 15300 },
  { key: 'pel', name: 'PEL', rate: 2, ceiling: 61200 },
];

const emptySavingsMatrix = (): AppState['savingsMatrix'] => ({
  Eco: {}, PEA: {}, PER: {}, 'Dons 75%': {}, 'Dons 66%': {},
});

const emptyAllocation = (): AppState['allocationTargets'] => ({
  Tech: 20, Santé: 15, Énergie: 15, ETF: 20, Matériaux: 10,
  Obligations: 10, SCPI: 5, Immobilier: 5, Industrie: 0, Environnement: 0,
  Finance: 0, Consommation: 0, Télécom: 0, Services: 0, Crypto: 0, Or: 0,
});

const defaultSavingsAccounts = (): SavingsAccount[] => [
  { id: uid(), name: 'Livret A', rate: 3, ceiling: 22950, balance: 10610, isPreset: true, presetKey: 'livretA' },
  { id: uid(), name: 'LEP', rate: 4, ceiling: 10000, balance: 1000, isPreset: true, presetKey: 'lep' },
];

export const defaultBrokerEnvelopes = (): BrokerEnvelope[] => [
  { id: uid(), name: 'PEA', kind: 'PEA', cash: 2000, brokerId: 'boursobank_decouverte' },
  { id: uid(), name: 'CTO', kind: 'CTO', cash: 500, brokerId: 'boursobank_decouverte' },
];

export const defaultBrokerTaxConfig = (): BrokerTaxConfigMap => ({
  // Prélèvements sociaux 18,6 % depuis le 1er janvier 2026 (LFSS 2026) ; l'assurance vie reste à 17,2 %.
  PEA: { flatTax: 12.8, socialContrib: 18.6, ttf: 0.4 },
  CTO: { flatTax: 12.8, socialContrib: 18.6, ttf: 0.4 },
  'PEA-PME': { flatTax: 12.8, socialContrib: 18.6, ttf: 0.4 },
  'Assurance Vie': { flatTax: 7.5, socialContrib: 17.2, ttf: 0 },
  PER: { flatTax: 30, socialContrib: 18.6, ttf: 0 },
});

export const defaultBrokerFeeProfiles = (): BrokerFeeProfileMap => ({
  boursobank_decouverte: {
    id: 'boursobank_decouverte',
    name: 'BoursoBank — Découverte',
    tiers: [
      { upTo: 500, fixedFee: 1.99, pctAfter: 0.60 },
    ],
    etfTiers: [
      { upTo: 500, fixedFee: 0, pctAfter: 0 },
    ],
    ttfRate: 0.4,
    custodyFee: 0,
    monthlyFee: 0,
    inactivityFee: 0,
    isPreset: true,
  },
  boursobank_classic: {
    id: 'boursobank_classic',
    name: 'BoursoBank — Classic',
    tiers: [
      { upTo: 1000, fixedFee: 5.50, pctAfter: 0.48, minFee: 8.95 },
    ],
    etfTiers: [
      { upTo: 1000, fixedFee: 0, pctAfter: 0 },
    ],
    ttfRate: 0.4,
    custodyFee: 0,
    monthlyFee: 0,
    inactivityFee: 5.95,
    isPreset: true,
  },
  boursobank_trader: {
    id: 'boursobank_trader',
    name: 'BoursoBank — Trader',
    tiers: [
      { upTo: 7750, fixedFee: 16.65, pctAfter: 0.22, minFee: 16.65 },
    ],
    etfTiers: [
      { upTo: 7750, fixedFee: 0, pctAfter: 0 },
    ],
    ttfRate: 0.4,
    custodyFee: 0,
    monthlyFee: 0,
    inactivityFee: 5.95,
    isPreset: true,
  },
});

export const PROFESSIONAL_STATUSES: { value: ProfessionalStatus; label: string; short: string }[] = [
  { value: 'salarie', label: 'Salarié', short: 'Salarié' },
  { value: 'micro_bnc', label: 'Micro-entrepreneur / Micro-BNC (Professions libérales)', short: 'Micro-BNC' },
  { value: 'micro_bic', label: 'Micro-BIC', short: 'Micro-BIC' },
  { value: 'reel_controlee', label: 'Régime réel / Déclaration contrôlée', short: 'Régime réel' },
];

/**
 * Paramètres de l'impôt 2026 sur les revenus 2025 (loi de finances pour 2026,
 * LFSS 2026). Sources : service-public.gouv.fr, impots.gouv.fr (aide-mémoire IR 2026),
 * economie.gouv.fr (décote), relevées le 9 décembre 2026.
 */
export const TAX_PARAMS_YEAR = 2026;

export const defaultTaxParams = (): TaxParams => ({
  paramsYear: TAX_PARAMS_YEAR,
  brackets: [
    { id: 'b0', rate: 0,  limit: 0 },
    { id: 'b1', rate: 11, limit: 11600 },
    { id: 'b2', rate: 30, limit: 29579 },
    { id: 'b3', rate: 41, limit: 84577 },
    { id: 'b4', rate: 45, limit: 181917 },
  ],
  abattements: {
    salarie: {
      rate: 10,
      min: 509,
      max: 14555,
      hasMin: true,
      hasMax: true,
      label: 'Abattement forfaitaire frais professionnels (salarié)',
    },
    micro_bnc: {
      rate: 34,
      min: 305,
      max: 0,
      hasMin: true,
      hasMax: false,
      label: 'Abattement Micro-BNC (professions libérales)',
    },
    micro_bic: {
      rate: 71,
      min: 305,
      max: 0,
      hasMin: true,
      hasMax: false,
      label: 'Abattement Micro-BIC (vente de marchandises)',
    },
    reel_controlee: {
      rate: 0,
      min: 0,
      max: 0,
      hasMin: false,
      hasMax: false,
      label: "Régime réel / Déclaration contrôlée (pas d'abattement forfaitaire)",
    },
  },
  decoteForfaitSeul: 897,
  decoteForfaitCouple: 1483,
  decoteTaux: 45.25,
  socialContrib: 18.6,
  socialContribFoncier: 17.2,
  perCapRate: 10,
  perCapMin: 4710,
  perCapMax: 37680,
  dons75Rate: 75,
  dons75Cap: 2000,
  dons66Rate: 66,
  dons66CapRate: 20,
});

/** A new, empty year: no accounts, no property, no positions, no budget lines. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const defaultYearState = (year: number): AppState => ({
  envelopes: [
    { id: uid(), name: 'PEA', kind: 'investissement', balance: 0 },
    { id: uid(), name: 'PER', kind: 'investissement', balance: 0 },
    { id: uid(), name: 'PEE', kind: 'entreprise', balance: 0 },
    { id: uid(), name: 'PER collectif', kind: 'entreprise', balance: 0 },
  ],
  savingsAccounts: [],
  realEstateAssets: [],
  savingsMatrix: emptySavingsMatrix(),
  savingsGoal: 15000,
  transactions: [],
  holdings: [],
  allocationTargets: emptyAllocation(),
  monthlyIncome: 0,
  snapshots: [],
  snapshotHour: 16,
  incomeSources: [],
  budgetExpenses: [],
  budgetSavings: [],
  budgetMonths: {},
  brokerEnvelopes: [],
  brokerOrders: [],
  brokerTaxConfig: defaultBrokerTaxConfig(),
  brokerFeeProfiles: defaultBrokerFeeProfiles(),
  dcaSchedules: [],
  savingsDeposits: [],
  taxParams: defaultTaxParams(),
  customFixedCategories: [],
  customVariableCategories: [],
});

const seedYear = (year: number): AppState => ({
  envelopes: [
    { id: uid(), name: 'PEA', kind: 'investissement', balance: 0 },
    { id: uid(), name: 'PER', kind: 'investissement', balance: 0 },
    { id: uid(), name: 'PEE', kind: 'entreprise', balance: 0 },
    { id: uid(), name: 'PERCO', kind: 'entreprise', balance: 0 },
  ],
  savingsAccounts: defaultSavingsAccounts(),
  realEstateAssets: [
    {
      id: uid(),
      name: 'Appartement Lyon',
      kind: 'Résidence principale',
      estimatedValue: 240000,
      purchasePrice: 210000,
      purchaseDate: '2021-06-15',
      monthlyRent: 0,
      monthlyCharges: 0,
      loanInitialCapital: 168000,
      loanRate: 1.35,
      loanDurationMonths: 240,
      loanMonthlyPayment: 803,
      loanMonthlyInsurance: 42,
      remainingCredit: 145000,
    },
  ],
  savingsMatrix: emptySavingsMatrix(),
  savingsGoal: 15000,
  transactions: [
    { id: uid(), date: `${year}-05-03`, label: 'Courses Carrefour', category: 'Course', amount: 84.3, type: 'Variable' },
    { id: uid(), date: `${year}-05-06`, label: 'Abonnement Netflix', category: 'Loisir', amount: 13.49, type: 'Fixe' },
    { id: uid(), date: `${year}-05-10`, label: 'Essence Total', category: 'Essence', amount: 65, type: 'Variable' },
    { id: uid(), date: `${year}-05-12`, label: 'Restaurant Le Gourmet', category: 'Restaurant', amount: 42.5, type: 'Variable' },
    { id: uid(), date: `${year}-05-15`, label: 'Loyer', category: 'Fixe', amount: 750, type: 'Fixe' },
    { id: uid(), date: `${year}-05-18`, label: 'Café Place du Marché', category: 'Café', amount: 2.8, type: 'Variable' },
    { id: uid(), date: `${year}-05-22`, label: 'Pharmacie', category: 'Santé', amount: 18.2, type: 'Variable' },
    { id: uid(), date: `${year}-06-02`, label: 'Courses Carrefour', category: 'Course', amount: 92.1, type: 'Variable' },
    { id: uid(), date: `${year}-06-05`, label: 'Assurance habitation', category: 'Fixe', amount: 32, type: 'Fixe' },
    { id: uid(), date: `${year}-06-08`, label: 'Shopping Décathlon', category: 'Shopping', amount: 59.99, type: 'Variable' },
    { id: uid(), date: `${year}-06-12`, label: 'Essence Shell', category: 'Essence', amount: 70, type: 'Variable' },
    { id: uid(), date: `${year}-06-15`, label: 'Loyer', category: 'Fixe', amount: 750, type: 'Fixe' },
    { id: uid(), date: `${year}-06-20`, label: 'Restaurant Pizzeria', category: 'Restaurant', amount: 28.5, type: 'Variable' },
    { id: uid(), date: `${year}-07-04`, label: 'Courses Lidl', category: 'Course', amount: 78.4, type: 'Variable' },
    { id: uid(), date: `${year}-07-10`, label: 'Train Genève', category: 'Transport', amount: 45, type: 'Variable' },
    { id: uid(), date: `${year}-07-15`, label: 'Loyer', category: 'Fixe', amount: 750, type: 'Fixe' },
    { id: uid(), date: `${year}-07-18`, label: 'Café Starbucks', category: 'Café', amount: 5.2, type: 'Variable' },
    { id: uid(), date: `${year}-07-22`, label: 'Médecin spécialiste', category: 'Santé', amount: 55, type: 'Variable' },
  ],
  holdings: [
    { id: uid(), name: 'Neurones', ticker: 'EPA:NRO', sectors: [], sector: 'Technologie', country: 'France', type: 'Action', qty: 40, pru: 12.5, price: 13.8, dividend: 0 },
    { id: uid(), name: 'EssilorLuxottica', ticker: 'EPA:EL', sectors: [], sector: 'Santé', country: 'France', type: 'Action', qty: 15, pru: 180, price: 232.5, dividend: 3.2 },
    { id: uid(), name: 'Amundi MSCI World', ticker: 'EPA:EWLD', isin: 'FR0011869353', sectors: [], type: 'ETF', qty: 25, pru: 95, price: 102.4, dividend: 0 },
    { id: uid(), name: 'Veolia', ticker: 'EPA:VIE', sectors: [], sector: 'Services publics', country: 'France', type: 'Action', qty: 60, pru: 28.5, price: 27.2, dividend: 1.1 },
    { id: uid(), name: 'Saint Gobain', ticker: 'EPA:SGO', sectors: [], sector: 'Industrie', country: 'France', type: 'Action', qty: 50, pru: 62, price: 71.3, dividend: 1.8 },
    { id: uid(), name: 'TotalEnergies', ticker: 'EPA:TTE', sectors: [], sector: 'Énergie', country: 'France', type: 'Action', qty: 30, pru: 54, price: 58.7, dividend: 3.05 },
    { id: uid(), name: 'SEMCO', ticker: 'EPA:ALSEM', sectors: [], sector: 'Technologie', country: 'France', type: 'Action', qty: 20, pru: 105, price: 98.5, dividend: 0 },
  ],
  allocationTargets: emptyAllocation(),
  monthlyIncome: 2400,
  snapshots: [],
  snapshotHour:  16,
  incomeSources: [
    { id: uid(), name: 'Salaire net', amount: 2400 },
  ],
  budgetExpenses: [
    { id: uid(), name: 'Loyer', category: 'Loyer', kind: 'fixe', amount: 800 },
    { id: uid(), name: 'Électricité', category: 'Énergie', kind: 'fixe', amount: 65 },
    { id: uid(), name: 'Eau', category: 'Eau', kind: 'fixe', amount: 30 },
    { id: uid(), name: 'Forfait mobile', category: 'Internet/Tél', kind: 'fixe', amount: 12 },
    { id: uid(), name: 'Netflix', category: 'Internet/Tél', kind: 'fixe', amount: 13.49 },
    { id: uid(), name: 'Assurance habitation', category: 'Assurances', kind: 'fixe', amount: 32 },
    { id: uid(), name: 'Courses', category: 'Courses', kind: 'courante', amount: 320 },
    { id: uid(), name: 'Essence', category: 'Transports', kind: 'courante', amount: 130 },
    { id: uid(), name: 'Restaurants', category: 'Restaurants', kind: 'courante', amount: 80 },
  ],
  budgetSavings: [
    { id: uid(), name: 'PEA', amount: 500 },
    { id: uid(), name: 'Livret A', amount: 200 },
  ],
  budgetMonths: {},
  brokerEnvelopes: defaultBrokerEnvelopes(),
  brokerOrders: [],
  brokerTaxConfig: defaultBrokerTaxConfig(),
  brokerFeeProfiles: defaultBrokerFeeProfiles(),
  dcaSchedules: [],
  savingsDeposits: [],
  taxParams: defaultTaxParams(),
  customFixedCategories: [],
  customVariableCategories: [],
});

/**
 * Example data, only when the person chooses "Voir un exemple". Its positions are
 * real buy orders in the example PEA, so every page shows the same figures.
 */
export const demoYearState = (year: number): AppState => {
  const s = seedYear(year);
  const pea = s.brokerEnvelopes.find((e) => e.kind === 'PEA') ?? s.brokerEnvelopes[0];
  const holdings = s.holdings.map((h) => ({ ...h, ticker: h.ticker.replace(/^EPA:/, '') + '.PA', envelopeId: pea?.id }));
  const brokerOrders = holdings.map((h) => ({
    id: uid(), date: `${year}-01-15`, side: 'buy' as const, ticker: h.ticker, name: h.name,
    qty: h.qty, price: h.pru, envelopeId: pea?.id ?? '', fees: 0, ttf: 0,
  }));
  return { ...s, holdings, brokerOrders };
};

const thisYear = new Date().getFullYear();

export const defaultMultiYearState: MultiYearState = {
  years: { [thisYear]: defaultYearState(thisYear) },
  currentYear: thisYear,
};

export const demoMultiYearState = (): MultiYearState => ({
  years: { [thisYear]: demoYearState(thisYear) },
  currentYear: thisYear,
  demo: true,
});
