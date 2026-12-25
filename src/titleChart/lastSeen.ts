import bundled from '../../resumes.json';
import { videoOf } from '@/titleChart/videoZones';

const CHANNEL = 'Le Podcast de la Bourse', RECENT = 60 * 864e5;

/** The last public video of the Podcast de la Bourse that goes through a title, with the minute when it is known; null when none is less than two months old. */
export function lastSeen(symbol: string, now = Date.now()): { date: string; url?: string } | null {
  const drawn = videoOf(symbol), told = bundled.filter((v) => v.channel === CHANNEL).flatMap((v) => (v.titles ?? []).filter((t) => t.symbol === symbol).map((t) => ({ date: v.date, video: v.id, at: t.at })));
  const last = [...told, ...(drawn ? [{ date: drawn.date, video: drawn.video, at: drawn.at }] : [])].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!last || now - Date.parse(last.date) > RECENT) return null;
  return { date: last.date, url: last.video && `https://www.youtube.com/watch?v=${last.video}${last.at ? `&t=${last.at}s` : ''}` };
}
