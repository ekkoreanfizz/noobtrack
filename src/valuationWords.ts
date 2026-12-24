import type { Verdict } from '@/glance';
import type { Valuation } from '@/useValuation';
import { regularity, yearTotals } from '@/dividendStats';
import { growthOf, isBank, splitOf, twelveMonths, type Balance, type Mark, type ValuationData } from '@/valuation';

/** What can explain a price, and what calls for caution: sentences from fixed rules on the accounts. */
const p1 = (x: number) => `${x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}\u00a0%`;
const CCY: Record<string, string> = { EUR: '€', USD: '$', GBP: '£', JPY: '¥' };
/** A price in the currency of the listing, with only the decimals that matter for its size. */
export function money(x: number, ccy: string, d = Math.abs(x) >= 20 ? 0 : 2): string {
  return `${x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d })}\u00a0${ccy === 'GBp' ? 'pence' : CCY[ccy] ?? ccy}`;
}
/** The usual prices that fall in a zone of the chart. */
export const inZone = (marks: Mark[], lo: number, hi: number) => marks.filter((m) => m.price >= lo * 0.997 && m.price <= hi * 1.003);

/** An amount of the accounts, in billions or millions. */
export function big(x: number, ccy: string): string {
  const b = Math.abs(x) >= 1e9, v = x / (b ? 1e9 : 1e6);
  return `${v.toLocaleString('fr-FR', { minimumFractionDigits: b ? 1 : 0, maximumFractionDigits: b ? 1 : 0 })}\u00a0${b ? 'Md' : 'M'}${CCY[ccy] ?? `\u00a0${ccy}`}`;
}

export function reasons(data: ValuationData, price: number, divs: { date: string; amount: number }[], rate: number | null): { good: string[]; care: string[] } {
  const good: string[] = [], care: string[] = [], bank = isBank(data), ccy = data.accounts ?? '';
  const e = growthOf(data, 'eps');
  if (e) (e.pct >= 5 ? good : care).push(e.pct < 0 ? `Le bénéfice par action a baissé de ${p1(-e.pct)} par an de ${e.from} à ${e.to}.` : `Le bénéfice par action ${e.pct >= 5 ? 'a augmenté' : 'n’a augmenté que'} de ${p1(e.pct)} par an de ${e.from} à ${e.to}.`);
  const f = bank ? null : growthOf(data, 'fcf', 3);
  if (f && (f.pct < 60 && (f.pct >= 8 || f.pct < 3))) (f.pct >= 8 ? good : care).push(f.pct < 0 ? `L’argent disponible par action a baissé de ${p1(-f.pct)} par an de ${f.from} à ${f.to}.` : `L’argent disponible par action ${f.pct >= 8 ? 'a augmenté' : 'n’a augmenté que'} de ${p1(f.pct)} par an de ${f.from} à ${f.to}.`);
  const b = (data.balance ?? []).filter((x): x is Balance & { netDebt: number } => x.netDebt !== undefined), a = b[0], z = b.at(-1);
  if (!bank && z && z.netDebt <= 0) good.push('Elle a plus de trésorerie que de dettes.');
  else if (!bank && a && z && a !== z && a.netDebt > 0) {
    const k = z.netDebt / a.netDebt, years = `entre ${a.end.slice(0, 4)} et ${z.end.slice(0, 4)}`;
    if (k < 0.95) good.push(`La dette nette a baissé de ${big(a.netDebt, ccy)} à ${big(z.netDebt, ccy)} ${years}.`);
    if (k > 1.1) care.push(`La dette nette est passée de ${big(a.netDebt, ccy)} à ${big(z.netDebt, ccy)} ${years}.`);
  }
  const { years } = yearTotals(divs), r = regularity(years);
  if (r.cutYear !== null && r.cutYear >= new Date().getFullYear() - 5) care.push(`Le dividende a baissé en ${r.cutYear}.`);
  else if (years.length > 5 && r.noCutYears >= 5) good.push(`Le dividende n’a pas baissé depuis au moins ${r.noCutYears} ans.`);
  const eps = twelveMonths(data, 'eps')(Date.now());
  if (eps !== undefined && eps <= 0) care.push('L’entreprise perd de l’argent sur les 12 derniers mois connus.');
  else if (eps && rate !== null) { const y = (eps / price) * 100; (y >= rate ? good : care).push(`Le bénéfice rapporte ${p1(y)} du prix payé, ${y >= rate ? 'plus' : 'moins'} que l’État américain à 10 ans (${p1(rate)}).`); }
  return { good, care };
}
/** Buying a company for less than its current assets, all debts paid: 70 % of the difference at most. */
export function netNet(b: Balance | undefined, ccy: string): string | null {
  if (b?.currentAssets === undefined || b.liabilities === undefined) return null;
  const { currentAssets: c, liabilities: l } = b;
  return c <= l ? `l’actif circulant (${big(c, ccy)}) est inférieur aux dettes totales (${big(l, ccy)}). La règle « payer au plus 70\u00a0% de l’actif circulant net des dettes » ne peut donc pas s’appliquer ici.`
    : `l’actif circulant (${big(c, ccy)}) dépasse les dettes totales (${big(l, ccy)}) de ${big(c - l, ccy)}. La règle « payer au plus 70\u00a0% de cette différence » donne ${big((c - l) * 0.7, ccy)} pour toute l’entreprise.`;
}

/** The word already says « … son prix habituel »: the reason must not say it again. */
export const offRange = (word: string) => /(sous|dessus de) son prix habituel$/.test(word);

/** The price in the sheet « at a glance ». */
export function priceVerdict(v: Valuation): Verdict {
  if (v.status === 'loading') return { tone: 'none', word: 'Lecture…', why: 'lecture de 10 ans de comptes' };
  if (v.status === 'error') return { tone: 'none', word: 'Non lu', why: 'comptes ou cours illisibles pour le moment' };
  if (v.fund) return { tone: 'none', word: 'Fonds (ETF)', why: 'pas de bénéfice à lui, donc pas de prix habituel' };
  if (v.status === 'none' || !v.position) return { tone: 'none', word: 'Comptes non trouvés', why: 'pas de prix habituel à calculer' };
  return { tone: v.position.state === 'none' ? 'none' : 'info', word: v.position.word, why: offRange(v.position.word) ? splitOf(v.marks.filter((m) => m.on)) || v.position.why : v.position.why };
}

/**
 * The second reading of a title of « À regarder aujourd’hui »: where its price stands, and the zone of the chart it is in or
 * touches (2 %) with the usual prices that fall there. Beside the sign, which it never creates, sorts nor colours.
 */
export function secondReading(v: Valuation, zones: { lo: number; hi: number }[]): string | null {
  const p = v.position, price = v.daily.at(-1)?.close;
  if (v.status !== 'ok' || !p || !price) return null;
  if (p.state === 'none') return 'pas assez d’années de comptes pour situer le prix';
  const text = p.state === 'split' ? 'repères partagés sur son prix habituel' : offRange(p.word) ? p.why.replace(/, d’après.*/, '') : `${p.word[0].toLowerCase()}${p.word.slice(1)}, ${p.why.replace(/, d’après.*/, '')}`, z = zones.find((x) => price >= x.lo * 0.98 && price <= x.hi * 1.02);
  if (!z) return text;
  const found = inZone(v.marks.filter((m) => m.on), z.lo, z.hi).map((m) => `${m.name.toLowerCase()} à ${money(m.price, v.ccy)}`);
  return `${text} · ${price >= z.lo && price <= z.hi ? 'dans' : 'au contact de'} la zone ${money(z.lo, v.ccy)} – ${money(z.hi, v.ccy)}${found.length ? `, où tombe un prix habituel (${found.join(', ')})` : ', sans prix habituel dedans'}`;
}
