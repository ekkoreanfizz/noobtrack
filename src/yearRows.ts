import type { AppState, Snapshot } from '@/types';
import type { NetWorthSnapshot } from '@/localSnapshots';
import { appliedRates } from '@/rates';
import { nextYear, yearStory } from '@/yearStory';
import { eur0 } from '@/format';
import { readHousehold } from '@/household';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;

export type YearRow = { label: string; value: string; tip?: string };

/** Bilan, « Année »: what was put aside over the year, and what the next one brings (screen and sheet of paper). */
export function yearRows(state: AppState, snaps: NetWorthSnapshot[], pf: Snapshot[], year: number, today = new Date()): { saving: YearRow[]; next: YearRow[] } {
  const story = yearStory(state, snaps, pf, year, today);
  const next: YearRow[] = nextYear(state, story, appliedRates(), readHousehold(state.taxProfile ?? {}).couple, year, today);
  const b = story.bilan;
  const saving: YearRow[] = [
    { label: `Versé en ${year}`, value: eur0(b.saved - b.savedLoans), tip: 'Depuis janvier, épargne et investissements, retraits déduits' },
    ...(b.savedLoans > 0.5 ? [{ label: 'Crédit remboursé', value: eur0(b.savedLoans), tip: 'Le capital seulement, sans les intérêts' }] : []),
    ...(story.bestMonth ? [{ label: `Ton plus gros mois : ${MONTHS[story.bestMonth.month]}`, value: signed(story.bestMonth.change), tip: 'Le mois où ton patrimoine a le plus augmenté' }] : []),
    ...(story.employee !== null && Math.abs(story.employee) > 0.5 ? [{ label: 'Épargne salariale', value: signed(story.employee), tip: 'Évolution de ton solde' }] : []),
  ];
  return { saving, next };
}
