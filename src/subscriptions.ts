import type { RealOp } from '@/types';
import { merchantKey, TRANSFER, INCOME } from '@/statementImport';

export interface Subscription { label: string; category: string; months: number; monthly: number; yearly: number; changed?: { month: string; from: number; to: number } }

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };

/**
 * Spending that comes back every month in the imported statements: same payee, one payment a month,
 * at least two months in a row, amounts within 10 % of each other (the last one may rise more). The last amount is the one counted.
 */
export function findSubscriptions(ops: RealOp[]): Subscription[] {
  const groups = new Map<string, RealOp[]>();
  for (const o of ops) {
    if (o.amount >= 0 || o.category === TRANSFER || o.category === INCOME) continue;
    const k = merchantKey(o.label);
    if (!k) continue;
    groups.set(k, [...(groups.get(k) ?? []), o]);
  }
  const out: Subscription[] = [];
  for (const list of groups.values()) {
    const byMonth = new Map<string, RealOp[]>();
    for (const o of list) byMonth.set(o.date.slice(0, 7), [...(byMonth.get(o.date.slice(0, 7)) ?? []), o]);
    if ([...byMonth.values()].some((m) => m.length > 1)) continue; // several a month: shopping, not a subscription
    const months = [...byMonth.keys()].sort();
    if (months.length < 2) continue;
    const idx = months.map((m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)));
    let run = 1, best = 1;
    for (let i = 1; i < idx.length; i++) { run = idx[i] - idx[i - 1] === 1 ? run + 1 : 1; best = Math.max(best, run); }
    if (best < 2) continue;
    const amounts = months.map((m) => -byMonth.get(m)![0].amount);
    const last = amounts[amounts.length - 1];
    const prev = amounts[amounts.length - 2];
    // Steady amounts; the last one may differ a bit more (a price rise).
    const before = amounts.slice(0, -1);
    const med = median(before);
    if (before.some((a) => Math.abs(a - med) > med * 0.1 + 0.01) || Math.abs(last - prev) > prev * 0.35) continue;
    const lastOp = byMonth.get(months[months.length - 1])![0];
    out.push({
      label: lastOp.label, category: lastOp.category, months: months.length, monthly: last, yearly: +(last * 12).toFixed(2),
      ...(Math.abs(last - prev) > 0.005 ? { changed: { month: months[months.length - 1], from: prev, to: last } } : {}),
    });
  }
  return out.sort((a, b) => b.monthly - a.monthly);
}
