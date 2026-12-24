import { newRescueKey, openWithPassword, wrapHello, wrapPassword, wrapRescue } from '@/vault/crypto';
import { forgetHello, registerHello } from '@/vault/hello';
import { changeHead, dataKey, headNow } from '@/vault/session';

/** The ways of opening the app, changed while it is open. */
export const setPassword = async (password: string) => changeHead({ pass: await wrapPassword(dataKey(), password) });

/** False when `current` is not today's password. */
export async function changePassword(current: string, next: string): Promise<boolean> {
  if (!(await openWithPassword(headNow()!, current))) return false;
  await setPassword(next);
  return true;
}

/** A new recovery key; the former one opens nothing any more. */
export async function renewRescue(key = newRescueKey()): Promise<string> {
  await changeHead({ rescue: await wrapRescue(dataKey(), key), rescueAt: new Date().toISOString().slice(0, 10) });
  return key;
}

/** False when this computer cannot open the app with Windows Hello. */
export async function turnOnHello(): Promise<boolean> {
  const made = await registerHello(headNow()!.id);
  if (!made) return false;
  await changeHead({ hello: await wrapHello(dataKey(), made.secret, made.credential, made.salt) });
  return true;
}
export async function turnOffHello(): Promise<void> {
  const old = headNow()?.hello?.credential;
  await changeHead({ hello: undefined });
  if (old) forgetHello(old);
}
