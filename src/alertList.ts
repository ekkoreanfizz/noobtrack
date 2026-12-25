import type { AppState } from '@/types';
import type { DayQuote } from '@/recap';
import { eveningPlan, readAutomations, saveAutomations, turnEvening } from '@/automations';
import { allDrawn, readDrawn, writeDrawn } from '@/titleChart/store';

/** One price alert set on a title. */
export interface PriceAlert { symbol: string; name: string; v: number; up: boolean; d: string }

/** Every price alert of the app, by name, then by price. */
export function allAlerts(state: AppState, daily: Map<string, DayQuote> | null): PriceAlert[] {
  return eveningPlan(state, daily, { ...readAutomations(), alerts: true }).alerts
    .sort((a, b) => a.name.localeCompare(b.name, 'fr') || a.v - b.v);
}

export function dropAlert(a: PriceAlert) {
  const s = readDrawn(a.symbol);
  writeDrawn(a.symbol, { ...s, alertes: s.alertes.filter((x) => !(x.v === a.v && x.up === a.up && x.d === a.d)) });
}

/** Turns the evening check on from anywhere: the alerts go now, the names and the lines follow (`useEveningSync`). */
export async function turnAlertsOn() {
  saveAutomations({ alerts: true });
  const alerts = Object.entries(allDrawn()).flatMap(([symbol, s]) => (s.alertes ?? []).map((x) => ({ symbol, name: symbol, v: x.v, up: x.up, d: x.d })));
  await turnEvening(true, { alerts, lines: [], move: readAutomations().move });
}
