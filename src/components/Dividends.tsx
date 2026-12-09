import { useState } from 'react';
import type { AppState, BrokerEnvelope, DividendPayment } from '@/types';
import { eur, uid } from '@/format';
import { Modal, RowMenu } from '@/components/ui';

export interface DividendTarget { envelopeId: string; ticker: string; name: string }

const dateFr = (iso: string) => iso.split('-').reverse().join('/');

/** "+ Dividende" form: the net amount goes into the account's cash. */
export function DividendForm({ target, lines, envOf, onClose, set }: {
  target: DividendTarget | null;
  lines: DividendTarget[];
  envOf: (id: string) => BrokerEnvelope | undefined;
  onClose: () => void;
  set: (fn: (p: AppState) => AppState) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [pick, setPick] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const open = !!target;
  const line = target && target.ticker ? target : lines.find((l) => `${l.envelopeId}|${l.ticker}` === pick);
  const env = line ? envOf(line.envelopeId) : undefined;
  const save = () => {
    const v = Number(amount.replace(/\s/g, '').replace(',', '.'));
    if (!line) { setError('Choisis la ligne qui a versé le dividende.'); return; }
    if (!(v > 0)) { setError('Indique le montant net reçu.'); return; }
    const d: DividendPayment = { id: uid(), date: date || today, envelopeId: line.envelopeId, ticker: line.ticker, name: line.name, amount: +v.toFixed(2) };
    set((p) => ({
      ...p,
      dividends: [...(p.dividends ?? []), d],
      brokerEnvelopes: p.brokerEnvelopes.map((e) => (e.id === d.envelopeId ? { ...e, cash: +(e.cash + d.amount).toFixed(2) } : e)),
    }));
    setAmount(''); setPick(''); setError(null); onClose();
  };
  return (
    <Modal open={open} onClose={() => { setError(null); onClose(); }} title="Ajouter un dividende" maxWidth="max-w-sm">
      <div className="flex flex-col gap-3.5">
        {target && target.ticker ? (
          <p className="text-sm text-ink"><strong className="font-semibold">{target.name}</strong> · {envOf(target.envelopeId)?.name}</p>
        ) : (
          <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Ligne</span>
            <select value={pick} onChange={(e) => { setPick(e.target.value); setError(null); }} className="input-base w-full">
              <option value="">Choisir…</option>
              {lines.map((l) => <option key={`${l.envelopeId}|${l.ticker}`} value={`${l.envelopeId}|${l.ticker}`}>{l.name} · {envOf(l.envelopeId)?.name}</option>)}
            </select></label>
        )}
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Date</span>
            <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className="input-base w-full" /></label>
          <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Montant net reçu ({env?.currency === 'USD' ? '$' : '€'})</span>
            <input inputMode="decimal" autoFocus value={amount} onChange={(e) => { setAmount(e.target.value.replace(/[^\d.,\s]/g, '')); setError(null); }} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} placeholder="0" className="input-base num w-full text-right" /></label>
        </div>
        <p className="text-xs text-ink-muted">Le montant crédité sur ton compte, après prélèvements. Il s’ajoute aux liquidités du compte.</p>
        {error && <p className="text-sm text-accent-red">{error}</p>}
        <div className="flex justify-end gap-2">
          <button onClick={() => { setError(null); onClose(); }} className="btn-ghost">Annuler</button>
          <button onClick={save} className="btn-primary">Ajouter</button>
        </div>
      </div>
    </Modal>
  );
}

/** Dividends received: total per year, then each payment of the chosen year. */
export function DividendsCard({ dividends, envOf, onAdd, set }: {
  dividends: DividendPayment[];
  envOf: (id: string) => BrokerEnvelope | undefined;
  onAdd: () => void;
  set: (fn: (p: AppState) => AppState) => void;
}) {
  const now = new Date().getFullYear();
  const years = [...new Set([now, ...dividends.map((d) => Number(d.date.slice(0, 4)))])].sort((a, b) => b - a);
  const [year, setYear] = useState(now);
  // Dollar accounts: amounts in dollars, converted at the account's rate for the totals.
  const inEur = (d: DividendPayment) => { const e = envOf(d.envelopeId); return e?.currency === 'USD' && e.fxRate ? d.amount / e.fxRate : d.amount; };
  const totalOf = (y: number) => dividends.filter((d) => d.date.startsWith(String(y))).reduce((s, d) => s + inEur(d), 0);
  const list = dividends.filter((d) => d.date.startsWith(String(year))).sort((a, b) => b.date.localeCompare(a.date));
  const byLine = new Map<string, number>();
  for (const d of list) byLine.set(d.name, (byLine.get(d.name) ?? 0) + inEur(d));
  const max = Math.max(...years.map(totalOf), 1);
  const remove = (d: DividendPayment) => set((p) => ({
    ...p,
    dividends: (p.dividends ?? []).filter((x) => x.id !== d.id),
    brokerEnvelopes: p.brokerEnvelopes.map((e) => (e.id === d.envelopeId ? { ...e, cash: +(e.cash - d.amount).toFixed(2) } : e)),
  }));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Dividendes reçus</h2>
        <button onClick={onAdd} className="text-[13px] font-semibold text-brand hover:underline">+ Ajouter</button>
      </div>
      {!dividends.length ? (
        <p className="mt-2 text-[13px] text-ink-muted">Aucun dividende noté. Ajoute-les depuis le menu ⋯ d’une ligne ou ici : ils s’ajoutent aux liquidités du compte.</p>
      ) : (
        <>
          <div className="num mt-3 space-y-1.5 text-[13px]">
            {years.map((y) => (
              <button key={y} onClick={() => setYear(y)} className={`grid w-full grid-cols-[48px_minmax(0,1fr)_90px] items-center gap-3 rounded-md px-1 py-0.5 text-left ${y === year ? 'bg-bg-hover' : 'hover:bg-bg-hover'}`}>
                <span className={y === year ? 'font-semibold text-ink' : 'text-ink-muted'}>{y}</span>
                <span className="h-2 rounded bg-line-soft"><span className="block h-2 rounded bg-gain" style={{ width: `${(totalOf(y) / max) * 100}%` }} /></span>
                <span className="text-right text-ink">{eur(totalOf(y))}</span>
              </button>
            ))}
          </div>
          {list.length > 0 && (
            <>
              <div className="mt-3 text-[12.5px] text-ink-muted">En {year}, par ligne : {[...byLine].sort((a, b) => b[1] - a[1]).map(([n, v]) => `${n} ${eur(v)}`).join(' · ')}</div>
              <ul className="num mt-2 divide-y divide-line border-t border-line text-[13px]">
                {list.map((d) => (
                  <li key={d.id} className="flex items-center gap-3 py-1.5">
                    <span className="w-[82px] text-ink-muted">{dateFr(d.date)}</span>
                    <span className="min-w-0 flex-1 truncate text-ink">{d.name} <span className="text-ink-muted">· {envOf(d.envelopeId)?.name}</span></span>
                    <span className="text-gain">+{envOf(d.envelopeId)?.currency === 'USD' ? `${d.amount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} $` : eur(d.amount)}</span>
                    <RowMenu label={`Plus d’actions pour le dividende du ${dateFr(d.date)}`} items={[{ label: 'Supprimer', danger: true, onClick: () => remove(d) }]} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}
