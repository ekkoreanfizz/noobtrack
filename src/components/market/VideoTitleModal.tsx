import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import type { AppState } from '@/types';
import { seenKey, type FridayVideoItem, type StudiedTitle } from '@/useVideoTitles';
import { Modal } from '@/components/ui';
import Quotes from '@/components/resources/Quotes';
import type { Mention } from '@/textTitles';
import type { Post } from '@/useArticles';
import { TieBadge } from '@/components/resources/Tie';
import PriceChart from '@/components/analysis/PriceChart';
import LineSheetModal from '@/components/analysis/LineSheetModal';
import { asLine } from '@/components/analysis/Watchlist';
import { bigMoves } from '@/priceStats';
import { fetchPricesBatch } from '@/services/priceService';
import { markSeen } from '@/useSeen';
import { WATCH_KEY, type WatchItem } from '@/watchlist';
import { useLocalStorage } from '@/useLocalStorage';
import { eur, fr } from '@/format';

const step = 'inline-flex items-center gap-1 rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-3 py-1 text-[13px] font-medium text-ink hover:bg-bg-hover disabled:opacity-40';

/** Where a title is talked about: a video at its minute, or an article. */
export type Place = { id: string; label: string } & ({ video: FridayVideoItem; at: number; time: string; author: string } | { post: Post; m: Mention });
/** The Friday video as the only place (used in « Marché de la semaine » too). */
export const fridayPlace = (video: FridayVideoItem, t: StudiedTitle): Place => ({ id: seenKey(video, t), label: `Vidéo du vendredi · ${t.time}`, video, at: t.at, time: t.time, author: 'Vidéo du Podcast de la Bourse' });

/** Everything about a title in one window: the videos at its minute and the articles on the left, the app's own chart on the right. */
export default function VideoTitleModal({ titles, places, index, onIndex, state, set, onClose }: {
  titles: StudiedTitle[]; places: (t: StudiedTitle) => Place[]; index: number; onIndex: (i: number) => void; state: AppState; set: (fn: (p: AppState) => AppState) => void; onClose: () => void;
}) {
  const t = titles[index];
  const list = places(t);
  const [picked, setPicked] = useState<string | null>(null);
  const place = list.find((x) => x.id === picked) ?? list[0];
  const [sheet, setSheet] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [watch, setWatch] = useLocalStorage<WatchItem[]>(WATCH_KEY, []);
  const followed = watch.some((w) => w.symbol === t.symbol);
  const follow = () => { if (t.symbol && !followed) setWatch((w) => [...w, { symbol: t.symbol!, name: t.name, type: 'Action', added: new Date().toISOString().slice(0, 10) }]); };
  const link = !place ? '' : 'video' in place ? place.video.link : place.post.link;
  const key = place?.id ?? '';
  useEffect(() => { if (key) { markSeen(link); markSeen(key); } }, [link, key]);
  const last = t.pts?.[t.pts.length - 1];
  const unit = t.currency === 'EUR' ? '\u00a0€' : t.currency === 'USD' ? '\u00a0$' : '';
  const go = (i: number) => { setNote(null); setPicked(null); onIndex(i); };
  const full = async () => {
    if (!t.symbol) return;
    setNote('Ouverture de la fiche…');
    try {
      const q = (await fetchPricesBatch([{ ticker: t.symbol }])).get(t.symbol.toUpperCase());
      if (!q?.price) throw new Error('no price');
      setNote(null); setSheet(q.price);
    } catch { setNote('Le cours n’a pas pu être lu (connexion). Réessaie plus tard.'); }
  };
  if (sheet !== null && t.symbol) {
    return <LineSheetModal line={asLine({ symbol: t.symbol, name: t.name, type: 'Action', added: '' }, sheet)} dividend={null} state={state} set={set} accountName="Analyse"
      subtitle={`${t.symbol} · cours ${eur(sheet)}`} onClose={() => setSheet(null)} />;
  }
  return (
    <Modal open onClose={onClose} title={t.name} maxWidth="max-w-[min(1480px,calc(96vw/var(--ui-zoom,1)))]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-ink-muted">{t.symbol ?? 'Code non reconnu'}{last ? ` · dernier cours ${fr(last.close, 2)}${unit}` : ''}</p>
        <div className="flex items-center gap-2">
          <button type="button" className={step} disabled={index === 0} onClick={() => go(index - 1)}><ChevronLeft size={14} />Précédent</button>
          <span className="num text-[13px] text-ink-muted">{index + 1} / {titles.length}</span>
          <button type="button" className={step} disabled={index === titles.length - 1} onClick={() => go(index + 1)}>Suivant<ChevronRight size={14} /></button>
        </div>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="lg:sticky lg:top-16">
          {list.length > 1 && (
            <div className="mb-2.5 flex flex-wrap gap-1.5">{list.map((x) => <button key={x.id} type="button" aria-pressed={x === place} onClick={() => setPicked(x.id)} className={`num rounded-full border-[1.5px] px-3 py-1 text-[12.5px] ${x === place ? 'border-brand bg-brand font-semibold text-on-brand' : 'border-line bg-bg-card font-medium text-ink hover:bg-bg-hover'}`}>{x.label}</button>)}</div>
          )}
          {place && 'video' in place && <iframe key={place.id} className="aspect-video w-full rounded-xl border-[1.5px] border-line bg-black" title={place.label} referrerPolicy="strict-origin-when-cross-origin"
            src={`https://www.youtube-nocookie.com/embed/${place.video.videoId}?start=${place.at}&rel=0`} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />}
          {place && 'post' in place && <Quotes post={place.post} m={place.m} />}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            {place && 'video' in place && <a href={`https://www.youtube.com/watch?v=${place.video.videoId}&t=${place.at}s`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand hover:underline">YouTube <ExternalLink size={12} /></a>}
            {t.symbol && <button type="button" onClick={full} className="btn-primary rounded-full py-1.5 text-[13px]">Fiche complète</button>}
            {t.mine && <TieBadge tie="mine" />}
            {t.symbol && !t.mine && <button type="button" onClick={follow} disabled={followed} className={step}>{followed ? '✓ Dans ta watchlist' : '+ Suivre ce titre'}</button>}
          </div>
          {note && <p className="mt-2 text-[13px] text-ink-muted">{note}</p>}
          <p className="mt-2.5 text-[11.5px] text-ink-faint">{place && 'video' in place ? `${place.author}, par le lecteur officiel de YouTube. Le graphique et ses zones sont ceux de Noobtrack : ils peuvent différer.` : 'Phrases reprises telles quelles, à lire dans leur contexte.'}</p>
        </div>
        <div className="min-w-0">
          {t.pts && t.symbol ? <PriceChart key={t.symbol} pts={t.pts} symbol={t.symbol} ccyNote={t.currency === 'EUR' ? '' : ' (devise de cotation)'} unit={unit} moves={bigMoves(t.pts).filter((m) => m.index >= t.pts!.length - 126)} />
            : <p className="rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Le cours de ce titre n’a pas été trouvé sur Yahoo Finance.</p>}
        </div>
      </div>
    </Modal>
  );
}
