import { SCORE_HELP, SCORE_NAMES, toneOf, type CompanyScore, type ScoreKey } from '@/scores';

const COLOR = { good: '--gain', mid: '--accent-amber', bad: '--accent-red', none: '--line-strong' };
const colorOf = (v: number | null) => `rgb(var(${COLOR[toneOf(v)]}))`;

/** The score out of 100 in a ring filled in proportion. */
export function ScoreRing({ value, size = 46, label }: { value: number | null; size?: number; label: string }) {
  return (
    <span role="img" aria-label={`${label} : ${value ?? 'pas de note'}${value === null ? '' : ' sur 100'}`} className="num relative grid shrink-0 place-items-center rounded-full font-display font-semibold text-ink"
      style={{ width: size, height: size, fontSize: size / 3, background: `conic-gradient(${colorOf(value)} ${value ?? 0}%, rgb(var(--line)) 0)` }}>
      <span aria-hidden="true" className="absolute inset-[4px] rounded-full bg-bg-card" /><span aria-hidden="true" className="relative">{value ?? '–'}</span>
    </span>
  );
}

/** One score: its name, its figure and a bar. */
export function ScoreBar({ company, k }: { company: CompanyScore; k: ScoreKey }) {
  const v = company[k];
  return (
    <div className="min-w-0" title={SCORE_HELP[k]}>
      <div className="truncate text-xs text-ink-muted">{SCORE_NAMES[k]}</div>
      <div className="num text-sm font-semibold text-ink">{v ?? '–'}</div>
      <div className="mt-0.5 h-[5px] overflow-hidden rounded-full bg-line"><div className="h-full rounded-full" style={{ width: `${v ?? 0}%`, background: colorOf(v) }} /></div>
    </div>
  );
}

/** A score alone, on a light background of its colour. */
export function ScoreChip({ company, k, className = '' }: { company: CompanyScore; k: ScoreKey; className?: string }) {
  const v = company[k], c = COLOR[toneOf(v)];
  return (
    <span className={`block text-center ${className}`} title={SCORE_HELP[k]}>
      <span className="block text-xs text-ink-muted">{SCORE_NAMES[k]}</span>
      <span className="num mt-1 inline-block min-w-[44px] rounded-full px-2.5 py-0.5 text-sm font-semibold" style={{ color: v === null ? 'rgb(var(--ink-muted))' : `rgb(var(${c}))`, background: `rgb(var(${c}) / 0.12)` }}>{v ?? '–'}</span>
    </span>
  );
}
