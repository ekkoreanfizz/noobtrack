import { useEffect, useState } from 'react';
import { eveningPossible, useAutomations } from '@/automations';
import { turnAlertsOn } from '@/alertList';

/** Next to an alert, while the evening notification is off: the alert would only be seen by opening the app. */
export default function EveningOff({ className = '' }: { className?: string }) {
  const a = useAutomations(), on = a.evening && a.alerts;
  const [can, setCan] = useState(false), [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');
  useEffect(() => { void eveningPossible().then(setCan); }, []);
  if (!can) return null;
  if (on) return state === 'done' ? <p role="status" className={`text-[13px] text-gain ${className}`}>C’est activé : ton PC te préviendra le soir.</p> : null;
  const turn = () => { setState('busy'); turnAlertsOn().then(() => setState('done'), () => setState('failed')); };
  return (
    <div role="status" className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink ${className}`}>
      <span>{state === 'failed' ? 'Windows a refusé. Réessaie, ou redémarre l’appli.' : 'Les notifications sont coupées : tu ne verras l’alerte qu’en ouvrant l’appli.'}</span>
      <button type="button" disabled={state === 'busy'} onClick={turn} className="font-semibold text-brand hover:underline disabled:opacity-50">Activer</button>
    </div>
  );
}
