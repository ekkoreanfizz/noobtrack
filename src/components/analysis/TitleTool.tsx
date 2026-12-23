import { useState } from 'react';
import { Search } from 'lucide-react';
import type { AppState } from '@/types';
import type { WatchItem } from '@/watchlist';
import TickerSearch, { type PickedSecurity } from '@/components/TickerSearch';
import LineSheetModal from '@/components/analysis/LineSheetModal';
import { asLine } from '@/components/analysis/Watchlist';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { fetchPricesBatch } from '@/services/priceService';
import { useLocalStorage } from '@/useLocalStorage';
import { eur } from '@/format';

type Recent = Pick<PickedSecurity, 'symbol' | 'name' | 'isin' | 'type'>;

/**
 * « Analyser un titre »: any share or fund, by its name, ticker or ISIN, opens the full sheet
 * (chart and figures, company, dividend, competitors), without buying it; « Suivre » adds it to the watchlist.
 */
export default function TitleTool({ state, set, watch, setWatch }: {
  state: AppState; set: (fn: (p: AppState) => AppState) => void; watch: WatchItem[]; setWatch: (v: WatchItem[] | ((p: WatchItem[]) => WatchItem[])) => void;
}) {
  const [recent, setRecent] = useLocalStorage<Recent[]>('noobtrack-analyses-recentes', []);
  const [open, setOpen] = useState<{ s: Recent; price: number } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const held = state.holdings.map((h) => ({ ticker: h.ticker, name: h.name, isin: h.isin }));
  const pick = async (s: Recent) => {
    setStatus(`Lecture du cours de ${s.name}…`);
    setRecent((r) => [s, ...r.filter((x) => x.symbol !== s.symbol)].slice(0, 6));
    try {
      const q = (await fetchPricesBatch([{ ticker: s.symbol }])).get(s.symbol.toUpperCase());
      if (!q?.price) { setStatus(`Le cours de ${s.name} n’a pas pu être lu sur Yahoo Finance (connexion). Réessaie plus tard.`); return; }
      setStatus(null); setOpen({ s, price: q.price });
    } catch { setStatus(`Le cours de ${s.name} n’a pas pu être lu (connexion). Réessaie plus tard.`); }
  };
  const followed = open ? watch.some((w) => w.symbol === open.s.symbol) : false;
  const follow = () => open && !followed && setWatch((w) => [...w, { symbol: open.s.symbol, name: open.s.name, ...(open.s.isin ? { isin: open.s.isin } : {}), ...(open.s.type ? { type: open.s.type } : {}), added: new Date().toISOString().slice(0, 10) }]);
  return (
    <section className={`${DASH_FRAME} px-5 py-5 sm:px-6`} aria-label="Analyser un titre">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[rgb(var(--band-2))] text-white"><Search size={18} /></span>
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Analyser un titre</h2>
          <p className="text-[13px] text-ink-muted">N’importe quelle action ou ETF, même si tu ne l’as pas : tape son nom, son code (ticker) ou son ISIN pour ouvrir sa fiche complète.</p>
        </div>
      </div>
      <div className="mt-4 max-w-2xl"><TickerSearch held={held} onPick={(s) => pick({ symbol: s.symbol, name: s.name, isin: s.isin, type: s.type })} /></div>
      {status && <p className="mt-2 text-[13px] text-ink-muted">{status}</p>}
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {[
          ['Le graphique', 'Les tendances, les supports et résistances, les figures (triangle, double creux…) et le RSI.'],
          ['L’entreprise', 'Ses comptes officiels : chiffre d’affaires, bénéfices, dette, note de solidité.'],
          ['Le dividende', 'Ce qu’elle verse, sa régularité sur 10 ans, et ses concurrents à comparer.'],
        ].map(([t, d]) => (
          <div key={t} className="rounded-xl border-[1.5px] border-line bg-bg-hover/60 px-3 py-2.5"><div className="text-[13px] font-semibold text-ink">{t}</div><div className="mt-0.5 text-[12.5px] text-ink-muted">{d}</div></div>
        ))}
      </div>
      {recent.length > 0 && (
        <div className="mt-4">
          <div className="text-[12.5px] text-ink-muted">Tes dernières recherches</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {recent.map((r) => (
              <button key={r.symbol} type="button" onClick={() => pick(r)} className="rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-3 py-1 text-[12.5px] font-medium text-ink hover:bg-bg-hover" title={`Rouvrir la fiche de ${r.name}`}>
                {r.name} <span className="text-ink-faint">{r.symbol}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="mt-3 text-[11.5px] text-ink-faint">Cours Yahoo Finance, comptes officiels européens (ESEF). Règles fixes, ni avis ni conseil.</p>
      {open && (
        <LineSheetModal line={asLine({ symbol: open.s.symbol, name: open.s.name, type: open.s.type, added: '' }, open.price)} dividend={null} state={state} set={set} accountName="Analyse" isin={open.s.isin}
          subtitle={`${open.s.symbol}${open.s.type ? ` · ${open.s.type}` : ''} · cours ${eur(open.price)}`}
          actions={<button type="button" onClick={follow} disabled={followed} className={followed ? 'rounded-full border-[1.5px] border-line px-4 py-1.5 text-[13px] text-ink-muted' : 'btn-primary rounded-full py-1.5 text-[13px]'}>{followed ? '✓ Dans ta watchlist' : '+ Suivre ce titre'}</button>}
          onClose={() => setOpen(null)} />
      )}
    </section>
  );
}
