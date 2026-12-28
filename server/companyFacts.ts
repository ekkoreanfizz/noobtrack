/**
 * Annual figures of a company read from its official report in xBRL-JSON (ESEF reports on filings.xbrl.org).
 * Format checked on a real report (Air Liquide 2024): `facts` = { id: { value: "27607600000.0", decimals,
 * dimensions: { concept: "ifrs-full:…", entity, period: "2023-01-01T00:00:00/2024-01-01T00:00:00", unit: "iso4217:EUR" } } }.
 * A period ends at midnight, so its last day is the day before. Facts with other dimensions (segments…) are left out.
 */
export interface YearFigures {
  /** Last day of the financial year (yyyy-mm-dd). */
  end: string;
  revenue?: number; grossProfit?: number; opIncome?: number; netIncome?: number; profit?: number;
  assets?: number; equity?: number; currentAssets?: number; currentLiabilities?: number; liabilities?: number; noncurrentLiabilities?: number;
  cash?: number; cfo?: number; eps?: number; debtLong?: number; debtShort?: number; leaseLong?: number; leaseShort?: number; retained?: number; da?: number;
  /** Year end of the report the profit per share was read in: it counts the free shares given up to then. */
  epsFrom?: string;
}
type Key = Exclude<keyof YearFigures, 'end' | 'epsFrom'>;
/** Concepts read for each figure, the first one found wins. */
const CONCEPTS: Record<Key, string[]> = {
  revenue: ['Revenue', 'RevenueFromContractsWithCustomers'],
  grossProfit: ['GrossProfit'],
  opIncome: ['ProfitLossFromOperatingActivities'],
  netIncome: ['ProfitLossAttributableToOwnersOfParent', 'ProfitLoss'],
  profit: ['ProfitLoss'],
  assets: ['Assets'],
  equity: ['Equity'],
  currentAssets: ['CurrentAssets', 'CurrentAssetsOtherThanAssetsOrDisposalGroupsClassifiedAsHeldForSaleOrAsHeldForDistributionToOwners'],
  currentLiabilities: ['CurrentLiabilities', 'CurrentLiabilitiesOtherThanLiabilitiesIncludedInDisposalGroupsClassifiedAsHeldForSale'],
  liabilities: ['Liabilities'],
  noncurrentLiabilities: ['NoncurrentLiabilities'],
  cash: ['CashAndCashEquivalents'],
  cfo: ['CashFlowsFromUsedInOperatingActivities'],
  eps: ['BasicEarningsLossPerShare'],
  debtLong: ['LongtermBorrowings', 'NoncurrentBorrowings', 'NoncurrentPortionOfNoncurrentBorrowings'],
  debtShort: ['CurrentBorrowingsAndCurrentPortionOfNoncurrentBorrowings'],
  leaseLong: ['NoncurrentLeaseLiabilities'],
  leaseShort: ['CurrentLeaseLiabilities'],
  retained: ['RetainedEarnings'],
  da: ['DepreciationAndAmortisationExpense', 'AdjustmentsForDepreciationAndAmortisationExpense', 'DepreciationAmortisationAndImpairmentLossReversalOfImpairmentLossRecognisedInProfitOrLoss'],
};
/** Without a single line for the debt, its parts are added up: the first group with a line in the report wins, so that nothing counts twice. */
const PARTS: Partial<Record<Key, string[][]>> = {
  // Vinci: bonds on one line, the other loans on another.
  debtLong: [['NoncurrentPortionOfNoncurrentBondsIssued', 'NoncurrentPortionOfNoncurrentLoansReceived', 'NoncurrentPortionOfNoncurrentNotesAndDebenturesIssued', 'NoncurrentPortionOfNoncurrentCommercialPapersIssued', 'NoncurrentPortionOfOtherNoncurrentBorrowings']],
  debtShort: [
    // Saint-Gobain: the part of the long loans due within the year is apart from the short loans.
    ['ShorttermBorrowings', 'CurrentPortionOfLongtermBorrowings'],
    ['CurrentBondsIssuedAndCurrentPortionOfNoncurrentBondsIssued', 'CurrentLoansReceivedAndCurrentPortionOfNoncurrentLoansReceived', 'CurrentNotesAndDebenturesIssuedAndCurrentPortionOfNoncurrentNotesAndDebenturesIssued', 'CurrentCommercialPapersIssuedAndCurrentPortionOfNoncurrentCommercialPapersIssued', 'OtherCurrentBorrowingsAndCurrentPortionOfOtherNoncurrentBorrowings'],
    // Schneider puts its « dettes financières courantes » under this wider name: last resort only.
    ['OtherCurrentFinancialLiabilities'],
  ],
};
const PART_NAMES = new Set(Object.values(PARTS).flat(2));
const DURATION: Key[] = ['revenue', 'grossProfit', 'opIncome', 'netIncome', 'profit', 'cfo', 'eps', 'da'];

interface Fact { value?: string | number | null; dimensions?: Record<string, string> }
const dayBefore = (iso: string) => { const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`); if (iso.length > 10 && !iso.endsWith('T00:00:00')) return iso.slice(0, 10); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
const days = (a: string, b: string) => (Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 864e5;

/** Figures of every year a report gives (its own year and the year before, for comparison), and its currency. */
export function parseReport(json: unknown): { years: YearFigures[]; currency: string | null } {
  const facts = Object.values(((json as { facts?: Record<string, Fact> } | null)?.facts) ?? {});
  const rows = new Map<string, YearFigures>();
  const ccy = new Map<string, number>();
  const found = new Map<string, number>();
  const parts = new Map<string, Map<string, number>>();
  for (const f of facts) {
    const dim = f.dimensions ?? {};
    if (Object.keys(dim).some((k) => !['concept', 'entity', 'period', 'unit'].includes(k))) continue;
    const name = (dim.concept ?? '').replace(/^ifrs-full:/, '');
    if (name === dim.concept) continue;
    const v = Number(f.value);
    if (!Number.isFinite(v) || !dim.period) continue;
    const [a, b] = dim.period.split('/');
    let end: string;
    if (b) { const len = days(a, b); if (len < 330 || len > 400) continue; end = dayBefore(b); } else end = dayBefore(a);
    if (!b && PART_NAMES.has(name)) {
      const of = parts.get(end) ?? new Map<string, number>();
      if (!of.has(name)) of.set(name, v);
      parts.set(end, of);
    }
    for (const key of Object.keys(CONCEPTS) as Key[]) {
      const rank = CONCEPTS[key].indexOf(name);
      if (rank < 0 || DURATION.includes(key) !== !!b) continue;
      const id = `${end}|${key}`;
      if (found.has(id) && found.get(id)! <= rank) continue;
      found.set(id, rank);
      const row = rows.get(end) ?? { end };
      row[key] = key === 'da' ? Math.abs(v) : v;
      rows.set(end, row);
      const m = /^iso4217:([A-Z]{3})$/.exec(dim.unit ?? '');
      if (m) ccy.set(m[1], (ccy.get(m[1]) ?? 0) + 1);
    }
  }
  for (const [end, of] of parts) for (const key of Object.keys(PARTS) as Key[]) {
    const row = rows.get(end), group = PARTS[key]!.find((names) => names.some((x) => of.has(x)));
    if (row && group && row[key] === undefined) row[key] = group.reduce((sum, x) => sum + (of.get(x) ?? 0), 0);
  }
  // Only the year ends that have a result of the year (not a stray balance date).
  const years = [...rows.values()].filter((r) => r.revenue !== undefined || r.netIncome !== undefined).sort((x, y) => x.end.localeCompare(y.end));
  const currency = [...ccy.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null;
  return { years, currency };
}

/** Several reports into one series: a later report wins for the years it gives (restated figures), gaps filled by the earlier ones. */
export function mergeReports(reports: YearFigures[][]): YearFigures[] {
  const byEnd = new Map<string, YearFigures>();
  for (const yrs of reports) for (const y of yrs.map((x) => (x.eps === undefined ? x : { ...x, epsFrom: yrs.at(-1)!.end }))) byEnd.set(y.end, { ...(byEnd.get(y.end) ?? {}), ...Object.fromEntries(Object.entries(y).filter(([, v]) => v !== undefined)) } as YearFigures);
  return [...byEnd.values()].sort((a, b) => a.end.localeCompare(b.end));
}
