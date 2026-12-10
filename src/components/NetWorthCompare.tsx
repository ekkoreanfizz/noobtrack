import { useState } from 'react';
import type { NetWorthSnapshot } from '@/localSnapshots';
import { eur0, fr } from '@/format';

const POSTS: { key: keyof Omit<NetWorthSnapshot, 'date' | 'total'>; label: string }[] = [
  { key: 'investments', label: 'Investissements' },
  { key: 'realEstate', label: 'Immobilier (net du crédit)' },
  { key: 'savings', label: 'Épargne' },
  { key: 'employeeSavings', label: 'Épargne salariale' },
];
const fmtDate = (iso: string) => iso.split('-').reverse().join('/');
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;

/** Net worth on two days of the history, post by post, the post that moved most first. */
export default function NetWorthCompare({ snaps }: { snaps: NetWorthSnapshot[] }) {
  const first = snaps[0]?.date ?? '';
  const last = snaps[snaps.length - 1]?.date ?? '';
  const yearAgo = last ? `${Number(last.slice(0, 4)) - 1}${last.slice(4)}` : '';
  // Empty until picked: the default follows the history (it can arrive after the first render).
  const [fromPick, setFrom] = useState('');
  const [toPick, setTo] = useState('');
  const from = fromPick || (yearAgo > first ? yearAgo : first);
  const to = toPick || last;
  if (snaps.length < 2) return null;
  // The day asked, or the last day recorded before it (the app records a day only when it is opened).
  const at = (d: string) => [...snaps].reverse().find((s) => s.date <= d) ?? snaps[0];
  const a = at(from), b = at(to);
  const rows = POSTS.map((p) => ({ ...p, a: a[p.key] || 0, b: b[p.key] || 0 })).sort((x, y) => Math.abs(y.b - y.a) - Math.abs(x.b - x.a));
  const tone = (v: number) => (v > 0.5 ? 'text-gain' : v < -0.5 ? 'text-accent-red' : 'text-ink-muted');
  const pct = a.total ? ((b.total - a.total) / Math.abs(a.total)) * 100 : null;
  return (
    <div className="mt-5 border-t border-line pt-4">
      <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink">
        <span className="font-semibold">Comparer</span>
        <span className="text-ink-muted">du</span>
        <input type="date" aria-label="Première date" value={from} min={first} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className="input-base py-1 text-[13px]" />
        <span className="text-ink-muted">au</span>
        <input type="date" aria-label="Seconde date" value={to} min={from} max={last} onChange={(e) => e.target.value && setTo(e.target.value)} className="input-base py-1 text-[13px]" />
        {(a.date !== from || b.date !== to) && <span className="text-xs text-ink-muted">(jours enregistrés les plus proches : {fmtDate(a.date)} et {fmtDate(b.date)})</span>}
      </div>
      <table className="num mt-3 w-full text-[13px]">
        <thead className="text-xs text-ink-muted"><tr><th className="py-1.5 text-left font-normal">Poste</th><th className="py-1.5 text-right font-normal">{fmtDate(a.date)}</th><th className="py-1.5 text-right font-normal">{fmtDate(b.date)}</th><th className="py-1.5 text-right font-normal">Écart</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-line text-ink">
              <td className="py-1.5">{r.label}</td><td className="py-1.5 text-right text-ink-muted">{eur0(r.a)}</td><td className="py-1.5 text-right">{eur0(r.b)}</td>
              <td className={`py-1.5 text-right font-semibold ${tone(r.b - r.a)}`}>{signed(r.b - r.a)}</td>
            </tr>
          ))}
          <tr className="border-t-2 border-line font-semibold text-ink">
            <td className="py-2">Total</td><td className="py-2 text-right">{eur0(a.total)}</td><td className="py-2 text-right">{eur0(b.total)}</td>
            <td className={`py-2 text-right ${tone(b.total - a.total)}`}>{signed(b.total - a.total)}{pct !== null && <span className="ml-1 text-xs font-normal">({pct >= 0 ? '+' : ''}{fr(pct, 1)}&nbsp;%)</span>}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
