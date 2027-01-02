/**
 * POST /api/scores → scores.json | { error }        the scores of about 1 260 large companies
 * POST /api/actualite → actualite.json | { error }  the day's news and the trend of the indices
 * POST /api/scpi → scpi.json | { error }            what a share of an SCPI is worth when sold, read each week (scripts/scpi-prices.mjs)
 * They are at the root of the project, written again each evening (the news on weekday mornings too) and read on GitHub, so that they show up without
 * updating the app. Fixed addresses: nothing about the user is sent.
 */
const BASE = 'https://raw.githubusercontent.com/ekkoreanfizz/noobtrack/main/';

async function read(file: string): Promise<{ status: number; json: unknown }> {
  try {
    const r = await fetch(`${BASE}${file}`, { signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'Noobtrack' } });
    if (!r.ok) return { status: 200, json: { error: `Le site a répondu ${r.status}.` } };
    return { status: 200, json: await r.json() };
  } catch {
    return { status: 200, json: { error: 'Le fichier n’a pas pu être lu.' } };
  }
}

export const handleScores = () => read('scores.json');
export const handleScpi = () => read('scpi.json');
export const handleDayNews = () => read('actualite.json');
