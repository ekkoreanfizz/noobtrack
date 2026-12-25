import type { Candle } from '@/priceStats';
import { channel, doubles, levels, maCross, otherZones, recordGap, type Channel, type Cross, type Double, type Level } from '@/chartPatterns';
import { trendLines, type TrendLine } from '@/chartTrends';
import { fr } from '@/format';
import { dayLabel } from '@/components/analysis/fmt';
import { buildShapeFigures } from '@/components/analysis/shapeFigures';
import { contacts, maSupports, openContacts, WEEK_WORTH } from '@/maSupports';

/** One figure of the chart: its chip, its card (what it means, what to watch, the rule) and its colour. */
/** `group`: what the « Afficher » menu shows or hides (zones, tendance, canal, figures, moyennes). */
export interface Seg { x1: string; y1: number; x2: string; y2: number }
/** Drawing of the other figures: `box` = a rectangle (dates and prices), `segs` = straight segments, `hline` = a level, `dots` = marked points. */
export interface Drawing { box?: { x1: string; x2: string; y1: number; y2: number }; boxes?: { x1: string; y1: number; y2: number }[]; segs?: Seg[]; hline?: number; dots?: { date: string; close: number }[] }
export interface Figure { id: string; group: 'zones' | 'tendance' | 'canal' | 'figures' | 'croisement' | 'consolidation' | 'signaux'; draw?: Drawing; chip: string; title: string; state: string; body: string; rule: string; color: string; level?: Level; channel?: Channel; double?: Double; cross?: Cross; line?: TrendLine; minor?: boolean; ma?: 'm200' | 'm100w' | 'm200w' | 'm50m' }

export const FIG_COLORS = { resistance: 'rgb(var(--fig-resistance))', support: 'rgb(var(--fig-support))', channel: 'rgb(var(--gain))', double: 'rgb(var(--accent-amber))', cross: 'rgb(var(--accent-violet))' };
const p2 = (x: number) => fr(x, 2);
const month = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' });

/**
 * Figures of the shown series (`pts`: daily up to 1 year, weekly or monthly beyond), and the 50/200 crossing
 * on the daily closes. Each card says what the figure usually means, the level to watch and the fixed rule.
 */
export function buildFigures(pts: Candle[], daily: Candle[] | null, unit: string, monthly?: Candle[]): Figure[] {
  const out: Figure[] = [];
  if (pts.length < 30) return out;
  const last = pts[pts.length - 1].close;
  for (const l of levels(pts)) {
    const res = l.kind === 'resistance';
    out.push({
      id: l.kind, group: 'zones', level: l, color: res ? FIG_COLORS.resistance : FIG_COLORS.support,
      chip: `Zone de ${res ? 'résistance' : 'support'} ${p2(l.lo)}–${p2(l.hi)}`,
      title: `Zone de ${res ? 'résistance' : 'support'} de ${p2(l.lo)} à ${p2(l.hi)}${unit}`,
      state: `touché${res ? 'e' : ''} ${l.touches} fois`,
      body: `${res ? 'Un niveau où le cours a calé et où les vendeurs ont pris la main' : 'Un niveau où le cours a rebondi et où les acheteurs sont revenus'} (${month(l.first)}${l.first !== l.last ? ` → ${month(l.last)}` : ''}). Le cours est à ${p2(last)}${unit}, ${fr(Math.abs(l.gapPct), 1)}\u00a0% ${res ? 'en dessous' : 'au-dessus'}.${Math.abs(l.gapPct) <= 3 ? ` Il en est proche : ${res ? 'le franchir serait un signe de force' : 'le casser serait un signe de faiblesse'}.` : ''}`,
      rule: `Sommets et creux de clôture regroupés à ±${pts.length > 300 ? 3 : 2}\u00a0%, au moins 2 contacts ; la zone va du plus bas au plus haut de ces contacts ; la plus proche ${res ? 'au-dessus' : 'en dessous'} du cours.`,
    });
  }
  const others = otherZones(pts);
  if (others.length) {
    out.push({
      id: 'zones', group: 'zones', minor: true, color: 'rgb(var(--ink-muted))',
      chip: `${others.length} autre${others.length > 1 ? 's' : ''} grande${others.length > 1 ? 's' : ''} zone${others.length > 1 ? 's' : ''}`,
      title: 'Autres grandes zones de la période', state: `${others.reduce((s, z) => s + z.touches, 0)} contacts`,
      body: `Des niveaux où le cours s’est souvent arrêté, plus loin du cours actuel : ${others.map((z) => `${p2(z.lo)}–${p2(z.hi)}${unit} (${z.touches} contacts)`).join(', ')}. Ce sont les « zones d’accumulation » où acheteurs et vendeurs se sont longtemps disputé le prix.`,
      rule: 'Au moins 3 contacts dans une même zone (±2 à 3 %), les plus touchées d’abord, 3 au plus.',
    });
    others.forEach((z, i) => out.push({ id: `zone${i}`, group: 'zones', minor: true, color: z.kind === 'support' ? FIG_COLORS.support : FIG_COLORS.resistance, chip: '', title: '', state: '', body: '', rule: '', level: z }));
  }
  for (const l of trendLines(pts)) {
    const sup = l.kind === 'support';
    out.push({
      id: `ligne-${l.kind}`, group: 'tendance', line: l, color: sup ? FIG_COLORS.support : FIG_COLORS.resistance,
      chip: `${sup ? 'Support montant' : 'Résistance descendante'}${l.broken ? ' (cassé' + (sup ? ')' : 'e)') : ''}`,
      title: `${sup ? 'Ligne de support montante' : 'Ligne de résistance descendante'} depuis ${month(l.from.date)}`,
      state: l.broken ? (sup ? 'cassé' : 'cassée') : `${l.touches} contact${l.touches > 1 ? 's' : ''}`,
      body: `${sup ? `Elle relie les grands creux (${month(l.from.date)} et ${month(l.to.date)}) : tant que le cours reste au-dessus, la tendance de fond tient` : `Elle relie les grands sommets (${month(l.from.date)} et ${month(l.to.date)}) : tant que le cours reste en dessous, les vendeurs gardent la main`}. Elle passe aujourd’hui vers ${p2(l.nowLevel)}${unit}${l.broken ? `, et le cours l’a ${sup ? 'cassée par le bas : signe de faiblesse' : 'franchie par le haut : signe de force'}` : ''}.`,
      rule: `Droite tracée depuis le ${sup ? 'plus bas' : 'plus haut'} de la période vers un ${sup ? 'creux' : 'sommet'} plus récent, sans qu’aucun autre ${sup ? 'creux ne passe dessous' : 'sommet ne passe dessus'} (pente de ${l.slopePct >= 0 ? '+' : '−'}${fr(Math.abs(l.slopePct), 0)}\u00a0% par an).`,
    });
  }
  for (const x of daily ? openContacts(daily) : []) {
    const past = contacts(daily!, x.n).filter((q) => q.end), ok = past.filter((q) => q.end === 'rebond').length, v = WEEK_WORTH[x.n], since = daily![Math.min((x.n + 10) * 5, daily!.length - 1)].date.slice(0, 4);
    out.push({
      id: `w${x.n}`, group: 'tendance', color: FIG_COLORS.support, ma: x.n === 100 ? 'm100w' : 'm200w', chip: `Contact avec sa M${x.n} en semaines`, title: `Contact avec sa M${x.n}`,
      state: x.ago ? `il y a ${x.ago} semaine${x.ago > 1 ? 's' : ''}` : 'cette semaine',
      body: `Le cours est redescendu sur sa moyenne ${x.n} semaines. Depuis, il a fait ${x.since >= 0 ? '+' : '−'}${fr(Math.abs(x.since), 1)}\u00a0%. ${past.length ? `Sur ce titre : ${ok} rebond${ok > 1 ? 's' : ''} sur ${past.length} contact${past.length > 1 ? 's' : ''} depuis ${since}.` : `Premier contact depuis ${since} sur ce titre.`} Sur 116 grandes actions en 20 ans : ${v[0]} rebonds sur 100, contre ${v[1]} en partant d’une semaine quelconque. Un petit plus, pas une garantie.`,
      rule: 'Contact = après 10 semaines au-dessus, la semaine clôture à moins de 3 % de la moyenne. Rebond = le cours gagne 10 % avant d’en perdre 10.',
    });
  }
  for (const a of daily ? maSupports(daily, monthly) : []) {
    const near = Math.abs(a.gapPct) <= 4 || a.touchNow;
    out.push({
      id: a.id, group: 'tendance', color: FIG_COLORS.support, ma: a.id === 'mm50m' ? 'm50m' : 'm200',
      chip: `Rebondit sur sa ${a.short} (${a.bounces} fois)`, title: `Support historique : sa ${a.label}`,
      state: a.touchNow ? (a.id === 'mm50m' ? 'touchée ce mois-ci' : 'touchée en ce moment') : near ? 'le cours en est proche' : `cours ${a.gapPct >= 0 ? '+' : '−'}${fr(Math.abs(a.gapPct), 1)}\u00a0%`,
      body: `Depuis ${month(a.first)}, le cours est revenu ${a.bounces} fois sur sa ${a.label} et en est reparti à la hausse (dernière fois : ${month(a.last)})${a.breaks ? `, et l’a cassée ${a.breaks} fois` : ''}. Elle passe aujourd’hui vers ${p2(a.avgNow)}${unit}, le cours est ${fr(Math.abs(a.gapPct), 1)}\u00a0% ${a.gapPct >= 0 ? 'au-dessus' : 'en dessous'}.${a.touchNow && a.id === 'mm50m' ? ' Le plus bas de ce mois est venu la toucher.' : ''}${near ? ' Il en est proche.' : ''}`,
      rule: a.id === 'mm50m' ? `Rebond = après au moins 6 mois au-dessus, le plus bas du mois vient à moins de 5 % de la moyenne (clôture au plus 10 % dessous), puis le cours repart d’au moins 20 % en 12 mois ; gardé dès 3 rebonds, au moins 3 fois plus que les cassures. Calculé sur ${monthly ? 'tout l’historique' : '10 ans de cours'}.` : 'Rebond = le cours arrive d’au-dessus à moins de 3 % de la moyenne puis repart d’au moins 8 % (6 % pour la 200 jours) sans clôturer plus de 3 % dessous ; gardé dès 3 rebonds (5 pour la 200 jours), au moins 3 fois plus que les cassures. Calculé sur 10 ans de cours.',
    });
  }
  for (const d of doubles(pts)) {
    const top = d.kind === 'top';
    const name = top ? 'Double sommet' : 'Double creux';
    out.push({
      id: d.kind, group: 'figures', double: d, color: FIG_COLORS.double,
      chip: `${name} ${d.confirmed ? 'confirmé' : 'en formation'}`, title: `${name} ${d.confirmed ? 'confirmé' : 'en formation'}`, state: d.confirmed ? 'confirmé' : 'à surveiller',
      body: d.confirmed
        ? `Le cours a ${top ? 'calé' : 'rebondi'} deux fois vers ${p2((d.p1.close + d.p2.close) / 2)}${unit} (${dayLabel(d.p1.date, true)} et ${dayLabel(d.p2.date, true)}) puis est passé ${top ? 'sous' : 'au-dessus de'} ${p2(d.neck)}${unit} : c’est souvent le signe ${top ? 'd’un essoufflement' : 'd’un retournement à la hausse'}.`
        : `Le cours a ${top ? 'calé' : 'rebondi'} deux fois vers ${p2((d.p1.close + d.p2.close) / 2)}${unit} (${dayLabel(d.p1.date, true)} et ${dayLabel(d.p2.date, true)}). S’il passe ${top ? 'sous' : 'au-dessus de'} ${p2(d.neck)}${unit} (le ${top ? 'creux' : 'sommet'} entre les deux), la figure est confirmée, souvent le signe ${top ? 'd’un essoufflement' : 'd’un retournement à la hausse'}. S’il ${top ? 'dépasse les deux sommets' : 'passe sous les deux creux'}, elle est annulée.`,
      rule: `Deux ${top ? 'sommets' : 'creux'} à moins de 3\u00a0% l’un de l’autre, avec un écart d’au moins 5\u00a0% entre eux.`,
    });
  }
  const c = channel(pts);
  if (c) {
    out.push({
      id: 'channel', group: 'canal', channel: c, color: FIG_COLORS.channel,
      chip: `Canal ${c.up ? 'haussier' : 'baissier'} ${c.slopePct >= 0 ? '+' : '−'}${fr(Math.abs(c.slopePct), 0)}\u00a0%/an`, title: `Canal ${c.up ? 'haussier' : 'baissier'} sur la période`,
      state: c.posPct >= 85 ? 'en haut du canal' : c.posPct <= 15 ? 'en bas du canal' : 'au milieu du canal',
      body: `Depuis ${month(c.from)}, le cours ${c.up ? 'monte' : 'baisse'} d’environ ${fr(Math.abs(c.slopePct), 0)}\u00a0% par an en restant entre deux lignes parallèles. Il est aujourd’hui ${c.posPct >= 85 ? 'près du bord haut (souvent un moment où il marque une pause)' : c.posPct <= 15 ? 'près du bord bas (là où il a rebondi jusqu’ici)' : 'au milieu'}.`,
      rule: `Droite de tendance calculée sur les clôtures (en % par an), gardée si le cours la suit bien (r² = ${fr(c.r2, 2)}, au moins 0,6) ; canal = plus grand écart au-dessus et en dessous.`,
    });
  }
  out.push(...buildShapeFigures(pts, daily, unit, levels(pts)));
  const x = daily ? maCross(daily) : null;
  if (x && x.sessionsAgo <= 60) {
    out.push({
      id: 'cross', group: 'croisement', cross: x, color: FIG_COLORS.cross,
      chip: `Moyenne 50 j ${x.kind === 'hausse' ? 'au-dessus' : 'sous'} la 200 j`, title: `Croisement des moyennes 50 et 200 jours (${dayLabel(x.date, true)})`,
      state: x.sessionsAgo <= 20 ? 'récent' : `il y a ${x.sessionsAgo} séances`,
      body: x.kind === 'hausse'
        ? 'La moyenne des 50 dernières séances vient de passer au-dessus de celle des 200 : la tendance récente redevient plus forte que la tendance de fond (on parle de « croix dorée »).'
        : 'La moyenne des 50 dernières séances vient de passer sous celle des 200 : la tendance récente faiblit face à la tendance de fond (on parle de « croix de la mort »).',
      rule: 'Moyennes des clôtures quotidiennes ; affiché pendant 60 séances après le croisement.',
    });
  }
  return out;
}

/** The record high of the longest series known, for its tile. */
export const record = (pts: Candle[]) => recordGap(pts);
