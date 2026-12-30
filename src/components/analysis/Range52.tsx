import { fr } from '@/format';
import { range52, type Candle } from '@/priceStats';
import { pctS } from '@/components/analysis/fmt';
import Help from '@/components/analysis/Help';
import { HELP } from '@/helpTexts';

/** Where the price stands between its lowest and its highest of 52 weeks. `more`: added to the « ? ». */
export default function Range52({ pts, more = '' }: { pts: Candle[]; more?: string }) {
  const r = range52(pts);
  if (!r) return null;
  return (
    <div className="border-t border-line pt-4">
      <h3 className="mb-3 text-[14px] font-semibold text-ink">Sur 52 semaines<Help text={HELP.range52 + more} /></h3>
      <div className="relative h-2 rounded bg-gradient-to-r from-accent-red/20 via-bg-hover to-gain/20" title={r.fromHigh > -0.05 ? 'Au plus haut' : `${pctS(r.fromHigh)} sous son plus haut`}><i className="absolute -top-1 h-4 w-1 rounded bg-ink" style={{ left: `calc(${r.position * 100}% - 2px)` }} /></div>
      <div className="mt-2 flex justify-between text-[12.5px] text-ink-muted"><span>{fr(r.low, 2)}</span><span>{fr(r.high, 2)}</span></div>
    </div>
  );
}
