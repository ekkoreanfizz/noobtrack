import { useState } from 'react';
import type { AppState } from '@/types';
import Readings from '@/components/Readings';
import ResourcesBand from '@/components/market/ResourcesBand';
import TuesdayPoint from '@/components/market/TuesdayPoint';
import VideoTitles from '@/components/market/VideoTitles';
import VideoTitleModal from '@/components/market/VideoTitleModal';
import { useVideoTitles, type StudiedTitle } from '@/useVideoTitles';

/** « Ressources »: the Friday video with the titles studied in it, the Tuesday market point, the readings. Public feeds, no AI. */
export default function Resources({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const { video, failed, titles, reading } = useVideoTitles(state);
  const [open, setOpen] = useState<number | null>(null);
  const show = (t: StudiedTitle) => setOpen(titles.indexOf(t));
  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-4">
      <div>
        <h1 className="font-display text-[22px] font-semibold text-ink">Ressources</h1>
        <p className="text-[13px] text-ink-muted">La vidéo du vendredi et ses titres, le point de marché du mardi et tes lectures.</p>
      </div>
      <ResourcesBand video={video} failed={failed} titles={titles} onOpen={show} />
      {video && <VideoTitles video={video} titles={titles} reading={reading} onOpen={show} />}
      <div className="grid items-start gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(440px,100%),1fr))]">
        <TuesdayPoint />
        <Readings state={state} />
      </div>
      {video && open !== null && titles[open] && <VideoTitleModal video={video} titles={titles} index={open} onIndex={setOpen} state={state} set={set} onClose={() => setOpen(null)} />}
    </div>
  );
}
