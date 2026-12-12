import { useState } from 'react';
import type { SavingsAccount, SavingsDeposit } from '@/types';
import { eur, eur0, uid } from '@/format';
import { Modal } from '@/components/ui';

export type MoveSide = 'in' | 'out' | 'interest';
export type MoveForm = { accountId: string; side: MoveSide; amount: string; date: string; inBalance: boolean };
const toNum = (v: string) => Number(String(v).replace(/\s/g, '').replace(',', '.'));
const SIDES: { k: MoveSide; label: string; title: string }[] = [
  { k: 'in', label: 'Versement', title: 'Argent que tu mets sur le livret' },
  { k: 'out', label: 'Retrait', title: 'Argent que tu sors du livret' },
  { k: 'interest', label: 'Intérêts', title: 'Intérêts versés par la banque : ils comptent dans le solde, pas dans l’argent que tu as mis de côté' },
];

/** Payment, withdrawal or interest on a savings account; it can be noted afterwards without changing the balance. */
export default function MoveModal({ start, accounts, todayIso, onClose, onSave }: {
  start: MoveForm; accounts: SavingsAccount[]; todayIso: string; onClose: () => void;
  /** The move and how much the balance changes (0 when already inside it). */
  onSave: (dep: SavingsDeposit, balanceDelta: number) => void;
}) {
  const [move, setMove] = useState<MoveForm>(start);
  const [error, setError] = useState<string | null>(null);
  const acc = accounts.find((a) => a.id === move.accountId);
  const amount = toNum(move.amount);
  const signed = move.side === 'out' ? -amount : amount;
  const delta = move.inBalance ? 0 : signed;
  const over = acc && move.side === 'in' && !move.inBalance && acc.ceiling > 0 && acc.balance + amount > acc.ceiling;
  const word = move.side === 'out' ? 'retrait' : move.side === 'interest' ? 'intérêts' : 'versement';
  const submit = () => {
    if (!acc) return;
    if (!(amount > 0)) { setError('Indique un montant.'); return; }
    if (move.side === 'out' && !move.inBalance && amount > acc.balance + 1e-9) { setError(`Le solde de ${acc.name} est de ${eur(acc.balance)} : impossible de retirer plus.`); return; }
    onSave({ id: uid(), date: move.date || todayIso, accountId: acc.id, amount: signed, ...(move.inBalance ? { inBalance: true } : {}), ...(move.side === 'interest' ? { interest: true } : {}) }, delta);
  };
  const seg = (on: boolean) => `flex-1 rounded-md py-1.5 ${on ? 'bg-bg-card font-semibold text-ink shadow-sm' : 'text-ink-muted'}`;
  return (
    <Modal open onClose={onClose} title={move.side === 'out' ? 'Retrait' : move.side === 'interest' ? 'Intérêts reçus' : 'Versement'} maxWidth="max-w-md">
      <div className="flex flex-col gap-3.5">
        <div role="radiogroup" aria-label="Sens" className="flex gap-1 rounded-lg bg-bg-hover p-1 text-sm">
          {SIDES.map((s) => (
            <button key={s.k} role="radio" aria-checked={move.side === s.k} title={s.title} onClick={() => { setError(null); setMove({ ...move, side: s.k }); }} className={seg(move.side === s.k)}>{s.label}</button>
          ))}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_150px] gap-3">
          <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Livret</span>
            <select value={move.accountId} onChange={(e) => { setError(null); setMove({ ...move, accountId: e.target.value }); }} className="input-base w-full">
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} · {eur0(a.balance)}</option>)}
            </select></label>
          <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Date</span>
            <input type="date" value={move.date} max={todayIso} onChange={(e) => setMove({ ...move, date: e.target.value })} className="input-base w-full" /></label>
        </div>
        <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Montant (€)</span>
          <input inputMode="decimal" autoFocus value={move.amount} onChange={(e) => { setError(null); setMove({ ...move, amount: e.target.value.replace(/[^\d.,\s]/g, '') }); }}
            onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} placeholder="0" className="input-base num w-full text-right" /></label>
        <div role="radiogroup" aria-label="Le solde du livret" className="flex flex-col gap-1.5 text-[13px]">
          {([false, true] as const).map((v) => (
            <label key={String(v)} className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 ${move.inBalance === v ? 'border-line-strong bg-bg-hover' : 'border-line'}`}>
              <input type="radio" name="dans-le-solde" checked={move.inBalance === v} onChange={() => setMove({ ...move, inBalance: v })} className="mt-0.5" />
              <span><span className="font-medium text-ink">{v ? 'Déjà compris dans le solde' : move.side === 'out' ? 'Retirer du solde' : 'Ajouter au solde'}</span>
                <span className="block text-xs text-ink-muted">{v ? `Pour noter un ${word} passé : le solde que tu as tapé le contient déjà, il ne bouge pas.` : `Le solde du livret ${move.side === 'out' ? 'baisse' : 'monte'} de ce montant.`}</span></span>
            </label>
          ))}
        </div>
        {acc && amount > 0 && <p className="num text-[13px] text-ink-muted">Solde après : <strong className="text-ink">{eur(acc.balance + delta)}</strong>{move.inBalance ? ' (inchangé)' : ''}</p>}
        {over && acc && <p className="rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Ce versement dépasse le plafond de {acc.name} ({eur0(acc.ceiling)}). Si ton solde le contient déjà, choisis « Déjà compris dans le solde ».</p>}
        {error && <p className="text-sm text-accent-red">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="btn-ghost">Annuler</button>
          <button onClick={submit} className="btn-primary">Enregistrer {move.side === 'interest' ? 'les intérêts' : `le ${word}`}</button>
        </div>
      </div>
    </Modal>
  );
}
