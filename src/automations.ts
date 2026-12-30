import { useCallback, useEffect, useState } from 'react';
import type { AppState } from '@/types';
import type { DayQuote } from '@/recap';
import { cleanName, keyOf } from '@/recap';
import { computePositions } from '@/positions';
import { allDrawn } from '@/titleChart/store';
import { useDaily } from '@/useDaily';
import { store } from '@/store';
import { WATCH_KEY, type WatchItem } from '@/watchlist';

/** « Réglages › Automatismes »: what the app does by itself, each one with its own switch. */
export interface Automations { evening: boolean; alerts: boolean; /** % (0: never). */ move: number; folder: boolean; monthly: boolean; /** Minutes between two reads of the prices while a market is open (0: only when the app opens, and by hand). */ every: number }
export const EVERY = [15, 30, 60, 0] as const;
const KEY = 'noobtrack-automatismes', EVENT = 'noobtrack:automatismes';
const DEFAULTS: Automations = { evening: false, alerts: true, move: 5, folder: true, monthly: true, every: 30 };
const parse = <T,>(k: string): T | null => { try { return JSON.parse(store.getItem(k) ?? 'null') as T | null; } catch { return null; } };
export const readAutomations = (): Automations => ({ ...DEFAULTS, ...parse<Partial<Automations>>(KEY) });
export function saveAutomations(patch: Partial<Automations>) {
  store.setItem(KEY, JSON.stringify({ ...readAutomations(), ...patch }));
  window.dispatchEvent(new CustomEvent(EVENT));
}
export function useAutomations(): Automations {
  const [a, setA] = useState(readAutomations);
  useEffect(() => { const on = () => setA(readAutomations()); window.addEventListener(EVENT, on); return () => window.removeEventListener(EVENT, on); }, []);
  return a;
}
const json = async (url: string, body?: unknown) => {
  const r = await fetch(url, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) throw new Error(`HTTP ${r.status}`);
  return r.json();
};

// ── The evening check ──
/** What the check may know: names, symbols and alerts. No amount, no quantity, no account. */
export function eveningPlan(state: AppState, daily: Map<string, DayQuote> | null, a: Automations) {
  const names = new Map<string, string>(), lines = new Map<string, string>();
  for (const w of parse<WatchItem[]>(WATCH_KEY) ?? []) names.set(w.symbol, cleanName(w.name));
  for (const p of computePositions(state)) {
    const symbol = daily?.get(keyOf(p))?.symbol ?? null;
    if (!(p.qty > 0) || !symbol) continue;
    names.set(symbol, cleanName(p.name)); lines.set(symbol, cleanName(p.name));
  }
  return {
    alerts: a.alerts ? Object.entries(allDrawn()).flatMap(([symbol, s]) => (s.alertes ?? []).map((x) => ({ symbol, name: names.get(symbol) ?? symbol, v: x.v, up: x.up, d: x.d }))) : [],
    lines: a.move ? [...lines].map(([symbol, name]) => ({ symbol, name })) : [], move: a.move,
  };
}
export const eveningPossible = (): Promise<boolean> => json('/api/veille').then((r) => !!r.possible, () => false);
export const testNotification = () => json('/api/veille', { action: 'essai' });
export async function turnEvening(on: boolean, plan: ReturnType<typeof eveningPlan>) {
  await json('/api/veille', on ? { action: 'garder', plan } : { action: 'couper' });
  saveAutomations({ evening: on });
}
/** While it is on, the check follows the lines and the alerts of the app (looked at every minute). */
export function useEveningSync(state: AppState) {
  const a = useAutomations(), daily = useDaily(state, a.evening);
  useEffect(() => {
    if (!a.evening || !daily) return;
    let sent = '';
    const send = () => {
      const plan = eveningPlan(state, daily, a), now = JSON.stringify(plan);
      if (now === sent) return;
      json('/api/veille', { action: 'garder', plan }).then(() => { sent = now; }, () => { /* tried again in a minute */ });
    };
    send();
    const t = window.setInterval(send, 60_000);
    return () => window.clearInterval(t);
  }, [state, daily, a]);
}

// ── The « releves » folder ──
export interface StatementFile { name: string; at: number }
const READ_KEY = 'noobtrack-releves-lus';
const readOnes = () => parse<Record<string, number>>(READ_KEY) ?? {};
const FOUND = 'noobtrack:releves';
export function markRead(f: StatementFile) { store.setItem(READ_KEY, JSON.stringify({ ...readOnes(), [f.name]: f.at })); window.dispatchEvent(new CustomEvent(FOUND)); }
export const openFolder = (): Promise<{ dossier: string }> => json('/api/releves', {});
export const statementPdf = async (f: StatementFile): Promise<File> => {
  const r = await fetch(`/api/releves?nom=${encodeURIComponent(f.name)}`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return new File([await r.blob()], f.name, { type: 'application/pdf' });
};
/** Statements dropped in the folder and not looked at yet; `possible` is false without Noobtrack.exe. */
export function useStatements(): { possible: boolean | null; folder: string; files: StatementFile[]; refresh: () => void } {
  const a = useAutomations();
  const [s, setS] = useState<{ possible: boolean | null; folder: string; files: StatementFile[] }>({ possible: null, folder: '', files: [] });
  const refresh = useCallback(() => {
    json('/api/releves').then((r: { dossier?: string; releves?: StatementFile[] }) => {
      if (!r.dossier || !r.releves) { setS({ possible: false, folder: '', files: [] }); return; }
      const seen = readOnes(); setS({ possible: true, folder: r.dossier, files: r.releves.filter((f) => seen[f.name] !== f.at) });
    }, () => setS({ possible: false, folder: '', files: [] }));
  }, []);
  useEffect(() => {
    refresh();
    window.addEventListener(FOUND, refresh); window.addEventListener('focus', refresh);
    return () => { window.removeEventListener(FOUND, refresh); window.removeEventListener('focus', refresh); };
  }, [refresh]);
  return { ...s, files: a.folder ? s.files : [], refresh };
}

// ── The month's report ──
const SEEN_KEY = 'noobtrack-bilan-vu';
/** The month just over (AAAA-MM), during the first ten days of the next one, when the app has recorded days in it. */
export function readyMonth(days: { date: string }[], today = new Date()): string | null {
  if (today.getDate() > 10) return null;
  const d = new Date(today.getFullYear(), today.getMonth() - 1, 1), ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  return new Set(days.filter((x) => x.date.startsWith(ym)).map((x) => x.date)).size >= 2 ? ym : null;
}
export const reportSeen = (ym: string) => store.getItem(SEEN_KEY) === ym;
export const markReportSeen = (ym: string) => store.setItem(SEEN_KEY, ym);

// ── Opening Réglages on this tab from another page ──
let asked = false;
export const askAutomations = () => { asked = true; };
export const takeAsked = () => { window.setTimeout(() => { asked = false; }, 0); return asked; };
