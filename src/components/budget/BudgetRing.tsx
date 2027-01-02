import type { FlowGroup } from '@/components/BudgetFlow';
import { ON_BAND } from '@/components/BudgetFlow';
import { eur0, fr } from '@/format';

const R = 84, TURN = 2 * Math.PI * R;
/** One block alone: its categories, one shade each, the smallest ones together. */
const SHADES = ['#f0c674', '#a9d3ee', '#e3b5d3', '#c9f0d6', '#ffb4a3', '#cfc3f5', '#e8d5c0'];
type Part = { id: string; label: string; value: number; color: string; lines: { label: string; value: number }[] };

/** On the brown band: a ring of where the income goes, and each block with its three biggest lines; or only the blocks in `only`. */
export default function BudgetRing({ income, groups, center = 'de revenus', only = [] }: { income: number; /** Under the amount, in the middle. */ center?: string; groups: FlowGroup[]; /** Blocks shown; none: all of them. */ only?: string[] }) {
  const whole = !only.length;
  const blocks: Part[] = groups.filter((g) => whole || only.includes(g.id)).map((g) => {
    const lines = g.items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
    return { id: g.id, label: g.label, color: ON_BAND[g.id], lines, value: lines.reduce((s, i) => s + i.value, 0) };
  });
  const alone = only.length === 1 && blocks.length === 1 ? blocks[0] : null;
  const last = SHADES.length - 1;
  const parts: Part[] = !alone ? blocks
    : (alone.lines.length > SHADES.length ? [...alone.lines.slice(0, last), { label: `${alone.lines.length - last} autres`, value: alone.lines.slice(last).reduce((s, i) => s + i.value, 0) }] : alone.lines)
      .map((l, k) => ({ id: `${k}`, label: l.label, value: l.value, color: SHADES[k], lines: k === last && alone.lines.length > SHADES.length ? alone.lines.slice(last) : [] }));
  const shown = parts.filter((g) => g.value > 0);
  const total = shown.reduce((s, g) => s + g.value, 0);
  let at = 0;
  // Everything: share of the income (or of what is planned while no income is written). Chosen blocks: share of what the ring shows.
  const share = (v: number, of = whole && income > 0 ? income : total) => `${fr((v / of) * 100, 0)}\u00a0%`;
  const middle = !whole ? (income > 0 ? `${share(total, income)} des revenus` : 'au total') : income > 0 ? center : center === 'de revenus' ? 'prévus' : 'au total';
  return (
    <div className="ring-box num w-full">
    <div className="ring-row flex items-center gap-6 xl:gap-12 xl:pl-4">
      <div className="relative shrink-0">
        <svg width="212" height="212" viewBox="6 6 212 212" role="img" aria-label={whole ? 'Répartition du budget : dépenses fixes, dépenses courantes, épargne et reste' : `Répartition : ${blocks.map((g) => g.label.toLowerCase()).join(', ')}`}>
          <circle cx="112" cy="112" r={R} fill="none" stroke="rgb(255 255 255 / 0.12)" strokeWidth="30" />
          {shown.map((g) => {
            const arc = g.value / total, start = at;
            at += arc;
            return (
              <circle key={g.id} cx="112" cy="112" r={R} fill="none" stroke={g.color} strokeWidth="30" transform="rotate(-90 112 112)"
                strokeDasharray={`${Math.max(1, arc * TURN - (shown.length > 1 ? 3 : 0))} ${TURN}`} strokeDashoffset={-start * TURN}>
                <title>{`${g.label} : ${eur0(g.value)}, ${share(g.value)}`}</title>
              </circle>
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <b className="text-[21px] font-semibold">{eur0(whole && income > 0 ? income : total)}</b>
          <span className="text-[12px] text-[#e9dccd]">{middle}</span>
        </div>
      </div>
      <div className="w-full min-w-0 flex-1">
        {alone && !shown.length && <p className="text-[13px] text-[#e9dccd]">{alone.label} : rien ce mois-ci.</p>}
        {parts.filter((g) => g.id !== 'reste' || g.value > 0).map((g) => {
          const text = (l: Part['lines']) => l.map((i) => `${i.label} ${eur0(i.value)}`).join(' · ');
          return (
            <div key={g.id} className={`border-t border-white/15 first:border-0 ${alone ? 'py-1' : 'py-2'}`} title={alone && g.lines.length ? text(g.lines) : undefined}>
              <div className={`flex items-baseline justify-between gap-3 font-medium ${alone ? 'text-[13.5px]' : 'text-[14px]'}`}><span className="min-w-0 truncate"><span style={{ color: g.color }}>●</span> {g.label}</span><span className="shrink-0">{eur0(g.value)}{total > 0 && <span className={`ml-3 inline-block w-11 text-right font-semibold ${alone ? '' : 'text-[16px]'}`} title={!whole ? 'Part de ce que montre l’anneau' : income > 0 ? 'Part de tes revenus' : 'Part du total prévu'}>{share(g.value)}</span>}</span></div>
              {!alone && g.id !== 'reste' && g.lines.length > 0 && <div className="ring-lines pl-[18px] text-[12.5px] text-[#e9dccd]" title={text(g.lines)}>{text(g.lines.slice(0, 3))}{g.lines.length > 3 ? ' · …' : ''}</div>}
            </div>
          );
        })}
      </div>
    </div>
    </div>
  );
}
