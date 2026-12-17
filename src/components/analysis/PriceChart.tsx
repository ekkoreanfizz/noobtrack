import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CartesianGrid, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartTip } from '@/components/ChartTip';
import { useChartColors } from '@/theme';
import { fr } from '@/format';
import { fetchCandles, sma, sma200w, type Candle } from '@/priceStats';
import { channelAt, toWeekly } from '@/chartPatterns';
import { buildFigures } from '@/components/analysis/chartFigures';
import ChartFigures from '@/components/analysis/ChartFigures';
import { useLocalStorage } from '@/useLocalStorage';
import { dayLabel } from '@/components/analysis/fmt';

const tile = 'rounded-xl border border-line bg-bg-card px-4 py-3';
/** Periods: in sessions; 0 = all the history Yahoo has (monthly candles). */
const SPANS = [{ days: 126, label: '6 mois' }, { days: 252, label: '1 an' }, { days: 1260, label: '5 ans' }, { days: 2520, label: '10 ans' }, { days: 0, label: 'Tout' }];
export const pill = (on: boolean) => `rounded-lg border px-2.5 py-1 text-[12.5px] ${on ? 'border-brand bg-brand font-semibold text-on-brand' : 'border-line text-ink-muted hover:bg-bg-hover hover:text-ink'}`;

/** The price chart of a title: period, 200-week average, chart figures (supports, channel, double tops…). */
export default function PriceChart({ pts, symbol, ccyNote, unit, moves, children }: {
  pts: Candle[]; symbol: string; ccyNote: string; unit: string; moves: { index: number; pct: number }[]; children?: ReactNode;
}) {
  const cc = useChartColors();
  const [span, setSpan] = useLocalStorage<number>('noobtrack-fiche-periode', 126);
  const [show200, setShow200] = useLocalStorage<boolean>('noobtrack-fiche-mm200s', false);
  const [showFig, setShowFig] = useLocalStorage<boolean>('noobtrack-fiche-figures', true);
  const [hidden, setHidden] = useState<string[]>([]);
  const [all, setAll] = useState<Candle[] | null | 'err'>(null);
  const days = SPANS.some((x) => x.days === span) ? span : 126;
  useEffect(() => {
    if (days !== 0 || all) return;
    let live = true;
    fetchCandles([symbol], undefined, 'max').then((r) => { const x = r[symbol]; if (live) setAll(x && 'points' in x && x.points.length ? x.points : 'err'); }).catch(() => live && setAll('err'));
    return () => { live = false; };
  }, [days, symbol, all]);

  const full = days === 0 && Array.isArray(all);
  // Up to 1 year: daily closes; 5 and 10 years: weekly; « Tout »: Yahoo’s monthly candles.
  const series = useMemo(() => (full ? (all as Candle[]) : days <= 252 ? pts.slice(-days) : toWeekly(pts.slice(-(days || 2520)))), [full, all, days, pts]);
  const offset = pts.length - Math.min(pts.length, days || pts.length);
  const short = days !== 0 && days <= 252;
  const m20 = useMemo(() => sma(pts, 20), [pts]), m50 = useMemo(() => sma(pts, 50), [pts]);
  const m200w = useMemo(() => sma200w(pts), [pts]);
  const byDate = useMemo(() => new Map(pts.map((p, i) => [p.date, i])), [pts]);
  const has200 = m200w.some((v) => v !== null);
  const figures = useMemo(() => (showFig ? buildFigures(series, pts, unit) : []), [showFig, series, pts, unit]);
  const shown = figures.filter((f) => !hidden.includes(f.id));
  const ch = shown.find((f) => f.channel)?.channel;
  const data = series.map((p, k) => {
    const i = byDate.get(p.date);
    const c = ch ? channelAt(ch, p.date) : null;
    return { date: p.date, close: p.close, m20: short ? m20[offset + k] : null, m50: short ? m50[offset + k] : null, m200w: show200 && i !== undefined ? m200w[i] : null, chUp: c?.up ?? null, chDn: c?.dn ?? null };
  });
  const lastM200 = m200w[m200w.length - 1];
  const label = days === 0 ? (Array.isArray(all) ? `depuis ${all[0].date.slice(0, 4)}` : 'tout l’historique') : `sur ${SPANS.find((x) => x.days === days)!.label}`;
  const fmtX = (d: string) => (days === 0 || days > 252 ? new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' }) : dayLabel(d));

  return (
    <div className={tile}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-[15px] font-semibold text-ink">Cours {label}{ccyNote}</h3>
        <div className="flex flex-wrap gap-1.5">
          <div className="flex gap-1" role="group" aria-label="Période du graphique">
            {SPANS.map((x) => <button key={x.days} type="button" aria-pressed={days === x.days} onClick={() => setSpan(x.days)} className={pill(days === x.days)}
              title={x.days === 0 ? 'Tout l’historique que Yahoo Finance a pour ce titre (un point par mois)' : x.days > 252 ? 'Un point par semaine, pour ne garder que les grands niveaux' : undefined}>{x.label}</button>)}
          </div>
          <button type="button" aria-pressed={show200} onClick={() => setShow200(!show200)} className={pill(show200)}
            title="Moyenne mobile 200 semaines : la moyenne des cours de clôture des 200 dernières semaines (près de 4 ans). Elle montre la tendance de fond.">MM200 semaines</button>
          <button type="button" aria-pressed={showFig} onClick={() => setShowFig(!showFig)} className={pill(showFig)}
            title="Figures chartistes repérées sur la période : supports, résistances, canal de tendance, double sommet ou creux, croisement des moyennes 50 et 200 jours">Figures</button>
        </div>
      </div>
      <div className="mt-1 text-xs text-ink-muted"><span style={{ color: cc.text }}>━</span> cours{short && <> · <span className="text-accent-blue">━</span> moyenne 20 jours · <span className="text-accent-amber">━</span> moyenne 50 jours · ● gros mouvement</>}{show200 && <> · <span className="text-accent-violet">━</span> moyenne 200 semaines</>}{shown.length > 0 && <> · ┄ figures repérées</>}
        {show200 && (has200 && typeof lastM200 === 'number'
          ? <span className="text-ink"> · cours {pts[pts.length - 1].close >= lastM200 ? 'au-dessus' : 'en dessous'} de sa MM200 semaines ({fr(lastM200, 2)})</span>
          : <span className="text-accent-amber"> · pas assez d’historique : il faut près de 4 ans de cours</span>)}
      </div>
      {days === 0 && all === null && <p className="mt-2 text-[13px] text-ink-muted">Lecture de tout l’historique…</p>}
      {days === 0 && all === 'err' && <p className="mt-2 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Tout l’historique n’a pas pu être lu sur Yahoo Finance. Choisis 10 ans en attendant.</p>}
      {showFig && <ChartFigures figures={figures} hidden={hidden} toggle={(id) => setHidden((h) => (h.includes(id) ? h.filter((x) => x !== id) : [...h, id]))} part="chips" />}
      <div className="mt-2 h-[260px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={cc.grid} vertical={false} />
            <XAxis dataKey="date" tick={{ fill: cc.muted, fontSize: 11 }} tickFormatter={fmtX} minTickGap={50} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: cc.muted, fontSize: 11 }} domain={['auto', 'auto']} width={48} axisLine={false} tickLine={false} tickFormatter={(v: number) => fr(v, 0)} />
            <Tooltip content={chartTip({ title: (d) => dayLabel(String(d), true), value: (v) => fr(v, 2), name: (k) => ({ close: 'Cours', m20: 'Moyenne 20 jours', m50: 'Moyenne 50 jours', m200w: 'Moyenne 200 semaines', chUp: 'Haut du canal', chDn: 'Bas du canal' }[k] ?? k) })} />
            {ch && <Line dataKey="chUp" stroke={cc.gain} strokeDasharray="4 3" strokeWidth={1.25} dot={false} isAnimationActive={false} />}
            {ch && <Line dataKey="chDn" stroke={cc.gain} strokeDasharray="4 3" strokeWidth={1.25} dot={false} isAnimationActive={false} />}
            {shown.filter((f) => f.level).map((f) => <ReferenceLine key={f.id} y={f.level!.price} stroke={f.color} strokeDasharray="6 4" strokeWidth={1.5} ifOverflow="extendDomain" />)}
            {shown.filter((f) => f.double).map((f) => <ReferenceLine key={f.id} y={f.double!.neck} stroke={f.color} strokeDasharray="2 3" strokeWidth={1.25} />)}
            {show200 && <Line dataKey="m200w" stroke="rgb(var(--accent-violet))" strokeWidth={1.75} dot={false} isAnimationActive={false} connectNulls={false} />}
            <Line dataKey="m50" stroke="rgb(var(--accent-amber))" strokeWidth={1.5} dot={false} isAnimationActive={false} />
            <Line dataKey="m20" stroke="rgb(var(--accent-blue))" strokeWidth={1.5} dot={false} isAnimationActive={false} />
            <Line dataKey="close" stroke={cc.text} strokeWidth={2} dot={false} isAnimationActive={false} />
            {short && moves.filter((m) => m.index >= offset).map((m) => <ReferenceDot key={m.index} x={pts[m.index].date} y={pts[m.index].close} r={5} fill={m.pct < 0 ? cc.loss : cc.gain} stroke={cc.bg} strokeWidth={2} />)}
            {shown.filter((f) => f.double).flatMap((f) => [f.double!.p1, f.double!.p2].map((p) => <ReferenceDot key={`${f.id}${p.date}`} x={p.date} y={p.close} r={6} fill={f.color} stroke={cc.bg} strokeWidth={2} />))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {showFig && <ChartFigures figures={figures} hidden={hidden} toggle={() => undefined} part="cards" />}
      {children}
    </div>
  );
}
