import type { AppState, BrokerEnvelope, SavingsAccount } from '@/types';
import { computePositions } from '@/positions';
import { dividendEur } from '@/returnRate';

/**
 * Deleting an account already emptied: its operations stay in the history. Its money went somewhere else, so without its
 * withdrawals what was paid into the other accounts would look like new savings, and the results of its sales would be lost.
 * An account deleted with money still in it was typed in by mistake: everything goes, as before.
 */
export const livretEmptied = (a: Pick<SavingsAccount, 'balance'>) => Math.abs(a.balance) < 0.5;
export const accountEmptied = (s: Pick<AppState, 'brokerOrders' | 'holdings'>, e: BrokerEnvelope) =>
  Math.abs(e.cash) < 0.5 && s.brokerOrders.some((o) => o.envelopeId === e.id) && !computePositions(s).some((p) => p.envelopeId === e.id);

export function deleteLivret(s: AppState, id: string): AppState {
  const a = s.savingsAccounts.find((x) => x.id === id);
  const keep = !!a && livretEmptied(a);
  return { ...s, savingsAccounts: s.savingsAccounts.filter((x) => x.id !== id), savingsDeposits: keep ? s.savingsDeposits : (s.savingsDeposits ?? []).filter((d) => d.accountId !== id) };
}

export function deleteAccount(s: AppState, id: string): AppState {
  const e = s.brokerEnvelopes.find((x) => x.id === id);
  const keep = !!e && accountEmptied(s, e);
  return {
    ...s,
    brokerEnvelopes: s.brokerEnvelopes.filter((x) => x.id !== id),
    brokerOrders: keep ? s.brokerOrders : s.brokerOrders.filter((o) => o.envelopeId !== id),
    holdings: s.holdings.filter((h) => h.envelopeId !== id),
    dcaSchedules: s.dcaSchedules.filter((d) => d.envelopeId !== id),
    // Noted in the account's currency: in euros once the account, and its rate, are gone.
    dividends: keep ? (s.dividends ?? []).map((d) => (d.envelopeId === id ? { ...d, amount: dividendEur(d, s.brokerEnvelopes) } : d)) : (s.dividends ?? []).filter((d) => d.envelopeId !== id),
  };
}

/** Same rule for an employee plan. */
export function deletePlan(s: AppState, id: string): AppState {
  const gone = s.employeePlans?.find((p) => p.id === id);
  return {
    ...s,
    employeePlans: (s.employeePlans ?? []).filter((p) => p.id !== id),
    employeeMoves: gone && livretEmptied(gone) ? s.employeeMoves : (s.employeeMoves ?? []).filter((m) => m.planId !== id),
  };
}
