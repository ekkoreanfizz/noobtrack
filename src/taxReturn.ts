import type { AppState, TaxProfile } from '@/types';
import { yearsSince } from '@/envelopeTax';
import { realizedGains } from '@/realized';
import { paramsForIncomeOf } from '@/rates';
import { perMonthly } from '@/perAdvice';
import { realCosts } from '@/workCosts';

/** Box numbers of the 2026 return (income of 2025), read on impots.gouv.fr: to check again when the 2027 form is out (April 2027). */
export const BOXES_CHECKED_FOR = 2026;

export type ReturnField = 'income' | 'withheld' | 'perPayment' | 'dons75' | 'dons66' | 'homeHelp' | 'childcare' | 'union';
export interface ReturnLine {
  id: string;
  /** Box of the return; none when it depends on the case. */
  box?: string;
  title: string;
  help: string;
  /** Whole euros to write in the box; null when the app can't know it (« à lire »). */
  amount: number | null;
  /** Amount typed by the user: can be changed right here. */
  field?: ReturnField;
  /** The amount holds two people: to be split, so it is never copied as it is. */
  both?: boolean;
  /** Kept in the page although it is empty (a PER account exists): the amount is asked for. */
  toFill?: boolean;
}
export interface TaxReturn {
  todo: ReturnLine[];
  prefilled: ReturnLine[];
  nothing: { name: string; why: string }[];
  /** Amounts not mentioned at all yet: a way to add them. */
  addable: { field: ReturnField; label: string }[];
}

const TAX_FREE = new Set(['livretA', 'lep', 'ldds', 'livretJeune']);
const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}` : names[0]);

/** Voluntary payments of a year on a PER collectif: deducted like those of an individual PER (those on an old PERCO never are). */
export function perCollectifPaid(state: Pick<AppState, 'employeeMoves' | 'employeePlans'>, year: number): number {
  const ids = new Set((state.employeePlans ?? []).filter((p) => p.kind === 'PER collectif').map((p) => p.id));
  return (state.employeeMoves ?? []).filter((m) => m.kind === 'versement' && m.date.startsWith(String(year)) && ids.has(m.planId)).reduce((s, m) => s + m.amount, 0);
}

/** Year whose income is being declared: last year's until the end of June, if the app has it. */
export function declaredYear(years: number[], today = new Date()): number {
  const y = today.getFullYear();
  return today.getMonth() < 6 && years.includes(y - 1) ? y - 1 : y;
}

/** Tax profile of a new year: the household stays, the amounts paid during the past year do not. */
export function profileForNewYear(p?: TaxProfile): TaxProfile | undefined {
  if (!p) return p;
  const { status, parts, couple, children, soloParent, customParts, income, withheldRate, withheldMonthly, realCosts: costs } = p, monthly = perMonthly(p);
  return { status, parts, couple, children, soloParent, customParts, income, withheldRate, withheldMonthly,
    // Payments made every month go on.
    perMonthly: monthly, perPayment: monthly && monthly * 12,
    // The way to work stays too; the amounts of the past year do not.
    realCosts: costs && { km: costs.km, days: costs.days, cv: costs.cv, electric: costs.electric, salary: costs.salary } };
}

/**
 * What goes in the tax return for `year`. `state` is the current one (it holds every dated entry),
 * `prof` the tax profile of the declared year. Nothing is guessed: what the app can't know is « à lire ».
 */
export function taxReturn(state: AppState, prof: TaxProfile, couple: boolean, year: number): TaxReturn {
  const y = String(year), inYear = (d: string) => d.startsWith(y);
  const todo: ReturnLine[] = [], prefilled: ReturnLine[] = [], nothing: TaxReturn['nothing'] = [], addable: TaxReturn['addable'] = [];
  const envs = state.brokerEnvelopes;
  const typed = (v?: number) => (v && v > 0 ? Math.round(v) : 0);

  // PER
  const collectif = perCollectifPaid(state, year), per = Math.round((prof.perPayment ?? 0) + collectif);
  if (per > 0 || prof.perPayment !== undefined || envs.some((e) => e.kind === 'PER')) {
    todo.push({ id: 'per', box: couple ? '6NS · 6NT' : '6NS', title: 'Versements sur ton PER', field: 'perPayment', amount: per, toFill: per === 0, both: couple,
      help: `${couple ? '6NS pour tes versements, 6NT pour ceux de l’autre. ' : ''}${collectif > 0 ? `Dont ${Math.round(collectif).toLocaleString('fr-FR')}\u00a0€ sur ton PER collectif. ` : ''}Compare avec l’attestation de ton assureur.` });
  } else addable.push({ field: 'perPayment', label: 'Versement sur un PER' });

  // Gifts: the whole amount, the part above the 75 % cap is moved by the tax office itself.
  if (prof.dons75 !== undefined) todo.push({ id: 'dons75', box: '7UD', title: 'Dons d’aide aux personnes en difficulté', field: 'dons75', amount: typed(prof.dons75), toFill: !typed(prof.dons75), help: 'Restos du Cœur, Secours populaire… Mets le total, même au-delà du plafond. Garde les reçus.' });
  else addable.push({ field: 'dons75', label: 'Don d’aide aux personnes' });
  if (prof.dons66 !== undefined) todo.push({ id: 'dons66', box: '7UF', title: 'Autres dons', field: 'dons66', amount: typed(prof.dons66), toFill: !typed(prof.dons66), help: 'Associations et fondations d’intérêt général. Garde les reçus.' });
  else addable.push({ field: 'dons66', label: 'Autre don' });

  // Tax credits: the whole amount paid, the tax office applies the caps itself.
  const real = realCosts(prof, couple, paramsForIncomeOf(state.taxParams, year).params);
  const credit = (field: 'homeHelp' | 'childcare' | 'union', box: string, title: string, add: string, help: string) => {
    if (prof[field] !== undefined) todo.push({ id: field, box, title, field, amount: typed(prof[field]), toFill: !typed(prof[field]), both: couple && field === 'union', help });
    else addable.push({ field, label: add });
  };
  credit('homeHelp', '7DB', 'Aide à domicile', 'Aide à domicile', 'Le total payé moins les aides reçues. Souvent déjà rempli (Cesu, Pajemploi) : compare. Coche 7DQ si c’est la première année où tu emploies quelqu’un directement.');
  credit('childcare', '7GA', 'Garde des enfants de moins de 6 ans', 'Garde d’enfant', 'Hors de chez toi, sans les repas ni les aides reçues. Une case par enfant : 7GA, 7GB, 7GC… Partage le montant si tu en as plusieurs.');
  if (!real.better || couple) credit('union', couple ? '7AC · 7AE' : '7AC', 'Cotisation syndicale', 'Cotisation syndicale', `Le montant de ton reçu.${couple ? ' 7AC pour le déclarant 1, 7AE pour le déclarant 2. Pas pour celui qui déclare ses frais réels.' : ''}`);

  // Work expenses, when they beat the automatic 10 %
  const back = Math.round(prof.realCosts?.paidBack ?? 0);
  if (real.better) todo.push({ id: 'frais', box: '1AK', title: 'Frais réels', amount: Math.round(real.gross), help: `À la place des 10\u00a0% automatiques.${couple ? ' Case 1BK si tu es le déclarant 2.' : ''}${back > 0 ? ` Ajoute ${back.toLocaleString('fr-FR')}\u00a0€ remboursés par ton employeur à ton salaire, case ${couple ? '1AJ ou 1BJ' : '1AJ'}.` : ''} Joins le détail du calcul et garde les justificatifs.` });

  // Ordinary accounts: sales and dividends
  const ctos = new Set(envs.filter((e) => e.kind === 'CTO').map((e) => e.id));
  const sales = realizedGains(state, year).lines.filter((l) => ctos.has(l.envelopeId));
  const net = Math.round(sales.reduce((s, l) => s + l.gain, 0));
  if (net > 0) todo.push({ id: 'gains', box: '3VG', title: 'Gains de tes ventes sur le compte-titres', amount: net, help: `Ventes de ${year}, gains moins pertes. Le chiffre de la banque fait foi : prends celui de son relevé fiscal.` });
  if (net < 0) todo.push({ id: 'pertes', box: '3VH', title: 'Pertes de tes ventes sur le compte-titres', amount: -net, help: `Ventes de ${year}, pertes moins gains. À déclarer pour les déduire de tes gains des 10 prochaines années. Compare avec le relevé fiscal de ta banque.` });
  const divs = (state.dividends ?? []).some((d) => ctos.has(d.envelopeId) && inYear(d.date));

  // Withdrawals from the PEA and the assurance vie (only those noted in the app)
  const withdrawn = (id: string) => state.brokerOrders.filter((o) => o.envelopeId === id && (o.ticker === 'DEPOT' || o.ticker === 'DCA') && inYear(o.date) && (o.side === 'sell' || /^retrait/i.test(o.name)));
  for (const e of envs) {
    if (e.kind === 'CTO') { if (!sales.length && !divs) nothing.push({ name: e.name, why: `ni vente ni dividende noté en ${year}` }); continue; }
    if (e.kind === 'PER') continue;
    const out = withdrawn(e.id);
    if (!out.length) { nothing.push({ name: e.name, why: `aucun retrait noté en ${year}` }); continue; }
    if (e.kind === 'Assurance Vie') { prefilled.push({ id: `av-${e.id}`, title: `Retrait de ${e.name}`, amount: null, help: 'La case dépend de l’âge du contrat : elle est écrite sur le relevé fiscal de ton assureur, avec le montant.' }); continue; }
    const ages = out.map((o) => yearsSince(e.openedOn, new Date(`${o.date.slice(0, 10)}T12:00:00`)));
    if (ages.every((a) => a !== null && a >= 5)) nothing.push({ name: e.name, why: 'retrait après 5 ans : gains non imposés' });
    else todo.push({ id: `pea-${e.id}`, box: '3VT', title: `Retrait de ton ${e.name}`, amount: null, help: `${ages.includes(null) ? 'Seulement si ton premier versement a moins de 5 ans. ' : 'Le plan a moins de 5 ans. '}Le gain à écrire est sur le relevé fiscal de ta banque.` });
  }

  // Rents
  const rented = (state.realEstateAssets ?? []).filter((a) => a.monthlyRent > 0);
  if (rented.length) todo.push({ id: 'loyers', title: `Loyers de ${list(rented.map((a) => a.name))}`, amount: null, help: `Loyers reçus en ${year}. Loué vide : case 4BE jusqu’à 15 000\u00a0€ par an, sinon formulaire 2044. Loué meublé : formulaire 2042 C PRO.` });

  // Income
  const status = prof.status ?? 'salarie';
  if (status === 'salarie') {
    prefilled.push({ id: 'salaires', box: couple ? '1AJ · 1BJ' : '1AJ', title: 'Salaires', field: 'income', amount: typed(prof.income), toFill: !typed(prof.income), both: couple,
      help: couple ? '1AJ pour toi, 1BJ pour l’autre : le « net imposable » de chaque fiche de paie de décembre.' : 'Le total « net imposable » de toute l’année, sur ta fiche de paie de décembre (ni un seul mois, ni le net versé).' });
    prefilled.push({ id: 'preleve', box: couple ? '8HV · 8IV' : '8HV', title: 'Impôt déjà prélevé sur ton salaire', field: 'withheld', amount: typed(prof.withheld), toFill: !typed(prof.withheld), both: couple, help: 'Le cumul « impôt prélevé à la source » de la même fiche de paie.' });
  } else todo.unshift({ id: 'activite', title: 'Revenus de ton activité', amount: null, help: status === 'reel_controlee' ? 'Le résultat de ta déclaration professionnelle, à reporter sur le formulaire 2042 C PRO.' : 'Sur le formulaire 2042 C PRO. En micro, écris ton chiffre d’affaires : l’abattement est appliqué par les impôts.' });
  if (divs) prefilled.push({ id: 'dividendes', box: '2DC', title: 'Dividendes de ton compte-titres', amount: null, help: 'Le montant avant impôt est sur le relevé fiscal de ta banque : l’appli ne connaît que le net reçu.' });

  // Savings accounts
  const saved = state.savingsAccounts.filter((a) => a.balance > 0);
  const free = saved.filter((a) => a.presetKey && TAX_FREE.has(a.presetKey)), taxed = saved.filter((a) => !a.presetKey || !TAX_FREE.has(a.presetKey));
  if (taxed.length) prefilled.push({ id: 'interets', box: '2TR', title: `Intérêts de ${list(taxed.map((a) => a.name))}`, amount: null, help: `Le montant est sur le relevé fiscal de ta banque.${taxed.some((a) => a.presetKey === 'pel' || a.presetKey === 'cel') ? ' Rien à déclarer pour un CEL ou un PEL ouvert avant 2018 (PEL de moins de 12 ans).' : ''}` });
  if (free.length) nothing.push({ name: free.map((a) => a.name).join(', '), why: 'intérêts sans impôt' });
  return { todo, prefilled, nothing, addable };
}

/** Ticked with this very amount: if the amount changes afterwards, the line has to be done again. */
export const lineMark = (l: ReturnLine): number => l.amount ?? -1;
export const isDone = (l: ReturnLine, declared?: Record<string, number>): boolean => !l.toFill && declared?.[l.id] === lineMark(l);
