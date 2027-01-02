import GlideBox from '@/components/GlideBox';
import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { mixKind } from '@/exposureLines';
import { officialPrice, useScpiPrices } from '@/scpiPrices';
import { SUPPORT_COLORS } from '@/components/portfolio/EnvelopesCard';
import type { AppState, BrokerEnvelope, Holding, OrderSide } from '@/types';
import type { ComputedPosition } from '@/positions';
import { RowMenu } from '@/components/ui';
import { SortTh, type Sort } from '@/components/SortHeader';
import { cleanName } from '@/recap';
import { eur, fr, qty } from '@/format';
import { usdFmt } from '@/fx';
import { isFund } from '@/exposure';
import type { DividendTarget } from '@/components/Dividends';
import ReinforceSim from '@/components/portfolio/ReinforceSim';
import PruPrompt from '@/components/portfolio/PruPrompt';
import { setStatementPru } from '@/contractApply';

export const LINE_COLS = { name: 'text', price: 'number', value: 'number', pnl: 'number' } as const;
type ColKey = keyof typeof LINE_COLS;
export const lineSortValue = (p: ComputedPosition, k: ColKey, day: (p: ComputedPosition) => number | null) =>
  k === 'name' ? p.name : k === 'price' ? (day(p) ?? null) : k === 'value' ? p.value : p.pnlPct;

const pnlCls = (v: number) => (v >= 0 ? 'text-gain' : 'text-accent-red');
const signedEur = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${eur(Math.abs(v), d)}`;
const signedPct = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), d)}\u00a0%`;
/** Two letters for the line's square: first letters of its first two words, the fund houses left out (« Amundi MSCI World » → MW). */
const BRANDS = /^(amundi|ishares|lyxor|xtrackers|vanguard|spdr|bnp|paribas|easy|invesco|hsbc|ubs|pea|etf|ucits)$/i;
const initials = (name: string) => {
  const all = name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
  const w = all.filter((x) => !BRANDS.test(x)).length ? all.filter((x) => !BRANDS.test(x)) : all;
  const second = w[1] && !/^\d/.test(w[1]) ? w[1][0] : (w[0]?.[1] ?? '');
  return ((w[0]?.[0] ?? '?') + second).toUpperCase();
};
const pill = (v: number) => (v > 0 ? 'bg-gain/10 text-gain' : v < 0 ? 'bg-accent-red/10 text-accent-red' : 'bg-bg-hover text-ink-muted');

/**
 * The lines of one account, in 4 readable columns: the line (name, type, shares, PRU), its price with the
 * day's change, its amount with its weight, its gain. Small A / V buttons buy or sell.
 */
export default function LinesTable({ state, env, shown, stocks, sort, toggle, drag, refreshing, holdingOf, dayOf, openOrder, openSheet, openEditPosition, setPositionToDelete, setDividendFor, reorder, set }: {
  state: AppState; env: BrokerEnvelope; shown: ComputedPosition[]; stocks: number;
  sort: Sort<ColKey>; toggle: (k: ColKey) => void; drag: boolean; refreshing: boolean;
  holdingOf: (p: ComputedPosition) => Holding | undefined;
  dayOf: (p: ComputedPosition) => { pct: number; eur: number } | null;
  openOrder: (envId: string, side?: OrderSide, from?: ComputedPosition) => void;
  /** Click on a line (outside its buttons): its sheet, « Cours et risque ». */
  openSheet: (p: ComputedPosition) => void;
  openEditPosition: (pos: ComputedPosition) => void;
  setPositionToDelete: (p: ComputedPosition | null) => void;
  setDividendFor: (t: DividendTarget | null) => void;
  reorder: (from: string, to: string) => void;
  set?: (fn: (p: AppState) => AppState) => void;
}) {
  const scpiPrices = useScpiPrices();
  const [pruOf, setPruOf] = useState<ComputedPosition | null>(null);
  const insurer = !!env.statements?.length;
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [sim, setSim] = useState<ComputedPosition | null>(null);
  const usdEnv = env.currency === 'USD';
  return (
    <>
    <GlideBox order={shown.map((p) => p.ticker).join()}>
    <table className="w-full min-w-[640px] text-sm num">
      <thead><tr className="border-b border-line text-left text-xs text-ink-muted">
        <SortTh k="name" label="Ligne" sort={sort} onSort={toggle} className="py-2 pl-1 font-normal" />
        <SortTh k="price" label="Cours · aujourd’hui" title="Cours et variation depuis la clôture de la veille (tri par variation du jour)" sort={sort} onSort={toggle} right className="py-2 text-right font-normal" />
        <SortTh k="value" label="Montant · poids" title="Montant de la ligne et sa part dans les titres du compte" sort={sort} onSort={toggle} right className="py-2 text-right font-normal" />
        <SortTh k="pnl" label="Plus-value" title="Plus ou moins-value latente, en % et en €" sort={sort} onSort={toggle} right className="py-2 text-right font-normal" />
        <th className="py-2" aria-label="Actions" />
      </tr></thead>
      <tbody>
        {shown.map((r) => {
          const h = holdingOf(r);
          const d = dayOf(r);
          const official = h?.type === 'SCPI' ? officialPrice(h, scpiPrices) : undefined, scpi = official?.price === h?.price ? official : undefined;
          const short = cleanName(r.name);
          const weight = stocks ? (r.value / stocks) * 100 : 0;
          const usdLine = r.currency === 'USD' && !!r.priceCcy;
          return (
            <tr key={r.ticker} data-glide={r.ticker} draggable={drag}
              onDragStart={(e) => { setDragged(r.ticker); e.dataTransfer.effectAllowed = 'move'; }}
              onDragEnd={() => { setDragged(null); setOver(null); }}
              onDragOver={(e) => { e.preventDefault(); if (over !== r.ticker) setOver(r.ticker); }}
              onDrop={(e) => { e.preventDefault(); if (dragged && dragged !== r.ticker) reorder(dragged, r.ticker); setDragged(null); setOver(null); }}
              onClick={(e) => { if (!(e.target as HTMLElement).closest('button, a, input, select, [role="menu"]')) (h?.type === 'SCPI' ? openEditPosition : openSheet)(r); }}
              title={h?.type === 'SCPI' ? `Voir ou changer la valeur d’une part de ${short}` : `Voir la fiche de ${short} : cours, risque et concurrents`}
              className={`border-b border-line last:border-0 hover:bg-bg-hover/60 ${drag ? 'cursor-grab' : 'cursor-pointer'} ${dragged === r.ticker ? 'opacity-40' : ''} ${over === r.ticker && dragged && dragged !== r.ticker ? 'bg-bg-hover' : ''}`}>
              <td className="max-w-[360px] py-2 pl-1 pr-3">
                <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[11px] font-medium text-white" style={{ background: SUPPORT_COLORS[mixKind(h)] }} aria-hidden>{initials(short)}</span>
                <div className="min-w-0">
                <div className="flex items-center gap-2"><span className="truncate font-medium text-ink" title={r.name}>{short}</span>
                  {r.currency === 'USD' && !usdEnv && <span className="shrink-0 rounded bg-bg-hover px-1.5 py-px text-[10.5px] font-medium text-ink-muted" title="Titre coté en dollars">USD</span>}</div>
                <div className="truncate text-xs text-ink-muted" title={[r.ticker, r.isin !== r.ticker ? r.isin : null].filter(Boolean).join(' · ')}>
                  {isFund(h) ? (h?.type ?? 'ETF') : 'Action'} · {qty(r.qty)} {r.qty > 1 ? 'parts' : 'part'} · {insurer && !h?.pruSaisi ? <span title="Estimé d’après le total versé du contrat : saisis le vrai PRU (menu …) pour la vraie plus-value de la ligne">PRU estimé</span> : 'PRU'} {usdLine && r.avgCostCcy ? usdFmt(r.avgCostCcy) : eur(r.avgCost)}
                </div>
                </div>
                </div>
              </td>
              <td className={`py-2 text-right ${refreshing && !h?.manualPrice ? 'animate-pulse' : ''}`}>
                <div className="text-ink">{usdLine ? usdFmt(r.priceCcy!) : eur(r.price)}</div>
                {d ? <span className={`mt-0.5 inline-block rounded px-1.5 py-px text-xs font-medium ${pill(d.pct)}`} title={`Depuis la clôture de la veille : ${signedEur(d.eur)} sur cette ligne`}>{signedPct(d.pct)}</span>
                  : h?.type === 'SCPI' ? <div className="text-xs text-ink-muted" title={scpi ? `Prix de retrait : ce que la société de gestion te rend pour une part vendue. Relu sur son site le ${scpi.read.split('-').reverse().join('/')}.` : 'Valeur de la part saisie par toi'}>{scpi ? 'prix de retrait' : 'saisi par toi'}</div>
                  : <div className="text-xs text-ink-muted" title={h?.manualPrice ? (env.statements?.length ? 'Valeur de la part d’après le relevé de l’assureur : pas de cours en Bourse pour ce support' : 'Cours saisi à la main : pas de variation du jour') : 'Variation du jour pas encore connue'}>—</div>}
              </td>
              <td className="py-2 pl-3 text-right">
                <div className="font-medium text-ink">{usdLine ? usdFmt(r.qty * r.priceCcy!) : eur(r.value)}</div>
                <div className="mt-1 flex items-center justify-end gap-2 text-xs text-ink-muted" title={`${fr(weight, 1)} % des titres du compte`}>
                  <span className="h-1 w-12 overflow-hidden rounded-full bg-bg-hover"><span className="block h-full rounded-full bg-ink-muted/70" style={{ width: `${Math.min(100, weight)}%` }} /></span>
                  <span className="w-12 text-right">{fr(weight, 1)}&nbsp;%</span>
                </div>
              </td>
              <td className={`py-2 pl-3 text-right ${pnlCls(r.pnl)}`}>
                <div className="font-medium">{signedPct(r.pnlPct)}</div><div className="text-xs">{signedEur(r.pnl)}</div>
                {r.fxEffect !== undefined && Math.abs(r.fxEffect) >= 0.005 && <div className="text-xs text-ink-muted" title="Part de la plus-value due au dollar depuis l’achat">dont change {signedEur(r.fxEffect)}</div>}
              </td>
              <td className="py-2 pl-3">
                <div className="flex items-center justify-end gap-1">
                  <RowMenu label={`Plus d’actions pour ${short}`} items={[
                    { label: 'Acheter', onClick: () => openOrder(env.id, 'buy', r) },
                    { label: 'Vendre', onClick: () => openOrder(env.id, 'sell', r) },
                    ...(env.kind === 'Assurance Vie' || env.kind === 'PER' ? [] : [{ label: 'Et si je renforce ?', onClick: () => setSim(r) }]),
                    ...(insurer && set ? [{ label: h?.pruSaisi ? 'Modifier le PRU' : 'Saisir le PRU', onClick: () => setPruOf(r) }] : []),
                    { label: 'Ajouter un dividende', onClick: () => setDividendFor({ envelopeId: env.id, ticker: r.ticker, name: r.name }) },
                    { label: 'Modifier (nom, secteur, composition…)', onClick: () => openEditPosition(r) },
                    { label: 'Supprimer la ligne', danger: true, onClick: () => setPositionToDelete(r) },
                  ]} />
                  <ChevronRight className="h-4 w-4 text-ink-faint" aria-hidden />
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
    </GlideBox>
    {pruOf && set && <PruPrompt p={pruOf} h={holdingOf(pruOf)} onClose={() => setPruOf(null)} onSave={(v) => { set((s) => setStatementPru(s, env.id, pruOf.ticker, v)); setPruOf(null); }} />}
    {sim && <ReinforceSim p={sim} env={env} holding={holdingOf(sim)} state={state} stocks={stocks} onClose={() => setSim(null)} onOrder={() => { setSim(null); openOrder(env.id, 'buy', sim); }} />}
    </>
  );
}
