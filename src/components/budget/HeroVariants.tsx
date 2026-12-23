import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from 'recharts';
import { chartTip } from '@/components/ChartTip';
import { eur0 } from '@/format';
import type { MonthTotals } from '@/budgetYear';

const SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const C = { fixed: '#e3b5d3', courantes: '#f0c674', savings: '#c9f0d6', reste: '#e8d5c0' };

/** Proposition 1: the 12 months stacked (fixes, courantes, épargne, reste). */
export function YearStacked({ year12, month, onMonth }: { year12: MonthTotals[]; month: number; onMonth: (m: number) => void }) {
  const data = year12.map((t) => ({ label: SHORT[t.month], m: t.month, fixed: Math.round(t.fixed), courantes: Math.round(t.courantes), savings: Math.round(t.savings), reste: Math.max(0, Math.round(t.reste)), over: t.reste < 0 ? Math.round(-t.reste) : 0 }));
  const names: Record<string, string> = { fixed: 'Fixes', courantes: 'Courantes', savings: 'Épargne', reste: 'Reste libre', over: 'Dépassement' };
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#e9dccd]">
        <span>Tes revenus mois par mois, et où ils vont</span>
        <span className="num flex gap-3 text-[12px]">{(['fixed', 'courantes', 'savings', 'reste'] as const).map((k) => <span key={k}><span style={{ color: C[k] }}>●</span> {names[k]}</span>)}</span>
      </div>
      <div className="mt-2 h-[270px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
            <XAxis dataKey="label" tick={{ fill: '#e0cfbd', fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
            <YAxis hide />
            <Tooltip cursor={{ fill: 'rgba(255,255,255,0.08)' }} content={chartTip({ title: (l) => String(l), value: (v) => eur0(v), name: (k) => names[k] ?? k })} />
            {(['fixed', 'courantes', 'savings', 'reste'] as const).map((k, i) => (
              <Bar key={k} dataKey={k} stackId="a" fill={C[k]} radius={i === 3 ? [4, 4, 0, 0] : 0} isAnimationActive={false}>
                {data.map((d) => <Cell key={d.m} onClick={() => onMonth(d.m)} className="cursor-pointer" fillOpacity={d.m === month ? 1 : 0.55} />)}
              </Bar>
            ))}
            <Bar dataKey="over" stackId="a" fill="#ffb4a3" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 text-[12px] text-[#e0cfbd]">Le mois ouvert est en couleurs vives. Clique sur un mois pour l’ouvrir.</p>
    </div>
  );
}

export type CatLine = { label: string; planned: number; real: number };

/** Proposition 2: the month day by day (money per day left, real spending vs planned by category). */
export function MonthPace({ reste, day, days, cats, hasReal }: { reste: number; day: number; days: number; cats: CatLine[]; hasReal: boolean }) {
  const left = Math.max(1, days - day + 1);
  const max = Math.max(1, ...cats.map((c) => Math.max(c.planned, c.real)));
  return (
    <div className="min-w-0">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <div>
          <div className="text-[13px] text-[#e9dccd]">Jour {day} sur {days}</div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-2 rounded-full bg-white" style={{ width: `${(day / days) * 100}%` }} /></div>
        </div>
        <div className="num rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2 text-right" title="Reste libre du mois divisé par les jours qui restent, aujourd’hui compris">
          <div className="text-xs text-[#e9dccd]">À dépenser par jour</div>
          <div className="text-[20px] font-semibold">{eur0(Math.max(0, reste) / left)}</div>
          <div className="text-[11.5px] text-[#e9dccd]">pendant {left} jour{left > 1 ? 's' : ''}</div>
        </div>
      </div>
      <div className="mt-4 text-[13px] text-[#e9dccd]">{hasReal ? 'Dépensé ce mois (d’après ton relevé) face au prévu' : 'Prévu par poste ce mois (importe un relevé pour voir le réel)'}</div>
      <div className="num mt-2 flex flex-col gap-2">
        {cats.slice(0, 6).map((c) => {
          const over = hasReal && c.real > c.planned + 0.5;
          return (
            <div key={c.label} className="grid grid-cols-[110px_minmax(0,1fr)_120px] items-center gap-3 text-[12.5px]">
              <span className="truncate">{c.label}</span>
              <div className="relative h-2.5 rounded-full bg-white/10">
                <div className="absolute inset-y-0 left-0 rounded-full bg-white/30" style={{ width: `${(c.planned / max) * 100}%` }} />
                {hasReal && <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(c.real / max) * 100}%`, background: over ? '#ffb4a3' : '#c9f0d6' }} />}
              </div>
              <span className={`text-right ${over ? 'font-semibold text-[#ffc4b8]' : ''}`}>{hasReal ? `${eur0(c.real)} / ${eur0(c.planned)}` : eur0(c.planned)}</span>
            </div>
          );
        })}
      </div>
      {hasReal && <p className="mt-2 text-[12px] text-[#e0cfbd]">Clair : prévu. Vert : dépensé, dans le prévu. Rouge : au-dessus du prévu.</p>}
    </div>
  );
}
