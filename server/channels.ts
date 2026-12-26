import { decode, feedAllowed } from './feeds';

/**
 * POST /api/chaine { url }     → { name, id } (a YouTube channel) | { name, feed } (a Substack) | { error }
 * POST /api/vignette { id }    → { image } (the picture of a video, as data: the page itself never contacts YouTube for it) | { error }
 * Only channel pages, Substack feeds and video pictures are read: the app never fetches an address typed freely.
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Noobtrack';
const CHANNEL_RE = /^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/(@[\p{L}\p{N}._·-]{1,60}|channel\/UC[\w-]{22}|(?:c|user)\/[\p{L}\p{N}._-]{1,100})(?:[/?#].*)?$/iu;
const SUBSTACK_RE = /^(?:https?:\/\/)?([a-z0-9-]{1,63})\.substack\.com(?:[/?#].*)?$/i;

/** « youtube.com/@nom », « @nom » or a Substack address → the page to read (null: something else). */
export function personPage(input: string): { kind: 'youtube' | 'substack'; url: string } | null {
  let t = input.trim();
  try { t = decodeURIComponent(t); } catch { /* kept as typed */ }
  const s = t.match(SUBSTACK_RE);
  if (s && s[1].toLowerCase() !== 'www') return { kind: 'substack', url: `https://${s[1].toLowerCase()}.substack.com/feed` };
  const y = (t.startsWith('@') ? `youtube.com/${t}` : t).match(CHANNEL_RE);
  return y ? { kind: 'youtube', url: `https://www.youtube.com/${encodeURI(y[1])}` } : null;
}

/** Name and id written in a channel's page. */
export function readChannel(html: string): { name: string; id: string } | null {
  const id = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/)?.[1] ?? html.match(/"externalId":"(UC[\w-]{22})"/)?.[1];
  const name = html.match(/<meta property="og:title" content="([^"]+)"/)?.[1];
  return id && name ? { id, name: decode(name).trim().slice(0, 80) } : null;
}

async function read(url: string, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(url, { signal: AbortSignal.timeout(12000), headers: { 'User-Agent': UA, ...headers } });
}

export async function handleChannel(input: unknown): Promise<{ status: number; json: unknown }> {
  const page = personPage(String((input as { url?: unknown } | null)?.url ?? '').slice(0, 300));
  if (!page) return { status: 200, json: { error: 'Colle l’adresse d’une chaîne YouTube (youtube.com/@nom) ou d’un Substack (nom.substack.com).' } };
  const unread = { status: 200, json: { error: `${page.kind === 'youtube' ? 'YouTube' : 'Substack'} n’a pas pu être lu pour l’instant. Réessaie dans quelques minutes.` } };
  try {
    // SOCS=CAI: optional cookies refused, otherwise YouTube answers with its cookie question in place of the channel.
    const resp = await read(page.url, page.kind === 'youtube' ? { Cookie: 'SOCS=CAI', 'Accept-Language': 'fr' } : {});
    if (resp.status === 404) return { status: 200, json: { error: page.kind === 'youtube' ? 'Cette chaîne n’existe pas sur YouTube. Vérifie l’adresse.' : 'Ce Substack n’existe pas. Vérifie l’adresse.' } };
    if (!resp.ok) return unread;
    const text = await resp.text();
    if (page.kind === 'youtube') { const c = readChannel(text); return c ? { status: 200, json: c } : unread; }
    if (!feedAllowed(page.url) || !/<rss[\s>]/.test(text)) return unread;
    const name = decode(text.match(/<channel>\s*<title>([\s\S]*?)<\/title>/)?.[1] ?? '').trim().slice(0, 80);
    return { status: 200, json: { name: name || page.url.slice(8).split('.')[0], feed: page.url } };
  } catch { return unread; }
}

export async function handleThumb(input: unknown): Promise<{ status: number; json: unknown }> {
  const id = String((input as { id?: unknown } | null)?.id ?? '');
  if (!/^[\w-]{11}$/.test(id)) return { status: 400, json: { error: 'Vidéo inconnue.' } };
  try {
    const resp = await read(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`);
    const type = resp.headers.get('content-type') ?? '';
    const data = Buffer.from(await resp.arrayBuffer());
    if (!resp.ok || !/^image\/(jpeg|webp|png)$/.test(type) || data.length > 500_000) return { status: 200, json: { error: 'Image non disponible.' } };
    return { status: 200, json: { image: `data:${type};base64,${data.toString('base64')}` } };
  } catch { return { status: 200, json: { error: 'Image non disponible.' } }; }
}
