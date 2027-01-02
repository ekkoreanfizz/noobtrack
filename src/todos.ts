import { isOpen } from '@/closeAccount';
import type { AppState } from '@/types';
import type { TabId } from '@/components/Sidebar';
import { computePositions } from '@/positions';
import { exposureOf, presetById, presetFor, isFund, UNKNOWN } from '@/exposure';
import { eur0 } from '@/format';
import { appliedRates, paramsForIncomeOf } from '@/rates';
import { perCollectifPaid } from '@/taxReturn';
import { perCapFor } from '@/taxReview';
import { claimed, computeIncomeTax } from '@/tax';
import { withRealCosts } from '@/workCosts';
import { readHousehold } from '@/household';
import { alertTitle, reviewSubscriptions } from '@/subscriptions';
import { checkTitle, reviewDebits } from '@/debitChecks';

export interface Todo {
  id: string;
  kind: 'warn' | 'info';
  title: string;
  detail: string;
  cta: string;
  go: TabId;
  /** Opens Réglages on « Général ». */
  auto?: boolean;
}

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** A contract statement comes every quarter: the next one is due when the last is over 3 months old. */
export function statementDue(lastIso: string, today = new Date()): boolean {
  const d = new Date(`${lastIso}T12:00:00`);
  d.setMonth(d.getMonth() + 3);
  d.setDate(d.getDate() + 7); // a week of margin before asking
  return today.getTime() > d.getTime();
}

/** Next run date of a monthly schedule. */
function nextRun(day: number, today: Date): Date {
  const d = new Date(today.getFullYear(), today.getMonth(), Math.min(day, 28));
  if (d.getTime() < new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) d.setMonth(d.getMonth() + 1);
  return d;
}

/**
 * What the next 1 000 € on a PER would take off this year's tax (less when the cap leaves less room). The payments already
 * typed count; `save` is 0 when there is no tax left to lower. Null without an income.
 */
export function perGain(state: Pick<AppState, 'taxProfile' | 'taxParams' | 'employeeMoves' | 'employeePlans'>, year: number): { pay: number; save: number } | null {
  const prof = state.taxProfile ?? {}, income = prof.income ?? 0;
  if (income <= 0) return null;
  const { params: standard } = paramsForIncomeOf(state.taxParams, year), { parts, household } = readHousehold(prof), params = withRealCosts(standard, prof, household.couple), status = prof.status ?? 'salarie', paid = (prof.perPayment ?? 0) + perCollectifPaid(state, year);
  const { cap } = perCapFor({ income, status, parts, household, perPayment: paid, perCapNotice: prof.perCapNotice, perUnused: prof.perUnused }, standard, appliedRates(), year), pay = Math.min(1000, Math.max(0, cap - paid));
  const tax = (x: number) => claimed(computeIncomeTax(income, params, status, parts, x, household).impotFinal);
  return { pay, save: pay > 0 ? Math.max(0, tax(paid) - tax(paid + pay)) : 0 };
}

/**
 * What deserves the user's attention, computed from their data only.
 * Each item says what to do and where.
 */
export function computeTodos(state: AppState, opts: { ratesToReview: number; /** Statements waiting in the « releves » folder. */ statements?: number; /** The month whose report is ready (AAAA-MM). */ report?: string | null }, today = new Date()): Todo[] {
  const out: Todo[] = [];
  if (opts.report) out.push({ id: 'report', kind: 'warn', title: `Ton bilan de ${MONTHS[Number(opts.report.slice(5)) - 1]} est prêt`.replace('de avril', 'd’avril').replace('de août', 'd’août').replace('de octobre', 'd’octobre'), detail: 'À lire, ou à enregistrer en PDF.', cta: 'Voir', go: 'bilan' });
  if (opts.statements) out.push({ id: 'folder', kind: 'warn', title: opts.statements > 1 ? `${opts.statements} relevés trouvés dans ton dossier` : 'Un relevé trouvé dans ton dossier', detail: 'Vérifie la lecture pour mettre ton contrat à jour.', cta: 'Vérifier', go: 'settings', auto: true });
  if (opts.ratesToReview > 0) {
    out.push({ id: 'rates', kind: 'warn', title: `Taux officiels : ${opts.ratesToReview} mise${opts.ratesToReview > 1 ? 's' : ''} à jour à valider`, detail: 'Livrets, barème ou plafonds : rien ne change sans ton accord.', cta: 'Voir', go: 'settings' });
  }

  // PER: year-end reminder, only when paying would really lower the tax (a PER without an income typed: the gain is not known).
  if (today.getMonth() >= 10) {
    const g = perGain(state, today.getFullYear());
    if (g && g.save >= 10) out.push({ id: 'per', kind: 'warn', title: `PER : ${eur0(g.pay)} versés = environ ${eur0(g.save)} d’impôt en moins`, detail: 'Si l’argent est encaissé avant le 31 décembre. Il est bloqué jusqu’à la retraite, sauf exceptions, et en principe imposé à la sortie.', cta: 'Voir', go: 'tax' });
    else if (!g && state.brokerEnvelopes.some((e) => isOpen(e) && e.kind === 'PER')) out.push({ id: 'per', kind: 'info', title: 'PER : verser avant le 31 décembre ?', detail: 'Saisis ton revenu dans Fiscalité : l’appli te dira si cela baisse ton impôt.', cta: 'Voir', go: 'tax' });
  }

  // Statements to import: a contract (AV, PER) whose last statement is over 3 months old (they come
  // every quarter), and the current account once a month when its statements are imported.
  for (const e of state.brokerEnvelopes.filter(isOpen)) {
    const last = (e.statements ?? []).map((st) => st.date).sort().pop();
    if (last && statementDue(last, today)) {
      out.push({ id: `statement-${e.id}`, kind: 'info', title: `${e.name} : nouveau relevé à importer`, detail: `Ton dernier relevé date du ${last.split('-').reverse().join('/')}. Importe le suivant pour mettre à jour le contrat.`, cta: 'Importer', go: 'investments' });
    }
  }
  const lastOp = (state.realOps ?? []).map((o) => o.date).sort().pop();
  if (lastOp) {
    const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const prevYm = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
    if (lastOp.slice(0, 7) < prevYm) {
      out.push({ id: 'bank-statement', kind: 'info', title: `Relevé de compte de ${MONTHS[prev.getMonth()]} à importer`, detail: 'Pour comparer tes vraies dépenses au budget et repérer tes abonnements.', cta: 'Importer', go: 'budget' });
    }
  }

  // Payments that stand out in the latest statements: taken twice, unknown, unusual amount.
  const { checks } = reviewDebits(state);
  if (checks.length) {
    out.push({ id: 'debits', kind: 'warn', title: checks.length === 1 ? checkTitle(checks[0]) : `${checks.length} prélèvements ou paiements à vérifier`, detail: checks.length === 1 ? 'À vérifier dans la page Budget.' : `${checks.slice(0, 3).map((c) => c.label).join(', ')}${checks.length > 3 ? '…' : '.'}`, cta: 'Vérifier', go: 'budget' });
  }

  // Subscriptions: a price rise, a new one, a yearly one coming back, one to cancel still charged.
  const { alerts } = reviewSubscriptions(state, today);
  if (alerts.length) {
    out.push({ id: 'subscriptions', kind: 'warn', title: alerts.length === 1 ? alertTitle(alerts[0]) : `Abonnements : ${alerts.length} points à regarder`, detail: alerts.length === 1 ? 'Le détail est dans la page Budget.' : `${alerts.slice(0, 3).map(alertTitle).join(', ')}${alerts.length > 3 ? '…' : '.'}`, cta: 'Voir', go: 'budget' });
  }

  // Lines without sector/country/composition, and compositions to double-check.
  const positions = computePositions(state).filter((p) => p.qty > 0);
  const incomplete: string[] = [];
  const toCheck: string[] = [];
  for (const p of positions) {
    const h = state.holdings.find((x) => x.ticker === p.ticker && x.envelopeId === p.envelopeId);
    if (h?.type === 'SCPI') continue;
    const e = exposureOf(h);
    if ((e.sectors[UNKNOWN] ?? 0) >= 50 || (e.countries[UNKNOWN] ?? 0) >= 50) incomplete.push(p.name);
    const preset = h && isFund(h) ? (presetById(h.exposure?.presetId) ?? (h.exposure ? undefined : presetFor(h))) : undefined;
    if (preset?.caveat) toCheck.push(p.name);
  }
  if (incomplete.length) {
    out.push({ id: 'incomplete', kind: 'warn', title: incomplete.length === 1 ? `${incomplete[0]} : secteur ou pays à renseigner` : `${incomplete.length} lignes à compléter`, detail: incomplete.length === 1 ? 'Sans ça, elle compte en « Non renseigné » dans tes répartitions.' : `${incomplete.slice(0, 3).join(', ')}${incomplete.length > 3 ? '…' : ''} comptent en « Non renseigné ».`, cta: 'Compléter', go: 'investments' });
  }
  for (const name of toCheck) {
    out.push({ id: `check-${name}`, kind: 'warn', title: `${name} : secteurs à vérifier`, detail: 'La fiche de l’indice ne relie pas clairement chaque secteur à son pourcentage.', cta: 'Vérifier', go: 'investments' });
  }

  // PEA without opening date: its tax treatment can't be shown.
  for (const env of state.brokerEnvelopes.filter((e) => isOpen(e) && (e.kind === 'PEA' || e.kind === 'PEA-PME') && !e.openedOn)) {
    out.push({ id: `pea-${env.id}`, kind: 'info', title: `${env.name} : date d’ouverture à renseigner`, detail: 'Elle décide si tes gains sont exonérés d’impôt (après 5 ans).', cta: 'Renseigner', go: 'investments' });
  }

  // Next scheduled payment.
  const next = (state.dcaSchedules ?? [])
    .filter((d) => d.active && d.frequency === 'monthly')
    .map((d) => ({ d, at: nextRun(d.dayOfMonth, today) }))
    .sort((a, b) => a.at.getTime() - b.at.getTime())[0];
  if (next) {
    const env = state.brokerEnvelopes.find((e) => e.id === next.d.envelopeId);
    out.push({ id: 'dca', kind: 'info', title: `Versement programmé ${env?.name ?? ''} · ${eur0(next.d.amount)}`.replace('  ', ' '), detail: `Prochain le ${next.at.getDate()} ${MONTHS[next.at.getMonth()]}`, cta: 'Voir', go: 'investments' });
  }

  // Employee savings never filled while the rest is.
  const hasData = state.savingsAccounts.length + state.brokerEnvelopes.length + state.realEstateAssets.length > 0;
  if (hasData && !(state.employeePlans ?? []).length) {
    out.push({ id: 'employee', kind: 'info', title: 'Épargne salariale : rien de renseigné', detail: 'PEE, PER collectif : ajoute tes plans pour un patrimoine complet.', cta: 'Ajouter', go: 'employeeSavings' });
  }
  return out;
}
