import { yearRows, type DailyCloses, type PerfPoint } from '@/dailyPerformance';
import { fr } from '@/format';

/** Yahoo symbols of the comparison indices (prices in their own currency, dividends not included). */
export const BENCHMARKS = [
  { symbol: 'CW8.PA', label: 'MSCI World', note: 'via l’ETF Amundi MSCI World (CW8), en euros' },
  { symbol: '^GSPC', label: 'S&P 500', note: 'indice en dollars, hors dividendes' },
  { symbol: '^FCHI', label: 'CAC 40', note: 'indice hors dividendes' },
  { symbol: '^STOXX50E', label: 'Euro Stoxx 50', note: 'indice hors dividendes' },
  { symbol: '^NDX', label: 'Nasdaq 100', note: 'indice en dollars, hors dividendes' },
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
