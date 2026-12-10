import type { AppState, OrderSide } from '@/types';
import { uid } from '@/format';
import { envFxRate } from '@/fx';

/**
 * Programmed contributions that are due today: each one adds its amount to the account's cash and
 * a "VERSEMENT" line to the history. Monthly: once a month from its day; weekly: every 7 days.
 */
export function runDueSchedules(p: AppState, today = new Date()): AppState {
  const todayStr = today.toISOString().slice(0, 10);
  const currentDay = today.getDate();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();

  {
    let changed = false;
    let newCash = p.brokerEnvelopes.map((e) => ({ ...e }));
    const newOrders = [...p.brokerOrders];
    const newSchedules = p.dcaSchedules.map((d) => {
      if (!d.active) return d;
      const env = p.brokerEnvelopes.find((e) => e.id === d.envelopeId);
      if (!env) return d;

      let shouldRun = false;
      if (d.frequency === 'monthly') {
        if (currentDay >= d.dayOfMonth) {
          if (!d.lastRun) {
            shouldRun = true;
          } else {
            const last = new Date(d.lastRun + 'T00:00:00');
            const lastMonth = last.getMonth();
            const lastYear = last.getFullYear();
            if (lastYear < currentYear || (lastYear === currentYear && lastMonth < currentMonth)) {
              shouldRun = true;
            }
          }
        }
      } else {
        if (!d.lastRun) {
          shouldRun = true;
        } else {
          const last = new Date(d.lastRun + 'T00:00:00');
          const daysSince = Math.floor((today.getTime() - last.getTime()) / 86400000);
          if (daysSince >= 7) shouldRun = true;
        }
      }

      if (shouldRun) {
        changed = true;
        newCash = newCash.map((e) =>
          e.id === d.envelopeId ? { ...e, cash: e.cash + d.amount } : e,
        );
        newOrders.push({
          id: uid(),
          date: todayStr,
          side: 'buy' as OrderSide,
          ticker: 'DCA',
          name: `Versement ${d.frequency === 'monthly' ? 'mensuel' : 'hebdo.'}`,
          qty: 1,
          ...(() => {
            const env = p.brokerEnvelopes.find((e) => e.id === d.envelopeId);
            if (env?.currency !== 'USD') return { price: d.amount };
            const rate = envFxRate(env);
            return { price: rate > 0 ? d.amount / rate : d.amount, currency: 'USD' as const, priceCcy: d.amount, fxRate: rate };
          })(),
          envelopeId: d.envelopeId,
          fees: 0,
          ttf: 0,
        });
        return { ...d, lastRun: todayStr };
      }
      return d;
    });

    if (!changed) return p;
    newOrders.sort((a, b) => b.date.localeCompare(a.date));
    return { ...p, brokerEnvelopes: newCash, brokerOrders: newOrders, dcaSchedules: newSchedules };
  }
}
