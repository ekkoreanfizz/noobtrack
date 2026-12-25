import { useState } from 'react';
import { useScores } from '@/useScores';
import { SCORE_HELP, type ScoreKey } from '@/scores';
import { ScoreBar, ScoreRing } from '@/components/scores/ScoreMarks';
import Help from '@/components/analysis/Help';

const SHOWN: ScoreKey[] = ['long', 'short', 'basics', 'growth', 'price'];

/** On top of a company's sheet: its score, what makes it, and why the share moves. Nothing for a title without a score. */
export default function ScoreCard({ symbol }: { symbol: string }) {
  const { data } = useScores();
  const [open, setOpen] = useState<'score' | 'move' | null>(null);
  const c = data?.list.find((x) => x.symbol === symbol.toUpperCase());
  if (!data || !c) return null;
  const tab = (id: 'score' | 'move', label: string) => (
    <button type="button" aria-expanded={open === id} onClick={() => setOpen((o) => (o === id ? null : id))} className={`font-semibold hover:underline ${open === id ? 'text-ink underline' : 'text-brand'}`}>{label}</button>
  );
  const day = new Date(`${data.date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  return (
    <section aria-label="Note de l’entreprise" className="mb-3 rounded-xl border border-line bg-bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <ScoreRing value={c.global} size={58} label="Note générale" />
        <div className="min-w-[min(260px,100%)] flex-1">
          <p className="text-sm font-semibold text-ink">{c.verdict}<Help text={SCORE_HELP.global} /></p>
          <div className="mt-2 grid gap-x-4 gap-y-2 [grid-template-columns:repeat(auto-fit,minmax(110px,1fr))]">{SHOWN.map((k) => <ScoreBar key={k} company={c} k={k} />)}</div>
        </div>
      </div>
      <p className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-ink-muted">
        {tab('score', 'Pourquoi cette note')}{c.why.length > 0 && tab('move', 'Pourquoi ça bouge')}<span>Notes du {day}, ni avis ni conseil</span>
      </p>
      {open === 'score' && (
        <div className="mt-2.5 grid gap-x-6 gap-y-3 border-t border-line pt-2.5 [grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr))]">
          {([['Points forts', c.good, 'text-gain'], ['Points faibles', c.bad, 'text-accent-red'], ['À vérifier', c.check, 'text-accent-amber']] as const).filter(([, l]) => l.length > 0).map(([title, l, tone]) => (
            <div key={title}><h3 className={`text-[13px] font-semibold ${tone}`}>{title}</h3>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-[13px] leading-snug text-ink">{l.map((t) => <li key={t}>{t}</li>)}</ul></div>
          ))}
        </div>
      )}
      {open === 'move' && (
        <div className="mt-2.5 border-t border-line pt-2.5">
          <ul className="list-disc space-y-1 pl-4 text-[13px] leading-snug text-ink">{c.why.map((w) => <li key={w.url + w.text}>{w.text} <a href={w.url} target="_blank" rel="noreferrer" className="text-ink-muted underline decoration-line-strong underline-offset-2 hover:text-ink">{w.source}</a></li>)}</ul>
          <p className="mt-1.5 text-xs text-ink-muted">Causes probables : une annonce sortie juste avant un mouvement n’en est pas toujours la raison.</p>
        </div>
      )}
    </section>
  );
}
