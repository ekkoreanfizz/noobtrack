import { X } from 'lucide-react';
import type { AppState } from '@/types';
import type { TabId } from '@/components/Sidebar';
import { computePositions } from '@/positions';
import { cleanName, keyOf } from '@/recap';
import { useDaily } from '@/useDaily';
import { useLocalStorage } from '@/useLocalStorage';
import { eur0, fr } from '@/format';

const CHOICES = [3, 5, 8, 10, 15];
const todayIso = () => new Date().toISOString().slice(0, 10);

/** Lines that moved by at least the chosen % since yesterday's close, the biggest move first. */
export function bigMovers(state: AppState, daily: Map<string, { pct: number }>, threshold: number) {
  if (!threshold) return [];
  return computePositions(state).filter((p) => p.qty > 0 && p.value > 0).flatMap((p) => {
    const q = daily.get(keyOf(p));
    if (!q || Math.abs(q.pct) < threshold) return [];
    return [{ key: keyOf(p), name: cleanName(p.name), pct: q.pct, eur: p.value - p.value / (1 + q.pct / 100), price: p.price }];
  }).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
}

/** Banner at the top of the home page when a line moved a lot since yesterday (at opening only, no notification). */
export default function MoveAlert({ state, go }: { state: AppState; go: (t: TabId) => void }) {
  const daily = useDaily(state);
  const [threshold, setThreshold] = useLocalStorage<number>('noobtrack-alerte-seuil', 5);
  const [seen, setSeen] = useLocalStorage<string>('noobtrack-alerte-vue', '');
  if (!daily) return null;
  const movers = bigMovers(state, daily, threshold);
  const sig = `${todayIso()}|${movers.map((m) => m.key).join(',')}`;
  if (!movers.length || seen === sig) return null;
  const [top, ...rest] = movers;
  const down = top.pct < 0;
  return (
    <div role="status" className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${down ? 'border-accent-red/30 bg-accent-red/10' : 'border-gain/30 bg-gain/10'}`}>
      <div className="min-w-0">
        <div className="text-[14px]">
          <b className={down ? 'text-accent-red' : 'text-gain'}>{top.name} a {down ? 'perdu' : 'gagné'} {fr(Math.abs(top.pct), 1)}&nbsp;% depuis hier</b>
          <span className="num text-ink-muted"> · ta ligne : {top.eur >= 0 ? '+' : '−'}{eur0(Math.abs(top.eur))}</span>
          {rest.length > 0 && <span className="text-ink-muted"> · et {rest.map((r) => `${r.name} ${r.pct >= 0 ? '+' : '−'}${fr(Math.abs(r.pct), 1)}\u00a0%`).join(', ')}</span>}
        </div>
        <label className="mt-0.5 flex items-center gap-1 text-xs text-ink-muted" title="Variation depuis la clôture de la veille à partir de laquelle ce bandeau s’affiche, à l’ouverture de l’appli">
          Seuil :
          <select value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="rounded border border-line bg-bg-input px-1 py-0 text-xs text-ink">
            {CHOICES.map((c) => <option key={c} value={c}>{c}&nbsp;%</option>)}
          </select>
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => go('market')} className="text-[13px] font-semibold text-brand hover:underline" title="La séance de tes lignes et les articles du jour, dans Actualité du marché">Voir pourquoi</button>
        <button type="button" onClick={() => setSeen(sig)} title="Masquer pour aujourd’hui" aria-label="Masquer l’alerte pour aujourd’hui" className="text-ink-muted hover:text-ink"><X size={16} /></button>
      </div>
    </div>
  );
}
