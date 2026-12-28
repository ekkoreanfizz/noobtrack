import Loading from '@/components/Loading';
import Retry from '@/components/Retry';
import type { Week } from '@/weekSummary';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { eur, fr } from '@/format';

const pct = (v: number) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), 1)}\u00a0%`;
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur(Math.abs(v), 0)}`;
const tone = (v: number) => (v >= 0.05 ? 'text-gain' : v <= -0.05 ? 'text-accent-red' : 'text-ink-muted');

/** « Tes lignes sur la semaine »: every line since Monday, best first, with what it made in euros. */
export default function WeekSummary({ week, failed, hasLines, count, reading }: { count: number; week: Week | null; failed: boolean; hasLines: boolean; reading: boolean }) {
  const lines = week?.lines ?? [];
  const max = Math.max(...lines.map((l) => Math.abs(l.pct)), 0.1);
  return (
    <section aria-label="Tes lignes depuis lundi" className={`${DASH_FRAME} px-6 py-4`}>
      <h2 className="text-[15px] font-semibold text-ink">Tes lignes depuis lundi</h2>
      <p className="mt-0.5 text-[13px] text-ink-muted">De la meilleure à la moins bonne, dernier cours contre la clôture du vendredi d’avant.</p>
      {!hasLines ? <p className="mt-3 text-[13px] text-ink-muted">Ajoute tes actions et tes ETF dans Investissements pour voir ici celles qui ont le plus bougé.</p>
        : failed ? <p className="mt-3 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Les cours de la semaine n’ont pas pu être lus (connexion ou Yahoo Finance indisponible). <Retry /></p>
        : !week || reading ? <Loading text="Lecture des cours de la semaine…" rows={Math.round(count * 1.3)} className="mt-3" />
        : !lines.length ? <p className="mt-3 text-[13px] text-ink-muted">Pas assez de cours pour tes lignes cette semaine.</p> : (
          <ul className="mt-2 divide-y divide-line">
            {lines.map((l) => (
              <li key={l.key} className="grid grid-cols-[minmax(0,1fr)_120px_150px] items-center gap-3 py-1.5 text-[13.5px]" title={`${l.name} : ${pct(l.pct)} depuis lundi, soit environ ${signed(l.eur)} sur ta ligne`}>
                <span className="min-w-0 truncate text-ink">{l.name}</span>
                <span className="relative h-2 rounded-full bg-bg-hover">
                  <span className={`absolute top-0 h-2 rounded-full ${l.pct >= 0 ? 'left-1/2 bg-[#5fb67f]' : 'right-1/2 bg-[#e08a7c]'}`} style={{ width: `${(Math.abs(l.pct) / max) * 50}%` }} />
                </span>
                <span className={`num text-right font-medium ${tone(l.pct)}`}>{pct(l.pct)} <span className="font-normal text-ink-muted">· {signed(l.eur)}</span></span>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
