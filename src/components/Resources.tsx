import type { AppState } from '@/types';
import FridayVideo from '@/components/FridayVideo';
import Readings from '@/components/Readings';
import VideoTitles from '@/components/market/VideoTitles';

/** « Ressources »: the Friday video with the titles studied in it, the Tuesday market point, the readings. Public feeds, no AI. */
export default function Resources({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-4">
      <div>
        <h1 className="font-display text-[22px] font-semibold text-ink">Ressources</h1>
        <p className="text-[13px] text-ink-muted">La vidéo du vendredi et ses titres, le point de marché du mardi et tes lectures.</p>
      </div>
      <VideoTitles state={state} set={set} />
      <div className="grid items-start gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(440px,100%),1fr))]">
        <FridayVideo state={state} kind="mardi" />
        <Readings state={state} />
      </div>
    </div>
  );
}
