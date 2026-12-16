import { useState } from 'react';
import { toPct } from '@/components/portfolio/orders';
import { GripVertical } from 'lucide-react';
import type { AppState, BrokerEnvelope, Holding, OrderSide } from '@/types';
import type { ComputedPosition } from '@/positions';
import { RowMenu } from '@/components/ui';
import { SortTh, useSort } from '@/components/SortHeader';
import { useLineKind } from '@/components/portfolio/LineKindPicker';
import { useDaily } from '@/useDaily';
import { keyOf } from '@/recap';
import { eur, fr, plural, qty } from '@/format';
import { allowsUsd, cashEur, envFxRate, usdFmt, type FxRate } from '@/fx';
import { exposureOf, isFund, presetById, presetFor, UNKNOWN } from '@/exposure';
import { contractPreset, contractSummary, feesOf, isContractKind, OTHER_CONTRACT, presetsFor, type ContractFees } from '@/contracts';
import { peaStatus, taxedAtSale } from '@/envelopeTax';
import type { DividendTarget } from '@/components/Dividends';

const card = 'rounded-xl border border-line bg-bg-card';
const pnlCls = (v: number) => (v >= 0 ? 'text-gain' : 'text-accent-red');
const signedEur = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${eur(Math.abs(v), d)}`;

export interface AccountProps {
  state: AppState; set: (fn: (p: AppState) => AppState) => void;
  viewEnv: BrokerEnvelope; fx: FxRate | null | undefined; refreshing: boolean;
  envOf: (id: string) => BrokerEnvelope | undefined;
  envPositionsOf: (envId: string) => ComputedPosition[];
  holdingOf: (p: ComputedPosition) => Holding | undefined;
  openOrder: (envId: string, side?: OrderSide, from?: ComputedPosition) => void;
  openEditPosition: (pos: ComputedPosition) => void;
  setPositionToDelete: (p: ComputedPosition | null) => void;
  setEnvToDelete: (e: BrokerEnvelope | null) => void;
  setShowCashPrompt: (v: { envelopeId: string; mode: 'deposit' | 'withdraw' } | null) => void;
  setDividendFor: (t: DividendTarget | null) => void;
  setContractImport: (id: string | null) => void;
}
/** One account: its header (value, cash, fiscal status), its lines table and their actions. */
const LINE_COLS = { name: 'text', qty: 'number', avg: 'number', price: 'number', value: 'number', weight: 'number', pnl: 'number' } as const;

export default function AccountView(props: AccountProps) {
  const { state, set, viewEnv, fx, refreshing, envOf, envPositionsOf, holdingOf, openOrder, openEditPosition, setPositionToDelete, setEnvToDelete, setShowCashPrompt, setDividendFor, setContractImport } = props;
  const [draggedTicker, setDraggedTicker] = useState<string | null>(null);
  const [dragOverTicker, setDragOverTicker] = useState<string | null>(null);
  const [envNameDraft, setEnvNameDraft] = useState('');
  const [isRenamingEnv, setIsRenamingEnv] = useState(false);
  const [lineFilter, setLineFilter] = useLineKind();
  const [showFees, setShowFees] = useState(false);
  const [feesDraft, setFeesDraft] = useState<Record<keyof ContractFees, string> | null>(null);
  const reorderPosition = (envelopeId: string, fromTicker: string, toTicker: string) => {
    set((p) => {
      const envHoldings = p.holdings.filter((h) => h.envelopeId === envelopeId);
      const otherHoldings = p.holdings.filter((h) => h.envelopeId !== envelopeId);
      const sorted = envHoldings.slice().sort((a, b) => {
        const sa = a.sortOrder ?? 9999;
        const sb = b.sortOrder ?? 9999;
        return sa - sb;
      });
      const fromIdx = sorted.findIndex((h) => h.ticker === fromTicker);
      const toIdx = sorted.findIndex((h) => h.ticker === toTicker);
      if (fromIdx === -1 || toIdx === -1) return p;
      const [moved] = sorted.splice(fromIdx, 1);
      sorted.splice(toIdx, 0, moved);
      const renumbered = sorted.map((h, i) => ({ ...h, sortOrder: i }));
      return { ...p, holdings: [...otherHoldings, ...renumbered] };
    });
  };
  const flagOf = (p: ComputedPosition): string | null => {
    const h = holdingOf(p);
    const e = exposureOf(h);
    if ((e.sectors[UNKNOWN] ?? 0) >= 50 || (e.countries[UNKNOWN] ?? 0) >= 50) return isFund(h) ? 'composition ?' : 'secteur ?';
    const preset = h && isFund(h) ? (presetById(h.exposure?.presetId) ?? (h.exposure ? undefined : presetFor(h))) : undefined;
    return preset?.caveat ? 'à vérifier' : null;
  };
  const money = (v: number, envId?: string, d = 2) => (envId && envOf(envId)?.currency === 'USD' ? usdFmt(v, d) : eur(v, d));
  const customFees = (c: Record<keyof ContractFees, string>): ContractFees => ({
    entryPct: toPct(c.entryPct), mgmtUcPct: toPct(c.mgmtUcPct), mgmtEuroPct: toPct(c.mgmtEuroPct), pilotPct: toPct(c.pilotPct), tradePct: toPct(c.tradePct),
  });
  const envPositions = envPositionsOf(viewEnv.id);
  const { sort, toggle, apply } = useSort('lignes', LINE_COLS, null, true);
  const filtered = envPositions.filter((p) => lineFilter === 'all' || (lineFilter === 'etf') === isFund(holdingOf(p)));
  const stocks = envPositions.reduce((s, p) => s + p.value, 0);
  const shown = apply(filtered, (p, k) => k === 'name' ? p.name : k === 'qty' ? p.qty : k === 'avg' ? p.avgCost : k === 'price' ? p.price : k === 'value' || k === 'weight' ? p.value : p.pnlPct);
  const drag = !sort;
  const daily = useDaily(state);
  // Change since the previous session's close, under the price (lines priced by hand have none).
  const dayOf = (r: { ticker: string; envelopeId: string; value: number }) => {
    const d = daily?.get(keyOf(r));
    return d ? { pct: d.pct, eur: r.value - r.value / (1 + d.pct / 100) } : null;
  };
  const dayCell = (r: { ticker: string; envelopeId: string; value: number }) => {
    const d = dayOf(r);
    if (!d) return null;
    return <div className={`text-xs ${d.pct > 0 ? 'text-gain' : d.pct < 0 ? 'text-accent-red' : 'text-ink-muted'}`} title={`Depuis la clôture de la veille : ${d.eur >= 0 ? '+' : '−'}${eur(Math.abs(d.eur))} sur cette ligne`}>{d.pct >= 0 ? '+' : '−'}{fr(Math.abs(d.pct), 2)}&nbsp;% auj.</div>;
  };
  const dayTotal = shown.reduce((s, r) => s + (dayOf(r)?.eur ?? 0), 0);
  const dayKnown = shown.some((r) => dayOf(r));
  const cost = envPositions.reduce((s, p) => s + p.cost, 0);
  const pnl = envPositions.reduce((s, p) => s + p.pnl, 0);
  const usdEnv = viewEnv.currency === 'USD';
  const stocksCcy = envPositions.reduce((s, p) => s + p.qty * (p.priceCcy ?? p.price * envFxRate(viewEnv)), 0);
  const fxEff = envPositions.reduce((s, p) => s + (p.fxEffect ?? 0), 0);
  const taxCfg = state.brokerTaxConfig[viewEnv.kind];
  const pea = peaStatus(viewEnv, taxCfg?.socialContrib ?? state.taxParams.socialContrib);
  const saveEnvName = () => {
    const trimmed = envNameDraft.trim();
    if (trimmed && trimmed !== viewEnv.name) set((p) => ({ ...p, brokerEnvelopes: p.brokerEnvelopes.map((en) => (en.id === viewEnv.id ? { ...en, name: trimmed } : en)) }));
    setIsRenamingEnv(false);
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {isRenamingEnv ? (
          <span className="flex items-center gap-2">
            <input autoFocus value={envNameDraft} onChange={(e) => setEnvNameDraft(e.target.value)} onBlur={saveEnvName}
              onKeyDown={(e) => { if (e.key === 'Enter') saveEnvName(); if (e.key === 'Escape') setIsRenamingEnv(false); }} className="input-base py-1" />
          </span>
        ) : (
          <span className="text-ink-muted">{viewEnv.kind}</span>
        )}
        {showFees && (isContractKind(viewEnv.kind) ? (() => {
          const c = viewEnv.contract;
          const p = contractPreset(c?.presetId);
          const setContract = (presetId: string, mode: string) => set((s0) => ({ ...s0, brokerEnvelopes: s0.brokerEnvelopes.map((en) => (en.id === viewEnv.id
            ? { ...en, brokerId: undefined, contract: { presetId, mode, fees: contractPreset(presetId) ? feesOf(presetId, mode) : (en.contract?.fees ?? feesOf('', '')) } } : en)) }));
          return (
            <>
              <label className="flex items-center gap-2 text-ink-muted">Contrat
                <select value={c?.presetId ?? OTHER_CONTRACT} onChange={(e) => setContract(e.target.value, contractPreset(e.target.value)?.modes[0].id ?? 'libre')} className="input-base py-1 text-sm">
                  {presetsFor(viewEnv.kind).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  <option value={OTHER_CONTRACT}>Autre contrat</option>
                </select>
              </label>
              {p && (
                <label className="flex items-center gap-2 text-ink-muted">Gestion
                  <select value={c?.mode ?? p.modes[0].id} onChange={(e) => setContract(p.id, e.target.value)} className="input-base py-1 text-sm">
                    {p.modes.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                </label>
              )}
              <button onClick={() => setFeesDraft(c ? Object.fromEntries(Object.entries(c.fees).map(([k, v]) => [k, String(v).replace('.', ',')])) as Record<keyof ContractFees, string> : { entryPct: '0', mgmtUcPct: '', mgmtEuroPct: '', pilotPct: '0', tradePct: '0' })}
                className="text-left text-[13px] text-ink-muted hover:text-ink">
                {c ? contractSummary(c.fees) : 'Frais du contrat à renseigner'} · <span className="font-semibold text-brand">modifier</span>
              </button>
              {feesDraft && (
                <div className="flex w-full flex-wrap items-end gap-2 rounded-lg bg-bg-base p-3">
                  {([['mgmtUcPct', 'Gestion UC %/an'], ['mgmtEuroPct', 'Fonds € %/an'], ['pilotPct', 'Pilotée +%/an'], ['tradePct', 'ETF/actions %'], ['entryPct', 'Versements %']] as [keyof ContractFees, string][]).map(([k, label]) => (
                    <label key={k} className="block w-[120px]"><span className="mb-1 block text-xs text-ink-muted">{label}</span>
                      <input inputMode="decimal" value={feesDraft[k]} onChange={(e) => setFeesDraft({ ...feesDraft, [k]: e.target.value })} className="input-base num w-full py-1 text-right text-sm" /></label>
                  ))}
                  <button onClick={() => setFeesDraft(null)} className="btn-ghost">Annuler</button>
                  <button onClick={() => { const fees = customFees(feesDraft); set((s0) => ({ ...s0, brokerEnvelopes: s0.brokerEnvelopes.map((en) => (en.id === viewEnv.id ? { ...en, contract: { presetId: en.contract?.presetId ?? OTHER_CONTRACT, mode: en.contract?.mode ?? 'libre', fees } } : en)) })); setFeesDraft(null); }} className="btn-primary">Enregistrer</button>
                </div>
              )}
            </>
          );
        })() : (
          <label className="flex items-center gap-2 text-ink-muted">Courtier
            <select value={viewEnv.brokerId ?? ''} onChange={(e) => { const brokerId = e.target.value || undefined; set((p) => ({ ...p, brokerEnvelopes: p.brokerEnvelopes.map((en) => (en.id === viewEnv.id ? { ...en, brokerId } : en)) })); }} className="input-base py-1 text-sm">
              {Object.values(state.brokerFeeProfiles).map((prof) => <option key={prof.id} value={prof.id}>{prof.name}</option>)}
            </select>
          </label>
        ))}
        {allowsUsd(viewEnv.kind) && (() => {
          const used = state.brokerOrders.some((o) => o.envelopeId === viewEnv.id);
          return (
            <label className="flex items-center gap-2 text-ink-muted" title={used ? 'La devise ne peut plus changer une fois des opérations enregistrées.' : undefined}>Devise
              <select value={viewEnv.currency ?? 'EUR'} disabled={used}
                onChange={(e) => {
                  const usd = e.target.value === 'USD';
                  const rate = fx?.usd ?? viewEnv.fxRate;
                  if (usd && !rate) return;
                  set((p) => ({ ...p, brokerEnvelopes: p.brokerEnvelopes.map((en) => (en.id === viewEnv.id ? (usd ? { ...en, currency: 'USD' as const, fxRate: rate, cash: +(en.cash * rate!).toFixed(2) } : { ...en, currency: undefined, fxRate: undefined, cash: +(en.cash / envFxRate(en)).toFixed(2) }) : en)) }));
                }} className="input-base py-1 text-sm disabled:opacity-70">
                <option value="EUR">€ Euro</option><option value="USD">$ Dollar US</option>
              </select>
            </label>
          );
        })()}
        <span className="flex gap-3 sm:ml-auto">
          {isContractKind(viewEnv.kind) && <button onClick={() => setContractImport(viewEnv.id)} className="font-medium text-brand hover:underline">Importer un relevé</button>}
          <button onClick={() => setShowFees((v) => !v)} aria-expanded={showFees} className="font-medium text-brand hover:underline">{showFees ? 'Masquer les frais' : 'Frais du compte'}</button>
          <button onClick={() => { setEnvNameDraft(viewEnv.name); setIsRenamingEnv(true); }} className="font-medium text-brand hover:underline">Renommer</button>
          <button onClick={() => setEnvToDelete(viewEnv)} className="font-medium text-accent-red hover:underline">Supprimer le compte</button>
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <div className={`${card} px-4 py-4`}>
          <div className="text-[13px] text-ink-muted">Liquidités</div>
          <div className="font-display num mt-1 text-[20px] sm:text-[24px] font-semibold text-ink">{money(viewEnv.cash, viewEnv.id)}</div>
          {usdEnv && <div className="num text-[12.5px] text-ink-muted">≈ {eur(cashEur(viewEnv))}</div>}
          <div className="mt-1.5 flex gap-3 text-[13px] font-semibold text-brand">
            <button onClick={() => setShowCashPrompt({ envelopeId: viewEnv.id, mode: 'deposit' })} className="hover:underline">Déposer</button>
            <button onClick={() => setShowCashPrompt({ envelopeId: viewEnv.id, mode: 'withdraw' })} disabled={viewEnv.cash <= 0} className="hover:underline disabled:opacity-40">Retirer</button>
          </div>
        </div>
        <div className={`${card} px-4 py-4`}>
          <div className="text-[13px] text-ink-muted">Titres</div>
          <div className="font-display num mt-1 text-[20px] sm:text-[24px] font-semibold text-ink">{usdEnv ? usdFmt(stocksCcy) : eur(stocks)}</div>
          <div className="num mt-1.5 text-[13px] text-ink-muted">{usdEnv && <>≈ {eur(stocks)} · </>}{plural(envPositions.length, 'ligne')} · {eur(cost)} investis</div>
        </div>
        <div className={`${card} px-4 py-4`}>
          <div className="text-[13px] text-ink-muted">Plus-value latente</div>
          <div className={`font-display num mt-1 text-[20px] sm:text-[24px] font-semibold ${envPositions.length ? pnlCls(pnl) : 'text-ink'}`}>{envPositions.length ? signedEur(pnl) : '—'}</div>
          {envPositions.length > 0 && <div className={`num mt-1.5 text-[13px] ${pnlCls(pnl)}`}>{pnl >= 0 ? '▲ +' : '▼ '}{fr(cost ? (pnl / cost) * 100 : 0, 2)}&nbsp;%{usdEnv && Math.abs(fxEff) >= 0.005 && <span className="text-ink-muted"> · dont change {signedEur(fxEff)}</span>}</div>}
        </div>
        <div className={`${card} px-4 py-4`}>
          <div className="text-[13px] text-ink-muted">Fiscalité du {viewEnv.kind}</div>
          {(viewEnv.kind === 'PEA' || viewEnv.kind === 'PEA-PME') ? (
            <>
              <label className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink">Ouvert le
                <input type="date" value={viewEnv.openedOn ?? ''} max={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => { const v = e.target.value || undefined; set((p) => ({ ...p, brokerEnvelopes: p.brokerEnvelopes.map((x) => (x.id === viewEnv.id ? { ...x, openedOn: v } : x)) })); }}
                  className="input-base min-w-0 max-w-full px-2 py-1 text-[13px]" />
              </label>
              <div className="mt-1.5 text-[12.5px] text-ink-muted">{pea}</div>
            </>
          ) : taxedAtSale(viewEnv) && taxCfg ? (
            <div className="mt-1.5 text-[13px] text-ink">Gains taxés à la vente : <span className="font-semibold">{fr(taxCfg.flatTax + taxCfg.socialContrib, 1)}&nbsp;%</span><div className="text-[12.5px] text-ink-muted">{fr(taxCfg.flatTax, 1)}&nbsp;% d’impôt + {fr(taxCfg.socialContrib, 1)}&nbsp;% de prélèvements sociaux</div></div>
          ) : (
            <div className="mt-1.5 text-[13px] text-ink-muted">Pas d’impôt tant que l’argent reste dans le {viewEnv.kind}.</div>
          )}
        </div>
      </div>

      <section className={`${card} px-5 py-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-ink">Lignes du {viewEnv.name}</h2>
          <div className="flex gap-1 text-[13px]" role="radiogroup" aria-label="Filtrer">
            {([['all', 'Tout'], ['etf', 'ETF et fonds'], ['stock', 'Actions']] as const).map(([v, l]) => (
              <button key={v} role="radio" aria-checked={lineFilter === v} onClick={() => setLineFilter(v)} className={`rounded-md px-2.5 py-1 ${lineFilter === v ? 'bg-bg-hover font-medium text-ink' : 'text-ink-muted hover:text-ink'}`}>{l}</button>
            ))}
          </div>
        </div>
        {envPositions.length === 0 ? (
          <div className="py-8 text-center text-sm text-ink-muted">
            Aucune ligne dans ce compte. <button onClick={() => openOrder(viewEnv.id)} className="font-semibold text-brand hover:underline">Enregistrer un premier achat</button>
          </div>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm num">
              <thead><tr className="border-b border-line text-left text-xs text-ink-muted">
                <th className="w-6 py-2 font-normal" aria-label="Ordre" title={drag ? undefined : 'Tri en cours : reclique sur le titre trié jusqu’à revenir à ton ordre pour pouvoir glisser les lignes'} />
                <SortTh k="name" label="Valeur" sort={sort} onSort={toggle} className="py-2 font-normal" />
                <SortTh k="qty" label="Qté" sort={sort} onSort={toggle} right className="py-2 text-right font-normal" />
                <SortTh k="avg" label="Prix moyen" title="Prix de revient unitaire moyen" sort={sort} onSort={toggle} right className="py-2 text-right font-normal" />
                <SortTh k="price" label="Cours" sort={sort} onSort={toggle} right className="py-2 text-right font-normal" />
                <SortTh k="value" label="Montant" sort={sort} onSort={toggle} right className="py-2 text-right font-normal" />
                <SortTh k="weight" label="Poids" sort={sort} onSort={toggle} right className="py-2 text-right font-normal" />
                <SortTh k="pnl" label="+/-" title="Plus ou moins-value en %" sort={sort} onSort={toggle} right className="py-2 text-right font-normal" />
                <th className="py-2" aria-label="Actions" />
              </tr></thead>
              <tbody>
                {shown.map((r) => {
                  const flag = flagOf(r);
                  const h = holdingOf(r);
                  return (
                    <tr key={r.ticker} draggable={drag}
                      onDragStart={(e) => { setDraggedTicker(r.ticker); e.dataTransfer.effectAllowed = 'move'; }}
                      onDragEnd={() => { setDraggedTicker(null); setDragOverTicker(null); }}
                      onDragOver={(e) => { e.preventDefault(); if (dragOverTicker !== r.ticker) setDragOverTicker(r.ticker); }}
                      onDrop={(e) => { e.preventDefault(); if (draggedTicker && draggedTicker !== r.ticker) reorderPosition(viewEnv.id, draggedTicker, r.ticker); setDraggedTicker(null); setDragOverTicker(null); }}
                      className={`border-b border-line last:border-0 ${draggedTicker === r.ticker ? 'opacity-40' : ''} ${dragOverTicker === r.ticker && draggedTicker && draggedTicker !== r.ticker ? 'bg-bg-hover' : ''}`}>
                      <td className={`py-2.5 text-ink-muted ${drag ? 'cursor-grab' : 'opacity-25'}`} title={drag ? 'Glisser pour réordonner' : 'Tableau trié : glisser n’est possible que dans ton ordre'}><GripVertical className="h-4 w-4" /></td>
                      <td className="max-w-[320px] py-2.5 pr-3">
                        <div className="flex items-center gap-2"><span className="truncate font-medium text-ink" title={r.name}>{r.name}</span>
                          {r.currency === 'USD' && viewEnv.currency !== 'USD' && <span className="shrink-0 rounded bg-bg-hover px-1.5 py-px text-[10.5px] font-medium text-ink-muted" title="Titre coté en dollars">USD</span>}
                          {flag && <button onClick={() => openEditPosition(r)} title={flag === 'à vérifier' ? `${presetFor(h)?.caveat ?? ''} Clique pour voir ou corriger.` : flag === 'composition ?' ? 'Répartition par secteur ou par pays inconnue pour ce fonds : clique pour la renseigner.' : 'Secteur ou pays inconnu : clique pour le renseigner.'} className="shrink-0 rounded-full bg-warn-bg px-2 py-0.5 text-[11px] font-semibold text-accent-amber">{flag}</button>}</div>
                        <div className="truncate text-xs text-ink-muted">{[isFund(h) ? (h?.type ?? 'ETF') : 'Action', r.ticker, r.isin !== r.ticker ? r.isin : null].filter(Boolean).join(' · ')}</div>
                      </td>
                      <td className="py-2.5 text-right text-ink">{qty(r.qty)}</td>
                      {r.currency === 'USD' && r.avgCostCcy && r.priceCcy ? (
                        <>
                          <td className="py-2.5 text-right text-ink-muted">{usdFmt(r.avgCostCcy)}<div className="text-xs">{eur(r.avgCost)}</div></td>
                          <td className={`py-2.5 text-right text-ink ${refreshing && !h?.manualPrice ? 'animate-pulse' : ''}`}>{usdFmt(r.priceCcy)}<div className="text-xs text-ink-muted">{eur(r.price)}</div>{dayCell(r)}</td>
                        </>
                      ) : (
                        <>
                          <td className="py-2.5 text-right text-ink-muted">{eur(r.avgCost)}</td>
                          <td className={`py-2.5 text-right text-ink ${refreshing && !h?.manualPrice ? 'animate-pulse' : ''}`}>{eur(r.price)}{dayCell(r)}</td>
                        </>
                      )}
                      <td className="py-2.5 text-right font-medium text-ink">{r.currency === 'USD' && r.priceCcy ? <>{usdFmt(r.qty * r.priceCcy)}<div className="text-xs font-normal text-ink-muted">{eur(r.value)}</div></> : eur(r.value)}</td>
                      <td className="py-2.5 text-right text-ink-muted">{fr(stocks ? (r.value / stocks) * 100 : 0, 1)}&nbsp;%</td>
                      <td className={`py-2.5 text-right ${pnlCls(r.pnl)}`}><div className="font-semibold">{r.pnlPct >= 0 ? '▲ +' : '▼ '}{fr(r.pnlPct, 2)}&nbsp;%</div><div className="text-xs">{signedEur(r.pnl)}</div>
                        {r.fxEffect !== undefined && Math.abs(r.fxEffect) >= 0.005 && <div className="text-xs text-ink-muted" title="Part de la plus-value due au dollar depuis l’achat">dont change {signedEur(r.fxEffect)}</div>}</td>
                      <td className="py-2.5 pl-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button onClick={() => openOrder(viewEnv.id, 'buy', r)} className="rounded-md border border-line px-2.5 py-1 text-[12.5px] font-medium text-ink hover:bg-bg-hover">Acheter</button>
                          <button onClick={() => openOrder(viewEnv.id, 'sell', r)} className="rounded-md border border-line px-2.5 py-1 text-[12.5px] font-medium text-ink hover:bg-bg-hover">Vendre</button>
                          <RowMenu label={`Plus d’actions pour ${r.name}`} items={[
                            { label: 'Ajouter un dividende', onClick: () => setDividendFor({ envelopeId: viewEnv.id, ticker: r.ticker, name: r.name }) },
                            { label: 'Modifier (nom, secteur, composition…)', onClick: () => openEditPosition(r) },
                            { label: 'Supprimer la ligne', danger: true, onClick: () => setPositionToDelete(r) },
                          ]} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
                <tr className="font-semibold">
                  <td /><td className="py-2.5 text-ink">Total titres</td><td /><td />
                  <td className={`py-2.5 text-right text-xs font-normal ${dayTotal > 0 ? 'text-gain' : dayTotal < 0 ? 'text-accent-red' : 'text-ink-muted'}`} title="Variation de ces lignes depuis la clôture de la veille">{dayKnown ? `${dayTotal >= 0 ? '+' : '−'}${eur(Math.abs(dayTotal))} auj.` : ''}</td>
                  <td className="py-2.5 text-right text-ink">{eur(stocks)}</td><td className="py-2.5 text-right font-normal text-ink-muted">100&nbsp;%</td>
                  <td className={`py-2.5 text-right ${pnlCls(pnl)}`}>{signedEur(pnl)}</td><td />
                </tr>
              </tbody>
            </table>
            {viewEnv.statements?.length ? (
              <p className="mt-2 text-xs text-ink-muted">Même +/− % sur chaque ligne : le relevé de l’assureur ne donne le total versé que pour tout le contrat ({eur(cost)}), réparti ici entre les supports selon leur valeur. Le montant de chaque ligne, lui, est exact.</p>
            ) : null}
          </div>
        )}
      </section>
    </>
  );
}
