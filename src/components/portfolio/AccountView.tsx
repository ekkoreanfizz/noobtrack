import Unfold from '@/components/Unfold';
import { useCallback, useState } from 'react';
import CashForm from '@/components/portfolio/CashForm';
import CloseAccount from '@/components/portfolio/CloseAccount';
import { closeAccount } from '@/closeAccount';
import { offerUndo } from '@/undo';
import { toPct } from '@/components/portfolio/orders';
import type { AppState, BrokerEnvelope, Holding, OrderSide } from '@/types';
import type { ComputedPosition } from '@/positions';
import { useSort } from '@/components/SortHeader';
import LinesTable, { LINE_COLS, lineSortValue } from '@/components/portfolio/LinesTable';
import { useDaily } from '@/useDaily';
import LineSheet from '@/components/portfolio/LineSheet';
import { dayGain, noQuoteText, noQuoteToday } from '@/dayGain';
import { sessionWord } from '@/brief';
import { cleanName, keyOf } from '@/recap';
import { eur, fr, plural } from '@/format';
import { allowsUsd, cashEur, envFxRate, usdFmt, type FxRate } from '@/fx';
import { exposureOf, isFund, presetById, presetFor, UNKNOWN } from '@/exposure';
import { contractPreset, contractSummary, feesOf, isContractKind, OTHER_CONTRACT, presetsFor, type ContractFees } from '@/contracts';
import { peaStatus, taxedAtSale, yearsSince } from '@/envelopeTax';
import { curveOrders } from '@/contractPerf';
import { mixKind, type LineKind } from '@/exposureLines';
import { dividendsOf } from '@/returnRate';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';
import InvestHero, { HeroBox } from '@/components/portfolio/InvestHero';
import AccountFacts from '@/components/portfolio/AccountFacts';
import type { DividendTarget } from '@/components/Dividends';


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
  cashPrompt: { envelopeId: string; mode: 'deposit' | 'withdraw' } | null; quickCashAdjust: (envelopeId: string, delta: number) => void;
  setShowCashPrompt: (v: { envelopeId: string; mode: 'deposit' | 'withdraw' } | null) => void;
  setDividendFor: (t: DividendTarget | null) => void;
  setContractImport: (id: string | null) => void;
  onBack: () => void; onShowDca: () => void; onShowHistory: () => void;
}
/** One account: its header (value, cash, fiscal status), its lines table and their actions. */

export default function AccountView(props: AccountProps) {
  const { state, set, viewEnv, fx, refreshing, envOf, envPositionsOf, holdingOf, openOrder, openEditPosition, setPositionToDelete, setEnvToDelete, cashPrompt, quickCashAdjust, setShowCashPrompt, setDividendFor, setContractImport, onBack, onShowDca, onShowHistory } = props;
  const closeCash = useCallback(() => setShowCashPrompt(null), [setShowCashPrompt]);
  const [envNameDraft, setEnvNameDraft] = useState('');
  const [isRenamingEnv, setIsRenamingEnv] = useState(false);
  const [lineFilter, setLineFilter] = useState<LineKind>('all');
  const [closing, setClosing] = useState(false);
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
    if (h?.type === 'SCPI') return null; // real estate; its value is what has to be kept up to date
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
  const daily = useDaily(state);
  const [sheetOf, setSheetOf] = useState<ComputedPosition | null>(null);
  // Change since the previous session's close, under the price (lines priced by hand have none).
  const dayOf = (r: { ticker: string; envelopeId: string; value: number }) => {
    const d = daily?.get(keyOf(r));
    return d ? { pct: d.pct, eur: r.value - r.value / (1 + d.pct / 100) } : null;
  };
  const { sort, toggle, apply } = useSort('lignes', LINE_COLS, null, true);
  const filtered = envPositions.filter((p) => lineFilter === 'all' || (lineFilter === 'etf') === isFund(holdingOf(p)));
  const stocks = envPositions.reduce((s, p) => s + p.value, 0);
  const shown = apply(filtered, (p, k) => lineSortValue(p, k, (x) => dayOf(x)?.pct ?? null));
  const drag = !sort;
  const cost = envPositions.reduce((s, p) => s + p.cost, 0);
  const pnl = envPositions.reduce((s, p) => s + p.pnl, 0);
  const taxCfg = state.brokerTaxConfig[viewEnv.kind];
  const pea = peaStatus(viewEnv, taxCfg?.socialContrib ?? state.taxParams.socialContrib);
  const saveEnvName = () => {
    const trimmed = envNameDraft.trim();
    if (trimmed && trimmed !== viewEnv.name) set((p) => ({ ...p, brokerEnvelopes: p.brokerEnvelopes.map((en) => (en.id === viewEnv.id ? { ...en, name: trimmed } : en)) }));
    setIsRenamingEnv(false);
  };
  const rename = () => { setEnvNameDraft(viewEnv.name); setIsRenamingEnv(true); };
  const flagged = envPositions.filter((p) => flagOf(p));
  const mix = { etf: 0, stock: 0, scpi: 0, cash: cashEur(viewEnv) };
  for (const p of envPositions) mix[mixKind(holdingOf(p))] += p.value;
  const today = dayGain(envPositions, daily);
  const noQuote = noQuoteToday(envPositions, daily);
  const heroOrders = curveOrders(state).filter((o) => o.envelopeId === viewEnv.id);
  const fiscal = fiscalPill(viewEnv, taxCfg ? taxCfg.flatTax + taxCfg.socialContrib : null);
  const link = 'font-medium text-brand hover:underline';
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <button onClick={onBack} className="text-[13px] font-medium text-brand hover:underline">‹ Tous les comptes</button>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            {isRenamingEnv ? (
              <input autoFocus value={envNameDraft} onChange={(e) => setEnvNameDraft(e.target.value)} onBlur={saveEnvName}
                onKeyDown={(e) => { if (e.key === 'Enter') saveEnvName(); if (e.key === 'Escape') setIsRenamingEnv(false); }} className="input-base py-1 text-lg" />
            ) : <h1 onDoubleClick={rename} title="Double-clique pour renommer" className="font-display cursor-text text-[22px] font-semibold text-ink">{viewEnv.name}</h1>}
            {fiscal && <button onClick={() => setShowFees(true)} title={pea ?? fiscal.text} className={`rounded-full border px-2 py-0.5 text-[12px] font-medium ${fiscal.good ? 'border-gain/30 bg-gain/10 text-gain' : 'border-line bg-bg-hover text-ink-muted'}`}>{fiscal.text}</button>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setShowFees((v) => !v)} aria-expanded={showFees} className="rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-4 py-1.5 text-[13px] font-medium text-ink hover:bg-bg-hover"
            title="Versements programmés, frais, courtier, devise, date d’ouverture, renommer, supprimer">⋯ Réglages du compte</button>
          <button onClick={() => openOrder(viewEnv.id)} className="btn-primary rounded-full">+ Nouvel ordre</button>
        </div>
      </div>

      {closing && <CloseAccount state={state} env={viewEnv} positions={envPositions} onClose={() => setClosing(false)}
        onSave={(v) => { offerUndo(`Compte ${viewEnv.name} fermé`, state); set((p) => closeAccount(p, viewEnv.id, v)); onBack(); }} />}
      <Unfold open={showFees}>
        <DashCard label="Réglages du compte">
          <DashTitle title="Réglages du compte" right={<button onClick={() => setShowFees(false)} className="text-[12.5px] text-ink-muted hover:text-ink">Fermer</button>} />
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <span className="text-ink-muted">{viewEnv.kind}</span>
        {(isContractKind(viewEnv.kind) ? (() => {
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
                {c ? contractSummary(c.fees) : 'Frais du contrat à renseigner'} · <span className="font-medium text-brand">modifier</span>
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
            {(viewEnv.kind === 'PEA' || viewEnv.kind === 'PEA-PME') && (
              <label className="flex items-center gap-2 text-ink-muted">Ouvert le
                <input type="date" value={viewEnv.openedOn ?? ''} max={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => { const v = e.target.value || undefined; set((p) => ({ ...p, brokerEnvelopes: p.brokerEnvelopes.map((x) => (x.id === viewEnv.id ? { ...x, openedOn: v } : x)) })); }}
                  className="input-base px-2 py-1 text-[13px]" />
              </label>
            )}
          </div>
          {pea && <p className="mt-2 text-[12.5px] text-ink-muted">{pea}</p>}
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 border-t-[1.5px] border-line-soft pt-3 text-[13px]">
            <button onClick={onShowDca} className={link}>Versements programmés</button>
            <button onClick={onShowHistory} className={link}>Historique des opérations</button>
            {isContractKind(viewEnv.kind) && <button onClick={() => setContractImport(viewEnv.id)} className={link}>Importer un relevé</button>}
            <button onClick={rename} className={link}>Renommer</button>
            <button onClick={() => setClosing(true)} title="Vend les lignes, sort l’argent et le met où tu veux. Les ventes et les gains restent" className={link}>Fermer ce compte</button>
            <button onClick={() => setEnvToDelete(viewEnv)} className="font-medium text-accent-red hover:underline">Supprimer le compte</button>
          </div>
        </DashCard>
      </Unfold>

      <InvestHero label={viewEnv.kind === viewEnv.name ? 'Valeur du compte' : `Valeur du compte (${viewEnv.kind})`}
        total={stocks + cashEur(viewEnv)} pnl={pnl} pnlPct={cost ? (pnl / cost) * 100 : 0} invested={cost} mix={mix}
        envelopes={state.brokerEnvelopes} orders={heroOrders} dividends={dividendsOf(heroOrders, [viewEnv], state.dividends, true)} curveLabel={`Performance du ${viewEnv.name}`}
        boxes={<>
          <HeroBox label="Liquidités" value={money(viewEnv.cash, viewEnv.id, 0)} title="Argent posé sur le compte, pas encore investi">
            {cashPrompt?.envelopeId === viewEnv.id ? <CashForm mode={cashPrompt.mode} currency={viewEnv.currency === 'USD' ? '$' : '€'} onSave={(d) => quickCashAdjust(viewEnv.id, d)} onClose={closeCash} /> : <>
            <button onClick={() => setShowCashPrompt({ envelopeId: viewEnv.id, mode: 'deposit' })} className="font-medium text-white underline">Déposer</button>
            {' · '}<button onClick={() => setShowCashPrompt({ envelopeId: viewEnv.id, mode: 'withdraw' })} disabled={viewEnv.cash <= 0} className="font-medium text-white underline disabled:opacity-40">Retirer</button></>}
          </HeroBox>
          <HeroBox label={sessionWord(daily)} value={today ? `${today.eur >= 0 ? '+' : '−'}${eur(Math.abs(today.eur), 0)}` : '—'} tone={today ? (today.eur >= 0 ? 'up' : 'down') : undefined}
            title={`Variation depuis la clôture de la veille, sur les lignes qui ont un cours du jour.${noQuoteText(noQuote)}`}>{today ? `${today.pct >= 0 ? '+' : '−'}${fr(Math.abs(today.pct), 2)}\u00a0% ${noQuote.length ? `· ${plural(noQuote.length, 'ligne')} sans cours du jour` : 'sur tes lignes'}` : 'cours pas encore lus'}</HeroBox>
        </>} />

      <DashCard label={`Lignes du ${viewEnv.name}`}>
        <DashTitle title={<>Lignes du {viewEnv.name} <span className="rounded-full bg-bg-hover px-2 py-px text-[12px] font-medium text-ink-muted">{envPositions.length}</span>
          {flagged.length > 0 && <button onClick={() => openEditPosition(flagged[0])} title={`À compléter : ${flagged.map((p) => cleanName(p.name)).join(', ')}. Clique pour compléter la première.`}
            className="rounded-full bg-warn-bg px-2 py-px text-[12px] font-medium text-accent-amber hover:underline">{plural(flagged.length, 'ligne')} à compléter ›</button>}</>}
          right={envPositions.length > 0 && <div className="flex gap-0.5 rounded-full bg-bg-hover p-[3px] text-[12.5px]" role="radiogroup" aria-label="Filtrer">
            {([['all', 'Tout'], ['stock', 'Actions'], ['etf', 'ETF et fonds']] as const).map(([v, l]) => (
              <button key={v} role="radio" aria-checked={lineFilter === v} onClick={() => setLineFilter(v)} className={`rounded-full px-3 py-1 ${lineFilter === v ? 'bg-bg-card font-medium text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>{l}</button>
            ))}
          </div>} />
        {envPositions.length === 0 ? (
          <div className="py-8 text-center text-sm text-ink-muted">
            Aucune ligne dans ce compte. <button onClick={() => openOrder(viewEnv.id)} className={link}>Enregistrer un premier achat</button>
          </div>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <LinesTable state={state} set={set} env={viewEnv} shown={shown} stocks={stocks} sort={sort} toggle={toggle} drag={drag} refreshing={refreshing}
              holdingOf={holdingOf} dayOf={dayOf} openOrder={openOrder} openSheet={setSheetOf} openEditPosition={openEditPosition}
              setPositionToDelete={setPositionToDelete} setDividendFor={setDividendFor} reorder={(f, t) => reorderPosition(viewEnv.id, f, t)} />
            {sheetOf && <LineSheet state={state} set={set} position={sheetOf} accountName={viewEnv.name} onClose={() => setSheetOf(null)}
              list={{ items: shown.map((p) => ({ id: p.ticker, name: cleanName(p.name), day: daily?.get(keyOf(p))?.pct })), at: sheetOf.ticker, go: (id) => setSheetOf(shown.find((p) => p.ticker === id) ?? null) }}
              onOrder={(side) => { const p = sheetOf; setSheetOf(null); openOrder(viewEnv.id, side, p); }} />}
            {viewEnv.statements?.length && envPositions.some((p) => !holdingOf(p)?.pruSaisi) ? (
              <p className="mt-2 text-xs text-ink-muted">« PRU estimé » : le relevé de l’assureur ne donne le total versé que pour tout le contrat ({eur(cost)}), réparti ici entre les supports selon leur valeur, d’où le même +/− % sur ces lignes. Pour la vraie plus-value d’une ligne, saisis son PRU (menu « … » → Saisir le PRU) : ton appli BoursoBank l’affiche sous le cours. Les ETF cotés suivent leur cours en Bourse ; les autres supports gardent la valeur du relevé.</p>
            ) : null}
          </div>
        )}
        {envPositions.length > 0 && <p className="mt-2 text-[12px] text-ink-muted">{envPositions.every((p) => holdingOf(p)?.type === 'SCPI') ? 'Clique sur une SCPI pour voir ou changer la valeur de sa part.' : 'Clique sur une ligne pour ouvrir sa fiche : graphique, dividendes, Acheter / Vendre.'}</p>}
      </DashCard>

      <AccountFacts state={state} env={viewEnv} positions={envPositions} onHistory={onShowHistory} onDividend={() => setDividendFor({ envelopeId: viewEnv.id, ticker: '', name: '' })} />
    </>
  );
}

/** Short fiscal status next to the account's name (the full sentence in its bubble). */
function fiscalPill(env: BrokerEnvelope, rate: number | null): { text: string; good: boolean } | null {
  if (env.kind === 'PEA' || env.kind === 'PEA-PME') {
    const age = yearsSince(env.openedOn);
    if (age === null) return { text: 'date d’ouverture à renseigner', good: false };
    return age >= 5 ? { text: 'fiscalité allégée (plus de 5 ans)', good: true } : { text: `fiscalité allégée dans ${5 - age} an${5 - age > 1 ? 's' : ''}`, good: false };
  }
  if (taxedAtSale(env)) return rate ? { text: `gains taxés à la vente : ${fr(rate, 1)}\u00a0%`, good: false } : null;
  return { text: 'pas d’impôt tant que l’argent reste dedans', good: true };
}
