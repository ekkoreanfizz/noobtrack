import { useEffect, useState } from 'react';
import Frame, { outline } from '@/components/vault/Frame';
import { NewPassword } from '@/components/vault/PasswordFields';
import RescueKey from '@/components/vault/RescueKey';
import { newRescueKey } from '@/vault/crypto';
import { helloAvailable, helloError } from '@/vault/hello';
import { turnOnHello } from '@/vault/ways';
import { offerToRemember } from '@/vault/remember';
import { create, type Ask } from '@/vault/session';

/** First opening with a password: choose it, keep the recovery key, then Windows Hello if this PC has it. */
export default function CreateScreen({ ask, onOpen }: { ask: Ask; onOpen: () => void }) {
  const [step, setStep] = useState<'password' | 'key' | 'hello'>('password');
  const [password, setPassword] = useState<string | null>(null), [rescue] = useState(newRescueKey);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [hello, setHello] = useState(false);
  useEffect(() => { void helloAvailable().then(setHello); }, []);
  const encrypt = async () => {
    setBusy(true); setError('');
    try { await create(password!, rescue, ask); offerToRemember(password!); if (hello) setStep('hello'); else onOpen(); }
    catch { setError('Le mot de passe n’a pas pu être mis en place : tes données n’ont pas été changées. Ferme l’appli, rouvre-la, puis réessaie.'); }
    finally { setBusy(false); }
  };
  const turnOn = async () => {
    setBusy(true); setError('');
    try { if (await turnOnHello()) { onOpen(); return; } setError('Sur ce PC, Windows Hello ne permet pas encore d’ouvrir l’appli. Ton mot de passe suffit.'); }
    catch (e) { setError(helloError(e)); }
    finally { setBusy(false); }
  };
  const alert = error && <p role="alert" className="mt-4 text-[13px] text-accent-red">{error}</p>;

  if (step === 'password') return (
    <Frame title="Choisis ton mot de passe" sub="Il chiffre tes données sur ce PC : sans lui, les fichiers sont illisibles.">
      <form onSubmit={(e) => { e.preventDefault(); if (password) setStep('key'); }}>
        <NewPassword onReady={setPassword} />
        <p className="mt-3 text-[12.5px] text-ink-muted">Ton navigateur te proposera peut-être de l’enregistrer : il pourra ensuite le remplir pour toi.</p>
        <button type="submit" disabled={!password} className="btn-primary mt-5 w-full justify-center rounded-full py-3 text-[14px] disabled:opacity-40">Continuer</button>
      </form>
    </Frame>
  );
  if (step === 'key') return (
    <Frame title="Ta clé de secours" sub="Elle rouvre l’appli si tu oublies ton mot de passe." wide>
      {busy ? <p className="py-6 text-center text-[14px] text-ink">Chiffrement de tes données…</p> : <RescueKey value={rescue} onKept={() => void encrypt()} action="Protéger mes données" />}
      {alert}
    </Frame>
  );
  return (
    <Frame title="Ouvrir avec Windows Hello ?" sub="Ton visage, ton empreinte ou le code PIN de ton PC, à la place du mot de passe.">
      <button type="button" disabled={busy} onClick={() => void turnOn()} className="btn-primary w-full justify-center rounded-full py-3 text-[14px] disabled:opacity-50">Activer Windows Hello</button>
      <button type="button" disabled={busy} onClick={onOpen} className={`${outline} mt-2.5`}>{error ? 'Ouvrir l’appli' : 'Plus tard'}</button>
      {alert}
    </Frame>
  );
}
