import { useState } from 'react';
import { Play } from 'lucide-react';
import VideoTitles from '@/components/market/VideoTitles';
import PartModal, { partKey } from '@/components/resources/PartModal';
import PasteBox from '@/components/resources/PasteBox';
import SourceHead from '@/components/resources/SourceHead';
import { chapterLabel, CHERON_CHANNEL } from '@/feeds';
import type { useMarketPoint } from '@/useMarketPoint';
import type { Tie } from '@/useMine';
import { useSeen } from '@/useSeen';
import type { StudiedTitle } from '@/useVideoTitles';

/** « Le point du mardi » (Nicolas Chéron), laid out like the Friday video: his parts, then the titles found in the pasted transcript. */
export default function MarketPointPanel({ point, tie, mine, onOpen }: { point: ReturnType<typeof useMarketPoint>; tie: (s: string | null) => Tie; mine: { symbol: string; name: string; tie: Tie }[]; onOpen: (t: StudiedTitle) => void }) {
  const { video, failed, titles, reading, pasted, paste, forget } = point;
  const [part, setPart] = useState<number | null>(null);
  const seen = useSeen();
  return (
    <>
      <SourceHead label="Le point du mardi" author={`${CHERON_CHANNEL.name} · en direct un mardi sur deux`} video={video} failed={failed} empty="Aucun « Point de marché » parmi les dernières vidéos publiées." titles={titles} onOpen={onOpen}>
        {video && (
          <div className="mt-4 grid gap-2.5 [grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr))]">
            {video.chapters.map((c, i) => (
              <button key={c.at} type="button" onClick={() => setPart(i)} title={`Lire ici à ${c.time}, à côté d’un graphique`} className="flex items-start gap-2.5 rounded-xl border-[1.5px] border-line px-3 py-2.5 text-left hover:bg-bg-hover">
                <Play size={13} className="mt-0.5 shrink-0 text-brand" fill="currentColor" />
                <span className="min-w-0"><span className="block text-[13px] font-semibold leading-snug text-ink">{chapterLabel(c.title)}</span><span className="num text-[12px] text-ink-muted">{c.time}{seen(partKey(video, c.at)) && <span className="font-semibold text-gain"> · ✓ vu</span>}</span></span>
              </button>
            ))}
          </div>
        )}
        {video && !pasted && (
          <div className="mt-4">
            <PasteBox title="Voir les titres dont il parle, avec la minute" label="Transcription de la vidéo" onPaste={paste} none="Aucun titre reconnu. Vérifie que les minutes (« 6:05 ») sont bien dans le texte copié."
              steps={[<>Ouvre <a href={video.link} target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">la vidéo sur YouTube</a>, déplie sa description et affiche la transcription.</>, 'Sélectionne tout le texte de la transcription, minutes comprises, et copie-le.', 'Colle-le ici : ses titres apparaissent comme pour la vidéo du vendredi.']} />
            <p className="mt-2 text-[12px] text-ink-muted">Pourquoi ? Son sommaire ne nomme pas les titres, contrairement à celui de la vidéo du vendredi.</p>
          </div>
        )}
      </SourceHead>
      {video && pasted && (
        <div>
          <VideoTitles video={video} titles={titles} reading={reading} tie={tie} heading="Les titres dont il parle" note="Repérés dans la transcription, à la première minute où il les cite. Clique pour l’écouter à côté du graphique." onOpen={onOpen} />
          <button type="button" onClick={forget} className="mt-2 text-[12.5px] font-semibold text-brand hover:underline">Coller une autre transcription</button>
        </div>
      )}
      {video && part !== null && <PartModal video={video} index={part} onIndex={setPart} mine={mine} onClose={() => setPart(null)} />}
    </>
  );
}
