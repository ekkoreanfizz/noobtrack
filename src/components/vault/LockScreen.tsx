import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import Frame from '@/components/vault/Frame';
import { AppName, NewPassword, PasswordInput } from '@/components/vault/PasswordFields';
import { swap } from '@/motion';
import { openWithHello, openWithPassword, openWithRescue, readRescueKey, type Head } from '@/vault/crypto';
import { askHello, helloAvailable, helloError } from '@/vault/hello';
import { offerToRemember } from '@/vault/remember';
import { lockReason, startOver, unlock, type Ask } from '@/vault/session';
import { setPassword } from '@/vault/ways';

const WHY = { inactif: 'Verrouillé après un moment sans activité', ailleurs: 'Ouvert dans une autre fenêtre : celle-ci s’est verrouillée', demande: 'Tes données sont verrouillées' };
const link = 'text-[13px] font-semibold text-brand hover:underline';
const main = 'btn-primary w-full justify-center rounded-full py-3 text-[14px] disabled:opacity-40';

/** The app is locked: Windows Hello, or the password behind a link (at once without Windows Hello); the recovery key when the password is forgotten. */
export default function LockScreen({ head, ask, onOpen, onDamaged }: { head: Head; ask: Ask; onOpen: () => void; onDamaged: () => void }) {
  const [view, setView] = useState<'open' | 'rescue' | 'renew' | 'lost'>('open');
  const [typed, setTyped] = useState(''), [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  // Offered at once when it is turned on: the password field must not show for an instant, the browser would open its own box on it.
  const [hello, setHello] = useState(!!head.hello), [typing, setTyping] = useState(false);
  const box = useRef<HTMLDivElement>(null), played = useRef<() => void>();
  const [why] = useState(lockReason);
  useEffect(() => { if (head.hello) void helloAvailable().then(setHello); }, [head]);
  useLayoutEffect(() => { played.current?.(); played.current = undefined; }, [typing]);
  const change = (toPassword: boolean) => { played.current = swap(box.current, toPassword); setTyping(toPassword); setTyped(''); setError(''); };
  const go = (v: typeof view) => { setView(v); setTyped(''); setError(''); };

  const attempt = async (opener: (h: Head) => Promise<Uint8Array | null>, wrong: string, then: () => void) => {
    setBusy(true); setError('');
    try { if (await unlock(head, opener, ask)) { then(); return; } setError(wrong); }
    catch (e) { if ((e as Error)?.message === 'illisible') { onDamaged(); return; } setError('L’appli n’a pas pu s’ouvrir. Ferme-la, rouvre-la, puis réessaie.'); }
    finally { setBusy(false); }
  };
  const withHello = async () => {
    setBusy(true); setError('');
    let secret: Uint8Array | null;
    try { secret = await askHello(head.hello!.credential, head.hello!.salt); } catch (e) { setError(helloError(e)); setBusy(false); return; }
    await attempt(async (h) => (secret ? openWithHello(h, secret) : null), 'Windows Hello n’a pas pu ouvrir l’appli. Utilise ton mot de passe.', onOpen);
  };
  /** Read in the field itself: a password filled by the browser may not have reached `typed` yet. */
  const withPassword = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get('password') ?? '');
    if (!password || busy) return;
    void attempt((h) => openWithPassword(h, password), 'Ce n’est pas le bon mot de passe.', () => { offerToRemember(password); onOpen(); });
  };
  const alert = error && <p role="alert" className="mt-3 text-[13px] text-accent-red">{error}</p>;

  if (view === 'rescue') return (
    <Frame title="Mot de passe oublié" sub="Entre ta clé de secours : tu choisiras ensuite un nouveau mot de passe.">
      <form onSubmit={(e) => { e.preventDefault(); void attempt((h) => openWithRescue(h, typed), 'Ce n’est pas la bonne clé.', () => setView('renew')); }}>
        <label className="block text-[13px] text-ink-muted">Clé de secours
          <textarea value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus rows={2} spellCheck={false} className="input-base mt-1.5 w-full resize-none py-2.5 font-mono text-[15px] uppercase text-ink" /></label>
        {alert}
        <button type="submit" disabled={busy || !readRescueKey(typed)} className={`${main} mt-4`}>{busy ? 'Ouverture…' : 'Ouvrir'}</button>
      </form>
      <div className="mt-5 flex justify-between"><button type="button" className={link} onClick={() => go('open')}>‹ Retour</button><button type="button" className={link} onClick={() => go('lost')}>Je n’ai plus la clé</button></div>
    </Frame>
  );
  if (view === 'renew') return (
    <Frame title="Choisis un nouveau mot de passe" sub="Ta clé de secours reste la même.">
      <form onSubmit={(e) => { e.preventDefault(); if (!next) return; setBusy(true); setError(''); setPassword(next).then(() => { offerToRemember(next); onOpen(); }, () => setError('Le nouveau mot de passe n’a pas pu être enregistré. Réessaie.')).finally(() => setBusy(false)); }}>
        <NewPassword onReady={setNext} />{alert}
        <button type="submit" disabled={!next || busy} className={`${main} mt-5`}>Enregistrer et ouvrir</button>
      </form>
    </Frame>
  );
  if (view === 'lost') return (
    <Frame title="Ni mot de passe, ni clé" sub="Les données ne peuvent plus être lues, par personne.">
      <p className="text-[13.5px] text-ink">Tu peux repartir de zéro, puis restaurer une sauvegarde dont tu connais le mot de passe. Les données illisibles sont mises de côté dans « donnees › copies », au cas où tu retrouverais la clé.</p>
      <label className="mt-4 block text-[13px] text-ink-muted">Pour confirmer, écris <strong>EFFACER</strong><input value={typed} onChange={(e) => setTyped(e.target.value)} className="input-base mt-1.5 w-full" /></label>
      {alert}
      <button type="button" disabled={busy || typed.trim().toUpperCase() !== 'EFFACER'} onClick={() => { setBusy(true); startOver().catch(() => { setBusy(false); setError('Rien n’a été changé : l’appli n’a pas pu mettre les données de côté.'); }); }} className={`${main} mt-4`}>Repartir de zéro</button>
      <button type="button" className={`${link} mt-5`} onClick={() => go('rescue')}>‹ Retour</button>
    </Frame>
  );
  return (
    <Frame title="Noobitracker" sub={why ? WHY[why] : 'Tes données sont verrouillées'}>
      <div ref={box} className="relative">
        {hello && !typing ? <div>
          <button type="button" autoFocus disabled={busy} onClick={() => void withHello()} className={`${main} focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25`}>{busy ? 'Ouverture…' : 'Ouvrir avec Windows Hello'}</button>
          {alert}
          <p className="mt-5 text-center"><button type="button" disabled={busy} className={link} onClick={() => change(true)}>Utiliser le mot de passe</button></p>
        </div> : <div>
          <form onSubmit={withPassword}>
            <AppName />
            <PasswordInput label="Mot de passe" value={typed} onChange={setTyped} auto />
            {alert}
            <button type="submit" disabled={busy} className={`${main} mt-4`}>{busy ? 'Ouverture…' : 'Ouvrir'}</button>
          </form>
          <div className={`mt-5 flex ${hello ? 'justify-between' : 'justify-center'}`}>
            {hello && <button type="button" disabled={busy} className={link} onClick={() => change(false)}>‹ Revenir à Windows Hello</button>}
            <button type="button" className={link} onClick={() => go('rescue')}>Mot de passe oublié ?</button>
          </div>
        </div>}
      </div>
    </Frame>
  );
}
