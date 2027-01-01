import { store } from '@/store';
import type { Whose } from '@/titleChart/compare';
import type { Average } from '@/titleChart/data';
import type { Detail } from '@/titleChart/reading';
import type { Unit } from '@/titleChart/types';

/** How the chart is shown, the same for every title. */
export type ShowKey = 'moi' | 'marques' | 'plafonds' | 'figures' | 'traces' | 'volume' | 'rsi';
export interface Settings { unit: Unit; detail: Detail; show: Record<ShowKey, boolean>; means: Average[]; /** On a title drawn in a video: his drawings, the app's, or both. */ whose: Whose }
export const SETTINGS_KEY = 'noobtrack-fiche-graphique';
const START: Settings = { unit: 'm', detail: 'Facile', show: { moi: false, marques: true, plafonds: true, figures: false, traces: true, volume: true, rsi: false }, means: [200], whose: 'Tino' };

export function readSettings(): Settings {
  try { const s = JSON.parse(store.getItem(SETTINGS_KEY) ?? '{}') as Partial<Settings>; return { ...START, ...s, show: { ...START.show, ...s.show }, means: Array.isArray(s.means) ? s.means : START.means }; } catch { return { ...START, show: { ...START.show } }; }
}
export function writeSettings(s: Settings): void { try { store.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* full: kept while the window is open */ } }
