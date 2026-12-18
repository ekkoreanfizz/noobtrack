import type { TodaySummary } from '@/components/analysis/TodayList';

const box = 'rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5';
const TONE = {
  up: { label: 'En hausse', hint: 'Sortie par le haut, record ou rebond confirmé', border: 'border-[#9fdcb4]', text: 'text-[#c9f0d6]' },
  down: { label: 'En baisse', hint: 'Sortie par le bas ou cassure confirmée', border: 'border-[#f2a99f]', text: 'text-[#ffc9c2]' },
  watch: { label: 'À surveiller', hint: 'Près d’un grand niveau, RSI extrême, volume inhabituel…', border: 'border-[#f0c674]', text: 'text-[#f7dc9e]' },
} as const;

/**
 * Band of « Analyse des titres »: what happens today on the lines and the watchlist (rising, falling,
 * to watch) and the three strongest signals, each one opening its fiche.
 */
export default function AnalysisHero({ summary, lines, watched }: { summary: TodaySummary | null; lines: number; watched: number }) {
  const hot = summary ? summary.up + summary.down + summary.watch : 0;
  return (
    <section aria-label="Aujourd’hui sur tes titres" className="grid gap-6 rounded-2xl border-[1.5px] border-[#4a3222] bg-[linear-gradient(135deg,#4a3222_0%,#6b4a32_60%,#7d5a3f_100%)] px-6 py-6 text-white shadow-[0_3px_0_#3a2618,0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="text-[13px] text-[#e9dccd]">Aujourd’hui sur tes titres · {lines} ligne{lines > 1 ? 's' : ''} et {watched} en watchlist</div>
        <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[46px]">
          {!summary ? '…' : hot ? `${hot} à regarder` : 'Rien à signaler'}
        </div>
        <div className="mt-0.5 text-[13px] text-[#e9dccd]">{!summary ? 'Lecture des cours…' : `sur ${summary.total} titre${summary.total > 1 ? 's' : ''} suivi${summary.total > 1 ? 's' : ''}, d’après les cours de clôture`}</div>
        <div className="num mt-4 grid grid-cols-3 gap-2.5">
          {(['up', 'down', 'watch'] as const).map((k) => (
            <div key={k} className={`${box} border-l-[3px] ${TONE[k].border}`} title={TONE[k].hint}>
              <div className="text-xs text-[#e9dccd]">{TONE[k].label}</div>
              <div className={`mt-0.5 text-[22px] font-semibold ${TONE[k].text}`}>{summary ? summary[k] : '—'}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-col">
        <span className="text-[13px] text-[#e9dccd]">Les signaux du jour</span>
        {!summary ? <p className="mt-3 text-[13px] text-[#e9dccd]">Lecture des cours…</p>
          : !summary.top.length ? <p className="mt-3 max-w-md text-[13px] text-[#e9dccd]">Aucun titre près d’un grand niveau, aucune cassure ni RSI extrême aujourd’hui.</p> : (
            <ul className="mt-2.5 flex flex-col gap-2">
              {summary.top.map(({ title, item }) => (
                <li key={title.symbol}>
                  <button type="button" onClick={title.open} title={`Ouvrir la fiche de ${title.name}`}
                    className={`flex w-full items-center gap-3 rounded-r-xl border border-l-[3px] border-white/15 bg-white/[0.07] px-3.5 py-2.5 text-left hover:bg-white/[0.14] ${TONE[item.tone].border}`}>
                    <span className="w-[150px] shrink-0 truncate text-[14px] font-semibold">{title.name}</span>
                    <span className="min-w-0 flex-1 truncate text-[13px] text-[#f1e6da]">{item.reasons.join(' · ')}</span>
                    <span className="shrink-0 text-[11.5px] text-[#e0cfbd]">{title.from === 'ligne' ? 'ta ligne' : 'watchlist'} ›</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        {summary && hot > summary.top.length && <p className="mt-2 text-[12.5px] text-[#e0cfbd]">Les {hot - summary.top.length} autres sont dans « À regarder aujourd’hui », juste en dessous.</p>}
      </div>
    </section>
  );
}
