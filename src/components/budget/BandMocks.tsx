import type { FlowGroup } from '@/components/BudgetFlow';
import { eur0 } from '@/format';

const C: Record<string, string> = { fixes: '#e3b5d3', courantes: '#f0c674', epargne: '#c9f0d6', reste: '#e8d5c0', manque: '#ffb4a3', rev: '#fff6ec' };
const short: Record<string, string> = { fixes: 'Dépenses fixes', courantes: 'Dépenses courantes', epargne: 'Épargne', reste: 'Reste libre' };
const val = (g: FlowGroup) => g.items.reduce((s, i) => s + i.value, 0);

/** Income, then what each block takes from it, down to what is left. */
export function Cascade({ income, groups }: { income: number; groups: FlowGroup[] }) {
  const out = groups.filter((g) => g.id !== 'reste'), spent = out.reduce((s, g) => s + val(g), 0), left = income - spent;
  const top = Math.max(income, spent, 1), H = 200, y = (v: number) => (v / top) * H;
  const lo = Math.min(0, left), k = H / (top - lo);
  let cur = income;
  const bars = [{ id: 'rev', label: 'Revenus', from: 0, to: income, v: income, sign: '' }, ...out.map((g) => { const b = { id: g.id, label: short[g.id], from: cur - val(g), to: cur, v: val(g), sign: '−' }; cur -= val(g); return b; }),
    { id: left < 0 ? 'manque' : 'reste', label: left < 0 ? 'Il manque' : 'Reste libre', from: Math.min(0, left), to: Math.max(0, left), v: Math.abs(left), sign: '' }];
  void y;
  return (
    <div className="num relative w-full">
      <div className="grid grid-cols-5 gap-4">
        {bars.map((b, i) => {
          const h = Math.max(2, (b.to - b.from) * k), bottom = (b.from - lo) * k;
          const line = i === 0 ? b.to : b.id === 'reste' || b.id === 'manque' ? null : b.from;
          return (
            <div key={b.id}>
              <div className="relative" style={{ height: H + 26 }}>
                {b.v > 0 && <div className="absolute inset-x-0 rounded-md" style={{ height: h, bottom, background: C[b.id] }} />}
                <div className="absolute inset-x-0 text-center text-[14px] font-semibold" style={{ bottom: bottom + h + 3 }}>{b.v > 0 ? b.sign : ''}{eur0(b.v)}</div>
                {line !== null && <div className="absolute left-full w-4 border-t border-dashed border-white/50" style={{ bottom: (line - lo) * k }} />}
              </div>
              <div className="mt-1.5 text-center text-[12.5px] text-[#e9dccd]">{b.label}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** A ring, and each block with its biggest lines. */
export function Ring({ income, groups }: { income: number; groups: FlowGroup[] }) {
  const gs = groups.filter((g) => val(g) > 0), total = gs.reduce((s, g) => s + val(g), 0) || 1, R = 84, L = 2 * Math.PI * R;
  let at = 0;
  return (
    <div className="num flex w-full items-center gap-10 pl-4">
      <div className="relative shrink-0">
        <svg width="224" height="224" viewBox="0 0 224 224">
          <circle cx="112" cy="112" r={R} fill="none" stroke="rgb(255 255 255 / .12)" strokeWidth="30" />
          {gs.map((g) => { const f = val(g) / total, d = at; at += f; return <circle key={g.id} cx="112" cy="112" r={R} fill="none" stroke={C[g.id]} strokeWidth="30" strokeDasharray={`${Math.max(0, f * L - (gs.length > 1 ? 3 : 0))} ${L}`} strokeDashoffset={-d * L} transform="rotate(-90 112 112)" />; })}
        </svg>
        <div className="absolute inset-0 grid place-content-center text-center"><b className="text-[21px] font-semibold">{eur0(income)}</b><span className="text-[12px] text-[#e9dccd]">de revenus</span></div>
      </div>
      <div className="min-w-0 flex-1">
        {groups.filter((g) => g.id !== 'reste' || val(g) > 0).map((g) => (
          <div key={g.id} className="border-t border-white/15 py-2.5 first:border-0">
            <div className="flex items-baseline justify-between gap-3 text-[14px] font-semibold"><span><span style={{ color: C[g.id] }}>●</span> {short[g.id]}</span><span>{eur0(val(g))}</span></div>
            {g.id !== 'reste' && val(g) > 0 && <div className="truncate pl-[18px] text-[12.5px] text-[#e9dccd]">{[...g.items].sort((a, b) => b.value - a.value).slice(0, 3).map((i) => `${i.label} ${eur0(i.value)}`).join(' · ')}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
