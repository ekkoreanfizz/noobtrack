export type TxType = 'Fixe' | 'Variable';
export type TxCategory =
  | 'Loisir'
  | 'Course'
  | 'Shopping'
  | 'Essence'
  | 'Fixe'
  | 'Restaurant'
  | 'Café'
  | 'Santé'
  | 'Suisse'
  | 'Transport';

export interface Transaction {
  id: string;
  date: string;
  label: string;
  category: TxCategory;
  amount: number;
  type: TxType;
}

export type EnvelopeKind = 'investissement' | 'entreprise' | 'immobilier';

export interface EnvelopeAccount {
  id: string;
  name: string;
  kind: EnvelopeKind;
  balance: number;
}

export type EmployeePlanKind = 'PEE' | 'PER collectif' | 'PERCO' | 'PEI' | 'Autre';

/** An employee savings plan; amounts come from the manager's statement (Amundi, Natixis…). */
export interface EmployeePlan {
  id: string;
  name: string;
  kind: EmployeePlanKind;
  manager?: string;
  /** Balance on the last statement. */
  balance: number;
  /** Part already available (PEE: after 5 years), from the statement. */
  available?: number;
  /** Date of the statement (YYYY-MM-DD). */
  balanceDate?: string;
  /** Account-keeping fees in € per year, typed from the statement (the company pays them while one works there). */
  yearlyFee?: number;
  /** Funds the plan is invested in (FCPE…), copied by hand from the statement. When there are some, the balance is their total. */
  funds?: EmployeeFund[];
}

/** One fund of an employee plan: number of units and value of one unit, from the statement. */
export interface EmployeeFund {
  id: string;
  name: string;
  /** Code on the statement: ISIN or the manager's code. */
  code?: string;
  /** Yahoo's symbol when the fund was found there: its unit value can be read again. */
  symbol?: string;
  units: number;
  unitValue: number;
}

export type EmployeeMoveKind = 'versement' | 'abondement' | 'interessement' | 'participation' | 'retrait' | 'frais' | 'releve';

export interface EmployeeMove {
  id: string;
  date: string;
  planId: string;
  kind: EmployeeMoveKind;
  /** Signed amount (a withdrawal or a fee is negative); for 'releve', the new balance. */
  amount: number;
  /** Fund it went into or came out of. */
  fundId?: string;
}

export type BrokerEnvelopeKind = 'PEA' | 'CTO' | 'PEA-PME' | 'Assurance Vie' | 'PER';

export interface BrokerEnvelope {
  id: string;
  name: string;
  kind: BrokerEnvelopeKind;
  cash: number;
  brokerId?: string;
  /** Date d'ouverture (AAAA-MM-JJ) : décide de la fiscalité d'un PEA (moins / plus de 5 ans). */
  openedOn?: string;
  /** Account kept in dollars (never a PEA): `cash` is then in dollars, orders carry their rate. */
  currency?: 'USD';
  /** Dollars for 1 euro set when the account was created: used only until an ECB rate is known. */
  fxRate?: number;
  /** Closed (« Fermer ce compte », closeAccount.ts): its operations stay. `cash` before, and the ids noted then, undo it; `total` and `received` in euros. */
  closed?: { date: string; total: number; received: number; cash: number; orders: string[]; deposits: string[]; dca: string[] };
  /** Assurance vie / PER updated from the insurer's statements: one entry per statement read. */
  statements?: import('@/contractStatement').ContractStatement[];
  /** Assurance vie / PER: the contract and its fees (yearly % of the money held), instead of a broker. */
  contract?: { presetId: string; mode: string; fees: import('@/contracts').ContractFees };
}

export interface FeeTier {
  upTo: number;
  fixedFee: number;
  pctAfter: number;
  minFee?: number;
}

export interface BrokerFeeProfile {
  id: string;
  name: string;
  tiers: FeeTier[];
  etfTiers?: FeeTier[];
  ttfRate: number;
  custodyFee: number;
  monthlyFee: number;
  inactivityFee: number;
  isPreset: boolean;
}

export type BrokerFeeProfileMap = Record<string, BrokerFeeProfile>;

export type OrderSide = 'buy' | 'sell';

export interface BrokerOrder {
  id: string;
  date: string;
  side: OrderSide;
  ticker: string;
  name: string;
  isin?: string;
  qty: number;
  price: number;
  envelopeId: string;
  fees: number;
  ttf: number;
  /** Line quoted in dollars: `price` stays in euros (converted at `fxRate`), `priceCcy` is the price in dollars. */
  currency?: 'USD';
  priceCcy?: number;
  /** Dollars for 1 euro applied to this order. */
  fxRate?: number;
  /** Line already held when it was added (price = the bank's PRU, fees inside it): no cash moved. */
  initial?: boolean;
  /** Deposit of money already owned before (sale of a property…): not new savings. */
  owned?: boolean;
  /** Dates of the share splits already counted in this order, or answered « already done » (see splits.ts). */
  splitsSeen?: string[];
}

/** A dividend (or coupon) received on a line, paid into its account. */
export interface DividendPayment {
  id: string;
  date: string;
  envelopeId: string;
  ticker: string;
  name: string;
  /** Net amount received, in the account's currency (dollars for a dollar account). */
  amount: number;
  /** Found by the app: the ex-dividend date given by Yahoo, the amount per share and the shares held. */
  exDate?: string;
  perShare?: number;
  qty?: number;
}

/** What the goal measures: savings only, savings + investments, or the whole net worth. */
export type ObjectiveMeasure = 'annee' | 'epargne' | 'epargne-placements' | 'patrimoine';
export interface Objective {
  label: string;
  target: number;
  measure: ObjectiveMeasure;
  /** Optional date to reach it (AAAA-MM). */
  deadline?: string;
  /** "Économisé cette année": what was put aside that year before using the app, typed in once. */
  before?: { year: number; amount: number };
}

/** A real operation of the current account, imported from a bank statement. */
export interface RealOp {
  id: string;
  date: string;
  /** Merchant or payee, cleaned. */
  label: string;
  /** Text as printed on the statement. */
  raw: string;
  /** Signed: negative = money out. */
  amount: number;
  /** Budget category, or "Remboursement", "Revenu", "Virement (exclu)", "À classer". */
  category: string;
  /** Same date + amount + text: used to skip an operation already imported. */
  key: string;
  /** Bank of the statement; absent = Boursobank, the only one read before. */
  bank?: string;
  /** Read from a downloaded CSV file, or from the bank itself (see bankLink.ts); absent = PDF statement. */
  file?: 'csv' | 'lien';
}

export type SavingsRow = 'Eco' | 'PEA' | 'PER' | 'Dons 75%' | 'Dons 66%';
export type SavingsMonth =
  | 'Janvier'
  | 'Février'
  | 'Mars'
  | 'Avril'
  | 'Mai'
  | 'Juin'
  | 'Juillet'
  | 'Août'
  | 'Septembre'
  | 'Octobre'
  | 'Novembre'
  | 'Décembre';

export type SavingsMatrix = Record<SavingsRow, Partial<Record<SavingsMonth, number>>>;

export type HoldingType = 'Action' | 'ETF' | 'Obligation' | 'SCPI' | 'Fonds' | 'Tracker';
export type Sector =
  | 'Tech'
  | 'Santé'
  | 'Énergie'
  | 'ETF'
  | 'Matériaux'
  | 'Industrie'
  | 'Environnement'
  | 'Obligations'
  | 'SCPI'
  | 'Immobilier'
  | 'Finance'
  | 'Consommation'
  | 'Télécom'
  | 'Services'
  | 'Crypto'
  | 'Or';

export type Region =
  | 'France'
  | 'Europe'
  | 'Amérique du Nord'
  | 'Amérique latine'
  | 'Asie'
  | 'Moyen-Orient'
  | 'Afrique'
  | 'Océanie'
  | 'Monde';

/** Countries and sectors read for a fund: its index in full (`index`, State Street), else justETF (top 4–5 + "Autres"). */
export interface FetchedExposure {
  sectors?: Record<string, number>;
  countries?: Record<string, number>;
  /** Day the page was read (AAAA-MM-JJ). */
  fetchedAt: string;
  /** Index the figures are those of (see indexFunds.ts), and the date State Street gives them. */
  index?: string;
  asOf?: string;
  /** The page exists but shows no composition, or the fund isn't on justETF. */
  notFound?: boolean;
}

export interface Holding {
  id: string;
  name: string;
  ticker: string;
  isin?: string;
  /** @deprecated free labels from earlier versions, read only by the migration. */
  sectors: string[];
  /** @deprecated idem. */
  regions?: string[];
  /** Share: GICS sector (see exposure.ts). */
  sector?: string;
  /** Share: country of the company. */
  country?: string;
  /** Fund/ETF: composition in % (sectors and countries). */
  exposure?: import('@/exposure').Exposure;
  /** Fund/ETF: what was read on the web (see exposureOf for the order of the sources). */
  fetched?: FetchedExposure;
  type: HoldingType;
  qty: number;
  pru: number;
  price: number;
  manualPrice?: number | null;
  /** SCPI: the value of a share was typed by hand, the official price does not replace it. */
  ownUnit?: boolean;
  /** 1.6.3: PRU typed by the user for an insurer's support (the statement has none): the line's real gain. */
  pruSaisi?: number | null;
  /** Share of the profit paid out as dividend (%), typed by hand from a broker's page. */
  payoutRatio?: number;
  dividend: number;
  envelopeId?: string;
  sortOrder?: number | null;
  /** Line quoted in dollars: `price` is in euros at the day's rate, `priceCcy` in dollars. */
  currency?: 'USD';
  priceCcy?: number;
  /** Fund/ETF: yearly fees in % read on justETF (pct null: not shown there). */
  terInfo?: { pct: number | null; fetchedAt: string };
  /** Peers in « Cours et risque » (Yahoo symbol and name); `suggested`: added by the app, not chosen. */
  peers?: { ticker: string; name: string; suggested?: boolean }[];
  /** The app has already suggested peers for this line (removed ones don't come back). */
  peersAuto?: boolean | 2 | 3;
}

export interface Snapshot {
  date: string;
  value: number;
  cost: number;
}

export type TargetSector = Sector;
export type AllocationTargets = Record<TargetSector, number>;

export interface SavingsAccount {
  id: string;
  name: string;
  rate: number;
  ceiling: number;
  balance: number;
  isPreset: boolean;
  presetKey?: string;
  /** PEL: opening date (AAAA-MM-JJ), which sets its rate for good. */
  openedOn?: string;
}

export type RealEstateKind =
  | 'Résidence principale'
  | 'Investissement locatif'
  | 'Résidence secondaire'
  | 'Terrain'
  | 'Local commercial'
  | 'Autre';

/** Terms of a loan, on a property or not: the calculations of realEstate.ts read these. */
export type LoanTerms = Pick<RealEstateAsset, 'loanInitialCapital' | 'loanRate' | 'loanDurationMonths' | 'loanMonthlyPayment' | 'loanMonthlyInsurance' | 'remainingCredit' | 'loanStart' | 'creditCheckpoint' | 'pastLoans'> & { purchaseDate?: string | null };
/** A loan as it was until a « rachat » (another bank) or a « renégociation » (same bank): its last payment there is the one of `until` (YYYY-MM). */
export interface PastLoan extends Pick<RealEstateAsset, 'loanInitialCapital' | 'loanRate' | 'loanDurationMonths' | 'loanMonthlyPayment' | 'loanMonthlyInsurance' | 'loanStart' | 'creditCheckpoint'> {
  until: string;
  how: 'rachat' | 'renego';
  /** Costs of the change, in euros, and whether they were added to the new loan (else paid at once). */
  fees: number; feesInLoan?: boolean;
}
export type LoanKind = 'Auto' | 'Travaux' | 'Étudiant' | 'Conso' | 'Autre';
/** A loan that is not on a property (those stay on the property, see Immobilier). */
export interface ConsumerLoan extends LoanTerms { id: string; name: string; kind: LoanKind }

export interface RealEstateAsset {
  id: string;
  name: string;
  kind: RealEstateKind;
  estimatedValue: number;
  purchasePrice: number;
  purchaseDate: string | null;
  monthlyRent: number;
  monthlyCharges: number;
  loanInitialCapital: number;
  loanRate: number;
  loanDurationMonths: number;
  loanMonthlyPayment: number;
  loanMonthlyInsurance: number;
  /** Kept up to date from the loan (see realEstate.ts); read by totals and the budget. */
  remainingCredit: number;
  /** First month of the loan (YYYY-MM); defaults to the purchase month. */
  loanStart?: string;
  /** Capital still due at a date, from the amortization table: the calculation goes on from there. */
  creditCheckpoint?: { date: string; value: number };
  /** The loan before each change of bank or of terms, oldest first; the fields above are always the loan of today. */
  pastLoans?: PastLoan[];
  /** When the estimated value was last set (YYYY-MM-DD). */
  valueDate?: string;
}

export type IncomeKind = 'salaire' | 'prime' | 'loyer' | 'dividendes' | 'pension' | 'independant' | 'aides' | 'autre';

export interface IncomeSource {
  id: string;
  name: string;
  /** Per month, or per year when `frequency` is 'yearly'. */
  amount: number;
  kind?: IncomeKind;
  /** Default 'monthly'. */
  frequency?: 'monthly' | 'yearly';
  /** Yearly income paid in one month (0 = janvier); undefined = spread over the 12 months. */
  payMonth?: number;
}

/** What going to work costs, over the year: one way in km, days travelled, fiscal horsepower, other costs, what the employer pays back; `salary` = one's own, in a couple. */
export interface RealCosts { km?: number; days?: number; cv?: number; electric?: boolean; other?: number; paidBack?: number; salary?: number }

/** Household tax inputs, kept so that Fiscalité and the tax review reuse them. */
export interface TaxProfile {
  /** Annual net taxable income (revenu net imposable). */
  income?: number;
  status?: ProfessionalStatus;
  parts?: number;
  /** Married or PACS, taxed together. Absent: guessed from the shares typed before 1.9.5. */
  couple?: boolean;
  children?: number;
  /** Lives alone with the children (case T): half a share more. */
  soloParent?: boolean;
  /** Shares typed by hand (shared custody, disability…): replaces the computed ones. */
  customParts?: number;
  /** Income tax withheld over the whole year, read on December's pay slip (« Préparer ma déclaration »). */
  withheld?: number;
  /** Withholding read on any pay slip: its rate in %, or what is taken each month (one or the other). */
  withheldRate?: number;
  withheldMonthly?: number;
  /** Work expenses, compared with the automatic 10 %. */
  realCosts?: RealCosts;
  /** Paid on a PER over the whole year. */
  perPayment?: number;
  /** Typed by the month: what is paid each month; counts as long as 12 times it makes `perPayment`. */
  perMonthly?: number;
  dons75?: number;
  dons66?: number;
  /** Paid over the year: work at home, childcare outside the home (and how many children are under 6), union dues. */
  homeHelp?: number;
  childcare?: number;
  under6?: number;
  union?: number;
  /** PER cap read on the tax notice (unused caps of past years included). */
  perCapNotice?: number;
  /** Caps left unused in the past years, by year (without the notice's figure, which counts them already). */
  perUnused?: Record<string, number>;
  /** « Préparer ma déclaration »: lines ticked, with the amount they had then (-1: amount read elsewhere). */
  declared?: Record<string, number>;
}

export type FixedExpenseCategory = string;
export type VariableExpenseCategory = string;
export type ExpenseCategory = string;

export type ExpenseKind = 'fixe' | 'courante';

export interface BudgetExpense {
  id: string;
  name: string;
  category: ExpenseCategory;
  kind: ExpenseKind;
  amount: number;
}

export interface BudgetSaving {
  id: string;
  name: string;
  amount: number;
  /** Account it goes to: "broker:<id>" (Investissements) or "savings:<id>" (Épargne). */
  target?: string;
}

export interface BudgetMonthData {
  incomeSources: IncomeSource[];
  budgetExpenses: BudgetExpense[];
  budgetSavings: BudgetSaving[];
}

export interface BrokerTaxConfig {
  flatTax: number;
  socialContrib: number;
  ttf: number;
}

export type BrokerTaxConfigMap = Record<BrokerEnvelopeKind, BrokerTaxConfig>;

export type DcaFrequency = 'monthly' | 'weekly';

export interface DcaSchedule {
  id: string;
  envelopeId: string;
  amount: number;
  frequency: DcaFrequency;
  dayOfMonth: number;
  active: boolean;
  lastRun: string | null;
}

export interface SavingsDeposit {
  id: string;
  date: string;
  accountId: string;
  amount: number;
  /** Noted afterwards: already inside the balance typed in, so it didn't change the balance. */
  inBalance?: boolean;
  /** Interest paid by the bank: in the balance, but not money put aside. */
  interest?: boolean;
  /** Money already owned before (sale of a property, of an object…): paid in, but not new savings. */
  owned?: boolean;
}

export interface TaxBracket {
  id: string;
  rate: number;      // taux d'imposition de la tranche, en %
  limit: number;     // seuil de début de la tranche (cumulatif sur le revenu net imposable)
}

export type ProfessionalStatus = 'salarie' | 'micro_bnc' | 'micro_bic' | 'reel_controlee';

export interface AbattementConfig {
  rate: number;      // taux d'abattement (en %)
  min: number;       // plancher minimum forfaitaire (€) — 0 si non applicable
  max: number;       // plafond maximum (€) — 0 = illimité
  hasMin: boolean;   // un plancher minimum s'applique
  hasMax: boolean;   // un plafond maximum s'applique
  label: string;     // libellé affiché dans le simulateur
}

export interface TaxParams {
  brackets: TaxBracket[];
  abattements: Record<ProfessionalStatus, AbattementConfig>;
  /** Année d'imposition des paramètres (ex. 2026 = impôt 2026 sur les revenus 2025). */
  paramsYear?: number;
  decoteForfaitSeul: number;   // décote : forfait célibataire (€)
  decoteForfaitCouple: number; // décote : forfait couple (€)
  decoteTaux: number;          // décote : % de l'impôt brut retranché du forfait
  qfHalfPart?: number;         // quotient familial : avantage maximal par demi-part d'enfant (€)
  qfSoloParent?: number;       // quotient familial : avantage maximal de la part du 1er enfant d'un parent isolé (€)
  socialContrib: number;    // prélèvements sociaux sur revenus du capital (en %)
  socialContribFoncier?: number; // prélèvements sociaux sur revenus fonciers / plus-values immobilières (en %)
  perCapRate: number;       // plafond de déduction PER : % du revenu net
  perCapMin: number;        // plancher PER (€)
  perCapMax: number;        // plafond PER si < (PER_CAP_RATE × revenu)
  dons75Rate: number;       // taux de réduction dons Coluche (en %)
  dons75Cap: number;        // plafond dons Coluche (€)
  dons66Rate: number;       // taux de réduction dons 66% (en %)
  dons66CapRate: number;    // plafond dons 66% : % du revenu imposable
}

/** Target allocation (Vue d'ensemble): by asset type, by zone or by sector, one set of targets per view. */
export type AllocView = 'type' | 'zone' | 'secteur';
export interface AllocationGoal {
  view: AllocView;
  /** Targets in %, per view: category → share wanted (they add up to 100). */
  targets: Partial<Record<AllocView, Record<string, number>>>;
  /** Amount of the next contribution, to say where to put it. */
  nextAmount?: number;
}

/** Kind of a valuable object (collection, watch, physical gold…). */
export type ValuableCategory = 'Collection' | 'Montre' | 'Or / métal physique' | 'Véhicule' | 'Art' | 'Autre';

/** An object counted in net worth at its estimated resale value (Pokémon cards, a watch, gold coins…). */
export interface Valuable {
  id: string;
  name: string;
  category: ValuableCategory;
  /** Shelf of the showcase, when chosen by hand; missing: proposed from the name (see shelves.ts). */
  shelf?: string;
  /** Month of purchase (AAAA-MM), if known. */
  purchaseDate?: string;
  /** How many identical items (2 identical boxes…); missing = 1. Prices and estimates are per item. */
  quantity?: number;
  /** What was paid for one item, in euros (0 if unknown or received). */
  purchasePrice: number;
  /** Free note (where the estimate comes from…), shown when hovering the name. */
  note?: string;
  /** Estimates of the resale value of one item, oldest first: the last one is the current value. */
  estimates: { date: string; value: number }[];
}

/** Page « Avenir », tab Retraite: the user's answers and hypotheses. Euros of today, per month. */
export interface RetirementPlan {
  age?: number;
  /** Year `age` was typed, so that it follows the years. */
  ageYear?: number;
  leaveAge?: number; pension?: number; wanted?: number;
  /** Put aside per month for the retirement only (not all the savings of the budget). */
  monthly?: number;
  /** Accounts meant for the retirement: "savings:<id>", "broker:<id>", "plan:<id>" (missing: the PER and PERCO). */
  counts?: string[];
  /** `rate`: the middle scenario; the careful and the favourable ones are 2 points away until they are typed. */
  rate?: number; rateLow?: number; rateHigh?: number; inflation?: number; drawYears?: number;
  /** 2: the returns were typed since the start at 4, 6 and 8 % (December 2026); older ones, judged too high, are left aside. */
  ratesV?: 2;
}
/** Page « Avenir », tab Transmission. */
export interface EstatePlan {
  heirs?: 'enfant' | 'frere' | 'neveu' | 'autre'; count?: number;
  couple?: 'non' | 'marie' | 'pacse';
  /** The children are all of the couple. */
  common?: boolean;
  /** Share of the net worth that is the user's (%), the rest belongs to the partner. */
  share?: number;
  /** Who receives the life insurance and the PER. */
  insured?: 'conjoint' | 'heritiers';
}

export interface AppState {
  envelopes: EnvelopeAccount[];
  savingsAccounts: SavingsAccount[];
  realEstateAssets: RealEstateAsset[];
  /** Loans other than those of the properties (car, works, studies…): page « Crédits ». */
  loans?: ConsumerLoan[];
  /** Security reserve wanted, in months of expenses (page Épargne; 6 when missing). */
  reserveMonths?: number;
  retirement?: RetirementPlan;
  estate?: EstatePlan;
  /** Objets de valeur (collections, montres, or physique…), at their estimated value. */
  valuables?: Valuable[];
  savingsMatrix: SavingsMatrix;
  savingsGoal: number;
  /** Goal shown on the home page as a progress bar. */
  objective?: Objective;
  allocationGoal?: AllocationGoal;
  /** Dividends found by the app and set aside by the user: "envelopeId|ticker|exDate". */
  dividendsIgnored?: string[];
  transactions: Transaction[];
  holdings: Holding[];
  allocationTargets: AllocationTargets;
  monthlyIncome: number;
  snapshots: Snapshot[];
  snapshotHour: number;
  incomeSources: IncomeSource[];
  budgetExpenses: BudgetExpense[];
  budgetSavings: BudgetSaving[];
  budgetMonths: Partial<Record<number, BudgetMonthData>>;
  /** Since 1.9.50 a change in a month also holds for the next ones; lines left behind in a month before that were taken over once (`carryOldBudget`). */
  budgetCarried?: boolean;
  /** Last month (AAAA-MM) whose amounts, carried over from the month before, were said to be right. */
  budgetChecked?: string;
  brokerEnvelopes: BrokerEnvelope[];
  brokerOrders: BrokerOrder[];
  brokerTaxConfig: BrokerTaxConfigMap;
  brokerFeeProfiles: BrokerFeeProfileMap;
  dcaSchedules: DcaSchedule[];
  savingsDeposits: SavingsDeposit[];
  dividends?: DividendPayment[];
  realOps?: RealOp[];
  /** Category chosen by the user for a merchant, reused at the next import; key ending with « + » = money received only. */
  merchantRules?: Record<string, string>;
  /** Payments that come back: « à résilier » or « pas un abonnement », by payee (see subscriptions.ts). */
  subscriptionMarks?: Record<string, import('@/subscriptions').SubscriptionMark>;
  /** Alerts on subscriptions already read. */
  subscriptionSeen?: string[];
  /** Payments to check that the user called normal (see debitChecks.ts). */
  debitsSeen?: string[];
  taxParams: TaxParams;
  taxProfile?: TaxProfile;
  employeePlans?: EmployeePlan[];
  employeeMoves?: EmployeeMove[];
  customFixedCategories: string[];
  customVariableCategories: string[];
  /** 2 = the category names of budgetCategories.ts; absent = those used up to 1.9.49. */
  budgetCategories?: 2;
}

export interface MultiYearState {
  years: Record<number, AppState>;
  currentYear: number;
  /** True while the example data is shown. */
  demo?: boolean;
}
