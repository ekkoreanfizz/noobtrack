import type { AppState } from '@/types';
import type { WatchItem } from '@/watchlist';
import TickerSearch from '@/components/TickerSearch';
import { useTitleSheet, type Picked } from '@/components/analysis/useTitleSheet';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { useLocalStorage } from '@/useLocalStorage';

/**
 * The only search of « Mes titres », above its tabs: any share or fund, by its name, ticker or ISIN, opens the full sheet
 * (chart and figures, company, dividend, competitors), without buying it; « Suivre » adds it to the watchlist.
 */
export default function TitleTool({ state, set, watch, setWatch, onText, narrow, onPick, said }: {
  state: AppState; set: (fn: (p: AppState) => AppState) => void; watch: WatchItem[]; setWatch: (v: WatchItem[] | ((p: WatchItem[]) => WatchItem[])) => void;
  /** What is being typed: the rated list below follows it. */
  onText?: (v: string) => void; narrow?: boolean; onPick?: (s: Picked) => void; said?: string | null;
}) {
  const [recent, setRecent] = useLocalStorage<Picked[]>('noobtrack-analyses-recentes', []);
  const held = state.holdings.map((h) => ({ ticker: h.ticker, name: h.name, isin: h.isin }));
  const { pick: openSheet, status, sheet } = useTitleSheet({ state, set, watch, setWatch });
  const pick = (s: Picked) => {
    setRecent((r) => [s, ...r.filter((x) => x.symbol !== s.symbol)].slice(0, 6));
    if (onPick) onPick(s); else void openSheet(s);
  };
  if (narrow) return <><TickerSearch narrow held={held} onText={onText} onPick={(s) => pick({ symbol: s.symbol, name: s.name, isin: s.isin, type: s.type })} />{said && <p className="mt-2 text-[13px] text-ink-muted">{said}</p>}</>;
  return (
    <section className={`${DASH_FRAME} px-6 py-4`} aria-label="Chercher un titre">
      <TickerSearch held={held} onText={onText} onPick={(s) => pick({ symbol: s.symbol, name: s.name, isin: s.isin, type: s.type })} />
      {status && <p className="mt-2 text-[13px] text-ink-muted">{status}</p>}
      {recent.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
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
