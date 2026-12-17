import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import type { ComputedPosition } from '@/positions';
import { cleanName, keyOf } from '@/recap';
import type { DayQuote } from '@/recap';
import { useIndices } from '@/useIndices';
import { dayGain } from '@/dayGain';
import { gainThisMonth } from '@/netWorthPeriod';
import { usePortfolioSnapshots } from '@/localSnapshots';
import { fetchCandles } from '@/priceStats';
import { fetchDividendHistory } from '@/dividendStats';
import { upcomingDividends, type UpcomingDividend } from '@/dividendsAuto';
import { eur, fr } from '@/format';

const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur(Math.abs(v), 0)}`;
const pct = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), d)}\u00a0%`;
const tone = (v: number) => (v > 0.5 ? 'text-gain' : v < -0.5 ? 'text-accent-red' : 'text-ink');
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const day = (iso: string) => `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
const WORLD = 'CW8.PA';

function Tile({ label, value, cls = 'text-ink', title, children }: { label: string; value: string; cls?: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-bg-card px-4 py-3.5" title={title}>
      <div className="text-[13px] text-ink-muted">{label}</div>
      <div className={`font-display num mt-0.5 text-[22px] sm:text-[24px] font-semibold ${cls}`}>{value}</div>
      <div className="num mt-1 text-[12.5px] leading-snug text-ink-muted">{children}</div>
    </div>
  );
}

/** « Vision rapide » of Investissements: unrealized gain, the day, the month (money added left out), the year's dividends. */
export default function InvestKpis({ state, positions, daily, pnl, pnlPct, invested, realized }: {
  state: AppState; positions: ComputedPosition[]; daily: Map<string, DayQuote> | null; pnl: number; pnlPct: number; invested: number; realized: number;
}) {
  const indices = useIndices();
  const pf = usePortfolioSnapshots();
  const today = dayGain(positions, daily);
  const best = useMemo(() => {
    if (!daily) return null;
    return positions.map((p) => ({ p, q: daily.get(keyOf(p)) })).filter((x) => x.q).sort((a, b) => b.q!.pct - a.q!.pct)[0] ?? null;
  }, [positions, daily]);
  const cac = indices?.find((i) => i.id === 'cac' && typeof i.changePercent === 'number');
  const month = useMemo(() => gainThisMonth(state, pf), [state, pf]);
  const startValue = useMemo(() => (month ? [...pf].reverse().find((s) => s.date < month.since)?.value ?? pf.find((s) => s.date >= month.since)?.value ?? null : null), [pf, month]);
  const [world, setWorld] = useState<number | null>(null);
  const [next, setNext] = useState<UpcomingDividend | null>(null);
  useEffect(() => {
    let live = true;
    if (month) fetchCandles([WORLD]).then((r) => {
      const x = r[WORLD]; if (!live || !x || !('points' in x) || x.points.length < 2) return;
      const before = [...x.points].reverse().find((p) => p.date < month.since) ?? x.points[0];
      setWorld((x.points[x.points.length - 1].close / before.close - 1) * 100);
    }).catch(() => {});
    fetchDividendHistory(state).then((r) => { if (live) setNext(upcomingDividends(state, r)[0] ?? null); }).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month?.since, state.brokerOrders.length]);

  const year = new Date().getFullYear();
  const fxOf = (envId: string) => { const e = state.brokerEnvelopes.find((x) => x.id === envId); return e?.currency === 'USD' && e.fxRate ? e.fxRate : 1; };
  const divYear = (state.dividends ?? []).filter((d) => d.date.startsWith(String(year))).reduce((s, d) => s + d.amount / fxOf(d.envelopeId), 0);
  const monthPct = month && startValue ? (month.gain / startValue) * 100 : null;

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="En bref">
      <Tile label="Plus-value latente" value={positions.length ? signed(pnl) : '—'} cls={tone(pnl)} title="Ce que tes lignes gagnent (ou perdent) aujourd’hui par rapport à leur prix d’achat, frais compris. Pas encore encaissé.">
        {positions.length ? <><span className={tone(pnl)}>{pct(pnlPct, 1)}</span> sur {eur(invested, 0)} investis{Math.abs(realized) >= 0.5 && <><br /><span className={tone(realized)}>{signed(realized)}</span> réalisés sur tes ventes</>}</> : 'Aucune ligne pour l’instant'}
      </Tile>
      <Tile label="Aujourd’hui" value={today ? signed(today.eur) : '—'} cls={today ? tone(today.eur) : 'text-ink'} title="Variation de la séance (depuis la clôture de la veille) sur tes lignes dont le cours est suivi.">
        {today ? <><span className={tone(today.eur)}>{pct(today.pct, 2)}</span>{cac ? <> · CAC 40 {pct(cac.changePercent!, 1)}</> : null}{best?.q && <><br />meilleure : {cleanName(best.p.name)} {pct(best.q.pct, 1)}</>}</> : daily ? 'Pas de cours du jour lu' : 'Lecture des cours…'}
      </Tile>
      <Tile label="Ce mois-ci" value={month ? signed(month.gain) : '—'} cls={month ? tone(month.gain) : 'text-ink'} title="Ce que tes placements ont rapporté depuis le début du mois (cours, ventes, dividendes), sans compter l’argent que tu as ajouté. Comparé à l’ETF Amundi MSCI World (CW8) sur les mêmes jours.">
        {month ? <>{month.gain >= 0 ? 'gagnés' : 'perdus'} hors argent ajouté{monthPct !== null && <><br />toi {pct(monthPct, 1)}{world !== null && <> · MSCI World {pct(world, 1)}</>}</>}</> : 'Il faut au moins 2 jours d’historique'}
      </Tile>
      <Tile label={`Dividendes ${year}`} value={eur(divYear, 0)} title="Dividendes notés dans l’appli cette année. Le prochain est estimé d’après l’an dernier (même date, même montant par action) : il peut changer.">
        reçus cette année{next && <><br />prochain : {cleanName(next.name)}, {day(next.date)}</>}
      </Tile>
    </div>
  );
}
