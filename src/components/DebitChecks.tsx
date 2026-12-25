import { useMemo } from 'react';
import type { AppState } from '@/types';
import { checkTitle, reviewDebits, type DebitCheck } from '@/debitChecks';
import { eur } from '@/format';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const day = (iso: string) => { const d = Number(iso.slice(8, 10)); return `${d === 1 ? '1er' : d} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`; };
const months = (state: AppState) => new Set((state.realOps ?? []).map((o) => o.date.slice(0, 7))).size;

/** Why the line is here, in one sentence, and what to look at. */
function reason({ kind, ops, usual }: DebitCheck): { text: string; tip: string } {
  const last = ops[ops.length - 1];
  if (kind === 'double') {
    const same = ops.every((o) => o.date === last.date);
    const times = ops.length === 2 ? 'deux' : 'trois';
    return { text: same ? `même montant ${times} fois le ${day(last.date)}` : `même montant le ${ops.map((o) => day(o.date)).join(' et le ')}`, tip: 'Vraiment dû à chaque fois, ou une erreur ? L’appli retire la ligne si un remboursement du même montant arrive.' };
  }
  if (kind === 'unknown') return { text: `premier prélèvement, le ${day(last.date)}`, tip: 'Jamais vu dans tes relevés d’avant. Si tu n’as rien signé avec ce nom, demande à ta banque.' };
  if (kind === 'high') return { text: `le ${day(last.date)}, jamais plus de ${eur(usual!)} avant`, tip: 'Au moins le double de ce que tu lui as payé sur les 12 mois d’avant. Une régularisation, ou un achat exceptionnel ?' };
  return { text: `le ${day(last.date)}, jamais vu avant`, tip: 'Ton plus gros paiement en 3 mois, chez un nom absent de tes relevés d’avant.' };
}

/** The card on one line: the first thing to check, and how many more. */
export function debitChecksText(state: AppState): React.ReactNode {
  const { checks } = reviewDebits(state);
  if (!checks.length) return 'rien d’inhabituel dans tes derniers relevés';
  const more = checks.length - 1;
  return <><span aria-hidden className="text-accent-amber">●</span> <span className="font-medium text-ink">{checkTitle(checks[0])}</span>{more > 0 && ` · ${more} autre${more > 1 ? 's' : ''} à vérifier`}</>;
}

/** Payments that stand out in the latest statements. The user says what is normal; nothing is called a fraud.
 *  Delays to dispute a debit: Banque de France, FAQ « Le prélèvement SEPA », read in December 2026. */
export default function DebitChecks({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const { checks, hidden } = useMemo(() => reviewDebits(state), [state.realOps, state.debitsSeen, state.subscriptionMarks, state.subscriptionSeen]); // eslint-disable-line react-hooks/exhaustive-deps
  const normal = (id: string) => set((p) => ({ ...p, debitsSeen: [...new Set([...(p.debitsSeen ?? []), id])] }));
  const back = () => set((p) => ({ ...p, debitsSeen: (p.debitsSeen ?? []).filter((id) => !hidden.some((c) => c.id === id)) }));

  return (
    <div className="num">
      {checks.length > 0 ? (
        <>
          <ul className="-mt-1.5">
            {checks.map((c) => {
              const why = reason(c);
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-2 text-[13.5px]">
                  <div className="min-w-0 flex-1">
                    <span className="font-medium text-ink" title={c.ops[0].raw}>{c.label}</span>
                    <span title={why.tip} className="ml-3 text-[12.5px] text-accent-amber"><span aria-hidden>●</span> {why.text}</span>
                  </div>
                  <span className="text-right text-ink">{c.ops.length > 1 && <span className="text-ink-muted">{c.ops.length} × </span>}{eur(-c.ops[0].amount)}</span>
                  <button onClick={() => normal(c.id)} aria-label={`C’est normal : ${c.label}`} title="Retire cette ligne de la liste" className="rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-3 py-1 text-[12.5px] font-semibold text-ink hover:bg-bg-hover">C’est normal</button>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[12.5px] text-ink-muted">Ces lignes sortent de tes habitudes, ce n’est pas forcément une erreur. Si tu n’en reconnais pas une, contacte ta banque : un prélèvement se conteste pendant 8 semaines, et jusqu’à 13 mois si tu ne l’avais jamais autorisé.</p>
        </>
      ) : (
        <p className="text-[13px] text-ink-muted">Rien d’inhabituel. L’appli cherche ici un montant pris deux fois, un premier prélèvement et un montant bien plus haut que d’habitude.</p>
      )}
      {months(state) < 3 && <p className="mt-2 text-[12.5px] text-ink-muted">Avec au moins 3 mois de relevés, l’appli repère aussi les nouveaux noms et les montants inhabituels.</p>}
      {hidden.length > 0 && <p className="mt-2 text-[12.5px] text-ink-muted">{hidden.length} ligne{hidden.length > 1 ? 's' : ''} notée{hidden.length > 1 ? 's' : ''} normale{hidden.length > 1 ? 's' : ''} par toi. <button onClick={back} className="font-semibold text-brand hover:underline">Remettre</button></p>}
    </div>
  );
}
