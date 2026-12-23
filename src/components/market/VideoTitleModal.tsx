import { useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import type { AppState } from '@/types';
import type { StudiedTitle } from '@/useVideoTitles';
import { Modal } from '@/components/ui';
import PriceChart, { pill } from '@/components/analysis/PriceChart';
import LineSheetModal from '@/components/analysis/LineSheetModal';
import { asLine } from '@/components/analysis/Watchlist';
import { bigMoves } from '@/priceStats';
import { fetchPricesBatch } from '@/services/priceService';
import { eur, fr } from '@/format';

const step = 'inline-flex items-center gap-1 rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-3 py-1 text-[13px] font-medium text-ink hover:bg-bg-hover disabled:opacity-40';

/** The official YouTube player at the minute of a title, next to the app's own chart of this title. */
export default function VideoTitleModal({ videoId, titles, index, onIndex, state, set, onClose }: {
  videoId: string; titles: StudiedTitle[]; index: number; onIndex: (i: number) => void; state: AppState; set: (fn: (p: AppState) => AppState) => void; onClose: () => void;
}) {
  const t = titles[index];
  const [sheet, setSheet] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [player, setPlayer] = useState(false);
  const image = t.image && !player ? t.image : null;
  const same = titles.filter((x) => x.at === t.at && x !== t);
  const last = t.pts?.[t.pts.length - 1];
  const unit = t.currency === 'EUR' ? '\u00a0€' : t.currency === 'USD' ? '\u00a0$' : '';
  const go = (i: number) => { setNote(null); setPlayer(false); onIndex(i); };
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
    <Modal open onClose={onClose} title={`${t.name} · dans la vidéo du vendredi`} maxWidth="max-w-[min(1480px,calc(96vw/var(--ui-zoom,1)))]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-ink-muted">{t.symbol ?? 'Code non reconnu'}{last ? ` · dernier cours ${fr(last.close, 2)}${unit}` : ''}{` · analysé à ${t.time}`}{same.length ? `, avec ${same.map((x) => x.name).join(', ')}` : ''}</p>
        <div className="flex items-center gap-2">
          <button type="button" className={step} disabled={index === 0} onClick={() => go(index - 1)}><ChevronLeft size={14} />Précédent</button>
          <span className="num text-[13px] text-ink-muted">{index + 1} / {titles.length}</span>
          <button type="button" className={step} disabled={index === titles.length - 1} onClick={() => go(index + 1)}>Suivant<ChevronRight size={14} /></button>
        </div>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="lg:sticky lg:top-16">
          {t.image && (
            <div className="mb-2 flex gap-1.5">
              <button type="button" className={pill(!player)} onClick={() => setPlayer(false)}>Son graphique</button>
              <button type="button" className={pill(player)} onClick={() => setPlayer(true)}>La vidéo à {t.time}</button>
            </div>
          )}
          {image ? <img src={image} alt={`Graphique de ${t.name} montré dans la vidéo`} className="w-full rounded-xl border-[1.5px] border-line" /> : (
            <iframe key={t.at} className="aspect-video w-full rounded-xl border-[1.5px] border-line bg-black" title={`La vidéo du vendredi à ${t.time}`} referrerPolicy="strict-origin-when-cross-origin"
                src={`https://www.youtube-nocookie.com/embed/${videoId}?start=${t.at}&rel=0`} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <a href={`https://www.youtube.com/watch?v=${videoId}&t=${t.at}s`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand hover:underline">Ouvrir sur YouTube à {t.time} <ExternalLink size={12} /></a>
            {t.symbol && <button type="button" onClick={full} className="btn-primary rounded-full py-1.5 text-[13px]">Fiche complète</button>}
          </div>
          {note && <p className="mt-2 text-[13px] text-ink-muted">{note}</p>}
          <p className="mt-2.5 text-[11.5px] text-ink-faint">{image ? 'Graphique du Podcast de la Bourse, repris de sa vidéo.' : 'Vidéo du Podcast de la Bourse, par le lecteur officiel de YouTube.'} À côté, le graphique de Noobtrack et ses propres zones : elles peuvent différer.</p>
        </div>
        <div className="min-w-0">
          {t.pts && t.symbol ? <PriceChart key={t.symbol} pts={t.pts} symbol={t.symbol} ccyNote={t.currency === 'EUR' ? '' : ' (devise de cotation)'} unit={unit} moves={bigMoves(t.pts).filter((m) => m.index >= t.pts!.length - 126)} />
            : <p className="rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Le cours de ce titre n’a pas été trouvé sur Yahoo Finance : seule la vidéo est disponible.</p>}
        </div>
      </div>
    </Modal>
  );
}
