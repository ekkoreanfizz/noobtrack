import { FIG_COLORS } from '@/components/analysis/chartFigures';
import type { Level } from '@/chartPatterns';
import type { TitleData } from '@/titleChart/data';
import { day, MY, nf, np, pc, times, years } from '@/titleChart/text';
import type { LineItem, LineRole, Reading, Unit, ZoneItem } from '@/titleChart/types';
import { brokenSince, middle, onLine, pastOf, refusals } from '@/titleChart/zones';

/** A tile over the chart: what it names, its prices, how far it is, and why. `key`: what a click hides, null when nothing. */
export interface Tile { key: string | null; color: 's' | 'r' | 'both' | 'none'; /** Colour chosen by the user. */ ink?: string; name: string; value: string; gap: string; note: string; why: string; tip?: string; /** Lowest and highest price of a support. */ band?: { lo: number; hi: number }; /** Fall from this support to the next one, in %, when it is a big one. */ drop?: number }
const FROM = { v: 'vidéo', c: 'calcul', m: 'à toi' };
export const lineKey = (r: LineRole) => (r === 'tendance' ? 'bas' : 'haut');

/** The proofs of a zone, in the tile's tooltip. */
export function zoneProofs(d: TitleData, z: ZoneItem['zone']): string {
  const m = d.rows('m'), r = refusals(m, z), h = pastOf(m, z), low = r.filter((q) => !q.top), top = r.filter((q) => q.top), heavy = r.filter((q) => q.vol >= 1.5), worn = r.filter((q) => (q.top ? q.rsi >= 70 : q.rsi <= 40)), s = r.length > 1 ? 's' : '';
  const seen = [low.length && `rebond en ${years(low)}`, top.length && `repoussé en ${years(top)}`].filter(Boolean).join(' ; ');
  const oups = r.filter((x, i) => x.oups && !r.slice(i + 1).some((q) => q.oups && q.date.slice(0, 4) === x.date.slice(0, 4))).slice(-2);
  return [
    `${r.length > 1 ? 'Zone validée' : r.length ? 'Zone à confirmer' : 'Zone pas encore validée'} : ${r.length} rejet${s} net${s}${seen ? ` (${seen})` : ''}.`,
    h.crossed ? `Dernière traversée en clôture : ${h.crossed.date.slice(0, 4)}, vers le ${h.crossed.up ? 'haut' : 'bas'}. ${h.sinceCross ? `Retestée depuis : elle a tenu ${times(h.sinceCross)}.` : 'Pas encore retestée depuis.'}` : 'Pas encore traversée en clôture.',
    ...oups.map((x) => `Fausse cassure (« oups ») en ${x.date.slice(0, 4)} : une mèche ${nf(x.oups * 100, 1)}\u00a0% ${x.top ? 'au-dessus' : 'en dessous'}, mais la clôture est revenue. La zone reste valable.`),
    r.length ? `Volume : ${heavy.length ? `plus fort que d’habitude lors du rejet de ${years(heavy)}` : 'pas plus fort que d’habitude sur ces rejets'}.` : '',
    r.length ? `Élan (RSI) : ${worn.length ? `mouvement à bout de souffle en ${years(worn)}` : 'pas d’excès sur ces rejets'}.` : '',
    'Rejet net : le cours entre dans la zone, ressort en clôture du même côté, puis s’éloigne d’au moins 5\u00a0%. Un petit dépassement en mèche ou un demi-tour juste avant (2\u00a0%) compte aussi.',
    'Clique pour masquer ou afficher.',
  ].filter(Boolean).join('\n');
}

function zoneWhy({ zone: z, past: h, above }: ZoneItem): string {
  const y = h.crossed?.date.slice(0, 4), tip = z.pts[z.pts.length - 1];
  if (z.turns && above) return `Ancien soutien : ${z.turns.length} rebonds, cassé depuis : bloque à la remontée`;
  if (!h.ceilings && !h.floors) return h.crossed ? `Franchi vers le ${h.crossed.up ? 'haut' : 'bas'} en ${y}, pas encore retesté` : tip ? `Grand ${tip.top ? 'sommet' : 'creux'} de ${tip.date.slice(0, 4)}` : 'Niveau où le cours a changé de sens';
  if (above) return h.crossed && !h.crossed.up ? (h.floors ? `Plancher ${times(h.floors)}, cassé en ${y} : devenu plafond` : `Cassé en ${y} : bloque depuis`) : h.ceilings ? `Plafond : a repoussé le cours ${times(h.ceilings)}` : `Ancien plancher : a tenu ${times(h.floors)}`;
  if (h.crossed && !h.crossed.up) return `Cassé en ${y}, le cours vient de repasser dessus : à confirmer`;
  if (h.ceilings && h.crossed) return `Plafond ${times(h.ceilings)}, franchi en ${y}${h.sinceCross ? `, plancher ${times(h.sinceCross)} depuis` : ', pas encore retesté'}`;
  return h.floors ? `Plancher : le cours y a rebondi ${times(h.floors)}` : `Ancien plafond : a repoussé le cours ${times(h.ceilings)}`;
}

/** Tiles of the long-term reading: the resistances, then what lies under the price from the nearest to the farthest. */
export function longTiles(d: TitleData, r: Reading, changed: boolean): Tile[] {
  const now = d.last[4], t = Date.parse(d.last[0]), mixed = !!d.video || !!d.band || changed;
  const topOf = (x: ZoneItem | LineItem) => ('zone' in x ? x.zone.hi : onLine(x.line, t));
  /* The band of the lows inside a zone is not one more support: the zone already says these prices. */
  const floors = r.zones.filter((z) => !z.above), holds = (x: LineItem) => floors.find((f) => onLine(x.line, t) + x.line.thick / 2 >= f.zone.lo && onLine(x.line, t) - x.line.thick / 2 <= f.zone.hi);
  const lows = r.lines.filter((l) => l.role === 'tendance');
  const below = [...floors, ...lows.filter((l) => !holds(l))].sort((a, b) => topOf(b) - topOf(a));
  const rank = (x: ZoneItem | LineItem) => { const i = below.indexOf(x); return i ? `${i + 1}e soutien` : '1er soutien'; };
  const zone = (x: ZoneItem): Tile => {
    const z = x.zone, edge = x.above ? z.lo : z.hi, inside = now >= z.lo && now <= z.hi, g = (edge / now - 1) * 100, lost = z.src === 'v' && d.video ? brokenSince(d.rows('m'), { ...z, ...z.whole }, d.video.date) : null;
    return {
      key: z.id, color: x.above ? 'r' : 's', ...(x.above ? {} : { band: { lo: z.lo, hi: z.hi } }), name: x.above ? (inside ? 'Zone à franchir' : x.role === 'apres' ? 'Plafond suivant' : '1er plafond') : rank(x), value: `${np(z.lo)} – ${np(z.hi)}${d.eu}`,
      gap: inside ? 'dedans' : Math.abs(g) < 0.5 ? 'au contact' : pc(g), note: mixed ? FROM[z.src] : '',
      why: lost ? `Cassée depuis la vidéo : ${day(lost, { month: 'long' })} a clôturé dessous` : zoneWhy(x), tip: `${z.whole ? `Zone ${z.src === 'v' ? 'de Tino' : 'calculée'} : ${np(z.whole.lo)} – ${np(z.whole.hi)}${d.eu}, resserrée là où le cours s’est le plus retourné.\n` : ''}${zoneProofs(d, z)}`,
    };
  };
  const line = (x: LineItem): Tile => {
    const l = x.line, v = onLine(l, t), g = (v / now - 1) * 100, low = x.role === 'tendance', on = years(l.touches), base = { key: lineKey(x.role), color: low ? 's' : 'r' } as const;
    const note = mixed && !l.brokenAt ? FROM[l.moi ? 'm' : l.vid ? 'v' : 'c'] : '', gap = Math.abs(v - now) <= l.thick / 2 ? 'au contact' : pc(g), value = `${np(v)}${d.eu}`;
    if (low) {
      const what = l.channel ? 'Bas du canal' : 'Bande de tendance', older = l.vid && d.band && d.band.date !== d.video?.date ? ` · vidéo du ${day(d.band.date)}` : '';
      const home = holds(x);
      return { ...base, ...(home ? {} : { band: { lo: v - l.thick / 2, hi: v + l.thick / 2 } }), name: home ? `${what}, dans le ${rank(home)}` : rank(x), value, gap, note, why: l.moi ? `${what}, réglé par toi${on ? ` · contacts ${on}` : ''}` : `${what} ${l.perMonth > 0 ? 'haussière' : 'baissière'} · creux ${on}`.replace('canal haussière', 'canal haussier').replace('canal baissière', 'canal baissier') + older,
        tip: `Bande posée sous les grands creux : zone d’achat tant que les mois clôturent au-dessus.${l.channel ? '' : '\nPas de haut de canal : il faut deux refus séparés : le cours touche le haut, redescend dans la moitié basse, puis est rejeté une 2e fois au même endroit, 15 mois plus tard ou plus.'}\nClique pour masquer ou afficher.` };
    }
    if (l.brokenAt) return { ...base, name: 'Couvercle franchi', value: day(l.brokenAt, MY), gap: '', note, why: `Droite des sommets ${on} : elle ne bloque plus`, tip: 'Clique pour masquer ou afficher ce tracé.' };
    if (!l.channel) return { ...base, name: 'Droite des sommets', value, gap, note, why: l.moi ? 'Réglée par toi' : `Droite des grands sommets · ${on}`, tip: 'Clique pour masquer ou afficher ce tracé.' };
    return { ...base, name: v < now - l.thick / 2 ? 'Canal dépassé' : 'Haut du canal', value, gap, note, why: l.moi ? `Haut du canal, réglé par toi${on ? ` · contacts ${on}` : ''}` : `Parallèle au bas · sommet${l.touches.length > 1 ? 's' : ''} ${on}${l.touches.length > 1 ? '' : ' : à confirmer'}`,
      tip: 'Haut du canal : zone de vente. C’est la copie parallèle de la bande du bas, posée là où les grands sommets ont été rejetés.\nUn mois qui clôture nettement au-dessus : le canal est dépassé. Il peut alors servir de support au retour.\nClique pour masquer ou afficher.' };
  };
  const above = [...r.zones.filter((z) => z.above).map(zone), ...r.lines.filter((l) => l.role === 'couvercle').map(line)];
  const lowOf = (x: ZoneItem | LineItem) => ('zone' in x ? x.zone.lo : onLine(x.line, t) - x.line.thick / 2);
  const steps = below.map((x, i): Tile => {
    const fall = below[i + 1] ? Math.round((1 - topOf(below[i + 1]) / lowOf(x)) * 100) : 0, s = 'zone' in x ? zone(x) : line(x);
    return fall < 10 ? s : { ...s, drop: fall, tip: `S’il casse : ${fall}\u00a0% de recul avant le soutien suivant.\n${s.tip ?? ''}` };
  });
  /* The line of the lows goes right after the zone it runs in. */
  const all = [...above, ...below.flatMap((x, i) => [steps[i], ...lows.filter((l) => holds(l) === x).map(line)])];
  return all.length ? all : [{ key: null, color: 'none', name: 'Planchers et plafonds', value: 'Rien de net', gap: '', note: '', why: d.rows('m').length < 36 ? 'il faut au moins 3 ans de cours' : 'aucun grand sommet ni grand creux assez près du cours' }];
}

/** The nearest zones of the moment, and the trend line: days and hours. */
export function shortTiles(d: TitleData, u: Unit): Tile[] {
  const now = d.last[4], figs = d.view(u).figs, near = (id: string) => figs.find((f) => f.id === id)?.level;
  const zone = (k: 's' | 'r', z: Level | undefined): Tile => {
    const res = k === 'r', name = res ? 'Résistance la plus proche' : 'Support le plus proche';
    if (!z) return { key: null, color: k, name, value: res ? 'Aucune' : 'Aucun', gap: '', note: '', why: res ? 'aucune repérée au-dessus du cours' : 'aucun support repéré sous le cours' };
    const g = ((res ? z.lo : z.hi) / now - 1) * 100, inside = now >= z.lo && now <= z.hi, word = z.touches >= 4 ? 'Solide' : z.touches === 3 ? (res ? 'Moyenne' : 'Moyen') : 'Fragile';
    return { key: k, color: k, name, value: `${nf(z.lo)} – ${nf(z.hi)}${d.eu}`, gap: inside ? 'dedans' : Math.abs(g) < 0.5 ? 'au contact' : pc(g), note: inside || Math.abs(g) < 0.5 ? '' : 'depuis le cours', why: `${word} · ${z.touches} contacts depuis ${day(z.first, MY)}${z.flipped ? (res ? ' · ancien support' : ' · ancienne résistance') : ''}`,
      tip: res ? 'Zone au-dessus du cours où il a déjà été repoussé. Fragile : 2 contacts, moyenne : 3, solide : 4 ou plus. Clique pour la masquer.' : 'Zone sous le cours où il s’est déjà retourné. Ancienne résistance : elle bloquait le cours, il est passé au-dessus, et elle peut maintenant le retenir. Fragile : 2 contacts, moyen : 3, solide : 4 ou plus. Clique pour la masquer.' };
  };
  const l = figs.find((f) => f.line);
  return [zone('s', near('support')), zone('r', near('resistance')), l?.line
    ? { key: 'tend', color: l.color === FIG_COLORS.support ? 's' : 'r', name: 'Ligne de tendance', value: l.chip, gap: '', note: '', why: `aujourd’hui à ${nf(l.line.nowLevel)}${d.eu}`, tip: 'Droite qui relie les sommets ou les creux. Clique pour la masquer.' }
    : { key: null, color: 'none', name: 'Ligne de tendance', value: 'Aucun tracé net', gap: '', note: '', why: 'rien n’est dessiné plutôt qu’une droite forcée' }];
}

/** Without the big lines: the long-term channel of the period, when there is a clean one. */
export function channelTile(d: TitleData, u: Unit): Tile | null {
  const c = d.channel(u), now = d.last[4];
  if (!c) return null;
  const [ho, hi] = c.hiBand.map((l) => l[1]), [lo, li] = c.loBand.map((l) => l[1]);
  const where = now > ho ? 'au-dessus' : now < lo ? 'en dessous' : now >= hi ? 'dans la bande du haut' : now <= li ? 'dans la bande du bas' : now > middle({ lo: c.lo[1], hi: c.hi[1] }) ? 'moitié haute' : 'moitié basse';
  return { key: 'tend', color: 'both', name: `Canal long terme ${c.flat ? 'horizontal' : c.up ? 'haussier' : 'baissier'}`, value: `${np(c.lo[1])} – ${np(c.hi[1])}${d.eu}`, gap: '', note: '', why: `Le cours est ${where}`, tip: 'Deux droites parallèles, sur les grands sommets et les grands creux, avec une bande autour de chacune. Les excès (krach ou envolée qui n’a pas duré) ne comptent pas. Clique pour le masquer.' };
}
