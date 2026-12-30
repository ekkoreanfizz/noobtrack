import { useEffect, useState, type ReactNode } from 'react';
import Loading from '@/components/Loading';
import OldCloses from '@/components/OldCloses';
import { Modal } from '@/components/ui';
import PriceChart from '@/components/analysis/PriceChart';
import Range52 from '@/components/analysis/Range52';
import HeldContent from '@/components/analysis/HeldContent';
import SheetNav, { type SheetList } from '@/components/analysis/SheetNav';
import { pctS, toneOf } from '@/components/analysis/fmt';
import type { ClosesInfo } from '@/lineCloses';
import { watchCandles, type Candle } from '@/priceStats';

interface Props {
  title: string; sub?: string; symbol: string; /** Written after a price: « pts », « $ ». */ unit: string;
  /** The move shown on the page the sheet was opened from. */
  move: { pct: number; words: string } | null;
  list: SheetList; onClose: () => void; /** On the right of the chart, under the moves; shown alone when the prices can't be read. */ children?: ReactNode;
}

/** The sheet of what has a price but is no title (an index, a commodity): the chart of a title's sheet, without company, price or dividend. */
export default function MarketSheet({ title, sub, list, onClose, ...rest }: Props) {
  return (
    <Modal open page onClose={onClose} title={title} sub={sub} right={<SheetNav {...list} />}>
      <HeldContent of={list.at}><Body {...rest} /></HeldContent>
    </Modal>
  );
}

function Body({ symbol, unit, move, children }: Pick<Props, 'symbol' | 'unit' | 'move' | 'children'>) {
  const [pts, setPts] = useState<Candle[] | null>(null), [old, setOld] = useState<ClosesInfo | null>(null), [err, setErr] = useState(false);
  useEffect(() => watchCandles(symbol, '10y', { got: (p, _c, i) => { setPts(p); setOld(i); setErr(false); }, failed: () => setErr(true) }), [symbol]);
  if (!pts) return err ? (
    <div className="flex max-w-xl flex-col gap-4">
      <p className="rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">L’historique des cours n’a pas pu être lu (connexion ou Yahoo Finance indisponible).</p>
      {children}
    </div>
  ) : <Loading text="Lecture de l’historique des cours…" />;
  const year = pts.length > 252 ? (pts[pts.length - 1].close / pts[pts.length - 253].close - 1) * 100 : null;
  const facts = <>
    <div className="-mt-4 flex flex-wrap gap-x-4 text-[13px] text-ink-muted">
      {move && <span><b className={`text-[16px] font-medium ${toneOf(move.pct)}`}>{pctS(move.pct)}</b> {move.words}</span>}
      {year !== null && <span><b className={`text-[16px] font-medium ${toneOf(year)}`}>{pctS(year)}</b> sur 1 an</span>}
    </div>
    {children}
    <Range52 pts={pts} />
  </>;
  return (
    <div className="flex min-h-[calc(100vh/var(--ui-zoom,1)-86px)] flex-col gap-3">
      {old?.old && <OldCloses info={old} className="text-[12.5px] text-ink-muted" />}
      <PriceChart sheet facts={facts} pts={pts} symbol={symbol} ccyNote="" unit={`\u00a0${unit}`} />
    </div>
  );
}
