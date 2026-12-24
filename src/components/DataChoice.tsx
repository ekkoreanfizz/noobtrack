import { useState } from 'react';
import LogoMark from '@/components/LogoMark';
import { appSnapshot, MAIN_STATE_KEY } from '@/backup';
import { markSeen, takeFolder, type DataConflict } from '@/fileStore';
import { eur, plural } from '@/format';
import { NET_WORTH_SNAPSHOTS_KEY } from '@/localSnapshots';
import type { MultiYearState } from '@/types';

const dayFr = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/** What tells two sets of data apart at a glance: last net worth noted, number of orders and the last one. */
function facts(data: Record<string, unknown>): string[] {
  const main = data[MAIN_STATE_KEY] as Partial<MultiYearState> | undefined;
  const orders = Object.values(main?.years ?? {}).flatMap((y) => y.brokerOrders ?? []);
  const ids = new Map(orders.map((o) => [o.id, o]));
  const last = [...ids.values()].map((o) => o.date).sort().at(-1);
  const snaps = data[NET_WORTH_SNAPSHOTS_KEY] as { date: string; total: number }[] | undefined;
  const snap = Array.isArray(snaps) ? [...snaps].sort((a, b) => a.date.localeCompare(b.date)).at(-1) : undefined;
  return [
    snap ? `Patrimoine : ${eur(snap.total, 0)} le ${dayFr(snap.date)}` : 'Patrimoine : pas encore noté',
    `${plural(ids.size, 'opération')} en bourse${last ? `, la dernière le ${dayFr(last)}` : ''}`,
  ];
}

/** Before the app opens: this browser and the « donnees » folder hold different data. One is kept, the other is put aside. */
export default function DataChoice({ conflict }: { conflict: DataConflict }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const local = appSnapshot();
  const choose = async (folder: boolean) => {
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/donnees', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: folder ? local : conflict.folder, apart: true }) });
      if (!r.ok) throw new Error();
      if (folder) takeFolder(conflict.folder, conflict.savedAt);
      // The browser's data are kept: noted as changed since the folder's, so they are the ones saved next.
      else markSeen(conflict.savedAt, '');
      window.location.reload();
    } catch { setBusy(false); setError('La copie de sécurité n’a pas pu être écrite : rien n’a été changé. Vérifie que Noobitracker est toujours ouvert, puis réessaie.'); }
  };
  const saved = new Date(conflict.savedAt).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const cards = [
    { title: 'Le dossier « donnees »', sub: `Enregistré le ${saved}, depuis un autre navigateur ou une autre copie`, list: facts(conflict.folder), folder: true },
    { title: 'Ce navigateur', sub: 'Ce que cette fenêtre avait gardé de son côté', list: facts(local), folder: false },
  ];
  return (
    <div className="grid min-h-[calc(100vh/var(--ui-zoom,1))] place-items-center bg-bg-base px-4 py-10">
      <div className="w-full max-w-[720px]">
        <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand"><LogoMark size={29} className="text-white" /></div>
        <h1 className="font-display mt-6 text-[26px] font-semibold leading-tight text-ink">Quelles données veux-tu garder ?</h1>
        <p className="mt-1.5 text-[14.5px] text-ink-muted">Ce navigateur et le dossier de l’appli n’ont pas les mêmes. Choisis les bonnes : les autres sont mises de côté dans « donnees › copies », rien n’est perdu.</p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {cards.map((c) => (
            <div key={c.title} className="flex flex-col rounded-xl border border-line bg-bg-card p-[18px]">
              <h2 className="text-[15px] font-semibold text-ink">{c.title}</h2>
              <p className="mt-0.5 text-[12.5px] text-ink-muted">{c.sub}</p>
              <ul className="num mt-3 flex-1 space-y-1 text-[13.5px] text-ink">{c.list.map((f) => <li key={f}>{f}</li>)}</ul>
              <button type="button" disabled={busy} onClick={() => choose(c.folder)} className="btn-primary mt-4 disabled:opacity-50">Garder celles-ci</button>
            </div>
          ))}
        </div>
        {error && <p role="alert" className="mt-4 text-sm text-accent-red">{error}</p>}
      </div>
    </div>
  );
}
