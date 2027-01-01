import { useEffect, useMemo, useState } from 'react';
import { watchCandles, type Candle } from '@/priceStats';
import { trends } from '@/chartTrends';
import { watchSignals } from '@/chartPatterns';
import { useCompany } from '@/useCompany';
import type { LineDividend } from '@/dividendStats';
import { chartVerdict, companyVerdict, dividendVerdict, scoreVerdict, type Verdict } from '@/glance';
import type { TabRead } from '@/components/analysis/SheetTabs';
import { priceVerdict } from '@/valuationWords';
import type { Valuation } from '@/useValuation';
import type { CompanyScore } from '@/scores';
import { useScores } from '@/useScores';
import { nth, rankOf } from '@/peerFigures';
import { HELP } from '@/helpTexts';

/** The sheet at a glance: the price chart, the company, its price and its dividend in a word each, carried by the tabs. */
export function useGlance({ symbol, isin, searching = false, fund = false, dividend, valuation, score, peers }: { symbol: string; isin?: string; searching?: boolean; fund?: boolean; dividend: LineDividend | null; valuation: Valuation; score: CompanyScore | null; peers: { ticker: string }[] }): TabRead[] {
  const [pts, setPts] = useState<Candle[] | 'err' | null>(null);
  useEffect(() => {
    setPts(null);
    return watchCandles(symbol, '10y', { got: setPts, failed: () => setPts('err') });
  }, [symbol]);
  const co = useCompany(fund ? undefined : isin, true);
  const chart = useMemo<Verdict>(() => (pts === 'err' ? { tone: 'none', word: 'Non lu', why: 'cours illisibles pour le moment' } : pts ? chartVerdict(trends(pts), watchSignals(pts)) : { tone: 'none', word: 'Lecture…', why: 'lecture des cours' }), [pts]);
  const company: Verdict = fund ? { tone: 'none', word: 'Fonds (ETF)', why: 'pas de comptes d’entreprise à lire' }
    : scoreVerdict(score) ?? companyVerdict(co.data?.years, !isin ? (searching ? 'searching' : 'noisin') : co.loading && !co.data ? 'loading' : co.error && !co.data ? 'error' : 'ok');
  const scores = useScores().data, rank = useMemo(() => rankOf(symbol, peers.map((p) => p.ticker), scores?.list ?? []), [symbol, peers, scores]);
  return [
    { id: 'risque', label: 'Cours', verdict: chart, hint: HELP.glanceChart },
    { id: 'entreprise', label: 'Entreprise', verdict: company, hint: score ? HELP.glanceScore : HELP.glanceCompany },
    { id: 'prix', label: 'Prix', verdict: priceVerdict(valuation), hint: HELP.glancePrice },
    { id: 'concurrents', label: 'Concurrents', verdict: rank ? { tone: 'info', word: `${nth(rank.at)} sur ${rank.of}`, why: `${nth(rank.at)} note sur ${rank.of} entreprises du même métier` } : { tone: 'none', word: peers.length ? 'À comparer' : 'À ajouter', why: peers.length ? 'pas de note pour les classer' : 'aucune entreprise du même métier pour l’instant' }, hint: HELP.glancePeers },
    ...(dividend ? [{ id: 'dividende' as const, label: 'Dividende', verdict: dividendVerdict(dividend), hint: HELP.glanceDividend }] : []),
  ];
}
