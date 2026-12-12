import type { AppState } from '@/types';

const num = (v: number, d = 2) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '');
const cell = (v: string | number) => {
  const s = typeof v === 'number' ? num(v) : v ?? '';
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * Every operation of the year (orders, deposits, savings movements) as a CSV that
 * Excel / LibreOffice open in French: ";" separator, comma decimals, UTF-8 with BOM.
 */
export function operationsCsv(state: AppState): string {
  const rows: (string | number)[][] = [['Date', 'Compte', 'Type', 'Libellé', 'Code', 'ISIN', 'Quantité', 'Prix (€)', 'Frais (€)', 'TTF (€)', 'Montant (€)', 'Devise', 'Prix en devise', 'Taux (devise pour 1 €)']];
  const envName = (id: string) => state.brokerEnvelopes.find((e) => e.id === id)?.name ?? 'Compte supprimé';
  for (const o of state.brokerOrders ?? []) {
    const cash = o.ticker === 'DEPOT' || o.ticker === 'DCA';
    const out = o.side === 'sell' || /^retrait/i.test(o.name);
    const type = cash ? (out ? 'Retrait' : o.ticker === 'DCA' ? 'Versement programmé' : 'Apport') : o.side === 'buy' ? 'Achat' : 'Vente';
    const gross = o.qty * o.price;
    const amount = cash ? (out ? -gross : gross) : o.side === 'buy' ? -(gross + o.fees + (o.ttf || 0)) : gross - o.fees;
    rows.push([o.date, envName(o.envelopeId), type, o.name, cash ? '' : o.ticker, o.isin ?? '', cash ? '' : num(o.qty, 6).replace(/,?0+$/, ''), cash ? '' : o.price, cash ? '' : o.fees, cash ? '' : o.ttf || 0, amount, o.currency ?? 'EUR', o.priceCcy ?? '', o.fxRate ?? '']);
  }
  for (const d of state.savingsDeposits ?? []) {
    const acc = state.savingsAccounts.find((a) => a.id === d.accountId)?.name ?? 'Livret supprimé';
    rows.push([d.date, acc, d.interest ? 'Intérêts' : d.amount >= 0 ? 'Versement' : 'Retrait', '', '', '', '', '', '', '', d.amount, 'EUR', '', '']);
  }
  const [head, ...body] = rows;
  body.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return [head, ...body].map((r) => r.map(cell).join(';')).join('\r\n');
}

export function downloadOperationsCsv(state: AppState, year: number) {
  const blob = new Blob(['﻿' + operationsCsv(state)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `noobtrack-operations-${year}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
