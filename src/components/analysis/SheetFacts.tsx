import type { ReactNode } from 'react';
import { eur, fr } from '@/format';
import { dayFr } from '@/chartDates';
import { maxDrawdown, riskOf, versusFund, type Candle } from '@/priceStats';
import { dayLabel, pctS, RISK_CLS, toneOf } from '@/components/analysis/fmt';
import Help from '@/components/analysis/Help';
import { HELP } from '@/helpTexts';

const block = 'num text-[12px] leading-snug text-ink-muted', ruled = ' border-t border-line pt-2.5', head = 'text-[12.5px] font-semibold text-ink';
const two = (cells: [string, number | null][]) => <div className="mt-0.5 flex gap-5">{cells.map(([label, v]) => <div key={label}><div>{label}</div><div className={`text-[16px] font-semibold ${v === null ? 'text-ink-faint' : toneOf(v)}`}>{v === null ? '—' : pctS(v)}</div></div>)}</div>;

/** Under the 52 weeks beside the chart, or in a card of their own (`card`) when the window is too low: how much the title moves, its last big move, and the same money in an ETF World (or its change when it is not held). */
export default function SheetFacts({ pts, move, held, name, first, vs, undated = null, reading, card = false }: {
  pts: Candle[]; /** Left out when the technical reading already tells it. */ move: { index: number; pct: number } | null; held: boolean; name: string; first: string | null; vs: ReturnType<typeof versusFund> | null; /** Gain on the average cost, when the real date of the purchase is not known: no ETF to compare with. */ undated?: number | null; reading: boolean; card?: boolean;
}) {
  const risk = riskOf(pts), dd = maxDrawdown(pts), last = pts[pts.length - 1], then = move && pts[move.index];
  const ago = (n: number) => (pts.length > n ? (last.close / pts[pts.length - 1 - n].close - 1) * 100 : null);
  let since: ReactNode;
  if (!held) since = <><div className={head}>Le cours a fait<Help text={HELP.perf} /></div>{two([['sur 1 an', ago(252)], ['sur 5 ans', ago(1260)]])}</>;
  else if (undated !== null) since = <><div className={head}>Ta ligne, face à ton PRU</div><div className={`text-[16px] font-semibold ${toneOf(undated)}`}>{pctS(undated)}</div><div>Date d’achat non connue : pas de comparaison avec un ETF.</div></>;
  else since = <div title="Chaque achat (et vente) de cette ligne rejoué sur un ETF MSCI World (Amundi, CW8) au cours de clôture du même jour.">
    <div className={head}>Depuis ton achat{first ? ` (${dayLabel(first, true)})` : ''}<Help text={HELP.sinceBuy} /></div>
    {vs ? <>{two([[name.length > 18 ? 'Ta ligne' : name, vs.line], ['ETF MSCI World', vs.fund]])}<div className="mt-0.5">≈ <b className="text-ink">{eur(Math.abs(vs.diff), 0)}</b> de {vs.diff >= 0 ? 'plus' : 'moins'} avec l’ETF</div></> : <div>{reading ? 'Lecture…' : 'Pas d’achat enregistré à comparer.'}</div>}
  </div>;
  const body = (
    <>
      <div className={card ? block : block + ruled}>{since}</div>
      <div className={card ? `${block} border-l border-line pl-4` : block + ruled}>
        <div className="flex items-center justify-between gap-2"><span className={head}>Risque sur 1 an<Help text={HELP.risk} /></span>{risk && <span className={`rounded-full px-2 py-0.5 font-semibold ${RISK_CLS[risk.label]}`}>{risk.label}</span>}</div>
        {dd && <div className="mt-0.5">Pire baisse : <b className="text-accent-red">{pctS(dd.pct)}</b> ({dayLabel(dd.from)} → {dayLabel(dd.to)})</div>}
        {risk && <div>±{fr(risk.avgMove, 1)}{'\u00a0'}% par jour en moyenne</div>}
        {then && <div title="Gros mouvement : au moins 3 % en une séance et deux fois le mouvement habituel du titre, sur les 6 derniers mois">Dernier gros mouvement : <b className="text-ink">{pctS(move.pct)}</b> le {dayFr(then.date)}, {pctS((last.close / then.close - 1) * 100)} depuis</div>}
      </div>
    </>
  );
  return card ? <div className="grid grid-cols-2 gap-4 rounded-xl border border-line bg-bg-card px-4 py-3">{body}</div> : body;
}
