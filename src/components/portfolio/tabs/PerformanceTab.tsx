import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { computePositions, type ComputedPosition } from '@/positions';
import { realizedGains } from '@/realized';
import { fromStatements } from '@/contractApply';
import { fetchDividendHistory } from '@/dividendStats';
import { newDividends } from '@/dividendsAuto';
import { closesRange, fetchLineCloses } from '@/lineCloses';
import type { DailyCloses } from '@/dailyPerformance';
import { flowsOf, rateOfReturn } from '@/returnRate';
import GainByLine from '@/components/portfolio/tabs/GainByLine';
import PerformanceCurve from '@/components/PerformanceCurve';
import ContractEvolution from '@/components/ContractEvolution';
import { DashCard } from '@/components/dashboard/DashCard';
import { onlyAccounts } from '@/components/portfolio/tabs/ScopePills';
import { FIRST, eur0, fr, plural } from '@/format';

const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
const tone = (v: number) => (v > 0.5 ? 'text-gain' : v < -0.5 ? 'text-accent-red' : 'text-ink');
const longDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(...FIRST);

function Figure({ label, value, color, note, title, big }: { label: string; value: string; color: string; note?: React.ReactNode; title: string; big?: boolean }) {
  return (
    <div title={title} className="px-4 first:pl-0">
      <div className="text-[13px] text-ink-muted">{label}</div>
      <div className={`font-display num mt-0.5 whitespace-nowrap font-semibold ${big ? 'text-[27px] leading-8' : 'text-[19px] leading-8'} ${color}`}>{value}</div>
      {note && <div className="num text-[12.5px] text-ink-muted">{note}</div>}
    </div>
  );
}

/** Investissements › Performance: gain on the prices, dividends, yearly return with everything in, then the curve against an index. */
export default function PerformanceTab({ state: all, onImport, onDividends, onOpenLine }: { state: AppState; onImport: (envelopeId: string) => void; onDividends: () => void; onOpenLine: (p: ComputedPosition) => void }) {
  // Accounts read from the insurer's statements have no dated purchase: their own evolution is shown instead.
  const contracts = all.brokerEnvelopes.filter((e) => fromStatements(all, e.id));
  const state = useMemo(() => onlyAccounts(all, new Set(all.brokerEnvelopes.filter((e) => !fromStatements(all, e.id)).map((e) => e.id))), [all]);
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
    let live = true;
    fetchLineCloses(initial.split(','), null, closesRange(state.brokerOrders)).then((c) => live && setCloses(c)).catch(() => live && setCloses(new Map()));
    return () => { live = false; };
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

  return (
    <>
      {lines.length > 0 && (
        <DashCard label="Ce que tu as gagné">
          <div className="flex flex-wrap items-start gap-y-4 [&>*+*]:border-l [&>*+*]:border-line [&>*]:min-w-[150px] [&>*]:flex-1">
            <Figure big label="Gagné en tout" value={signed(latent + sold + dividends)} color={tone(latent + sold + dividends)} title="Plus-value en cours, ventes et dividendes, avant impôt" note={`sur ${eur0(lines.reduce((s, p) => s + p.cost, 0))} investis`} />
            <Figure label="Sur tes lignes" value={signed(latent)} color={tone(latent)} title="Ce que valent tes lignes, moins ce que tu les as payées, frais compris" note="pas encore encaissé" />
            {Math.abs(sold) > 0.5 && <Figure label="Sur tes ventes" value={signed(sold)} color={tone(sold)} title="Prix de vente, moins les frais, moins ton prix de revient moyen" note="encaissé" />}
            {(dividends > 0.5 || missing > 0) && <Figure label="Dividendes" value={signed(dividends)} color={tone(dividends)} title="Tous les dividendes notés dans l’appli"
              note={missing ? <button type="button" onClick={onDividends} className="font-semibold text-brand hover:underline">{plural(missing, 'dividende')} à ajouter ›</button> : 'reçus'} />}
            {shownRate !== null && <Figure label={short ? 'Rendement' : 'Rendement par an'} color={tone(shownRate * 10)} value={`${shownRate >= 0 ? '+' : '−'}${fr(Math.abs(shownRate), 1)}\u00a0%`}
              title={`Cours, dividendes et frais, en tenant compte de la date de chaque achat et de chaque vente. Une ligne que tu avais déjà en l’ajoutant compte à partir de ce jour-là.${contracts.length ? ` Sans ${contracts.map((e) => e.name).join(', ')}, qui n’a pas d’achats datés.` : ''}`} note={`depuis le ${longDay(first)}`} />}
          </div>
          {shownRate !== null && <p className="mt-3 border-t border-line-soft pt-2.5 text-[12.5px] text-ink-muted"><b className="font-semibold text-ink">{short ? 'Rendement' : 'Rendement par an'}</b> : ce que ton argent a rapporté, ventes et dividendes compris, selon la date de chaque achat.</p>}
        </DashCard>
      )}
      {(positions.length > 0 || !contracts.length) && (
        <DashCard label="Évolution de tes titres">
          <PerformanceCurve title="Évolution de tes titres" orders={state.brokerOrders} holdings={state.holdings} envelopes={state.brokerEnvelopes} dividends={state.dividends} />
          {positions.length > 0 && <p className="mt-1 text-[12.5px] text-ink-muted"><b className="font-semibold text-ink">Toi, en %</b> : tes titres sans l’effet de tes versements, pour te comparer à un indice.</p>}
          {contracts.length > 0 && <p className="mt-1 text-[12.5px] text-ink-muted">Sans {contracts.map((e) => e.name).join(', ')} : choisis ce compte en haut pour voir son évolution, lue sur les relevés.</p>}
        </DashCard>
      )}
      {lines.length > 1 && <GainByLine lines={lines} onOpen={onOpenLine} />}
      {!positions.length && contracts.map((e) => (
        <DashCard key={e.id} label={`Évolution · ${e.name}`}><ContractEvolution statements={e.statements!} onImport={() => onImport(e.id)} /></DashCard>
      ))}
    </>
  );
}
