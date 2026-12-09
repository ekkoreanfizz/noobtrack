import { useState } from 'react';
import { LineChart, Lock, Mail, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/auth';

export default function Login() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    const fn = mode === 'signin' ? signIn : signUp;
    const { error } = await fn(email.trim(), password);
    setBusy(false);
    if (!error) return;

    // Never reveal whether an address already has an account: a registered address
    // and a brand-new one must produce the same visible outcome.
    if (mode === 'signup' && error.includes('already registered')) {
      setNotice(
        "Si cette adresse n'avait pas encore de compte, il est créé. Sinon, connectez-vous avec votre mot de passe habituel.",
      );
      return;
    }
    if (error.includes('Password should be')) {
      setError('Le mot de passe doit faire au moins 6 caractères.');
      return;
    }
    if (mode === 'signin') {
      // One message for every sign-in failure, whatever the underlying cause.
      setError('Email ou mot de passe incorrect.');
      return;
    }
    setError("Impossible de créer le compte pour le moment. Merci de réessayer plus tard.");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg-base px-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-glow border border-brand/30">
            <LineChart className="h-7 w-7 text-brand" />
          </div>
          <div className="text-center">
            <h1 className="text-xl font-bold text-ink tracking-tight">Noobtrack</h1>
            <p className="text-sm text-ink-faint mt-0.5">Suivi de Patrimoine</p>
          </div>
        </div>

        {/* Card */}
        <div className="card p-6">
          {/* Tabs */}
          <div className="mb-5 flex gap-1 rounded-lg bg-bg-input p-1">
            <button
              onClick={() => { setMode('signin'); setError(null); setNotice(null); }}
              className={`flex-1 rounded-md py-2 text-sm font-semibold transition ${
                mode === 'signin' ? 'bg-bg-card text-ink shadow-sm' : 'text-ink-faint hover:text-ink'
              }`}
            >
              Connexion
            </button>
            <button
              onClick={() => { setMode('signup'); setError(null); setNotice(null); }}
              className={`flex-1 rounded-md py-2 text-sm font-semibold transition ${
                mode === 'signup' ? 'bg-bg-card text-ink shadow-sm' : 'text-ink-faint hover:text-ink'
              }`}
            >
              Créer un compte
            </button>
          </div>

          <form onSubmit={submit} className="space-y-4">
            {/* Email */}
            <div>
              <label className="label-cap mb-1.5 block">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@example.com"
                  className="input-base w-full pl-10"
                  autoComplete="email"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="label-cap mb-1.5 block">Mot de passe</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input-base w-full pl-10 pr-10"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink transition"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {notice && (
              <div className="rounded-lg border border-brand/30 bg-brand/10 px-3 py-2 text-sm text-ink-muted">
                {notice}
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-accent-red/30 bg-accent-red/10 px-3 py-2 text-sm text-accent-red">
                {error}
              </div>
            )}

            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy ? 'Veuillez patienter…' : mode === 'signin' ? 'Se connecter' : 'Créer mon compte'}
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-ink-faint leading-relaxed">
            {mode === 'signin'
              ? "Pas encore de compte ? "
              : 'Vous avez déjà un compte ? '}
            <button
              onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null); setNotice(null); }}
              className="text-brand hover:underline font-medium"
            >
              {mode === 'signin' ? 'Créer un compte' : 'Se connecter'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
