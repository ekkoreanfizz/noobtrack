import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { Modal } from '@/components/ui';
import { dayFr, dayMs, timeAxis } from '@/chartDates';
import { eur, fr, qty } from '@/format';
import { closesRange, fetchLineCloses } from '@/lineCloses';
import { heldFor } from '@/realized';
import { saleRecap } from '@/saleRecap';

const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur(Math.abs(v))}`;
const pct = (v: number) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), 1)}\u00a0%`;
const tone = (v: number) => (v >= 0 ? 'text-gain' : 'text-accent-red');
const day = (iso: string) => `${dayFr(iso)} ${iso.slice(0, 4)}`;

/** Shown right after a sale, and again from « Plus-values réalisées »: how long the shares were kept and what they brought, dividends included. */
export default function SaleRecap({ state, saleId, onClose }: { state: AppState; saleId: string; onClose: () => void }) {
  const [closes, setCloses] = useState<Map<string, number> | null>(null), [world, setWorld] = useState<{ date: string; close: number }[]>([]);
  const ticker = state.brokerOrders.find((o) => o.id === saleId)?.ticker ?? '';
  const range = closesRange(state.brokerOrders.filter((o) => o.ticker === ticker));
  useEffect(() => {
    let live = true;
    if (!ticker) return;
    fetchLineCloses([ticker], null, range).then((m) => live && setCloses(m.get(ticker.toUpperCase()) ?? null)).catch(() => {});
    fetch('/api/benchmark-history', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ range, interval: '1d', presets: ['WORLD'] }) }).then((r) => r.json())
      .then((j) => live && setWorld((j.benchmarks ?? []).filter((b: { WORLD?: unknown }) => typeof b.WORLD === 'number').map((b: { date: string; WORLD: number }) => ({ date: String(b.date).slice(0, 10), close: b.WORLD })))).catch(() => {});
    return () => { live = false; };
  }, [ticker, range]);
  const r = useMemo(() => saleRecap(state, saleId, (d) => { let c: number | undefined; for (const f of world) { if (f.date > d) break; c = f.close; } return c; }), [state, saleId, world]);
  if (!r) return null;
  const from = r.orders[0].date.slice(0, 10), to = r.order.date.slice(0, 10);
  const data = [...(closes ?? new Map<string, number>())].filter(([d]) => d >= from && d <= to).sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => ({ t: dayMs(d), v }));
  const axis = timeAxis(from, to, 5);
  const bars = r.fundPct === null ? [] : [{ name: r.order.name, v: r.totalPct }, { name: 'ETF Monde', v: r.fundPct }];
  const top = Math.max(...bars.map((b) => Math.abs(b.v)), 0.1);
  return (
    <Modal side open onClose={onClose} title={`${r.order.name} : ta vente`} sub={`${qty(r.order.qty)} titre${r.order.qty > 1 ? 's' : ''} ${r.order.qty > 1 ? 'vendus' : 'vendu'} le ${day(to)}`} maxWidth="max-w-[480px]">
      <div className="num flex flex-col gap-5">
        <div>
          <div className={`text-[34px] font-semibold leading-tight ${tone(r.total)}`}>{signed(r.total)}</div>
          <div className="mt-0.5 text-[14px] text-ink"><b className={`font-semibold ${tone(r.total)}`}>{pct(r.totalPct)}</b>
            {r.days !== undefined && <> en {heldFor(r.days)}</>}{r.yearly !== null && <>, soit <b className={`font-semibold ${tone(r.yearly)}`}>{pct(r.yearly)} par an</b></>}</div>
        </div>
        {data.length > 1 && <div className="h-[190px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 22, right: 20, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="rgb(var(--ink-muted))" strokeOpacity={0.16} />
              <XAxis {...axis} tick={{ fill: 'rgb(var(--ink-muted))', fontSize: 11 }} tickLine={false} axisLine={{ stroke: 'rgb(var(--ink-muted))', strokeOpacity: 0.3 }} />
              <YAxis domain={['auto', 'auto']} width={48} tickFormatter={(v: number) => `${fr(v, 0)}\u00a0€`} tick={{ fill: 'rgb(var(--ink-muted))', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Line type="linear" dataKey="v" stroke="rgb(var(--brand))" strokeWidth={2} dot={false} isAnimationActive={false} />
              {r.orders.filter((o) => !o.initial).map((o) => (
                <ReferenceDot key={o.id} x={dayMs(o.date.slice(0, 10))} y={o.price} r={5} fill={o.side === 'buy' ? 'rgb(var(--brand))' : 'rgb(var(--gain))'} stroke="rgb(var(--bg-panel))" strokeWidth={2}
                  label={{ value: o.side === 'buy' ? 'Achat' : 'Vente', position: 'top', fill: 'rgb(var(--ink))', fontSize: 11.5, fontWeight: 600, offset: 9, stroke: 'rgb(var(--bg-panel))', strokeWidth: 4, paintOrder: 'stroke', textAnchor: o.date.slice(0, 10) === from ? 'start' : 'middle', dx: o.date.slice(0, 10) === from ? -4 : 0 }} />))}
            </LineChart>
          </ResponsiveContainer>
        </div>}
        <dl className="flex flex-col gap-2 border-t border-line pt-4 text-[14px]">
          <div className="flex justify-between"><dt className="text-ink-muted">Acheté</dt><dd className="text-ink">{eur(r.cost)}</dd></div>
          <div className="flex justify-between"><dt className="text-ink-muted">Vendu</dt><dd className="text-ink">{eur(r.proceeds)}</dd></div>
          <div className="flex justify-between"><dt className="text-ink-muted">Dividendes reçus</dt><dd className="text-ink">{r.dividends > 0.005 ? signed(r.dividends) : 'aucun noté'}</dd></div>
          {r.fees > 0.005 && <div className="flex justify-between"><dt className="text-ink-muted">Frais et taxe, déjà déduits</dt><dd className="text-ink-muted">{eur(r.fees)}</dd></div>}
          {r.left > 1e-4 && <div className="flex justify-between"><dt className="text-ink-muted">Il te reste</dt><dd className="text-ink">{qty(r.left)} titre{r.left > 1 ? 's' : ''}</dd></div>}
        </dl>
        {bars.length > 0 && <div className="border-t border-line pt-4">
          <div className="mb-2.5 text-[14px] font-semibold text-ink">Le même argent, aux mêmes dates</div>
          {bars.map((b, i) => (
            <div key={b.name} className="mb-2 grid grid-cols-[110px_1fr_64px] items-center gap-3 text-[13px]">
              <span className="truncate text-ink">{b.name}</span>
              <span className="h-2.5 rounded bg-bg-hover"><i className={`block h-full rounded ${i ? 'bg-ink-muted/50' : 'bg-brand'}`} style={{ width: `${(Math.abs(b.v) / top) * 100}%` }} /></span>
              <b className={`text-right font-semibold ${tone(b.v)}`}>{pct(b.v)}</b>
            </div>))}
        </div>}
        <p className="text-[12.5px] text-ink-muted">Avant impôt.</p>
      </div>
    </Modal>
  );
}
