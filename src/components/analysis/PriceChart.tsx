import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartTip } from '@/components/ChartTip';
import { useChartColors } from '@/theme';
import { fr } from '@/format';
import { fetchCandles, sma, sma200w, type Candle } from '@/priceStats';
import { channelAt, toWeekly } from '@/chartPatterns';
import { trends } from '@/chartTrends';
import { buildFigures } from '@/components/analysis/chartFigures';
import ChartFigures from '@/components/analysis/ChartFigures';
import ShowMenu, { DEFAULT_SHOWN, type ShowKey } from '@/components/analysis/ShowMenu';
import { useLocalStorage } from '@/useLocalStorage';
import { dayLabel } from '@/components/analysis/fmt';
import { shapeLayers } from '@/components/analysis/ShapeLayers';
import { mm50mByDate } from '@/maSupports';
import Help from '@/components/analysis/Help';
import { HELP } from '@/helpTexts';

const tile = 'rounded-xl border border-line bg-bg-card px-4 py-3';
/** Periods: in sessions; 0 = all the history Yahoo has (monthly candles). */
const SPANS = [{ days: 126, label: '6 mois' }, { days: 252, label: '1 an' }, { days: 1260, label: '5 ans' }, { days: 2520, label: '10 ans' }, { days: 0, label: 'Tout' }];
export const pill = (on: boolean) => `rounded-lg border px-2.5 py-1 text-[12.5px] ${on ? 'border-brand bg-brand font-semibold text-on-brand' : 'border-line text-ink-muted hover:bg-bg-hover hover:text-ink'}`;
const TREND_CLS = { haussière: 'bg-gain/15 text-gain', baissière: 'bg-accent-red/10 text-accent-red', neutre: 'bg-bg-hover text-ink-muted' };
const NAMES: Record<string, string> = { close: 'Cours', m20: 'Moyenne 20 jours', m50: 'Moyenne 50 jours', m200: 'Moyenne 200 jours', m200w: 'Moyenne 200 semaines', m50m: 'Moyenne 50 mois', chUp: 'Haut du canal', chDn: 'Bas du canal', tlS: 'Support montant', tlR: 'Résistance descendante', vol: 'Volume' };

/** The price chart of a title: period, what to show (averages, zones, trend lines, channel, volume), the trends and the figures. */
export default function PriceChart({ pts, symbol, ccyNote, unit, moves, children }: {
  pts: Candle[]; symbol: string; ccyNote: string; unit: string; moves: { index: number; pct: number }[]; children?: ReactNode;
}) {
  const cc = useChartColors();
  const [span, setSpan] = useLocalStorage<number>('noobtrack-fiche-periode', 252);
  const [shownKeys, setShownKeys] = useLocalStorage<ShowKey[]>('noobtrack-fiche-afficher', DEFAULT_SHOWN);
  const on = (k: ShowKey) => shownKeys.includes(k);
  useEffect(() => {
    // 1.8.1: « Simple » becomes the choice once, for everyone (« Complet » is one click away).
    if (localStorage.getItem('noobtrack-fiche-afficher-181')) return;
    localStorage.setItem('noobtrack-fiche-afficher-181', '1');
    setShownKeys(DEFAULT_SHOWN);
  }, [setShownKeys]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [all, setAll] = useState<Candle[] | null | 'err'>(null);
  const days = SPANS.some((x) => x.days === span) ? span : 252;
  useEffect(() => {
    // All the history (monthly candles) is read for « Tout » and for the supports on the MM50 monthly.
    if (all) return;
    let live = true;
    fetchCandles([symbol], undefined, 'max').then((r) => { const x = r[symbol]; if (live) setAll(x && 'points' in x && x.points.length ? x.points : 'err'); }).catch(() => live && setAll('err'));
    return () => { live = false; };
  }, [symbol, all]);

  const full = days === 0 && Array.isArray(all);
  // Up to 1 year: daily closes; 5 and 10 years: weekly; « Tout »: Yahoo’s monthly candles.
  const series = useMemo(() => (full ? (all as Candle[]) : days <= 252 ? pts.slice(-days) : toWeekly(pts.slice(-(days || 2520)))), [full, all, days, pts]);
  const short = days !== 0 && days <= 252;
  const avg = useMemo(() => ({ m20: sma(pts, 20), m50: sma(pts, 50), m200: sma(pts, 200), m200w: sma200w(pts) }), [pts]);
  const byDate = useMemo(() => new Map(pts.map((p, i) => [p.date, i])), [pts]);
  const has200w = avg.m200w.some((v) => v !== null);
  const figures = useMemo(() => buildFigures(series, pts, unit, Array.isArray(all) ? all : undefined), [series, pts, unit, all]);
  // A figure is drawn when its kind is shown (« Afficher ») and its chip is not switched off.
  const drawn = figures.filter((f) => on(f.group) && !hidden.includes(f.id) && !(f.minor && f.id.startsWith('zone') && hidden.includes('zones')));
  const ch = drawn.find((f) => f.channel)?.channel;
  // An average the price bounces on (« Rebondit sur sa … ») is drawn with it.
  const maOn = new Set(drawn.map((f) => f.ma).filter(Boolean));
  const m50m = useMemo(() => (maOn.has('m50m') ? mm50mByDate(pts) : null), [maOn.has('m50m'), pts]); // eslint-disable-line react-hooks/exhaustive-deps
  const tlS = drawn.find((f) => f.line?.kind === 'support')?.line, tlR = drawn.find((f) => f.line?.kind === 'resistance')?.line;
  const data = series.map((p) => {
    const i = byDate.get(p.date);
    const c = ch ? channelAt(ch, p.date) : null;
    const m = (k: keyof typeof avg) => ((on(k) || maOn.has(k as 'm200')) && i !== undefined ? avg[k][i] : null);
    return {
      date: p.date, close: p.close, m20: m('m20'), m50: m('m50'), m200: m('m200'), m200w: m('m200w'), m50m: m50m?.get(p.date) ?? null, chUp: c?.up ?? null, chDn: c?.dn ?? null,
      tlS: tlS && p.date >= tlS.from.date ? tlS.at(p.date) : null, tlR: tlR && p.date >= tlR.from.date ? tlR.at(p.date) : null, vol: on('volume') ? p.volume : null,
    };
  });
  const maxVol = Math.max(0, ...series.map((p) => p.volume ?? 0));
  const tr = useMemo(() => trends(pts), [pts]);
  const label = days === 0 ? (Array.isArray(all) ? `depuis ${all[0].date.slice(0, 4)}` : 'tout l’historique') : `sur ${SPANS.find((x) => x.days === days)!.label}`;
  const fmtX = (d: string) => (days === 0 || days > 252 ? new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' }) : dayLabel(d));
  const avgLine = (k: 'm20' | 'm50' | 'm200' | 'm200w', color: string) => (on(k) || maOn.has(k as 'm200')) && <Line yAxisId="p" dataKey={k} stroke={color} strokeWidth={1.5} dot={false} isAnimationActive={false} connectNulls={days > 252} />;

  return (
    <div className={tile}>
      <div className="grid gap-2 sm:grid-cols-3" aria-label="Tendances">
        {tr.map((t) => (
          <div key={t.days} className="rounded-lg bg-bg-hover/60 px-3 py-2" title={`Cours face à sa moyenne des ${t.days} dernières séances et pente de cette moyenne : au-dessus d’une moyenne qui monte = haussière, sous une moyenne qui baisse = baissière, sinon neutre.`}>
            <div className="text-xs text-ink-muted">{t.label} · {t.days} jours<Help text={HELP.trends} /></div>
            <div className="mt-0.5 flex items-center gap-2"><span className={`rounded-full px-2 py-0.5 text-[12.5px] font-semibold ${TREND_CLS[t.state]}`}>{t.state}</span>
              {t.gapPct !== null && <span className="num text-xs text-ink-muted">cours {t.gapPct >= 0 ? '+' : '−'}{fr(Math.abs(t.gapPct), 1)}{'\u00a0'}% face à sa moyenne</span>}</div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><h3 className="text-[15px] font-semibold text-ink">Cours {label}{ccyNote}</h3>
        <div className="flex flex-wrap gap-1.5">
          <div className="flex gap-1" role="group" aria-label="Période du graphique">
            {SPANS.map((x) => <button key={x.days} type="button" aria-pressed={days === x.days} onClick={() => setSpan(x.days)} className={pill(days === x.days)}
              title={x.days === 0 ? 'Tout l’historique que Yahoo Finance a pour ce titre (un point par mois)' : x.days > 252 ? 'Un point par semaine, pour ne garder que les grands niveaux' : undefined}>{x.label}</button>)}
          </div>
          <ShowMenu shown={shownKeys} onChange={setShownKeys} has200w={has200w} />
        </div>
      </div>
      {days === 0 && all === null && <p className="mt-2 text-[13px] text-ink-muted">Lecture de tout l’historique…</p>}
      {days === 0 && all === 'err' && <p className="mt-2 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Tout l’historique n’a pas pu être lu sur Yahoo Finance. Choisis 10 ans en attendant.</p>}
      <ChartFigures figures={figures.filter((f) => on(f.group))} hidden={hidden} toggle={(id) => setHidden((h) => (h.includes(id) ? h.filter((x) => x !== id) : [...h, id]))} part="chips" />
      <div className="mt-2 h-[min(460px,calc(52vh/var(--ui-zoom,1)))] min-h-[300px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={cc.grid} vertical={false} />
            <XAxis dataKey="date" tick={{ fill: cc.muted, fontSize: 11 }} tickFormatter={fmtX} minTickGap={50} axisLine={false} tickLine={false} />
            <YAxis yAxisId="p" tick={{ fill: cc.muted, fontSize: 11 }} domain={['auto', 'auto']} width={52} axisLine={false} tickLine={false} tickFormatter={(v: number) => fr(v, v < 10 ? 2 : 0)} />
            <YAxis yAxisId="v" hide domain={[0, maxVol * 4 || 1]} />
            <Tooltip content={chartTip({ title: (d) => dayLabel(String(d), true), value: (v, it) => (it.dataKey === 'vol' ? fr(v, 0) : fr(v, 2)), name: (k) => NAMES[k] ?? k })} />
            {on('volume') && maxVol > 0 && <Bar yAxisId="v" dataKey="vol" fill={cc.bar} fillOpacity={0.18} isAnimationActive={false} />}
            {drawn.filter((f) => f.level).map((f) => <ReferenceArea key={f.id} yAxisId="p" y1={f.level!.lo} y2={f.level!.hi} fill={f.color} fillOpacity={f.minor ? 0.08 : 0.14} stroke={f.color} strokeOpacity={f.minor ? 0.3 : 0.6} ifOverflow="extendDomain" />)}
            {drawn.filter((f) => f.double).map((f) => <ReferenceLine key={f.id} yAxisId="p" y={f.double!.neck} stroke={f.color} strokeDasharray="2 3" strokeWidth={1.25} />)}
            {ch && <Line yAxisId="p" dataKey="chUp" stroke={cc.gain} strokeDasharray="4 3" strokeWidth={1.25} dot={false} isAnimationActive={false} />}
            {ch && <Line yAxisId="p" dataKey="chDn" stroke={cc.gain} strokeDasharray="4 3" strokeWidth={1.25} dot={false} isAnimationActive={false} />}
            {tlS && <Line yAxisId="p" dataKey="tlS" stroke="rgb(var(--accent-blue))" strokeWidth={1.75} dot={false} isAnimationActive={false} />}
            {tlR && <Line yAxisId="p" dataKey="tlR" stroke="rgb(var(--accent-red))" strokeWidth={1.75} dot={false} isAnimationActive={false} />}
            {m50m && <Line yAxisId="p" dataKey="m50m" stroke="rgb(var(--accent-blue))" strokeWidth={1.75} strokeDasharray="6 3" dot={false} isAnimationActive={false} connectNulls />}
            {avgLine('m200w', 'rgb(var(--accent-violet))')}
            {avgLine('m200', 'rgb(var(--accent-teal))')}
            {avgLine('m50', 'rgb(var(--accent-amber))')}
            {avgLine('m20', 'rgb(var(--accent-blue))')}
            {shapeLayers(drawn, series[series.length - 1]?.date, cc.bg)}
            <Line yAxisId="p" dataKey="close" stroke={cc.text} strokeWidth={2} dot={false} isAnimationActive={false} />
            {short && moves.filter((m) => m.index >= pts.length - days).map((m) => <ReferenceDot key={m.index} yAxisId="p" x={pts[m.index].date} y={pts[m.index].close} r={5} fill={m.pct < 0 ? cc.loss : cc.gain} stroke={cc.bg} strokeWidth={2} />)}
            {drawn.filter((f) => f.double).flatMap((f) => [f.double!.p1, f.double!.p2].map((p) => <ReferenceDot key={`${f.id}${p.date}`} yAxisId="p" x={p.date} y={p.close} r={6} fill={f.color} stroke={cc.bg} strokeWidth={2} />))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 text-xs text-ink-muted"><span style={{ color: cc.text }}>━</span> cours{on('m20') && <> · <span className="text-accent-blue">━</span> moy. 20 j</>}{on('m50') && <> · <span className="text-accent-amber">━</span> moy. 50 j</>}{(on('m200') || maOn.has('m200')) && <> · <span className="text-accent-teal">━</span> moy. 200 j</>}{m50m && <> · <span className="text-accent-blue">╍</span> moy. 50 mois</>}{(on('m200w') || maOn.has('m200w')) && <> · <span className="text-accent-violet">━</span> moy. 200 semaines{!has200w ? <span className="text-accent-amber"> (il faut près de 4 ans de cours)</span> : typeof avg.m200w.at(-1) === 'number' && <span className="text-ink"> (cours {pts[pts.length - 1].close >= avg.m200w.at(-1)! ? 'au-dessus' : 'en dessous'} de sa MM200 semaines, {fr(avg.m200w.at(-1)!, 2)})</span>}</>}{short && <> · ● gros mouvement</>}{on('volume') && maxVol > 0 && <> · barres grises = volume</>}</div>
      <ChartFigures figures={figures.filter((f) => on(f.group))} hidden={hidden} toggle={() => undefined} part="cards" />
      {children}
    </div>
  );
}
