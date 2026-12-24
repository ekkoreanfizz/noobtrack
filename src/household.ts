import type { TaxProfile } from '@/types';
import { householdParts, type Household } from '@/tax';

/** The household in plain words; shares typed before 1.9.5 are read back as a couple (2 or more) and children. */
export function readHousehold(p: TaxProfile): { couple: boolean; children: number; solo: boolean; parts: number; household: Household; custom: boolean } {
  const old = p.parts ?? 1;
  const couple = p.couple ?? old >= 2;
  const extra = Math.max(0, old - (couple ? 2 : 1));
  const guessed = extra <= 1 ? Math.round(extra * 2) : Math.round(extra) + 1;
  const children = p.children ?? (p.couple === undefined ? guessed : 0);
  const solo = !couple && children > 0 && !!p.soloParent;
  const parts = p.customParts ?? householdParts(couple, children, solo);
  return { couple, children, solo, parts, household: { couple, soloParent: solo }, custom: p.customParts !== undefined };
}
