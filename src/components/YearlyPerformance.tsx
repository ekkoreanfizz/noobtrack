import { yearRows, type DailyCloses, type PerfPoint } from '@/dailyPerformance';
import { fr } from '@/format';

/**
 * What the performance is compared with: funds in euros that reinvest the dividends, so that both sides count them
 * (an index itself leaves them out, and the American ones are in dollars). `old`: the index offered before 1.9.20.
 */
export const BENCHMARKS: { symbol: string; label: string; fund: string; old?: string }[] = [
  { symbol: 'CW8.PA', label: 'MSCI World', fund: 'Amundi MSCI World (CW8)' },
  { symbol: '500.PA', label: 'S&P 500', fund: 'Amundi S&P 500 (500)', old: '^GSPC' },
  { symbol: 'CACC.PA', label: 'CAC 40', fund: 'Amundi CAC 40 Acc (CACC)', old: '^FCHI' },
  { symbol: 'C50.PA', label: 'Euro Stoxx 50', fund: 'Amundi Euro Stoxx 50 (C50)', old: '^STOXX50E' },
  { symbol: 'PUST.PA', label: 'Nasdaq 100', fund: 'Amundi PEA Nasdaq-100 (PUST)', old: '^NDX' },
];

const pctS = (v: number | null) => (v === null || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${fr(Math.abs(v), 1)}\u00a0%`);
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/**
 * Performance year by year, under the daily curve and read on it: shown only once there are 2 years or more
 * (with a single year, it repeats the curve).
 */
export default function YearlyPerformance({ perf, closes, label }: { perf: PerfPoint[]; closes: DailyCloses | undefined; label: string }) {
  const rows = yearRows(perf, closes);
  if (rows.length < 2) return null;
  return (
    <div className="mt-4">
      <h3 className="text-[13.5px] font-semibold text-ink">Année par année</h3>
      <table className="num mt-1 w-full text-[13px]">
        <thead className="text-ink-muted"><tr><th className="py-1 text-left font-normal">Année</th><th className="text-right font-normal">Ton compte</th><th className="text-right font-normal">{label}</th><th className="text-right font-normal">Écart</th><th className="hidden text-right font-normal sm:table-cell">Ton compte, cumulé</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.year} className="border-t border-line">
              <td className="py-1.5 text-ink">{r.year}{r.partial ? <span className="text-ink-muted"> (depuis {MONTHS[Number(r.from.slice(5, 7)) - 1]})</span> : ''}{r.year === new Date().getFullYear() ? <span className="text-ink-muted"> (en cours)</span> : ''}</td>
              <td className={`whitespace-nowrap pl-2 text-right ${r.pct >= 0 ? 'text-gain' : 'text-accent-red'}`}>{pctS(r.pct)}</td>
              <td className="whitespace-nowrap pl-2 text-right text-ink-muted">{pctS(r.bench)}</td>
              <td className="whitespace-nowrap pl-2 text-right text-ink">{pctS(r.bench === null ? null : r.pct - r.bench)}</td>
              <td className="hidden whitespace-nowrap text-right text-ink sm:table-cell">{pctS(r.cumulativePct)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
