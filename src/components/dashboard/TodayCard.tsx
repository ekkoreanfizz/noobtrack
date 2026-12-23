import type { TabId } from '@/components/Sidebar';
import type { ComputedPosition } from '@/positions';
import { cleanName, keyOf, moodOf, type DayQuote } from '@/recap';
import { useIndices } from '@/useIndices';
import { noQuoteText } from '@/dayGain';
import { eur0, fr } from '@/format';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';

const pct = (v: number) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), v !== 0 && Math.abs(v) < 10 ? 2 : 1)}\u00a0%`;
const tone = (v: number) => (v > 0 ? 'text-gain' : v < 0 ? 'text-accent-red' : 'text-ink');

/** The line that moved most in today's session (up or down), among the lines whose daily move is known. */
export function lineOfDay(positions: Pick<ComputedPosition, 'ticker' | 'envelopeId' | 'name' | 'value'>[], daily: Map<string, DayQuote> | null) {
  let best: { name: string; pct: number } | null = null;
  for (const p of positions) {
    const d = daily?.get(keyOf(p));
    if (!d || !(p.value > 0)) continue;
    if (!best || Math.abs(d.pct) > Math.abs(best.pct)) best = { name: cleanName(p.name), pct: d.pct };
  }
  return best;
}

function Box({ label, tip, children, green }: { label: string; tip: string; children: React.ReactNode; green?: boolean }) {
  return (
    <div title={tip} className={`flex min-w-0 flex-col justify-center rounded-xl border-[1.5px] px-3.5 py-3 ${green ? 'border-gain/25 bg-gain/10' : 'border-line bg-bg-hover/60'}`}>
      <span className="text-[12.5px] text-ink-muted">{label}</span>
      {children}
    </div>
  );
}

/** « Aujourd’hui »: the user's session, the line of the day and the market mood (VIX). */
export default function TodayCard({ mine, missing, line, ready, go }: {
  /** The session's moves have been read (or failed): false while they load. */
  ready: boolean;
  /** Lines without a price of the day. */
  missing: string[];
  mine: { eur: number; pct: number } | null;
  line: { name: string; pct: number } | null;
  go: (t: TabId) => void;
}) {
  const indices = useIndices();
  const vix = indices?.find((i) => i.id === 'vix')?.price ?? null;
  const mood = moodOf(vix);
  const wait = '—';
  const none = ready ? 'aucune ligne cotée' : 'cours pas encore lus';
  const big = 'font-display num mt-0.5 text-[20px] font-semibold';
  return (
    <DashCard label="Aujourd’hui">
      <DashTitle title="Aujourd’hui" right={<button type="button" onClick={() => go('market')} className="text-[13px] font-semibold text-brand hover:underline">Le marché ›</button>} />
      <div className="mt-3 grid flex-1 grid-cols-3 gap-2.5">
        <Box green label="Tes titres" tip={`Variation de la séance du jour (depuis la clôture de la veille) sur tes lignes qui ont un cours du jour.${noQuoteText(missing)}`}>
          {mine ? <><b className={`${big} ${tone(mine.eur)}`}>{mine.eur >= 0 ? '+' : '−'}{eur0(Math.abs(mine.eur))}</b><span className="num truncate text-xs text-ink-muted">{pct(mine.pct)} sur la séance</span></>
            : <><b className={`${big} text-ink-muted`}>{wait}</b><span className="text-xs text-ink-muted">{none}</span></>}
        </Box>
        <Box label="La ligne du jour" tip="Ta ligne qui a le plus bougé sur la séance, en hausse ou en baisse.">
          {line ? <><b className={`${big} ${tone(line.pct)}`}>{pct(line.pct)}</b><span className="truncate text-xs text-ink-muted">{line.name}</span></>
            : <><b className={`${big} text-ink-muted`}>{wait}</b><span className="text-xs text-ink-muted">{none}</span></>}
        </Box>
        <Box label="Ambiance" tip={mood ? `Ambiance du marché américain d’après l’${mood.hint}.` : 'Ambiance du marché d’après l’indice de peur VIX, pas encore lu.'}>
          {mood ? <><b className={`${big} ${mood.tone === 'ok' || mood.tone === 'mid' ? 'text-ink' : 'text-accent-red'}`}>{mood.label[0].toUpperCase() + mood.label.slice(1)}</b>
            <span className="truncate text-xs text-ink-muted">{mood.tone === 'ok' ? 'peu d’inquiétude' : mood.tone === 'mid' ? 'inquiétude normale' : mood.tone === 'warn' ? 'marché inquiet' : 'forte inquiétude'}</span></>
            : <><b className={`${big} text-ink-muted`}>{wait}</b><span className="text-xs text-ink-muted">{indices === null ? 'lecture…' : 'indice de peur pas lu'}</span></>}
        </Box>
      </div>
    </DashCard>
  );
}
