import { useEffect, useMemo, useState } from 'react';
import type { LineDividend } from '@/dividendStats';
import Help from '@/components/analysis/Help';
import Loading from '@/components/Loading';
import Peers from '@/components/analysis/Peers';
import type { PeerList } from '@/components/analysis/usePeers';
import { bestOf, columnsOf, peersTitle, type Figures, type PeerRow } from '@/peerFigures';
import { watchCandles, type Candle } from '@/priceStats';
import { useScores } from '@/useScores';

const month = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

/** Yahoo's figures of the title and its peers, null while they are read; a company not read is absent. */
function useFigures(symbols: string[]): { data: Record<string, Figures>; failed: boolean; retry: () => void } | null {
  const key = symbols.join(','), [got, setGot] = useState<{ key: string; data: Record<string, Figures>; failed: boolean } | null>(null), [turn, setTurn] = useState(0);
  useEffect(() => {
    let live = true;
    fetch('/api/comparer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ symbols: key.split(',') }) }).then((r) => r.json())
      .then((j: { results?: Record<string, Figures | { error: string }> }) => { const data = Object.fromEntries(Object.entries(j.results ?? {}).filter((x): x is [string, Figures] => 'end' in x[1])); if (live) setGot({ key, data, failed: !Object.keys(data).length }); })
      .catch(() => live && setGot({ key, data: {}, failed: true }));
    return () => { live = false; };
  }, [key, turn]);
  return got?.key === key ? { ...got, retry: () => { setGot(null); setTurn((n) => n + 1); } } : null;
}

/** « Concurrents »: the company's score and figures beside those of its trade, then the price of each. */
export default function PeersSheet({ line, symbol, list }: { line: LineDividend; symbol: string; list: PeerList }) {
  const [own, setOwn] = useState<Candle[] | 'err' | null>(null);
  useEffect(() => { setOwn(null); return watchCandles(symbol, '10y', { got: setOwn, failed: () => setOwn('err') }); }, [symbol]);
  const scores = useScores().data, figures = useFigures([symbol, ...list.peers.map((p) => p.ticker)]);
  const known = useMemo(() => new Map(scores?.list.map((c) => [c.symbol, c])), [scores]);
  const rows: PeerRow[] = [{ ticker: symbol, name: line.name, own: true }, ...list.peers.map((p) => ({ ticker: p.ticker, name: p.name, own: false }))]
    .map((p) => ({ ...p, score: known.get(p.ticker.toUpperCase())?.global ?? null, figures: figures?.data[p.ticker] ?? null }))
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const columns = columnsOf(rows.some((r) => /société financière/.test(known.get(r.ticker.toUpperCase())?.verdict ?? ''))), best = columns.map((c) => bestOf(c, rows));
  const ends = new Map<string, string[]>();
  for (const r of rows) if (r.figures) ends.set(r.figures.end.slice(0, 7), [...(ends.get(r.figures.end.slice(0, 7)) ?? []), r.name]);
  const years = [...ends].sort((a, b) => b[1].length - a[1].length).map(([m, names], i, all) => `${month(`${m}-15`)}${all.length === 1 ? '' : ` pour ${i === 0 && names.length > 1 ? 'la plupart' : names.join(' et ')}`}`).join(', ');
  return (
    <div className="flex flex-col gap-3">
      {list.peers.length > 0 && (
        <section aria-label="Les chiffres des concurrents" className="rounded-xl border border-line bg-bg-card px-6 py-4">
          {!figures ? <Loading text="Lecture de leurs comptes…" /> : <>
            <h3 className="font-display text-[20px] font-semibold leading-tight text-ink">{peersTitle(rows)}</h3>
            <p className="mt-1 text-[13.5px] text-ink-muted">En vert, le meilleur chiffre de chaque colonne. Une marge ou une croissance plus forte peut expliquer un prix plus haut.</p>
            {figures.failed && <p className="mt-2 text-[13px] text-ink-muted">Leurs comptes n’ont pas pu être lus (connexion). <button type="button" onClick={figures.retry} className="font-medium text-brand hover:underline">Réessayer</button></p>}
            <div className="mt-3 overflow-x-auto">
              <table className="num w-full min-w-[720px] text-[14px]">
                <thead><tr className="border-b border-line text-left text-[13px] text-ink-muted"><th className="py-2 pl-2 font-normal">Entreprise</th>{columns.map((c) => <th key={c.id} className="py-2 pr-2 text-right font-normal">{c.label}<Help text={c.help} /></th>)}</tr></thead>
                <tbody>{rows.map((r) => (
                  <tr key={r.ticker} className={`border-b border-line last:border-0 ${r.own ? 'bg-bg-hover' : ''}`}>
                    <td className={`py-2.5 pl-2 text-ink ${r.own ? 'font-semibold' : ''}`}>{r.name}</td>
                    {columns.map((c, i) => { const v = c.value(r), t = v === null ? '–' : c.text(v); return <td key={c.id} className={`py-2.5 pr-2 text-right ${v !== null && t === best[i] ? 'font-semibold text-gain' : 'text-ink'}`}>{t}</td>; })}
                  </tr>
                ))}</tbody>
              </table>
            </div>
            {years && <p className="mt-3 text-[12.5px] text-ink-muted">Comptes annuels : {years}. Source : Yahoo Finance. « – » : chiffre non publié, ou pas comparable.</p>}
          </>}
        </section>
      )}
      {own === 'err' ? <p className="rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">L’historique des cours n’a pas pu être lu (connexion ou Yahoo Finance indisponible).</p>
        : own ? <Peers title="Leur cours" line={line} own={own} symbol={symbol} list={list} /> : <Loading text="Lecture de l’historique des cours…" />}
    </div>
  );
}
