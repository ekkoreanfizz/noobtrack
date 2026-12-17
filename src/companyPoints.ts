import { debtYears, marginOf, type YearFigures } from '@/company';
import { fr } from '@/format';

/** Strong and weak points written by fixed rules from the annual figures (oldest year first). */
export function companyPoints(years: YearFigures[]): { strong: string[]; weak: string[] } {
  const strong: string[] = [], weak: string[] = [];
  const last = years.at(-1), prev = years.at(-2);
  if (!last) return { strong, weak };
  const pct = (x: number) => `${fr(x * 100, 1)}\u00a0%`;
  // Sales: years in a row of growth, and the yearly pace over the period.
  const rev = years.filter((y) => typeof y.revenue === 'number');
  let up = 0;
  for (let i = rev.length - 1; i > 0 && rev[i].revenue! > rev[i - 1].revenue!; i--) up++;
  if (rev.length >= 3) {
    const k = rev.length - 1, cagr = (rev[k].revenue! / rev[0].revenue!) ** (1 / k) - 1;
    if (up >= 3) strong.push(`Ventes en hausse ${up} années de suite (${cagr >= 0 ? '+' : '−'}${fr(Math.abs(cagr) * 100, 1)}\u00a0% par an)`);
    else if (cagr < 0) weak.push(`Ventes en baisse sur la période (−${fr(Math.abs(cagr) * 100, 1)}\u00a0% par an)`);
  }
  if (prev && typeof last.revenue === 'number' && typeof prev.revenue === 'number' && last.revenue < prev.revenue) weak.push(`Ventes en recul sur 1 an (${fr((last.revenue / prev.revenue - 1) * 100, 1)}\u00a0%)`);
  const m = marginOf(last), mp = prev ? marginOf(prev) : undefined;
  if (m !== undefined) {
    if (m >= 0.15) strong.push(`Marge d’exploitation élevée : ${pct(m)} des ventes`);
    else if (m < 0.05) weak.push(`Marge d’exploitation faible : ${pct(m)} des ventes`);
    if (mp !== undefined && m < mp - 0.005) weak.push(`Marge en recul sur 1 an (${pct(mp)} → ${pct(m)})`);
    if (mp !== undefined && m > mp + 0.005) strong.push(`Marge en hausse sur 1 an (${pct(mp)} → ${pct(m)})`);
  }
  const d = debtYears(last);
  if (d !== undefined) {
    if (d === 0) strong.push('Plus de trésorerie que de dettes');
    else if (d < 2) strong.push(`Dette faible : ${fr(d, 1)} an de bénéfice d’exploitation (avant amortissements) pour la rembourser`);
    else if (d > 4) weak.push(`Dette lourde : ${fr(d, 1)} ans de bénéfice d’exploitation (avant amortissements) pour la rembourser`);
  }
  if (typeof last.cfo === 'number' && typeof last.netIncome === 'number') {
    if (last.netIncome > 0 && last.cfo > last.netIncome) strong.push('Encaisse plus d’argent que son bénéfice comptable');
    if (last.cfo < 0) weak.push('L’activité a consommé de l’argent sur la dernière année');
  }
  if (typeof last.netIncome === 'number' && last.netIncome < 0) weak.push('En perte sur la dernière année');
  if (typeof last.currentAssets === 'number' && typeof last.currentLiabilities === 'number' && last.currentAssets < last.currentLiabilities) weak.push('Ce qu’elle a à moins d’un an ne couvre pas ce qu’elle doit à moins d’un an');
  const eps = years.filter((y) => typeof y.eps === 'number' && y.eps > 0);
  if (eps.length >= 3) {
    const k = eps.length - 1, g = (eps[k].eps! / eps[0].eps!) ** (1 / k) - 1;
    if (g >= 0.05) strong.push(`Bénéfice par action en hausse de ${fr(g * 100, 1)}\u00a0% par an`);
    if (g < -0.05) weak.push(`Bénéfice par action en baisse de ${fr(Math.abs(g) * 100, 1)}\u00a0% par an`);
  }
  return { strong, weak };
}
