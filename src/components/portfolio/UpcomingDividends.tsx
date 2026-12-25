import Loading from '@/components/Loading';
import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AppState } from '@/types';
import { fetchDividendHistory, lineDividends, type DivResults } from '@/dividendStats';
import { upcomingDividends } from '@/dividendsAuto';
import { chartTip } from '@/components/ChartTip';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { eur0, fr } from '@/format';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const dayLabel = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
const tile = 'rounded-xl border-[1.5px] border-line bg-bg-hover/60 px-3 py-2.5';

/**
 * « Tes dividendes des 12 prochains mois » of one account (PEA, compte-titres; life insurance and PER reinvest them):
 * last year's payments one year later, with today's shares, month by month.
 */
export default function UpcomingDividends({ state, envelopeId }: { state: AppState; /** Only this account's lines (all accounts when left out). */ envelopeId?: string }) {
  const [results, setResults] = useState<DivResults | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    fetchDividendHistory(state).then((r) => live && setResults(r)).catch(() => live && setFailed(true));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.brokerOrders.length]);
  const lines = useMemo(() => (results ? lineDividends(state, results).filter((l) => !envelopeId || l.envelopeId === envelopeId) : []), [state, results, envelopeId]);
  const rows = useMemo(() => {
    if (!results) return [];
    return upcomingDividends(state, results).filter((u) => !envelopeId || u.envelopeId === envelopeId).map((u) => {
      const fx = lines.find((l) => l.ticker === u.ticker && l.envelopeId === u.envelopeId)?.toEur ?? (u.currency === 'EUR' ? 1 : null);
      return { ...u, eur: fx === null ? 0 : u.amount * fx };
    });
  }, [state, results, lines, envelopeId]);
  const total = rows.reduce((s, r) => s + r.eur, 0);
  const valued = lines.reduce((s, l) => s + l.value, 0);
  const now = new Date();
  // The current month too when a payment is still expected before its end, so that the bars add up to the total.
  const soon = rows.some((r) => r.date.startsWith(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)) ? 1 : 0;
  const months = Array.from({ length: 12 + soon }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + 1 - soon + i, 1);
    const mm = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return { key: mm, label: MONTHS[d.getMonth()], value: rows.filter((r) => r.date.startsWith(mm)).reduce((s, r) => s + r.eur, 0) || null };
  });
  const next = rows[0];
  const nextMonth = next?.date.slice(0, 7);
  const payers = new Set(rows.map((r) => `${r.envelopeId}|${r.ticker}`)).size;

  return (
    <section aria-label="Tes dividendes des 12 prochains mois" className={`${DASH_FRAME} col-span-full px-5 py-4 sm:px-6`}>
      <h2 className="text-[15px] font-semibold text-ink">Tes dividendes des 12 prochains mois</h2>
      <p className="mt-0.5 text-[13px] text-ink-muted">Estimés : les versements de l’an dernier reconduits, {envelopeId || state.brokerEnvelopes.length === 1 ? 'avec tes actions d’aujourd’hui sur ce compte.' : 'avec tes actions d’aujourd’hui, tous comptes (PEA et comptes-titres).'}</p>
      {failed ? <p className="mt-3 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">L’historique des dividendes n’a pas pu être lu (connexion ou Yahoo Finance indisponible). Réessaie plus tard.</p>
        : !results ? <Loading text="Lecture de l’historique des dividendes…" className="mt-3" />
        : total <= 0 ? <p className="mt-3 text-[13px] text-ink-muted">Aucun dividende attendu sur tes lignes : tes ETF sont peut-être capitalisants (ils réinvestissent eux-mêmes).</p> : (
          <div className="mt-3 grid gap-5 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
            <div className="num grid content-start gap-2.5">
              <div className={tile} title="Somme des versements estimés sur les 12 prochains mois"><div className="text-xs text-ink-muted">Attendu sur 12 mois</div>
                <div className="mt-0.5 text-[19px] font-semibold text-gain">{eur0(total)}</div>
                <div className="text-xs text-ink-muted">soit {eur0(total / 12)} par mois en moyenne{valued > 0 ? ` · ${fr((total / valued) * 100, 2)}\u00a0% de tes titres` : ''} · {payers} ligne{payers > 1 ? 's' : ''} qui verse{payers > 1 ? 'nt' : ''}</div></div>
              {next && <div className={tile}><div className="text-xs text-ink-muted">Prochain détachement</div>
                <div className="mt-0.5 text-[15px] font-semibold text-ink"><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-[#2f8a57]" />vers le {dayLabel(next.date)} · {eur0(next.eur)}</div>
                <div className="truncate text-xs text-ink-muted">{next.name}</div></div>}
            </div>
            <div className="h-[210px] min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={months} margin={{ top: 20, right: 4, left: 4, bottom: 0 }}>
                  <XAxis dataKey="label" tick={{ fill: 'rgb(var(--ink-muted))', fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
                  <YAxis hide />
                  <Tooltip cursor={{ fill: 'rgb(var(--line) / 0.4)' }} content={chartTip({ value: (v) => eur0(v), name: () => 'Estimé' })} />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={38} isAnimationActive={false}>
                    {months.map((m) => <Cell key={m.key} fill={m.key === nextMonth ? '#2f8a57' : '#8a6446'} />)}
                    <LabelList dataKey="value" position="top" formatter={(v) => (typeof v === 'number' && v ? eur0(v) : '')} style={{ fill: 'rgb(var(--ink))', fontSize: 11, fontWeight: 600 }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
    </section>
  );
}
