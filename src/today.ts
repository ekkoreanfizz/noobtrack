import type { Candle } from '@/priceStats';
import { doubles, watchSignals } from '@/chartPatterns';
import { consolidation, flag, headShoulders, triangle } from '@/chartShapes';
import { fr } from '@/format';
import { maSupports, openContacts } from '@/maSupports';

/**
 * « À regarder aujourd’hui »: why a title deserves a look, read on its daily closes (the last year), by fixed rules.
 * `tone`: up = a sign of strength just happened, down = a sign of weakness, watch = near a level or a turn.
 */
export interface TodayItem { tone: 'up' | 'down' | 'watch'; reasons: string[]; /** Names, in the test of the figures, of the signs shown that say up or down; null for one never tested. */ tests: (string | null)[]; /** Something new at the last session; false: already there the day before. */ fresh: boolean }
interface Sign { tone: TodayItem['tone']; text: string; /** Its name in the test of the figures. */ test?: string }

/** What a sign is, whatever its figures of the day: « proche d’un support (12,30) » the day after is the same sign. */
const kind = (s: Sign) => s.tone + s.text.replace(/\([^)]*\)/g, '').replace(/ à \d+ :/, '').replace(/consolidation .*/, 'consolidation').replace(/^volume .*?×/, 'volume').replace(/a rebondi \d+ fois/, '').replace(/^(touche|proche de) sa/, 'sa').replace(/^(est redescendu|redescend) (sur sa M\d+ en semaines).*/, '$2');

/** Every sign standing at the last close of the series, new or not. */
function signsOf(daily: Candle[], monthly?: Candle[]): Sign[] {
  if (daily.length < 60) return [];
  const year = daily.slice(-252);
  const up: string[] = [], down: string[] = [], watch: string[] = [];
  const names = new Map<string, string>();
  const add = (list: string[], text: string, test: string) => { list.push(text); names.set(text, test); };
  const p2 = (x: number) => fr(x, 2);
  const r = consolidation(year);
  if (r?.out) add(r.out === 'haut' ? up : down, `sortie par le ${r.out} de la consolidation ${p2(r.lo)}–${p2(r.hi)}`, `Consolidation sortie par le ${r.out}`);
  const t = triangle(year);
  if (t?.out) add(t.out === 'haut' ? up : down, `sortie par le ${t.out} d’un ${t.kind.startsWith('biseau') ? t.kind : `triangle ${t.kind}`}`, `${t.kind.startsWith('biseau') ? 'Biseau' : 'Triangle'} sorti par le ${t.out}`);
  for (const h of headShoulders(year)) if (h.confirmed) add(h.inverse ? up : down, `épaule-tête-épaule${h.inverse ? ' inversée' : ''} confirmée`, `Épaule-tête-épaule${h.inverse ? ' inversée' : ''}`);
  for (const d of doubles(year)) if (d.confirmed && d.p2.date >= year[year.length - 40].date) add(d.kind === 'bottom' ? up : down, `double ${d.kind === 'bottom' ? 'creux' : 'sommet'} confirmé`, d.kind === 'bottom' ? 'Double creux' : 'Double sommet');
  const f = flag(year);
  if (f?.out) add(f.up ? up : down, `sortie d’un drapeau ${f.up ? 'haussier' : 'baissier'}`, `Drapeau ${f.up ? 'haussier' : 'baissier'}`);
  for (const s of watchSignals(daily)) {
    if (s.includes('passée sous')) down.push(s);
    else if (s.includes('passée au-dessus')) up.push(s);
    else if (s.startsWith('volume')) (s.includes('en hausse') ? up : down).push(s);
    else watch.push(s);
  }
  for (const a of maSupports(daily, monthly)) if (Math.abs(a.gapPct) <= 4 || a.touchNow) watch.push(`${a.touchNow ? 'touche' : 'proche de'} sa ${a.short}, sur laquelle il a rebondi ${a.bounces} fois`);
  for (const x of openContacts(daily)) watch.push(x.ago ? `est redescendu sur sa M${x.n} en semaines il y a ${x.ago} semaine${x.ago > 1 ? 's' : ''}, ${x.since >= 0 ? '+' : '−'}${fr(Math.abs(x.since), 1)}\u00a0% depuis` : `redescend sur sa M${x.n} en semaines${new Date(daily[daily.length - 1].date).getUTCDay() < 5 ? ', à confirmer vendredi soir' : ''}`);
  return [...up.map((text) => ({ tone: 'up' as const, text, test: names.get(text) })), ...down.map((text) => ({ tone: 'down' as const, text, test: names.get(text) })), ...watch.map((text) => ({ tone: 'watch' as const, text }))];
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
  return { tone: up > down ? 'up' : down > up ? 'down' : 'watch', reasons: kept.slice(0, 2).map((s) => s.text), tests: kept.slice(0, 2).filter((s) => s.tone !== 'watch').map((s) => s.test ?? null), fresh: born.length > 0 };
}
