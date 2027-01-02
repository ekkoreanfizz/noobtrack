import type { Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { isFund } from '@/exposure';
import { eur, fr } from '@/format';

/** Yearly fees (TER, justETF) of each fund on the amount held. */
export function fundCosts(positions: ComputedPosition[], holdings: Holding[]) {
  const rows = new Map<string, { name: string; value: number; pct: number | null; known: boolean }>();
  for (const p of positions) {
    const h = holdings.find((x) => x.ticker === p.ticker && x.envelopeId === p.envelopeId);
    if (!isFund(h) || h?.type === 'SCPI' || p.value <= 0) continue;
    const key = (h?.isin || p.ticker).toUpperCase();
    const pct = h?.terInfo?.pct ?? null;
    const r = rows.get(key) ?? { name: p.name, value: 0, pct, known: !!h?.terInfo };
    r.value += p.value;
    rows.set(key, r);
  }
  const list = [...rows.values()].sort((a, b) => b.value - a.value);
  const priced = list.filter((r) => r.pct !== null);
  const yearly = priced.reduce((s, r) => s + (r.value * r.pct!) / 100, 0);
  const base = priced.reduce((s, r) => s + r.value, 0);
  return { list, yearly, avg: base > 0 ? (yearly / base) * 100 : null, missing: list.length - priced.length };
}

/** « Ce que te coûtent tes ETF »: fees taken every year inside the fund's price, not an extra expense. */
export default function FundCosts({ positions, holdings }: { positions: ComputedPosition[]; holdings: Holding[] }) {
  const c = fundCosts(positions, holdings);
  if (!c.list.length) return null;
  const th = 'py-1.5 font-normal';
  return (
    <div>
      <h2 className="text-[15px] font-semibold text-ink">Ce que te coûtent tes ETF</h2>
      <p className="mt-0.5 text-[13px] text-ink-muted">Frais courants prélevés chaque année dans le cours du fonds</p>
      <table className="num mt-2 w-full text-[13px]">
        <thead><tr className="border-b border-line text-left text-xs text-ink-muted"><th className={th}>Fonds</th><th className={`${th} text-right`} title="Frais totaux sur encours (TER), d’après justETF">Frais / an</th><th className={`${th} text-right`}>Sur ton montant</th></tr></thead>
        <tbody>
          {c.list.map((r) => (
            <tr key={r.name} className="border-b border-line">
              <td className="py-2 pr-3 leading-snug text-ink [overflow-wrap:anywhere]" title={r.name}>{r.name}</td>
              <td className="whitespace-nowrap py-2 pl-2 text-right align-top text-ink">{r.pct !== null ? `${fr(r.pct, 2)}\u00a0%` : <span className="text-ink-faint" title={r.known ? 'justETF n’affiche pas de frais pour ce fonds' : 'Lecture sur justETF au prochain démarrage (il faut l’ISIN du fonds)'}>{r.known ? 'inconnu' : '…'}</span>}</td>
              <td className="whitespace-nowrap py-2 pl-2 text-right align-top text-ink">{r.pct !== null ? `≈\u00a0${eur((r.value * r.pct) / 100, 0)}` : '—'}</td>
            </tr>
          ))}
          <tr className="font-medium text-ink"><td className="py-2">Total</td><td className="py-2 text-right font-normal text-ink-muted">{c.avg !== null ? `${fr(c.avg, 2)}\u00a0% en moyenne` : ''}</td><td className="py-2 text-right">{c.avg !== null ? <>≈&nbsp;{eur(c.yearly, 0)} / an</> : <span className="font-normal text-ink-muted" title="Aucun frais connu pour l’instant : justETF n’a pas encore été lu (connexion) ou ne les affiche pas">pas encore connu</span>}</td></tr>
        </tbody>
      </table>
      <p className="mt-2 text-[11.5px] text-ink-faint">Source : justETF, relu tous les 3 mois. Ces frais sont déjà inclus dans le cours : ce n’est pas une dépense en plus.{c.missing ? ` ${c.missing} fonds sans frais connus ne sont pas comptés.` : ''}</p>
    </div>
  );
}
