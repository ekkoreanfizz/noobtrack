import { useMemo } from 'react';
import type { AppState } from '@/types';
import { useNetWorthSnapshots, usePortfolioSnapshots } from '@/localSnapshots';
import { appliedRates } from '@/rates';
import { nextYear, yearStory } from '@/yearStory';
import { eur0 } from '@/format';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { readHousehold } from '@/household';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;

type Row = { label: string; value: string; tip?: string };

function Card({ title, rows }: { title: string; rows: Row[] }) {
  if (!rows.length) return null;
  return (
    <section className={`${DASH_FRAME} px-6 py-4`} aria-label={title}>
      <h2 className="pb-1 text-[15px] font-semibold text-ink">{title}</h2>
      <ul>
        {rows.map((r, i) => (
          <li key={r.label} title={r.tip} className={`flex items-baseline justify-between gap-4 py-2 text-[14px] ${i ? 'border-t border-line' : ''}`}>
            <span className="min-w-0 text-ink">{r.label}</span>
            <span className="num whitespace-nowrap text-right font-medium text-ink">{r.value}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** At the bottom of the tab « Année » of « Bilan »: what was put aside over the year, and what the next one brings. */
export default function YearCards({ state, year, part }: { state: AppState; year: number; part: 'saving' | 'next' }) {
  const today = new Date();
  const snaps = useNetWorthSnapshots(), pf = usePortfolioSnapshots();
  const story = useMemo(() => yearStory(state, snaps, pf, year, today), [state, snaps, pf, year]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = useMemo(() => nextYear(state, story, appliedRates(), readHousehold(state.taxProfile ?? {}).couple, year, today), [state, story, year]); // eslint-disable-line react-hooks/exhaustive-deps
  const b = story.bilan;
  const saving: Row[] = [
    { label: `Versé en ${year}`, value: eur0(b.saved - b.savedLoans), tip: 'Depuis janvier, épargne et investissements, retraits déduits' },
    ...(b.savedLoans > 0.5 ? [{ label: 'Crédit remboursé', value: eur0(b.savedLoans), tip: 'Le capital seulement, sans les intérêts' }] : []),
    ...(story.bestMonth ? [{ label: `Ton plus gros mois : ${MONTHS[story.bestMonth.month]}`, value: signed(story.bestMonth.change), tip: 'Le mois où ton patrimoine a le plus augmenté' }] : []),
    ...(story.employee !== null && Math.abs(story.employee) > 0.5 ? [{ label: 'Épargne salariale', value: signed(story.employee), tip: 'Évolution de ton solde' }] : []),
  ];

  return part === 'saving' ? <Card title="Ton épargne" rows={saving} /> : <Card title={`Pour ${year + 1}`} rows={next} />;
}
