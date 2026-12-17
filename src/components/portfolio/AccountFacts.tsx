import { useEffect, useState } from 'react';
import type { AppState, BrokerEnvelope } from '@/types';
import type { ComputedPosition } from '@/positions';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';
import { fetchDividendHistory } from '@/dividendStats';
import { upcomingDividends } from '@/dividendsAuto';
import { realizedGains } from '@/realized';
import { cleanName } from '@/recap';
import { eur0, fr } from '@/format';

const box = 'flex flex-col gap-1 rounded-xl border-[1.5px] border-line bg-bg-base/40 px-4 py-3';
const more = 'mt-auto pt-1 text-left text-[12.5px] font-semibold text-brand hover:underline';

/**
 * « À savoir sur ce compte »: the dividends (received this year, expected over 12 months), the weight of the
 * biggest line, and the gains made on this year's sales.
 */
export default function AccountFacts({ state, env, positions, onHistory, onDividend }: {
  state: AppState; env: BrokerEnvelope; positions: ComputedPosition[]; onHistory: () => void; onDividend: () => void;
}) {
  const year = new Date().getFullYear();
  const fx = env.currency === 'USD' && env.fxRate ? env.fxRate : 1;
  const received = (state.dividends ?? []).filter((d) => d.envelopeId === env.id && d.date.startsWith(String(year))).reduce((s, d) => s + d.amount / fx, 0);
  const [expected, setExpected] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    setExpected(null);
    fetchDividendHistory(state).then((r) => { if (live && Object.values(r).some((x) => !('error' in x))) setExpected(upcomingDividends(state, r).filter((u) => u.envelopeId === env.id).reduce((s, u) => s + u.amount / fx, 0)); }).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [env.id, state.brokerOrders.length]);
  const stocks = positions.reduce((s, p) => s + p.value, 0);
  const biggest = positions.slice().sort((a, b) => b.value - a.value)[0];
  const realized = realizedGains(state, year).lines.filter((l) => l.envelopeId === env.id);
  const gain = realized.reduce((s, l) => s + l.gain, 0);
  if (!positions.length && !realized.length && !received) return null;
  return (
    <DashCard label="À savoir sur ce compte">
      <DashTitle title="À savoir sur ce compte" />
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className={box} title="Dividendes notés dans l’appli cette année. L’attendu reprend les versements des 12 derniers mois avec tes parts d’aujourd’hui : une estimation, une société peut changer ou sauter son dividende.">
          <span className="text-[12.5px] text-ink-muted">Dividendes {year}</span>
          <b className="font-display num text-[20px] font-semibold text-ink">{eur0(received)} reçus</b>
          <span className="num text-[12px] text-ink-muted">{expected === null ? 'attendus : pas encore lus' : expected > 0 ? `≈ ${eur0(expected)} attendus sur 12 mois` : 'aucun dividende attendu sur 12 mois'}</span>
          <button onClick={onDividend} className={more}>Noter un dividende ›</button>
        </div>
        {biggest && stocks > 0 && (
          <div className={box} title="Part de ta plus grosse ligne dans les titres du compte : au-delà d’un tiers, le compte dépend beaucoup d’elle.">
            <span className="text-[12.5px] text-ink-muted">Plus grosse ligne</span>
            <b className="font-display num text-[20px] font-semibold text-ink">{fr((biggest.value / stocks) * 100, 0)}&nbsp;% du compte</b>
            <span className="truncate text-[12px] text-ink-muted">{cleanName(biggest.name)}</span>
          </div>
        )}
        <div className={box} title="Gains (ou pertes) de tes ventes de cette année dans ce compte, par rapport au prix moyen d’achat, frais compris.">
          <span className="text-[12.5px] text-ink-muted">Plus-values réalisées {year}</span>
          <b className={`font-display num text-[20px] font-semibold ${gain > 0.5 ? 'text-gain' : gain < -0.5 ? 'text-accent-red' : 'text-ink'}`}>{gain >= 0.5 ? '+' : gain <= -0.5 ? '−' : ''}{eur0(Math.abs(gain))}</b>
          <span className="text-[12px] text-ink-muted">{realized.length ? `${realized.length} ligne${realized.length > 1 ? 's' : ''} vendue${realized.length > 1 ? 's' : ''} cette année` : 'aucune vente cette année'}</span>
          <button onClick={onHistory} className={more}>Historique des opérations ›</button>
        </div>
      </div>
    </DashCard>
  );
}
