import { fr } from '@/format';
import type { BalanceAnswer } from '../server/balance';
import type { Sheet } from '../server/balanceSources';

/** « Son bilan » (Fiche › Entreprise): the lines of a balance sheet, put in a few boxes that add up to its total. */
export interface Part { label: string; v: number }
export interface Group { name: string; v: number; tone: 'gain' | 'cash' | 'brand' | 'accent-red' | 'accent-amber'; parts: Part[] }

const NB = '\u00a0', SIGN: Record<string, string> = { EUR: '€', USD: '$' };
/** « 5,40 Md€ », « 918 M€ ». */
export function amount(v: number, ccy: string): string {
  const u = SIGN[ccy] ?? `${NB}${ccy}`, m = v / 1e6, a = Math.abs(m);
  return a >= 999.5 ? `${fr(m / 1000, a >= 1e6 ? 0 : a >= 1e4 ? 1 : 2)}${NB}Md${u}` : `${fr(m, a < 10 ? 1 : 0)}${NB}M${u}`;
}

/** The known lines and what is left. Lines that do not fit in their total are not told: the total alone. */
function boxes(total: number, known: [string, number | undefined][]): Part[] {
  const parts = known.filter((x): x is [string, number] => (x[1] ?? 0) > 0).map(([label, v]) => ({ label, v })).sort((a, b) => b.v - a.v), left = total - parts.reduce((s, x) => s + x.v, 0), gap = Math.abs(total) * 0.005;
  if (!parts.length || left < -gap) return [{ label: 'Total', v: total }];
  return left > gap ? [...parts, { label: 'Autres', v: left }] : parts;
}

export function owns(s: Sheet): Group[] {
  const kept: [string, number | undefined][] = [['Usines, immeubles, matériel', s.property], ['Goodwill (rachats d’entreprises)', s.goodwill], [s.goodwill === undefined ? 'Goodwill, marques, brevets' : 'Marques, brevets, logiciels', s.intangibles]];
  // A bank or an insurer does not tell apart what turns into cash within a year.
  if (s.currentAssets === undefined) return [{ name: 'Tous ses biens', v: s.total, tone: 'cash', parts: boxes(s.total, [['Trésorerie', s.cash], ...kept]) }];
  const long = s.total - s.currentAssets;
  return [
    { name: 'Utilisable en moins d’un an', v: s.currentAssets, tone: 'gain' as const, parts: boxes(s.currentAssets, [['Trésorerie', s.cash], ['Stocks', s.inventory], ['Factures à encaisser', s.receivables]]) },
    { name: 'Gardé plus longtemps', v: long, tone: 'cash' as const, parts: boxes(long, kept) },
  ].filter((g) => g.v > 0);
}

export function owes(s: Sheet): Group[] {
  const own = s.equity + s.minority, debts = s.total - own;
  const mine: Group = { name: 'Son propre argent', v: own, tone: 'brand', parts: own > 0 ? [{ label: 'Capital et bénéfices gardés', v: own }] : [] };
  if (s.currentLiabilities === undefined) return [mine, { name: 'Toutes ses dettes', v: debts, tone: 'accent-amber', parts: boxes(debts, [['Emprunts', add(s.debtShort, s.debtLong)]]) }];
  const later = debts - s.currentLiabilities;
  return [mine,
    { name: 'À payer en moins d’un an', v: s.currentLiabilities, tone: 'accent-red' as const, parts: boxes(s.currentLiabilities, [['Fournisseurs', s.payables], ['Emprunts et loyers', s.debtShort]]) },
    { name: 'À payer plus tard', v: later, tone: 'accent-amber' as const, parts: boxes(later, [['Emprunts et loyers', s.debtLong]]) },
  ].filter((g, i) => i === 0 || g.v > 0);
}
const add = (a?: number, b?: number) => (a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0));

/** The three values and the past ones in euros, like the price shown at the top of the sheet. Null when they are not known. */
export function perShare(a: BalanceAnswer) {
  const { values: v, toEur: e, years = [], sheet } = a;
  if (!v || !e || !sheet) return null;
  const to = (x: number | null) => (x === null ? null : x * e);
  return { book: v.book * e, tangible: to(v.tangible), graham: to(v.graham), years: [...years, { end: sheet.end, book: v.book }].map((y) => ({ end: y.end, v: y.book * e })) };
}
