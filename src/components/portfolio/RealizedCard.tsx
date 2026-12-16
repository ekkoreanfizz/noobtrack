import type { AppState } from '@/types';
import { realizedGains } from '@/realized';
import { eur } from '@/format';

const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur(Math.abs(v))}`;
const date = (iso: string) => iso.split('-').reverse().join('/');

/** « Plus-values réalisées »: what the sales brought, line by line (all time and this year). */
export default function RealizedCard({ state, envelopeId }: { state: AppState; envelopeId?: string }) {
  const all = realizedGains(state);
  const lines = all.lines.filter((l) => !envelopeId || l.envelopeId === envelopeId);
  if (!lines.length) return null;
  const year = new Date().getFullYear();
  const total = lines.reduce((s, l) => s + l.gain, 0);
  const thisYear = realizedGains(state, year).lines.filter((l) => !envelopeId || l.envelopeId === envelopeId).reduce((s, l) => s + l.gain, 0);
  const env = (id: string) => state.brokerEnvelopes.find((e) => e.id === id)?.name ?? '';
  return (
    <div>
      <h2 className="text-[15px] font-semibold text-ink">Plus-values réalisées</h2>
      <p className="num mt-0.5 text-[13px] text-ink-muted">Ce que tes ventes ont rapporté, en plus de la plus-value latente : <b className={total >= 0 ? 'text-gain' : 'text-accent-red'}>{signed(total)}</b> au total · {signed(thisYear)} en {year}</p>
      <table className="num mt-2 w-full text-[13px]">
        <thead><tr className="border-b border-line text-left text-xs text-ink-muted"><th className="py-1.5 font-normal">Ligne</th><th className="py-1.5 text-right font-normal">Dernière vente</th><th className="py-1.5 text-right font-normal" title="Prix de vente − frais − prix de revient moyen des parts vendues">Gain</th></tr></thead>
        <tbody>
          {lines.slice(0, 8).map((l) => (
            <tr key={l.key} className="border-b border-line last:border-0">
              <td className="py-2 pr-2 text-ink">{l.name} <span className="text-xs text-ink-muted">· {env(l.envelopeId)}{l.held ? ' · vendue en partie' : ''}</span></td>
              <td className="py-2 text-right text-ink-muted">{date(l.lastSale)}</td>
              <td className={`py-2 text-right font-semibold ${l.gain >= 0 ? 'text-gain' : 'text-accent-red'}`}>{signed(l.gain)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11.5px] text-ink-faint">Calculé sur ton prix de revient moyen au moment de chaque vente (frais d’achat et de vente compris), avant impôt.</p>
    </div>
  );
}
