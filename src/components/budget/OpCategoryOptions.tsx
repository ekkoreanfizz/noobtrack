import type { AppState } from '@/types';
import { otherCategories, spendCategories } from '@/budgetCategories';

/** Choices for an operation: expenses in alphabetical order, then what is not one. */
export default function OpCategoryOptions({ state, amount, value }: { state: AppState; amount: number; value: string }) {
  const spend = spendCategories(state), other = otherCategories(amount);
  // A category deleted since stays shown.
  if (!spend.includes(value) && !other.includes(value)) spend.unshift(value);
  const options = (l: string[]) => l.map((c) => <option key={c} value={c}>{c}</option>);
  return <><optgroup label="Dépenses">{options(spend)}</optgroup><optgroup label="Hors dépenses">{options(other)}</optgroup></>;
}
