import GlideBox from '@/components/GlideBox';
import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import type { SavingsAccount, SavingsDeposit } from '@/types';
import { eur } from '@/format';
import { Modal, RowMenu } from '@/components/ui';
import SavingsYears from '@/components/SavingsYears';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const longDate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d === 1 ? '1ᵉʳ' : d} ${MONTHS[m - 1]} ${y}`; };

export const OWNED_TIP = 'Il vient de la vente d’un bien ou d’un objet, par exemple : il est dans ton solde, mais pas dans « mis de côté »';

export interface MoveActions {
  setInBalance: (d: SavingsDeposit, inBalance: boolean) => void;
  setInterest: (d: SavingsDeposit, interest: boolean) => void;
  setOwned: (d: SavingsDeposit, owned: boolean) => void;
  delMove: (d: SavingsDeposit) => void;
}

/** « Mouvements et années » of one livret: its moves (newest first, with their actions) and its year-by-year table. */
export default function AccountDetail({ account, deposits, actions, onClose, onPast }: {
  account: SavingsAccount | null; deposits: SavingsDeposit[]; actions: MoveActions; onClose: () => void;
  /** Notes a move from before the app, already in the balance. */
  onPast: (accountId: string) => void;
}) {
  const [all, setAll] = useState(false);
  const moves = account ? deposits.map((d, i) => ({ d, i })).filter(({ d }) => d.accountId === account.id)
    .sort((a, b) => b.d.date.localeCompare(a.d.date) || b.i - a.i).map(({ d }) => d) : [];
  const shown = all ? moves : moves.slice(0, 8);
  return (
    <Modal open={!!account} onClose={() => { setAll(false); onClose(); }} title={account ? `${account.name} · mouvements et années` : ''} maxWidth="max-w-2xl">
      {account && (
        <div className="flex flex-col gap-5">
          <section aria-label="Mouvements">
            <div className="flex items-center justify-between gap-2 border-b-[1.5px] border-line pb-2">
              <h3 className="text-[15px] font-semibold text-ink">Mouvements</h3>
              <span className="flex items-center gap-4">
              <button onClick={() => onPast(account.id)} title="Fait avant de noter ton solde dans l’appli : il remplit la courbe et le tableau, sans changer le solde" className="text-[13px] font-semibold text-brand hover:underline">+ Ancien versement</button>
              {moves.length > 8 && <button onClick={() => setAll((v) => !v)} className="text-[13px] font-semibold text-brand hover:underline">{all ? 'Réduire' : `Tout afficher (${moves.length}) ›`}</button>}
              </span>
            </div>
            {moves.length === 0 ? <p className="mt-3 text-sm text-ink-faint">Aucun versement ni retrait noté sur ce livret.</p> : <GlideBox order={`${all}${shown.map((d) => d.id).join()}`}>{shown.map((d) => {
              const pos = d.amount >= 0;
              return (
                <div key={d.id} data-glide={d.id} className="num grid grid-cols-[30px_minmax(0,1fr)_auto_28px] items-center gap-3 border-b border-line-soft py-2.5 text-sm">
                  <span aria-hidden="true" className={`grid h-[30px] w-[30px] place-items-center rounded-lg ${pos ? 'bg-gain/10 text-gain' : 'bg-accent-red/10 text-accent-red'}`}>{pos ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}</span>
                  <div className="min-w-0">
                    <div className="font-semibold text-ink">{d.interest ? 'Intérêts' : pos ? 'Versement' : 'Retrait'}{d.inBalance && <span className="ml-2 text-xs font-normal text-ink-muted" title="Noté après coup : déjà compris dans le solde, il ne l’a pas changé">déjà dans le solde</span>}{d.owned && !d.interest && <span className="ml-2 text-xs font-normal text-ink-muted" title={OWNED_TIP}>déjà à toi, pas de l’épargne</span>}</div>
                    <div className="text-[12.5px] text-ink-muted">{longDate(d.date)}</div>
                  </div>
                  <span className={`text-right font-semibold ${pos ? 'text-gain' : 'text-accent-red'}`}>{pos ? '+' : '−'}{eur(Math.abs(d.amount))}</span>
                  <RowMenu label="Plus d’actions sur ce mouvement" items={[
                    d.inBalance ? { label: `Ajouter au solde (${pos ? '+' : '−'}${eur(Math.abs(d.amount))})`, onClick: () => actions.setInBalance(d, false) }
                      : { label: 'Déjà compris dans le solde (le retirer du solde)', onClick: () => actions.setInBalance(d, true) },
                    ...(pos ? [d.interest ? { label: 'C’est un versement, pas des intérêts', onClick: () => actions.setInterest(d, false) } : { label: 'Ce sont des intérêts', onClick: () => actions.setInterest(d, true) }] : []),
                    ...(pos && !d.interest ? [d.owned ? { label: 'Compter comme de l’épargne', onClick: () => actions.setOwned(d, false) } : { label: 'Argent déjà à toi (vente d’un bien…)', onClick: () => actions.setOwned(d, true) }] : []),
                    { label: 'Supprimer le mouvement', danger: true, onClick: () => actions.delMove(d) },
                  ]} />
                </div>
              );
            })}</GlideBox>}
          </section>
          <SavingsYears accounts={[account]} deposits={deposits.filter((d) => d.accountId === account.id)} />
        </div>
      )}
    </Modal>
  );
}
