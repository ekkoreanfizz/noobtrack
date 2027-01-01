import { beatsChance, testName } from '@/titleChart/backtest';
import { PATTERNS } from '@/titleChart/candles';
import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { fetchCandles, type Candle } from '@/priceStats';
import { useTheme } from '@/theme';
import { currentUiZoom } from '@/uiZoom';
import { Maximize2, Minimize2 } from 'lucide-react';
import { AVERAGES, titleData } from '@/titleChart/data';
import { TitleEngine } from '@/titleChart/engine';
import { MEANS, paletteOf } from '@/titleChart/palette';
import { listen } from '@/titleChart/pointer';
import { edited } from '@/titleChart/reading';
import { readSettings } from '@/titleChart/settings';
import { day, MY, nf, pc, UNITS, unitOf } from '@/titleChart/text';
import type { Order } from '@/titleChart/types';
import type { Valuation } from '@/useValuation';
import ChartBar from '@/components/analysis/chart/ChartBar';
import { Seg } from '@/components/analysis/chart/Seg';
import RsiTag from '@/components/analysis/chart/RsiTag';
import { savedDays } from '@/titleChart/rsiDays';
import { useSplits } from '@/titleChart/useSplits';
import ChartRail, { TOOLS } from '@/components/analysis/chart/ChartRail';
import MeansMenu from '@/components/analysis/chart/MeansMenu';
import Help from '@/components/analysis/Help';
import ChartTiles from '@/components/analysis/chart/ChartTiles';
import FigureCards from '@/components/analysis/chart/FigureCards';
import GapTable from '@/components/analysis/chart/GapTable';
import EveningOff from '@/components/analysis/EveningOff';
import type { Verdict } from '@/glance';
import ChartAside, { WHOSE } from '@/components/analysis/chart/ChartAside';
import type { Whose } from '@/titleChart/compare';

const RAIL = 46;
const toggle = (on: boolean) => `num inline-flex items-center gap-1.5 rounded-[9px] border px-3 py-1.5 text-[13px] text-ink ${on ? '' : 'border-line hover:bg-bg-hover'}`;

/** The chart of a title: candles of an hour to a month, the zones that hold the price, and the user's own drawings. */
export default function TitleChart({ fund, symbol, daily, monthly, unit, ccyNote, orders, avg, valuation, verdict, aside, below }: { /** An ETF or a fund: its own supports. */ fund?: boolean; /** In a sheet: under the chart, over the notes. */ below?: ReactNode; /** The word of the chart, when no tab says it. */ verdict?: Verdict; /** In a sheet: the chart fills the window, what it says goes on its right with these blocks under it. */ aside?: ReactNode; symbol: string; daily: Candle[]; monthly: Candle[] | null; unit: string; ccyNote: string; orders: Order[]; avg: number | null; valuation?: Valuation }) {
  const { theme } = useTheme(), c = paletteOf(theme === 'dark');
  const box = useRef<HTMLDivElement>(null), wrap = useRef<HTMLDivElement>(null), plus = useRef<HTMLButtonElement>(null);
  const [hourly, setHourly] = useState<Candle[] | null | 'wait' | 'none'>(null), [zoom, setZoom] = useState(currentUiZoom), [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [e, setEngine] = useState<TitleEngine | null>(null), [, refresh] = useReducer((n: number) => n + 1, 0);
  const hours = Array.isArray(hourly) ? hourly : null, ordersSig = JSON.stringify([orders, avg]);
  const splits = useSplits(symbol), data = useMemo(() => titleData({ symbol, unit, daily, monthly, hourly: hours, splits, fund }), [symbol, unit, daily, monthly, hours, splits, fund]);
  const latest = useRef(data); latest.current = data;

  const readHours = () => {
    setHourly('wait');
    fetchCandles([symbol], undefined, 'heures').then((r) => { const x = r[symbol]; setHourly(x && 'points' in x && x.points.length > 30 ? x.points : 'none'); }).catch(() => setHourly('none'));
  };
  /* Last look in hours: they are read at once. */
  const [more, setMore] = useState(false);
  const [big, setBig] = useState(false), wide = !!aside;
  /* Escape first leaves the large chart: heard before the window that holds the sheet. */
  useEffect(() => { if (!big) return; const f = (k: KeyboardEvent) => { if (k.key === 'Escape') { k.stopPropagation(); setBig(false); } }; document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f); }, [big]);
  const [wantsHours, setWantsHours] = useState(() => readSettings().unit === 'h');
  useEffect(() => { if (wantsHours && hourly === null) readHours(); }); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!box.current) return;
    const [list, pru] = JSON.parse(ordersSig) as [Order[], number | null];
    const x = new TitleEngine(box.current, latest.current, readSettings(), paletteOf(theme === 'dark'), { list, avg: pru, rsiDays: wide ? savedDays() : undefined });
    const stop = x.on(refresh), quiet = listen(x, {
      plus: (y) => { const b = plus.current; if (!b) return; b.hidden = y === null; if (y !== null) { const z = currentUiZoom(); b.dataset.y = String(y); b.style.top = `${y / z - 11}px`; b.style.left = `${RAIL + x.chart.timeScale().width() / z - 24}px`; } },
      menu: setMenu, cursor: (k) => { if (wrap.current) wrap.current.dataset.cursor = k; },
    });
    setEngine(x); setMenu(null);
    return () => { quiet(); stop(); x.destroy(); setEngine(null); };
  }, [symbol, daily, monthly, theme, zoom, ordersSig, wide]);
  useEffect(() => { const f = () => setZoom(currentUiZoom()); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  /* The hours have come: the chart opens on them, if they were asked for. */
  useEffect(() => { if (!e || e.d === data) return; e.setData(data); if (wantsHours && data.units.includes('h')) e.setUnit('h'); else { e.draw(); refresh(); } setWantsHours(false); }, [e, data, wantsHours]);
  useEffect(() => { if (!menu) return; const f = (ev: PointerEvent) => { if (!(ev.target as HTMLElement).closest('[data-chart-menu]')) setMenu(null); }; window.addEventListener('pointerdown', f, true); return () => window.removeEventListener('pointerdown', f, true); }, [menu]);

  const pick = (u: (typeof UNITS)[number]['id']) => { if (!e) return; if (u !== 'h') { setWantsHours(false); return e.setUnit(u); } if (e.d.units.includes('h')) e.setUnit('h'); else setWantsHours(true); };
  const at = menu && e ? Math.max(e.price.coordinateToPrice(menu.y) ?? 0.01, 0.01) : 0, seen = data.video ?? data.band, video = e?.whose === 'Appli' ? null : data.video;
  const item = (label: string, run: () => void) => <button key={label} type="button" role="menuitem" onClick={() => { setMenu(null); run(); }} className="block w-full rounded-md px-3 py-1.5 text-left text-[13.5px] text-ink hover:bg-bg-hover">{label}</button>;
  const count = e ? e.figures.filter((f) => /^w\d/.test(f.id) || beatsChance(testName(f))).length + e.recentSigns.filter((x) => beatsChance(PATTERNS[x.kind].name)).length : 0;
  const size = <button type="button" aria-label={big ? 'Réduire' : 'Agrandir'} onClick={() => setBig(!big)} title={big ? 'Revenir à la fiche (Échap)' : 'Voir le graphique sur tout l’écran'} className={toggle(false)}>{big ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}{big ? 'Réduire' : !wide && 'Agrandir'}</button>;
  const legend = `une bougie = 1 ${e ? unitOf(e.unit).word : 'mois'} · bleu : ce qui soutient · rouge : ce qui freine${e?.set.show.volume ? ' · barres du bas : volume, vert si le cours a monté, rouge s’il a baissé' : ''}${e?.ghosts ? ' · pointillés : l’appli seule' : ''}`;
  const hands = 'Clic droit : alerte ou droite à ce prix · Molette : voir plus ou moins de temps · Glisser : se déplacer';
  const approx = video ? ` Zones de la vidéo relevées à l’œil (${day(video.date, MY)}) : prix approchés.` : '';
  const under = <>
    {!!e?.store.alertes.length && <EveningOff className="mt-2.5" />}
    {e?.ghosts && <GapTable e={e} />}
    {e?.set.show.figures && <FigureCards e={e} daily={daily} />}
  </>;
  return (
    <div className={wide ? 'flex min-h-0 flex-1 flex-col gap-3' : undefined}>
      {!wide && <>
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="num flex flex-wrap items-baseline gap-x-3"><b className="text-[22px] font-semibold text-ink">{nf(data.last[4])}{unit}</b><span className="text-[12.5px] text-ink-muted">{ccyNote.trim()}</span>
          {e?.perf && <><strong className={`text-[15px] font-medium ${e.perf.pct >= 0 ? 'text-gain' : 'text-accent-red'}`}>{pc(e.perf.pct)}</strong><span className="text-[13px] text-ink-muted">{e.perf.words}</span></>}</div>
        <div className="flex flex-wrap items-center gap-2.5 text-[12.5px] text-ink-muted">{e?.long && <>
          {seen ? <>
            <span>Vue par Tino, {seen.video ? <a className="font-medium text-ink underline underline-offset-2" target="_blank" rel="noreferrer" href={`https://www.youtube.com/watch?v=${seen.video}${seen.at ? `&t=${seen.at}s` : ''}`}>vidéo du {day(seen.date)}</a> : `vidéo de ${day(seen.date, { month: 'long', year: 'numeric' })}`}</span>
            <select aria-label="Tracés à montrer" value={e.whose} onChange={(x) => e.setWhose(x.target.value as Whose)} title="Ton choix est gardé pour toutes les actions que Tino a analysées" className="rounded-lg border border-line bg-bg-card px-2 py-0.5 font-medium text-ink">
              {(Object.keys(WHOSE) as Whose[]).map((w) => <option key={w} value={w}>{WHOSE[w]}</option>)}
            </select>
          </> : <span>Tracés calculés par l’appli</span>}
          {edited(e.store.zones) && <button type="button" onClick={() => e.resetZones()} className="rounded-lg border border-line px-2.5 py-0.5 font-medium text-brand hover:bg-bg-hover">Annuler mes changements</button>}
        </>}{!big && size}</div>
      </div>
      {e && <ChartTiles tiles={e.tiles} valuation={e.long ? valuation : undefined} c={e.c} off={(k) => e.off.has(k)} onToggle={(k) => e.toggleTile(k)} />}
      </>}
      <div className={wide ? 'flex flex-1 flex-col items-stretch gap-3 md:flex-row' : undefined}>
      {wide && <ChartAside data={data} e={e} seen={seen} unit={unit} ccyNote={ccyNote} valuation={valuation} verdict={verdict}>{aside}</ChartAside>}
      <div className={wide ? 'flex min-w-0 flex-1 flex-col rounded-xl border border-line bg-bg-card p-2.5' : undefined}>
      <div role={big ? 'region' : undefined} aria-label={big ? 'Graphique agrandi' : undefined} className={big ? 'fixed inset-0 z-20 flex flex-col bg-bg-panel px-4 py-1' : wide ? 'flex flex-1 flex-col' : undefined}>
      <div className={`mb-2 flex flex-wrap items-center gap-2 text-[12.5px] text-ink-muted ${wide ? '' : 'mt-3'}`}>
        {!big && !wide && <span>Bougie</span>}
        <Seg label="Durée d’une bougie" value={hourly === 'wait' && wantsHours ? 'h' : e?.unit ?? 'm'} items={UNITS} onPick={pick} disabled={(u) => (u === 'h' ? hourly === 'none' : u === 'm' && !data.units.includes('m'))}
          titles={(u) => (u === 'h' && hourly === 'none' ? 'Yahoo Finance n’a pas les heures de ce titre' : `Une bougie = 1 ${unitOf(u).word}. Ouvre sur ${unitOf(u).start}${u === 'h' ? ' (Yahoo donne environ 3 ans d’heures)' : ''}`)} />
        {e?.long && <span className="flex items-center gap-2 sm:ml-1.5">Zones<Seg label="Nombre de zones" value={e.set.detail} items={[{ id: 'Facile', label: 'Facile' }, { id: 'Complet', label: 'Complet' }]} onPick={(v) => e.setDetail(v)}
          titles={(n) => (n === 'Facile' ? 'Les 3 soutiens les plus proches du cours, et jusqu’à 3 plafonds au-dessus : le plus proche, l’ancien soutien aux plus gros rebonds et le plus haut sommet' : `Tout : jusqu’à 6 zones et 5 plafonds${video ? ', celles de la vidéo et celles du calcul' : ''}. Les plus éloignées servent peu aujourd’hui`)} /></span>}
        {hourly === 'wait' && wantsHours && <span role="status">Lecture des heures…</span>}
        <span className="hidden flex-1 sm:block" />
        <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className={`${toggle(more)} sm:hidden`}>Options {more ? '▴' : '▾'}</button>
        <div className={`${more ? 'flex' : 'hidden'} flex-wrap items-center gap-2 sm:flex`}>
        {e && wide && <MeansMenu e={e} />}
        {e && !wide && <div role="group" aria-label="Moyennes du cours" className="flex gap-1">
          {AVERAGES.map((n) => { const no = e.lacks(n), on = !no && e.set.means.includes(n), word = unitOf(e.unit).word; return (
            <button key={n} type="button" aria-pressed={on} disabled={no} onClick={() => e.toggleMean(n)} className={`${toggle(on)} disabled:opacity-40`} style={on ? { borderColor: MEANS[n], background: `${MEANS[n]}18` } : undefined}
              title={no ? `Il faut ${n} bougies pour la calculer, ce titre en a ${e.rows.length}` : `Moyenne des ${n} dernières bougies (1 bougie = 1 ${word})`}><i className="h-0.5 w-3.5" style={{ background: MEANS[n] }} />M{n}</button>
          ); })}
        </div>}
        {e && <button type="button" aria-pressed={e.set.show.volume} onClick={() => e.toggleUnder('volume')} className={toggle(e.set.show.volume)} style={e.set.show.volume ? { borderColor: c.text, background: `${c.text}18` } : undefined}
          title={`${e.set.show.volume ? 'Masquer' : 'Afficher'} le volume sous le graphique : combien d’actions ont été échangées pendant chaque bougie`}><i className="flex h-2.5 items-end gap-px"><i className="h-1.5 w-1" style={{ background: c.up }} /><i className="h-2.5 w-1" style={{ background: c.down }} /></i>Volume</button>}
        {e && !wide && <button type="button" aria-pressed={e.set.show.rsi} onClick={() => e.toggleUnder('rsi')} className={toggle(e.set.show.rsi)} style={e.set.show.rsi ? { borderColor: c.f, background: `${c.f}18` } : undefined}
          title={`${e.set.show.rsi ? 'Masquer' : 'Afficher'} le RSI sous le graphique : l’élan du cours sur 10 bougies, de 0 à 100. Sous 30, il a beaucoup baissé ; au-dessus de 70, beaucoup monté`}><i className="h-0.5 w-3.5" style={{ background: c.f }} />RSI</button>}
        {e?.long && <button type="button" aria-pressed={e.set.show.marques} onClick={() => e.toggle('marques')} className={toggle(e.set.show.marques)} style={e.set.show.marques ? { borderColor: c.s, background: `${c.s}18` } : undefined}
          title={`${e.set.show.marques ? 'Masquer' : 'Afficher'} les contacts avec les zones. Flèche rouge : le cours a été repoussé. Flèche bleue : il a rebondi`}><i aria-hidden="true" className="not-italic leading-none"><b style={{ color: c.r }}>↓</b><b style={{ color: c.s }}>↑</b></i>Contacts</button>}
        {e?.long && <button type="button" aria-pressed={e.set.show.plafonds} onClick={() => e.toggle('plafonds')} className={toggle(e.set.show.plafonds)} style={e.set.show.plafonds ? { borderColor: c.r, background: `${c.r}18` } : undefined}
          title={`${e.set.show.plafonds ? 'Masquer' : 'Afficher'} les zones rouges au-dessus du cours. Celles que tu as placées et le canal restent. Ton choix est gardé pour tous les titres`}><i className="h-2.5 w-2.5 rounded-[3px]" style={{ background: c.r }} />Plafonds</button>}
        {e?.free && <button type="button" onClick={() => e.home()} title={`Revenir à la vue de départ : ${unitOf(e.unit).start}`} aria-label="↺ Vue de départ" className="rounded-[9px] border border-brand px-3 py-1.5 text-[13px] font-medium text-brand hover:bg-bg-hover">↺{wide ? '' : ' Vue de départ'}</button>}
        {e && <button type="button" aria-pressed={e.set.show.figures} onClick={() => e.toggle('figures')} className={toggle(e.set.show.figures)} style={e.set.show.figures ? { borderColor: c.f, background: `${c.f}18` } : undefined}
          title={`${e.set.show.figures ? 'Masquer' : 'Afficher'} les signaux qui ont fait leurs preuves ; les autres figures sont en liste sous le graphique`}><i className="h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: c.f, background: e.set.show.figures ? c.f : undefined }} />Signaux{count || !wide ? ` · ${count || 'aucune'}` : ''}</button>}
        {e?.hasOrders && <button type="button" aria-pressed={e.set.show.moi} onClick={() => e.toggle('moi')} className={toggle(e.set.show.moi)} style={e.set.show.moi ? { borderColor: c.moi, background: `${c.moi}18` } : undefined}
          title={`${e.set.show.moi ? 'Masquer' : 'Afficher'} ton PRU, tes achats et tes ventes sur le graphique`}><i className="h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: c.moi, background: e.set.show.moi ? c.moi : undefined }} />Mes ordres{!wide && e.set.show.moi && avg ? ` · PRU ${nf(avg)}${unit} (${pc((e.now / avg - 1) * 100)})` : ''}</button>}
        </div>
        {(big || wide) && size}
      </div>
      <div ref={wrap} className={`title-chart relative ${big ? 'min-h-0 flex-1' : wide ? 'min-h-[512px] flex-1' : e?.rsiOn ? 'h-[min(660px,calc(68vh/var(--ui-zoom,1)))] min-h-[530px]' : 'h-[min(560px,calc(58vh/var(--ui-zoom,1)))] min-h-[440px]'} overflow-hidden rounded-lg border border-line`} onMouseLeave={() => { if (plus.current) plus.current.hidden = true; }} style={{ background: c.bg }}>
        {e && <ChartRail e={e} />}
        {e && <Legend e={e} />}
        {e && wide && <RsiTag e={e} />}
        {e && <ChartBar e={e} />}
        {e?.tool && <div role="status" className="pointer-events-none absolute bottom-9 left-1/2 z-[3] -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#4A3021] px-3 py-1.5 text-[13px] text-white">{TOOLS[e.tool].steps[e.pts.length]} · Échap pour annuler</div>}
        <button ref={plus} type="button" hidden aria-label="Ajouter à ce prix" onClick={() => { if (!e) return; const y = Number(plus.current!.dataset.y); plus.current!.hidden = true; setMenu({ x: e.chart.timeScale().width() - 250 * zoom, y }); }} className="absolute z-[4] h-[22px] w-[22px] rounded-md bg-[#4A3021] text-[17px] leading-5 text-white hover:bg-brand">+</button>
        {menu && e && <div role="menu" data-chart-menu className="absolute z-[6] min-w-[230px] rounded-[10px] border border-line bg-bg-card p-1 shadow-xl" style={{ left: `min(${menu.x / zoom + RAIL}px, calc(100% - 245px))`, top: `min(${menu.y / zoom}px, calc(100% - ${e.long ? 150 : 115}px))` }}>
          {item(`Alerte à ${nf(at)}${unit}`, () => e.add(e.alert(Math.round(at * 100) / 100)))}
          {item(`Droite horizontale à ${nf(at)}${unit}`, () => e.add({ h: true, v: Math.round(at * 100) / 100 }))}
          {e.long && item(`Zone autour de ${nf(at)}${unit}`, () => e.zoneAround(at))}
          {e.free && item('Revenir à la vue de départ', () => e.home())}
        </div>}
        <div className="absolute inset-y-0 left-[46px] right-0"><div ref={box} data-chart-box className="h-full w-full" style={{ zoom: 1 / zoom }} /></div>
      </div>
      {!wide && <div className="mt-2 flex flex-wrap justify-between gap-x-4 gap-y-0.5 text-[12.5px] text-ink-muted"><span>{legend}</span><span>{hands}</span></div>}
      </div>
      {wide && under}
      </div>
      </div>
      {!wide && under}
      {below}
      <p className={wide ? 'px-1 text-[11.5px] text-ink-faint' : 'mt-2 text-[11.5px] text-ink-faint'}>Cours Yahoo Finance, non ajustés des dividendes.{!wide && approx} Graphique : <a className="underline" href="https://www.tradingview.com/" target="_blank" rel="noreferrer">Lightweight Charts™ de TradingView</a>. Des repères, ni avis ni conseil.{wide && <Help text={`${legend[0].toUpperCase()}${legend.slice(1)}.${approx}\n${hands}.`} />}</p>
    </div>
  );
}

const TONE = { up: 'text-gain', down: 'text-accent-red', plain: 'font-normal text-ink-muted' };
/** The candle under the mouse, in words. */
function Legend({ e }: { e: TitleEngine }) {
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => e.onLegend(tick), [e]);
  if (!e.legend.length) return null;
  return <div className="num pointer-events-none absolute left-[54px] top-2 z-[3] flex max-w-[calc(100%-140px)] flex-wrap gap-x-2.5 rounded-md bg-bg-card/90 px-2 py-0.5 text-[12.5px] text-ink">{e.legend.map((x, i) => <b key={i} className={`font-medium ${x.tone && x.tone in TONE ? TONE[x.tone as keyof typeof TONE] : ''}`} style={x.tone === 'moi' || x.tone === 'f' ? { color: e.c[x.tone] } : undefined}>{x.text}</b>)}</div>;
}
