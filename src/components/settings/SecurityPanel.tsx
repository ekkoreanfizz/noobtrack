import { FIRST } from '@/format';
import { useEffect, useState, type ReactNode } from 'react';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { Modal } from '@/components/ui';
import { NewPassword, PasswordInput } from '@/components/vault/PasswordFields';
import RescueKey from '@/components/vault/RescueKey';
import { newRescueKey } from '@/vault/crypto';
import { helloAvailable, helloError } from '@/vault/hello';
import { LOCK_CHOICES, lockMinutes, setLockMinutes } from '@/vault/idle';
import { headNow, lock } from '@/vault/session';
import { offerToRemember } from '@/vault/remember';
import { changePassword, renewRescue, turnOffHello, turnOnHello } from '@/vault/ways';

const card = `${DASH_FRAME} px-5 py-5 sm:px-6`;
const title = 'border-b border-line pb-2 text-[15px] font-semibold text-ink';
const NOT_SAVED = 'Le changement n’a pas pu être enregistré : rien n’a changé. Réessaie.';

function Row({ name, sub, children }: { name: string; sub: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-line py-3 first:border-0">
      <div className="min-w-0"><div className="text-[14px] font-semibold text-ink">{name}</div><div className="text-[12.5px] text-ink-muted">{sub}</div></div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/** Réglages › Sécurité: the ways of opening the app, and when it locks itself. */
export default function SecurityPanel() {
  const [head, setHead] = useState(headNow), [minutes, setMinutes] = useState(lockMinutes);
  const [can, setCan] = useState<boolean | null>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState<'password' | 'key' | null>(null);
  const [current, setCurrent] = useState(''), [next, setNext] = useState<string | null>(null), [error, setError] = useState(''), [rescue, setRescue] = useState('');
  useEffect(() => { void helloAvailable().then(setCan); }, []);
  if (!head) return <section className={card}><h2 className={title}>Ouverture de l’appli</h2><p className="mt-3 text-[13px] text-ink-muted">Le mot de passe fonctionne avec Noobtrack.exe seulement.</p></section>;

  const done = (text: string) => { setHead(headNow()); setMsg({ ok: true, text }); setOpen(null); };
  const hello = async () => {
    setBusy(true); setMsg(null);
    try {
      if (head.hello) { await turnOffHello(); done('Windows Hello est désactivé.'); }
      else if (await turnOnHello()) done('Windows Hello est activé.');
      else setMsg({ ok: false, text: 'Sur ce PC, Windows Hello ne permet pas encore d’ouvrir l’appli. Il faut Windows 11 et un navigateur à jour.' });
    } catch (e) { setMsg({ ok: false, text: (e as Error)?.message === 'dossier' ? NOT_SAVED : helloError(e) }); }
    finally { setBusy(false); }
  };
  const savePassword = async () => {
    setBusy(true); setError('');
    try { if (await changePassword(current, next!)) { offerToRemember(next!); done('Ton mot de passe est changé.'); } else setError('Ce n’est pas ton mot de passe actuel.'); }
    catch { setError(NOT_SAVED); }
    finally { setBusy(false); }
  };
  const saveKey = () => renewRescue(rescue).then(() => done('L’ancienne clé de secours n’ouvre plus l’appli.'), () => setError(NOT_SAVED));
  const show = (w: 'password' | 'key') => { setError(''); setCurrent(''); setNext(null); setRescue(newRescueKey()); setOpen(w); };

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <section className={card}>
        <div className={`${title} flex items-center justify-between`}><h2>Ouverture de l’appli</h2><span className="rounded-full bg-gain/15 px-2.5 py-0.5 text-xs font-semibold text-gain">données chiffrées</span></div>
        <Row name="Mot de passe" sub="Demandé à chaque ouverture"><button type="button" onClick={() => show('password')} className="btn-ghost text-[13px]">Changer</button></Row>
        <Row name="Windows Hello" sub={can === false && !head.hello ? 'Pas disponible sur ce PC ou ce navigateur' : 'Visage, empreinte ou code PIN de ton PC'}>
          <button type="button" role="switch" aria-checked={!!head.hello} aria-label="Windows Hello" disabled={busy || (can !== true && !head.hello)} onClick={() => void hello()} className={`relative h-[22px] w-[38px] rounded-full transition disabled:opacity-40 ${head.hello ? 'bg-brand' : 'bg-line-strong'}`}>
            <span className={`absolute top-[3px] h-4 w-4 rounded-full bg-white transition-all ${head.hello ? 'left-[19px]' : 'left-[3px]'}`} /></button>
        </Row>
        <Row name="Verrouiller toute seule" sub="Si tu ne touches à rien. Une vidéo en cours compte comme une activité.">
          <select aria-label="Verrouiller toute seule" value={minutes} onChange={(e) => { const m = Number(e.target.value); setMinutes(m); setLockMinutes(m); }} className="input-base py-1.5 text-[13px]">
            {LOCK_CHOICES.map((m) => <option key={m} value={m}>{m === 0 ? 'jamais' : m === 60 ? 'après 1 heure' : `après ${m} minutes`}</option>)}</select>
        </Row>
        <button type="button" onClick={() => void lock('demande')} className="mt-1 text-[13px] font-semibold text-brand hover:underline">Verrouiller maintenant</button>
        {msg && <p role="status" className={`mt-3 text-[13px] ${msg.ok ? 'text-gain' : 'text-accent-red'}`}>{msg.text}</p>}
      </section>
      <section className={card}>
        <h2 className={title}>Clé de secours</h2>
        <p className="mt-3 text-[13px] text-ink-muted">Elle rouvre l’appli si tu oublies ton mot de passe. Sans l’un ni l’autre, tes données sont perdues.</p>
        <div className="mt-3 flex items-center justify-between gap-3 text-[13.5px] text-ink"><span>Créée le {new Date(`${head.rescueAt}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(...FIRST)}</span><button type="button" onClick={() => show('key')} className="btn-ghost text-[13px]">En créer une nouvelle</button></div>
        <p className="mt-4 border-t border-line pt-3 text-[13px] text-ink-muted">Tes données, leurs copies et tes sauvegardes sont chiffrées. Les fichiers que tu exportes en tableur (.csv) ou en PDF restent lisibles par tous.</p>
      </section>

      <Modal open={open === 'password'} onClose={() => setOpen(null)} title="Changer de mot de passe" maxWidth="max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); if (next && !busy) void savePassword(); }}>
          <div className="mb-4 border-b border-line pb-4"><PasswordInput label="Mot de passe actuel" value={current} onChange={setCurrent} /></div>
          <NewPassword onReady={setNext} />
          {error && <p role="alert" className="mt-3 text-[13px] text-accent-red">{error}</p>}
          <p className="mt-3 text-[12.5px] text-ink-muted">Une sauvegarde faite avant gardera l’ancien mot de passe.</p>
          <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setOpen(null)} className="btn-ghost">Annuler</button><button type="submit" disabled={!next || !current || busy} className="btn-primary disabled:opacity-40">Changer</button></div>
        </form>
      </Modal>
      <Modal open={open === 'key'} onClose={() => setOpen(null)} title="Nouvelle clé de secours" maxWidth="max-w-md">
        <RescueKey key={rescue} value={rescue} onKept={() => void saveKey()} action="Remplacer l’ancienne clé" />
        {error && <p role="alert" className="mt-3 text-[13px] text-accent-red">{error}</p>}
      </Modal>
    </div>
  );
}
