import { Search } from 'lucide-react';
import type { AppState } from '@/types';
import type { WatchItem } from '@/watchlist';
import TickerSearch from '@/components/TickerSearch';
import { useTitleSheet, type Picked } from '@/components/analysis/useTitleSheet';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { useLocalStorage } from '@/useLocalStorage';

/**
 * « Analyser un titre », on top of « Mes titres »: any share or fund, by its name, ticker or ISIN, opens the full sheet
 * (chart and figures, company, dividend, competitors), without buying it; « Suivre » adds it to the watchlist.
 */
export default function TitleTool({ state, set, watch, setWatch }: {
  state: AppState; set: (fn: (p: AppState) => AppState) => void; watch: WatchItem[]; setWatch: (v: WatchItem[] | ((p: WatchItem[]) => WatchItem[])) => void;
}) {
  const [recent, setRecent] = useLocalStorage<Picked[]>('noobtrack-analyses-recentes', []);
  const held = state.holdings.map((h) => ({ ticker: h.ticker, name: h.name, isin: h.isin }));
  const { pick: openSheet, status, sheet } = useTitleSheet({ state, set, watch, setWatch });
  const pick = (s: Picked) => {
    setRecent((r) => [s, ...r.filter((x) => x.symbol !== s.symbol)].slice(0, 6));
    void openSheet(s);
  };
  return (
    <section className={`${DASH_FRAME} px-5 py-4 sm:px-6`} aria-label="Analyser un titre">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink"><Search size={16} className="text-brand" aria-hidden="true" />Analyser un titre</h2>
      <p className="text-[13px] text-ink-muted">N’importe quelle action ou ETF, même si tu ne l’as pas : graphique, comptes de l’entreprise, prix et dividende.</p>
      <div className="mt-3"><TickerSearch held={held} onPick={(s) => pick({ symbol: s.symbol, name: s.name, isin: s.isin, type: s.type })} /></div>
      {status && <p className="mt-2 text-[13px] text-ink-muted">{status}</p>}
      {recent.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[12.5px] text-ink-muted">Dernières recherches :</span>
          <div className="contents">
            {recent.map((r) => (
              <button key={r.symbol} type="button" onClick={() => pick(r)} className="rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-3 py-1 text-[12.5px] font-medium text-ink hover:bg-bg-hover" title={`Rouvrir la fiche de ${r.name}`}>
                {r.name} <span className="text-ink-faint">{r.symbol}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {sheet}
    </section>
  );
}
