import Unfold from '@/components/Unfold';
import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { AppState } from '@/types';
import { alertTitle, reviewSubscriptions, type Subscription, type SubscriptionAlert } from '@/subscriptions';
import { eur, eur0 } from '@/format';
import { RowMenu } from '@/components/ui';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const PACE: Record<number, string> = { 1: 'par mois', 2: 'tous les 2 mois', 3: 'tous les 3 mois', 6: 'tous les 6 mois', 12: 'par an' };
const day = (iso: string) => { const d = Number(iso.slice(8, 10)); return `${d === 1 ? '1er' : d} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`; };
const dayYear = (iso: string) => `${day(iso)} ${iso.slice(0, 4)}`;
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const lastOf = (s: Subscription) => s.ops[s.ops.length - 1].date;

/** Why a line deserves a look, next to its name; the bubble gives the figures. */
function reason({ kind, sub }: SubscriptionAlert): { text: string; tip: string } {
  if (kind === 'cancel') return { text: `à résilier, encore prélevé le ${day(lastOf(sub))}`, tip: 'Tu l’as noté « à résilier », et un paiement est passé depuis.' };
  if (kind === 'price') {
    const c = sub.changed!;
    return { text: `a augmenté de ${eur(c.to - c.from)}`, tip: `${eur(c.from)} avant, ${eur(c.to)} depuis le ${day(c.date)} : ${eur0(((c.to - c.from) * 12) / (sub.every ?? 1))} de plus par an.` };
  }
  if (kind === 'new') return { text: `nouveau depuis le ${day(sub.ops[0].date)}`, tip: 'Jamais vu dans tes relevés d’avant. Un essai gratuit terminé ?' };
  return { text: `revient vers le ${day(sub.next!)}`, tip: 'Date estimée d’après tes anciens paiements.' };
}

/** The card on one line: cost per month, then what deserves a look. */
export function subscriptionsText(state: AppState): string {
  const { monthly, yearly, alerts } = reviewSubscriptions(state);
  return [yearly > 0 ? `${eur0(monthly)} par mois en moyenne` : 'aucun repéré pour l’instant', ...(alerts.length ? [`${alertTitle(alerts[0])}${alerts.length > 1 ? `, ${alerts.length - 1} autre${alerts.length > 2 ? 's points' : ' point'} à regarder` : ''}`] : [])].join(' · ');
}

/** Payments that come back in the imported statements: the cost and the main alert, then one list on demand. */
export default function Subscriptions({ state, set, inFold = false }: { state: AppState; set: (fn: (p: AppState) => AppState) => void; /** Inside a folded card, which already has the title and the cost: the detail only. */ inFold?: boolean }) {
  const ops = state.realOps ?? [];
  const review = useMemo(() => reviewSubscriptions(state), [state.realOps, state.subscriptionMarks, state.subscriptionSeen]); // eslint-disable-line react-hooks/exhaustive-deps
  const [opened, setDetail] = useState(false);
  const detail = opened || inFold;
  const [paid, setPaid] = useState<string | null>(null);
  if (!ops.length) return null;
  const { alerts, active, stopped, hidden } = review;
  const marks = state.subscriptionMarks ?? {};
  const months = new Set(ops.map((o) => o.date.slice(0, 7))).size;
  const alertOf = (s: Subscription) => alerts.find((a) => a.sub.key === s.key);
  const rows = [...alerts.map((a) => a.sub), ...active.filter((s) => !alertOf(s))];
  const hasDetail = rows.length + stopped.length + hidden.length > 0;

  const mark = (key: string, status?: 'cancel' | 'not') => set((p) => {
    const next = { ...(p.subscriptionMarks ?? {}) };
    if (status) next[key] = { status, on: localDay() }; else delete next[key];
    return { ...p, subscriptionMarks: next };
  });
  const seen = (id: string) => set((p) => ({ ...p, subscriptionSeen: [...new Set([...(p.subscriptionSeen ?? []), id])] }));
  const showAll = () => set((p) => ({ ...p, subscriptionMarks: Object.fromEntries(Object.entries(p.subscriptionMarks ?? {}).filter(([, m]) => m.status !== 'not')) }));

  return (
    <div className="num">
      {!inFold && <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Abonnements</h2>
        {hasDetail && (
          <button onClick={() => setDetail((v) => !v)} aria-expanded={detail} className="flex items-center gap-1 text-[13px] font-semibold text-brand hover:underline">
            {detail ? 'Réduire' : 'Voir le détail'}<ChevronDown className={`h-4 w-4 transition ${detail ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>}
      {review.yearly > 0 ? (
        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2.5" title="Les paiements de tous les 3 mois, 6 mois ou 1 an sont répartis sur l’année">
          <span className="font-display text-[28px] font-semibold leading-tight text-ink">{eur0(review.monthly)}</span>
          <span className="text-[13px] text-ink-muted">par mois en moyenne, soit {eur0(review.yearly)} par an</span>
        </div>
      ) : (
        <p className="mt-1.5 text-[13px] text-ink-muted">{months < 2 ? 'Importe au moins deux mois de relevés pour repérer tes abonnements.' : `Aucun paiement régulier dans tes ${months} mois de relevés.`}</p>
      )}
      {!detail && alerts.length > 0 && (
        <p className="mt-2 text-[13px] text-ink">
          <span aria-hidden className={alerts[0].kind === 'cancel' ? 'text-accent-red' : 'text-accent-amber'}>●</span> <span className="font-medium">{alertTitle(alerts[0])}</span>
          {alerts.length > 1 && <span className="text-ink-muted"> · {alerts.length - 1} autre{alerts.length > 2 ? 's points' : ' point'} à regarder</span>}
        </p>
      )}

      <Unfold open={detail}>
          <ul className="mt-3.5">
            {rows.map((s) => {
              const a = alertOf(s), why = a && reason(a), cancel = marks[s.key]?.status === 'cancel';
              return (
                <li key={s.key} className="border-t border-line py-1.5 text-[13.5px]">
                  <div className="flex items-center">
                    <div className="min-w-0 flex-1">
                      <button onClick={() => setPaid(paid === s.key ? null : s.key)} aria-expanded={paid === s.key} title="Voir les paiements" className="text-left font-medium text-ink hover:underline">{s.label}</button>
                      {why ? <span title={why.tip} className={`ml-3 text-[12.5px] ${a.kind === 'cancel' ? 'text-accent-red' : 'text-accent-amber'}`}><span aria-hidden>●</span> {why.text}</span>
                        : cancel && <span title="L’appli te préviendra s’il est encore prélevé" className="ml-3 text-[12.5px] text-ink-muted">à résilier</span>}
                    </div>
                    <span className="w-24 text-right text-ink">{eur(s.amount)}</span>
                    <span className="w-32 pl-2 text-[12.5px] text-ink-muted" title={s.every ? `${eur0(s.yearly)} par an` : 'Un seul paiement pour l’instant : pas compté dans le total'}>{s.every ? PACE[s.every] : 'à confirmer'}</span>
                    <RowMenu label={`Actions pour ${s.label}`} items={[
                      ...(a && a.kind !== 'cancel' ? [{ label: 'Vu', onClick: () => seen(a.id) }] : []),
                      cancel ? { label: 'Je le garde', onClick: () => mark(s.key) } : { label: 'À résilier', onClick: () => mark(s.key, 'cancel') },
                      { label: 'Pas un abonnement', onClick: () => mark(s.key, 'not') },
                    ]} />
                  </div>
                  <Unfold open={paid === s.key}>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 pb-1 pt-0.5 text-[12.5px] text-ink-muted">
                      {[...s.ops].reverse().slice(0, 12).map((o) => <span key={o.id} className="whitespace-nowrap">{dayYear(o.date)} : {eur(-o.amount)}</span>)}
                      {s.ops.length > 12 && <span>et {s.ops.length - 12} avant</span>}
                    </div>
                  </Unfold>
                </li>
              );
            })}
          </ul>
          {(stopped.length > 0 || hidden.length > 0) && (
            <div className="border-t border-line pt-2.5 text-[12.5px] text-ink-muted">
              {stopped.length > 0 && <p>{stopped.length > 1 ? 'Arrêtés' : 'Arrêté'} : {stopped.map((s) => `${s.label}, dernier paiement le ${day(lastOf(s))}`).join(' ; ')}.</p>}
              {hidden.length > 0 && <p>{hidden.length} ligne{hidden.length > 1 ? 's' : ''} retirée{hidden.length > 1 ? 's' : ''} par toi. <button onClick={showAll} className="font-semibold text-brand hover:underline">Remettre</button></p>}
            </div>
          )}
      </Unfold>
    </div>
  );
}
