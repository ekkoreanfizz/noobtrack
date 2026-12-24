import { useEffect, useMemo, useState } from 'react';
import { fetchCandles, type Candle } from '@/priceStats';
import { trends } from '@/chartTrends';
import { watchSignals } from '@/chartPatterns';
import { useCompany } from '@/useCompany';
import type { LineDividend } from '@/dividendStats';
import { chartVerdict, companyVerdict, dividendVerdict, type Tone, type Verdict } from '@/glance';
import type { SheetTab } from '@/components/analysis/SheetTabs';
import { priceVerdict } from '@/valuationWords';
import type { Valuation } from '@/useValuation';
import Help, { VerdictLegend } from '@/components/analysis/Help';
import { HELP } from '@/helpTexts';

const DOT: Record<Tone, string> = { info: 'bg-brand', good: 'bg-gain', mid: 'bg-accent-amber', bad: 'bg-accent-red', none: 'bg-line-strong' };

/** « En un coup d’œil »: the chart, the company, the price, the dividend and the sector in one word each; a click opens the tab. */
export default function Glance({ symbol, isin, searching = false, fund = false, dividend, valuation, sector, onTab }: { symbol: string; isin?: string; searching?: boolean; fund?: boolean; dividend: LineDividend | null; valuation: Valuation; sector: Verdict | null; onTab: (t: SheetTab) => void }) {
  const [pts, setPts] = useState<Candle[] | null>(null);
  useEffect(() => {
    let live = true;
    fetchCandles([symbol], undefined, '10y').then((r) => { const x = r[symbol]; if (live && x && 'points' in x) setPts(x.points); }).catch(() => undefined);
    return () => { live = false; };
  }, [symbol]);
  const co = useCompany(fund ? undefined : isin);
  const tr = useMemo(() => (pts ? trends(pts) : []), [pts]);
  const sig = useMemo(() => (pts ? watchSignals(pts) : []), [pts]);
  const chart: Verdict = pts ? chartVerdict(tr, sig) : { tone: 'none', word: 'Lecture…', why: 'lecture des cours' };
  const company: Verdict = fund ? { tone: 'none', word: 'Fonds (ETF)', why: 'pas de comptes d’entreprise à lire' }
    : companyVerdict(co.data?.years, !isin ? (searching ? 'searching' : 'noisin') : co.loading && !co.data ? 'loading' : co.error && !co.data ? 'error' : 'ok');
  const div = dividendVerdict(dividend);
  const box = (title: string, v: Verdict, tab: SheetTab, hint: string, disabled = false) => (
    <button type="button" disabled={disabled} onClick={() => onTab(tab)} title={disabled ? hint : `${hint} Clique pour ouvrir l’onglet.`}
      className="min-w-[150px] flex-1 rounded-xl border border-line bg-bg-card px-3 py-2 text-left enabled:hover:bg-bg-hover disabled:cursor-default">
      <div className="text-xs text-ink-muted">{title}<Help text={hint} /></div>
      <div className="mt-0.5 flex items-center gap-1.5 text-[13.5px] font-semibold text-ink"><i className={`h-2 w-2 rounded-full ${DOT[v.tone]}`} />{v.word}</div>
      <div className="text-[12px] leading-snug text-ink-muted">{v.why}</div>
    </button>
  );
  return (
    <div className="mb-3" role="group" aria-label="En un coup d’œil">
      <div className="flex flex-wrap gap-2">
        {box('Graphique', chart, 'risque', HELP.glanceChart)}
        {box('Entreprise', company, 'entreprise', HELP.glanceCompany, fund)}
        {box('Prix', priceVerdict(valuation), 'prix', HELP.glancePrice)}
        {box('Dividende', div, 'dividende', HELP.glanceDividend, !dividend)}
        {sector && (
          <div title={HELP.glanceSector} className="min-w-[150px] flex-1 rounded-xl border border-line bg-bg-card px-3 py-2">
            <div className="text-xs text-ink-muted">Secteur<Help text={HELP.glanceSector} /></div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[13.5px] font-semibold text-ink"><i className={`h-2 w-2 rounded-full ${DOT[sector.tone]}`} />{sector.word}</div>
            <div className="text-[12px] leading-snug text-ink-muted">{sector.why}</div>
          </div>
        )}
      </div>
      <VerdictLegend info className="mt-1.5" />
    </div>
  );
}
