import { useMemo } from 'react';
import type { AppState } from '@/types';
import { useNetWorthSnapshots, usePortfolioSnapshots } from '@/localSnapshots';
import { yearRows, type YearRow } from '@/yearRows';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

function Card({ title, rows }: { title: string; rows: YearRow[] }) {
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
  const snaps = useNetWorthSnapshots(), pf = usePortfolioSnapshots();
  const { saving, next } = useMemo(() => yearRows(state, snaps, pf, year), [state, snaps, pf, year]);

  return part === 'saving' ? <Card title="Ton épargne" rows={saving} /> : <Card title={`Pour ${year + 1}`} rows={next} />;
}
