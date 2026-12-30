import Loading from '@/components/Loading';
import Retry from '@/components/Retry';
import { useRetry } from '@/useRetry';
import { useEffect, useMemo, useState } from 'react';
import { Check, SlidersHorizontal } from 'lucide-react';
import MarketSheet from '@/components/market/MarketSheet';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { useLocalStorage } from '@/useLocalStorage';
import { fr } from '@/format';
import { fetchCandles } from '@/priceStats';
import { changeSinceMonday } from '@/sectorRotation';

interface Item { id: string; group: Group; label: string; symbol?: string; contract?: string | null; unit?: string; price: number | null; changePercent: number | null }
type Group = 'energie' | 'metaux' | 'agricole';
const GROUPS: { id: Group; label: string }[] = [
  { id: 'energie', label: 'Énergie' }, { id: 'metaux', label: 'Métaux' }, { id: 'agricole', label: 'Produits agricoles' },
];
const DEFAULT = ['brent', 'gaz', 'cuivre', 'argent', 'ble', 'cacao'];

/**
 * Commodities of the day (/api/matieres); the person picks which ones show (`noobtrack-matieres`).
 * With `week`: the change since Monday (against the Friday before), from the daily closes (/api/historique)
 * of the contract being quoted: the bars of a `=F` symbol jump when the contract changes. Contract not found: no change shown.
 */
export default function Commodities({ week = false }: { week?: boolean }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [shown, setShown] = useLocalStorage<string[]>('noobtrack-matieres', DEFAULT);
  const [open, setOpen] = useState(false), [seen, setSeen] = useState<string | null>(null), again = useRetry();
  useEffect(() => {
    let live = true;
    setItems((l) => (l?.length ? l : null));
    fetch('/api/matieres', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ week }) })
      .then((r) => (r.ok ? r.json() : null))
      .then(async (j) => {
        const list: Item[] = Array.isArray(j?.items) ? j.items : [];
        if (!week || !list.length) return list;
        const res = await fetchCandles(list.map((i) => i.contract ?? '').filter(Boolean));
        return list.map((i) => {
          const r = i.contract ? res[i.contract] : undefined;
          const pts = r && 'points' in r ? r.points : [];
          const c = changeSinceMonday(pts);
          return { ...i, price: pts.length ? pts[pts.length - 1].close : i.price, changePercent: c ? c.pct : null };
        });
      })
      .then((l) => live && setItems(l))
      .catch(() => live && setItems([]));
    return () => { live = false; };
  }, [week, again]);
  const list = useMemo(() => (items ?? []).filter((i) => shown.includes(i.id)), [items, shown]);
  /* In the order of the card. */
  const inOrder = GROUPS.flatMap((g) => list.filter((i) => i.group === g.id && i.symbol)), one = inOrder.find((i) => i.id === seen);
  const toggle = (id: string) => setShown((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return (
    <section className={`${DASH_FRAME} px-6 py-4`}>
      <div className="flex flex-wrap items-start justify-between gap-2 sm:flex-nowrap">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-ink">Matières premières</h2>
          <p className="text-[12.5px] text-ink-muted">{week ? 'Depuis lundi. ' : ''}Le pétrole pèse sur l’inflation et sur la Bourse ; le cuivre suit la santé de l’économie.</p>
        </div>
        <div className="shrink-0">
          <button type="button" onClick={() => setOpen((o) => !o)} title="Choisir les matières affichées"
            className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-4 py-1 text-[12.5px] font-medium text-ink hover:bg-bg-hover">
            <SlidersHorizontal size={13} /> {open ? 'Terminé' : `Choisir (${shown.length})`}
          </button>
        </div>
      </div>
      {open && (
            <div className="mt-3 rounded-xl border-[1.5px] border-line-strong/60 bg-bg-card p-3">
              <div className="grid [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))] gap-x-4 gap-y-3">
                {GROUPS.map((g) => (
                  <div key={g.id}>
                    <p className="mb-1 text-[12.5px] font-medium text-ink-muted">{g.label}</p>
                    {(items ?? []).filter((i) => i.group === g.id).map((i) => (
                      <button key={i.id} type="button" onClick={() => toggle(i.id)} className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[13px] text-ink hover:bg-bg-hover">
                        <span className={`grid h-4 w-4 place-items-center rounded border-[1.5px] ${shown.includes(i.id) ? 'border-[rgb(var(--band-2))] bg-[rgb(var(--band-2))] text-white' : 'border-line-strong'}`}>
                          {shown.includes(i.id) && <Check size={11} strokeWidth={3} />}
                        </span>
                        {i.label}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
      {items === null ? <Loading text="Lecture des cours…" className="mt-3" />
        : !items.length ? <p className="mt-3 text-[13px] text-ink-muted">Cours indisponibles pour le moment. <Retry /></p>
        : !list.length ? <p className="mt-3 text-[13px] text-ink-muted">Aucune matière choisie : clique sur « Choisir » pour en ajouter.</p>
        : (
          <div className="commodity-groups mt-3 grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(230px,1fr))]">
            {GROUPS.map((g) => {
              const rows = list.filter((i) => i.group === g.id);
              if (!rows.length) return null;
              return (
                <div key={g.id} className="rounded-xl border-[1.5px] border-line bg-bg-hover/60 px-3 py-2">
                  <p className="mb-1 text-[12.5px] font-medium text-ink-muted">{g.label}</p>
                  {rows.map((i) => <Row key={i.id} item={i} onOpen={() => setSeen(i.id)} />)}
                </div>
              );
            })}
          </div>
        )}
      {one && (
        <MarketSheet title={one.label} sub={one.unit && `Contrat à terme, en ${one.unit}`} symbol={one.symbol!} unit={one.unit?.startsWith('cents') ? 'cents' : '$'}
          move={one.changePercent == null ? null : { pct: one.changePercent, words: week ? 'depuis lundi' : 'sur la séance' }}
          list={{ items: inOrder.map((i) => ({ id: i.id, name: i.label })), at: one.id, go: setSeen }} onClose={() => setSeen(null)}>
          <p className="border-t border-line pt-4 text-[12.5px] text-ink-muted">Un contrat à terme a une date de fin : le graphique passe de l’un au suivant, et le prix peut sauter ce jour-là.</p>
        </MarketSheet>
      )}
    </section>
  );
}

/** « cents de dollar par boisseau » → « cents par boisseau »; the full words stay in the tooltip. */
const shortUnit = (u: string) => u.replace(' de dollar', '').replace(/ \(.*\)$/, '').replace('dollars par', '$ par').replace('quintal américain', 'quintal');

function Row({ item, onOpen }: { item: Item; onOpen: () => void }) {
  const c = item.changePercent;
  const now = c == null ? 0 : Math.round(c * 100) / 100; // as written: « 0,00 % » is neither up nor down
  return (
    <button type="button" disabled={!item.symbol} onClick={onOpen} title={`Ouvrir le graphique : ${item.label}`} className="-mx-1.5 flex w-[calc(100%+12px)] items-center gap-2 rounded-md px-1.5 py-1 text-left text-[13px] enabled:hover:bg-bg-card">
      <span className="min-w-0 flex-1 leading-tight text-ink">{item.label}{item.unit && <span className="block text-[11.5px] text-ink-muted">{shortUnit(item.unit)}</span>}</span>
      <span className="tabular-nums text-ink-muted" title={item.unit ? `Prix du contrat à terme, en ${item.unit} (tel que Yahoo Finance le cote)` : undefined}>{item.price == null ? '—' : fr(item.price, item.price < 10 ? 3 : 2)}</span>
      <span className={`min-w-[62px] rounded-full px-1.5 py-0.5 text-right text-[12px] font-medium tabular-nums ${c == null ? 'text-ink-muted' : now === 0 ? 'bg-line-soft text-ink-muted' : now > 0 ? 'bg-gain/10 text-gain' : 'bg-accent-red/10 text-accent-red'}`}>
        {c == null ? '—' : `${now > 0 ? '+' : now < 0 ? '−' : ''}${fr(Math.abs(now), 2)}\u00a0%`}
      </span>
    </button>
  );
}
