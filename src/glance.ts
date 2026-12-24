import type { Trend } from '@/chartTrends';
import { debtYears, piotroski, type YearFigures } from '@/company';
import type { LineDividend } from '@/dividendStats';
import { fr } from '@/format';

/** The sheet « at a glance »: one word and one reason for the chart, the company and the dividend (fixed rules, no advice). */
/** `info`: neither good nor bad (the price: dear is not « to avoid »). */
export type Tone = 'good' | 'mid' | 'bad' | 'none' | 'info';
export interface Verdict { tone: Tone; word: string; why: string }

export function chartVerdict(tr: Trend[], signals: string[]): Verdict {
  if (!tr.length) return { tone: 'none', word: 'Pas assez de cours', why: 'il faut au moins quelques mois de cours' };
  const up = tr.filter((t) => t.state === 'haussière').length, down = tr.filter((t) => t.state === 'baissière').length;
  const words = tr.map((t) => `${t.label.split(' ')[0].toLowerCase()} ${t.state === 'haussière' ? '↗' : t.state === 'baissière' ? '↘' : '→'}`).join(', ');
  const extra = signals[0] ? ` · ${signals[0]}` : '';
  if (up - down >= 2) return { tone: 'good', word: 'Bien orienté', why: `tendances ${words}${extra}` };
  if (down - up >= 2) return { tone: 'bad', word: 'Fragile', why: `tendances ${words}${extra}` };
  return { tone: 'mid', word: 'Mitigé', why: `tendances ${words}${extra}` };
}

export function companyVerdict(years: YearFigures[] | undefined, state: 'searching' | 'noisin' | 'loading' | 'error' | 'ok'): Verdict {
  if (state === 'searching') return { tone: 'none', word: 'Recherche de l’ISIN…', why: 'une minute au plus la première fois' };
  if (state === 'noisin') return { tone: 'none', word: 'Pas de code ISIN', why: 'il faut l’ISIN pour lire les comptes' };
  if (state === 'loading') return { tone: 'none', word: 'Lecture…', why: 'lecture des comptes officiels' };
  const last = years?.at(-1), prev = years?.at(-2);
  if (!last || !prev) return { tone: 'none', word: 'Comptes non trouvés', why: state === 'error' ? 'lecture impossible pour le moment' : 'pas de rapport européen lisible' };
  const p = piotroski(last, prev), dy = debtYears(last);
  const ratio = p.out ? p.score / p.out : 0;
  const debt = dy === undefined ? '' : dy === 0 ? ', sans dette nette' : `, dette ${fr(dy, 1)} an${dy >= 2 ? 's' : ''}`;
  const why = `note ${p.score}/${p.out}${debt}`;
  if (p.out < 6) return { tone: 'none', word: 'Chiffres incomplets', why };
  if (ratio < 0.45 || (dy !== undefined && dy > 4)) return { tone: 'bad', word: 'Fragile', why };
  if (ratio >= 0.7 && (dy === undefined || dy <= 4)) return { tone: 'good', word: 'Solide', why };
  return { tone: 'mid', word: 'Moyenne', why };
}

export function dividendVerdict(d: LineDividend | null): Verdict {
  if (!d) return { tone: 'none', word: 'Non lu', why: 'historique des dividendes non lu pour ce titre' };
  if (!d.yieldPct || d.perShare12 <= 0) return { tone: 'none', word: 'Pas de dividende', why: 'rien versé sur les 12 derniers mois' };
  const y = `rendement ${fr(d.yieldPct, 1)}\u00a0%`;
  const thisYear = new Date().getFullYear();
  if (d.cutYear !== null && d.cutYear >= thisYear - 3) return { tone: 'bad', word: 'Fragile', why: `${y}, baissé en ${d.cutYear}` };
  const hold = d.noCutYears >= 2 ? `, jamais baissé en ${d.noCutYears} ans` : '';
  if (d.yieldPct >= 2 && d.noCutYears >= 5) return { tone: 'good', word: 'Régulier', why: `${y}${hold}` };
  return { tone: 'mid', word: 'Correct', why: `${y}${hold}` };
}

const HORIZON: Record<string, string> = { 'Court terme': 'court terme', 'Moyen terme': 'moyen terme', 'Long terme': 'long terme' };
const join = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} et ${a[a.length - 1]}`);

/** The sheet in three sentences (chart, company, dividend), from the same fixed rules as the verdicts. */
export function sheetSummary(tr: Trend[], signals: string[], company: Verdict, dividend: Verdict, fund: boolean): string[] {
  const out: string[] = [];
  if (tr.length) {
    const by = (s: string) => tr.filter((t) => t.state === s).map((t) => HORIZON[t.label] ?? t.label.toLowerCase());
    const up = by('haussière'), down = by('baissière'), flat = by('neutre');
    const parts = [up.length && `haussière à ${join(up)}`, down.length && `baissière à ${join(down)}`, flat.length && `neutre à ${join(flat)}`].filter(Boolean) as string[];
    const all = up.length === tr.length ? 'Tendance haussière sur les trois horizons' : down.length === tr.length ? 'Tendance baissière sur les trois horizons' : `Tendance ${parts.join(', ')}`;
    out.push(`${all} (moyennes 20, 50 et 200 séances)${signals[0] ? ` ; aujourd’hui : ${signals[0]}` : ''}.`);
  }
  if (fund) out.push('C’est un fonds (ETF) : il n’a pas de comptes d’entreprise à lire, sa santé dépend de ce qu’il contient.');
  else if (company.tone !== 'none') out.push(`Entreprise ${company.word.toLowerCase()} d’après ses comptes officiels : ${company.why}.`);
  else out.push(`Entreprise : ${company.word.toLowerCase()} (${company.why}).`);
  if (dividend.tone !== 'none') out.push(`Dividende ${dividend.word.toLowerCase()} : ${dividend.why}.`);
  else out.push(`Dividende : ${dividend.word.toLowerCase()} (${dividend.why}).`);
  return out;
}
