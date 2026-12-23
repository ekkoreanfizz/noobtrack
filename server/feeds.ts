/**
 * POST /api/flux { url }
 * Reads a public feed for « Mes lectures » (a Substack: https://<nom>.substack.com/feed) and « La vidéo
 * du vendredi » (a YouTube channel: https://www.youtube.com/feeds/videos.xml?channel_id=UC…, or its long videos / lives: playlist_id=UULF… / UULV…).
 *   → { items: [{ title, link, date, text, image, videoId? }] } | { error }
 * Only these two kinds of address are read: the app never fetches an address typed freely.
 */
const SUBSTACK_RE = /^https:\/\/([a-z0-9-]{1,63})\.substack\.com\/feed$/;
const YOUTUBE_RE = /^https:\/\/www\.youtube\.com\/feeds\/videos\.xml\?(?:channel_id=UC|playlist_id=UUL[FV])[A-Za-z0-9_-]{22}$/;
const MAX_ITEMS = 20;
const MAX_TEXT = 12000;
/** An article is kept whole: the page reads its titles and themes in it. */
const MAX_ARTICLE = 120000;

export interface FeedItem { title: string; link: string; date: string; text: string; image: string | null; videoId?: string }

export const feedAllowed = (url: string) => SUBSTACK_RE.test(url) || YOUTUBE_RE.test(url);

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: '\u00a0' };
export function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    });
}

/** Text of an HTML piece: tags removed, paragraphs kept as line breaks. */
export function htmlText(html: string): string {
  return decode(decode(html)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/(p|div|h[1-6]|li|blockquote)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ''))
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

const tag = (block: string, name: string) => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1] : '';
};
const attr = (block: string, name: string, a: string) => {
  const m = block.match(new RegExp(`<${name}\\s[^>]*${a}="([^"]+)"`, 'i'));
  return m ? decode(m[1]) : null;
};

/** Items of an RSS (Substack) or Atom (YouTube) feed, newest first as the feed gives them. */
export function parseFeed(xml: string): FeedItem[] {
  const atom = /<entry[\s>]/.test(xml);
  const blocks = xml.match(atom ? /<entry[\s>][\s\S]*?<\/entry>/g : /<item[\s>][\s\S]*?<\/item>/g) ?? [];
  return blocks.slice(0, MAX_ITEMS).map((b) => {
    const title = htmlText(tag(b, 'title'));
    if (atom) {
      const videoId = decode(tag(b, 'yt:videoId')).trim();
      return {
        title, videoId,
        link: attr(b, 'link', 'href') ?? (videoId ? `https://www.youtube.com/watch?v=${videoId}` : ''),
        date: decode(tag(b, 'published')).trim(),
        text: decode(tag(b, 'media:description')).trim().slice(0, MAX_TEXT),
        image: attr(b, 'media:thumbnail', 'url'),
      };
    }
    const content = tag(b, 'content:encoded') || tag(b, 'description');
    const img = decode(content).match(/<img[^>]+src="([^"]+)"/i);
    return {
      title,
      link: decode(tag(b, 'link')).trim(),
      date: decode(tag(b, 'pubDate')).trim(),
      text: htmlText(content).slice(0, MAX_ARTICLE),
      image: attr(b, 'enclosure', 'url') ?? (img ? decode(img[1]) : null),
    };
  }).filter((i) => i.title && /^https:\/\//.test(i.link));
}

export async function handleFeed(input: unknown): Promise<{ status: number; json: unknown }> {
  const url = String((input as { url?: unknown } | null)?.url ?? '').trim();
  if (!feedAllowed(url)) return { status: 400, json: { error: 'Adresse non prise en charge (un Substack ou une chaîne YouTube).' } };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const resp = await fetch(url, { signal: controller.signal, headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Noobtrack', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' } });
    if (!resp.ok) return { status: 200, json: { error: `Le site a répondu ${resp.status}.` } };
    const xml = await resp.text();
    return { status: 200, json: { items: parseFeed(xml.slice(0, 8_000_000)) } };
  } catch {
    return { status: 200, json: { error: 'Le flux n’a pas pu être lu (connexion ou site indisponible).' } };
  } finally {
    clearTimeout(timer);
  }
}
