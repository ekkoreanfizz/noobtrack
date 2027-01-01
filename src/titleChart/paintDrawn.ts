import type { ISeriesPrimitive, SeriesAttachedParameter, Time } from 'lightweight-charts';
import { msOf } from '@/titleChart/axis';
import type { TitleEngine } from '@/titleChart/engine';
import { gripsOf } from '@/titleChart/grips';
import { layer } from '@/titleChart/paintZones';
import { INK, penColor } from '@/titleChart/palette';
import { nf, pc, span } from '@/titleChart/text';
import { paints } from '@/titleChart/zoneInk';
import type { Anchor, Drawn, Figure } from '@/titleChart/types';

type Pen = CanvasRenderingContext2D;

/** What the user draws (lines, channels, the drawing in progress, the measure) and the chart figures, over the candles. */
export class DrawnPainter implements ISeriesPrimitive<Time> {
  private update: (() => void) | null = null;
  private views = [layer('top', (x, w, h) => this.draw(x, w, h))];
  private font = getComputedStyle(document.body).fontFamily;
  constructor(private e: TitleEngine) {}
  attached(p: SeriesAttachedParameter<Time>) { this.update = p.requestUpdate; }
  detached() { this.update = null; }
  ask() { this.update?.(); }
  paneViews() { return this.views; }

  private dot(x: Pen, a: number, b: number) { const { c } = this.e; x.fillStyle = c.bg; x.strokeStyle = c.moi; x.lineWidth = 2; x.beginPath(); x.arc(a, b, 4.5, 0, 7); x.fill(); x.stroke(); }
  private square(x: Pen, a: number, b: number) { const { c } = this.e; x.fillStyle = c.bg; x.strokeStyle = c.moi; x.lineWidth = 2; x.beginPath(); x.roundRect(a - 4.5, b - 4.5, 9, 9, 2); x.fill(); x.stroke(); }
  private across(x: Pen, y: number, w: number, color: string) { x.strokeStyle = color; x.lineWidth = 1; x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }

  /** A line carried to the right edge, with its parallel when it is a channel. */
  private stroke(x: Pen, d: Drawn, w: number, on: boolean) {
    const { X, Y, c } = this.e, a = d.a!, b = d.b!, x0 = X(a.t), y0 = Y(a.v), x1 = X(b.t), y1 = Y(b.v), end = Math.max(w, x1), slope = (y1 - y0) / (x1 - x0);
    const ray = (dy: number) => { x.strokeStyle = penColor(d.c, c); x.lineWidth = (d.w ?? 2) + (on ? 1 : 0); x.beginPath(); x.moveTo(x0, y0 + dy); x.lineTo(end, y0 + dy + slope * (end - x0)); x.stroke(); };
    ray(0);
    if (d.off) {
      const dy = Y(a.v + d.off) - y0; ray(dy);
      x.save(); x.globalAlpha = 0.07; x.fillStyle = penColor(d.c, c); x.beginPath(); x.moveTo(x0, y0); x.lineTo(end, y0 + slope * (end - x0)); x.lineTo(end, y0 + dy + slope * (end - x0)); x.lineTo(x0, y0 + dy); x.fill(); x.restore();
    }
    if (on) for (const g of gripsOf(this.e, d, w)) if (g.part === 'mid') this.square(x, g.x, g.y); else this.dot(x, g.x, g.y);
  }

  /** A stroke of the pen, as the hand drew it: only the corners are rounded, over 8 pixels. */
  private free(x: Pen, d: Drawn, on: boolean) {
    const { X, Y, c } = this.e, q = d.ink!.map((p) => [X(p.t), Y(p.v)]);
    x.save(); x.strokeStyle = penColor(d.c, c); x.lineWidth = (d.w ?? 2) + (on ? 1.5 : 0); x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(q[0][0], q[0][1]);
    for (let i = 1; i < q.length - 1; i++) {
      const [px, py] = q[i], near = ([ox, oy]: number[]) => { const l = Math.hypot(ox - px, oy - py) || 1, k = Math.min(0.5, 8 / l); return [px + (ox - px) * k, py + (oy - py) * k]; }, a = near(q[i - 1]), b = near(q[i + 1]);
      x.lineTo(a[0], a[1]); x.quadraticCurveTo(px, py, b[0], b[1]);
    }
    x.lineTo(q[q.length - 1][0], q[q.length - 1][1]); x.stroke(); x.restore();
  }

  private draw(x: Pen, w: number, h: number) {
    const e = this.e, { X, Y, c, tool, pts, mouse } = e, { show } = e.set;
    if (show.figures) this.shapes(x, w);
    if (show.traces) for (const d of e.store.droites) { if (d.ink) this.free(x, d, d === e.sel); else if (!d.h) this.stroke(x, d, w, d === e.sel); }
    if (e.ink.length > 1) this.free(x, { ink: e.ink, c: INK }, false);
    if ((tool === 'droite' || tool === 'canal') && pts[0]) {
      const b = pts[1] ?? mouse;
      if (b && b.t !== pts[0].t) { const [p, q] = pts[0].t < b.t ? [pts[0], b] : [b, pts[0]], d: Drawn = { a: p, b: q }; if (pts[1] && mouse) d.off = mouse.v - e.valueAt(d, e.posOf(mouse.t)); this.stroke(x, d, w, true); } else this.dot(x, X(pts[0].t), Y(pts[0].v));
    }
    if (mouse && (tool === 'alerte' || tool === 'horizontale')) this.across(x, Y(mouse.v), w, c.moi);
    if (mouse && tool === 'zone') {
      /* Already in the colour it will keep: red once the whole zone is above the price. */
      if (pts[0]) { const a = Y(pts[0].v), b = Y(mouse.v); x.fillStyle = paints(c, Math.min(pts[0].v, mouse.v) > e.now ? 'r' : 's').fill; x.fillRect(X(pts[0].t), Math.min(a, b), w, Math.abs(b - a)); } else this.across(x, Y(mouse.v), w, mouse.v > e.now ? c.r : c.s);
    }
    const m = e.measure ?? (tool === 'mesure' && pts[0] && mouse ? [pts[0], mouse] as [Anchor, Anchor] : null);
    if (m) this.ruler(x, m, w, h);
  }

  private ruler(x: Pen, [a, b]: [Anchor, Anchor], w: number, h: number) {
    const { X, Y, c, d } = this.e, k = this.e.px(100) / 100, x0 = X(a.t), y0 = Y(a.v), x1 = X(b.t), y1 = Y(b.v), up = b.v >= a.v, color = up ? c.up : c.down;
    x.save(); x.globalAlpha = 0.12; x.fillStyle = color; x.fillRect(x0, y0, x1 - x0, y1 - y0); x.restore();
    x.strokeStyle = color; x.lineWidth = 1.5; x.strokeRect(x0, y0, x1 - x0, y1 - y0); x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke();
    const l1 = `${pc((b.v / a.v - 1) * 100)}   ${up ? '+' : '−'}${nf(Math.abs(b.v - a.v))}${d.eu}`, l2 = `${nf(a.v)} → ${nf(b.v)}${d.eu} en ${span(b.t - a.t)}`, f1 = `600 ${14 * k}px ${this.font}`, f2 = `400 ${12 * k}px ${this.font}`;
    x.font = f1; const w1 = x.measureText(l1).width; x.font = f2; const bw = Math.max(w1, x.measureText(l2).width) + 22, bh = 44 * k;
    const bx = Math.min(Math.max((x0 + x1) / 2 - bw / 2, 6), w - bw - 6), by = Math.min(Math.max(up ? Math.min(y0, y1) - bh - 8 : Math.max(y0, y1) + 8, 34), h - bh - 6);
    x.fillStyle = color; x.beginPath(); x.roundRect(bx, by, bw, bh, 8); x.fill(); x.fillStyle = c.bg; x.font = f1; x.fillText(l1, bx + 11, by + 18 * k); x.font = f2; x.fillText(l2, bx + 11, by + 35 * k);
  }

  private shapes(x: Pen, w: number) {
    const { X, Y, c } = this.e, at = (iso: string) => X(msOf(iso)), taken: [number, number, number][] = [], high = this.e.px(16);
    x.font = `600 ${this.e.px(12)}px ${this.font}`; x.lineJoin = 'round';
    for (const f of this.e.figures) {
      if (f.id !== this.e.picked) continue;
      const g = drawingOf(f);
      if (!g) continue;
      x.strokeStyle = x.fillStyle = c.f; x.lineWidth = 2;
      if (g.box) { const a = at(g.box.x1), b = at(g.box.x2), t = Y(g.box.y2), u = Y(g.box.y1); x.globalAlpha = 0.12; x.fillRect(a, t, b - a, u - t); x.globalAlpha = 1; x.setLineDash([4, 3]); x.lineWidth = 1.5; x.strokeRect(a, t, b - a, u - t); x.setLineDash([]); }
      for (const q of g.segs ?? []) { x.lineWidth = 2.5; x.beginPath(); x.moveTo(at(q.x1), Y(q.y1)); x.lineTo(at(q.x2), Y(q.y2)); x.stroke(); }
      if (g.hline !== undefined) { x.setLineDash([7, 4]); x.lineWidth = 1.5; x.beginPath(); x.moveTo(g.dots?.[0] ? at(g.dots[0].date) : 0, Y(g.hline)); x.lineTo(w, Y(g.hline)); x.stroke(); x.setLineDash([]); }
      for (const q of g.dots ?? []) { x.beginPath(); x.arc(at(q.date), Y(q.close), 5, 0, 7); x.fill(); }
      const start: [string, number] | null = g.box ? [g.box.x1, g.box.y2] : g.dots?.[0] ? [g.dots[0].date, g.dots[0].close] : g.segs?.[0] ? [g.segs[0].x1, g.segs[0].y1] : null;
      if (!start) continue;
      const tw = x.measureText(f.chip).width, tx = Math.min(Math.max(at(start[0]), 8), w - tw - 8); let ty = Y(start[1]) - 11;
      if (!(Math.abs(ty) < 1e6)) continue;
      while (taken.some((q) => Math.abs(q[1] - ty) < high && tx < q[0] + q[2] && q[0] < tx + tw)) ty -= high;
      taken.push([tx, ty, tw]); x.strokeStyle = c.halo; x.lineWidth = 4; x.strokeText(f.chip, tx, ty); x.fillText(f.chip, tx, ty);
    }
  }
}

/** Only the shapes are drawn: averages, gaps and divergences are told in their card. */
export const drawingOf = (f: Figure) => (f.group !== 'figures' && f.group !== 'consolidation' ? undefined : f.double ? { hline: f.double.neck, dots: [f.double.p1, f.double.p2], box: undefined, segs: undefined } : f.draw);
