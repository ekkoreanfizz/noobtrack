import { FIRST } from '@/format';
import type { ComputedPosition } from '@/positions';
import { cleanName } from '@/recap';

/** Public feeds read through /api/flux: Substack authors (« Mes lectures ») and a YouTube channel (« La vidéo du vendredi »). */
export interface FeedItem { title: string; link: string; date: string; text: string; image: string | null; videoId?: string }
export interface Author { name: string; url: string }
export const DEFAULT_AUTHORS: Author[] = [{ name: 'Marc Bond', url: 'https://marcbondinvest.substack.com/feed' }];
/**
 * A channel's own feed holds its last 15 uploads, shorts included: the weekly video leaves it in a few days.
 * YouTube's automatic playlists hold the long videos only (UULF + the channel id without « UC ») or the lives only (UULV).
 */
/** Le Podcast de la Bourse, long videos (channel UCThl4vA0pKxcCu8TCv5T1hQ, December 2026). */
export const FRIDAY_CHANNEL = { name: 'Le Podcast de la Bourse', url: 'https://www.youtube.com/feeds/videos.xml?playlist_id=UULFThl4vA0pKxcCu8TCv5T1hQ' };
/** Nicolas Chéron (@NCheron_bourse, lives of channel UCq0ziDwwrbypsReqS44bfJw, December 2026): « Point de marché », live one Tuesday in two. */
export const CHERON_CHANNEL = { name: 'Nicolas Chéron', url: 'https://www.youtube.com/feeds/videos.xml?playlist_id=UULVq0ziDwwrbypsReqS44bfJw' };

const cache = new Map<string, { at: number; p: Promise<FeedItem[]> }>();
/** Items of a feed (kept 30 minutes); throws with the server's sentence when it can't be read. */
export function fetchFeed(url: string): Promise<FeedItem[]> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < 30 * 60 * 1000) return hit.p;
  const p = fetch('/api/flux', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) })
    .then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`);
      return (j.items ?? []) as FeedItem[];
    });
  p.catch(() => cache.delete(url));
  cache.set(url, { at: Date.now(), p });
  return p;
}

/** « marcbondinvest.substack.com », a post's address or the feed itself → the feed address (null if not a Substack). */
export function substackFeed(input: string): string | null {
  const m = input.trim().toLowerCase().match(/^(?:https?:\/\/)?([a-z0-9-]{1,63})\.substack\.com(?:\/.*)?$/);
  return m ? `https://${m[1]}.substack.com/feed` : null;
}

/** The first lines of a post, cut on a word. */
export function excerpt(text: string, max = 320): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 40))}…`;
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
/** The user's lines named in a text: by their name (« Saint-Gobain ») or their code (« SGO », from SGO.PA). */
export function linesIn(text: string, positions: ComputedPosition[]): string[] {
  const T = ` ${norm(text).replace(/[^A-Z0-9]+/g, ' ')} `;
  const out = new Set<string>();
  for (const p of positions) {
    if (p.qty <= 0) continue;
    const name = cleanName(p.name);
    const code = norm(p.ticker.split(/[.:]/)[0]);
    const words = norm(name).replace(/[^A-Z0-9]+/g, ' ').trim();
    // A code of 2 letters or less is too short to be told apart from a word; a name must be a whole word.
    if ((code.length >= 3 && T.includes(` ${code} `)) || (words.length >= 4 && T.includes(` ${words} `))) out.add(name);
  }
  return [...out];
}

export interface Chapter { at: number; time: string; title: string }
/** Chapters written in a video's description (« 08:22 SAISONNALITÉ », « 1:01:44 SAN/SGO »). */
export function chaptersOf(description: string): Chapter[] {
  const out: Chapter[] = [];
  for (const line of description.split('\n')) {
    const m = line.replace(/[\u200b-\u200f\ufeff]/g, '').trim().match(/^\(?((?:\d{1,2}:)?\d{1,2}:\d{2})\)?\s*[-–—:]?\s*(.+)$/);
    if (!m) continue;
    const [h, mi, s] = m[1].split(':').map(Number).reverse().concat([0, 0]).slice(0, 3).reverse();
    out.push({ at: s + mi * 60 + h * 3600, time: m[1], title: m[2].trim() });
  }
  // A real table of contents starts at 0 and goes forward.
  return out.length >= 3 && out.every((c, i) => i === 0 || c.at > out[i - 1].at) ? out : [];
}

/** The latest long video with a table of contents (the weekly one, not the short clips). */
export function weeklyVideo(items: FeedItem[]): (FeedItem & { chapters: Chapter[] }) | null {
  for (const it of items) {
    const chapters = chaptersOf(it.text);
    if (chapters.length >= 8) return { ...it, chapters };
  }
  return null;
}

/** The latest « Point de marché » of Nicolas Chéron (its table of contents has only a few parts). */
export function marketPointVideo(items: FeedItem[]): (FeedItem & { chapters: Chapter[] }) | null {
  for (const it of items) {
    if (!/^point de march/i.test(it.title)) continue;
    const chapters = chaptersOf(it.text);
    if (chapters.length) return { ...it, chapters };
  }
  return null;
}

/** Chapter title made readable: « ASML/SAF/TTE » → « ASML · SAF · TTE », « RÉCAP ÉCO » → « Récap éco ». */
export function chapterLabel(title: string): string {
  const t = title.replace(/\s*\/\s*/g, ' · ');
  return /\s·\s/.test(t) ? t : t.charAt(0) + t.slice(1).toLowerCase();
}

export const isRecent = (iso: string, days = 7) => {
  const d = new Date(iso).getTime();
  return Number.isFinite(d) && Date.now() - d < days * 86400000;
};
export const feedDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' }).replace(...FIRST);
};
