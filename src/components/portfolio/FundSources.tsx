import { useState } from 'react';
import { Modal } from '@/components/ui';
import type { AppState, Holding } from '@/types';
import { exposureOf, isFund, presetFor } from '@/exposure';
import { applyFetched, fundSource, readFund } from '@/fundFetch';
import { fundIndex } from '@/indexFunds';
import { isCommodity } from '@/allocation';
import PasteBreakdown from '@/components/portfolio/PasteBreakdown';

const date = (d?: string) => (d ? d.split('-').reverse().join('/') : '');
const btn = 'rounded-md border border-line px-2 py-0.5 text-[12px] text-ink hover:bg-bg-hover whitespace-nowrap disabled:opacity-50';

/**
 * Under the countries list: a discreet "Sources des fonds" link, or a one-line warning when a fund has
 * no countries/sectors. Both open the list of funds with where their figures come from (pasted,
 * index page, verified preset, justETF), "Mettre à jour" (reads the page again) and "Coller" (a table copied by hand).
 */
export default function FundSources({ holdings, set }: { holdings: Holding[]; set: (fn: (p: AppState) => AppState) => void }) {
  const [open, setOpen] = useState(false);
  const [paste, setPaste] = useState<Holding | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<Record<string, string>>({});
  // One row per fund (the same ETF can sit in several accounts).
  const funds = [...new Map(holdings.filter((h) => isFund(h) && !isCommodity(h, h.name)).map((h) => [(h.isin || h.ticker).toUpperCase(), h])).values()]
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  if (!funds.length) return null;
  const sameFund = (a: Holding, b: Holding) => (a.isin && b.isin ? a.isin.toUpperCase() === b.isin.toUpperCase() : a.ticker === b.ticker);

  const refresh = async (h: Holding) => {
    const isin = (h.isin ?? '').toUpperCase();
    setBusy(isin);
    setError((e) => ({ ...e, [isin]: '' }));
    try { const f = await readFund(h); set((p) => applyFetched(p, isin, f)); }
    catch { setError((e) => ({ ...e, [isin]: 'page injoignable' })); }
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
    if (s === 'indice') { const ix = fundIndex(h)!; return <span className="text-gain" title={`Tous les secteurs et pays de l’indice, relus chaque semaine sur le site de State Street (fonds SPDR).${ix.near ? ` Ton fonds suit un autre indice (${ix.near}), très proche : les chiffres peuvent différer un peu.` : ''}`}>{ix.near ? 'Indice proche : ' : ''}{ix.label} · au {date(h.fetched?.asOf)}</span>; }
    if (s === 'fiche') { const p = presetFor(h)!; return <span className="text-gain" title={`${p.source}${p.note ? ` — ${p.note}` : ''}`}>Fiche vérifiée · au {date(p.asOf)}</span>; }
    if (s === 'justetf') return <span className="text-gain" title="justETF ne donne que les 4–5 premiers pays et secteurs, et range les entreprises à sa façon : sa part de « Technologie » est plus grande que sur la fiche officielle du fonds">justETF, approximatif · lu le {date(h.fetched?.fetchedAt)}</span>;
    if (s === 'introuvable') return <span className="text-accent-amber" title="Le fonds n’est pas sur justETF, ou sa page ne donne pas de répartition">Introuvable sur justETF</span>;
    return <span className="text-ink-faint">{h.isin ? 'Recherche sur justETF…' : 'Pas d’ISIN : recherche impossible'}</span>;
  };

  // Funds whose countries and sectors are unknown: the only case worth showing on the page.
  const missing = funds.filter((h) => { const s = fundSource(h); return s === 'introuvable' || (s === 'aucune' && !h.isin); });
  return (
    <div className="mt-2 flex justify-end">
      {missing.length > 0 ? (
        <button onClick={() => setOpen(true)} className="w-full rounded-md bg-accent-amber/10 px-3 py-1.5 text-left text-[12.5px] text-ink hover:bg-accent-amber/15"
          title="Ces fonds n’ont ni pays ni secteurs : ils comptent en « Non renseigné ». Clique pour les compléter.">
          <span className="text-accent-amber">●</span> {missing.length === 1 ? `${missing[0].name} n’a pas de pays ni de secteurs connus.` : `${missing.length} fonds n’ont pas de pays ni de secteurs connus.`}
          <span className="ml-1 font-medium underline underline-offset-2">Compléter</span>
        </button>
      ) : (
        <button onClick={() => setOpen(true)} className="text-[11.5px] text-ink-faint underline-offset-2 hover:text-ink-muted hover:underline"
          title="D’où viennent les pays et secteurs de chaque fonds, et comment les corriger">Sources des fonds</button>
      )}
      <Modal side open={open} onClose={() => setOpen(false)} title="Sources des pays et secteurs de tes fonds" maxWidth="max-w-2xl">
        <div data-testid="sources-fonds">
          {funds.map((h) => {
            const s = fundSource(h);
            const isin = (h.isin ?? '').toUpperCase();
            const canFetch = !!isin && s !== 'collé' && (s !== 'fiche' || !!fundIndex(h));
            return (
              <div key={isin || h.ticker} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 border-t border-line-soft py-2 text-[13px] first:border-t-0 sm:grid-cols-[minmax(0,1fr)_190px_230px]">
                <span className="truncate text-ink" title={`${h.name}${isin ? ` (${isin})` : ''}`}>{h.name}</span>
                <span className="order-3 col-span-2 text-[12px] sm:order-none sm:col-span-1">{label(h)}{error[isin] && <span className="ml-1 text-accent-red">· {error[isin]}</span>}</span>
                <span className="flex justify-end gap-1">
                  {canFetch && <button className={btn} disabled={busy === isin} onClick={() => refresh(h)} title="Relire la page de ce fonds ou de son indice">{busy === isin ? 'Lecture…' : 'Mettre à jour'}</button>}
                  {s === 'collé' && <button className={btn} onClick={() => backToAuto(h)} title="Effacer ce qui a été collé ou saisi et revenir à la fiche ou à justETF">Revenir à l’auto</button>}
                  <button className={`${btn} ${s === 'introuvable' || (s === 'aucune' && !isin) ? 'border-brand bg-brand text-on-brand hover:bg-brand hover:opacity-90' : ''}`} onClick={() => setPaste(h)}
                    title="Coller le tableau des pays ou des secteurs copié depuis la page du fonds">Coller</button>
                </span>
              </div>
            );
          })}
          <p className="mt-3 text-[12px] text-ink-muted">
            Ordre utilisé : ce que tu as collé, puis l’indice du fonds (State Street, relu chaque semaine), puis les fiches vérifiées, puis justETF (4–5 premiers pays et secteurs, approximatif).
          </p>
        </div>
      </Modal>
      {paste && <PasteBreakdown name={paste.name} onClose={() => setPaste(null)} onSave={(axis, w) => savePaste(paste, axis, w)} />}
    </div>
  );
}
