import type { AppState } from '@/types';
import { useState } from 'react';
import SaleRecap from '@/components/portfolio/SaleRecap';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';
import Help from '@/components/analysis/Help';
import { heldFor, realizedGains, yearlyRate } from '@/realized';
import { dayFr } from '@/chartDates';
import { eur, fr } from '@/format';

const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur(Math.abs(v))}`;
const tone = (v: number) => (v >= 0 ? 'text-gain' : 'text-accent-red');
const MAX = 6;

/** « Plus-values réalisées »: what the sales brought, line by line, the latest first. */
export default function RealizedCard({ state, envelopeId }: { state: AppState; envelopeId?: string }) {
  const [all, setAll] = useState(false), [open, setOpen] = useState<string | null>(null);
  const lines = realizedGains(state).lines.filter((l) => !envelopeId || l.envelopeId === envelopeId);
  if (!lines.length) return null;
  const year = new Date().getFullYear();
  const total = lines.reduce((s, l) => s + l.gain, 0);
  const thisYear = realizedGains(state, year).lines.filter((l) => !envelopeId || l.envelopeId === envelopeId).reduce((s, l) => s + l.gain, 0);
  const env = (id: string) => state.brokerEnvelopes.find((e) => e.id === id)?.name ?? '';
  const day = (iso: string) => `${dayFr(iso)}${iso.startsWith(String(year)) ? '' : ` ${iso.slice(0, 4)}`}`;
  return (
    <DashCard label="Plus-values réalisées">
      <DashTitle title={<span>Plus-values réalisées<Help text="Ce que tes ventes ont rapporté : prix de vente, moins les frais, moins ton prix de revient moyen au moment de la vente. Avant impôt et sans les dividendes. Le rendement par an apparaît quand tu as gardé le titre au moins un an." /></span>}
        right={<b className={`num whitespace-nowrap text-[15px] font-semibold ${tone(total)}`}>{signed(total)}</b>} />
      <ul className="num list-pairs">
        {(all ? lines : lines.slice(0, MAX)).map((l) => {
          const pct = l.sold - l.gain > 0 ? (l.gain / (l.sold - l.gain)) * 100 : null;
          const perYear = yearlyRate(l);
          return (
            <li key={l.key} className="flex items-center justify-between gap-4 border-line-soft py-2.5">
              <span className="min-w-0">
                <button type="button" onClick={() => setOpen(l.lastId)} title={`${l.name} : revoir la vente`} className="block max-w-full truncate text-left text-[14px] font-semibold text-ink hover:text-brand hover:underline">{l.name}</button>
                <span className="block text-[12.5px] text-ink-muted">vendu le {day(l.lastSale)}{envelopeId || !env(l.envelopeId) ? '' : ` · ${env(l.envelopeId)}`}{l.held ? ' · en partie' : ''}{l.days === undefined ? '' : ` · gardé ${heldFor(l.days)}`}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className={`block text-[14px] font-semibold ${tone(l.gain)}`}>{signed(l.gain)}</span>
                {pct !== null && <span className="block text-[12.5px] text-ink-muted">{pct >= 0 ? '+' : '−'}{fr(Math.abs(pct), 1)}{'\u00a0'}%{perYear !== null && <>, soit <b className={`font-semibold ${tone(perYear)}`}>{perYear >= 0 ? '+' : '−'}{fr(Math.abs(perYear), 1)}{'\u00a0'}% par an</b></>}</span>}
              </span>
            </li>
          );
        })}
      </ul>
      {(lines.length > MAX || Math.abs(thisYear - total) > 0.005) && (
        <div className="num mt-1 flex justify-between gap-3 text-[12.5px] text-ink-muted">
          {Math.abs(thisYear - total) > 0.005 ? <span>dont {signed(thisYear)} en {year}</span> : <span />}
          {lines.length > MAX && <button type="button" onClick={() => setAll(!all)} className="font-semibold text-brand hover:underline">{all ? 'Réduire' : `Tout voir (${lines.length}) ›`}</button>}
        </div>
      )}
      {open && <SaleRecap state={state} saleId={open} onClose={() => setOpen(null)} />}
    </DashCard>
  );
}
