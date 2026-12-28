/**
 * One reading at Yahoo, asked again when it drags. Seen on 28/12/2026 on a home connection: a title answers in 0.1 s, but among
 * several asked together one or two stay without an answer for 4 to 10 s, and the page waits for the slowest. So:
 * - at most 4 first tries at once, which leaves connections already open to use again;
 * - without an answer after 1.2 s, then 2.5 s and 4.5 s, the same page is asked once more: the first answer wins.
 */
export interface Answer { ok: boolean; status: number; data: unknown }
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36', Accept: 'application/json' };
const AGAIN = [1200, 2500, 4500], AT_ONCE = 4;

let busy = 0;
const waiting: (() => void)[] = [];
const enter = () => (busy < AT_ONCE ? (busy++, Promise.resolve()) : new Promise<void>((r) => waiting.push(r)));
const leave = () => { const next = waiting.shift(); if (next) next(); else busy--; };

/** Fails after `limit` ms without any answer. An answer « not found » is an answer: `ok` tells it. */
export async function askYahoo(url: string, limit = 8000): Promise<Answer> {
  await enter();
  let inside = true;
  const out = () => { if (inside) { inside = false; leave(); } };
  const all = new AbortController(), timers: ReturnType<typeof setTimeout>[] = [];
  const once = async (): Promise<Answer> => {
    const r = await fetch(url, { signal: all.signal, headers: HEADERS }), text = await r.text();
    let data: unknown = null;
    try { data = JSON.parse(text); } catch { if (r.ok) throw new Error('réponse illisible'); }
    return { ok: r.ok, status: r.status, data };
  };
  try {
    return await new Promise<Answer>((resolve, reject) => {
      let running = 0, last: unknown = null;
      const go = () => { running++; once().then(resolve, (e) => { last = e; if (!--running) reject(last); }); };
      go();
      // A title that drags gives its place to the next one.
      AGAIN.filter((ms) => ms < limit).forEach((ms) => timers.push(setTimeout(() => { out(); go(); }, ms)));
      timers.push(setTimeout(() => reject(new Error('timeout')), limit));
    });
  } finally { timers.forEach(clearTimeout); all.abort(); out(); }
}
