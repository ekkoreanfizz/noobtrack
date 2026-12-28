import { useEffect, useState } from 'react';
import type { TitleEngine } from '@/titleChart/engine';
import { RSI_MAX, RSI_MIN, savedDays, saveDays, validDays } from '@/titleChart/rsiDays';
import { RSI_HIGH, RSI_LOW } from '@/titleChart/rsiPane';
import { currentUiZoom } from '@/uiZoom';
import Help from '@/components/analysis/Help';
import { HELP } from '@/helpTexts';

const WORD = { h: 'heures', j: 'jours', s: 'semaines', m: 'mois' };

/** Just over the strip of the RSI, on the volume, so as not to hide its line: its number of candles, typed, and where it stands now. */
export default function RsiTag({ e }: { e: TitleEngine }) {
  const [days, setDays] = useState(savedDays), [text, setText] = useState(String(days)), [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    /* A frame asked for just before the chart is taken away must not read it any more. */
    let live = true;
    const place = () => { if (live) setTop(e.rsiTop / currentUiZoom()); };
    const seen = new ResizeObserver(() => requestAnimationFrame(place)), wait = window.setTimeout(place, 60), stop = e.on(() => requestAnimationFrame(place));
    seen.observe(e.box);
    return () => { live = false; seen.disconnect(); window.clearTimeout(wait); stop(); };
  }, [e]);
  const type = (t: string) => { const clean = t.replace(/\D/g, '').slice(0, 3), n = Number(clean); setText(clean); if (validDays(n)) { setDays(n); saveDays(n); e.setRsiDays(n); } };
  const now = e.moods[e.moods.length - 1] ?? null;
  const mood = now === null ? null : now <= RSI_LOW ? { t: 'Survendu', c: 'bg-gain text-white' } : now >= RSI_HIGH ? { t: 'Suracheté', c: 'bg-accent-red text-white' } : { t: 'Neutre', c: 'bg-bg-hover text-ink' };
  if (top === null) return null;
  return (
    <div className="num absolute left-[54px] z-[3] flex items-center gap-1.5 rounded-md bg-bg-card/90 px-1.5 text-[11.5px] text-ink-muted" style={{ top: top - 23 }}>
      <b className="font-semibold text-ink">RSI</b>
      <input inputMode="numeric" value={text} onChange={(x) => type(x.target.value)} onFocus={(x) => x.target.select()} onBlur={() => setText(String(days))} onKeyDown={(x) => { if (x.key === 'Enter') x.currentTarget.blur(); }}
        aria-label="Nombre de bougies du RSI" title={`De ${RSI_MIN} à ${RSI_MAX}`} className="input-base num w-[34px] rounded px-0.5 py-0 text-center text-[11.5px] font-semibold" />{WORD[e.unit]}<Help text={HELP.rsi} />
      {mood && <span className={`rounded-full px-2 font-semibold ${mood.c}`}>{Math.round(now!)} {mood.t}</span>}
    </div>
  );
}
