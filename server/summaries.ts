/**
 * POST /api/resumes → { videos } | { error }
 * The written summaries of the videos (resumes.json at the root of the project), read on GitHub so that a new
 * one shows up without updating the app. One fixed address: nothing about the user is sent.
 */
const URL = 'https://raw.githubusercontent.com/ekkoreanfizz/noobtrack/main/resumes.json';

export async function handleSummaries(): Promise<{ status: number; json: unknown }> {
  try {
    const resp = await fetch(URL, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Noobtrack' } });
    if (!resp.ok) return { status: 200, json: { error: `Le site a répondu ${resp.status}.` } };
    const videos: unknown = await resp.json();
    return { status: 200, json: Array.isArray(videos) ? { videos } : { error: 'Résumés illisibles.' } };
  } catch {
    return { status: 200, json: { error: 'Les résumés n’ont pas pu être lus.' } };
  }
}
