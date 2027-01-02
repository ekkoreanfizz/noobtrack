import type { AppState, BrokerEnvelope, BrokerOrder } from '@/types';
import { fromStatements, supportTicker } from '@/contractApply';
import { dailyPerformance, type DailyCloses, type DailyResult } from '@/dailyPerformance';
import { ISIN_SHAPE } from '@/insurerQuotes';
import type { Flow } from '@/returnRate';

/**
 * Day-by-day curve of an assurance vie / PER read from the insurer's statements. Nothing is known before the first one;
 * from then on, the units held are known, and its funds listed on the stock exchange have a close every day.
 * At each new statement, what the closes did not say (fees, switches on the way, funds that are not listed) is put right.
 */
const sorted = (e: BrokerEnvelope) => [...(e.statements ?? [])].sort((a, b) => a.date.localeCompare(b.date));

/** The units each statement adds or takes off, as lines « already held »: counted at the close of that day. */
export function statementOrders(e: BrokerEnvelope): BrokerOrder[] {
  const out: BrokerOrder[] = [], held = new Map<string, { qty: number; price: number; name: string }>();
  for (const st of sorted(e)) {
    const now = new Map<string, { qty: number; price: number; name: string }>();
    for (const l of st.lines) if (l.units > 0 && l.value > 0) {
      const t = supportTicker(l).toUpperCase(), same = now.get(t);
      now.set(t, { qty: (same?.qty ?? 0) + l.units, price: l.value / l.units, name: l.name });
    }
    for (const t of new Set([...held.keys(), ...now.keys()])) {
      const a = held.get(t), b = now.get(t), d = (b?.qty ?? 0) - (a?.qty ?? 0);
      if (Math.abs(d) > 1e-9) out.push({ id: `${e.id}|${st.date}|${t}`, date: st.date, side: d > 0 ? 'buy' : 'sell', ticker: t, name: (b ?? a)!.name, qty: Math.abs(d), price: (b ?? a)!.price, envelopeId: e.id, fees: 0, ttf: 0, initial: true });
    }
    held.clear();
    for (const [t, l] of now) held.set(t, l);
  }
  return out;
}

/** Orders for the performance curves: those noted, and those read from the statements. */
export function curveOrders(s: Pick<AppState, 'brokerOrders' | 'brokerEnvelopes'>): BrokerOrder[] {
  return [
    ...s.brokerOrders.filter((o) => !fromStatements(s, o.envelopeId)),
    ...s.brokerEnvelopes.filter((e) => e.statements?.length).flatMap((e) => {
      const last = sorted(e).at(-1)!.date;
      return [...statementOrders(e), ...s.brokerOrders.filter((o) => o.envelopeId === e.id && !o.initial && o.date.slice(0, 10) > last)];
    }),
  ];
}

/** False for a contract whose funds are all unlisted: its value only changes with the statements. */
export const hasCurve = (s: Pick<AppState, 'brokerEnvelopes'>, e: BrokerEnvelope) => !fromStatements(s, e.id) || e.statements!.some((st) => st.lines.some((l) => ISIN_SHAPE.test(supportTicker(l))));

/** Without the closes too far from the insurer's unit value (another share class): the line then keeps the statement's price. Same margin as `plausible`. */
export function trustedCloses(envs: BrokerEnvelope[], closes: Map<string, DailyCloses>): Map<string, DailyCloses> {
  const out = new Map(closes);
  for (const e of envs) {
    const st = sorted(e).at(-1);
    for (const l of st?.lines ?? []) {
      const t = supportTicker(l).toUpperCase(), c = out.get(t), day = c && [...c.keys()].filter((d) => d <= st!.date).sort().at(-1);
      if (c && l.units > 0 && l.value > 0 && Math.abs((day ? c.get(day)! : c.values().next().value!) / (l.value / l.units) - 1) > 0.25) out.delete(t);
    }
  }
  return out;
}

/** What each statement after the first says was really won or lost, less what the closes gave over the same days. */
export function statementCorrections(envs: BrokerEnvelope[], closes: Map<string, DailyCloses>): Flow[] {
  return envs.flatMap((e) => {
    const sts = sorted(e);
    if (sts.length < 2) return [];
    const { perf } = dailyPerformance({ orders: statementOrders(e), closes });
    return sts.slice(1).flatMap((b, i) => {
      const a = sts[i], from = perf.findIndex((p) => p.date >= a.date), to = perf.findIndex((p) => p.date >= b.date);
      if (from < 0 || to <= from) return [];
      const real = b.value - a.value - (b.paidIn - a.paidIn);
      const counted = perf[to].value - perf[from].value - (perf[to].invested - perf[from].invested);
      return [{ date: perf[to].date, amount: real - counted }];
    });
  });
}

/** The daily curve of these orders, the accounts read from statements put right at each one. Used by the band and by the comparison with an index. */
export function curveOf(orders: BrokerOrder[], closes: Map<string, DailyCloses>, envelopes: BrokerEnvelope[], dividends: Flow[] = []): DailyResult {
  const envs = envelopes.filter((e) => e.statements?.length && orders.some((o) => o.envelopeId === e.id)), kept = trustedCloses(envs, closes);
  return dailyPerformance({ orders: orders.map((o) => ({ ...o, ticker: o.ticker.toUpperCase() })), closes: kept, dividends: [...dividends, ...statementCorrections(envs, kept)] });
}
