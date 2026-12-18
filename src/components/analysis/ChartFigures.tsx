import type { Figure } from '@/components/analysis/chartFigures';
import Help from '@/components/analysis/Help';
import { HELP } from '@/helpTexts';

/**
 * The chart figures: `chips` = one chip each (click = show / hide it on the chart), `cards` = what each one means,
 * the level to watch and its rule. Nothing found: one line that says so (no empty space).
 */
export default function ChartFigures({ figures: all, hidden, toggle, part }: { figures: Figure[]; hidden: string[]; toggle: (id: string) => void; part: 'chips' | 'cards' }) {
  // The extra zones are drawn one by one but told about in a single chip and card.
  const figures = all.filter((f) => f.chip);
  if (part === 'chips') {
    if (!figures.length) return <p className="mt-2 text-xs text-ink-muted">Aucune figure nette sur cette période (ou masquée dans « Afficher ») : pas de zone touchée deux fois, pas de ligne de tendance ni de canal régulier, pas de figure classique (triangle, épaule-tête-épaule, drapeau…).</p>;
    return (
      <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Figures repérées">
        <span className="text-xs text-ink-muted">Figures repérées<Help text={HELP.chart} /> :</span>
        {figures.map((f) => {
          const on = !hidden.includes(f.id);
          return (
            <button key={f.id} type="button" aria-pressed={on} onClick={() => toggle(f.id)} title={`${on ? 'Masquer' : 'Afficher'} sur le graphique : ${f.title}`}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] ${on ? 'text-ink' : 'border-line text-ink-faint'}`} style={on ? { borderColor: f.color } : undefined}>
              <i className="h-2 w-2 rounded-full" style={{ background: on ? f.color : 'rgb(var(--line-strong))' }} />{f.chip}
            </button>
          );
        })}
      </div>
    );
  }
  if (!figures.length) return null;
  return (
    <div className="mt-3 border-t border-line pt-3">
      <h3 className="text-[15px] font-semibold text-ink">Ce que montrent ces figures</h3>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {figures.map((f) => (
          <div key={f.id} className="rounded-lg border border-line px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <b className="flex items-center gap-2 text-[13.5px] text-ink"><i className="h-2 w-2 shrink-0 rounded-full" style={{ background: f.color }} />{f.title}</b>
              <span className="whitespace-nowrap rounded-full bg-bg-hover px-2 py-0.5 text-[11.5px] text-ink-muted">{f.state}</span>
            </div>
            <p className="mt-1 text-[13px] leading-snug text-ink">{f.body}</p>
            <p className="mt-1 text-[11.5px] text-ink-faint">{f.rule}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 rounded-lg bg-warn-bg px-3 py-2 text-[12.5px] text-ink">Repéré automatiquement sur les cours de clôture Yahoo Finance, selon des règles fixes (sous chaque figure). Ces figures sont des indices, pas des prédictions : elles se trompent souvent. Ni avis, ni conseil.</p>
    </div>
  );
}
