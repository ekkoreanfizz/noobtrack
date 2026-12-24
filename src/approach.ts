import type { Candle } from '@/priceStats';
import { levels, toWeekly } from '@/chartPatterns';
import { fr } from '@/format';

/**
 * What the price has just done and what it comes near, in plain facts: never a forecast.
 * `way`: rise or fall over the last 5 sessions (under 1 % either way: flat); `near`: what lies within 3 % of the last close.
 */
export interface Approach { pct: number; way: 'up' | 'down' | 'flat'; near: string[] }

const SESSIONS = 5, YEAR = 252, NEAR = 3;
const gap = (x: number) => `${fr(Math.abs(x), 1)}\u00a0%`;

/** « monte vers une résistance à 75,20 (à 2,1 %) »: the way of the price only when it does go towards it. */
function toward(what: string, price: number, last: number, way: Approach['way']): string {
  const g = (price / last - 1) * 100, at = `${what} à ${fr(price, 2)}`;
  if (g > 0) return way === 'up' ? `monte vers ${at} (encore ${gap(g)})` : `${gap(g)} sous ${at}`;
  return way === 'down' ? `descend vers ${at} (encore ${gap(g)})` : `${gap(g)} au-dessus d’${at}`;
}

export function approachOf(daily: Candle[]): Approach | null {
  if (daily.length < 60) return null;
  const last = daily[daily.length - 1].close, pct = (last / daily[daily.length - 1 - SESSIONS].close - 1) * 100;
  const way = pct >= 1 ? 'up' : pct <= -1 ? 'down' : 'flat', near: string[] = [];
  const found = levels(toWeekly(daily)).filter((l) => Math.abs(l.gapPct) <= NEAR).sort((a, b) => Math.abs(a.gapPct) - Math.abs(b.gapPct));
  for (const l of found) near.push(toward(l.kind === 'support' ? 'un support' : 'une résistance', l.price, last, way));
  // The highest and lowest closes of a year: only with a full year of closes.
  if (daily.length >= YEAR) {
    const closes = daily.slice(-YEAR).map((c) => c.close), hi = Math.max(...closes), lo = Math.min(...closes);
    if (last >= hi) near.unshift('à son plus haut depuis un an');
    else if (last <= lo) near.unshift('à son plus bas depuis un an');
    else if ((hi / last - 1) * 100 <= NEAR) near.push(`${gap((hi / last - 1) * 100)} sous son plus haut depuis un an (${fr(hi, 2)})`);
    else if ((1 - lo / last) * 100 <= NEAR) near.push(`${gap((1 - lo / last) * 100)} au-dessus de son plus bas depuis un an (${fr(lo, 2)})`);
  }
  return { pct, way, near: near.slice(0, 2) };
}
