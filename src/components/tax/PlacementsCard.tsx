import type { PlacementTax } from '@/placementTax';
import { eur0 } from '@/format';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
const dateFr = (iso: string) => iso.split('-').reverse().join('/');

/** « Tes placements »: what each account would leave after tax if it were emptied today. */
export default function PlacementsCard({ data, year }: { data: PlacementTax; year: number }) {
  const known = data.rows.filter((r) => r.tax !== null);
  const gain = known.reduce((s, r) => s + r.gain, 0), tax = known.reduce((s, r) => s + (r.tax ?? 0), 0);
  const cell = 'py-2.5 pl-4 text-right';
  return (
    <section className={`${DASH_FRAME} px-5 py-5 sm:px-6`} aria-label="Tes placements">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
        <h2 className="text-[15px] font-semibold text-ink">Tes placements : ce qui te resterait en retirant tout aujourd’hui</h2>
        <span className="text-[12.5px] text-ink-muted">Rien n’est dû tant que tu ne retires pas</span>
      </div>
      <table className="num mt-1 w-full text-[13.5px]">
        <thead><tr className="text-xs text-ink-muted">
          <th className="py-2 text-left font-normal">Compte</th><th className="py-2 pl-4 text-right font-normal">Gain actuel</th><th className="py-2 pl-4 text-right font-normal">Taux sur le gain</th><th className="py-2 pl-4 text-right font-normal">Impôt</th><th className="py-2 pl-4 text-right font-normal">Gain après impôt</th>
        </tr></thead>
        <tbody>
          {data.rows.map((r) => (
            <tr key={r.id} className="border-t border-line align-top">
              <td className="py-2.5"><div className="font-semibold text-ink">{r.name}</div><div className="text-xs text-ink-muted">{r.note}{r.betterOn && <>, le <b className="font-semibold text-ink">{dateFr(r.betterOn)}</b></>}</div></td>
              <td className={`${cell} text-ink`}>{signed(r.gain)}</td>
              <td className={`${cell} text-ink-muted`}>{r.rate}</td>
              <td className={`${cell} text-ink`}>{r.tax === null ? '—' : eur0(r.tax)}</td>
              <td className={`${cell} font-semibold text-ink`}>{r.tax === null ? '—' : signed(r.gain - r.tax)}</td>
            </tr>
          ))}
          {known.length > 1 && (
            <tr className="border-t-[1.5px] border-line-strong font-semibold text-ink">
              <td className="py-2.5">Total{known.length < data.rows.length ? ' des comptes calculés' : ''}</td><td className={cell}>{signed(gain)}</td><td className={cell} /><td className={cell}>{eur0(tax)}</td><td className={cell}>{signed(gain - tax)}</td>
            </tr>
          )}
        </tbody>
      </table>
      {data.sales && (
        <p className="num mt-2 rounded-lg bg-bg-hover px-3 py-2.5 text-[13px] text-ink">
          Ventes de {year} sur ton compte-titres : {signed(data.sales.net)}. {data.sales.tax > 0
            ? <>À déclarer au printemps {year + 1}, environ <b className="font-semibold">{eur0(data.sales.tax)}</b> d’impôt.</>
            : data.sales.net < 0 ? 'Pas d’impôt, et cette perte se déduira de tes gains des 10 prochaines années : pense à la déclarer.' : 'Pas d’impôt.'}
        </p>
      )}
      <p className="mt-2 text-xs text-ink-muted">Estimation d’après les ordres et dividendes notés dans l’appli, aux taux forfaitaires. Les pertes des années passées ne sont pas connues de l’appli.</p>
    </section>
  );
}
