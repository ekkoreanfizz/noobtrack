import { useEffect, useState } from 'react';
import type { AppState } from '@/types';
import type { DailyCloses } from '@/dailyPerformance';
import { fetchDividendHistory, type DivResults } from '@/dividendStats';
import { FIRST, eur, plural, qty } from '@/format';
import { closesRange, fetchLineCloses } from '@/lineCloses';
import { answerSplit, splitCandidates, splitFixes, splitWords } from '@/splits';

const dayFr = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(...FIRST);

/** On top of Investissements: a line whose shares were split (or given free) after its purchase, with the correction ready. */
export default function SplitNotice({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const [read, setRead] = useState<{ results: DivResults; closes: Map<string, DailyCloses> } | null>(null);
  const lines = [...new Set(state.brokerOrders.map((o) => `${o.ticker}${o.date}`))].sort().join(',');
  useEffect(() => {
    let live = true;
    (async () => {
      const results = await fetchDividendHistory(state);
      const found = splitCandidates(state, results);
      if (!found.length) { if (live) setRead(null); return; }
      // Without the past closes there is no telling a corrected order from an old one: ask nothing then.
      const closes = await fetchLineCloses([...new Set(found.map((f) => f.ticker.toUpperCase()))], null, closesRange(state.brokerOrders));
      if (live) setRead({ results, closes });
    })().catch(() => { /* no network: next time */ });
    return () => { live = false; };
  }, [lines]); // eslint-disable-line react-hooks/exhaustive-deps

  const fixes = read ? splitFixes(state, read.results, read.closes) : [];
  if (!fixes.length) return null;
  const f = fixes[0];
  const account = state.brokerEnvelopes.find((e) => e.id === f.envelopeId)?.name;
  const broken = !Number.isInteger(f.qtyAfter) && Number.isInteger(f.qtyBefore);
  return (
    <section role="status" aria-label="Division d’actions" className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-accent-amber/40 bg-warn-bg px-5 py-4">
      <div className="min-w-[280px] flex-1 text-[13.5px] text-ink">
        <p className="font-semibold">{f.name} : {splitWords(f.split)} le {dayFr(f.split.date)}</p>
        <p className="mt-1">Tes ordres d’avant{account ? ` (${account})` : ''} comptent encore {plural(f.qtyBefore, 'action')} à {eur(f.pruBefore)}. Corrigés : <b className="num">{qty(f.qtyAfter)} actions à {eur(f.pruAfter)}</b>, pour le même montant investi.</p>
        <p className="mt-1 text-[12.5px] text-ink-muted">Compare avec le nombre d’actions affiché par ta banque.{broken ? ' Elle ne garde que des actions entières : le reste t’a sans doute été versé en argent.' : ''}{fixes.length > 1 ? ` Encore ${plural(fixes.length - 1, 'autre ligne', 'autres lignes')} après celle-ci.` : ''}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => set((p) => answerSplit(p, f, true))} className="btn-primary">Corriger mes ordres</button>
        <button type="button" onClick={() => set((p) => answerSplit(p, f, false))} className="btn-ghost" title="Tes ordres ne changent pas, et je ne te le redemande plus pour cette division">Mes chiffres sont déjà bons</button>
      </div>
    </section>
  );
}
