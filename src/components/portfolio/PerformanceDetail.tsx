import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AppState } from '@/types';
import { computePositions, type ComputedPosition } from '@/positions';
import { realizedGains } from '@/realized';
import { fromStatements } from '@/contractApply';
import { curveOrders } from '@/contractPerf';
import { fetchDividendHistory } from '@/dividendStats';
import { newDividends } from '@/dividendsAuto';
import { closesRange, watchLineCloses } from '@/lineCloses';
import type { DailyCloses } from '@/dailyPerformance';
import { flowsOf, rateOfReturn } from '@/returnRate';
import GainByLine from '@/components/portfolio/tabs/GainByLine';
import PerformanceCurve from '@/components/PerformanceCurve';
import { onlyAccounts } from '@/components/portfolio/tabs/ScopePills';
import { FIRST, eur0, fr, plural } from '@/format';

const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
const longDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(...FIRST);

/** « Performance détaillée », under the accounts: what was won in all, the curve against an index, and the lines that make the gain. */
export default function PerformanceDetail({ state: all, onDividends, onOpenLine }: { state: AppState; onDividends: () => void; onOpenLine: (p: ComputedPosition) => void }) {
  // Accounts read from the insurer's statements have no dated purchase: they are in the curve, not in the yearly return.
  const contracts = all.brokerEnvelopes.filter((e) => fromStatements(all, e.id));
  const state = useMemo(() => onlyAccounts(all, new Set(all.brokerEnvelopes.filter((e) => !fromStatements(all, e.id)).map((e) => e.id))), [all]);
  const curve = useMemo(() => curveOrders(all), [all]);
  const today = new Date().toISOString().slice(0, 10);
  const positions = useMemo(() => computePositions(state), [state]);
  const value = positions.reduce((s, p) => s + p.value, 0);
  // The gain of every line, those of an insurer's contract too: same figure as in « Mes comptes ».
  const lines = useMemo(() => computePositions(all).filter((p) => p.qty > 0), [all]);
  const latent = lines.reduce((s, p) => s + p.pnl, 0);
  const sold = useMemo(() => realizedGains(state).total, [state]);
  const fxOf = (id: string) => { const e = state.brokerEnvelopes.find((x) => x.id === id); return e?.currency === 'USD' && e.fxRate ? e.fxRate : 1; };
  const dividends = (state.dividends ?? []).reduce((s, d) => s + d.amount / fxOf(d.envelopeId), 0);

  // Lines already held when they were typed in: they count from their price of that day.
  const initial = [...new Set(state.brokerOrders.filter((o) => o.initial && o.ticker !== 'DEPOT' && o.ticker !== 'DCA').map((o) => o.ticker.toUpperCase()))].sort().join(',');
  const [closes, setCloses] = useState<Map<string, DailyCloses> | null>(null);
  const [missing, setMissing] = useState(0);
  useEffect(() => {
    if (!initial) return;
    return watchLineCloses(initial.split(','), null, closesRange(state.brokerOrders), { got: setCloses, failed: () => setCloses(new Map()) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);
  useEffect(() => {
    let live = true;
    fetchDividendHistory(state).then((r) => live && setMissing(newDividends(state, r).length)).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.brokerOrders.length, state.dividends?.length]);

  const rate = useMemo(() => {
    const priceOn = (t: string, day: string) => {
      const c = closes?.get(t.toUpperCase());
      const d = c ? [...c.keys()].filter((k) => k <= day).sort().at(-1) : undefined;
      return d && Date.parse(day) - Date.parse(d) <= 10 * 864e5 ? c!.get(d) : undefined;
    };
    const flows = flowsOf(state, priceOn);
    return flows && rateOfReturn(flows, value, today);
  }, [state, closes, value, today]);
  const first = state.brokerOrders.filter((o) => o.ticker !== 'DEPOT' && o.ticker !== 'DCA').reduce((m, o) => (o.date < m ? o.date : m), '9999').slice(0, 10);
  const short = !!rate && rate.days < 365, shownRate = rate ? (short ? rate.total : rate.yearly) : null;

  const figure = (label: string, v: string, n: number, title: string, under?: ReactNode) => (
    <div title={title}><div className="text-[12.5px] text-ink-muted">{label}</div>
      <div className={`font-display num text-[22px] font-semibold leading-tight ${n > 0.5 ? 'text-gain' : n < -0.5 ? 'text-accent-red' : 'text-ink'}`}>{v}</div>{under && <div className="text-[12.5px] text-ink-muted">{under}</div>}</div>
  );
  const total = latent + sold + dividends;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-x-12 gap-y-4">
        {figure('Gagné en tout', signed(total), total, 'Plus-value en cours, ventes et dividendes, avant impôt', 'plus-value, ventes et dividendes')}
        {Math.abs(sold) > 0.5 && figure('Sur tes ventes', signed(sold), sold, 'Prix de vente, moins les frais, moins ton prix de revient moyen', 'encaissé')}
        {(dividends > 0.5 || missing > 0) && figure('Dividendes', signed(dividends), dividends, 'Tous les dividendes notés dans l’appli',
          missing ? <button type="button" onClick={onDividends} className="font-medium text-brand hover:underline">{plural(missing, 'dividende')} à ajouter ›</button> : 'reçus')}
        {shownRate !== null && figure(short ? 'Rendement' : 'Rendement par an', `${shownRate >= 0 ? '+' : '−'}${fr(Math.abs(shownRate), 1)}\u00a0%`, shownRate * 10,
          `Cours, dividendes et frais, en tenant compte de la date de chaque achat et de chaque vente. Une ligne que tu avais déjà en l’ajoutant compte à partir de ce jour-là.${contracts.length ? ` Sans ${contracts.map((e) => e.name).join(', ')}, qui n’a pas d’achats datés.` : ''}`, `depuis le ${longDay(first)}`)}
      </div>
      <div className="border-t border-line-soft pt-4">
        <PerformanceCurve title="Toi face à un indice" orders={curve} holdings={all.holdings} envelopes={all.brokerEnvelopes} dividends={all.dividends} />
      </div>
      {lines.length > 1 && <div className="border-t border-line-soft pt-4"><GainByLine lines={lines} onOpen={onOpenLine} /></div>}
    </div>
  );
}
