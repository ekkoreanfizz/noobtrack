import Loading from '@/components/Loading';
import { useSlideIn } from '@/useGlide';
import Unfold from '@/components/Unfold';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppState } from '@/types';
import type { TabId } from '@/components/Sidebar';
import type { ComputedPosition } from '@/positions';
import type { DayQuote } from '@/recap';
import type { Todo } from '@/todos';
import { briefRows, buildBrief, dayWord, keepBrief, keptBriefs, longDay, versus, type NextDividend } from '@/brief';
import { askAutomations } from '@/automations';
import { useIndices } from '@/useIndices';
import { useAgenda } from '@/useAgenda';
import { fetchDividendHistory, lineDividends } from '@/dividendStats';
import { upcomingDividends } from '@/dividendsAuto';
import { gainByName, noQuoteText, noQuoteToday } from '@/dayGain';
import { fundNames } from '@/fundName';
import { eur, eur0, fr } from '@/format';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';

const pct = (v: number) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), 2)}\u00a0%`;
const signedEur = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v) < 10 ? eur(Math.abs(v), 2) : eur0(Math.abs(v))}`;
const tone = (v: number) => (v > 0 ? 'text-gain' : v < 0 ? 'text-accent-red' : 'text-ink');
const tile = 'num min-w-0 border-l-[1.5px] border-line pl-4 first:border-l-0 first:pl-0';
/** Lines of « À venir et à faire » before « Tout voir », and titles of « Ta journée » in a tall window. */
const SHOWN = 3, SHOWN_TALL = 4, TITLES = 8;

/** The next dividend expected (last year's payments, one year later), from the shared yearly history. */
function useNextDividend(state: AppState): NextDividend | null {
  const [next, setNext] = useState<NextDividend | null>(null);
  useEffect(() => {
    let live = true;
    fetchDividendHistory(state).then((r) => {
      const first = upcomingDividends(state, r)[0];
      if (!live || !first) return;
      const fx = lineDividends(state, r).find((l) => l.ticker === first.ticker && l.envelopeId === first.envelopeId)?.toEur ?? (first.currency === 'EUR' ? 1 : null);
      if (fx !== null) setNext({ date: first.date, name: first.name, eur: first.amount * fx });
    }).catch(() => { /* no line in the brief */ });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.brokerOrders.length]);
  return next;
}

/** Two cards. « Ta journée »: the last session in one sentence, the line that weighed the most, the one that moved the most and the mood. « À venir et à faire »: what comes next and what is to be done. */
export default function BriefCard({ state, positions, daily, todos, go, tall }: { /** The window is tall: every title in « Ta journée », more lines to do. */ tall: boolean; state: AppState; positions: ComputedPosition[]; daily: Map<string, DayQuote> | null; todos: Todo[]; go: (t: TabId) => void }) {
  const shown = tall ? SHOWN_TALL : SHOWN;
  const indices = useIndices();
  const { events, today } = useAgenda(state);
  const dividend = useNextDividend(state);
  const now = useMemo(() => buildBrief(positions, daily, indices), [positions, daily, indices]);
  // Kept once everything is read, to be able to look back.
  useEffect(() => { if (now && indices) keepBrief(now); }, [now, indices]);
  const before = now ? keptBriefs().filter((b) => b.day < now.day).at(-1) : keptBriefs().at(-1);
  const [past, setPast] = useState(false);
  const session = useRef<HTMLDivElement>(null);
  useSlideIn(session, past ? 0 : 1);
  const [all, setAll] = useState(false), [more, setMore] = useState(false);
  const b = past && before ? before : now;
  const rows = briefRows(state, todos, events, dividend, today);
  const vs = b && versus(b);
  const minH = tall ? 'lg:min-h-[20rem]' : 'lg:min-h-[14.875rem]';
  // In a tall window, today's titles one by one: the biggest moves in euros, from the best to the worst; the others under « Afficher plus ».
  const titles = tall && !past && daily ? gainByName(positions, daily).sort((x, z) => Math.abs(z.eur) - Math.abs(x.eur)) : [];
  const byGain = (l: typeof titles) => [...l].sort((x, z) => z.eur - x.eur);
  const list = byGain(titles.slice(0, TITLES)), rest = byGain(titles.slice(TITLES)), names = fundNames(titles.map((g) => g.name));
  const titleRows = (l: typeof titles) => l.map((g) => (
    <li key={g.name} className="flex justify-between gap-3 border-t-[1.5px] border-line-soft py-2">
      <span className="truncate text-ink" title={g.name}>{names.get(g.name)}</span>
      <span className="shrink-0"><b className={`font-medium ${tone(g.eur)}`}>{signedEur(g.eur)}</b> <span className="ml-2 text-ink-muted">{pct(g.pct)}</span></span>
    </li>
  ));
  const missing = noQuoteToday(positions, daily);
  const item = (r: (typeof rows)[number], line: boolean) => (
    <li key={r.id} className={`num flex items-center justify-between gap-4 py-2 ${line ? 'border-t-[1.5px] border-line-soft' : ''}`}>
      <div className="min-w-0"><div className="text-sm font-medium text-ink">{r.warn && <i aria-hidden="true" className="mr-2 inline-block h-2 w-2 rounded-full bg-accent-amber align-middle" />}{r.title}</div><div className="text-[13px] text-ink-muted">{r.detail}</div></div>
      {r.go && (r.cta
        ? <button type="button" onClick={() => { if (r.auto) askAutomations(); go(r.go!); }} className="press shrink-0 rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-3 py-1 text-[13px] font-medium text-ink hover:bg-bg-hover">{r.cta}</button>
        : <button type="button" onClick={() => go(r.go!)} className="shrink-0 text-[13px] font-medium text-brand hover:underline">{r.go === 'agenda' ? 'Agenda ›' : 'Voir ›'}</button>)}
    </li>
  );
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <DashCard label="Ta journée" className={minH}>
        <DashTitle title={<>Ta journée <span className="font-normal text-ink-muted">{longDay(past && b ? b.day : today)}</span></>} right={before && (
          <button type="button" onClick={() => setPast((v) => !v)} className="text-[13px] font-medium text-brand hover:underline">{past ? 'revenir à aujourd’hui ›' : `voir celle de ${dayWord(before.day, today).toLowerCase() === 'hier' ? 'la veille' : longDay(before.day)} ›`}</button>
        )} />
        <div ref={session} className="mt-2">
          {b ? (
            <>
              <p className="num text-[17px] leading-snug text-ink" title={past ? undefined : `Variation de la séance sur tes lignes cotées.${noQuoteText(missing)}`}>
                {dayWord(b.day, past ? b.day : today).replace('Aujourd’hui', past ? 'Ce jour-là' : 'Aujourd’hui')}, tes titres ont {b.eur >= 0 ? 'gagné' : 'perdu'} <b className={`font-semibold ${tone(b.eur)}`}>{eur0(Math.abs(b.eur))}</b> ({pct(b.pct)}){vs ? `, ${vs} ${b.bench!.words} (${pct(b.bench!.pct)})` : ''}.
              </p>
              {list.length > 0 ? (
                <>
                  <ul className="num mt-4 grid grid-cols-2 gap-x-10 text-[14px]">
                    {titleRows(list)}
                  </ul>
                  {rest.length > 0 && <Unfold open={more}><ul className="num grid grid-cols-2 gap-x-10 text-[14px]">{titleRows(rest)}</ul></Unfold>}
                  {rest.length > 0 && <button type="button" aria-expanded={more} onClick={() => setMore((v) => !v)} className="mr-6 text-[13px] font-medium text-brand hover:underline">{more ? 'Afficher moins' : `Afficher plus (${rest.length})`}</button>}
                  {b.mood && <span className="mr-6 text-[13px] text-ink-muted" title="Ambiance du marché américain, d’après l’indice de peur VIX">Ambiance du marché : <b className="font-medium text-ink">{b.mood}</b></span>}
                </>
              ) : (
                <div className="mt-4 grid grid-cols-3 gap-4">
                  {b.moves.map((m, i) => (
                    <div key={m.name} className={tile} title={m.eur === undefined ? `${m.name} : une de tes lignes qui ont le plus bougé` : i === 0 ? `${m.name} : la ligne qui a le plus compté dans ta journée, en euros` : `${m.name} : la ligne qui a le plus bougé en %, parmi les autres`}>
                      <div className="truncate text-[13px] text-ink-muted">{m.name}</div>
                      <div className={`mt-1 text-[17px] font-medium ${tone(m.pct)}`}>{m.eur === undefined ? pct(m.pct) : <>{signedEur(m.eur)} <span className="whitespace-nowrap text-[13px] font-normal text-ink-muted">{pct(m.pct)}</span></>}</div>
                      {m.eur !== undefined && <div className="text-[13px] text-ink-muted">{i === 0 ? 'a le plus compté' : 'a le plus bougé'}</div>}
                    </div>
                  ))}
                  {b.mood && <div className={tile} title="Ambiance du marché américain, d’après l’indice de peur VIX"><div className="text-[13px] text-ink-muted">Ambiance</div><div className="mt-1 text-[17px] font-medium text-ink">{b.mood.replace(/^./, (c) => c.toUpperCase())}</div></div>}
                </div>
              )}
              {!past && <button type="button" onClick={() => go('market')} className="mt-4 text-[13px] font-medium text-brand hover:underline">Le marché du jour ›</button>}
            </>
          ) : <div className="text-sm text-ink-muted">{!positions.length ? 'Ajoute tes titres dans Investissements : tu verras ici ce qu’ils ont fait à chaque séance.' : daily === null ? <Loading text="Lecture des cours…" /> : 'Aucun cours lu pour l’instant : réessaie avec « actualiser ».'}</div>}
        </div>
      </DashCard>
      <DashCard label="À venir et à faire" className={minH}>
        <DashTitle title="À venir et à faire" right={rows.length > shown && <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className="text-[13px] font-medium text-brand hover:underline">{all ? 'Réduire' : `Tout voir (${rows.length}) ›`}</button>} />
        {rows.length === 0 && <p className="text-sm text-ink-muted">Rien de prévu et rien d’urgent.</p>}
        <ul>{rows.slice(0, shown).map((r, i) => item(r, i > 0))}</ul>
        <Unfold open={all && rows.length > shown}><ul>{rows.slice(shown).map((r) => item(r, true))}</ul></Unfold>
      </DashCard>
    </div>
  );
}
