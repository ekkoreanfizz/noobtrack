import type { AppState, EmployeeMoveKind, EmployeePlanKind } from '@/types';

/** Total of the employee savings plans (balances of the last statements). */
export const employeeTotal = (s: AppState): number => (s.employeePlans ?? []).reduce((t, p) => t + (p.balance || 0), 0);

/**
 * Money taken out of the plans on the days kept by `inside`, what was paid from one plan into another set aside. It was
 * already owned: paid into a livret or an investment account, it is not new savings.
 */
export const employeeOut = (s: Pick<AppState, 'employeeMoves'>, inside: (date: string) => boolean): number =>
  Math.max(0, -(s.employeeMoves ?? []).filter((m) => (m.kind === 'retrait' || m.kind === 'versement') && inside(m.date)).reduce((t, m) => t + m.amount, 0));

export const PLAN_KINDS: { id: EmployeePlanKind; label: string; locked: string }[] = [
  { id: 'PEE', label: 'PEE (plan d’épargne entreprise)', locked: 'bloqué 5 ans (sauf cas de déblocage anticipé)' },
  { id: 'PER collectif', label: 'PER collectif (PERECO)', locked: 'bloqué jusqu’à la retraite (sauf cas prévus, comme l’achat de la résidence principale)' },
  { id: 'PERCO', label: 'PERCO (ancien plan retraite)', locked: 'bloqué jusqu’à la retraite (sauf cas prévus)' },
  { id: 'PEI', label: 'PEI (plan interentreprises)', locked: 'bloqué 5 ans (sauf cas de déblocage anticipé)' },
  { id: 'Autre', label: 'Autre', locked: 'selon le règlement du plan' },
];

export const MOVE_LABELS: Record<EmployeeMoveKind, string> = {
  versement: 'Ton versement',
  abondement: 'Abondement de l’employeur',
  interessement: 'Intéressement',
  participation: 'Participation',
  retrait: 'Retrait',
  frais: 'Frais de tenue de compte',
  releve: 'Solde mis à jour d’après le relevé',
};

/** Retirement plans (PER collectif, PERCO): employer top-up cap of 16 % of the PASS, else 8 %. */
export const isRetirementPlan = (k: EmployeePlanKind) => k === 'PER collectif' || k === 'PERCO';

/** Total of a plan's funds (units × value of one unit), rounded to the cent. */
export const fundsTotal = (funds: { units: number; unitValue: number }[]): number => +funds.reduce((s, f) => s + f.units * f.unitValue, 0).toFixed(2);

/**
 * A payment (amount > 0) or a withdrawal (amount < 0) put into or taken from one fund, at the value of
 * its unit: its number of units changes, never below 0. The other funds stay as they are.
 */
export function moveIntoFund<T extends { id: string; units: number; unitValue: number }>(funds: T[], fundId: string, amount: number): T[] {
  return funds.map((f) => (f.id !== fundId || !(f.unitValue > 0) ? f : { ...f, units: +Math.max(0, f.units + amount / f.unitValue).toFixed(4) }));
}
