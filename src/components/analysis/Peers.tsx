import { F } from '@/forme';
import Loading from '@/components/Loading';
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { AppState } from '@/types';
import type { LineDividend } from '@/dividendStats';
import TickerSearch from '@/components/TickerSearch';
import { changeOver, fetchCandles, maxDrawdown, riskOf, RISK_HINT, type Candle } from '@/priceStats';
import { fr } from '@/format';
import { pctS, RISK_CLS, toneOf } from '@/components/analysis/fmt';

/** Where the peers of a title are kept when it is not a line (the watchlist keeps them with the followed title). */
export interface PeerStore { peers: Peer[]; auto?: boolean | 2; save: (next: Peer[]) => void }
export interface Peer { ticker: string; name: string; suggested?: boolean }

interface Row { ticker: string; name: string; own: boolean; suggested?: boolean; price: number | null; day: number | null; y1: number | null; y5: number | null; yieldPct: number | null; dd: number | null; risk: string | null; error?: boolean }

/** Dividends of the last 12 months ÷ last close, both in the listing currency. */
async function yields(tickers: string[], closes: Map<string, number>): Promise<Map<string, number | null>> {
  const from = new Date(); from.setFullYear(from.getFullYear() - 1);
  const out = new Map<string, number | null>();
  if (!tickers.length) return out;
  try {
    const r = await fetch('/api/dividends', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tickers, from: from.toISOString().slice(0, 10) }) });
    const res = (await r.json()).results ?? {};
    for (const t of tickers) {
      const d = res[t];
      const c = closes.get(t);
      out.set(t, d && Array.isArray(d.dividends) && c ? (d.dividends.reduce((s: number, x: { amount: number }) => s + x.amount, 0) / c) * 100 : null);
    }
  } catch { /* yields stay unknown */ }
  return out;
}

const rowOf = (ticker: string, name: string, own: boolean, pts: Candle[] | null): Row => pts && pts.length > 1
  ? { ticker, name, own, price: pts[pts.length - 1].close, day: (pts[pts.length - 1].close / pts[pts.length - 2].close - 1) * 100, y1: changeOver(pts, 252), y5: changeOver(pts, Math.min(pts.length - 1, 1255)) ?? null, yieldPct: null, dd: maxDrawdown(pts).pct, risk: riskOf(pts)?.label ?? null }
  : { ticker, name, own, price: null, day: null, y1: null, y5: null, yieldPct: null, dd: null, risk: null, error: true };

/** « Face à ses concurrents »: peers chosen by the user, compared on price, dividend and risk. */
export default function Peers({ line, own, symbol, state, set, store }: {
  line: LineDividend; own: Candle[]; symbol: string; state: AppState; set: (fn: (p: AppState) => AppState) => void; store?: PeerStore;
}) {
  const holding = state.holdings.find((h) => h.ticker === line.ticker && h.envelopeId === line.envelopeId);
  const peers = store ? store.peers : holding?.peers ?? [];
  /* Suggested before 1.9.41, some were of another trade (spirits beside perfumes): searched once more. */
  const known = store ? store.auto : holding?.peersAuto, auto = known === 2 || (!!known && !peers.some((p) => p.suggested));
  const save = (next: Peer[]) => (store ? store.save(next) : set((p) => ({
    ...p, holdings: p.holdings.map((h) => (h.ticker === line.ticker && h.envelopeId === line.envelopeId ? { ...h, peers: next, peersAuto: 2 } : h)),
  })));
  const [rows, setRows] = useState<Row[] | null>(null);
  const [adding, setAdding] = useState(false);
  const key = peers.map((p) => p.ticker).join(',');
  const [suggesting, setSuggesting] = useState(false);

  // Once per line: a few shares of the same industry, from Yahoo Finance; the user removes what doesn't fit.
  useEffect(() => {
    if ((!holding && !store) || auto || (!known && peers.length)) return;
    let live = true;
    setSuggesting(true);
    fetch('/api/concurrents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ symbol }) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: { peers?: { ticker: string; name: string }[] }) => {
        if (!live) return;
        const found = (j.peers ?? []).map((p) => ({ ticker: p.ticker, name: p.name, suggested: true }));
        const kept = peers.filter((p) => !p.suggested);
        save([...kept, ...found.filter((p) => !kept.some((k) => k.ticker === p.ticker))].slice(0, 6));
      })
      .catch(() => { /* tried again next time the sheet opens */ })
      .finally(() => live && setSuggesting(false));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, auto]);

  useEffect(() => {
    let live = true;
    const tickers = peers.map((p) => p.ticker);
    (tickers.length ? fetchCandles(tickers) : Promise.resolve({})).then(async (res) => {
      const pts = (t: string) => { const x = (res as Record<string, { points?: Candle[] }>)[t]; return x && x.points ? x.points : null; };
      const list = [rowOf(symbol, line.name, true, own), ...peers.map((p) => ({ ...rowOf(p.ticker, p.name, false, pts(p.ticker)), suggested: p.suggested }))];
      const closes = new Map<string, number>();
      closes.set(symbol, own[own.length - 1].close);
      for (const p of peers) { const q = pts(p.ticker); if (q?.length) closes.set(p.ticker, q[q.length - 1].close); }
      const y = await yields([symbol, ...peers.map((p) => p.ticker)], closes);
      if (live) setRows(list.map((r) => ({ ...r, yieldPct: y.get(r.ticker) ?? null })));
    }).catch(() => live && setRows([rowOf(symbol, line.name, true, own)]));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, symbol]);

  const th = 'py-1.5 font-normal';
  return (
    <div className="flex-1 rounded-xl border border-line bg-bg-card px-4 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-ink">Face à ses concurrents</h3>
        {peers.length < 6 && <button type="button" onClick={() => setAdding((a) => !a)} className="text-xs font-semibold text-brand hover:underline">{adding ? 'Fermer' : '+ Ajouter un concurrent'}</button>}
      </div>
      {adding && <div className="mt-2"><TickerSearch autoFocus held={[]} onPick={(s) => { if (s.symbol && s.symbol !== symbol && !peers.some((p) => p.ticker === s.symbol)) save([...peers, { ticker: s.symbol, name: s.name }]); setAdding(false); }} /></div>}
      {peers.length === 0 && !adding && <p className="mt-2 text-[13px] text-ink-muted">{suggesting ? 'Recherche d’entreprises du même métier…' : 'Ajoute 2 ou 3 entreprises du même secteur pour comparer leur cours, leur dividende et leur risque à ta ligne.'}</p>}
      {peers.length > 0 && (
        <div className="mt-1 overflow-x-auto">
          <table className="num w-full text-[13px]" style={{ minWidth: F() ? undefined : 760 }} data-court={'FG'.includes(F() || '-') ? '' : F()}>
            <thead><tr className="border-b border-line text-left text-xs text-ink-muted">
              <th className={th}>Entreprise</th><th className={`${th} text-right`} title="Dernier cours lu (dans la devise de cotation)">Cours</th><th className={`${th} text-right`} title="Variation de la dernière séance (en direct pendant la séance)">Jour</th><th className={`${th} text-right`} title="Évolution du cours sur 1 an">1 an</th><th className={`${th} text-right`} title="Évolution du cours sur 5 ans (ou depuis sa cotation)">5 ans</th>
              <th className={`${th} text-right`} title="Dividendes des 12 derniers mois ÷ cours">{F() ? 'Dividende' : 'Rendement dividende'}</th><th className={`${th} text-right`} title="Pire baisse d’un plus haut à un plus bas, sur 1 an">Pire baisse 1 an</th><th className={`${th} text-right`} title={RISK_HINT}>Risque</th><th className="w-6" />
            </tr></thead>
            <tbody>
              {(rows ?? []).map((r) => (
                <tr key={r.ticker} className="border-b border-line last:border-0">
                  <td className="py-2">{r.own ? <><b className="text-ink">{r.name}</b>{!F() && <span className="text-xs text-ink-muted"> · ta ligne</span>}</> : <span className="text-ink">{r.name}</span>}{r.suggested && <span className="ml-1.5 rounded-full bg-bg-hover px-1.5 py-px text-[10.5px] text-ink-muted" title="Ajouté automatiquement : une entreprise du même métier que Yahoo Finance rapproche de ta ligne. Retire-la avec la croix si elle ne te parle pas.">suggéré</span>}{r.error && <span className="ml-1 text-xs text-ink-faint">(cours introuvable)</span>}</td>
                  <td className="py-2 text-right text-ink">{r.price === null ? '—' : fr(r.price, 2)}</td>
                  <td className={`py-2 text-right ${toneOf(r.day)}`}>{pctS(r.day)}</td>
                  <td className={`py-2 text-right ${toneOf(r.y1)}`}>{pctS(r.y1)}</td>
                  <td className={`py-2 text-right ${toneOf(r.y5)}`}>{pctS(r.y5, 0)}</td>
                  <td className="py-2 text-right text-ink">{r.yieldPct === null ? '—' : `${fr(r.yieldPct, 1)}\u00a0%`}</td>
                  <td className="py-2 text-right text-accent-red">{pctS(r.dd)}</td>
                  <td className="py-2 text-right">{r.risk ? <span className={`rounded-full px-2 py-0.5 text-xs ${RISK_CLS[r.risk]}`}>{r.risk}</span> : '—'}</td>
                  <td className="py-2 text-right">{!r.own && <button type="button" title={`Retirer ${r.name}`} aria-label={`Retirer ${r.name}`} onClick={() => save(peers.filter((p) => p.ticker !== r.ticker))} className="text-ink-faint hover:text-ink"><X size={14} /></button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows && <Loading text="Lecture des cours…" className="py-2" />}
        </div>
      )}
      <p hidden={!!F()} className="mt-2 text-[11.5px] text-ink-faint">Cours et dividendes de Yahoo Finance{peers.some((p) => p.suggested) ? ' ; concurrents « suggérés » : entreprises du même métier que Yahoo Finance rapproche de ta ligne' : ''}. Le PER, les marges et la dette viendront plus tard (chiffres officiels des entreprises).</p>
    </div>
  );
}
