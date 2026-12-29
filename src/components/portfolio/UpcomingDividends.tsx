import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AppState } from '@/types';
import Retry from '@/components/Retry';
import { useRetry } from '@/useRetry';
import { lineDividends, watchDividendHistory, type DivResults } from '@/dividendStats';
import { upcomingDividends } from '@/dividendsAuto';
import { chartTip } from '@/components/ChartTip';
import TipLines, { type TipLine } from '@/components/TipLines';
import TabBand from '@/components/portfolio/tabs/TabBand';
import { HeroBox } from '@/components/portfolio/InvestHero';
import { eur0, fr } from '@/format';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const dayLabel = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;

/**
 * « Tes dividendes des 12 prochains mois » of the accounts in `state` (PEA, compte-titres; life insurance and PER reinvest them):
 * last year's payments one year later, with today's shares, month by month.
 */
export default function UpcomingDividends({ state }: { state: AppState }) {
  const [results, setResults] = useState<DivResults | null>(null);
  const [failed, setFailed] = useState(false);
  const again = useRetry();
  useEffect(() => {
    setFailed(false);
    return watchDividendHistory(state, { got: setResults, failed: () => setFailed(true) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.brokerOrders.length, again]);
  const lines = useMemo(() => (results ? lineDividends(state, results) : []), [state, results]);
  const rows = useMemo(() => {
    if (!results) return [];
    return upcomingDividends(state, results).map((u) => {
      const fx = lines.find((l) => l.ticker === u.ticker && l.envelopeId === u.envelopeId)?.toEur ?? (u.currency === 'EUR' ? 1 : null);
      return { ...u, eur: fx === null ? 0 : u.amount * fx };
    });
  }, [state, results, lines]);
  const total = rows.reduce((s, r) => s + r.eur, 0);
  const valued = lines.reduce((s, l) => s + l.value, 0);
  const now = new Date();
  // The current month too when a payment is still expected before its end, so that the bars add up to the total.
  const soon = rows.some((r) => r.date.startsWith(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)) ? 1 : 0;
  const months = Array.from({ length: 12 + soon }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + 1 - soon + i, 1);
    const mm = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const paid = rows.filter((r) => r.date.startsWith(mm) && r.eur > 0).map((r) => ({ label: `${r.name}, vers le ${Number(r.date.slice(8, 10))}`, value: r.eur }));
    return { key: mm, paid, label: MONTHS[d.getMonth()], value: rows.filter((r) => r.date.startsWith(mm)).reduce((s, r) => s + r.eur, 0) || null };
  });
  const next = rows[0];
  const nextMonth = next?.date.slice(0, 7);

  const name = 'Tes dividendes des 12 prochains mois';
  const how = `Estimés : les versements de l’an dernier reconduits, ${state.brokerEnvelopes.length === 1 ? 'avec tes actions d’aujourd’hui sur ce compte.' : 'avec tes actions d’aujourd’hui, tous comptes (PEA et comptes-titres).'}`;
  if (failed || !results || total <= 0) return (
    <TabBand name={name} label={name} value={failed ? '—' : !results ? '…' : eur0(0)}
      note={failed ? <>L’historique des dividendes n’a pas pu être lu (connexion ou Yahoo Finance indisponible). <Retry onBand /></> : !results ? 'Lecture de l’historique des dividendes…' : 'Aucun dividende attendu sur tes lignes : tes ETF sont peut-être capitalisants (ils réinvestissent eux-mêmes).'} />
  );
  return (
    <TabBand name={name} label={name} value={eur0(total)} title="Somme des versements estimés sur les 12 prochains mois" foot={how}
      note={<>soit {eur0(total / 12)} par mois en moyenne{valued > 0 ? ` · ${fr((total / valued) * 100, 2)}\u00a0% de tes titres` : ''}
        {next && <div className="mt-3"><HeroBox label="Prochain détachement" value={`${eur0(next.eur)} vers le ${dayLabel(next.date)}`}><span className="block truncate">{next.name}</span></HeroBox></div>}</>}>
      <div className="h-[190px] min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={months} margin={{ top: 20, right: 4, left: 4, bottom: 0 }}>
            <XAxis dataKey="label" tick={{ fill: '#e0cfbd', fontSize: 11 }} axisLine={{ stroke: '#fff', strokeOpacity: 0.25 }} tickLine={false} interval={0} />
            <YAxis hide />
            <Tooltip cursor={{ fill: 'rgb(255 255 255 / 0.08)' }} content={chartTip({ value: (v) => eur0(v), name: () => 'Estimé', total: (r) => <TipLines lines={r.paid as TipLine[]} /> })} />
            <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={38} isAnimationActive={false}>
              {months.map((m) => <Cell key={m.key} fill={m.key === nextMonth ? '#c9f0d6' : '#e8d5c0'} />)}
              <LabelList dataKey="value" position="top" formatter={(v) => (typeof v === 'number' && v ? eur0(v) : '')} style={{ fill: '#fff', fontSize: 11, fontWeight: 600 }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </TabBand>
  );
}
