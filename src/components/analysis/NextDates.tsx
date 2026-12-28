import { useEffect, useState } from 'react';
import { daysTo, inDays, isoOf, type ResultDate } from '@/agenda';
import { nextDividend } from '@/dividendsAuto';
import Help from '@/components/analysis/Help';

interface Dates { result: ResultDate | null; dividend: { date: string; amount: number } | null }
const read = new Map<string, { at: number; dates: Dates }>();
const post = (url: string, body: object) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
const words = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', o);

/** The next results (date set by the company) and the next dividend (last year's, one year later). Nothing when neither is known. */
export default function NextDates({ symbol }: { symbol: string }) {
  const [dates, setDates] = useState<Dates | null>(() => read.get(symbol)?.dates ?? null);
  const today = isoOf(new Date());
  useEffect(() => {
    const old = read.get(symbol);
    setDates(old?.dates ?? null);
    if (old && Date.now() - old.at < 3600 * 1000) return;
    let live = true;
    const from = new Date(); from.setFullYear(from.getFullYear() - 1);
    Promise.all([
      post('/api/agenda', { tickers: [symbol] }).then((j: { results?: ResultDate[] | null }) => j.results?.find((r) => r.ticker === symbol) ?? null).catch(() => undefined),
      post('/api/dividends', { tickers: [symbol], from: isoOf(from) }).then((j) => nextDividend(j.results?.[symbol]?.dividends ?? [], today)).catch(() => undefined),
    ]).then(([result, dividend]) => {
      const got = { result: result ?? null, dividend: dividend ?? null };
      if (result !== undefined && dividend !== undefined) read.set(symbol, { at: Date.now(), dates: got });
      if (live) setDates(got);
    });
    return () => { live = false; };
  }, [symbol, today]);
  const result = dates?.result && daysTo(dates.result.date, today) >= 0 ? dates.result : null, div = dates?.dividend;
  if (!result && !div) return null;
  const row = 'flex items-baseline justify-between gap-2 py-[3px] text-[13px] text-ink-muted';
  return (
    <div aria-label="Prochaines dates" className="border-t border-line pt-4">
      <h3 className="mb-2 text-[14px] font-semibold text-ink">Prochaines dates<Help text="Résultats : date lue sur Yahoo Finance, qui ne la donne pas comme une estimation. Dividende : estimation, le même mois que l’an dernier ; l’entreprise peut le changer ou le supprimer." /></h3>
      {result && <div className={row} title={inDays(result.date, today)}><span>Résultats</span><b className="font-semibold text-ink">{words(result.date, { day: 'numeric', month: 'long' })}</b></div>}
      {div && <div className={row} title="Estimation : le même mois que l’an dernier"><span>Dividende</span><b className="font-semibold text-ink">vers {words(div.date, { month: 'long' })}</b></div>}
    </div>
  );
}
