import type { Candle } from '@/priceStats';
import { channel, doubles, levels, maCross, recordGap, type Channel, type Cross, type Double, type Level } from '@/chartPatterns';
import { fr } from '@/format';
import { dayLabel } from '@/components/analysis/fmt';

/** One figure of the chart: its chip, its card (what it means, what to watch, the rule) and its colour. */
export interface Figure { id: string; chip: string; title: string; state: string; body: string; rule: string; color: string; level?: Level; channel?: Channel; double?: Double; cross?: Cross }

export const FIG_COLORS = { resistance: 'rgb(var(--accent-red))', support: 'rgb(var(--accent-blue))', channel: 'rgb(var(--gain))', double: 'rgb(var(--accent-amber))', cross: 'rgb(var(--accent-violet))' };
const p2 = (x: number) => fr(x, 2);
const month = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' });

/**
 * Figures of the shown series (`pts`: daily up to 1 year, weekly or monthly beyond), and the 50/200 crossing
 * on the daily closes. Each card says what the figure usually means, the level to watch and the fixed rule.
 */
export function buildFigures(pts: Candle[], daily: Candle[] | null, unit: string): Figure[] {
  const out: Figure[] = [];
  if (pts.length < 30) return out;
  const last = pts[pts.length - 1].close;
  for (const l of levels(pts)) {
    const res = l.kind === 'resistance';
    out.push({
      id: l.kind, level: l, color: res ? FIG_COLORS.resistance : FIG_COLORS.support,
      chip: `${res ? 'Résistance' : 'Support'} ${p2(l.price)}`,
      title: `${res ? 'Résistance' : 'Support'} à ${p2(l.price)}${unit}`,
      state: `touché${res ? 'e' : ''} ${l.touches} fois`,
      body: `${res ? 'Un niveau où le cours a calé et où les vendeurs ont pris la main' : 'Un niveau où le cours a rebondi et où les acheteurs sont revenus'} (${month(l.first)}${l.first !== l.last ? ` → ${month(l.last)}` : ''}). Le cours est à ${p2(last)}${unit}, ${fr(Math.abs(l.gapPct), 1)}\u00a0% ${res ? 'en dessous' : 'au-dessus'}.${Math.abs(l.gapPct) <= 3 ? ` Il en est proche : ${res ? 'le franchir serait un signe de force' : 'le casser serait un signe de faiblesse'}.` : ''}`,
      rule: `Sommets et creux de clôture regroupés à ±${pts.length > 300 ? 3 : 2}\u00a0%, au moins 2 contacts ; le niveau le plus proche ${res ? 'au-dessus' : 'en dessous'} du cours.`,
    });
  }
  for (const d of doubles(pts)) {
    const top = d.kind === 'top';
    const name = top ? 'Double sommet' : 'Double creux';
    out.push({
      id: d.kind, double: d, color: FIG_COLORS.double,
      chip: `${name} ${d.confirmed ? 'confirmé' : 'en formation'}`, title: `${name} ${d.confirmed ? 'confirmé' : 'en formation'}`, state: d.confirmed ? 'confirmé' : 'à surveiller',
      body: d.confirmed
        ? `Le cours a ${top ? 'calé' : 'rebondi'} deux fois vers ${p2((d.p1.close + d.p2.close) / 2)}${unit} (${dayLabel(d.p1.date, true)} et ${dayLabel(d.p2.date, true)}) puis est passé ${top ? 'sous' : 'au-dessus de'} ${p2(d.neck)}${unit} : c’est souvent le signe ${top ? 'd’un essoufflement' : 'd’un retournement à la hausse'}.`
        : `Le cours a ${top ? 'calé' : 'rebondi'} deux fois vers ${p2((d.p1.close + d.p2.close) / 2)}${unit} (${dayLabel(d.p1.date, true)} et ${dayLabel(d.p2.date, true)}). S’il passe ${top ? 'sous' : 'au-dessus de'} ${p2(d.neck)}${unit} (le ${top ? 'creux' : 'sommet'} entre les deux), la figure est confirmée, souvent le signe ${top ? 'd’un essoufflement' : 'd’un retournement à la hausse'}. S’il dépasse les deux ${top ? 'sommets' : 'creux'}, elle est annulée.`,
      rule: `Deux ${top ? 'sommets' : 'creux'} à moins de 3\u00a0% l’un de l’autre, avec un écart d’au moins 5\u00a0% entre eux.`,
    });
  }
  const c = channel(pts);
  if (c) {
    out.push({
      id: 'channel', channel: c, color: FIG_COLORS.channel,
      chip: `Canal ${c.up ? 'haussier' : 'baissier'} ${c.slopePct >= 0 ? '+' : '−'}${fr(Math.abs(c.slopePct), 0)}\u00a0%/an`, title: `Canal ${c.up ? 'haussier' : 'baissier'} sur la période`,
      state: c.posPct >= 85 ? 'en haut du canal' : c.posPct <= 15 ? 'en bas du canal' : 'au milieu du canal',
      body: `Depuis ${month(c.from)}, le cours ${c.up ? 'monte' : 'baisse'} d’environ ${fr(Math.abs(c.slopePct), 0)}\u00a0% par an en restant entre deux lignes parallèles. Il est aujourd’hui ${c.posPct >= 85 ? 'près du bord haut (souvent un moment où il marque une pause)' : c.posPct <= 15 ? 'près du bord bas (là où il a rebondi jusqu’ici)' : 'au milieu'}.`,
      rule: `Droite de tendance calculée sur les clôtures (en % par an), gardée si le cours la suit bien (r² = ${fr(c.r2, 2)}, au moins 0,6) ; canal = plus grand écart au-dessus et en dessous.`,
    });
  }
  const x = daily ? maCross(daily) : null;
  if (x && x.sessionsAgo <= 60) {
    out.push({
      id: 'cross', cross: x, color: FIG_COLORS.cross,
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
