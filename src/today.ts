import type { Candle } from '@/priceStats';
import { doubles, watchSignals } from '@/chartPatterns';
import { consolidation, flag, headShoulders, triangle } from '@/chartShapes';
import { fr } from '@/format';
import { maSupports } from '@/maSupports';

/**
 * « À regarder aujourd’hui »: why a title deserves a look, read on its daily closes (the last year), by fixed rules.
 * `tone`: up = a sign of strength just happened, down = a sign of weakness, watch = near a level or a turn.
 */
export interface TodayItem { tone: 'up' | 'down' | 'watch'; reasons: string[] }

export function todayOf(daily: Candle[], monthly?: Candle[]): TodayItem | null {
  if (daily.length < 60) return null;
  const year = daily.slice(-252);
  const up: string[] = [], down: string[] = [], watch: string[] = [];
  const p2 = (x: number) => fr(x, 2);
  const r = consolidation(year);
  if (r?.out) (r.out === 'haut' ? up : down).push(`sortie par le ${r.out} de la consolidation ${p2(r.lo)}–${p2(r.hi)}`);
  const t = triangle(year);
  if (t?.out) (t.out === 'haut' ? up : down).push(`sortie par le ${t.out} d’un ${t.kind.startsWith('biseau') ? t.kind : `triangle ${t.kind}`}`);
  for (const h of headShoulders(year)) if (h.confirmed) (h.inverse ? up : down).push(`épaule-tête-épaule${h.inverse ? ' inversée' : ''} confirmée`);
  for (const d of doubles(year)) if (d.confirmed && d.p2.date >= year[year.length - 40].date) (d.kind === 'bottom' ? up : down).push(`double ${d.kind === 'bottom' ? 'creux' : 'sommet'} confirmé`);
  const f = flag(year);
  if (f?.out) (f.up ? up : down).push(`sortie d’un drapeau ${f.up ? 'haussier' : 'baissier'}`);
  for (const s of watchSignals(daily)) {
    if (s.includes('passée sous')) down.push(s);
    else if (s.includes('passée au-dessus')) up.push(s);
    else if (s.startsWith('volume')) (s.includes('en hausse') ? up : down).push(s);
    else watch.push(s);
  }
  for (const a of maSupports(daily, monthly)) if (Math.abs(a.gapPct) <= 4 || a.touchNow) watch.push(`${a.touchNow ? 'touche' : 'proche de'} sa ${a.short}, sur laquelle il a rebondi ${a.bounces} fois`);
  const reasons = [...up, ...down, ...watch];
  if (!reasons.length) return null;
  const tone = up.length > down.length ? 'up' : down.length > up.length ? 'down' : 'watch';
  return { tone, reasons: reasons.slice(0, 2) };
}
