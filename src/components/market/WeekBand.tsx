import type { Week } from '@/weekSummary';
import { BAND_CLASS, pct, signed, up } from '@/components/market/SessionBand';
import BandIndices, { INDEX_HINT, INDEX_TILE } from '@/components/market/BandIndices';
import { MARKET_INDICES } from '@/marketIndices';
import Retry from '@/components/Retry';
import { FIRST, fr } from '@/format';

const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(...FIRST);
type Idx = Week['indices'][number];
/** Level and move over the week, in points (dollars for gold, euros for bitcoin). */
function level(i: Idx): string {
  const change = i.last - i.last / (1 + i.pct / 100);
  const unit = `\u00a0${MARKET_INDICES.find((x) => x.id === i.id)?.unit ?? 'pts'}`;
  const n = (v: number) => fr(v, i.last < 100 ? 2 : 0);
  return `${n(i.last)}${unit} · ${change >= 0 ? '+' : '−'}${n(Math.abs(change))}`;
}

/** Band of « Marché de la semaine »: what the placements did since Monday, the best and worst lines, the indices of the week. While it is read it keeps its height, so that the cards below do not jump. */
export default function WeekBand({ week, failed, hasLines, onPick }: { onPick: (id: string) => void; week: Week | null; failed: boolean; hasLines: boolean }) {
  const mine = week?.gain ?? week?.estimate ?? null;
  const best = week?.lines[0];
  const worst = week && week.lines.length > 1 ? week.lines[week.lines.length - 1] : undefined;
  const head = failed ? 'La semaine' : !week ? 'Lecture des cours de la semaine…'
    : `Ta semaine${week.monday && week.to ? ` · du ${day(week.monday)} au ${day(week.to)}` : ''}`;
  return (
    <section aria-label="La semaine" className={`${BAND_CLASS} ${!week && !failed ? 'min-h-[348px]' : ''}`}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <div className="text-[13px] text-[#e9dccd]" title={week?.from ? `Comparé à la clôture du ${day(week.from)}` : undefined}>{head}</div>
          {mine ? (
            <>
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className="font-display num text-[40px] font-semibold leading-tight tracking-tight sm:text-[46px]">{signed(mine.eur)}</span>
                {mine.pct !== null && <span className={`num text-[17px] font-medium ${up(mine.pct)}`}>{pct(mine.pct, 2)}</span>}
              </div>
              <div className="mt-0.5 text-[13px] text-[#e9dccd]"
                title={week?.gain ? 'D’après les jours notés par l’appli, ventes et dividendes compris.' : 'L’appli n’a pas de jour noté juste avant lundi : estimation sur tes lignes d’aujourd’hui, sans les achats et ventes de la semaine.'}>
                {week?.gain ? 'tes placements depuis lundi, sans compter l’argent ajouté' : 'tes placements depuis lundi (estimation sur tes lignes)'}
              </div>
            </>
          ) : <p className="mt-2 text-[13px] text-[#e9dccd]">{failed ? <>Les cours de la semaine n’ont pas pu être lus (connexion ou Yahoo Finance indisponible). <Retry onBand /></>
            : hasLines ? 'Les cours de tes lignes ne sont pas encore lus.' : 'Ajoute tes actions et tes ETF dans Investissements pour voir ta semaine ici.'}</p>}
        </div>
        {best && (
          <div className="num grid grid-cols-2 gap-x-8 text-[13px]">
            <div className="min-w-0" title={best.name}><div className="text-xs text-[#e9dccd]">Ta meilleure ligne</div><div className="max-w-[180px] truncate font-medium">{best.name}</div><div className={`text-[17px] font-medium ${up(best.pct)}`}>{pct(best.pct)}</div></div>
            {worst && <div className="min-w-0" title={worst.name}><div className="text-xs text-[#e9dccd]">Ta moins bonne</div><div className="max-w-[180px] truncate font-medium">{worst.name}</div><div className={`text-[17px] font-medium ${up(worst.pct)}`}>{pct(worst.pct)}</div></div>}
          </div>
        )}
      </div>
      {week && <BandIndices title="Les indices depuis lundi" hint={INDEX_HINT} empty="Les indices n’ont pas pu être lus pour l’instant." tile={(id) => {
        const i = week.indices.find((x) => x.id === id);
        return i && (
          <button type="button" onClick={() => onPick(id)} title={`Ouvrir le graphique : ${MARKET_INDICES.find((x) => x.id === id)?.short}`} className={`${INDEX_TILE} ${i.pct >= 0 ? 'border-[#9fdcb4]' : 'border-[#f2a99f]'}`}>
            <div className="truncate text-[13px] font-medium">{MARKET_INDICES.find((x) => x.id === id)?.short}</div>
            <div className={`text-[20px] font-semibold leading-tight ${up(i.pct)}`}>{pct(i.pct)}</div>
            <div className="text-[11px] leading-snug text-[#e0cfbd]">{level(i)}</div>
          </button>
        );
      }} />}
    </section>
  );
}
