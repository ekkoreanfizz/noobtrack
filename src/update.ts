import { useEffect, useState, useSyncExternalStore } from 'react';
import { fileMirror } from '@/fileStore';

/** What /api/update says (only Noobtrack.exe has it). */
export interface UpdateInfo { current: string; latest: string | null; available: boolean; notes?: string; size?: number; error?: string }
export const APP_VERSION = __APP_VERSION__;

export async function checkUpdate(): Promise<UpdateInfo> {
  const r = await fetch('/api/update', { cache: 'no-store' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** The installation under way: bytes received during the download, then installing, then the app is restarting. */
export interface UpdateStage { step: 'download' | 'install' | 'restart'; got: number; size: number }
let stage: UpdateStage | null = null;
const listeners = new Set<() => void>();
const setStage = (s: UpdateStage | null) => { stage = s; listeners.forEach((l) => l()); };
/** Shared: the banner and Réglages show the same installation. */
export const useUpdateStage = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => stage);

/** Asks the app how far it is, until `stop`. A missed answer changes nothing: the installation itself says if it failed. */
function followProgress(): () => void {
  let on = true;
  const ask = async () => {
    while (on) {
      await new Promise((w) => setTimeout(w, 400));
      try {
        const r = await fetch('/api/update/avancee', { cache: 'no-store' });
        const s: UpdateStage | null = r.ok ? await r.json() : null;
        if (on && s) setStage(s);
      } catch { /* the next one */ }
    }
  };
  void ask();
  return () => { on = false; };
}

/**
 * Installs the new version, once its code is given: the app downloads it, checks it, swaps the .exe and restarts. The page
 * then waits for the new one to answer and reloads.
 */
export async function installUpdate(code: string): Promise<{ ok: boolean; error?: string }> {
  setStage({ step: 'download', got: 0, size: 0 });
  const stop = followProgress();
  try { return await installAndWait(code, stop); } finally { stop(); setStage(null); }
}

async function installAndWait(code: string, stop: () => void): Promise<{ ok: boolean; error?: string }> {
  let res: { ok: boolean; error?: string };
  try { res = await (await fetch('/api/update', { method: 'POST', body: JSON.stringify({ code }) })).json(); } catch { return { ok: false, error: 'l’appli ne répond plus. Ferme-la, rouvre-la, puis réessaie' }; }
  if (!res.ok) return res;
  stop();
  setStage({ step: 'restart', got: 0, size: 0 });
  const start = Date.now();
  await new Promise((w) => setTimeout(w, 2500));
  while (Date.now() - start < 60000) {
    try {
      const v = await checkUpdate();
      if (v.current !== APP_VERSION) { window.location.reload(); return { ok: true }; }
    } catch { /* restarting */ }
    await new Promise((w) => setTimeout(w, 1000));
  }
  return { ok: false, error: 'la nouvelle version ne répond pas : relance Noobitracker' };
}

/** In Noobtrack.exe only: is there a new version? Asked a few seconds after each launch, then every 3 hours. */
export function useUpdateCheck(): UpdateInfo | null {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  useEffect(() => {
    if (!fileMirror) return; // the dev server has no update
    const ask = () => checkUpdate().then((i) => { if (i.available) setInfo(i); }).catch(() => {});
    const first = window.setTimeout(ask, 3000);
    const again = window.setInterval(ask, 3 * 3600 * 1000);
    return () => { window.clearTimeout(first); window.clearInterval(again); };
  }, []);
  return info;
}
