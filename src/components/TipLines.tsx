import { eur0 } from '@/format';

export interface TipLine { label: string; value: number }
const MAX = 5;
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;

/** Where the figure of a hover bubble comes from: the largest amounts first, five lines at most, the others added up. `keep`: in the order given. */
export default function TipLines({ lines, sign, keep }: { lines: TipLine[]; /** Changes: « + » and « − », in colour. */ sign?: boolean; keep?: boolean }) {
  const all = keep ? lines : [...lines].sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const shown = all.length > MAX ? all.slice(0, MAX - 1) : all, rest = all.slice(shown.length);
  const amount = (v: number) => (sign ? signed(v) : `${v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`);
  const row = (l: TipLine, soft = false) => (
    <div key={l.label} className="flex justify-between gap-4">
      <span className="min-w-0 max-w-[210px] truncate text-ink-muted">{l.label}</span>
      <span className={`shrink-0 font-medium ${sign && !soft && Math.abs(l.value) > 0.5 ? (l.value > 0 ? 'text-gain' : 'text-accent-red') : 'text-ink'}`}>{amount(l.value)}</span>
    </div>
  );
  return <>{shown.map((l) => row(l))}{rest.length > 0 && row({ label: `et ${rest.length} autres`, value: rest.reduce((s, l) => s + l.value, 0) }, true)}</>;
}

/** Adds up the amounts that have the same name; `count`: writes how many there were (« Carrefour ×3 »). */
export function byLabel(rows: TipLine[], count = false): TipLine[] {
  const m = new Map<string, { value: number; n: number }>();
  for (const r of rows) { const x = m.get(r.label); m.set(r.label, { value: (x?.value ?? 0) + r.value, n: (x?.n ?? 0) + 1 }); }
  return [...m].map(([label, x]) => ({ label: count && x.n > 1 ? `${label} ×${x.n}` : label, value: x.value }));
}
