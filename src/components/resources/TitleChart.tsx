import { useEffect, useState } from 'react';
import PriceChart from '@/components/analysis/PriceChart';
import LineSheetModal from '@/components/analysis/LineSheetModal';
import { asLine } from '@/components/analysis/Watchlist';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { eur } from '@/format';
import { bigMoves, fetchCandles, type Candle } from '@/priceStats';
import { fetchPricesBatch } from '@/services/priceService';
import type { AppState } from '@/types';
import type { Tie } from '@/useMine';

/** The app's chart of what is being watched or read, with the full sheet and « + Suivre ». An index or a metal has no sheet. */
export default function TitleChart({ symbol, name, tie, plain = false, onFollow, state, set }: { symbol: string | null; name: string; tie: Tie; plain?: boolean; onFollow: (symbol: string, name: string) => void; state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const [data, setData] = useState<{ symbol: string; pts: Candle[] | null; currency: string | null } | null>(null);
  const [sheet, setSheet] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    setNote(null); setSheet(null);
    if (!symbol) return;
    let live = true;
    fetchCandles([symbol]).then((r) => { const x = r[symbol]; if (live) setData({ symbol, pts: x && 'points' in x && x.points.length > 1 ? x.points : null, currency: x && 'points' in x ? x.currency : null }); }, () => { if (live) setData({ symbol, pts: null, currency: null }); });
    return () => { live = false; };
  }, [symbol]);
  const ready = data?.symbol === symbol ? data : null;
  const unit = symbol?.startsWith('^') ? '\u00a0pts' : ready?.currency === 'EUR' ? '\u00a0€' : ready?.currency === 'USD' ? '\u00a0$' : '';
  const full = async () => {
    if (!symbol) return;
    setNote('Ouverture de la fiche…');
    try {
      const q = (await fetchPricesBatch([{ ticker: symbol }])).get(symbol.toUpperCase());
      if (!q?.price) throw new Error('no price');
      setNote(null); setSheet(q.price);
    } catch { setNote('Le cours n’a pas pu être lu (connexion). Réessaie plus tard.'); }
  };
  return (
    <section aria-label="Graphique" className={`${DASH_FRAME} px-5 py-4`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Le graphique de {name}</h2>
        {symbol && !plain && <div className="flex items-center gap-2">
          {note && <span className="text-[12.5px] text-ink-muted">{note}</span>}
          {!tie && <button type="button" onClick={() => onFollow(symbol, name)} className="rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-3 py-1 text-[13px] font-medium text-ink hover:bg-bg-hover">+ Suivre ce titre</button>}
          <button type="button" onClick={full} className="rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-3 py-1 text-[13px] font-medium text-ink hover:bg-bg-hover">Fiche complète</button>
        </div>}
      </div>
      {!symbol ? <p className="rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Le cours de ce titre n’a pas été trouvé sur Yahoo Finance.</p>
        : !ready ? <p className="py-6 text-[13px] text-ink-muted">Lecture du cours…</p>
        : ready.pts ? <PriceChart key={symbol} pts={ready.pts} symbol={symbol} ccyNote={plain || ready.currency === 'EUR' ? '' : ' (devise de cotation)'} unit={unit} moves={bigMoves(ready.pts).filter((m) => m.index >= ready.pts!.length - 126)} />
        : <p className="rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Le cours n’a pas pu être lu.</p>}
      {sheet !== null && symbol && <LineSheetModal line={asLine({ symbol, name, type: 'Action', added: '' }, sheet)} dividend={null} state={state} set={set} accountName="Analyse" subtitle={`${symbol} · cours ${eur(sheet)}`} onClose={() => setSheet(null)} />}
    </section>
  );
}
