import { useEffect, useMemo, useState } from 'react';
import { DEFAULT_AUTHORS, fetchFeed, type Author, type FeedItem } from '@/feeds';
import { isCut, readArticle, type OwnName, type TextRead } from '@/textTitles';
import { useLocalStorage } from '@/useLocalStorage';
import { plain, searchTitles } from '@/videoTitles';

export type Post = FeedItem & { author: string; /** Only its first lines are public. */ cut: boolean; pasted: boolean; /** From the pasted article, or from what the feed gives. */ read: TextRead };
/** What was read in the articles the user pasted, by link (not the article itself). */
const KEY = 'noobtrack-articles-lus';

/** The latest posts of the Substack authors followed, with their titles, themes and positions taken when the text is there. */
export function useArticles(own: OwnName[]) {
  const [authors, setAuthors] = useLocalStorage<Author[]>('noobtrack-lectures', DEFAULT_AUTHORS);
  const [saved, setSaved] = useLocalStorage<Record<string, TextRead>>(KEY, {});
  const [items, setItems] = useState<(FeedItem & { author: string })[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const sig = authors.map((a) => a.url).join('|');
  useEffect(() => {
    let live = true;
    setItems(null);
    Promise.all(authors.map((a) => fetchFeed(a.url).then((list) => ({ a, list }), () => ({ a, list: null })))).then((res) => {
      if (!live) return;
      setErrors(res.filter((r) => !r.list).map((r) => r.a.name));
      setItems(res.flatMap((r) => (r.list ?? []).slice(0, 12).map((i) => ({ ...i, author: r.a.name }))).sort((x, y) => new Date(y.date).getTime() - new Date(x.date).getTime()));
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  const posts: Post[] | null = useMemo(() => items?.map((i) => {
    const cut = !saved[i.link] && isCut(i.text), pasted = !!saved[i.link];
    return { ...i, cut, pasted, read: saved[i.link] ?? readArticle(i.text.replace(/read more\s*$/i, ''), own) };
  }) ?? null, [items, saved, own]);
  /** Number of titles found (0: nothing is kept). */
  const paste = (link: string, text: string) => {
    const read = readArticle(text, own);
    if (read.titles.length) setSaved((s) => Object.fromEntries([[link, read] as const, ...Object.entries(s).filter(([k]) => k !== link)].slice(0, 30)));
    return read.titles.length;
  };
  const forget = (link: string) => setSaved((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== link)));
  return { authors, setAuthors, posts, errors, paste, forget };
}

/** Names of an article that are not in the table: searched on Yahoo (exact name only), left out when there is none. */
export function useResolved(read: TextRead | null) {
  const [found, setFound] = useState<Record<string, string>>({});
  useEffect(() => {
    const unknown = (read?.titles ?? []).filter((t) => !t.symbol).slice(0, 12);
    if (!unknown.length) return;
    let live = true;
    searchTitles(unknown.map((t) => ({ label: t.label, symbol: null, at: 0, time: '' }))).then((f) => { if (live) setFound(f); });
    return () => { live = false; };
  }, [read]);
  return useMemo(() => {
    const seen = new Set<string>();
    return (read?.titles ?? []).flatMap((t) => {
      const symbol = t.symbol ?? found[plain(t.label)];
      if (!symbol || seen.has(symbol)) return [];
      seen.add(symbol);
      return [{ ...t, symbol }];
    });
  }, [read, found]);
}
