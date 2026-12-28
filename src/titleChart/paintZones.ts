import type { IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesPrimitive, SeriesAttachedParameter, Time } from 'lightweight-charts';
import type { DrawnBand, TitleEngine } from '@/titleChart/engine';
import { DAY, msOf } from '@/titleChart/axis';
import { nf } from '@/titleChart/text';
import type { Slant, Touch } from '@/titleChart/types';
import { monthOf, onLine } from '@/titleChart/zones';

/** The long-term channel, when no big line is found: its two lines, their bands and the excesses left out. */
export interface ChannelShape { a: number; b: number; log: boolean; hi: [number, number]; lo: [number, number]; hiBand: [[number, number], [number, number]]; loBand: [[number, number], [number, number]]; excess: { t: number; v: number; up: boolean }[] }
type Point = [number, number];
type Pen = CanvasRenderingContext2D;

/** Draws on the chart's canvas, under (`bottom`) or over (`top`) the candles. */
export const layer = (z: 'bottom' | 'top', draw: (x: Pen, w: number, h: number) => void): IPrimitivePaneView => {
  const renderer: IPrimitivePaneRenderer = { draw: (t) => t.useMediaCoordinateSpace(({ context, mediaSize }) => draw(context, mediaSize.width, mediaSize.height)) };
  return { zOrder: () => z, renderer: () => renderer };
};
const trace = (x: Pen, q: Point[]) => { x.beginPath(); q.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); };

/** Zones, slanted bands and channel. Zones start at their first contact and run to the right edge. */
export class ZonePainter implements ISeriesPrimitive<Time> {
  private update: (() => void) | null = null;
  private views = [layer('bottom', (x, w) => this.fills(x, w)), layer('top', (x, w) => this.words(x, w))];
  constructor(private e: TitleEngine) {}
  attached(p: SeriesAttachedParameter<Time>) { this.update = p.requestUpdate; }
  detached() { this.update = null; }
  ask() { this.update?.(); }
  paneViews() { return this.views; }

  /** A slanted line as points on screen, from its first contact to the end (18 months after a break). */
  path(l: Slant, off: number): Point[] {
    const { axis, X, Y } = this.e, end = axis[axis.length - 1], a = Math.max(msOf(l.from.date), axis[0]), b = l.brokenAt ? Math.min(msOf(l.brokenAt) + 540 * DAY, end) : end, out: Point[] = [];
    for (let i = 0; i <= 30; i++) { const t = a + ((b - a) * i) / 30, v = onLine(l, t) + off; if (v > 0) out.push([X(t), Y(v)]); }
    return out;
  }
  /** Whether a point of the screen is on a band. */
  over(l: Slant, x: number, y: number): boolean {
    const at = (q: Point[]) => { for (let i = 1; i < q.length; i++) if (x >= q[i - 1][0] && x <= q[i][0]) return q[i - 1][1] + ((q[i][1] - q[i - 1][1]) * (x - q[i - 1][0])) / Math.max(q[i][0] - q[i - 1][0], 1e-6); return null; };
    const a = at(this.path(l, l.thick / 2)), b = at(this.path(l, -l.thick / 2));
    return a !== null && b !== null && y >= a - 3 && y <= b + 3;
  }
  left(first: string) { const t = msOf(first); return t <= this.e.axis[0] ? 0 : this.e.X(this.e.at(first)); }

  private sides(l: DrawnBand): [Point[], Point[]] { return [this.path(l, l.thick / 2), this.path(l, -l.thick / 2)]; }
  private between(x: Pen, u: Point[], v: Point[], color: string) { if (u.length < 2 || v.length < 2) return; trace(x, [...u, ...[...v].reverse()]); x.closePath(); x.fillStyle = color; x.fill(); }

  private fills(x: Pen, w: number) {
    const { c, bands, zones, channel, Y } = this.e, low = bands.find((l) => l.channel && l.color === 's'), top = low && bands.find((l) => l.channel && l.color === 'r');
    if (channel) for (const [band, k] of [[channel.hiBand, 'r'], [channel.loBand, 's']] as const) this.between(x, this.curve(band[0]), this.curve(band[1]), `rgba(${c.rgb[k]},.1)`);
    if (low && top) this.between(x, this.path(top, 0), this.path(low, 0), `rgba(${c.rgb.s},.035)`);
    for (const l of bands) {
      const [u, v] = this.sides(l);
      this.between(x, u, v, `rgba(${c.fill[l.color]},.4)`);
      x.strokeStyle = `rgba(${c.rgb[l.color]},.6)`; x.lineWidth = 1; for (const q of [u, v]) { trace(x, q); x.stroke(); }
    }
    for (const z of zones) { const x0 = this.left(z.first), a = Y(z.hi); x.fillStyle = `rgba(${c.fill[z.color]},.4)`; x.fillRect(x0, a, w - x0, Math.max(Y(z.lo) - a, 3)); }
    if (channel) for (const [l, k] of [[channel.hi, 'r'], [channel.lo, 's']] as const) { trace(x, this.curve(l)); x.strokeStyle = c[k]; x.lineWidth = 2; x.stroke(); }
    this.dashes(x, w);
  }
  /** What the app draws alone, beside the video: outlines in dashes, that the mouse cannot take. */
  private dashes(x: Pen, w: number) {
    const { ghosts, c, Y } = this.e;
    if (!ghosts) return;
    x.save(); x.strokeStyle = c.text; x.lineWidth = 1.5; x.setLineDash([6, 4]);
    for (const { zone: z } of ghosts.zones) { const x0 = this.left(z.first), a = Y(z.hi); x.strokeRect(x0, a, w - x0 + 9, Math.max(Y(z.lo) - a, 3)); }
    for (const { line } of ghosts.lines) { trace(x, this.path(line, 0)); x.stroke(); }
    x.restore();
  }
  private curve([v0, v1]: readonly [number, number]): Point[] {
    const { a, b, log } = this.e.channel!, out: Point[] = [];
    for (let i = 0; i <= 20; i++) { const k = i / 20; out.push([this.e.X(a + (b - a) * k), this.e.Y(log ? v0 * (v1 / v0) ** k : v0 + (v1 - v0) * k)]); }
    return out;
  }

  /** A contact read on the months, put on the candle that went there. */
  private spot(q: Touch): Point | null {
    const { unit, rows } = this.e;
    if (q.date < rows[0][0].slice(0, 7)) return null;
    if (unit === 'm') return [this.e.X(this.e.at(q.date)), this.e.Y(q.price)];
    const r = rows.filter((x) => x[0].slice(0, 7) === q.date.slice(0, 7)), far = (x: (typeof rows)[number]) => Math.min(Math.abs(x[2] - q.price), Math.abs(x[3] - q.price));
    return r.length ? [this.e.X(msOf(r.reduce((a, b) => (far(b) < far(a) ? b : a))[0])), this.e.Y(q.price)] : null;
  }

  /** Circles what the price already did: an oval on each contact, red arrow where it was pushed back, blue one where it bounced; in green, the supports it would meet next. */
  private marks(x: Pen, w: number) {
    const { c, bands, zones, now, today, X, Y, px } = this.e, u = px(1), oval = (cx: number, cy: number, rx: number, ry: number, rgb: string, edge: string) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, 7); x.fillStyle = `rgba(${rgb},.42)`; x.fill(); x.strokeStyle = edge; x.lineWidth = 1.5; x.stroke(); };
    const arrow = (cx: number, y: number, up: boolean) => {
      const k = up ? 1 : -1, h = px(13), a = px(5);
      x.beginPath(); x.moveTo(cx, y); x.lineTo(cx - a, y + k * a * 1.3); x.lineTo(cx - a * 0.4, y + k * a * 1.3); x.lineTo(cx - a * 0.4, y + k * h); x.lineTo(cx + a * 0.4, y + k * h); x.lineTo(cx + a * 0.4, y + k * a * 1.3); x.lineTo(cx + a, y + k * a * 1.3); x.closePath();
      x.strokeStyle = c.halo; x.lineWidth = 3; x.stroke(); x.fillStyle = up ? c.s : c.r; x.fill();
    };
    for (const l of bands) for (const q of l.touches) { const p = this.spot(q); if (p && p[0] > 0 && p[0] < w) oval(p[0], p[1], px(11), px(11), c.oval.on, `rgba(${c.oval.on},.9)`); }
    for (const z of zones) {
      const mid = (Y(z.hi) + Y(z.lo)) / 2, tall = Math.min(Math.max((Y(z.lo) - Y(z.hi)) / 2 + 5 * u, px(10)), px(60)), seen: NonNullable<typeof z.pts>[] = [];
      if (!(Math.abs(mid) < 1e6)) continue;
      /* The contacts of a same summit or a same low are circled together. */
      for (const q of [...(z.pts ?? [])].sort((a, b) => a.date.localeCompare(b.date))) { const g = seen[seen.length - 1]; if (g && monthOf(Date.parse(q.date)) - monthOf(Date.parse(g[g.length - 1].date)) <= 8) g.push(q); else seen.push([q]); }
      for (const g of seen) {
        const at = g.flatMap((q) => { const p = this.spot(q); return p ? [{ x: p[0], y: p[1], top: q.top }] : []; });
        if (!at.length) continue;
        const a = Math.min(...at.map((p) => p.x)), b = Math.max(...at.map((p) => p.x));
        if (b < 0 || a > w) continue;
        oval((a + b) / 2, mid, (b - a) / 2 + px(13), tall, c.oval.on, `rgba(${c.oval.on},.95)`);
        for (const top of [true, false]) { const same = at.filter((p) => p.top === top); if (!same.length) continue; const p = same.reduce((m, q) => ((top ? q.y < m.y : q.y > m.y) ? q : m)); arrow(p.x, top ? Math.max(Math.min(p.y, mid - tall), mid - tall - px(24)) - px(5) : Math.min(Math.max(p.y, mid + tall), mid + tall + px(24)) + px(5), !top); }
      }
      const x0 = X(today), room = w - x0;
      if (z.color === 's' && z.hi < now && room > px(130)) oval(x0 + room * 0.42, mid, Math.min(px(30), room * 0.16), tall, c.oval.next, c.r);
    }
  }

  private words(x: Pen, w: number) {
    if (this.e.long && this.e.set.show.marques) this.marks(x, w);
    const { c, bands, zones, channel, zsel, long, X, Y } = this.e, font = getComputedStyle(document.body).fontFamily, put = (s: string, px: number, py: number, color: string) => { x.strokeStyle = c.halo; x.lineWidth = 4; x.strokeText(s, px, py); x.fillStyle = color; x.fillText(s, px, py); };
    x.font = `600 ${this.e.px(12)}px ${font}`; x.lineJoin = 'round';
    for (const l of bands) for (const q of l.touches) { const p = this.spot(q); if (!p || p[0] < 0 || p[0] > w) continue; x.beginPath(); x.arc(p[0], p[1], 3.5, 0, 7); x.fillStyle = c.bg; x.fill(); x.strokeStyle = c[l.color]; x.lineWidth = 2; x.stroke(); }
    const written: number[] = [], line = this.e.px(15);
    for (const z of zones) {
      const digits = z.hi < 10 ? 2 : z.hi < 100 && z.hi - z.lo < 8 ? 1 : 0, s = `${nf(z.lo, digits)} – ${nf(z.hi, digits)}${this.e.d.eu}`;
      let y = (Y(z.hi) + Y(z.lo)) / 2 + 4;
      // Off screen, a very stretched scale gives heights so big that adding 1 changes nothing: the loop would never end.
      if (!(Math.abs(y) < 1e6)) continue;
      while (written.some((q) => Math.abs(q - y) < line)) y += 1;
      written.push(y); put(s, w - x.measureText(s).width - 10, y, c.txt[z.color]);
    }
    const band = long ? bands.find((l) => l.id === zsel) : undefined, zone = long && zsel ? zones.find((z) => z.id === zsel) : undefined;
    if (band) {
      x.strokeStyle = c[band.color]; x.lineWidth = 2; for (const q of this.sides(band)) { trace(x, q); x.stroke(); }
      if (!band.brokenAt) for (const t of this.ends(band)) { x.beginPath(); x.arc(X(t), Y(onLine(band, t)), 7, 0, 7); x.fillStyle = c.bg; x.fill(); x.stroke(); }
    }
    if (zone) {
      const x0 = Math.max(this.left(zone.first), -9), a = Y(zone.hi), b = Y(zone.lo), m = (Math.max(x0, 0) + w) / 2;
      x.strokeStyle = c[zone.color]; x.lineWidth = 1.5; x.strokeRect(x0, a, w - x0 + 9, b - a);
      for (const y of [a, b]) { x.fillStyle = c.bg; x.beginPath(); x.roundRect(m - 13, y - 4, 26, 8, 4); x.fill(); x.stroke(); }
    }
    if (!channel) return;
    for (const [l, s, dy, k] of [[channel.hi, 'Haut du canal', -15, 'r'], [channel.lo, 'Bas du canal', 24, 's']] as const) { const q = this.curve(l), p = q.find((v) => v[0] >= 60) ?? q[0]; put(s, p[0], p[1] + dy, c[k]); }
    x.font = `500 ${this.e.px(12)}px ${font}`; for (const e of channel.excess) { const px = X(e.t); if (px > 0 && px < w) put('Excès', px + 9, Y(e.v) + (e.up ? -8 : 13), c.text); }
  }
  /** The two round handles of a band: its start (or the first candle) and today. */
  ends(l: Slant): [number, number] { return [Math.max(msOf(l.from.date), this.e.axis[0]), this.e.today]; }
}
