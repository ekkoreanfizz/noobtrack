import { useState } from 'react';
import { Plus } from 'lucide-react';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { Avatar, Round, type Person } from '@/components/resources/Person';
import Thumb from '@/components/resources/Thumb';
import { TIE_WORDS, TieBadge } from '@/components/resources/Tie';
import { feedDate, isRecent } from '@/feeds';
import type { Tie } from '@/useMine';
import { useSeen } from '@/useSeen';

/** A video or an article, as shown in the hub. */
export interface Item { link: string; title: string; date: string; videoId?: string; person: Person; summed: boolean; /** Only its first lines are public. */ cut: boolean; ties: Exclude<Tie, null>[] }

const SHOWN = 12;
/** Someone who publishes every day must not push the others out. */
const EACH = 6;
const LABEL = 'rounded-full px-2 py-px text-[11.5px] font-medium';
const day = (iso: string) => {
  const d = new Date(iso), of = (x: Date) => x.toDateString(), before = new Date();
  before.setDate(before.getDate() - 1);
  return of(d) === of(new Date()) ? 'aujourd’hui' : of(d) === of(before) ? 'hier' : feedDate(iso).toLowerCase();
};

/** The latest from everyone followed; a round keeps one person only. */
export default function Hub({ people, items, brief, who, onWho, onOpen, onAdd, onRemove }: { people: Person[]; items: Item[]; /** One row of videos: something else follows. */ brief?: boolean; who: string | null; onWho: (key: string | null) => void; onOpen: (i: Item) => void; onAdd: () => void; onRemove: (p: Person) => void }) {
  const seen = useSeen();
  const [all, setAll] = useState(false);
  const fresh = (i: Item) => isRecent(i.date) && !seen(i.link);
  const person = people.find((p) => p.key === who);
  const list = person ? items.filter((i) => i.person.key === who) : items;
  const count = new Map<string, number>();
  const first = (person ? list : list.filter((i) => { const n = (count.get(i.person.key) ?? 0) + 1; count.set(i.person.key, n); return n <= EACH; })).slice(0, brief ? 3 : SHOWN);
  const pick = (key: string | null) => { setAll(false); onWho(key); };
  return (
    <>
      <div role="group" aria-label="Ceux que tu suis" className="flex flex-wrap items-start gap-x-4 gap-y-4 py-1">
        <Round label="Tout le monde" on={!person} onClick={() => pick(null)}><span className="grid h-16 w-16 place-items-center rounded-full bg-[rgb(var(--band-0))] text-[15px] font-medium text-white">Tous</span></Round>
        {people.map((p) => <Round key={p.key} label={p.name} on={p === person} fresh={items.some((i) => i.person.key === p.key && fresh(i))} onClick={() => pick(p === person ? null : p.key)}><Avatar person={p} size={64} /></Round>)}
        <Round label="Ajouter" onClick={onAdd}><span className="grid h-16 w-16 place-items-center rounded-full border-2 border-dashed border-line-strong text-brand"><Plus size={24} /></span></Round>
      </div>
      {person && <p className="flex flex-wrap items-center gap-x-3 text-[13px] text-ink-muted">Seulement {person.name}<button type="button" onClick={() => onRemove(person)} className="font-medium text-brand hover:underline">Ne plus suivre</button></p>}
      <section aria-label="Les dernières sorties" className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr))]">
        {(all ? list : first).map((i) => (
          <button key={i.link} type="button" onClick={() => onOpen(i)} className={`${DASH_FRAME} group flex flex-col overflow-hidden text-left press hover:border-brand`}>
            <Thumb videoId={i.videoId} person={i.person} />
            <span className="flex w-full items-start gap-2 px-4 py-3">
              <Avatar person={i.person} size={30} />
              <span className="min-w-0 flex-1">
                <span title={i.title} className="line-clamp-2 text-[14px] font-medium leading-snug text-ink">{i.title}</span>
                <span className="mt-0.5 block text-[12.5px] text-ink-muted">{i.person.name} · {day(i.date)}</span>
                <span className="mt-2 flex flex-wrap gap-2 empty:hidden">
                  {fresh(i) && <span className={`${LABEL} bg-gain/15 text-gain`}>nouveau</span>}
                  {i.summed && <span className={`${LABEL} bg-bg-hover text-brand`}>résumé</span>}
                  {i.cut && <span className={`${LABEL} bg-bg-hover text-ink-muted`}>abonnés</span>}
                  {(['mine', 'watch'] as const).map((t) => { const n = i.ties.filter((x) => x === t).length; return n > 0 && <span key={t} title={`${n} titre${n > 1 ? 's' : ''} : ${TIE_WORDS[t].toLowerCase()}`} className="inline-flex"><TieBadge tie={t} count={n} /></span>; })}
                </span>
              </span>
            </span>
          </button>
        ))}
      </section>
      {list.length > first.length && <button type="button" onClick={() => setAll(!all)} className="self-start text-[13px] font-medium text-brand hover:underline">{all ? 'Voir moins' : `Voir les ${list.length} sorties`}</button>}
    </>
  );
}

/** The other latest ones, under what is open. */
export function Others({ items, onOpen }: { items: Item[]; onOpen: (i: Item) => void }) {
  if (!items.length) return null;
  return (
    <section aria-label="Les autres sorties">
      <h2 className="mb-3 text-[15px] font-semibold text-ink">Les autres sorties</h2>
      <div className="grid gap-4 lg:grid-cols-3">
        {items.map((i) => (
          <button key={i.link} type="button" onClick={() => onOpen(i)} className={`${DASH_FRAME} group flex min-w-0 items-center gap-3 overflow-hidden text-left press hover:border-brand`}>
            <span className="w-[116px] shrink-0"><Thumb videoId={i.videoId} person={i.person} small /></span>
            <span className="min-w-0 pr-3"><span title={i.title} className="line-clamp-2 text-[13px] font-medium leading-snug text-ink">{i.title}</span><span className="block truncate text-[12px] text-ink-muted">{i.person.name} · {day(i.date)}</span></span>
          </button>
        ))}
      </div>
    </section>
  );
}
