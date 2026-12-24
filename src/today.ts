import type { Candle } from '@/priceStats';
import { doubles, watchSignals } from '@/chartPatterns';
import { consolidation, flag, headShoulders, triangle } from '@/chartShapes';
import { fr } from '@/format';
import { maSupports } from '@/maSupports';

/**
 * « À regarder aujourd’hui »: why a title deserves a look, read on its daily closes (the last year), by fixed rules.
 * `tone`: up = a sign of strength just happened, down = a sign of weakness, watch = near a level or a turn.
 */
export interface TodayItem { tone: 'up' | 'down' | 'watch'; reasons: string[]; /** Something new at the last session; false: already there the day before. */ fresh: boolean }
interface Sign { tone: TodayItem['tone']; text: string }

/** What a sign is, whatever its figures of the day: « proche d’un support (12,30) » the day after is the same sign. */
const kind = (s: Sign) => s.tone + s.text.replace(/\([^)]*\)/g, '').replace(/ à \d+ :/, '').replace(/consolidation .*/, 'consolidation').replace(/^volume .*?×/, 'volume').replace(/a rebondi \d+ fois/, '').replace(/^(touche|proche de) sa/, 'sa');

/** Every sign standing at the last close of the series, new or not. */
function signsOf(daily: Candle[], monthly?: Candle[]): Sign[] {
  if (daily.length < 60) return [];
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
  return [...up.map((text) => ({ tone: 'up' as const, text })), ...down.map((text) => ({ tone: 'down' as const, text })), ...watch.map((text) => ({ tone: 'watch' as const, text }))];
}

/**
 * The reasons to look at a title: those born at the last session when there are any (`fresh`), else those
 * already standing the day before. Both days are read by the same rules, so a figure confirmed weeks ago is not news.
 */
export function todayOf(daily: Candle[], monthly?: Candle[]): TodayItem | null {
  const now = signsOf(daily, monthly);
  if (!now.length) return null;
  const before = new Set(signsOf(daily.slice(0, -1), monthly).map(kind));
  // A session with twice the usual volume is the day's news even after another one.
  const born = now.filter((s) => s.text.startsWith('volume') || !before.has(kind(s)));
  const kept = born.length ? born : now;
  const up = kept.filter((s) => s.tone === 'up').length, down = kept.filter((s) => s.tone === 'down').length;
  return { tone: up > down ? 'up' : down > up ? 'down' : 'watch', reasons: kept.slice(0, 2).map((s) => s.text), fresh: born.length > 0 };
}
