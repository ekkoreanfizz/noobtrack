import { msOf } from '@/titleChart/axis';
import type { TitleEngine } from '@/titleChart/engine';
import { gripsOf, widened } from '@/titleChart/grips';
import { ZonePainter } from '@/titleChart/paintZones';
import { INK } from '@/titleChart/palette';
import type { Alert, Anchor, Drawn, LineRole, Slant } from '@/titleChart/types';
import { monthOf, onLine } from '@/titleChart/zones';

type Grab =
  | { kind: 'band'; l: Slant & { id: LineRole }; part: 'a' | 'b' | 'mid'; y: number; t: [number, number]; v: [number, number] }
  | { kind: 'zone'; id: string; lo: number; hi: number; part: 'hi' | 'lo' | 'mid'; y: number }
  | { kind: 'level'; d: Drawn | Alert } | { kind: 'point'; d: Drawn; part: 'a' | 'b'; far: boolean } | { kind: 'width'; d: Drawn; far: boolean; y: number; old: Drawn } | { kind: 'line'; d: Drawn; x: number; y: number; old: { a: Anchor; b: Anchor } } | { kind: 'ink'; d: Drawn; x: number; y: number; old: Anchor[] };

type Dot = [number, number];
/** From a point to a piece of line, in pixels. */
const toLine = (x: number, y: number, x0: number, y0: number, x1: number, y1: number) => { const w = x1 - x0, h = y1 - y0, k = Math.min(Math.max(((x - x0) * w + (y - y0) * h) / (w * w + h * h || 1), 0), 1); return Math.hypot(x - x0 - k * w, y - y0 - k * h); };
/** Leaves out the points closer than a pixel to the line of their neighbours: a stroke keeps a few dozen points. */
export function thin(l: Dot[]): Dot[] {
  if (l.length < 3) return l;
  const a = l[0], b = l[l.length - 1]; let far = 0, k = 0;
  for (let i = 1; i < l.length - 1; i++) { const v = toLine(...l[i], ...a, ...b); if (v > far) { far = v; k = i; } }
  return far < 1 ? [a, b] : [...thin(l.slice(0, k + 1)).slice(0, -1), ...thin(l.slice(k))];
}

/**
 * The mouse on the chart: drawing with the tool in hand, choosing and moving a drawing, a zone or a band. Only the
 * chosen zone or band can be moved: dragging anywhere else still moves the chart. `ui` places the « + » and the menu.
 */
export function listen(e: TitleEngine, ui: { plus: (y: number | null) => void; menu: (at: { x: number; y: number } | null) => void; cursor: (c: 'outil' | 'prise' | 'bord' | '') => void }): () => void {
  const { box, chart } = e, painter = new ZonePainter(e), stop = new AbortController(), o = { signal: stop.signal }, early = { ...o, capture: true };
  let drag: Grab | null = null, before = '', moved = false, down = [0, 0];
  /* The box itself is not zoomed: screen pixels are its own. */
  const xy = (m: MouseEvent): [number, number] => { const b = box.getBoundingClientRect(); return [m.clientX - b.left, m.clientY - b.top]; };
  const width = () => chart.timeScale().width(), inside = (x: number, y: number) => x >= 0 && y >= 0 && x <= width() && y <= chart.paneSize(0).height;
  const priceAt = (y: number) => Math.max((e.price.coordinateToPrice(y) as number | null) ?? 0.01, 0.01), cents = (v: number) => Math.round(v * 100) / 100;

  const spot = (x: number) => chart.timeScale().coordinateToLogical(x) ?? 0;
  /** The point under the mouse; it sticks to a candle's open, high, low or close when close to it. */
  const point = (x: number, y: number): Anchor | null => {
    const ts = chart.timeScale(), l = ts.coordinateToLogical(x);
    if (l === null) return null;
    const i = Math.min(Math.max(Math.round(l), 0), e.axis.length - 1), c = e.rows[i];
    let v = priceAt(y);
    if (c && e.magnet && e.tool !== 'alerte') { const near = [c[1], c[2], c[3], c[4]].map((w) => [Math.abs(e.Y(w) - y), w]).sort((a, b) => a[0] - b[0])[0]; if (near[0] < 9) v = near[1]; }
    return { t: e.axis[i], v };
  };
  const hit = (x: number, y: number): Drawn | Alert | null => (!e.set.show.traces ? null : [...e.store.alertes, ...e.store.droites].find((d) => {
    if (d.v !== undefined) return Math.abs(e.Y(d.v) - y) < 6;
    const { a, b, off, ink } = d as Drawn;
    if (ink) return ink.some((p, i) => i > 0 && toLine(x, y, e.X(ink[i - 1].t), e.Y(ink[i - 1].v), e.X(p.t), e.Y(p.v)) < 7);
    const x0 = e.X(a!.t), y0 = e.Y(a!.v), l = y0 + ((e.Y(b!.v) - y0) * (x - x0)) / (e.X(b!.t) - x0), dy = off ? e.Y(a!.v + off) - y0 : 0;
    return x >= x0 - 6 && (Math.abs(l - y) < 7 || (!!off && Math.abs(l + dy - y) < 7));
  }) ?? null);
  const hitZone = (x: number, y: number): string | null => (!e.long ? null : e.bands.find((l) => painter.over(l, x, y))?.id ?? e.zones.find((z) => z.id && y >= e.Y(z.hi) - 3 && y <= e.Y(z.lo) + 3 && x >= painter.left(z.first) - 3)?.id ?? null);

  const grab = (x: number, y: number): Grab | null => {
    if (e.tool || !inside(x, y)) return null;
    const l = e.long && e.zsel ? e.bands.find((b) => b.id === e.zsel) : undefined, z = e.long && e.zsel ? e.zones.find((q) => q.id === e.zsel) : undefined;
    if (l) {
      const t = painter.ends(l), k = l.brokenAt ? -1 : t.findIndex((s) => Math.hypot(e.X(s) - x, e.Y(onLine(l, s)) - y) < 11);
      if (k >= 0 || painter.over(l, x, y)) return { kind: 'band', l, part: k === 0 ? 'a' : k === 1 ? 'b' : 'mid', y, t, v: [onLine(l, t[0]), onLine(l, t[1])] };
    }
    /* A thin zone (small zoom) keeps a third of its height in the middle, to be moved and not only stretched. */
    if (z?.id && x >= painter.left(z.first) - 3) { const a = e.Y(z.hi), b = e.Y(z.lo), r = Math.min(7, (b - a) / 3), part = y > a - 7 && y < a + r ? 'hi' : y > b - r && y < b + 7 ? 'lo' : y > a && y < b ? 'mid' : null; if (part) return { kind: 'zone', id: z.id, lo: z.lo, hi: z.hi, part, y }; }
    if (!e.set.show.traces) return null;
    /* The chosen one first; the squares only exist once it is chosen, else a pull on its middle moves the channel. */
    for (const d of [...e.store.droites].sort((p, q) => +(q === e.sel) - +(p === e.sel))) {
      const g = d.h || d.ink ? undefined : gripsOf(e, d, width()).find((q) => (q.part !== 'mid' || d === e.sel) && Math.hypot(q.x - x, q.y - y) < 10);
      if (g) return g.part === 'mid' ? { kind: 'width', d, far: g.far, y, old: { ...d } } : { kind: 'point', d, part: g.part, far: g.far };
    }
    const d = hit(x, y);
    if (d && 'ink' in d && d.ink) return { kind: 'ink', d, x, y, old: d.ink };
    return !d ? null : d.v !== undefined ? { kind: 'level', d } : { kind: 'line', d: d as Drawn, x, y, old: { a: { ...(d as Drawn).a! }, b: { ...(d as Drawn).b! } } };
  };

  const move = (g: Grab, x: number, y: number) => {
    moved = true;
    if (g.kind === 'band') {
      const dv = priceAt(y) - priceAt(g.y), v0 = g.v[0] + (g.part === 'b' ? 0 : dv), v1 = g.v[1] + (g.part === 'a' ? 0 : dv), m = (v1 - v0) / (monthOf(g.t[1]) - monthOf(g.t[0]));
      if (v0 > 0 && v1 > 0) e.setBand(g.l.id, v0 - m * (monthOf(g.t[0]) - monthOf(msOf(g.l.from.date))), m);
    } else if (g.kind === 'zone') {
      const v = priceAt(y), dv = v - priceAt(g.y);
      if (g.part === 'hi') e.setZone(g.id, g.lo, Math.max(v, g.lo * 1.004)); else if (g.part === 'lo') e.setZone(g.id, Math.min(v, g.hi * 0.996), g.hi); else if (g.lo + dv > 0) e.setZone(g.id, g.lo + dv, g.hi + dv);
    } else if (g.kind === 'level') { g.d.v = cents(priceAt(y)); if ('up' in g.d) Object.assign(g.d, e.alert(g.d.v)); }
    else if (g.kind === 'point') { const p = point(x, y), other = g.d[g.part === 'a' ? 'b' : 'a']!; if (p && (g.part === 'a' ? p.t < other.t : p.t > other.t)) g.d[g.part] = { t: p.t, v: p.v - (g.far ? g.d.off! : 0) }; }
    else if (g.kind === 'width') { const v = priceAt(y), w = widened(g.old, g.far, v - priceAt(g.y), Math.abs(priceAt(y - 4) - v)); if (w) Object.assign(g.d, w); }
    else if (g.kind === 'ink') { const di = spot(x) - spot(g.x), dv = priceAt(y) - priceAt(g.y); g.d.ink = g.old.map((p) => ({ t: e.timeAt(e.posOf(p.t) + di), v: p.v + dv })); }
    else {
      const ts = chart.timeScale(), di = Math.round((ts.coordinateToLogical(x) ?? 0) - (ts.coordinateToLogical(g.x) ?? 0)), dv = priceAt(y) - priceAt(g.y), t = (p: Anchor) => e.axis[Math.round(e.posOf(p.t)) + di], a = t(g.old.a), b = t(g.old.b);
      if (a !== undefined && b !== undefined) { g.d.a = { t: a, v: g.old.a.v + dv }; g.d.b = { t: b, v: g.old.b.v + dv }; }
    }
    e.draw(); e.emit();
  };

  /* The pen: held down, it follows the hand; the points a straight line already says are left out. */
  let pen: [number, number][] | null = null;
  const write = (x: number, y: number) => {
    const l = pen!, q = l[l.length - 1], at: [number, number] = [Math.min(Math.max(x, 0), width()), Math.min(Math.max(y, 0), chart.paneSize(0).height)];
    if (q && Math.hypot(at[0] - q[0], at[1] - q[1]) < 3) return;
    l.push(at); e.ink.push(anchor(at)); e.redraw();
  };
  const anchor = ([x, y]: [number, number]): Anchor => ({ t: Math.round(e.timeAt(spot(x))), v: cents(priceAt(y)) });
  const lift = () => { const l = thin(pen!); pen = null; e.ink = []; chart.applyOptions({ handleScroll: true }); if (l.length > 1) { e.add({ ink: l.map(anchor), c: INK }); e.sel = null; e.draw(); e.emit(); } else e.redraw(); };

  const place = (p: Anchor) => {
    const { tool, pts } = e, v = cents(p.v), last = () => { e.tool = null; e.pts = []; e.mouse = null; };
    if (tool === 'alerte') { last(); return e.add(e.alert(v)); }
    if (tool === 'horizontale') { last(); return e.add({ h: true, v }); }
    if (pts.length === 1 && p.t === pts[0].t && (tool === 'droite' || tool === 'canal')) return;
    if (tool === 'zone' && pts.length === 1) { const [a, b] = [pts[0].v, p.v].sort((m, n) => m - n); if (b / a < 1.003) return; last(); return e.addZone(a, b); }
    pts.push(p);
    if (tool === 'mesure' && pts.length === 2) { const q: [Anchor, Anchor] = [pts[0], pts[1]]; last(); e.measure = q; }
    else if ((tool === 'droite' && pts.length === 2) || (tool === 'canal' && pts.length === 3)) {
      const [a, b] = pts[0].t < pts[1].t ? [pts[0], pts[1]] : [pts[1], pts[0]], d: Drawn = { a, b }; if (pts[2]) d.off = pts[2].v - e.valueAt(d, e.posOf(pts[2].t));
      last(); return e.add(d);
    }
    e.redraw(); e.emit();
  };

  box.addEventListener('pointerdown', (m) => {
    down = [m.clientX, m.clientY];
    if (e.tool === 'stylo') { const at = xy(m); if (m.button || !inside(...at)) return; pen = []; e.ink = []; ui.plus(null); chart.applyOptions({ handleScroll: false }); return write(...at); }
    const g = m.button || m.shiftKey ? null : grab(...xy(m));
    if (!g) return;
    drag = g; before = JSON.stringify(e.store); moved = false; ui.plus(null); chart.applyOptions({ handleScroll: false });
    if (g.kind !== 'band' && g.kind !== 'zone') { e.sel = g.d; e.zsel = null; e.draw(); e.emit(); }
  }, early);
  window.addEventListener('pointermove', (m) => {
    const [x, y] = xy(m);
    if (pen) return e.tool === 'stylo' ? write(x, y) : void (pen = null);
    if (drag) return move(drag, x, y);
    if (!box.contains(m.target as Node)) return;
    const g = grab(x, y); ui.cursor(e.tool ? 'outil' : !g ? '' : (g.kind === 'zone' && g.part !== 'mid') || g.kind === 'width' ? 'bord' : 'prise');
    if (e.tool) { e.mouse = inside(x, y) ? point(x, y) : null; e.redraw(); } else ui.plus(inside(x, y) ? y : null);
  }, o);
  window.addEventListener('pointerup', () => { if (pen) return lift(); if (!drag) return; drag = null; chart.applyOptions({ handleScroll: true }); if (moved) { e.remember(before); e.save(); } }, o);
  /* Our own clicks: the library drops the second of two quick ones (a double click). */
  box.addEventListener('click', (m) => {
    const [x, y] = xy(m);
    if (m.button || Math.hypot(m.clientX - down[0], m.clientY - down[1]) > 4 || !inside(x, y)) return;
    if (!e.tool && m.shiftKey) e.setTool('mesure');
    if (e.tool === 'stylo') return;
    if (e.tool) { const p = point(x, y); if (p) place(p); return; }
    if (e.measure) { e.measure = null; return e.redraw(); }
    const h = hit(x, y), z = h ? null : hitZone(x, y);
    if (h !== e.sel || z !== e.zsel) { e.sel = h; e.zsel = z; e.draw(); e.emit(); }
  }, early);
  box.addEventListener('contextmenu', (m) => { m.preventDefault(); if (e.tool) return e.setTool(null); const [x, y] = xy(m); if (inside(x, y)) ui.menu({ x, y }); }, o);
  /* Before the window that holds the chart hears it: Escape first drops the tool or the choice. */
  window.addEventListener('keydown', (k) => {
    if ((k.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable]')) return;
    if (k.key === 'Escape' && (e.tool || e.measure || e.sel || e.zsel)) { k.stopPropagation(); k.preventDefault(); e.setTool(null); }
    else if ((k.key === 'Delete' || k.key === 'Backspace') && (e.sel || e.zsel)) { k.preventDefault(); e.remove(); }
    else if ((k.ctrlKey || k.metaKey) && k.key.toLowerCase() === 'z' && e.past.length) { k.preventDefault(); k.stopPropagation(); e.undo(); }
  }, early);
  return () => stop.abort();
}
