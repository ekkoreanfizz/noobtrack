import type { AppState, BrokerOrder, DcaSchedule } from '@/types';
import { isoLocal, uid } from '@/format';
import { envFxRate } from '@/fx';

/** At most this many payments caught up at once (two years of a monthly payment). */
const MAX_CATCH_UP = 24;

/**
 * Dates ('AAAA-MM-JJ') of the payments of a schedule that are due on `today` and not recorded yet.
 * Monthly: on its day of each month (the last day for a short month); weekly: every 7 days.
 * Months or weeks missed while the app was closed are caught up, each at its own date.
 * A schedule that never ran starts with the current period only (nothing is invented before).
 */
export function dueDates(d: Pick<DcaSchedule, 'frequency' | 'dayOfMonth' | 'lastRun'>, today = new Date()): string[] {
  const todayStr = isoLocal(today);
  const out: string[] = [];
  if (d.frequency === 'monthly') {
    const dayIn = (y: number, m: number) => Math.min(Math.max(1, d.dayOfMonth || 1), new Date(y, m + 1, 0).getDate());
    let y: number, m: number;
    if (d.lastRun) {
      const [ly, lm] = d.lastRun.split('-').map(Number);
      y = ly; m = lm; // month after the last run (lm is 1-based, so it is already the next month index)
      if (m === 12) { y += 1; m = 0; }
    } else {
      y = today.getFullYear(); m = today.getMonth();
    }
    while (out.length < MAX_CATCH_UP) {
      const date = isoLocal(new Date(y, m, dayIn(y, m)));
      if (date > todayStr) break;
      out.push(date);
      m += 1;
      if (m === 12) { y += 1; m = 0; }
    }
  } else {
    if (!d.lastRun) return [todayStr];
    const next = new Date(`${d.lastRun}T12:00:00`);
    while (out.length < MAX_CATCH_UP) {
      next.setDate(next.getDate() + 7);
      const date = isoLocal(next);
      if (date > todayStr) break;
      out.push(date);
    }
  }
  return out;
}

/**
 * Programmed contributions that are due: each one adds its amount to the account's cash and
 * a "VERSEMENT" line to the history, dated on its scheduled day.
 */
export function runDueSchedules(p: AppState, today = new Date()): AppState {
  let changed = false;
  let newCash = p.brokerEnvelopes.map((e) => ({ ...e }));
  const newOrders = [...p.brokerOrders];
  const newSchedules = p.dcaSchedules.map((d) => {
    if (!d.active) return d;
    const env = p.brokerEnvelopes.find((e) => e.id === d.envelopeId);
    if (!env) return d;
    const dates = dueDates(d, today);
    if (!dates.length) return d;
    changed = true;
    const total = d.amount * dates.length;
    newCash = newCash.map((e) => (e.id === d.envelopeId ? { ...e, cash: e.cash + total } : e));
    const rate = env.currency === 'USD' ? envFxRate(env) : 0;
    for (const date of dates) {
      const order: BrokerOrder = {
        id: uid(),
        date,
        side: 'buy',
        ticker: 'DCA',
        name: `Versement ${d.frequency === 'monthly' ? 'mensuel' : 'hebdo.'}`,
        qty: 1,
        price: env.currency === 'USD' && rate > 0 ? d.amount / rate : d.amount,
        ...(env.currency === 'USD' ? { currency: 'USD' as const, priceCcy: d.amount, fxRate: rate } : {}),
        envelopeId: d.envelopeId,
        fees: 0,
        ttf: 0,
      };
      newOrders.push(order);
    }
    return { ...d, lastRun: dates[dates.length - 1] };
  });

  if (!changed) return p;
  newOrders.sort((a, b) => b.date.localeCompare(a.date));
  return { ...p, brokerEnvelopes: newCash, brokerOrders: newOrders, dcaSchedules: newSchedules };
}
