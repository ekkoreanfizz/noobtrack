import { FIRST, isoLocal } from '@/format';
import { useState } from 'react';
import Unfold from '@/components/Unfold';
import Loading from '@/components/Loading';
import { DASH_FRAME, DashTitle } from '@/components/dashboard/DashCard';
import { MARKET_INDICES } from '@/marketIndices';
import { editionName, isMorning, newsNote, type NewsItem, type Trend } from '@/scores';
import { useDayNews } from '@/useScores';

const FRAME = `${DASH_FRAME} px-6 py-4`;
const longDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(...FIRST);

function Items({ items }: { items: NewsItem[] }) {
  return (
    <div className="news-items grid gap-x-8">
      {items.map((n) => (
        <article key={n.url + n.title} className="border-b border-line py-2 last:border-0">
          <h3 className="text-sm font-semibold text-ink">{n.title}</h3>
          <p className="mt-0.5 text-[13px] leading-snug text-ink-muted">{n.text} <a href={n.url} target="_blank" rel="noreferrer" title={`Source : ${n.source}`} className="whitespace-nowrap text-xs underline decoration-line-strong underline-offset-2 hover:text-ink">{n.source}</a></p>
        </article>
      ))}
    </div>
  );
}

/** « L’actualité du jour »: written each morning and each evening, from sources that are named and linked (actualite.json). Opens on the last one; the one before is a click away. */
export function DayNewsCard() {
  const { data, failed, retry } = useDayNews();
  const [more, setMore] = useState(false);
  const [before, setBefore] = useState(false);
  const other = data?.other ?? null, shown = before && other ? other : data;
  const note = data && newsNote(data, new Date());
  const both = data && other ? (`${data.date}${isMorning(data) ? 0 : 1}` > `${other.date}${isMorning(other) ? 0 : 1}` ? [other, data] : [data, other]) : [];
  return (
    <section className={FRAME} aria-label="L’actualité du jour">
      <DashTitle title="L’actualité du jour" right={shown && <span className="text-xs text-ink-muted">écrite le {longDay(shown.date)}{shown.time && ` à ${shown.time}`}</span>} />
      {both.length > 0 && (
        <div role="group" aria-label="Quelle actualité" className="mt-3 inline-flex gap-1 rounded-full bg-bg-hover p-[3px]">
          {both.map((e) => <button key={e.date + e.time} type="button" aria-pressed={e === shown} onClick={() => setBefore(e === other)}
            className={`rounded-full px-3.5 py-1 text-[13px] font-medium ${e === shown ? 'bg-brand text-on-brand' : 'text-ink-muted hover:text-ink'}`}>{editionName(e, isoLocal(new Date()))}</button>)}
        </div>
      )}
      {!data || !shown ? (failed
        ? <p className="mt-3 text-[13px] text-ink-muted">L’actualité n’a pas pu être lue (connexion). <button type="button" onClick={retry} className="font-medium text-brand hover:underline">Réessayer</button></p>
        : <Loading text="Lecture de l’actualité…" className="mt-3" />) : (
        <>
          {note && <p className="mt-3 text-[13px] text-ink-muted">{note}</p>}
          <p className="mt-3 text-[13.5px] text-ink"><b className="font-medium">{shown.title}.</b> {shown.summary}</p>
          <Items items={shown.day} />
          {data.background.length > 0 && <button type="button" aria-expanded={more} onClick={() => setMore((v) => !v)} className="mt-3 text-[13px] font-medium text-brand hover:underline">{more ? 'Masquer' : 'Voir'} ce qui pèse en ce moment</button>}
          {more && <Items items={data.background} />}
        </>
      )}
    </section>
  );
}

const WORD: Record<string, [string, string]> = { '1': ['haussier', 'bg-gain/15 text-gain'], '0': ['neutre', 'bg-bg-hover text-ink-muted'], '-1': ['baissier', 'bg-accent-red/10 text-accent-red'] };
function Pill({ t, label }: { t: Trend; label: string }) {
  const [word, tone] = WORD[String(t)];
  return <td className="px-1 py-1.5 text-center"><span title={`${label} : ${word}`} className={`inline-block min-w-[74px] rounded-full px-2 py-0.5 text-[12.5px] font-medium ${tone}`}>{word}</span></td>;
}

/** The name of an index, which opens its chart when the app can read it. */
function IndexName({ name, onPick }: { name: string; onPick: (id: string) => void }) {
  const id = MARKET_INDICES.find((x) => x.short === name)?.id;
  return id ? <button type="button" onClick={() => onPick(id)} title={`Ouvrir le graphique : ${name}`} className="font-medium hover:underline">{name}</button> : <>{name}</>;
}

/** « La tendance des indices »: short, medium and long term in one word each, folded behind « Voir ». Hidden while it is not read: the news card says why. */
export function IndexTrendsCard({ onPick }: { /** Opens the chart of an index the app can read. */ onPick: (id: string) => void }) {
  const { data } = useDayNews();
  const [open, setOpen] = useState(false);
  if (!data?.indices.length) return null;
  return (
    <section className={FRAME} aria-label="La tendance des indices">
      <DashTitle title="La tendance des indices" right={<button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="text-[13px] font-medium text-brand hover:underline">{open ? 'Masquer' : 'Voir ›'}</button>} />
      <Unfold open={open}><div className="mt-2 overflow-x-auto">
        <p className="mb-1 text-xs text-ink-muted">Un constat, pas une prévision.</p>
        <table className="w-full text-[13.5px]">
          <thead><tr className="text-xs text-ink-muted"><th className="py-1 text-left font-medium">Indice</th>
            <th className="font-medium" title="Le cours face à ses moyennes de 7 et 20 séances">Court terme</th><th className="font-medium" title="Le cours face à sa moyenne de 10 semaines, et le sens de cette moyenne">Moyen terme</th><th className="font-medium" title="Le cours face à sa moyenne de 10 mois, et le sens de cette moyenne">Long terme</th></tr></thead>
          <tbody>{data.indices.map((i) => (
            <tr key={i.name} className="border-t border-line"><th scope="row" className="py-1.5 pr-3 text-left font-medium text-ink"><IndexName name={i.name} onPick={onPick} /> <span className="font-normal text-ink-muted">{i.place}</span></th>
              <Pill t={i.short} label="Court terme" /><Pill t={i.mid} label="Moyen terme" /><Pill t={i.long} label="Long terme" /></tr>
          ))}</tbody>
        </table>
      </div></Unfold>
    </section>
  );
}
