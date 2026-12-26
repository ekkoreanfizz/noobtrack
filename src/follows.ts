import { DEFAULT_AUTHORS, type Author } from '@/feeds';
import { store } from '@/store';

/** The YouTube channels followed in « Ressources » (Substack authors have their own list, `AUTHORS_KEY`). */
export interface Channel { name: string; /** « UC… » */ id: string }
export const CHANNELS_KEY = 'noobtrack-chaines';
export const AUTHORS_KEY = 'noobtrack-lectures';
/** Ids checked on YouTube in December 2026. */
export const PODCAST: Channel = { name: 'Le Podcast de la Bourse', id: 'UCThl4vA0pKxcCu8TCv5T1hQ' };
export const CHERON: Channel = { name: 'Nicolas Chéron', id: 'UCq0ziDwwrbypsReqS44bfJw' };
const TRADOSAURE: Channel = { name: 'Tradosaure', id: 'UClSImOiHLLq8OyLYplqGY6w' };

/** Ideas offered to everyone: nothing is followed before a click. */
export const IDEAS: { name: string; what: string; more: string; channel?: Channel; author?: Author }[] = [
  { name: PODCAST.name, what: 'Vidéos YouTube · analyse d’actions, souvent le vendredi', more: 'Avec résumé écrit', channel: PODCAST },
  { name: CHERON.name, what: 'Vidéos YouTube · point de marché, un mardi sur deux', more: 'Avec résumé écrit du point de marché', channel: CHERON },
  { name: TRADOSAURE.name, what: 'Vidéos YouTube · or, ETF et indices, presque tous les jours', more: 'Vidéo et ses parties', channel: TRADOSAURE },
  { name: 'Marc Bond', what: 'Articles Substack · point hebdo', more: 'Une partie réservée à ses abonnés', author: DEFAULT_AUTHORS[0] },
];

/**
 * Written once. Whoever already used « Ressources » (videos opened, authors chosen, transcripts pasted) keeps what the page
 * showed before channels could be chosen; for the others the lists start empty.
 */
export function startFollows() {
  if (store.getItem(CHANNELS_KEY) != null) return;
  const used = ['noobtrack-vus', AUTHORS_KEY, 'noobtrack-transcriptions'].some((k) => store.getItem(k) != null);
  try {
    if (store.getItem(AUTHORS_KEY) == null) store.setItem(AUTHORS_KEY, JSON.stringify(used ? DEFAULT_AUTHORS : []));
    store.setItem(CHANNELS_KEY, JSON.stringify(used ? [PODCAST, CHERON] : []));
  } catch { /* storage full: asked again at the next launch */ }
}
