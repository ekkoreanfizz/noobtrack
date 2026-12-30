import { useState } from 'react';
import { Percent, Plus, Trash2, Tag } from 'lucide-react';
import type { AppState, BrokerEnvelopeKind } from '@/types';
import { fr } from '@/format';
import { Panel, DecimalInput } from '@/components/ui';
import { BackupCard, BrokersCard, DataCard } from '@/components/SettingsCards';
import PageTabs from '@/components/PageTabs';
import RatesPanel from '@/components/RatesPanel';
import SecurityPanel from '@/components/settings/SecurityPanel';
import TaxParamsPanel from '@/components/settings/TaxParamsPanel';
import AutomationsPanel from '@/components/settings/AutomationsPanel';
import { takeAsked } from '@/automations';
import ThemePanel from '@/components/settings/ThemePanel';
import { BUDGET_FIXED_EXPENSE_CATEGORIES, BUDGET_VARIABLE_EXPENSE_CATEGORIES } from '@/defaults';

const ENV_KINDS: BrokerEnvelopeKind[] = ['PEA', 'CTO', 'PEA-PME', 'Assurance Vie', 'PER'];

type Tab = 'general' | 'data' | 'look' | 'rates';
const TABS: { id: Tab; label: string }[] = [{ id: 'general', label: 'Général' }, { id: 'data', label: 'Données et sécurité' }, { id: 'look', label: 'Apparence' }, { id: 'rates', label: 'Taux et frais' }];

export default function Settings({
  state,
  set,
  year,
  first = 'general',
}: {
  state: AppState;
  set: (fn: (p: AppState) => AppState) => void;
  year?: number;
  /** Tab shown first. */
  first?: Tab;
}) {
  const [tab, setTab] = useState<Tab>(() => (takeAsked() ? 'general' : first));
  const setTax = (kind: BrokerEnvelopeKind, field: 'flatTax' | 'socialContrib' | 'ttf', value: number) => {
    set((p) => ({
      ...p,
      brokerTaxConfig: {
        ...p.brokerTaxConfig,
        [kind]: { ...p.brokerTaxConfig[kind], [field]: value },
      },
    }));
  };


  return (
    <div className="mx-auto flex max-w-page flex-col gap-6">
      <h1 className="font-display text-[22px] font-semibold text-ink">Réglages</h1>
      <PageTabs label="Réglages" tabs={TABS} value={tab} onChange={setTab} />

      {tab === 'general' && <AutomationsPanel state={state} set={set} />}
      {tab === 'data' && (
        <>
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            <BackupCard />
            <DataCard state={state} year={year ?? new Date().getFullYear()} />
          </div>
          <SecurityPanel />
        </>
      )}
      {tab === 'look' && <ThemePanel />}
      {tab === 'rates' && <>
      <BrokersCard state={state} set={set} />
      <RatesPanel state={state} set={set} />

      <details className="group card">
        <summary className="cursor-pointer list-none px-6 py-4">
          <span className="text-[15px] font-semibold text-ink">Catégories du budget</span>
          <span className="ml-2 text-[13px] text-ink-muted">ajoute les tiennes, elles apparaissent dans les listes du Budget</span>
          <span className="float-right text-ink-muted transition group-open:rotate-90">›</span>
        </summary>
        <div className="border-t border-line p-4 sm:p-6">
      {/* Catégories de dépenses personnalisées */}
      <Panel
        title="Catégories de dépenses"
        subtitle="Ajoute tes propres catégories : elles apparaissent dans les listes du Budget"
        bodyClass="p-6"
        right={<Tag className="h-4 w-4 text-brand" />}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h4 className="text-sm font-medium text-ink mb-3">Dépenses fixes</h4>
            <div className="flex flex-wrap gap-2 mb-3">
              {BUDGET_FIXED_EXPENSE_CATEGORIES.map((c) => (
                <span key={c} className="chip bg-bg-hover text-ink-muted border border-line-soft">{c}</span>
              ))}
              {state.customFixedCategories.map((c) => (
                <span key={c} className="chip bg-brand-glow text-brand border border-brand/30 inline-flex items-center gap-2">
                  {c}
                  <button onClick={() => set((p) => ({ ...p, customFixedCategories: p.customFixedCategories.filter((x) => x !== c) }))} className="hover:text-accent-red transition">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <AddCategoryInput onAdd={(name) => set((p) => ({ ...p, customFixedCategories: [...p.customFixedCategories, name] }))} existing={[...BUDGET_FIXED_EXPENSE_CATEGORIES, ...state.customFixedCategories]} />
          </div>
          <div>
            <h4 className="text-sm font-medium text-ink mb-3">Dépenses courantes</h4>
            <div className="flex flex-wrap gap-2 mb-3">
              {BUDGET_VARIABLE_EXPENSE_CATEGORIES.map((c) => (
                <span key={c} className="chip bg-bg-hover text-ink-muted border border-line-soft">{c}</span>
              ))}
              {state.customVariableCategories.map((c) => (
                <span key={c} className="chip bg-brand-glow text-brand border border-brand/30 inline-flex items-center gap-2">
                  {c}
                  <button onClick={() => set((p) => ({ ...p, customVariableCategories: p.customVariableCategories.filter((x) => x !== c) }))} className="hover:text-accent-red transition">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <AddCategoryInput onAdd={(name) => set((p) => ({ ...p, customVariableCategories: [...p.customVariableCategories, name] }))} existing={[...BUDGET_VARIABLE_EXPENSE_CATEGORIES, ...state.customVariableCategories]} />
          </div>
        </div>
      </Panel>
        </div>
      </details>

      {/* Réglages avancés : rarement utiles, gardés pour corriger un cas particulier à la main. */}
      <details className="group card">
        <summary className="cursor-pointer list-none px-6 py-4">
          <span className="text-[15px] font-semibold text-ink">Réglages avancés</span>
          <span className="ml-2 text-[13px] text-ink-muted">fiscalité par enveloppe, barème détaillé</span>
          <span className="float-right text-ink-muted transition group-open:rotate-90">›</span>
        </summary>
        <div className="flex flex-col gap-6 border-t border-line p-4 sm:p-6">
          <p className="text-[13px] text-ink-muted">Ces valeurs suivent déjà les taux officiels (« Taux et barèmes » ci-dessus). Ne les change que pour un cas particulier.</p>
      {/* Fiscalité des enveloppes */}
      <Panel
        title="Fiscalité des enveloppes"
        subtitle="Taux de flat tax (PFU) et cotisations sociales par type d'enveloppe"
        bodyClass="p-6"
      >
        <div className="flex items-start gap-2 rounded-lg bg-bg-hover p-3 text-xs text-ink-faint mb-4">
          <Percent className="h-4 w-4 shrink-0 mt-0.5" />
          <p>
            Ces taux sont utilisés pour estimer l'impôt et les cotisations sociales
            lors d'une vente. Le PFU (Prélèvement Forfaitaire Unique) combine l'impôt
            sur le revenu et les cotisations sociales. 
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-ink-faint border-b border-line-soft">
                <th className="text-left font-medium text-[12.5px] py-2">Enveloppe</th>
                <th className="text-right font-medium text-[12.5px] py-2">Flat Tax / Impôt (%)</th>
                <th className="text-right font-medium text-[12.5px] py-2">Cotisations sociales (%)</th>
                <th className="text-right font-medium text-[12.5px] py-2">TTF (%)</th>
                <th className="text-right font-medium text-[12.5px] py-2">Total PFU (%)</th>
              </tr>
            </thead>
            <tbody>
              {ENV_KINDS.map((kind) => {
                const cfg = state.brokerTaxConfig[kind];
                const total = cfg.flatTax + cfg.socialContrib;
                return (
                  <tr key={kind} className="border-b border-line-soft hover:bg-bg-hover transition">
                    <td className="py-2 font-medium text-ink">{kind}</td>
                    <td className="py-2 text-right">
                      <DecimalInput
                        step="0.1"
                        value={cfg.flatTax}
                        onChange={(e) => setTax(kind, 'flatTax', Math.max(0, Number(e.target.value) || 0))}
                        className="input-base w-24 text-right num"
                      />
                    </td>
                    <td className="py-2 text-right">
                      <DecimalInput
                        step="0.1"
                        value={cfg.socialContrib}
                        onChange={(e) => setTax(kind, 'socialContrib', Math.max(0, Number(e.target.value) || 0))}
                        className="input-base w-24 text-right num"
                      />
                    </td>
                    <td className="py-2 text-right">
                      <DecimalInput
                        step="0.01"
                        value={cfg.ttf}
                        onChange={(e) => setTax(kind, 'ttf', Math.max(0, Number(e.target.value) || 0))}
                        className="input-base w-24 text-right num"
                      />
                    </td>
                    <td className="num py-2 text-right font-medium text-ink">{fr(total, 1)}&nbsp;%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Paramètres Fiscaux — Barème IR & déductions */}
      <TaxParamsPanel state={state} set={set} />

        </div>
      </details>
      </>}
    </div>
  );
}

function AddCategoryInput({ onAdd, existing }: { onAdd: (name: string) => void; existing: string[] }) {
  const [value, setValue] = useState('');
  const submit = () => {
    const name = value.trim();
    if (!name) return;
    if (existing.some((c) => c.toLowerCase() === name.toLowerCase())) {
      setValue('');
      return;
    }
    onAdd(name);
    setValue('');
  };
  return (
    <div className="flex gap-2">
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        placeholder="Nouvelle catégorie…"
        className="input-base flex-1 text-sm"
      />
      <button onClick={submit} className="btn-primary text-xs whitespace-nowrap">
        <Plus className="h-3.5 w-3.5" /> Ajouter
      </button>
    </div>
  );
}
