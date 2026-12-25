import { useState, type ReactNode } from 'react';
import { useScores } from '@/useScores';
import { SCORE_HELP, type ScoreKey, type Source } from '@/scores';
import { ScoreBar, ScoreRing } from '@/components/scores/ScoreMarks';
import Help from '@/components/analysis/Help';

type Part = 'analysis' | 'score' | 'move';
const SHOWN: ScoreKey[] = ['long', 'short', 'basics', 'growth', 'price'];

const SourceList = ({ list }: { list: Source[] }) => (
  <ul className="mt-1 list-disc space-y-1 pl-4 text-[13px] leading-snug text-ink">{list.map((w) => <li key={w.url + w.text}>{w.text} <a href={w.url} target="_blank" rel="noreferrer" className="text-ink-muted underline decoration-line-strong underline-offset-2 hover:text-ink">{w.source}</a></li>)}</ul>
);

const Panel = ({ title, tone, children }: { title: string; tone: string; children: ReactNode }) => (
  <div className="rounded-xl border px-3.5 py-3" style={{ background: `rgb(var(${tone}) / 0.06)`, borderColor: `rgb(var(${tone}) / 0.28)` }}>
    <h3 className="font-semibold" style={{ color: `rgb(var(${tone}))` }}>{title}</h3>{children}
  </div>
);
const Points = ({ list, tone }: { list: Source[]; tone: string }) => (
  <ul>{list.map((p) => <li key={p.text} className="relative mt-2 pl-3.5"><span aria-hidden="true" className="absolute left-0 top-[0.5em] h-1.5 w-1.5 rounded-full" style={{ background: `rgb(var(${tone}))` }} />{p.text}</li>)}</ul>
);
/** Each address once; numbered when several pages come from the same place. */
function namedSources(list: Source[]) {
  const once = list.filter((s, i) => list.findIndex((o) => o.url === s.url) === i);
  return once.map((s, i) => ({ url: s.url, name: once.filter((o) => o.source === s.source).length > 1 ? `${s.source} ${once.slice(0, i + 1).filter((o) => o.source === s.source).length}` : s.source }));
}

/** On top of a company's sheet: its score, what makes it, and why the share moves. Nothing for a title without a score. */
export default function ScoreCard({ symbol }: { symbol: string }) {
  const { data } = useScores();
  const [picked, setOpen] = useState<Part | null | undefined>(undefined);
  const c = data?.list.find((x) => x.symbol === symbol.toUpperCase());
  if (!data || !c) return null;
  // The analysis is open from the start when there is one.
  const open = picked === undefined ? (c.analysis ? 'analysis' : null) : picked;
  const tab = (id: Part, label: string) => (
    <button type="button" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)} className={`-mb-px border-b-[3px] px-3 py-2 text-[13.5px] ${open === id ? 'border-brand font-semibold text-ink' : 'border-transparent font-medium text-ink-muted hover:text-ink'}`}>{label}</button>
  );
  const a = c.analysis;
  const long = (d: string, year = false) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' as const } : {}) });
  const day = long(data.date);
  return (
    <section aria-label="Note de l’entreprise" className="mb-3 rounded-xl border border-line bg-bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <ScoreRing value={c.global} size={58} label="Note générale" />
        <div className="min-w-[min(260px,100%)] flex-1">
          <p className="text-sm font-semibold text-ink">{c.verdict}<Help text={SCORE_HELP.global} /></p>
          <div className="mt-2 grid gap-x-4 gap-y-2 [grid-template-columns:repeat(auto-fit,minmax(110px,1fr))]">{SHOWN.map((k) => <ScoreBar key={k} company={c} k={k} />)}</div>
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-1 border-b border-line">
        {a && tab('analysis', 'L’analyse')}{tab('score', 'Pourquoi cette note')}{c.why.length > 0 && tab('move', 'Pourquoi ça bouge')}<span className="ml-auto text-[12.5px] text-ink-muted">Notes du {day}, ni avis ni conseil</span>
      </div>
      {open === 'analysis' && a && (
        <div className="pt-3 text-[13.5px] leading-snug text-ink">
          <p className="text-sm">{a.does}</p>
          <div className="mt-3 grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))]">
            <Panel title="Ce qui peut l’aider" tone="--gain"><Points list={a.helps} tone="--gain" /></Panel>
            <Panel title="Ce qui doit alerter" tone="--accent-red"><Points list={a.warns} tone="--accent-red" /></Panel>
            <Panel title="À surveiller" tone="--accent-amber">{a.next.date && <b className="mt-2 block font-display text-lg font-semibold leading-tight">{long(a.next.date, true)}</b>}<p className="mt-2">{a.next.text}</p></Panel>
          </div>
          <p className="mt-2.5 text-xs text-ink-muted">Relue le {long(a.read, true)}, et revue à chaque résultat ou annonce importante. Sources : {namedSources([...a.helps, ...a.warns]).map(({ url, name }, i) => <span key={url}>{i > 0 && ', '}<a href={url} target="_blank" rel="noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-ink">{name}</a></span>)}.</p>
        </div>
      )}
      {open === 'score' && (
        <div className="grid gap-x-6 gap-y-3 pt-3 [grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr))]">
          {([['Points forts', c.good, 'text-gain'], ['Points faibles', c.bad, 'text-accent-red'], ['À vérifier', c.check, 'text-accent-amber']] as const).filter(([, l]) => l.length > 0).map(([title, l, tone]) => (
            <div key={title}><h3 className={`text-[13px] font-semibold ${tone}`}>{title}</h3>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-[13px] leading-snug text-ink">{l.map((t) => <li key={t}>{t}</li>)}</ul></div>
          ))}
        </div>
      )}
      {open === 'move' && (
        <div className="pt-2">
          <SourceList list={c.why} />
          <p className="mt-1.5 text-xs text-ink-muted">Causes probables : une annonce sortie juste avant un mouvement n’en est pas toujours la raison.</p>
        </div>
      )}
    </section>
  );
}
