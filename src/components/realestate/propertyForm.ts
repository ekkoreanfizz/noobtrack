import type { RealEstateAsset, RealEstateKind } from '@/types';
import { fr } from '@/format';
import { annuity, currentRemaining, hasLoan, loanStartOf } from '@/realEstate';

export const KINDS: RealEstateKind[] = ['Résidence principale', 'Investissement locatif', 'Résidence secondaire', 'Terrain', 'Local commercial', 'Autre'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « mai 2047 » */
export const monthName = (ym?: string | null) => (ym ? `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}` : '');
export const toNum = (v: string) => (v.trim() === '' ? 0 : Math.max(0, Number(v.replace(/\s/g, '').replace(',', '.')) || 0));
export const numStr = (v?: number) => (v ? String(v).replace('.', ',') : '');
/** « 264 000 », cents only when there are some. */
export const grouped = (v: number) => (v ? fr(v, Number.isInteger(v) ? 0 : 2) : '');
export const label = 'mb-1.5 block text-[12.5px] text-ink-muted';

/** What is typed for a property, as text. */
export type Form = {
  name: string; kind: RealEstateKind; estimatedValue: string; purchasePrice: string; purchaseDate: string;
  monthlyRent: string; monthlyCharges: string; hasLoan: boolean;
  loanInitialCapital: string; loanRate: string; loanDurationYears: string; loanStart: string;
  loanMonthlyPayment: string; loanMonthlyInsurance: string;
  fix: boolean; fixValue: string; fixDate: string;
};
export const emptyForm = (): Form => ({
  name: '', kind: 'Résidence principale', estimatedValue: '', purchasePrice: '', purchaseDate: '', monthlyRent: '', monthlyCharges: '', hasLoan: false,
  loanInitialCapital: '', loanRate: '', loanDurationYears: '', loanStart: '', loanMonthlyPayment: '', loanMonthlyInsurance: '', fix: false, fixValue: '', fixDate: '',
});
export const toForm = (a: RealEstateAsset): Form => ({
  name: a.name, kind: a.kind, estimatedValue: numStr(a.estimatedValue), purchasePrice: numStr(a.purchasePrice), purchaseDate: a.purchaseDate ?? '',
  monthlyRent: numStr(a.monthlyRent), monthlyCharges: numStr(a.monthlyCharges), hasLoan: hasLoan(a),
  loanInitialCapital: numStr(a.loanInitialCapital), loanRate: numStr(a.loanRate), loanDurationYears: a.loanDurationMonths ? numStr(+(a.loanDurationMonths / 12).toFixed(2)) : '',
  loanStart: loanStartOf(a) ?? '', loanMonthlyPayment: numStr(a.loanMonthlyPayment), loanMonthlyInsurance: numStr(a.loanMonthlyInsurance),
  fix: !!a.creditCheckpoint, fixValue: numStr(a.creditCheckpoint?.value), fixDate: a.creditCheckpoint?.date ?? '',
});

export const formMonths = (f: Form) => Math.round(toNum(f.loanDurationYears) * 12);
export const firstOfMonth = (today: Date) => `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;

/** The property as typed; `old`: the one being changed, whose former loans are kept. */
export function buildAsset(id: string, f: Form, today: Date, old?: RealEstateAsset): RealEstateAsset {
  const months = formMonths(f);
  const base: RealEstateAsset = {
    id, name: f.name.trim(), kind: f.kind, estimatedValue: toNum(f.estimatedValue), purchasePrice: toNum(f.purchasePrice),
    purchaseDate: f.purchaseDate || null, monthlyRent: f.kind === 'Investissement locatif' ? toNum(f.monthlyRent) : 0, monthlyCharges: toNum(f.monthlyCharges),
    loanInitialCapital: f.hasLoan ? toNum(f.loanInitialCapital) : 0, loanRate: f.hasLoan ? toNum(f.loanRate) : 0, loanDurationMonths: f.hasLoan ? months : 0,
    loanMonthlyPayment: f.hasLoan ? (toNum(f.loanMonthlyPayment) || +annuity(toNum(f.loanInitialCapital), toNum(f.loanRate), months).toFixed(2)) : 0,
    loanMonthlyInsurance: f.hasLoan ? toNum(f.loanMonthlyInsurance) : 0, remainingCredit: 0,
    ...(f.hasLoan ? { loanStart: (f.loanStart || f.purchaseDate).slice(0, 7) || undefined } : {}),
    ...(f.hasLoan && f.fix && f.fixValue.trim() ? { creditCheckpoint: { date: f.fixDate || firstOfMonth(today), value: toNum(f.fixValue) } } : {}),
    ...(f.hasLoan && old?.pastLoans?.length ? { pastLoans: old.pastLoans } : {}),
  };
  return { ...base, remainingCredit: currentRemaining(base, today) };
}

/** What is missing in the loan, or null. */
export function loanError(f: Form): string | null {
  if (!f.hasLoan || (f.fix && f.fixValue.trim())) return null;
  if (!(toNum(f.loanInitialCapital) > 0 && formMonths(f) > 0)) return 'Pour le crédit, indique au moins le montant emprunté et la durée.';
  if (!(f.loanStart || f.purchaseDate)) return 'Indique le mois de début du crédit.';
  return null;
}
