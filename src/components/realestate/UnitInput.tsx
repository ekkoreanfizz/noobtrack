import type { ReactNode } from 'react';
import { label as lbl } from '@/components/realestate/propertyForm';

/** Number field with its unit on the right (€, %, mois, ans). */
export default function UnitInput({ label, unit = '€', value, onChange, placeholder, hint, autoFocus }: {
  label: ReactNode; unit?: string; value: string; onChange: (v: string) => void; placeholder?: string; hint?: ReactNode; autoFocus?: boolean;
}) {
  return (
    <label className="block min-w-0">
      <span className={lbl}>{label}</span>
      <span className="relative block">
        <input autoFocus={autoFocus} inputMode="decimal" autoComplete="off" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value.replace(/[^\d.,\s\u00a0\u202f]/g, ''))}
          className="input-base num w-full text-right" style={{ paddingRight: `${1.5 + unit.length * 0.55}rem` }} />
        <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted">{unit}</span>
      </span>
      {hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}
