import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { APP_NAME, passwordProblem } from '@/vault/password';

/** One password field, with the eye that shows what is typed. */
export function PasswordInput({ label, value, onChange, auto, fresh = false }: { label: string; value: string; onChange: (v: string) => void; auto?: boolean; /** A new password, not the current one. */ fresh?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <label className="block text-[13px] text-ink-muted">{label}
      <span className="relative mt-1.5 block">
        <input name={fresh ? 'new-password' : 'password'} type={shown ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoFocus={auto} autoComplete={fresh ? 'new-password' : 'current-password'} className="input-base w-full py-2.5 pr-11 text-[15px] text-ink" />
        <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? 'Cacher le mot de passe' : 'Voir le mot de passe'} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-ink-muted hover:text-ink">{shown ? <EyeOff size={17} /> : <Eye size={17} />}</button>
      </span>
    </label>
  );
}

/** For password managers: they file the password under this name. */
export const AppName = () => <input type="text" name="username" autoComplete="username" value={APP_NAME} readOnly hidden />;

/** A new password typed twice. `onReady` gets it once it is good, null until then. */
export function NewPassword({ onReady }: { onReady: (p: string | null) => void }) {
  const [a, setA] = useState(''), [b, setB] = useState('');
  const problem = passwordProblem(a);
  const tell = (x: string, y: string) => onReady(!passwordProblem(x) && x === y ? x : null);
  return (
    <div className="flex flex-col gap-3.5">
      <AppName />
      <PasswordInput label="Mot de passe" value={a} onChange={(v) => { setA(v); tell(v, b); }} auto fresh />
      <p className={`-mt-1.5 text-[12.5px] ${a && !problem ? 'text-gain' : 'text-ink-muted'}`}>{!a ? '10 caractères au moins. 3 ou 4 mots au hasard, c’est solide et facile à retenir.' : problem ?? 'C’est bon.'}</p>
      <PasswordInput label="Encore une fois" value={b} onChange={(v) => { setB(v); tell(a, v); }} fresh />
      {b && a !== b && b.length >= a.length && <p role="alert" className="-mt-1.5 text-[12.5px] text-accent-red">Les deux ne sont pas pareils.</p>}
    </div>
  );
}
