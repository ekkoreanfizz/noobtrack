import type { AppState, EmployeeMoveKind, EmployeePlanKind } from '@/types';

/** Total of the employee savings plans (balances of the last statements). */
export const employeeTotal = (s: AppState): number => (s.employeePlans ?? []).reduce((t, p) => t + (p.balance || 0), 0);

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
  releve: 'Solde mis à jour d’après le relevé',
};

/** Retirement plans (PER collectif, PERCO): employer top-up cap of 16 % of the PASS, else 8 %. */
export const isRetirementPlan = (k: EmployeePlanKind) => k === 'PER collectif' || k === 'PERCO';
