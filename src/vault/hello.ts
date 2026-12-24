import { fromBase64, randomBytes, toBase64 } from '@/vault/crypto';

/**
 * Windows Hello (face, fingerprint or PIN), through the browser: Windows keeps a passkey, and gives back the same
 * secret each time it is asked with the same value (« prf » extension). That secret opens the data. It never leaves
 * this computer. Older versions of Windows or of the browser do not give the secret: the password stays the way in.
 */
type Prf = { prf?: { results?: { first?: BufferSource } } };
const bytes = (b: BufferSource) => new Uint8Array(b instanceof ArrayBuffer ? b.slice(0) : (b.buffer as ArrayBuffer).slice(b.byteOffset, b.byteOffset + b.byteLength));

export async function helloAvailable(): Promise<boolean> {
  try { return typeof PublicKeyCredential !== 'undefined' && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
}

/** Asks Windows to recognise the person; the secret, or null when this computer cannot give one. */
export async function askHello(credential: string, salt: string): Promise<Uint8Array | null> {
  const got = await navigator.credentials.get({ publicKey: {
    challenge: randomBytes(32), rpId: location.hostname, userVerification: 'required', timeout: 60_000,
    allowCredentials: [{ type: 'public-key', id: fromBase64(credential), transports: ['internal'] }],
    extensions: { prf: { eval: { first: fromBase64(salt) } } } as AuthenticationExtensionsClientInputs,
  } }) as PublicKeyCredential | null;
  const first = (got?.getClientExtensionResults() as Prf | undefined)?.prf?.results?.first;
  return first ? bytes(first) : null;
}

/** Registers this app with Windows Hello. `vault` identifies the data: registering again replaces the former passkey. */
export async function registerHello(vault: string): Promise<{ credential: string; salt: Uint8Array; secret: Uint8Array } | null> {
  const salt = randomBytes(32);
  const made = await navigator.credentials.create({ publicKey: {
    challenge: randomBytes(32), rp: { id: location.hostname, name: 'Noobitracker' },
    user: { id: fromBase64(vault), name: 'Noobitracker', displayName: 'Noobitracker' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
    timeout: 60_000, extensions: { prf: { eval: { first: salt } } } as AuthenticationExtensionsClientInputs,
  } }) as PublicKeyCredential | null;
  if (!made) return null;
  const credential = toBase64(new Uint8Array(made.rawId));
  // Windows may say at this point that it cannot, and still give the secret when asked: only the answer counts.
  const secret = await askHello(credential, toBase64(salt));
  if (!secret) forgetHello(credential);
  return secret ? { credential, salt, secret } : null;
}

/** Tells Windows that this passkey is of no use any more (where the browser can). */
export function forgetHello(credential: string) {
  const P = PublicKeyCredential as unknown as { signalUnknownCredential?: (o: { rpId: string; credentialId: string }) => Promise<void> };
  const id = credential.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  P.signalUnknownCredential?.({ rpId: location.hostname, credentialId: id }).catch(() => {});
}

/** What went wrong, in words. */
export const helloError = (e: unknown): string => {
  const name = (e as Error)?.name;
  if (name === 'NotAllowedError' || name === 'AbortError') return 'Windows Hello a été annulé ou n’a pas répondu.';
  return 'Windows Hello n’a pas fonctionné sur ce PC. Ton mot de passe marche toujours.';
};
