import { APP_NAME } from '@/vault/password';

type Saved = new (data: { id: string; password: string; name?: string }) => Credential;

/** Lets the browser (Edge, Chrome…) offer to keep the password and fill it next time. The page never reloads after
    opening, so the browser may not notice the form by itself. Refused or not possible: nothing changes. */
export function offerToRemember(password: string): void {
  const Password = (window as { PasswordCredential?: Saved }).PasswordCredential;
  if (!Password) return;
  try { navigator.credentials.store(new Password({ id: APP_NAME, password, name: APP_NAME })).catch(() => undefined); } catch { /* not possible here */ }
}
