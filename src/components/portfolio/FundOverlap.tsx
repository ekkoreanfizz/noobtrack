import type { Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { breakdown, exposureOf, isFund, UNKNOWN } from '@/exposure';
import { exposurePositions } from '@/exposureLines';
import { assetClass } from '@/allocation';
import Help from '@/components/analysis/Help';
import { fr } from '@/format';

/** Share funds that invest mostly in the same country (a bond fund lends money, it holds none of these shares), and where the whole money goes (countries, then the biggest sector). */
export function overlapOf(positions: ComputedPosition[], holdings: Holding[]) {
  const holdingOf = (p: ComputedPosition) => holdings.find((h) => h.ticker === p.ticker && h.envelopeId === p.envelopeId);
  const expo = exposurePositions(positions, holdings);
  const funds = expo.kept.filter((p) => isFund(holdingOf(p)) && assetClass(holdingOf(p), p.name) === 'Actions').map((p) => ({ name: p.name, value: p.value, countries: exposureOf(holdingOf(p)).countries }));
  // The country the most money of the funds goes to.
  const byCountry = new Map<string, number>();
  for (const f of funds) for (const [c, pct] of Object.entries(f.countries)) if (c !== UNKNOWN) byCountry.set(c, (byCountry.get(c) ?? 0) + (f.value * pct) / 100);
  const main = [...byCountry].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const same = main ? funds.filter((f) => (f.countries[main] ?? 0) >= 50).map((f) => ({ name: f.name, pct: f.countries[main] })) : [];
  const countries = breakdown(expo.kept, holdings, 'countries').filter((c) => c.name !== UNKNOWN && c.value > 0.005);
  const sector = breakdown(expo.kept, holdings, 'sectors').filter((s) => s.name !== UNKNOWN)[0] ?? null;
  return { main, same, countries, sector, total: expo.total, known: countries.reduce((s, c) => s + c.value, 0) };
}

/** « Tes ETF qui se recoupent »: shown when at least two funds invest mostly in the same country. */
export default function FundOverlap({ positions, holdings }: { positions: ComputedPosition[]; holdings: Holding[] }) {
  const o = overlapOf(positions, holdings);
  if (o.same.length < 2 || !o.main || o.total <= 0) return null;
  const of = (v: number) => (v / o.total) * 100;
  const mainPct = of(o.countries.find((c) => c.name === o.main)?.value ?? 0);
  return (
    <div>
      <h2 className="text-[15px] font-semibold text-ink">Tes ETF qui se recoupent</h2>
      <p className="mt-0.5 text-[13px] text-ink-muted">{o.same.map((f) => f.name).join(' + ')}</p>
      <p className="mt-3 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">
        Tes {o.same.length} fonds investissent tous surtout {o.main === 'États-Unis' ? 'aux États-Unis' : `en ${o.main}`} ({o.same.map((f) => `${fr(f.pct, 0)}\u00a0%`).join(', ')}) : les plus grandes entreprises de ce pays s’y retrouvent plusieurs fois. Au total, {fr(mainPct, 0)}&nbsp;% de ton argent en Bourse y est investi.
      </p>
      <p className="mt-2 text-[11.5px] text-ink-faint">Calculé avec les pays et secteurs déjà connus pour chaque fonds (fiche vérifiée, justETF ou collés à la main), pas entreprise par entreprise.</p>
    </div>
  );
}

/** The same in one line, under « Ce qui pèse le plus » (Mon risque). */
export function OverlapLine({ positions, holdings }: { positions: ComputedPosition[]; holdings: Holding[] }) {
  const { same, main } = overlapOf(positions, holdings);
  if (same.length < 2 || !main) return null;
  return (
    <p className="mt-auto border-t border-line-soft pt-2.5 text-[13px] text-ink-muted">
      <b className="font-semibold text-ink">{same.length} ETF se recoupent</b> : ils suivent surtout {main === 'États-Unis' ? 'les États-Unis' : `le même pays (${main})`}, avec les mêmes grandes entreprises.
      <Help text={`${same.map((f) => `${f.name} : ${fr(f.pct, 0)}\u00a0%`).join('\n')}\n\nCalculé avec les pays connus de chaque ETF d’actions, pas entreprise par entreprise.`} />
    </p>
  );
}
