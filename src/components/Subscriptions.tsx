import { Fragment, useMemo, useState } from 'react';
import { AlertTriangle, ArrowUp, CalendarClock, ChevronDown, Sparkles } from 'lucide-react';
import type { AppState } from '@/types';
import { alertTitle, reviewSubscriptions, type AlertKind, type Subscription, type SubscriptionAlert } from '@/subscriptions';
import { eur, eur0 } from '@/format';
import { RowMenu } from '@/components/ui';
import { SortTh, useSort } from '@/components/SortHeader';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const PACE: Record<number, string> = { 1: 'Chaque mois', 2: 'Tous les 2 mois', 3: 'Tous les 3 mois', 6: 'Tous les 6 mois', 12: 'Une fois par an' };
const day = (iso: string) => { const d = Number(iso.slice(8, 10)); return `${d === 1 ? '1er' : d} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`; };
const dayYear = (iso: string) => `${day(iso)} ${iso.slice(0, 4)}`;
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const LOOK: Record<AlertKind, { Icon: typeof ArrowUp; cls: string }> = {
  cancel: { Icon: AlertTriangle, cls: 'text-accent-red bg-accent-red/10' },
  price: { Icon: ArrowUp, cls: 'text-accent-amber bg-accent-amber/10' },
  new: { Icon: Sparkles, cls: 'text-accent-amber bg-accent-amber/10' },
  next: { Icon: CalendarClock, cls: 'text-brand bg-brand/10' },
};
const pill = 'rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-3 py-1 text-[12.5px] font-semibold text-ink hover:bg-bg-hover';
const tagRed = 'bg-accent-red/10 text-accent-red', tagAmber = 'bg-accent-amber/10 text-accent-amber';

function textOf(a: SubscriptionAlert): { title: string; detail: string; amount: string; sub: string; ok: string } {
  const s = a.sub, last = s.ops[s.ops.length - 1];
  const yearly = s.every ? `${eur0(s.yearly)} par an` : 'rythme à confirmer';
  if (a.kind === 'cancel') return { title: alertTitle(a), detail: `Tu l’as noté « à résilier » le ${dayYear(a.since!)}. Il est repassé le ${day(last.date)}.`, amount: eur(s.amount), sub: yearly, ok: 'Je le garde' };
  if (a.kind === 'price') {
    const c = s.changed!;
    return { title: alertTitle(a), detail: `${eur(c.from)} avant, ${eur(c.to)} depuis le ${day(c.date)}.`, amount: `+${eur(c.to - c.from)}`, sub: `${eur0(((c.to - c.from) * 12) / (s.every ?? 1))} de plus par an`, ok: 'Vu' };
  }
  if (a.kind === 'new') return { title: alertTitle(a), detail: `Premier paiement le ${day(s.ops[0].date)}, jamais vu dans tes relevés d’avant. Un essai gratuit terminé ?`, amount: eur(s.amount), sub: yearly, ok: 'C’est voulu' };
  return {
    title: `${s.label} revient vers le ${day(s.next!)}`, detail: `${PACE[s.every!]} : ${s.ops.slice(-2).map((o) => dayYear(o.date)).join(', ')}.`,
    amount: eur(s.amount), sub: a.days === 0 ? 'aujourd’hui' : a.days === 1 ? 'demain' : `dans ${a.days} jours`, ok: 'C’est voulu',
  };
}

/** Payments that come back in the imported statements, with what deserves a look. Rules only: nothing leaves the computer. */
export default function Subscriptions({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const ops = state.realOps ?? [];
  const review = useMemo(() => reviewSubscriptions(state), [state.realOps, state.subscriptionMarks, state.subscriptionSeen]); // eslint-disable-line react-hooks/exhaustive-deps
  const [open, setOpen] = useState<string | null>(null);
  const { sort, toggle, apply } = useSort('abonnements', { name: 'text', every: 'number', amount: 'number', yearly: 'number' }, null);
  if (!ops.length) return null;
  const { alerts, stopped, hidden } = review;
  const rows = apply(review.active, (x, k) => (k === 'name' ? x.label : k === 'every' ? x.every ?? 0 : k === 'yearly' ? x.yearly : x.amount));
  const months = new Set(ops.map((o) => o.date.slice(0, 7))).size;
  const marks = state.subscriptionMarks ?? {};

  const mark = (key: string, status?: 'cancel' | 'not') => set((p) => {
    const next = { ...(p.subscriptionMarks ?? {}) };
    if (status) next[key] = { status, on: localDay() }; else delete next[key];
    return { ...p, subscriptionMarks: next };
  });
  const seen = (id: string) => set((p) => ({ ...p, subscriptionSeen: [...new Set([...(p.subscriptionSeen ?? []), id])] }));
  const showAll = () => set((p) => ({ ...p, subscriptionMarks: Object.fromEntries(Object.entries(p.subscriptionMarks ?? {}).filter(([, m]) => m.status !== 'not')) }));

  const tagOf = (s: Subscription): [string, string] | null => {
    if (marks[s.key]?.status === 'cancel') return ['à résilier', tagRed];
    const kind = alerts.find((a) => a.sub.key === s.key)?.kind;
    if (kind === 'next') return [`le ${day(s.next!)}`, tagAmber];
    if (kind === 'price') return ['prix monté', tagAmber];
    return s.fresh ? ['nouveau', tagAmber] : null;
  };

  return (
    <div className="num">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Tes abonnements et prélèvements</h2>
        {review.yearly > 0 && <span className="text-[13px] text-ink-muted" title="Les paiements de tous les 3 mois, 6 mois ou 1 an sont répartis sur l’année">{eur0(review.monthly)} / mois en moyenne · <span className="font-semibold text-ink">{eur0(review.yearly)} / an</span></span>}
      </div>

      {alerts.length > 0 && (
        <div className="mt-2.5 border-t border-line pt-3">
          <h3 className="flex items-center gap-2 text-[13px] font-semibold text-ink">Attention <span className="rounded-full bg-accent-red/10 px-2 py-px text-xs text-accent-red">{alerts.length}</span></h3>
          <div className="mt-2 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {alerts.map((a) => {
              const { Icon, cls } = LOOK[a.kind], t = textOf(a);
              return (
                <div key={a.id} role="group" aria-label={t.title} className="flex flex-col rounded-xl border-[1.5px] border-line-strong/50 px-3.5 py-3">
                  <div className="flex items-start gap-2.5">
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${cls}`}><Icon className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1"><div className="break-words text-[13.5px] font-semibold text-ink">{t.title}</div><div className="mt-0.5 text-[12.5px] text-ink-muted">{t.detail}</div></div>
                    <div className="shrink-0 text-right"><div className="text-[15px] font-semibold text-ink">{t.amount}</div><div className="text-xs text-ink-muted">{t.sub}</div></div>
                  </div>
                  <div className="mt-auto flex flex-wrap gap-2 pl-[42px] pt-2.5">
                    {a.kind === 'cancel' ? (
                      <><button onClick={() => setOpen(a.sub.key)} className={pill}>Voir les paiements</button><button onClick={() => mark(a.sub.key)} className={pill}>{t.ok}</button></>
                    ) : (
                      <><button onClick={() => seen(a.id)} className={pill}>{t.ok}</button><button onClick={() => mark(a.sub.key, 'cancel')} className={pill} title="L’appli te préviendra s’il est encore prélevé après aujourd’hui">À résilier</button></>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {months < 2 ? (
        <p className="mt-1.5 text-[13px] text-ink-muted">Importe au moins deux mois de relevés pour repérer tes abonnements.</p>
      ) : !rows.length ? (
        <p className="mt-1.5 text-[13px] text-ink-muted">Aucun paiement régulier dans tes {months} mois de relevés.</p>
      ) : (
        <table className="mt-3 w-full text-[13px]">
          <thead className="text-xs text-ink-muted"><tr>
            <SortTh k="name" label="Nom" sort={sort} onSort={toggle} className="py-1.5 text-left font-normal" />
            <SortTh k="every" label="Rythme" sort={sort} onSort={toggle} className="py-1.5 text-left font-normal" />
            <th aria-label="À savoir" />
            <SortTh k="amount" label="Montant" title="Dernier montant payé" sort={sort} onSort={toggle} right className="py-1.5 text-right font-normal" />
            <SortTh k="yearly" label="Par an" sort={sort} onSort={toggle} right className="py-1.5 text-right font-normal" />
            <th aria-label="Actions" className="w-9" />
          </tr></thead>
          <tbody>
            {rows.map((s) => {
              const tag = tagOf(s), isOpen = open === s.key;
              return (
                <Fragment key={s.key}>
                  <tr className="border-t border-line text-ink">
                    <td className="py-1.5">
                      <button onClick={() => setOpen(isOpen ? null : s.key)} aria-expanded={isOpen} title="Voir les paiements" className="inline-flex items-center gap-1 text-left font-medium hover:underline">
                        {s.label}<ChevronDown className={`h-3.5 w-3.5 text-ink-muted transition ${isOpen ? 'rotate-180' : ''}`} />
                      </button>
                      <span className="ml-1.5 text-xs text-ink-muted">{s.category}</span>
                    </td>
                    <td className="py-1.5 text-ink-muted">{s.every ? PACE[s.every] : 'À confirmer'}</td>
                    <td className="py-1.5">{tag && <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${tag[1]}`}>{tag[0]}</span>}</td>
                    <td className="py-1.5 text-right">{eur(s.amount)}</td>
                    <td className="py-1.5 text-right">{s.every ? eur0(s.yearly) : <span className="text-ink-muted" title="Un seul paiement pour l’instant : pas compté dans le total">–</span>}</td>
                    <td className="py-0.5 text-right">
                      <RowMenu label={`Actions pour ${s.label}`} items={[
                        marks[s.key] ? { label: 'Je le garde', onClick: () => mark(s.key) } : { label: 'À résilier', onClick: () => mark(s.key, 'cancel') },
                        { label: 'Pas un abonnement', onClick: () => mark(s.key, 'not') },
                      ]} />
                    </td>
                  </tr>
                  {isOpen && (
                    <tr><td colSpan={6} className="pb-2.5">
                      <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-bg-hover/40 px-3 py-2 text-[12.5px] text-ink-muted">
                        {[...s.ops].reverse().slice(0, 12).map((o) => <span key={o.id} className="whitespace-nowrap">{dayYear(o.date)} <span className="font-semibold text-ink">{eur(-o.amount)}</span></span>)}
                        {s.ops.length > 12 && <span>et {s.ops.length - 12} avant</span>}
                      </div>
                    </td></tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      )}

      {stopped.length > 0 && (
        <p className="mt-2 border-t border-line pt-2.5 text-[12.5px] text-ink-muted">
          <span className="font-semibold text-ink">{stopped.length > 1 ? 'Arrêtés' : 'Arrêté'} :</span>{' '}
          {stopped.map((s) => `${s.label} (dernier paiement le ${dayYear(s.ops[s.ops.length - 1].date)})`).join(', ')}. {stopped.length > 1 ? 'Ils ne comptent' : 'Il ne compte'} plus dans le total.
        </p>
      )}
      <p className="mt-2 text-xs text-ink-muted">
        Trouvé dans tes relevés importés, sur ton ordinateur : rien n’est envoyé. Un paiement annuel est reconnu après deux passages.
        {hidden.length > 0 && <> {hidden.length} ligne{hidden.length > 1 ? 's' : ''} retirée{hidden.length > 1 ? 's' : ''} par toi. <button onClick={showAll} className="font-semibold text-brand hover:underline">Remettre</button></>}
      </p>
    </div>
  );
}
