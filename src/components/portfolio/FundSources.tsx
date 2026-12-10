import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { AppState, Holding } from '@/types';
import { exposureOf, isFund, presetFor } from '@/exposure';
import { applyFetched, fetchFund, fundSource } from '@/fundFetch';
import PasteBreakdown from '@/components/portfolio/PasteBreakdown';

const date = (d?: string) => (d ? d.split('-').reverse().join('/') : '');
const btn = 'rounded-md border border-line px-2 py-0.5 text-[12px] text-ink hover:bg-bg-hover whitespace-nowrap disabled:opacity-50';

/**
 * Under the countries map: where each fund's countries and sectors come from (pasted, verified
 * preset, justETF), with "Mettre à jour" (reads justETF again) and "Coller" (a table copied by hand).
 */
export default function FundSources({ holdings, set }: { holdings: Holding[]; set: (fn: (p: AppState) => AppState) => void }) {
  const [open, setOpen] = useState(false);
  const [paste, setPaste] = useState<Holding | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<Record<string, string>>({});
  // One row per fund (the same ETF can sit in several accounts).
  const funds = [...new Map(holdings.filter(isFund).map((h) => [(h.isin || h.ticker).toUpperCase(), h])).values()]
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  if (!funds.length) return null;
  const sameFund = (a: Holding, b: Holding) => (a.isin && b.isin ? a.isin.toUpperCase() === b.isin.toUpperCase() : a.ticker === b.ticker);

  const refresh = async (h: Holding) => {
    const isin = (h.isin ?? '').toUpperCase();
    setBusy(isin);
    setError((e) => ({ ...e, [isin]: '' }));
    try { const f = await fetchFund(isin); set((p) => applyFetched(p, isin, f)); }
    catch { setError((e) => ({ ...e, [isin]: 'justETF injoignable' })); }
    setBusy(null);
  };
  const savePaste = (h: Holding, axis: 'countries' | 'sectors', w: Record<string, number>) => {
    const cur = exposureOf(h);
    const today = new Date().toISOString().slice(0, 10);
    // The other axis keeps what was used until now (preset or justETF), without its "Non renseigné" part.
    const keep = (x: Record<string, number>) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'Non renseigné'));
    const exposure = { sectors: axis === 'sectors' ? w : keep(cur.sectors), countries: axis === 'countries' ? w : keep(cur.countries), source: 'Collé à la main', asOf: today };
    set((p) => ({ ...p, holdings: p.holdings.map((x) => (sameFund(x, h) ? { ...x, exposure } : x)) }));
    setPaste(null);
  };
  const backToAuto = (h: Holding) => set((p) => ({ ...p, holdings: p.holdings.map((x) => (sameFund(x, h) ? { ...x, exposure: undefined } : x)) }));

  const label = (h: Holding) => {
    const s = fundSource(h);
    if (s === 'collé') return <span className="text-ink-muted" title={h.exposure?.source}>{h.exposure?.source === 'Collé à la main' ? 'Collé à la main' : 'Saisi à la main'}{h.exposure?.asOf ? ` · ${date(h.exposure.asOf)}` : ''}</span>;
    if (s === 'fiche') { const p = presetFor(h)!; return <span className="text-gain" title={`${p.source}${p.note ? ` — ${p.note}` : ''}`}>Fiche vérifiée · au {date(p.asOf)}</span>; }
    if (s === 'justetf') return <span className="text-gain" title="justETF ne donne que les 4–5 premiers pays et secteurs : le reste est compté en « Autres »">justETF · lu le {date(h.fetched?.fetchedAt)}</span>;
    if (s === 'introuvable') return <span className="text-accent-amber" title="Le fonds n’est pas sur justETF, ou sa page ne donne pas de répartition">Introuvable sur justETF</span>;
    return <span className="text-ink-faint">{h.isin ? 'Recherche sur justETF…' : 'Pas d’ISIN : recherche impossible'}</span>;
  };

  return (
    <div className="mt-4 border-t border-line-soft pt-3">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex items-center gap-1 text-[13px] font-medium text-ink hover:text-ink-muted"
        title="Pour chaque fonds : d’où viennent ses pays et secteurs, et comment les compléter">
        <ChevronRight className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-90' : ''}`} />
        D’où viennent les pays et secteurs de tes fonds ? <span className="font-normal text-ink-muted">({funds.length})</span>
      </button>
      {open && (
        <div className="mt-2" data-testid="sources-fonds">
          {funds.map((h) => {
            const s = fundSource(h);
            const isin = (h.isin ?? '').toUpperCase();
            const canFetch = !!isin && s !== 'fiche' && s !== 'collé';
            return (
              <div key={isin || h.ticker} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 border-t border-line-soft py-2 text-[13px] sm:grid-cols-[minmax(0,1fr)_220px_auto]">
                <span className="truncate text-ink" title={`${h.name}${isin ? ` (${isin})` : ''}`}>{h.name}</span>
                <span className="order-3 col-span-2 text-[12px] sm:order-none sm:col-span-1">{label(h)}{error[isin] && <span className="ml-1 text-accent-red">· {error[isin]}</span>}</span>
                <span className="flex justify-end gap-1">
                  {canFetch && <button className={btn} disabled={busy === isin} onClick={() => refresh(h)} title="Relire la page justETF de ce fonds">{busy === isin ? 'Lecture…' : 'Mettre à jour'}</button>}
                  {s === 'collé' && <button className={btn} onClick={() => backToAuto(h)} title="Effacer ce qui a été collé ou saisi et revenir à la fiche ou à justETF">Revenir à l’auto</button>}
                  <button className={`${btn} ${s === 'introuvable' || (s === 'aucune' && !isin) ? 'border-brand bg-brand text-white hover:bg-brand hover:opacity-90' : ''}`} onClick={() => setPaste(h)}
                    title="Coller le tableau des pays ou des secteurs copié depuis la page du fonds">Coller</button>
                </span>
              </div>
            );
          })}
          <p className="mt-2 rounded-md bg-bg-hover/60 px-3 py-2 text-[12px] text-ink-muted">
            L’appli utilise d’abord ce que tu as collé, puis les fiches vérifiées, puis justETF (lu à l’ajout du fonds, puis tous les 3 mois).
            justETF ne donne que les 4–5 premiers pays et secteurs : le reste est compté en « Autres ». Pour le détail complet, colle le tableau depuis le site de l’émetteur.
          </p>
        </div>
      )}
      {paste && <PasteBreakdown name={paste.name} onClose={() => setPaste(null)} onSave={(axis, w) => savePaste(paste, axis, w)} />}
    </div>
  );
}
