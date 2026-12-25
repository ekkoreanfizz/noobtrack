import { useEffect, useMemo, useState } from 'react';
import { fetchCandles, type Candle } from '@/priceStats';
import { trends } from '@/chartTrends';
import { watchSignals } from '@/chartPatterns';
import { useCompany } from '@/useCompany';
import type { LineDividend } from '@/dividendStats';
import { chartVerdict, companyVerdict, dividendVerdict, scoreVerdict, type Verdict } from '@/glance';
import type { TabRead } from '@/components/analysis/SheetTabs';
import { priceVerdict } from '@/valuationWords';
import type { Valuation } from '@/useValuation';
import type { CompanyScore } from '@/scores';
import { HELP } from '@/helpTexts';

/** The sheet at a glance: the price chart, the company, its price and its dividend in a word each, carried by the tabs. */
export function useGlance({ symbol, isin, searching = false, fund = false, dividend, valuation, score }: { symbol: string; isin?: string; searching?: boolean; fund?: boolean; dividend: LineDividend | null; valuation: Valuation; score: CompanyScore | null }): TabRead[] {
  const [pts, setPts] = useState<Candle[] | 'err' | null>(null);
  useEffect(() => {
    let live = true; setPts(null);
    fetchCandles([symbol], undefined, '10y').then((r) => { const x = r[symbol]; if (live) setPts(x && 'points' in x ? x.points : 'err'); }).catch(() => live && setPts('err'));
    return () => { live = false; };
  }, [symbol]);
  const co = useCompany(fund ? undefined : isin);
  const chart = useMemo<Verdict>(() => (pts === 'err' ? { tone: 'none', word: 'Non lu', why: 'cours illisibles pour le moment' } : pts ? chartVerdict(trends(pts), watchSignals(pts)) : { tone: 'none', word: 'Lecture…', why: 'lecture des cours' }), [pts]);
  const company: Verdict = fund ? { tone: 'none', word: 'Fonds (ETF)', why: 'pas de comptes d’entreprise à lire' }
    : scoreVerdict(score) ?? companyVerdict(co.data?.years, !isin ? (searching ? 'searching' : 'noisin') : co.loading && !co.data ? 'loading' : co.error && !co.data ? 'error' : 'ok');
  return [
    { id: 'risque', label: 'Cours', verdict: chart, hint: HELP.glanceChart },
    { id: 'entreprise', label: 'Entreprise', verdict: company, hint: score ? HELP.glanceScore : HELP.glanceCompany },
    { id: 'prix', label: 'Prix', verdict: priceVerdict(valuation), hint: HELP.glancePrice },
    ...(dividend ? [{ id: 'dividende' as const, label: 'Dividende', verdict: dividendVerdict(dividend), hint: HELP.glanceDividend }] : []),
  ];
}
