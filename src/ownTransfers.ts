import type { RealOp } from '@/types';
import { TRANSFER, UNSORTED } from '@/statementImport';

const day = (iso: string) => Date.parse(`${iso}T12:00:00Z`) / 86_400_000;
/** Every statement came from Boursobank before several banks could be read. */
const bankOf = (o: RealOp) => o.bank ?? 'Boursobank';
const isTransfer = (o: RealOp) => /^VIR(EMENT)?\b/i.test(o.raw.trim());
/** Money that leaves by card or direct debit for an account in the other bank ("CB BOURSORAMA"). */
const names = (o: RealOp, bank: string) => (/^Bourso/.test(bank) ? /BOURSO/i : /^Caisse/.test(bank) ? /CAISSE D.?EPARGNE|\bCEIDF\b/i : new RegExp(bank.replace(/[^a-z0-9 ]/gi, '.'), 'i')).test(o.raw);

/**
 * Money moved between the user's own accounts in two banks: what leaves one comes into the other, to the cent, within 3 days.
 * Only operations nobody sorted as an expense or an income; each one answers for one only, the closest dates first. Ids of both sides.
 */
export function ownTransfers(ops: RealOp[]): Set<string> {
  const free = ops.filter((o) => o.category === TRANSFER || o.category === UNSORTED);
  const into = new Map<number, RealOp[]>();
  for (const o of free) if (o.amount > 0) { const c = Math.round(o.amount * 100); into.set(c, [...(into.get(c) ?? []), o]); }
  const pairs: { out: RealOp; in: RealOp; gap: number }[] = [];
  for (const out of free) if (out.amount < 0) for (const i of into.get(Math.round(-out.amount * 100)) ?? []) {
    const gap = Math.abs(day(i.date) - day(out.date));
    if (gap <= 3 && bankOf(i) !== bankOf(out) && ((isTransfer(out) && isTransfer(i)) || names(out, bankOf(i)) || names(i, bankOf(out)))) pairs.push({ out, in: i, gap });
  }
  const own = new Set<string>();
  for (const p of pairs.sort((a, b) => a.gap - b.gap)) if (!own.has(p.out.id) && !own.has(p.in.id)) { own.add(p.out.id); own.add(p.in.id); }
  return own;
}

/** After new operations: a side left to sort would count as an expense, so it goes with the transfers. */
export function settleOwn(ops: RealOp[]): RealOp[] {
  const own = ownTransfers(ops);
  return ops.some((o) => own.has(o.id) && o.category === UNSORTED) ? ops.map((o) => (own.has(o.id) && o.category === UNSORTED ? { ...o, category: TRANSFER } : o)) : ops;
}
