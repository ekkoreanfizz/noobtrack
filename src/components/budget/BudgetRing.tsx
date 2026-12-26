import type { FlowGroup } from '@/components/BudgetFlow';
import { ON_BAND } from '@/components/BudgetFlow';
import { eur0 } from '@/format';

const R = 84, TURN = 2 * Math.PI * R;
const valueOf = (g: FlowGroup) => g.items.reduce((s, i) => s + Math.max(0, i.value), 0);

/** On the brown band: a ring of where the income goes, and each block with its three biggest lines. */
export default function BudgetRing({ income, groups }: { income: number; groups: FlowGroup[] }) {
  const parts = groups.map((g) => ({ ...g, value: valueOf(g) }));
  const shown = parts.filter((g) => g.value > 0);
  const total = shown.reduce((s, g) => s + g.value, 0);
  let at = 0;
  return (
    <div className="num flex w-full items-center gap-6 xl:gap-10 xl:pl-4">
      <div className="relative shrink-0">
        <svg width="212" height="212" viewBox="6 6 212 212" role="img" aria-label="Répartition du budget : dépenses fixes, dépenses courantes, épargne et reste">
          <circle cx="112" cy="112" r={R} fill="none" stroke="rgb(255 255 255 / 0.12)" strokeWidth="30" />
          {shown.map((g) => {
            const share = g.value / total, start = at;
            at += share;
            return (
              <circle key={g.id} cx="112" cy="112" r={R} fill="none" stroke={ON_BAND[g.id]} strokeWidth="30" transform="rotate(-90 112 112)"
                strokeDasharray={`${Math.max(1, share * TURN - (shown.length > 1 ? 3 : 0))} ${TURN}`} strokeDashoffset={-start * TURN}>
                <title>{`${g.label} : ${eur0(g.value)}`}</title>
              </circle>
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <b className="text-[21px] font-semibold">{eur0(income > 0 ? income : total)}</b>
          <span className="text-[12px] text-[#e9dccd]">{income > 0 ? 'de revenus' : 'prévus'}</span>
        </div>
      </div>
      <div className="min-w-0 flex-1">
        {parts.filter((g) => g.id !== 'reste' || g.value > 0).map((g) => {
          const lines = [...g.items].filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
          const text = (l: typeof lines) => l.map((i) => `${i.label} ${eur0(i.value)}`).join(' · ');
          return (
            <div key={g.id} className="border-t border-white/15 py-2 first:border-0">
              <div className="flex items-baseline justify-between gap-3 text-[14px] font-semibold"><span className="min-w-0 truncate"><span style={{ color: ON_BAND[g.id] }}>●</span> {g.label}</span><span className="shrink-0">{eur0(g.value)}</span></div>
              {g.id !== 'reste' && lines.length > 0 && <div className="truncate pl-[18px] text-[12.5px] text-[#e9dccd]" title={text(lines)}>{text(lines.slice(0, 3))}{lines.length > 3 ? ' · …' : ''}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
