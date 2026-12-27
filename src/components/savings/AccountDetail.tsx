import GlideBox from '@/components/GlideBox';
import { useEffect, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, X } from 'lucide-react';
import type { SavingsAccount, SavingsDeposit } from '@/types';
import { eur } from '@/format';
import { RowMenu } from '@/components/ui';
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

/** « Mouvements » of one livret, opened in the page under its row of cards: its moves (newest first, with their actions) beside its year-by-year table. */
export default function AccountDetail({ account, deposits, actions, onClose, onPast }: {
  account: SavingsAccount; deposits: SavingsDeposit[]; actions: MoveActions; onClose: () => void;
  /** Notes a move from before the app, already in the balance. */
  onPast: (accountId: string) => void;
}) {
  const [all, setAll] = useState(false);
  const moves = deposits.map((d, i) => ({ d, i })).filter(({ d }) => d.accountId === account.id)
    .sort((a, b) => b.d.date.localeCompare(a.d.date) || b.i - a.i).map(({ d }) => d);
  const shown = all ? moves : moves.slice(0, 8);
  /* Opened under the fold: the page goes down just enough to show it. */
  const box = useRef<HTMLElement>(null);
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [account.id]);
  /* Escape closes it, unless a menu or a window is open over the page. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role=dialog], [role=menu]')) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <section ref={box} aria-label={`Mouvements · ${account.name}`} className="relative scroll-my-4 rounded-2xl border-[1.5px] border-brand bg-bg-card px-5 py-4">
        <button type="button" onClick={onClose} aria-label="Fermer" title="Fermer (Échap)" className="absolute right-3 top-3 grid h-7 w-7 place-items-center rounded-full text-ink-muted hover:bg-bg-hover hover:text-ink"><X size={16} /></button>
        <div className="grid items-start gap-x-8 gap-y-5 pr-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <section aria-label="Mouvements">
            <div className="flex items-center justify-between gap-2 border-b-[1.5px] border-line pb-2">
              <h3 className="text-[15px] font-semibold text-ink">{account.name} · mouvements</h3>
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
    </section>
  );
}
