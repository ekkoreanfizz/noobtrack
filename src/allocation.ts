import type { AllocView, AppState, Holding } from '@/types';
import { portfolioTotals } from '@/positions';
import { exposureOf, isFund, UNKNOWN } from '@/exposure';
import { employeeTotal } from '@/employee';
import { currentValue } from '@/valuables';
import { continentOf } from '@/continents';

export const ALLOC_VIEWS: { id: AllocView; label: string; scope: string }[] = [
  { id: 'type', label: 'Par type', scope: 'tout le patrimoine' },
  { id: 'zone', label: 'Par zone', scope: 'tes titres' },
  { id: 'secteur', label: 'Par secteur', scope: 'tes titres' },
];

/** Kind of asset of a line, from its name (a bond ETF, a euro fund, SCPI, gold), else shares. */
export function assetClass(h: Holding | undefined, name: string): string {
  const n = `${name} ${h?.name ?? ''}`.toLowerCase();
  if (/fonds? euros?|fonds g[ée]n[ée]ral|euro fund/.test(n)) return 'Fonds euros';
  // Unlisted funds (private equity, private debt): checked before bonds, a "private debt" fund is not a bond ETF.
  if (/\bfcpr\b|\bfcpi\b|\bfip\b|private (equity|value|debt|credit)|dette priv|capital.?investissement|non cot/.test(n)) return 'Non coté';
  if (/\bbond|oblig|aggregate|treasury|govt|gov\b|tr[ée]sor|mon[ée]taire|money market|\bcorp\b/.test(n)) return 'Obligations';
  if (/\bscpi\b|\bsci\b|\bopci\b|immobili|real estate|reit/.test(n)) return 'Immobilier';
  // Gold and other commodities, held through an ETC/ETF. Not the funds of mining or oil companies
  // ("Gold Miners", "Commodity Producers"): those hold shares.
  const shares = /miners?|mining|producers?|compan|equit|actions?\b|\bstocks?\b|oil (and|&) gas|energy/.test(n);
  if (!shares && /\bgold\b|\bor physique|\bor\b.*\b(etc|physique)\b|\bxau\b/.test(n)) return 'Or';
  if (!shares && /\bsilver\b|argent physique|\bxag\b|platin|palladium|\bcopper\b|cuivre|commodit|mati[eè]res? premi[eè]res|\bbrent\b|\bwti\b|crude|p[ée]trole/.test(n)) return 'Matières premières';
  if (h && !isFund(h) && h.sector === 'Immobilier') return 'Immobilier';
  return 'Actions';
}

/**
 * What there is today, category by category, for one view. "type" covers everything owned (net of
 * the loans); "zone" and "secteur" cover the lines held in the accounts (ETF spread over their index).
 */
export function currentAllocation(state: AppState, view: AllocView): { items: Map<string, number>; total: number } {
  const pf = portfolioTotals(state);
  const items = new Map<string, number>();
  const add = (k: string, v: number) => { if (v > 0.005) items.set(k, (items.get(k) ?? 0) + v); };
  const holdingOf = (t: string, env: string) => state.holdings.find((x) => x.ticker === t && x.envelopeId === env);
  if (view === 'type') {
    for (const p of pf.positions) add(assetClass(holdingOf(p.ticker, p.envelopeId), p.name), p.value);
    add('Liquidités', pf.totalCash);
    add('Livrets', state.savingsAccounts.reduce((s, a) => s + a.balance, 0));
    add('Épargne salariale', employeeTotal(state));
    add('Immobilier', state.realEstateAssets.reduce((s, a) => s + a.estimatedValue - (a.remainingCredit || 0), 0));
    // Physical gold joins the gold of the accounts; the other objects are their own category.
    for (const v of state.valuables ?? []) add(v.category === 'Or / métal physique' ? 'Or' : 'Objets de valeur', currentValue(v));
  } else {
    for (const p of pf.positions) {
      const e = exposureOf(holdingOf(p.ticker, p.envelopeId));
      for (const [k, pct] of Object.entries(view === 'zone' ? e.countries : e.sectors)) {
        const label = k === UNKNOWN ? 'Non renseigné' : view === 'zone' ? continentOf(k) : k;
        add(label, (p.value * pct) / 100);
      }
    }
  }
  const total = [...items.values()].reduce((s, v) => s + v, 0);
  return { items, total };
}

/**
 * Where to put the next contribution so as to get closer to the targets: the money goes to the
 * categories under their target, in proportion to what they lack (never a sale).
 */
export function nextContribution(items: Map<string, number>, total: number, targets: Record<string, number>, amount: number): { cat: string; amount: number }[] {
  if (!(amount > 0)) return [];
  const after = total + amount;
  const lacks = Object.entries(targets).map(([cat, pct]) => ({ cat, lack: Math.max(0, (pct / 100) * after - (items.get(cat) ?? 0)) })).filter((x) => x.lack > 0.005);
  const sum = lacks.reduce((s, x) => s + x.lack, 0);
  if (sum <= 0) return [];
  // More to fill than the contribution: shared in proportion. Less: each gets what it lacks, the rest follows the targets.
  const k = Math.min(1, amount / sum);
  const rest = Math.max(0, amount - sum);
  const out = new Map<string, number>(lacks.map((x) => [x.cat, x.lack * k]));
  if (rest > 0) for (const [cat, pct] of Object.entries(targets)) out.set(cat, (out.get(cat) ?? 0) + (rest * pct) / 100);
  return [...out].map(([cat, v]) => ({ cat, amount: Math.round(v) })).filter((x) => x.amount >= 1).sort((a, b) => b.amount - a.amount);
}

/** Gold and other commodities have no sector nor country: set apart from those two breakdowns, like cash. */
export const isCommodity = (h: Holding | undefined, name: string) => ['Or', 'Matières premières'].includes(assetClass(h, name));
