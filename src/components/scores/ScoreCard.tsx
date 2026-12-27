import { FIRST } from '@/format';
import { useState, type ReactNode } from 'react';
import { useScores } from '@/useScores';
import { SCORE_HELP, companyPhrases, shortVerdict, type CompanyScore, type ScoreKey, type Source } from '@/scores';
import { ScoreBar, ScoreRing } from '@/components/scores/ScoreMarks';
import Help from '@/components/analysis/Help';

type Part = 'score' | 'move';
const SHOWN: ScoreKey[] = ['basics', 'growth', 'price', 'short'];
const long = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(...FIRST);
/** No line may start with « : » or « % ». */
const tied = (t: string) => t.replace(/ ([:;!?%])/g, '\u00a0$1');
const link = 'underline decoration-line-strong underline-offset-2 hover:text-ink';

/** The score of a title, null while it is read or without one (`symbol` null: not looked for). */
export function useScore(symbol: string | null): CompanyScore | null {
  const { data } = useScores();
  return (symbol && data?.list.find((x) => x.symbol === symbol.toUpperCase())) || null;
}

/** Top of the sheet: the score and one sentence. The price and the chart are said by their own tabs. */
export function ScoreLine({ score }: { score: CompanyScore }) {
  return (
    <section aria-label="Note de l’entreprise" className="flex max-w-[400px] shrink-0 items-center gap-2.5">
      <ScoreRing value={score.global} size={38} label="Note générale" />
      <p className="font-display text-[15px] font-semibold leading-tight text-ink">{shortVerdict(score.verdict)}<Help text={SCORE_HELP.global} /></p>
    </section>
  );
}

const Points = ({ title, tone, list }: { title: string; tone: string; list: string[] }) => (
  <div><h3 className="font-semibold" style={{ color: `rgb(var(${tone}))` }}>{title}</h3>
    {list.length ? <ul>{list.map((t) => <li key={t} className="relative mt-1.5 pl-3.5"><span aria-hidden="true" className="absolute left-0 top-[0.5em] h-1.5 w-1.5 rounded-full" style={{ background: `rgb(var(${tone}))` }} />{tied(t)}</li>)}</ul> : <p className="mt-1.5 text-ink-muted">Rien de net dans ses comptes.</p>}</div>
);
/** Each address once; numbered when several pages come from the same place. */
function namedSources(list: Source[]) {
  const once = list.filter((s, i) => list.findIndex((o) => o.url === s.url) === i);
  return once.map((s, i) => ({ url: s.url, name: once.filter((o) => o.source === s.source).length > 1 ? `${s.source} ${once.slice(0, i + 1).filter((o) => o.source === s.source).length}` : s.source }));
}

/** Top of « Entreprise »: the only list for and against the company, then how its score is made and why the share moves. */
export default function ScoreCard({ score: c }: { score: CompanyScore }) {
  const [open, setOpen] = useState<Part | null>(null);
  const { data } = useScores();
  const a = c.analysis, said = companyPhrases(c);
  const part = (id: Part, label: string) => <button type="button" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)} className="font-semibold text-brand hover:underline">{label}</button>;
  const more = (children: ReactNode) => <div className="mt-3 text-[13px] leading-snug text-ink">{children}</div>;
  return (
    <section aria-label="Pour et contre" className="mb-3 rounded-xl border border-line bg-bg-card px-5 py-4 text-[13.5px] leading-snug text-ink">
      {a && <p className="mb-3 text-sm">{tied(a.does)}</p>}
      <div className="grid gap-x-8 gap-y-3 [grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))]">
        <Points title="Pour" tone="--gain" list={a ? a.helps.map((x) => x.text) : said.good} />
        <Points title="Contre" tone="--accent-red" list={a ? a.warns.map((x) => x.text) : said.bad} />
        {a ? <div><h3 className="font-semibold text-accent-amber">À surveiller</h3>{a.next.date && <b className="mt-1.5 block font-display text-[17px] font-semibold leading-tight">{long(a.next.date)}</b>}<p className="mt-1.5">{tied(a.next.text)}</p></div>
          : c.check.length > 0 && <Points title="À vérifier" tone="--accent-amber" list={c.check} />}
      </div>
      {a && <p className="mt-3 text-xs text-ink-muted">Relue le {long(a.read)}, et revue à chaque résultat ou annonce importante. Sources : {namedSources([...a.helps, ...a.warns]).map(({ url, name }, i) => <span key={url}>{i > 0 && ', '}<a href={url} target="_blank" rel="noreferrer" className={link}>{name}</a></span>)}.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line pt-2.5 text-[13px]">
        {part('score', 'Comment la note est faite')}{c.why.length > 0 && part('move', 'Pourquoi ça bouge')}
        {data && <span className="ml-auto text-[12.5px] text-ink-muted">Note du {long(data.date)}, ni avis ni conseil</span>}
      </div>
      {open === 'score' && more(<>
        <div className="grid gap-x-4 gap-y-2 [grid-template-columns:repeat(auto-fit,minmax(130px,1fr))]">{SHOWN.map((k) => <ScoreBar key={k} company={c} k={k} />)}</div>
        <p className="mt-2.5 text-ink-muted">{SCORE_HELP.global} « Prix face aux gains » regarde le bénéfice et le cash d’aujourd’hui ; l’onglet « Prix » compare l’action à son propre passé : les deux peuvent dire autre chose.</p>
        {a && <p className="mt-2">Dans ses comptes : {[...said.good, ...said.bad, ...c.check].map(tied).join(' ')}</p>}
        {/société financière/.test(c.verdict) && <p className="mt-2">C’est une société financière : la note regarde surtout ce qu’elle gagne sur l’argent des actionnaires.</p>}
      </>)}
      {open === 'move' && more(<>
        <ul className="list-disc space-y-1 pl-4">{c.why.map((w) => <li key={w.url + w.text}>{tied(w.text)} <a href={w.url} target="_blank" rel="noreferrer" className={`text-ink-muted ${link}`}>{w.source}</a></li>)}</ul>
        <p className="mt-1.5 text-xs text-ink-muted">Causes probables : une annonce sortie juste avant un mouvement n’en est pas toujours la raison.</p>
      </>)}
    </section>
  );
}
