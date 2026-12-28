import { F } from '@/forme';
import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fr } from '@/format';
import { fetchCandles, type Candle } from '@/priceStats';
import { trends } from '@/chartTrends';
import type { Valuation } from '@/useValuation';
import type { Verdict } from '@/glance';
import Help from '@/components/analysis/Help';
import { HELP } from '@/helpTexts';
import type { Order } from '@/titleChart/types';

const TitleChart = lazy(() => import('@/components/analysis/chart/TitleChart'));
const TREND_CLS = { haussière: 'bg-gain/15 text-gain', baissière: 'bg-accent-red/10 text-accent-red', neutre: 'bg-bg-hover text-ink-muted' };
const NONE: Order[] = [];

/** The price of a title: its short, medium and long trends, then its chart. `orders`, `avg`: the user's own, in the currency of the price. */
export default function PriceChart({ pts, symbol, ccyNote, unit, orders = NONE, avg = null, valuation, trendsBelow = false, verdict, extra, children }: { pts: Candle[]; symbol: string; ccyNote: string; unit: string; orders?: Order[]; avg?: number | null; valuation?: Valuation; /** The chart first (the sheet of a title: its tab already sums up the trends). */ trendsBelow?: boolean; verdict?: Verdict; extra?: ReactNode; children?: ReactNode }) {
  const [all, setAll] = useState<Candle[] | null | 'err'>(null);
  useEffect(() => {
    let live = true; setAll(null);
    fetchCandles([symbol], undefined, 'max').then((r) => { const x = r[symbol]; if (live) setAll(x && 'points' in x && x.points.length ? x.points : 'err'); }).catch(() => live && setAll('err'));
    return () => { live = false; };
  }, [symbol]);
  const tr = useMemo(() => trends(pts), [pts]), wait = <p className="py-24 text-center text-[13px] text-ink-muted">Lecture de tout l’historique…</p>;
  const trendTiles = (
      <div className={`${trendsBelow ? 'mt-3' : 'mb-3'} grid gap-2 sm:grid-cols-3`} aria-label="Tendances">
        {tr.map((t) => (
          <div key={t.days} className="rounded-lg bg-bg-hover/60 px-3 py-2" title={`Cours face à sa moyenne des ${t.days} dernières séances et pente de cette moyenne : au-dessus d’une moyenne qui monte = haussière, sous une moyenne qui baisse = baissière, sinon neutre.`}>
            <div className="text-xs text-ink-muted">Tendance sur {t.label} · {t.days} jours de bourse<Help text={HELP.trends} /></div>
            <div className="mt-0.5 flex items-center gap-2"><span className={`rounded-full px-2 py-0.5 text-[12.5px] font-semibold ${TREND_CLS[t.state]}`}>{t.state}</span>
              {t.gapPct !== null && <span className="num text-xs text-ink-muted">cours {t.gapPct >= 0 ? '+' : '−'}{fr(Math.abs(t.gapPct), 1)}{'\u00a0'}% face à sa moyenne</span>}</div>
          </div>
        ))}
      </div>
  );
  const trendRows = (
    <div aria-label="Tendances" className="border-t border-line pt-2.5">
      <div className="mb-1 text-[12.5px] font-semibold text-ink">Tendances<Help text={HELP.trends} /></div>
      {tr.map((t) => <div key={t.days} className="flex items-center justify-between gap-2 py-[3px] text-[12.5px] text-ink-muted" title={`Cours face à sa moyenne des ${t.days} dernières séances et pente de cette moyenne`}><span>{t.label}</span><span className="num flex items-center gap-2">{t.gapPct !== null && <span>{t.gapPct >= 0 ? '+' : '−'}{fr(Math.abs(t.gapPct), 1)}{'\u00a0'}%</span>}<span className={`w-[74px] rounded-full py-0.5 text-center font-semibold ${TREND_CLS[t.state]}`}>{t.state}</span></span></div>)}
    </div>
  );
  return (
    <div className={`rounded-xl border border-line bg-bg-card ${trendsBelow ? 'p-2.5' : 'px-4 py-3'}`}>
      {!trendsBelow && trendTiles}
      {all === 'err' && <p className="mb-2 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Tout l’historique n’a pas pu être lu sur Yahoo Finance : le graphique s’arrête à 10 ans, sans les bougies d’un mois.</p>}
      {all === null ? wait : <Suspense fallback={wait}><TitleChart key={symbol} symbol={symbol} daily={pts} monthly={all === 'err' ? null : all} unit={unit || '\u00a0'} ccyNote={ccyNote} orders={orders} avg={avg} valuation={valuation} verdict={verdict} aside={trendsBelow ? (F() === 'C' && Array.isArray(extra) ? [<div key="r" className="flex flex-col gap-3">{trendRows}{extra[0]}</div>, extra[1], extra[2]] as unknown as ReactNode : F() === 'B' || F() === 'D' || F() === 'E' || F() === 'F' || F() === 'G' ? <i /> : <>{trendRows}{extra}</>) : undefined} /></Suspense>}
      {children}
    </div>
  );
}
