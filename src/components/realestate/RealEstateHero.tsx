import Amount from '@/components/Amount';
import { useMemo } from 'react';
import { Area, AreaChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { RealEstateAsset } from '@/types';
import { chartTip } from '@/components/ChartTip';
import { eur0, fr } from '@/format';
import { currentRemaining, loanSchedule, loanStartOf } from '@/realEstate';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const box = 'rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5';
const addMonth = (ym: string) => { const [y, m] = ym.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; };

/** Capital still due on all the loans, month by month from the first loan to the last payment (from each loan's schedule). */
function debtCurve(assets: RealEstateAsset[]): { month: string; value: number }[] {
  const loans = assets.map((a) => ({ a, rows: loanSchedule(a), start: loanStartOf(a) })).filter((l) => l.rows?.length && l.start);
  if (!loans.length) return [];
  const first = loans.map((l) => l.start!).sort()[0];
  const last = loans.map((l) => l.rows![l.rows!.length - 1].month).sort().reverse()[0];
  const byMonth = loans.map((l) => ({ start: l.start!, capital: l.a.loanInitialCapital, map: new Map(l.rows!.map((r) => [r.month, r.remaining])), end: l.rows![l.rows!.length - 1].month }));
  const out: { month: string; value: number }[] = [];
  for (let ym = first; ym <= last; ym = addMonth(ym)) {
    const value = byMonth.reduce((s, l) => s + (ym < l.start ? 0 : ym === l.start ? l.capital : ym > l.end ? 0 : l.map.get(ym) ?? 0), 0);
    out.push({ month: ym, value: Math.round(value) });
  }
  return out;
}

/** Band of the Immobilier page: what you own net of the loans, the estimated value and what is left to repay, and the capital still due over the years. */
export default function RealEstateHero({ assets, today = new Date() }: { assets: RealEstateAsset[]; today?: Date }) {
  const gross = assets.reduce((s, a) => s + a.estimatedValue, 0);
  const debt = assets.reduce((s, a) => s + currentRemaining(a, today), 0);
  const net = gross - debt;
  const bought = assets.filter((a) => a.purchasePrice > 0);
  const gain = bought.length ? bought.reduce((s, a) => s + a.estimatedValue - a.purchasePrice, 0) : null;
  const borrowed = assets.reduce((s, a) => s + (a.loanInitialCapital || 0), 0);
  const repaid = borrowed > 0 ? Math.max(0, Math.min(1, (borrowed - debt) / borrowed)) : null;
  const curve = useMemo(() => debtCurve(assets), [assets]);
  const now = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const nowPoint = curve.find((c) => c.month === now);
  const end = curve.length ? curve[curve.length - 1].month : undefined;
  const netShare = gross > 0 ? Math.max(0, Math.min(1, net / gross)) : 0;

  return (
    <section aria-label="Immobilier" className="page-band grid gap-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] px-6 py-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col">
        <div className="text-[13px] text-[#e9dccd]">Immobilier · {assets.length} bien{assets.length > 1 ? 's' : ''} · {debt > 0 ? 'net du crédit' : 'sans crédit'}</div>
        <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]"><Amount value={net} /></div>
        <div className="num mt-1.5 flex flex-wrap gap-1.5 text-[12.5px]">
          {gain !== null && <span className={`rounded-full bg-white/15 px-2.5 py-0.5 font-semibold ${gain >= 0 ? 'text-[#c9f0d6]' : 'text-[#ffc9c2]'}`} title="Valeur estimée moins prix d’achat, hors frais de notaire">{gain >= 0 ? '+' : '−'}{eur0(Math.abs(gain))} de plus-value</span>}
          {repaid !== null && <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[#f1e6da]">remboursé à {fr(repaid * 100, 1)}{'\u00a0'}%</span>}
        </div>
        {gross > 0 && debt > 0 && (
          <>
            <div className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full">
              <i style={{ width: `${netShare * 100}%`, background: '#c4cf8f' }} /><i style={{ width: `${(1 - netShare) * 100}%`, background: '#e8d5c0', opacity: 0.55 }} />
            </div>
            <div className="num mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px] text-[#e9dccd]">
              <span className="whitespace-nowrap"><span style={{ color: '#c4cf8f' }}>●</span> À toi{'\u00a0'}{Math.round(netShare * 100)}{'\u00a0'}%</span>
              <span className="whitespace-nowrap"><span style={{ color: '#e8d5c0' }}>●</span> À la banque{'\u00a0'}{100 - Math.round(netShare * 100)}{'\u00a0'}%</span>
            </div>
          </>
        )}
        <div className="num amount-boxes band-foot mt-4 gap-2.5">
          <div className={box} title="Prix auquel tes biens se vendraient, d’après tes estimations"><div className="text-xs text-[#e9dccd]">Valeur estimée</div><div className="mt-0.5 text-[19px] font-semibold">{eur0(gross)}</div></div>
          <div className={box} title="Capital restant dû, recalculé chaque mois à partir du crédit"><div className="text-xs text-[#e9dccd]">Reste à rembourser</div><div className="mt-0.5 text-[19px] font-semibold">{eur0(debt)}</div></div>
        </div>
      </div>
      <div className="flex min-w-0 flex-col">
        {curve.length < 2 ? (
          <>
            <span className="text-[13px] text-[#e9dccd]">Crédit</span>
            <p className="mt-6 max-w-md text-[13px] text-[#e9dccd]">{debt > 0 ? 'La courbe du crédit se dessinera avec son montant, son taux, sa durée et son mois de début : complète-les avec « Modifier ».' : 'Aucun crédit en cours : tes biens sont à toi à 100 %.'}</p>
          </>
        ) : (
          <>
            <span className="num text-[13px] text-[#e9dccd]">Reste à rembourser, de {monthLabel(curve[0].month)} à la fin · <b className="font-semibold text-white">dernière échéance vers {monthLabel(end!)}</b></span>
            <div className="relative mt-2 min-h-[210px] flex-1">
              {nowPoint && <span className="num pointer-events-none absolute left-2 top-0 z-10 rounded-lg bg-white/15 px-2 py-0.5 text-[11.5px]">aujourd’hui : {eur0(nowPoint.value)} à rembourser</span>}
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={curve} margin={{ top: 26, right: 18, left: 0, bottom: 0 }}>
                  <defs><linearGradient id="debtFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#fff" stopOpacity={0.28} /><stop offset="100%" stopColor="#fff" stopOpacity={0} /></linearGradient></defs>
                  <XAxis dataKey="month" tick={{ fill: '#e0cfbd', fontSize: 11 }} tickFormatter={(m: string) => m.slice(0, 4)} minTickGap={50} axisLine={false} tickLine={false} />
                  <YAxis hide domain={[0, 'auto']} />
                  <Tooltip content={chartTip({ title: (m) => monthLabel(String(m)), value: (v) => eur0(v), name: () => 'Reste à rembourser' })} />
                  <Area type="monotone" dataKey="value" stroke="#fff" strokeWidth={2.2} fill="url(#debtFill)" dot={false} isAnimationActive={false} />
                  {nowPoint && <ReferenceDot x={nowPoint.month} y={nowPoint.value} r={5.5} fill="#fff" stroke="rgba(0,0,0,0.35)" strokeWidth={2.5} />}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
