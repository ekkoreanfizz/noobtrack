import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { realizedGains } from '@/realized';
import { fromStatements } from '@/contractApply';
import { fetchDividendHistory } from '@/dividendStats';
import { newDividends } from '@/dividendsAuto';
import { closesRange, fetchLineCloses } from '@/lineCloses';
import type { DailyCloses } from '@/dailyPerformance';
import { flowsOf, rateOfReturn } from '@/returnRate';
import PerformanceCurve from '@/components/PerformanceCurve';
import ContractEvolution from '@/components/ContractEvolution';
import { DashCard } from '@/components/dashboard/DashCard';
import { onlyAccounts } from '@/components/portfolio/tabs/ScopePills';
import { FIRST, eur0, fr, plural } from '@/format';

const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
const tone = (v: number) => (v > 0.5 ? 'text-gain' : v < -0.5 ? 'text-accent-red' : 'text-ink');
const longDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(...FIRST);

function Figure({ label, value, color, note, title }: { label: string; value: string; color: string; note?: React.ReactNode; title: string }) {
  return (
    <DashCard label={label}>
      <div title={title}>
        <div className="text-[13px] text-ink-muted">{label}</div>
        <div className={`font-display num mt-0.5 text-[25px] font-semibold ${color}`}>{value}</div>
        {note && <div className="num mt-0.5 text-[12.5px] text-ink-muted">{note}</div>}
      </div>
    </DashCard>
  );
}

/** Investissements › Performance: gain on the prices, dividends, yearly return with everything in, then the curve against an index. */
export default function PerformanceTab({ state: all, onImport, onDividends }: { state: AppState; onImport: (envelopeId: string) => void; onDividends: () => void }) {
  // Accounts read from the insurer's statements have no dated purchase: their own evolution is shown instead.
  const contracts = all.brokerEnvelopes.filter((e) => fromStatements(all, e.id));
  const state = useMemo(() => onlyAccounts(all, new Set(all.brokerEnvelopes.filter((e) => !fromStatements(all, e.id)).map((e) => e.id))), [all]);
  const today = new Date().toISOString().slice(0, 10);
  const positions = useMemo(() => computePositions(state), [state]);
  const value = positions.reduce((s, p) => s + p.value, 0), latent = positions.reduce((s, p) => s + p.pnl, 0);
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
      {positions.length > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          <Figure label="Gain sur les cours" value={signed(latent + sold)} color={tone(latent + sold)} title="Ce que tes titres ont gagné ou perdu par rapport à ce que tu les as payés, frais compris, ventes comprises"
            note={Math.abs(sold) > 0.5 ? `dont ${signed(sold)} sur tes ventes` : `sur ${eur0(positions.reduce((s, p) => s + p.cost, 0))} investis`} />
          <Figure label="Dividendes reçus" value={signed(dividends)} color={tone(dividends)} title="Tous les dividendes notés dans l’appli"
            note={missing ? <button type="button" onClick={onDividends} className="font-semibold text-brand hover:underline">{plural(missing, 'dividende')} à ajouter ›</button> : 'notés dans l’appli'} />
          <Figure label={short ? 'Rendement, tout compris' : 'Rendement par an, tout compris'} color={shownRate === null ? 'text-ink' : tone(shownRate * 10)}
            value={shownRate === null ? '—' : `${shownRate >= 0 ? '+' : '−'}${fr(Math.abs(shownRate), 1)}\u00a0%`}
            title="Cours, dividendes et frais, en tenant compte de la date de chaque achat et de chaque vente. Une ligne que tu avais déjà en l’ajoutant compte à partir de ce jour-là, au cours de ce jour."
            note={shownRate !== null ? `depuis le ${longDay(first)}` : initial && !closes ? 'lecture des cours…' : rate === null && first > new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10) ? 'à partir d’un mois de suivi' : 'pas calculable : un cours manque'} />
        </div>
      )}
      {(positions.length > 0 || !contracts.length) && (
        <DashCard label="Évolution de tes titres">
          <PerformanceCurve title="Évolution de tes titres" orders={state.brokerOrders} holdings={state.holdings} envelopes={state.brokerEnvelopes} dividends={state.dividends} />
          {contracts.length > 0 && <p className="mt-1 text-xs text-ink-muted">Sans {contracts.map((e) => e.name).join(', ')} : {contracts.length > 1 ? 'leur évolution vient' : 'son évolution vient'} des relevés de l’assureur. Choisis le compte en haut pour la voir.</p>}
        </DashCard>
      )}
      {!positions.length && contracts.map((e) => (
        <DashCard key={e.id} label={`Évolution · ${e.name}`}><ContractEvolution statements={e.statements!} onImport={() => onImport(e.id)} /></DashCard>
      ))}
    </>
  );
}
