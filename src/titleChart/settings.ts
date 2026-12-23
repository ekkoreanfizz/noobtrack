import type { Average } from '@/titleChart/data';
import type { Detail } from '@/titleChart/reading';
import type { Unit } from '@/titleChart/types';

/** How the chart is shown, the same for every title. */
export type ShowKey = 'moi' | 'figures' | 'traces' | 's' | 'r' | 'bas' | 'haut' | 'tend' | 'vol';
export interface Settings { unit: Unit; log: boolean; line: boolean; detail: Detail; show: Record<ShowKey, boolean>; means: Average[] }
export const SETTINGS_KEY = 'noobtrack-fiche-graphique';
const START: Settings = { unit: 'm', log: false, line: false, detail: 'Facile', show: { moi: false, figures: false, traces: true, s: true, r: true, bas: true, haut: true, tend: true, vol: true }, means: ['main'] };

export function readSettings(): Settings {
  try { const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<Settings>; return { ...START, ...s, show: { ...START.show, ...s.show }, means: Array.isArray(s.means) ? s.means : START.means }; } catch { return { ...START, show: { ...START.show } }; }
}
export function writeSettings(s: Settings): void { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* full: kept while the window is open */ } }

export const SHOWN: { k: ShowKey; label: string }[] = [
  { k: 'moi', label: 'Mon PRU et mes ordres' }, { k: 'figures', label: 'Figures chartistes et bougies' }, { k: 'traces', label: 'Mes droites et mes alertes' }, { k: 's', label: 'Supports' }, { k: 'r', label: 'Résistances' },
  { k: 'bas', label: 'Bande de tendance' }, { k: 'haut', label: 'Haut du canal' }, { k: 'tend', label: 'Canal ou ligne courte (1J, 1H)' }, { k: 'vol', label: 'Volume' },
];
