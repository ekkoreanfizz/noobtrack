import { useState } from 'react';
import { toPct } from '@/components/portfolio/orders';
import type { AppState, BrokerEnvelope } from '@/types';
import { fr, uid } from '@/format';
import { allowsUsd, fxDateFr, refreshFx, type FxRate } from '@/fx';
import { contractPreset, contractSummary, feesOf, isContractKind, OTHER_CONTRACT, presetsFor, type ContractFees } from '@/contracts';
import { DecimalInput } from '@/components/ui';

const card = 'rounded-xl border border-line bg-bg-card';
/** The "Nouveau compte" form: kind, broker or contract (with its fees), currency, starting cash. */
export default function NewAccountForm({ state, set, fx, onClose }: {
  state: AppState; set: (fn: (p: AppState) => AppState) => void; fx: FxRate | null | undefined; onClose: () => void;
}) {
  const setShowAddEnv = (v: boolean) => { if (!v) onClose(); };
  const emptyEnvForm = () => ({ name: '', kind: 'PEA' as BrokerEnvelope['kind'], cash: '', brokerId: 'boursobank_decouverte', currency: 'EUR' as 'EUR' | 'USD', fxRate: '', contractId: '', mode: '', custom: { entryPct: '0', mgmtUcPct: '', mgmtEuroPct: '', pilotPct: '0', tradePct: '0' } });
  const [envForm, setEnvForm] = useState(emptyEnvForm);
  /** Kind change: an assurance vie / PER starts on its first contract on offer. */
  const setEnvKind = (kind: BrokerEnvelope['kind']) => {
    const first = presetsFor(kind)[0];
    setEnvForm((f) => ({ ...f, kind, contractId: isContractKind(kind) ? (first?.id ?? OTHER_CONTRACT) : '', mode: first?.modes[0].id ?? 'libre' }));
  };
  const customFees = (c: Record<keyof ContractFees, string>): ContractFees => ({
    entryPct: toPct(c.entryPct), mgmtUcPct: toPct(c.mgmtUcPct), mgmtEuroPct: toPct(c.mgmtEuroPct), pilotPct: toPct(c.pilotPct), tradePct: toPct(c.tradePct),
  });
  const [envError, setEnvError] = useState<string | null>(null);
  const addEnvelope = () => {
    if (!envForm.name.trim()) return;
    const usd = envForm.currency === 'USD' && allowsUsd(envForm.kind);
    const rate = Number(String(envForm.fxRate).replace(',', '.')) || fx?.usd || 0;
    if (isContractKind(envForm.kind) && (!envForm.contractId || envForm.contractId === OTHER_CONTRACT) && envForm.custom.mgmtUcPct.trim() === '') { setEnvError('Indique au moins les frais de gestion annuels des UC (sur ton relevé ou les conditions du contrat).'); return; }
    if (usd && !(rate > 0)) { setEnvError('Indique le taux du jour (dollars pour 1 €) : celui de la BCE n’est pas disponible pour l’instant.'); return; }
    setEnvError(null);
    const env: BrokerEnvelope = {
      id: uid(),
      name: envForm.name.trim(),
      kind: envForm.kind,
      cash: Number(envForm.cash) || 0,
      ...(isContractKind(envForm.kind)
        ? { contract: { presetId: envForm.contractId || OTHER_CONTRACT, mode: envForm.mode || 'libre', fees: envForm.contractId && envForm.contractId !== OTHER_CONTRACT ? feesOf(envForm.contractId, envForm.mode) : customFees(envForm.custom) } }
        : { brokerId: envForm.brokerId }),
      ...(usd ? { currency: 'USD' as const, fxRate: rate } : {}),
    };
    set((p) => ({ ...p, brokerEnvelopes: [...p.brokerEnvelopes, env] }));
    setEnvForm(emptyEnvForm());
    setShowAddEnv(false);
  };

  return (
        <section className={`${card} p-5`}>
          <h2 className="text-[15px] font-semibold text-ink mb-3">Nouveau compte</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <label className="block"><span className="label-cap mb-1.5 block">Nom</span>
              <input type="text" value={envForm.name} onChange={(e) => setEnvForm({ ...envForm, name: e.target.value })} placeholder="Ex. PEA Bourso" className="input-base w-full" /></label>
            <label className="block"><span className="label-cap mb-1.5 block">Type</span>
              <select value={envForm.kind} onChange={(e) => setEnvKind(e.target.value as BrokerEnvelope['kind'])} className="input-base w-full">
                <option>PEA</option><option>CTO</option><option>PEA-PME</option><option>Assurance Vie</option><option>PER</option>
              </select></label>
            {isContractKind(envForm.kind) ? (
              <>
                <label className="block"><span className="label-cap mb-1.5 block">Contrat</span>
                  <select value={envForm.contractId} onChange={(e) => { const p = contractPreset(e.target.value); setEnvForm({ ...envForm, contractId: e.target.value, mode: p?.modes[0].id ?? 'libre' }); }} className="input-base w-full">
                    {presetsFor(envForm.kind).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    <option value={OTHER_CONTRACT}>Autre contrat</option>
                  </select></label>
                {contractPreset(envForm.contractId) && (
                  <label className="block"><span className="label-cap mb-1.5 block">Gestion</span>
                    <select value={envForm.mode} onChange={(e) => setEnvForm({ ...envForm, mode: e.target.value })} className="input-base w-full">
                      {contractPreset(envForm.contractId)!.modes.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                    </select></label>
                )}
              </>
            ) : (
              <label className="block"><span className="label-cap mb-1.5 block">Frais de courtage</span>
                <select value={envForm.brokerId} onChange={(e) => setEnvForm({ ...envForm, brokerId: e.target.value })} className="input-base w-full">
                  {Object.values(state.brokerFeeProfiles).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select></label>
            )}
            {allowsUsd(envForm.kind) && (
              <label className="block"><span className="label-cap mb-1.5 block">Devise du compte</span>
                <select value={envForm.currency} onChange={(e) => { const c = e.target.value as 'EUR' | 'USD'; setEnvForm({ ...envForm, currency: c }); if (c === 'USD') void refreshFx(); }} className="input-base w-full">
                  <option value="EUR">€ Euro</option><option value="USD">$ Dollar US</option>
                </select></label>
            )}
            <label className="block"><span className="label-cap mb-1.5 block">Liquidités au départ ({envForm.currency === 'USD' && allowsUsd(envForm.kind) ? '$' : '€'})</span>
              <DecimalInput value={envForm.cash} onChange={(e) => setEnvForm({ ...envForm, cash: e.target.value })} placeholder="0" className="input-base w-full" /></label>
            {allowsUsd(envForm.kind) && envForm.currency === 'USD' && !fx && (
              <label className="block"><span className="label-cap mb-1.5 block">Taux du jour : 1 € =</span>
                <DecimalInput step="0.0001" value={envForm.fxRate} onChange={(e) => setEnvForm({ ...envForm, fxRate: e.target.value })} placeholder="ex. 1,08" className="input-base w-full" /></label>
            )}
          </div>
          <p className="mt-2 text-xs text-ink-muted">{allowsUsd(envForm.kind)
            ? (envForm.currency === 'USD' ? `Liquidités, ordres et frais en dollars. Le reste de l’appli reste en euros, au taux du jour de la BCE${fx ? ` (1 € = ${fr(fx.usd, 4)} $ le ${fxDateFr(fx.date)})` : ''}.` : 'Euro par défaut ; choisis « Dollar US » si ton courtier tient ce compte en dollars.')
            : `Un ${envForm.kind} est toujours en euros.`}</p>
          {isContractKind(envForm.kind) && (() => {
            const p = contractPreset(envForm.contractId);
            if (!p) {
              const f = (k: keyof ContractFees, label: string) => (
                <label key={k} className="block"><span className="label-cap mb-1.5 block">{label}</span>
                  <input inputMode="decimal" value={envForm.custom[k]} onChange={(e) => setEnvForm({ ...envForm, custom: { ...envForm.custom, [k]: e.target.value } })} placeholder="0" className="input-base num w-full text-right" /></label>
              );
              return (
                <div className="mt-3">
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                    {f('mgmtUcPct', 'Gestion UC (%/an)')}{f('mgmtEuroPct', 'Fonds € (%/an)')}{f('pilotPct', 'Pilotée (+%/an)')}{f('tradePct', 'ETF/actions (% par op.)')}{f('entryPct', 'Sur versements (%)')}
                  </div>
                  <p className="mt-2 text-xs text-ink-muted">Ces chiffres sont dans les conditions générales ou l’annexe des frais de ton contrat.</p>
                </div>
              );
            }
            const m = p.modes.find((x) => x.id === envForm.mode) ?? p.modes[0];
            return (
              <div className="mt-3 rounded-lg bg-bg-base px-3.5 py-3 text-[13px] text-ink">
                <div>{contractSummary(feesOf(p.id, m.id))}</div>
                <div className="mt-1 text-xs text-ink-muted">{[m.note, p.note, `Source : ${p.source}, relevé le ${p.asOf.split('-').reverse().join('/')}. Modifiable ensuite sur le compte.`].filter(Boolean).join(' ')}</div>
              </div>
            );
          })()}
          {envError && <p className="mt-2 text-sm text-accent-red">{envError}</p>}
          <div className="mt-3 flex justify-end gap-2">
            <button onClick={() => setShowAddEnv(false)} className="btn-ghost">Annuler</button>
            <button onClick={addEnvelope} className="btn-primary">Créer le compte</button>
          </div>
        </section>
  );
}
