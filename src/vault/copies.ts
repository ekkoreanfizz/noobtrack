import { asText } from '@/vault/session';
import { isSealed, open, seal, type Head } from '@/vault/crypto';

const same = (a: Head, b: Head) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The copies of « donnees › copies »: those made before the password are encrypted, and those of this app follow its
 * current password. Each one is checked before it replaces the readable file.
 */
export async function protectCopies(key: Uint8Array, head: Head): Promise<void> {
  const names = (await (await fetch('/api/copies', { cache: 'no-store' })).json()).noms as string[];
  for (const name of names) {
    const url = `/api/copies?nom=${encodeURIComponent(name)}`;
    const data = (await (await fetch(url, { cache: 'no-store' })).json()).data as Record<string, unknown> | null;
    if (!data || typeof data !== 'object') continue;
    let next;
    if (isSealed(data)) {
      if (data.head.id !== head.id || same(data.head, head)) continue;
      next = { ...data, head };
    } else {
      const values = asText(data);
      if (!Object.keys(values).length) continue;
      next = seal(values, key, head);
      if (JSON.stringify(open(next, key)) !== JSON.stringify(values)) continue;
    }
    await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: next }) });
  }
}
