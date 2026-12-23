import { Area, AreaChart, Bar, BarChart, Cell, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartTip } from '@/components/ChartTip';
import { eur0 } from '@/format';
import type { BilanPart } from '@/bilan';

const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
const fmt = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
const short = (l: string) => l.replace(/ \(.*\)$/, '').replace('Versements sur tes comptes', 'Versements').replace('Crédit remboursé', 'Crédit remboursé');

/** Proposition 1: net worth day by day over the period, and the parts as chips. */
export function NetCurve({ points, parts }: { points: { date: string; value: number }[]; parts: BilanPart[] }) {
  const first = points[0], last = points[points.length - 1];
  return (
    <div className="min-w-0">
      <div className="text-[13px] text-[#e9dccd]">Ton patrimoine jour par jour sur la période</div>
      <div className="mt-2 h-[210px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points} margin={{ top: 14, right: 10, left: 10, bottom: 0 }}>
            <defs><linearGradient id="bilFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#fff" stopOpacity={0.28} /><stop offset="100%" stopColor="#fff" stopOpacity={0} /></linearGradient></defs>
            <XAxis dataKey="date" tick={{ fill: '#e0cfbd', fontSize: 11 }} tickFormatter={fmt} minTickGap={40} axisLine={false} tickLine={false} />
            <YAxis hide domain={['auto', 'auto']} />
            <Tooltip content={chartTip({ title: (d) => fmt(String(d)), value: (v) => eur0(v), name: () => 'Patrimoine net' })} />
            <Area type="monotone" dataKey="value" stroke="#fff" strokeWidth={2.2} fill="url(#bilFill)" dot={false} isAnimationActive={false} />
            {first && <ReferenceDot x={first.date} y={first.value} r={4.5} fill="#e8d5c0" stroke="#4a3222" strokeWidth={2} />}
            {last && <ReferenceDot x={last.date} y={last.value} r={5.5} fill="#fff" stroke="#6b4a32" strokeWidth={2.5} />}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="num mt-3 flex flex-wrap gap-1.5 text-[12.5px]">
        {parts.map((p) => <span key={p.label} title={p.label} className={`rounded-full bg-white/12 px-2.5 py-0.5 ${p.value >= 0 ? 'text-[#c9f0d6]' : 'text-[#ffc4b8]'}`}>{short(p.label)} <b>{signed(p.value)}</b></span>)}
      </div>
    </div>
  );
}

/** Proposition 2: waterfall from the start to the end of the period. */
export function Waterfall({ start, parts, end }: { start: number; parts: BilanPart[]; end: number }) {
  let run = start;
  type Kind = 'total' | 'up' | 'down';
  const rows: { label: string; base: number; value: number; kind: Kind }[] = [{ label: 'Début', base: 0, value: start, kind: 'total' }];
  for (const p of parts) { const lo = Math.min(run, run + p.value); rows.push({ label: short(p.label), base: lo, value: Math.abs(p.value), kind: p.value >= 0 ? 'up' : 'down' }); run += p.value; }
  rows.push({ label: 'Fin', base: 0, value: end, kind: 'total' });
  const min = Math.min(...rows.filter((r) => r.kind !== 'total').map((r) => r.base), start, end);
  const floor = Math.max(0, min - (Math.max(start, end) - min) * 0.6);
  const data = rows.map((r) => ({ ...r, base: r.kind === 'total' ? floor : r.base, value: r.kind === 'total' ? r.value - floor : r.value, real: r.value }));
  const color: Record<Kind, string> = { total: '#ffffff', up: '#c9f0d6', down: '#ffb4a3' };
  return (
    <div className="min-w-0">
      <div className="text-[13px] text-[#e9dccd]">Du début à la fin de la période, étape par étape</div>
      <div className="mt-2 h-[250px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 22, right: 6, left: 6, bottom: 0 }}>
            <XAxis dataKey="label" tick={{ fill: '#e0cfbd', fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
            <YAxis hide domain={[floor, 'dataMax']} allowDataOverflow />
            <Tooltip cursor={{ fill: 'rgba(255,255,255,0.08)' }} content={chartTip({ value: (_v, it) => { const r = (it as unknown as { payload: typeof data[number] }).payload; return r.kind === 'total' ? eur0(r.real) : signed(r.kind === 'down' ? -r.real : r.real); }, name: () => 'Montant' })} />
            <Bar dataKey="base" stackId="w" fill="transparent" isAnimationActive={false} />
            <Bar dataKey="value" stackId="w" radius={[4, 4, 4, 4]} isAnimationActive={false}>
              {data.map((d) => <Cell key={d.label} fill={color[d.kind]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="num mt-1 grid gap-1 text-[12px] text-[#e0cfbd]" style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0,1fr))` }}>
        {data.map((d) => <span key={d.label} className={`text-center font-semibold ${d.kind === 'up' ? 'text-[#c9f0d6]' : d.kind === 'down' ? 'text-[#ffc4b8]' : 'text-white'}`}>{d.kind === 'total' ? eur0(d.real) : signed(d.kind === 'down' ? -d.real : d.real)}</span>)}
      </div>
    </div>
  );
}

/** Proposition 3: this month next to the month before, with a summary in sentences. */
export function VsPrevious({ rows, prevLabel, sentences }: { rows: { label: string; now: number; before: number | null }[]; prevLabel: string; sentences: string[] }) {
  const max = Math.max(1, ...rows.flatMap((r) => [Math.abs(r.now), Math.abs(r.before ?? 0)]));
  return (
    <div className="min-w-0">
      <div className="text-[13px] text-[#e9dccd]">En résumé</div>
      <ul className="mt-1.5 flex flex-col gap-1 text-[13.5px] leading-snug">{sentences.map((t) => <li key={t}>• {t}</li>)}</ul>
      <div className="mt-4 flex items-center justify-between text-[13px] text-[#e9dccd]"><span>Ce mois face à {prevLabel}</span><span className="text-[12px]"><span className="text-white">●</span> ce mois <span className="ml-2 text-white/45">●</span> {prevLabel}</span></div>
      <div className="num mt-2 flex flex-col gap-2">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[110px_minmax(0,1fr)_88px] items-center gap-3 text-[12.5px]">
            <span>{r.label}</span>
            <div className="flex flex-col gap-1">
              <div className="h-2 rounded-full" style={{ width: `${(Math.abs(r.now) / max) * 100}%`, background: r.now < 0 ? '#ffb4a3' : '#ffffff' }} />
              <div className="h-2 rounded-full bg-white/35" style={{ width: `${(Math.abs(r.before ?? 0) / max) * 100}%` }} />
            </div>
            <span className="text-right"><b>{signed(r.now)}</b><br /><span className="text-[11px] text-[#d9c6b2]">{r.before === null ? '—' : signed(r.before)}</span></span>
          </div>
        ))}
      </div>
    </div>
  );
}
