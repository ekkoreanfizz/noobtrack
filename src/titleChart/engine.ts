import { beatsChance } from '@/titleChart/backtest';
import { CandlestickSeries, ColorType, createChart, createSeriesMarkers, CrosshairMode, HistogramSeries, LineSeries, LineStyle, PriceScaleMode, type AutoscaleInfo, type IChartApi, type IPriceLine, type ISeriesApi, type ISeriesMarkersPluginApi, type LineWidth, type LogicalRange, type SeriesMarker, type SeriesType, type Time } from 'lightweight-charts';
import type { Level } from '@/chartPatterns';
import { currentUiZoom } from '@/uiZoom';
import { DAY, future, isoOf, msOf, scaleOf, timeOf } from '@/titleChart/axis';
import { candleSigns, outcome, PATTERNS, type Sign } from '@/titleChart/candles';
import type { Whose } from '@/titleChart/compare';
import { aloneData, isLong, type Average, type TitleData } from '@/titleChart/data';
import { DrawnPainter } from '@/titleChart/paintDrawn';
import { ZonePainter, type ChannelShape } from '@/titleChart/paintZones';
import { contacts } from '@/maSupports';
import { MEANS, penColor, type Palette } from '@/titleChart/palette';
import { edited, readTitle } from '@/titleChart/reading';
import { addRsi, addRsiFills, rsiWord } from '@/titleChart/rsiPane';
import { writeSettings, type Settings, type ShowKey } from '@/titleChart/settings';
import { readDrawn, writeDrawn } from '@/titleChart/store';
import { compact, day, MY, nf, pc } from '@/titleChart/text';
import { channelTile, lineKey, longTiles, shortTiles, type Tile } from '@/titleChart/tiles';
import type { Alert, Anchor, Drawn, Figure, LineRole, Order, Reading, Row, Slant, TitleStore, Unit, Zone, ZoneItem } from '@/titleChart/types';
import { inkOf, lineInk } from '@/titleChart/zoneInk';
import { middle, onLine } from '@/titleChart/zones';

export type Tool = 'zone' | 'stylo' | 'droite' | 'horizontale' | 'canal' | 'mesure' | 'alerte';
export interface DrawnZone { id: string | null; lo: number; hi: number; first: string; color: 's' | 'r'; /** Colour chosen by the user. */ ink?: string; pts?: ZoneItem['zone']['pts']; /** Found by the app, beside the drawing of a video. */ own?: boolean }
export type DrawnBand = Slant & { id: LineRole; color: 's' | 'r'; ink?: string };
export interface Said { text: string; tone?: 'up' | 'down' | 'moi' | 'f' | 'plain' }
type Series = ISeriesApi<SeriesType>;

/** Set on each series, not on the whole chart: the RSI strip has its own numbers. */
const priceFormat = { type: 'custom' as const, minMove: 0.01, formatter: (v: number) => (v < 0 ? '' : nf(v)) };
const quiet = { priceFormat, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, autoscaleInfoProvider: () => null };

/** The chart of a title: what is on screen, what the user draws on it. React only shows its tiles, bars and menus. */
export class TitleEngine {
  readonly chart: IChartApi;
  price!: Series;
  /** Every place on the time axis, today's candles then the future, in milliseconds. */
  axis: number[] = [];
  zones: DrawnZone[] = []; bands: DrawnBand[] = []; /** What the app draws alone, in dashes. */ ghosts: Reading | null = null; channel: ChannelShape | null = null;
  reading: Reading = { zones: [], lines: [], lid: null };
  tiles: Tile[] = [];
  off = new Set<string>();
  signs: Sign[] = []; recentSigns: Sign[] = []; figures: Figure[] = [];
  /** The one figure drawn, picked in the list under the chart: together they hid the price. */
  picked: string | null = null;
  tool: Tool | null = null; pts: Anchor[] = []; mouse: Anchor | null = null; /** The stroke being drawn. */ ink: Anchor[] = []; measure: [Anchor, Anchor] | null = null;
  sel: Drawn | Alert | null = null; zsel: string | null = null;
  magnet = true; past: string[] = []; free = false;
  store: TitleStore;
  perf: { pct: number; words: string } | null = null;
  legend: Said[] = [];
  private volume!: Series; private mood: Series | null = null; moods: (number | null)[] = []; private lines: Series[] = []; private fills: Series[] = []; private tags: IPriceLine[] = []; private means: Series[] = []; private ghost!: Series; private markers!: ISeriesMarkersPluginApi<Time>;
  private ahead: string[] = []; private later = new Map<number, [string, number][]>(); private ordersAt = new Map<string, Order[]>();
  private busy = false; private wait = 0; private listeners = new Set<() => void>(); private hearers = new Set<() => void>();
  private zonePainter = new ZonePainter(this); private drawnPainter = new DrawnPainter(this);

  constructor(readonly box: HTMLElement, public d: TitleData, public set: Settings, readonly c: Palette, private orders: { list: Order[]; avg: number | null; /** In a sheet: the RSI is always there, on this number of candles. */ rsiDays?: number }) {
    this.store = readDrawn(d.symbol);
    const line = { color: c.text, labelBackgroundColor: c.label };
    this.chart = createChart(box, {
      autoSize: true, layout: { background: { type: ColorType.Solid, color: c.bg }, textColor: c.text, fontFamily: getComputedStyle(document.body).fontFamily, fontSize: this.px(12), attributionLogo: true, panes: { separatorColor: c.border, enableResize: false } },
      localization: { locale: 'fr-FR', timeFormatter: (t: Time) => { const iso = isoOf(t); return day(iso, this.unit === 'm' ? MY : undefined) + (iso.length > 10 ? ` ${iso.slice(11, 13)} h` : ''); } },
      grid: { vertLines: { color: c.grid[0] }, horzLines: { color: c.grid[1] } }, crosshair: { mode: CrosshairMode.Normal, vertLine: line, horzLine: line },
      rightPriceScale: { minimumWidth: 88, borderColor: c.border, scaleMargins: { top: 0.09, bottom: 0.2 } }, timeScale: { borderColor: c.border, fixLeftEdge: true, fixRightEdge: true, minBarSpacing: 0.1, timeVisible: true, lockVisibleTimeRangeOnResize: true },
    });
    this.chart.timeScale().subscribeVisibleLogicalRangeChange((r) => { if (!r || this.busy || this.wait) return; this.wait = requestAnimationFrame(() => { this.wait = 0; const q = this.chart.timeScale().getVisibleLogicalRange(); if (q && !this.busy) this.moved(q); }); });
    this.chart.subscribeCrosshairMove((e) => this.say(e.time));
    if (!d.units.includes(this.set.unit)) this.set = { ...this.set, unit: d.units.includes('m') ? 'm' : 'j' };
    this.home();
  }
  destroy() { cancelAnimationFrame(this.wait); this.listeners.clear(); this.hearers.clear(); this.chart.remove(); }

  /* ---- Listeners: `on` for the tiles and bars, `onLegend` for the line under the mouse. ---- */
  on = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  onLegend = (f: () => void) => { this.hearers.add(f); return () => { this.hearers.delete(f); }; };
  emit() { this.listeners.forEach((f) => f()); }

  get unit(): Unit { return this.set.unit; }
  /** Where the strip of the RSI starts, in pixels of the screen. */
  get rsiTop() { return this.chart.panes()[0]?.getHeight() ?? 0; }
  setRsiDays(n: number) { this.orders.rsiDays = n; this.keep(() => {}); }
  get rsiOn() { return !!this.orders.rsiDays || this.set.show.rsi; }
  get long() { return isLong(this.unit); }
  get rows(): Row[] { return this.d.rows(this.unit); }
  get hasOrders() { return this.orders.list.length > 0; }
  get now() { return this.d.last[4]; }
  get today() { return msOf(this.d.last[0]); }
  /** The canvas is drawn at the screen's own size: texts follow the zoom of the app. */
  px(n: number) { return Math.round(n * currentUiZoom()); }

  /* ---- Places on screen ---- */
  Y = (v: number) => this.price.priceToCoordinate(v) ?? 0;
  posOf(t: number): number {
    const a = this.axis, n = a.length - 1;
    if (t <= a[0]) { const l = Math.max(this.rows.length - 1, 1); return (t - a[0]) / ((a[l] - a[0]) / l); }
    if (t >= a[n]) return n;
    let i = 0, j = n;
    while (j - i > 1) { const m = (i + j) >> 1; if (a[m] <= t) i = m; else j = m; }
    return i + (t - a[i]) / (a[j] - a[i]);
  }
  /** The library only places whole candles: in between, the place is worked out. */
  X = (t: number) => { const p = this.posOf(t), i = Math.floor(p), ts = this.chart.timeScale(), at = (k: number) => ts.logicalToCoordinate(k as never) ?? 0; return at(i) + (at(i + 1) - at(i)) * (p - i); };
  /** Time at a place on the axis, between two candles too. */
  timeAt(p: number): number { const a = this.axis, i = Math.min(Math.max(Math.floor(p), 0), a.length - 2); return a[i] + (a[i + 1] - a[i]) * Math.min(Math.max(p - i, 0), 1); }
  /** The candle that holds a date, whatever a candle stands for. */
  at(iso: string): number {
    const s = this.rows;
    if (this.unit !== 'm') return msOf((s.find((x) => x[0] >= iso) ?? s[s.length - 1])[0]);
    let k = 0; while (k + 1 < s.length && s[k + 1][0] <= iso) k++;
    return msOf(s[k][0]);
  }
  /** Value of a drawing at a place on the axis: straight on the screen, whatever the scale. */
  valueAt(d: Drawn, x: number, off = 0): number {
    const a = d.a!, b = d.b!, i = this.posOf(a.t), k = (x - i) / (this.posOf(b.t) - i), v = a.v + (b.v - a.v) * k;
    return v + off;
  }

  /* ---- Building ---- */
  private range(from: number, to: number) { this.busy = true; this.chart.timeScale().setVisibleLogicalRange({ from, to }); requestAnimationFrame(() => requestAnimationFrame(() => { this.busy = false; })); }

  /** The opening view of the unit. */
  home() {
    this.free = false; this.build();
    const s = this.rows, n = s.length, from = this.d.view(this.unit).from; let i = Math.max(s.findIndex((x) => x[0] >= from), 0);
    /* A very old bubble would crush everything since: the months open after it, the wheel still reaches it. */
    if (this.unit === 'm') { const m = 2.5 * Math.max(...s.slice(-120).map((x) => x[2])); s.forEach((x, k) => { if (x[2] > m) i = Math.min(k + 1, n - 1); }); }
    this.range(i - 0.5, n + (n - i) * 0.17); this.measurePerf(s[i][0], this.d.last[0]); this.emit();
  }
  /** Same dates on screen after a change of look. */
  private keep(f: () => void) { const r = this.chart.timeScale().getVisibleLogicalRange(), s = scaleOf(this.rows), a = r && s.time(r.from), b = r && s.time(r.to); f(); this.build(); const t = scaleOf(this.rows); if (a !== null && b !== null) this.range(t.pos(a), t.pos(b)); this.emit(); }

  private build() {
    const { chart, c, rows, set } = this;
    for (const s of [this.price, this.volume, this.ghost, this.mood, ...this.means, ...this.lines, ...this.fills]) if (s) chart.removeSeries(s);
    this.lines = []; this.fills = []; this.tags = []; this.means = []; this.mood = null; this.moods = this.d.mood(this.unit, this.orders.rsiDays);
    this.ahead = future(this.unit, rows[rows.length - 1][0]); this.axis = [...rows.map((r) => msOf(r[0])), ...this.ahead.map(msOf)];
    this.volume = chart.addSeries(HistogramSeries, { priceScaleId: 'v', priceLineVisible: false, lastValueVisible: false });
    chart.priceScale('v').applyOptions({ scaleMargins: { top: this.orders.rsiDays ? 0.91 : 0.86, bottom: 0 } });
    this.volume.setData(!set.show.volume ? [] : rows.map((r) => ({ time: timeOf(r[0]), value: r[5], color: r[4] >= r[1] ? c.vol.up : c.vol.down })));
    this.ghost = chart.addSeries(LineSeries, { ...quiet, color: 'transparent' });
    this.ghost.setData(this.ahead.map((x) => ({ time: timeOf(x), value: this.now })));
    const mark = { priceFormat, priceLineVisible: false, lastValueVisible: false, autoscaleInfoProvider: this.fit };
    this.price = chart.addSeries(CandlestickSeries, { upColor: c.up, downColor: c.down, wickUpColor: c.up, wickDownColor: c.down, borderVisible: false, ...mark });
    this.price.setData(rows.map((r) => ({ time: timeOf(r[0]), open: r[1], high: r[2], low: r[3], close: r[4] })));
    this.price.createPriceLine({ price: this.now, color: c.ink, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true, title: '' });
    this.price.attachPrimitive(this.zonePainter); this.price.attachPrimitive(this.drawnPainter); this.markers = createSeriesMarkers(this.price, [], { autoScale: false });
    for (const a of set.means) {
      const v = this.d.average(this.unit, a), s = chart.addSeries(LineSeries, { color: MEANS[a], lineWidth: 2, ...quiet });
      s.setData(rows.flatMap((r, i) => (v[i] === null ? [] : [{ time: timeOf(r[0]), value: v[i]! }]))); this.means.push(s);
    }
    if (this.orders.rsiDays) this.fills = addRsiFills(chart, c, rows, this.moods);
    if (this.rsiOn) this.mood = addRsi(chart, c, rows, this.moods, this.orders.rsiDays ? '' : { h: 'heures', j: 'jours', s: 'semaines', m: 'mois' }[this.unit], (n) => this.px(n));
    chart.priceScale('right').applyOptions({ autoScale: true, mode: PriceScaleMode.Normal, scaleMargins: this.orders.rsiDays ? { top: 0.07, bottom: set.show.volume ? 0.08 : 0.04 } : { top: 0.09, bottom: set.show.volume ? 0.2 : 0.06 } });
    this.signs = candleSigns(rows); this.draw();
  }

  /** The clean channel of the period stands in when no big line is found (nor removed by hand). */
  private shape() { return !this.long || this.reading.lines.length || this.store.zones?.sup.some((x) => x === 'tendance' || x === 'couvercle') ? null : this.d.channel(this.unit); }

  /** The price scale follows the candles and the channel, shown or not: hiding or showing a figure never moves the chart. */
  private fit = (original: () => AutoscaleInfo | null): AutoscaleInfo | null => {
    const o = original(), q = this.chart.timeScale().getVisibleLogicalRange(), p = o?.priceRange;
    if (!o || !p || !q) return o;
    const wide = (...v: number[]): AutoscaleInfo => ({ ...o, priceRange: { minValue: Math.min(p.minValue, ...v), maxValue: Math.max(p.maxValue, ...v) } }), n = this.rows.length - 1, { lid } = this.reading;
    if (this.long && lid && q.to >= n) { const v = onLine(lid, this.today) + lid.thick; if (v < this.now * 1.4) return wide(v); }
    const c = this.shape();
    if (!c) return o;
    const i = Math.min(Math.max(Math.ceil(q.from), 0), n), j = Math.max(Math.min(Math.floor(q.to), n), i), t0 = msOf(c.from), t1 = msOf(c.to);
    const y = (l: [number, number], k: number) => { const z = (this.axis[k] - t0) / (t1 - t0); return z < 0 ? [] : [c.log ? l[0] * (l[1] / l[0]) ** z : l[0] + (l[1] - l[0]) * z]; };
    return wide(...y(c.hiBand[0], i), ...y(c.hiBand[0], j), ...y(c.loBand[0], j));
  };

  /** Everything drawn over the candles, after any change. */
  draw() {
    const { chart, c, d, set, store } = this, { show } = set, long = this.long, view = d.view(this.unit), on = (k: string) => !this.off.has(k);
    this.lines.forEach((s) => chart.removeSeries(s)); this.tags.forEach((t) => this.price.removePriceLine(t)); this.lines = []; this.tags = []; this.later = new Map();
    const base = this.whose === 'Appli' ? this.solo : d;
    this.reading = readTitle(base, set.detail, store.zones, this.whose === 'Les deux'); this.ghosts = long && this.whose === 'Les deux' ? this.own() : null;
    const tag = (price: number, color: string, o: Partial<Parameters<Series['createPriceLine']>[0]> = {}) => this.tags.push(this.price.createPriceLine({ price, color, lineWidth: 1, axisLabelVisible: true, title: '', ...o }));
    if (long) {
      this.zones = this.reading.zones.filter((z) => on(z.zone.id)).map(({ above, zone: z }) => ({ id: z.id, lo: z.lo, hi: z.hi, first: z.first, color: above ? 'r' : 's', ink: inkOf(store.zones, z.id, z), pts: z.pts, own: z.src === 'c' && !!(base.video ?? base.band) }));
      this.bands = this.reading.lines.filter((l) => on(l.role === 'tendance' ? 'bas' : 'haut')).map(({ role, line }) => ({ ...line, id: role, color: role === 'tendance' ? 's' : 'r', ink: lineInk(store.zones, role) }));
      for (const l of this.bands) if (!l.brokenAt) this.ahead.forEach((x) => { const v = onLine(l, msOf(x)); if (v > 0) this.note(msOf(x), l.color === 's' ? 'Bande du bas' : 'Bande du haut', v); });
      this.tiles = longTiles(base, this.reading, edited(store.zones));
      const inks = new Map<string | null, string | undefined>([...this.reading.zones.map(({ zone: z }) => [z.id, inkOf(store.zones, z.id, z)] as const), ...this.reading.lines.map(({ role }) => [lineKey(role), lineInk(store.zones, role)] as const)]);
      this.tiles = this.tiles.map((t) => ({ ...t, ink: inks.get(t.key) }));
      const c0 = this.shape(), t = c0 && channelTile(d, this.unit); if (t) this.tiles = [...this.tiles, t];
      this.channel = c0 && on('tend') ? this.channelShape(c0) : null;
    } else {
      const near = (id: string, k: 's' | 'r'): { k: 's' | 'r'; l: Level }[] => { const l = view.figs.find((f) => f.id === id)?.level; return l && on(k) ? [{ k, l }] : []; }, two = [...near('resistance', 'r'), ...near('support', 's')];
      this.bands = []; this.channel = null; this.zones = two.map(({ k, l }) => ({ id: null, lo: l.lo, hi: l.hi, first: l.first, color: k }));
      two.forEach(({ k, l }) => tag(k === 'r' ? l.lo : l.hi, c[k], { lineVisible: false }));
      this.tiles = shortTiles(d, this.unit);
      if (on('tend')) for (const { line: l, chip } of view.figs) if (l) this.straight(chip, l.kind === 'support' ? c.s : c.r, [this.at(l.from.date), l.from.close], [this.axis[this.rows.length - 1], l.nowLevel], !l.broken);
    }
    if (show.traces) {
      for (const a of store.alertes) tag(a.v, c.moi, { lineWidth: a === this.sel ? 2 : 1, lineStyle: LineStyle.Dashed, title: 'Alerte' });
      for (const h of store.droites) if (h.h) tag(h.v!, penColor(h.c, c), { lineWidth: Math.min((h.w ?? 2) + (h === this.sel ? 1 : 0), 4) as LineWidth, lineStyle: LineStyle.Solid });
    }
    if (show.moi && this.orders.avg) tag(this.orders.avg, c.moi, { lineStyle: LineStyle.Dashed, title: 'PRU' });
    this.mark(view.figs); this.redraw();
  }

  private note(t: number, name: string, v: number) { this.later.set(t, [...(this.later.get(t) ?? []), [name, v]]); }
  /** A straight line between two points, carried on after today in dashes. */
  private straight(name: string, color: string, a: [number, number], b: [number, number], carry: boolean) {
    const first = this.axis[0], iso = (t: number) => (this.unit === 'h' ? new Date(t).toISOString().slice(0, 16) : new Date(t).toISOString().slice(0, 10));
    if (a[0] >= b[0]) return;
    const i = this.posOf(a[0]), j = this.posOf(b[0]), k = (b[1] - a[1]) / (j - i), s = this.chart.addSeries(LineSeries, { color, lineWidth: 2, ...quiet });
    s.setData([{ time: timeOf(iso(Math.max(a[0], first))), value: a[1] }, { time: timeOf(iso(b[0])), value: b[1] }]); this.lines.push(s);
    if (!carry) return;
    const data = this.ahead.map((x, m) => ({ x, value: b[1] + k * (m + 1) })).filter((p) => p.value > 0), dash = this.chart.addSeries(LineSeries, { color, lineWidth: 1, lineStyle: LineStyle.Dashed, ...quiet });
    dash.setData([{ time: timeOf(iso(b[0])), value: b[1] }, ...data.map((p) => ({ time: timeOf(p.x), value: p.value }))]); this.lines.push(dash);
    data.forEach((p) => this.note(msOf(p.x), name, p.value));
  }
  private channelShape(c: NonNullable<ReturnType<TitleData['channel']>>): ChannelShape {
    const first = this.rows[0][0];
    return { a: this.at(c.from), b: this.at(c.to), log: c.log, hi: c.hi, lo: c.lo, hiBand: c.hiBand, loBand: c.loBand, excess: c.excess.filter((e) => e.date >= first).map((e) => ({ t: this.at(e.date), v: e.close, up: e.up })) };
  }

  /** Orders, candle patterns and figures. */
  private mark(figs: Figure[]) {
    const { rows, c, unit } = this, { show } = this.set, limit = { h: 27, j: 20, s: 8, m: 4 }[unit];
    this.figures = figs.filter((f) => f.chip && (f.group === 'figures' || f.group === 'consolidation' || f.group === 'croisement' || f.group === 'signaux' || !!f.ma));
    this.recentSigns = this.signs.filter((x) => x.i >= rows.length - limit && outcome(rows, x) !== 'annulé').slice(-2).reverse();
    const out: SeriesMarker<Time>[] = [], named = new Set(this.recentSigns.map((x) => x.i));
    if (show.figures) for (const x of this.signs.slice(-60).filter((q) => beatsChance(PATTERNS[q.kind].name) || this.picked === `b${q.i}`)) out.push({ time: timeOf(rows[x.i][0]), position: PATTERNS[x.kind].dir > 0 ? 'belowBar' : 'aboveBar', shape: 'circle', color: c.f, text: named.has(x.i) ? PATTERNS[x.kind].name : '', size: 0.7 });
    if (show.figures && unit === 's') for (const n of [100, 200] as const) if (this.set.means.includes(n)) for (const x of contacts(this.d.input.daily, n)) { const k = rows.findIndex((r) => r[0] >= x.date); if (k >= 0) out.push({ time: timeOf(rows[k][0]), position: 'belowBar', shape: 'arrowUp', color: MEANS[n], text: x.end ?? 'contact', size: 1.2 }); }
    this.ordersAt = new Map();
    if (show.moi) for (const o of this.orders.list) {
      if (unit === 'h' && o.date < rows[0][0].slice(0, 10)) continue;
      const k = isoOf(timeOf(rows[Math.max(0, this.axis.indexOf(this.at(o.date)))][0])); this.ordersAt.set(k, [...(this.ordersAt.get(k) ?? []), o]);
    }
    for (const [k, os] of this.ordersAt) for (const buy of [true, false]) if (os.some((o) => o.n > 0 === buy)) out.push({ time: timeOf(k), position: buy ? 'belowBar' : 'aboveBar', shape: buy ? 'arrowUp' : 'arrowDown', color: c.moi, text: buy ? 'Achat' : 'Vente', size: 1.3 });
    this.markers.setMarkers(out.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0)));
  }

  redraw() { this.drawnPainter.ask(); this.zonePainter.ask(); }

  /* ---- Settings ---- */
  private change(p: Partial<Settings>) { this.set = { ...this.set, ...p }; writeSettings(this.set); }
  setUnit(unit: Unit) { this.change({ unit }); this.zsel = null; if (this.tool === 'zone') this.tool = null; this.home(); }
  /** An average needs that many candles. */
  lacks(n: Average) { return this.rows.length < n; }
  toggleMean(n: Average) { const { means } = this.set; this.keep(() => this.change({ means: means.includes(n) ? means.filter((x) => x !== n) : [...means, n] })); }
  setDetail(detail: Settings['detail']) { this.change({ detail }); this.zsel = null; this.draw(); this.emit(); }
  /** What sits under the candles: the chart is laid out again, on the same dates. */
  toggleUnder(k: 'volume' | 'rsi') { this.keep(() => this.change({ show: { ...this.set.show, [k]: !this.set.show[k] } })); }
  pick(id: string) { this.picked = this.picked === id ? null : id; this.draw(); this.emit(); }
  toggle(k: Exclude<ShowKey, 'volume' | 'rsi'>) { this.change({ show: { ...this.set.show, [k]: !this.set.show[k] } }); if (k === 'traces') this.sel = null; this.draw(); this.emit(); }
  /** A click on a tile: hides or shows what it names, on this title only. */
  toggleTile(key: string) { if (this.off.has(key)) this.off.delete(key); else this.off.add(key); this.draw(); this.emit(); }
  /** Whether a video drew this title: there is then something to compare. */
  get drawn() { return !!this.d.video || !!this.d.band; }
  private alone: TitleData | null = null;
  private get solo() { return (this.alone ??= aloneData(this.d)); }
  own(): Reading { return readTitle(this.solo, this.set.detail, undefined, true); }
  get whose(): Whose { return this.drawn ? this.set.whose : 'Tino'; }
  setWhose(whose: Whose) { this.change({ whose }); this.zsel = null; if (this.tool === 'zone') this.tool = null; this.draw(); this.emit(); }
  /** The hours arrive after the rest. */
  setData(d: TitleData) { this.d = d; this.alone = null; }

  /* ---- Drawings: every change can be undone. ---- */
  remember(before = JSON.stringify(this.store)) { this.past.push(before); if (this.past.length > 50) this.past.shift(); }
  save() { writeDrawn(this.d.symbol, this.store); this.draw(); this.emit(); }
  undo() { const p = this.past.pop(); if (!p) return; this.store = JSON.parse(p) as TitleStore; this.sel = null; this.zsel = null; this.save(); }
  private showTraces() { if (!this.set.show.traces) this.change({ show: { ...this.set.show, traces: true } }); }
  alert(v: number): Alert { return { v, up: v > this.now, d: this.d.last[0] }; }
  add(o: Drawn | Alert) { this.remember(); this.showTraces(); if ('up' in o) this.store.alertes.push(o); else this.store.droites.push(o as Drawn); this.sel = o; this.zsel = null; this.save(); }
  private edits() { return (this.store.zones ??= { mod: {}, sup: [], add: [] }); }
  setZone(id: string, lo: number, hi: number) { const m = this.edits(), z = { lo: Math.max(Math.round(lo * 100) / 100, 0.01), hi: Math.round(hi * 100) / 100 }, mine = m.add.find((x) => x.id === id); if (mine) Object.assign(mine, z); else m.mod[id] = z; if (m.col?.[id]) m.col[id].at = middle(z); }
  setBand(id: LineRole, p: number, m: number) { const g = (this.edits().lig ??= {}); g[id] = { ...g[id], p, m }; }
  /** Thicker (+1) or thinner (-1): the chosen zone, band, line or channel. */
  thicken(k: 1 | -1) {
    const by = 1.25 ** k, z = this.zoneOf(this.zsel), l = this.reading.lines.find((x) => x.role === this.zsel), s = this.sel;
    if (z) { const c = (z.lo + z.hi) / 2, h = Math.min(Math.max(((z.hi - z.lo) / 2) * by, c * 0.002), c * 0.4); this.remember(); this.setZone(z.id, c - h, c + h); }
    else if (l) {
      const m = this.d.rows('m').slice(-300), tall = Math.max(...m.map((x) => x[2])) - Math.min(...m.map((x) => x[3]));
      this.remember(); this.setBand(l.role, l.line.from.price, l.line.perMonth); this.edits().lig![l.role]!.e = Math.min(Math.max(l.line.thick * by, tall * 0.004), tall * 0.25);
    } else if (s && !('up' in s)) { const w = Math.min(Math.max((s.w ?? 2) + k, 1), s.h ? 4 : 8); if (w === (s.w ?? 2)) return; this.remember(); s.w = w; }
    else return;
    this.save();
  }
  /** A wider (+1) or narrower (-1) channel: its first line stays in place. */
  widen(k: 1 | -1) { const s = this.sel; if (!s || 'up' in s || !s.off) return; this.remember(); s.off *= 1.15 ** k; this.save(); }
  addZone(lo: number, hi: number) { this.remember(); const m = this.edits(), id = `m${Math.max(-1, ...m.add.map((z) => +z.id.slice(1))) + 1}`; m.add.push({ id, lo: 0, hi: 0 }); this.setZone(id, lo, hi); this.off.delete(id); this.sel = null; this.zsel = id; this.save(); }
  /** A zone as thick as the ones the app draws, around a price. */
  zoneAround(v: number) { const p = this.d.rows('m').slice(-300), h = Math.min(Math.max(0.055 * (Math.max(...p.map((x) => x[2])) - Math.min(...p.map((x) => x[3]))), 0.06 * v), 0.3 * v) / 2; this.addZone(v - h, v + h); }
  resetZones() { this.remember(); delete this.store.zones; this.zsel = null; this.save(); }
  clear() { this.remember(); this.store = { ...this.store, droites: [], alertes: [] }; this.sel = null; this.save(); }
  /** The colour of the chosen zone or band: null gives back blue under the price, red above. */
  paintZone(color: string | null) {
    const id = this.zsel, z = this.zoneOf(id);
    if (!id || (!z && !this.reading.lines.some((l) => l.role === id))) return;
    this.remember(); const m = this.edits(), col = (m.col ??= {});
    if (color) col[id] = { c: color, ...(z ? { at: middle(z) } : {}) }; else delete col[id];
    if (!Object.keys(col).length) delete m.col;
    this.save();
  }
  paint(color: string) { if (!this.sel || 'up' in this.sel) return; this.remember(); (this.sel as Drawn).c = color; this.save(); }
  remove() {
    const id = this.zsel, s = this.sel;
    if (!id && !s) return;
    this.remember();
    if (id) { const m = this.edits(); if (m.col) delete m.col[id]; if (m.add.some((z) => z.id === id)) m.add = m.add.filter((z) => z.id !== id); else { delete m.mod[id]; if (m.lig) delete m.lig[id as LineRole]; m.sup.push(id); } this.zsel = null; }
    else { this.store.droites = this.store.droites.filter((d) => d !== s); this.store.alertes = this.store.alertes.filter((d) => d !== s); this.sel = null; }
    this.save();
  }
  setTool(t: Tool | null) { this.tool = this.tool === t ? null : t; this.pts = []; this.ink = []; this.mouse = null; this.measure = null; this.sel = null; this.zsel = null; this.draw(); this.emit(); }
  zoneOf(id: string | null): Zone | null { return this.reading.zones.find((z) => z.zone.id === id)?.zone ?? null; }

  /* ---- Words ---- */
  private moved(r: LogicalRange) { const s = scaleOf(this.rows), iso = (t: number) => new Date(t).toISOString().slice(0, 10); this.free = true; this.measurePerf(iso(s.time(r.from)), iso(s.time(r.to))); this.emit(); }
  private measurePerf(from: string, to: string) {
    const j = this.d.rows('j'), m = this.d.rows('m'), s = from.slice(0, 10) < j[0][0] && m.length ? m : j, a = s.find((r) => r[0] >= from.slice(0, 10)), z = j.filter((r) => r[0] <= to).pop() ?? m.filter((r) => r[0] <= to).pop();
    if (!a || !z || a[0] >= z[0]) return;
    const y = (Date.parse(z[0]) - Date.parse(a[0])) / DAY / 365.25, words = this.free ? (y < 0.6 ? `du ${day(a[0])} au ${day(z[0])}` : `de ${day(a[0], MY)} à ${day(z[0], MY)}`) : this.unit === 'm' ? `depuis ${a[0].slice(0, 4)}` : `sur ${y < 0.2 ? '1 mois' : y < 1.5 ? '1 an' : `${Math.round(y)} ans`}`;
    this.perf = { pct: (z[4] / a[4] - 1) * 100, words: `${words}${y >= 3 ? `, soit ${pc(((z[4] / a[4]) ** (1 / y) - 1) * 100)} par an` : ''}, hors dividendes` };
  }
  private say(t: Time | undefined) {
    this.legend = t === undefined ? [] : this.words(isoOf(t)); this.hearers.forEach((f) => f());
  }
  private words(iso: string): Said[] {
    const { rows, unit, d } = this, i = rows.findIndex((x) => x[0] === iso), r = rows[i], full: Intl.DateTimeFormatOptions = { month: 'long', year: 'numeric' };
    if (!r) { const v = this.later.get(msOf(iso)); return v ? [{ text: day(iso, unit === 'm' ? full : undefined) }, ...v.flatMap(([k, x]): Said[] => [{ text: k, tone: 'plain' }, { text: nf(x) }]), { text: 'si la tendance continue : ce n’est pas une prévision', tone: 'plain' }] : []; }
    const monday = () => new Date(msOf(iso) - ((new Date(iso).getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10);
    const when = unit === 'h' ? `${day(iso)}, ${iso.slice(11, 13)} h` : unit === 'j' ? day(iso, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : unit === 's' ? `Semaine du ${day(monday())}` : day(iso, full);
    const p = i ? (r[4] / rows[i - 1][4] - 1) * 100 : null, mood = this.moods[i];
    return [
      { text: when + (i === rows.length - 1 && this.long ? ' (en cours)' : '') }, { text: nf(r[4]) + d.eu }, ...(p === null ? [] : [{ text: pc(p, 2), tone: p >= 0 ? 'up' : 'down' } as Said]),
      ...(r[5] && this.set.show.volume ? [{ text: `Volume ${compact(r[5])}`, tone: 'plain' } as Said] : []), ...(this.rsiOn && mood !== null ? [{ text: `RSI ${Math.round(mood)}, ${rsiWord(mood)}`, tone: 'plain' } as Said] : []),
      ...(this.set.show.figures ? this.signs.filter((x) => x.i === i).map((x): Said => ({ text: PATTERNS[x.kind].name, tone: 'f' })) : []),
      ...(this.ordersAt.get(iso) ?? []).map((o): Said => ({ text: `${o.n > 0 ? 'Achat' : 'Vente'} de ${Math.abs(o.n).toLocaleString('fr-FR')} à ${nf(o.px)}${d.eu} le ${day(o.date)}`, tone: 'moi' })),
    ];
  }
}
