import type { RealOp } from '@/types';
import { opKey, type StatementOp } from '@/statementImport';

/** `same`: this very operation is already there. `alike`: the PDF and the CSV of a bank may write one operation differently. */
export type Known = 'same' | 'alike' | null;

const day = (iso: string) => Date.parse(`${iso}T12:00:00Z`) / 86_400_000;
const COMMON = new Set(['CARTE', 'PRLV', 'SEPA', 'INST', 'FACT', 'AVOIR', 'VIREMENT', 'RETRAIT']);
const words = (s: string) => new Set(s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z]+/).filter((w) => w.length > 3 && !COMMON.has(w)));
const share = (a: string, b: string) => { const w = words(b); return [...words(a)].some((x) => w.has(x)); };
/** Before several banks could be read, every statement came from Boursobank. */
const bankOf = (o: RealOp) => o.bank ?? 'Boursobank';

/**
 * Which operations of a statement are already in the budget. Each saved operation answers for one only:
 * two coffees at the same price on the same day stay two, even when the first was imported the week before.
 */
export function findKnown(st: { bank: string; file?: RealOp['file']; ops: StatementOp[] }, saved: RealOp[]): Known[] {
  const left = new Set(saved.filter((o) => bankOf(o) === st.bank));
  const take = (ok: (o: RealOp) => boolean) => { for (const o of left) if (ok(o)) { left.delete(o); return true; } return false; };
  const out: Known[] = st.ops.map((op) => (take((o) => o.key === opKey(op)) ? 'same' : null));
  const near = (op: StatementOp, o: RealOp, days: number) => o.file !== st.file && Math.round(o.amount * 100) === Math.round(op.amount * 100) && Math.abs(day(o.date) - day(op.date)) <= days;
  const pass = (ok: (op: StatementOp, o: RealOp) => boolean) => st.ops.forEach((op, i) => { if (!out[i] && take((o) => ok(op, o))) out[i] = 'alike'; });
  pass((op, o) => near(op, o, 4) && share(op.raw, o.raw));
  pass((op, o) => near(op, o, 0));
  return out;
}
