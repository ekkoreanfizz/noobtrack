import type { TitleData } from '@/titleChart/data';
import { ceilings } from '@/titleChart/ceilings';
import { fundZones } from '@/titleChart/fundZones';
import type { LineItem, Reading, Slant, Zone, ZoneEdits, ZoneItem } from '@/titleChart/types';
import type { VideoBand } from '@/titleChart/videoZones';
import { broken, channelTop, contacts, isAbove, lastHigh, lastLow, lastTops, middle, oldTops, onLine, pastOf, tall, tighten } from '@/titleChart/zones';

/*
 * What the long-term chart shows: the zones of the author's last video when he drew the title, else the computed ones,
 * the band under the lows with its parallel over the tops, then what the user changed by hand.
 */
export type Detail = 'Facile' | 'Complet';
const MAX = 5, NEAR = 3;
/** Beyond this fall between two supports, one is looked for in between. */
const HOLE = 0.3;
type Loose = (z: Zone) => boolean;

export const noEdits = (): ZoneEdits => ({ mod: {}, sup: [], add: [] });
export const edited = (e?: ZoneEdits) => !!e && Object.keys(e.mod).length + e.sup.length + e.add.length + Object.keys(e.lig ?? {}).length > 0;

const nowOf = (d: TitleData) => ({ now: d.last[4], t: Date.parse(d.last[0]) });

/** The zones before any change by hand. An ETF, a fund, gold and silver have their own reading (`fundZones`). « Facile »: the closest supports only, the far ones say nothing of today; « Complet »: these and all the others. `whole`: as they are read, all of them, at their full width. */
export function autoZones(d: TitleData, detail: Detail, whole = false): Zone[] {
  const l = holdingZones(d, detail, whole);
  return [...l, ...ceilings(d.rows('m'), d.rows('s'), d.last[4], l, detail === 'Complet')];
}

function holdingZones(d: TitleData, detail: Detail, whole: boolean): Zone[] {
  if (d.fund && !d.video) { const z = fundZones(d.rows('s'), d.rows('m'), d.last[4], detail === 'Facile' ? NEAR : MAX + 1, MAX + 1); if (z.some((x) => x.lo <= d.last[4])) return z; }
  if (whole) return foundZones(d, detail);
  const { now } = nowOf(d), m = d.rows('m'), fine = (l: Zone[]) => l.map((z) => tighten(m, z, now)), easy = foundZones(d, 'Facile');
  if (detail === 'Complet') return fine([...easy, ...foundZones(d, 'Complet').filter((z) => easy.every((h) => z.lo > h.hi || z.hi < h.lo))].slice(0, MAX + 1));
  const near = easy.filter((z) => z.lo <= now).sort((a, b) => b.hi - a.hi).slice(0, NEAR);
  return fine(easy.filter((z) => z.lo > now || near.includes(z)));
}

function foundZones(d: TitleData, detail: Detail): Zone[] {
  const m = d.rows('m'), { now, t } = nowOf(d), v = d.video, read = d.read();
  const five: Zone[] = d.five().map((z, i) => ({ ...z, id: `c${i}`, src: 'c' }));
  const free = (l: Zone[]): Loose => (z) => l.every((h) => z.lo > h.hi || z.hi < h.lo);
  const under = (l: Zone[]) => l.filter((z) => z.lo <= now).sort((a, b) => b.hi - a.hi);
  /* The band of the lows today: a computed zone it crosses adds nothing as a first support. */
  const low = d.band ? onLine({ from: { date: d.band.line[0], price: d.band.line[1] }, perMonth: d.band.line[2] }, t) : (() => { const l = read.find((x) => x.role === 'tendance')?.line; return l ? onLine(l, t) : 0; })();
  const ok: Loose = (z) => !broken(m, z) && !(low > z.lo * 0.98 && low < z.hi * 1.02);
  const his: Zone[] = v ? v.zones.map(([lo, hi], i) => ({ lo, hi, id: `v${i}`, src: 'v' })) : [];
  const nearest = (z: { lo: number; hi: number }) => [...five].sort((a, b) => Math.abs(middle(a) - middle(z)) - Math.abs(middle(b) - middle(z)))[0];
  const floors = d.floors().map((z, i): Zone => ({ ...z, id: `s${i}`, src: 'c' }));
  let l: Zone[] = detail === 'Complet' ? [...his, ...five.filter((z) => free(his)(z) && ok(z))].slice(0, MAX)
    : v ? his : [...floors, ...read.flatMap((x) => (x.zone ? [nearest(x.zone)] : [])).filter((z, i, a) => z && a.indexOf(z) === i && z.lo > now && free(floors)(z))].filter((z) => !broken(m, z));
  /* A first support far below his own is no help today: the closest one is shown too, in place of the lowest when there are already three. */
  const close = under(five).find((z) => free(l)(z) && ok(z) && (z.lo > low || low > now)), first = under(l)[0];
  if ((v || detail === 'Complet') && close && (!first || (first.hi < now * 0.88 && close.hi > first.hi))) {
    const lowest = under(l).pop();
    l = [...(l.length > 2 && detail !== 'Complet' ? l.filter((z) => z.src === 'v' || z !== lowest) : l), close];
  }
  for (const z of [lastLow(d.calm(), now), lastTops(m, now)]) if (z && free(l)(z)) l = [...l, z];
  /* Nothing, or a single ceiling, above the price: the last big top is the next thing it will meet. */
  const high = lastHigh(m, now);
  if (high && free(l)(high) && l.filter((z) => z.lo > now).length < 2) {
    /* Where the top of the channel passes today, it already says it. */
    const { lid } = slants(d), top = lid ? onLine(lid, t) : 0;
    if (!(top > high.lo * 0.98 && top < high.hi * 1.02)) l = [...l, high];
  }
  /* A big fall from a support to the next one leaves the reader with nothing to hold on to: an old top first, then a computed zone, goes in the hole. */
  const spare = [...oldTops(m, now).filter((z) => !broken(m, z)), ...five.filter(ok)];
  for (let k = 0; detail === 'Facile' && l.length < MAX && k < MAX; k++) {
    const stairs = under(l), hole = stairs.map((z, i) => ({ from: i ? stairs[i - 1].lo : now, to: z.hi })).filter((x) => x.to < x.from * (1 - HOLE)).sort((a, b) => b.to - a.to);
    const fill = hole.flatMap((x) => spare.filter((z) => z.hi < x.from && z.lo > x.to && free(l)(z)).slice(0, 1))[0];
    if (!fill) break;
    l = [...l, fill];
  }
  /* Never more than five: the lowest computed supports go first. */
  while (l.length > MAX) { const out = under(l).filter((z) => z.src === 'c' && z.id !== 'b0').pop(); if (!out) break; l = l.filter((z) => z !== out); }
  return l;
}

/** The zones shown: the ones above, moved, removed or completed by hand. */
export function shownZones(d: TitleData, detail: Detail, e: ZoneEdits = noEdits(), whole = false): Zone[] {
  const a = autoZones(d, detail, whole), away = Object.keys(e.mod).filter((id) => !a.some((z) => z.id === id));
  return [...a.map((z): Zone => (e.mod[z.id] ? { ...z, ...e.mod[z.id], src: 'm' } : z)), ...away.map((id): Zone => ({ ...e.mod[id], id, src: 'm' })), ...e.add.map((z): Zone => ({ ...z, src: 'm' }))].filter((z) => !e.sup.includes(z.id));
}

/** The lines read in the video, with the wicks of their contacts. */
function videoLines(d: TitleData, v: VideoBand): LineItem[] {
  const m = d.rows('m'), thick = tall(m) * 0.03, [date, price, perMonth, held] = v.line;
  const line = (kind: Slant['kind'], from: number, months: string[]): Slant => ({
    kind, from: { date, price: from }, perMonth, thick, brokenAt: null, vid: true, channel: v.up ? { up: v.up[0] } : null,
    touches: months.flatMap((q) => m.filter((x) => x[0].startsWith(q)).map((x) => ({ date: x[0], price: kind === 'support' ? x[3] : x[2] }))),
  });
  return [{ role: 'tendance', line: line('support', price, held) }, ...(v.up ? [{ role: 'couvercle' as const, line: line('resistance', price + v.up[0], v.up[1]) }] : [])];
}

/** The slanted bands: under the lows, and over the tops where they were truly refused. */
function slants(d: TitleData): { lines: LineItem[]; lid: Slant | null } {
  const { now, t } = nowOf(d), his = d.band ? videoLines(d, d.band) : [];
  const read: LineItem[] = his.length ? his : d.read().flatMap((x) => (x.line ? [{ role: x.role, line: { ...x.line, channel: x.line.channel ?? null } }] : []));
  const base = read.find((x) => x.role === 'tendance')?.line, others = read.filter((x) => x.role !== 'couvercle');
  const top = base && base.perMonth > 0 && !(his.length && d.band?.up) ? channelTop(d.rows('m'), base) : null;
  let lines = read;
  if (base && top) {
    /* A lid left far below says nothing of today: it is not drawn. */
    if (onLine(base, t) + top.up < now * 0.85) lines = others.map((x) => ({ ...x, line: { ...x.line, channel: null } }));
    else {
      const d0 = top.touches[0].date, from = d0 < base.from.date && onLine(base, Date.parse(d0)) > 0 ? d0 : base.from.date, channel = { up: top.up };
      lines = [...others.map((x) => (x.role === 'tendance' ? { ...x, line: { ...x.line, channel } } : x)),
        { role: 'couvercle', line: { kind: 'resistance', from: { date: from, price: onLine(base, Date.parse(from)) + top.up }, perMonth: base.perMonth, thick: top.thick, touches: top.touches, brokenAt: null, channel } }];
    }
  }
  return { lines, lid: lines.find((x) => x.role === 'couvercle' && !x.line.brokenAt)?.line ?? null };
}

/** The whole reading, supports from the nearest to the farthest, then the resistances. `lid`: the top of the channel before any change by hand. */
export function readTitle(d: TitleData, detail: Detail, e: ZoneEdits = noEdits(), whole = false): Reading {
  const m = d.rows('m');
  if (m.length < 12) return { zones: [], lines: [], lid: null };
  const { now } = nowOf(d), { lines, lid } = slants(d);
  const all = shownZones(d, detail, e, whole).map((z): Omit<ZoneItem, 'role'> => {
    const past = pastOf(m, z), above = isAbove(z, now, past.fromBelow), pts = z.turns?.map((q) => ({ ...q, top: false })) ?? contacts(above ? m : d.calm(), z),
      /* Drawn from its first contact, or from the months that shaped it when the price went through before: LVMH stayed there in 2019. */
      first = [pts[0]?.date, past.crossed?.from].filter((x) => x !== undefined).sort()[0] ?? m.slice(-300).find((x) => x[2] >= z.lo && x[3] <= z.hi)?.[0] ?? m[Math.max(0, m.length - 60)][0];
    return { past, above, zone: { ...z, pts, first } };
  });
  const floors = all.filter((x) => !x.above).sort((a, b) => b.zone.hi - a.zone.hi).map((x, i): ZoneItem => ({ ...x, role: i ? 'secours' : 'arrivee' }));
  const lids = all.filter((x) => x.above).sort((a, b) => a.zone.lo - b.zone.lo).map((x, i): ZoneItem => ({ ...x, role: i ? 'apres' : 'obstacle' }));
  const kept = lines.filter((x) => !e.sup.includes(x.role)).map((x): LineItem => {
    const h = e.lig?.[x.role];
    if (!h) return x;
    const l: Slant = { ...x.line, from: { ...x.line.from, price: h.p }, perMonth: h.m, thick: h.e ?? x.line.thick, vid: false, moi: true };
    l.touches = l.touches.filter((q) => Math.abs(q.price - onLine(l, Date.parse(q.date))) <= Math.max(l.thick, x.line.thick));
    return { ...x, line: l };
  });
  return { zones: [...floors, ...lids], lines: kept, lid };
}
