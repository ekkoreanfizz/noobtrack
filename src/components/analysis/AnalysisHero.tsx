import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { UpcomingDividend } from '@/dividendsAuto';
import type { LineDividend } from '@/dividendStats';
import { chartTip } from '@/components/ChartTip';
import { PLAN_COLORS } from '@/components/employee/EmployeeHero';
import { eur0, fr } from '@/format';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const box = 'rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5';
const pct = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), d)}\u00a0%`;
const up = (v: number) => (v > 0.005 ? 'text-[#c9f0d6]' : v < -0.005 ? 'text-[#ffc9c2]' : 'text-[#f1e6da]');
const dayLabel = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;

/**
 * Band of « Analyse des titres »: what the lines are worth, how they did today, their total return,
 * what is to look at today, and the dividends expected over the next 12 months, month by month.
 */
export default function AnalysisHero({ lines, dayOf, upcoming, hot, watchCount }: {
  lines: LineDividend[]; dayOf: (key: string) => number | null; upcoming: UpcomingDividend[]; hot: number | null; watchCount: number;
}) {
  const total = lines.reduce((s, l) => s + l.value, 0);
  const cost = lines.reduce((s, l) => s + l.cost, 0);
  const received = lines.reduce((s, l) => s + l.received, 0);
  const withDay = lines.filter((l) => dayOf(l.key) !== null);
  const dayValue = withDay.reduce((s, l) => s + l.value, 0);
  const day = dayValue > 0 ? withDay.reduce((s, l) => s + (dayOf(l.key)! * l.value) / dayValue, 0) : null;
  const totalReturn = cost > 0 ? ((total + received - cost) / cost) * 100 : null;
  const sorted = [...lines].filter((l) => l.value > 0).sort((a, b) => b.value - a.value);
  const top = sorted.slice(0, 5);
  const rest = sorted.slice(5).reduce((s, l) => s + l.value, 0);

  const toEur = (u: UpcomingDividend) => lines.find((l) => l.ticker === u.ticker && l.envelopeId === u.envelopeId)?.toEur ?? (u.currency === 'EUR' ? 1 : null);
  const rows = upcoming.map((u) => ({ ...u, eur: toEur(u) === null ? 0 : u.amount * toEur(u)! }));
  const divTotal = rows.reduce((s, r) => s + r.eur, 0);
  const now = new Date();
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + 1 + i, 1);
    const mm = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return { label: MONTHS[d.getMonth()], value: rows.filter((r) => r.date.startsWith(mm)).reduce((s, r) => s + r.eur, 0) || null };
  });
  const next = rows[0];

  return (
    <section aria-label="Tes titres" className="grid gap-6 rounded-2xl border-[1.5px] border-[#4a3222] bg-[linear-gradient(135deg,#4a3222_0%,#6b4a32_60%,#7d5a3f_100%)] px-6 py-6 text-white shadow-[0_3px_0_#3a2618,0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="text-[13px] text-[#e9dccd]">Tes titres · {lines.length} ligne{lines.length > 1 ? 's' : ''} en PEA et compte-titres</div>
        <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]">{eur0(total)}</div>
        <div className="num mt-1.5 flex flex-wrap gap-1.5 text-[12.5px]">
          {day !== null && <span className={`rounded-full bg-white/15 px-2.5 py-0.5 font-semibold ${up(day)}`} title="Variation de tes titres depuis la clôture de la veille">{pct(day, 2)} aujourd’hui</span>}
          {hot !== null && <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[#f1e6da]" title="Titres (lignes et watchlist) où il se passe quelque chose aujourd’hui">{hot ? `${hot} titre${hot > 1 ? 's' : ''} à regarder` : 'rien de notable aujourd’hui'}</span>}
        </div>
        {total > 0 && (
          <>
            <div className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full">
              {top.map((l, i) => <i key={l.key} style={{ width: `${(l.value / total) * 100}%`, background: PLAN_COLORS[i % PLAN_COLORS.length] }} />)}
              {rest > 0 && <i style={{ width: `${(rest / total) * 100}%`, background: 'rgba(255,255,255,0.3)' }} />}
            </div>
            <div className="num mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px] text-[#e9dccd]">
              {top.map((l, i) => <span key={l.key} className="max-w-[170px] truncate whitespace-nowrap" title={l.name}><span style={{ color: PLAN_COLORS[i % PLAN_COLORS.length] }}>●</span> {l.name}{'\u00a0'}{Math.round((l.value / total) * 100)}{'\u00a0'}%</span>)}
              {rest > 0 && <span className="whitespace-nowrap"><span className="text-white/40">●</span> autres{'\u00a0'}{Math.round((rest / total) * 100)}{'\u00a0'}%</span>}
            </div>
          </>
        )}
        <div className="num mt-4 grid grid-cols-2 gap-2.5">
          <div className={box} title="Hausse des cours + dividendes notés, sur ce que tu as payé"><div className="text-xs text-[#e9dccd]">Rendement total</div><div className={`mt-0.5 text-[19px] font-semibold ${totalReturn === null ? '' : up(totalReturn)}`}>{totalReturn === null ? '—' : pct(totalReturn)}</div></div>
          <div className={box} title="Les titres que tu suis sans les avoir"><div className="text-xs text-[#e9dccd]">Watchlist</div><div className="mt-0.5 text-[19px] font-semibold">{watchCount} titre{watchCount > 1 ? 's' : ''}</div></div>
        </div>
      </div>
      <div className="flex min-w-0 flex-col">
        <span className="num text-[13px] text-[#e9dccd]">Dividendes estimés sur 12 mois · <b className="font-semibold text-white">{eur0(divTotal)}</b>
          {total > 0 && divTotal > 0 && <> soit {fr((divTotal / total) * 100, 2)}{'\u00a0'}% de tes titres</>}</span>
        {divTotal <= 0 ? (
          <p className="mt-6 max-w-md text-[13px] text-[#e9dccd]">Aucun dividende attendu sur tes lignes (ETF capitalisants, ou historique pas encore lu).</p>
        ) : (
          <>
            <div className="mt-2 h-[200px] flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={months} margin={{ top: 10, right: 4, left: 4, bottom: 0 }}>
                  <XAxis dataKey="label" tick={{ fill: '#e0cfbd', fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
                  <YAxis hide />
                  <Tooltip cursor={{ fill: 'rgba(255,255,255,0.08)' }} content={chartTip({ value: (v) => eur0(v), name: () => 'Estimé' })} />
                  <Bar dataKey="value" fill="#c9f0d6" radius={[4, 4, 0, 0]} maxBarSize={30} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            {next && <div className="num mt-2 text-[12.5px] text-[#e9dccd]">Prochain détachement : <b className="font-semibold text-white">vers le {dayLabel(next.date)}</b> · {next.name} · {eur0(next.eur)}</div>}
          </>
        )}
      </div>
    </section>
  );
}
