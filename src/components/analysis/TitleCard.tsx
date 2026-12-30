import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import type { Candle } from '@/priceStats';
import type { LineDividend } from '@/dividendStats';
import { trends } from '@/chartTrends';
import { watchSignals } from '@/chartPatterns';
import { useCompany } from '@/useCompany';
import { chartVerdict, companyVerdict, dividendVerdict, scoreVerdict, type Tone, type Verdict } from '@/glance';
import { useScore } from '@/components/scores/ScoreCard';
import { fr } from '@/format';

const DOT: Record<Tone, string> = { info: 'bg-brand', good: 'bg-gain', mid: 'bg-accent-amber', bad: 'bg-accent-red', none: 'bg-line-strong' };
const pct = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), d)}\u00a0%`;
const tone = (v: number) => (v > 0 ? 'text-gain' : v < 0 ? 'text-accent-red' : 'text-ink-muted');

export interface Stat { label: string; value: string; tone?: number; hint?: string }

/**
 * One title (a line or a watchlist title) as a card: its name, its day, two or three figures, and
 * the three verdicts « en un coup d’œil » (chart, company, dividend). A click opens its sheet.
 */
export default function TitleCard({ name, sub, symbol, day, stats, pts, isin, fund = false, dividend, yieldPct, badge, onOpen, onRemove }: {
  name: string; sub: string; /** Its exact Yahoo symbol, when known: its score. */ symbol?: string; day: number | null; stats: Stat[]; pts: Candle[] | undefined; isin?: string;
  /** An ETF or a fund: no company accounts to read. */
  fund?: boolean;
  /** The line with its dividend history (a line); for a watchlist title, the yield alone. */
  dividend?: LineDividend | null; yieldPct?: number | null; badge?: ReactNode; onOpen: () => void; onRemove?: () => void;
}) {
  const score = useScore(!fund && symbol ? symbol : null);
  const co = useCompany(fund ? undefined : isin);
  const chart: Verdict = pts ? chartVerdict(trends(pts), watchSignals(pts)) : { tone: 'none', word: 'Lecture…', why: 'lecture des cours' };
  const company: Verdict = fund ? { tone: 'none', word: 'Fonds (ETF)', why: 'un fonds regroupe plusieurs entreprises : pas de comptes à lire' } : scoreVerdict(score) ?? companyVerdict(co.data?.years, !isin ? 'noisin' : co.loading && !co.data ? 'loading' : co.error && !co.data ? 'error' : 'ok');
  const div: Verdict = dividend !== undefined ? dividendVerdict(dividend)
    : yieldPct ? { tone: 'mid', word: `${fr(yieldPct, 1)}\u00a0% par an`, why: 'dividendes des 12 derniers mois ÷ cours' } : { tone: 'none', word: 'Pas de dividende', why: 'rien versé sur 12 mois' };
  // An ETF has no company to read, and often no dividend: nothing empty on its card.
  const all: [string, Verdict][] = [['Graphique', chart], ['Entreprise', company], ['Dividende', div]];
  const verdicts = fund ? all.filter(([l, v]) => l === 'Graphique' || (l === 'Dividende' && v.tone !== 'none')) : all;
  const shown = fund ? stats.filter((s) => s.label !== 'Dividende' || s.value !== '—') : stats;
  return (
    <div className="group relative rounded-2xl border-[1.5px] border-line bg-bg-card shadow-[0_2px_0_rgb(var(--line))] transition hover:border-line-strong/70 hover:shadow-[0_2px_0_rgb(var(--line)),0_6px_16px_rgb(43_33_24/0.08)]">
      <button type="button" onClick={onOpen} className="block w-full px-4 pb-3 pt-3.5 text-left" title={`Ouvrir la fiche de ${name} : graphique, entreprise, dividende`}>
        <div className={`flex items-start justify-between gap-3 ${onRemove ? "pr-6" : ""}`}>
          <div className="min-w-0">
            <div className="truncate text-[15px] font-medium text-ink">{name}</div>
          </div>
          {day !== null && <span className={`num shrink-0 rounded-full px-2 py-0.5 text-[12.5px] font-medium ${day >= 0 ? 'bg-gain/10 text-gain' : 'bg-accent-red/10 text-accent-red'}`} title="Depuis la clôture de la veille">{pct(day, 2)}</span>}
        </div>
        {/* The label is under the name: beside it, it hid the end of the name. */}
        <div className="mt-0.5 flex min-h-[22px] items-center justify-between gap-2"><span className="min-w-0 truncate text-xs text-ink-muted" title={sub}>{sub}{fund && !/ETF|Fonds/.test(sub) ? ' · ETF' : ''}</span>{badge && <span className="shrink-0 leading-none">{badge}</span>}</div>
        <div className={`num mt-3 grid gap-2 ${shown.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {shown.map((s) => (
            <div key={s.label} className="min-w-0 rounded-lg bg-bg-hover/70 px-2 py-1.5" title={s.hint}>
              <div className="truncate text-[11px] text-ink-muted">{s.label}</div>
              <div className={`truncate text-[13.5px] font-medium ${s.tone === undefined ? 'text-ink' : tone(s.tone)}`}>{s.value}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3">
          {verdicts.map(([label, v]) => (
            <div key={label} className="min-w-0 text-[12.5px]" title={`${label} : ${v.word}, ${v.why}`}>
              <div className="text-[11px] text-ink-muted">{label}</div>
              <div className="flex items-center gap-2"><i className={`h-2 w-2 shrink-0 rounded-full ${DOT[v.tone]}`} />
              <span className="min-w-0 truncate font-medium text-ink">{v.word === 'Pas de dividende' ? 'Aucun' : v.word}</span></div>
            </div>
          ))}
        </div>
      </button>
      {onRemove && (
        <button type="button" onClick={onRemove} className="absolute right-2.5 top-2.5 rounded p-1 text-ink-faint opacity-0 hover:bg-bg-hover hover:text-ink group-hover:opacity-100" title={`Ne plus suivre ${name}`} aria-label={`Ne plus suivre ${name}`}><X size={14} /></button>
      )}
    </div>
  );
}
