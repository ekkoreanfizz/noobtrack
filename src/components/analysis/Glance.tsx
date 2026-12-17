import { useEffect, useMemo, useState } from 'react';
import { fetchCandles, type Candle } from '@/priceStats';
import { trends } from '@/chartTrends';
import { watchSignals } from '@/chartPatterns';
import { useCompany } from '@/useCompany';
import type { LineDividend } from '@/dividendStats';
import { chartVerdict, companyVerdict, dividendVerdict, type Tone, type Verdict } from '@/glance';
import type { SheetTab } from '@/components/analysis/SheetTabs';

const DOT: Record<Tone, string> = { good: 'bg-gain', mid: 'bg-accent-amber', bad: 'bg-accent-red', none: 'bg-line-strong' };

/** « En un coup d’œil »: the chart, the company and the dividend in one word each; a click opens the tab. */
export default function Glance({ symbol, isin, dividend, onTab }: { symbol: string; isin?: string; dividend: LineDividend | null; onTab: (t: SheetTab) => void }) {
  const [pts, setPts] = useState<Candle[] | null>(null);
  useEffect(() => {
    let live = true;
    fetchCandles([symbol], undefined, '10y').then((r) => { const x = r[symbol]; if (live && x && 'points' in x) setPts(x.points); }).catch(() => undefined);
    return () => { live = false; };
  }, [symbol]);
  const co = useCompany(isin);
  const chart = useMemo(() => (pts ? chartVerdict(trends(pts), watchSignals(pts)) : { tone: 'none' as const, word: 'Lecture…', why: 'lecture des cours' }), [pts]);
  const company = companyVerdict(co.data?.years, !isin ? 'noisin' : co.loading && !co.data ? 'loading' : co.error && !co.data ? 'error' : 'ok');
  const div = dividendVerdict(dividend);
  const box = (title: string, v: Verdict, tab: SheetTab, hint: string, disabled = false) => (
    <button type="button" disabled={disabled} onClick={() => onTab(tab)} title={`${hint}${disabled ? '' : ' Clique pour ouvrir l’onglet.'}`}
      className="min-w-[180px] flex-1 rounded-xl border border-line bg-bg-card px-3 py-2 text-left enabled:hover:bg-bg-hover disabled:cursor-default">
      <div className="text-xs text-ink-muted">{title}</div>
      <div className="mt-0.5 flex items-center gap-1.5 text-[13.5px] font-semibold text-ink"><i className={`h-2 w-2 rounded-full ${DOT[v.tone]}`} />{v.word}</div>
      <div className="text-[12px] leading-snug text-ink-muted">{v.why}</div>
    </button>
  );
  return (
    <div className="mb-3" role="group" aria-label="En un coup d’œil">
      <div className="flex flex-wrap gap-2">
        {box('Graphique', chart, 'risque', 'Tendances court, moyen et long terme (20, 50 et 200 jours) et le signal du jour.')}
        {box('Entreprise', company, 'entreprise', 'Note de solidité (Piotroski) et dette, d’après les comptes officiels.')}
        {box('Dividende', div, 'dividende', 'Rendement sur 12 mois et régularité du dividende sur 10 ans.', !dividend)}
      </div>
      <p className="mt-1 text-[11px] text-ink-faint">Règles fixes, ni avis ni conseil.</p>
    </div>
  );
}
