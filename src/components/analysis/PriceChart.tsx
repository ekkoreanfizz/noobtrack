import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fr } from '@/format';
import { watchCandles, type Candle } from '@/priceStats';
import { trends } from '@/chartTrends';
import type { Valuation } from '@/useValuation';
import type { Verdict } from '@/glance';
import NextDates from '@/components/analysis/NextDates';
import Help from '@/components/analysis/Help';
import { HELP } from '@/helpTexts';
import type { Order } from '@/titleChart/types';

const TitleChart = lazy(() => import('@/components/analysis/chart/TitleChart'));
const TREND_CLS = { haussière: 'bg-gain/15 text-gain', baissière: 'bg-accent-red/10 text-accent-red', neutre: 'bg-bg-hover text-ink-muted' };
const ARROW = { haussière: ['↗', 'text-gain'], baissière: ['↘', 'text-accent-red'], neutre: ['→', 'text-ink-muted'] };
const NONE: Order[] = [];

/** The price of a title: its short, medium and long trends, then its chart. `orders`, `avg`: the user's own, in the currency of the price. */
export default function PriceChart({ fund, pts, symbol, ccyNote, unit, orders = NONE, avg = null, valuation, sheet = false, verdict, facts, below, children }: { /** An ETF or a fund: its own supports. */ fund?: boolean; pts: Candle[]; symbol: string; ccyNote: string; unit: string; orders?: Order[]; avg?: number | null; valuation?: Valuation; /** In the sheet of a title: the chart fills the window, with `facts` and the trends on its right and `below` under it. */ sheet?: boolean; verdict?: Verdict; facts?: ReactNode; below?: ReactNode; children?: ReactNode }) {
  const [all, setAll] = useState<Candle[] | null | 'err'>(null);
  useEffect(() => {
    setAll(null);
    return watchCandles(symbol, 'max', { got: setAll, failed: () => setAll('err') });
  }, [symbol]);
  const tr = useMemo(() => trends(pts), [pts]), wait = <p data-loading className="py-24 text-center text-[13px] text-ink-muted">Lecture de tout l’historique…</p>;
  const trendTiles = (
      <div className={`mb-3 grid gap-2 sm:grid-cols-3`} aria-label="Tendances">
        {tr.map((t) => (
          <div key={t.days} className="rounded-lg bg-bg-hover/60 px-3 py-2" title={`Cours face à sa moyenne des ${t.days} dernières séances et pente de cette moyenne : au-dessus d’une moyenne qui monte = haussière, sous une moyenne qui baisse = baissière, sinon neutre.`}>
            <div className="text-xs text-ink-muted">Tendance sur {t.label} · {t.days} jours de bourse<Help text={HELP.trends} /></div>
            <div className="mt-0.5 flex items-center gap-2"><span className={`rounded-full px-2 py-0.5 text-[12.5px] font-medium ${TREND_CLS[t.state]}`}>{t.state}</span>
              {t.gapPct !== null && <span className="num text-xs text-ink-muted">cours {t.gapPct >= 0 ? '+' : '−'}{fr(Math.abs(t.gapPct), 1)}{'\u00a0'}% face à sa moyenne</span>}</div>
          </div>
        ))}
      </div>
  );
  const trendRows = (
    <div aria-label="Tendances" className="border-t border-line pt-4">
      <h3 className="mb-2 text-[14px] font-semibold text-ink">Tendances<Help text={HELP.trends} /></h3>
      {tr.map((t) => <div key={t.days} className="flex items-baseline justify-between gap-2 py-[3px] text-[13px] text-ink-muted" title={`Cours face à sa moyenne des ${t.days} dernières séances et pente de cette moyenne${t.gapPct === null ? '' : ` : ${t.gapPct >= 0 ? '+' : '−'}${fr(Math.abs(t.gapPct), 1)}\u00a0%`}`}><span>{t.label}</span>{t.gapPct === null ? <b className="font-normal">pas assez de cours</b> : <b className={`font-medium ${ARROW[t.state][1]}`}>{ARROW[t.state][0]} {t.state}</b>}</div>)}
    </div>
  );
  const short = all === 'err' && <p className="mb-2 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Tout l’historique n’a pas pu être lu sur Yahoo Finance : le graphique s’arrête à 10 ans, sans les bougies d’un mois.</p>;
  const chart = all === null ? wait : <Suspense fallback={wait}><TitleChart key={symbol} fund={fund} symbol={symbol} daily={pts} monthly={all === 'err' ? null : all} unit={unit || '\u00a0'} ccyNote={ccyNote} orders={orders} avg={avg} valuation={valuation} verdict={verdict} aside={sheet ? <>{facts}{trendRows}<NextDates symbol={symbol} /></> : undefined} below={sheet ? <>{children}{below}</> : undefined} /></Suspense>;
  if (sheet) return <>{short}{chart}</>;
  return (
    <div className="rounded-xl border border-line bg-bg-card px-4 py-3">
      {trendTiles}
      {short}
      {chart}
      {children}
    </div>
  );
}
