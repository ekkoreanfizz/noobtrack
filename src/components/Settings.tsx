import { useState } from 'react';
import { Target, Info, Percent, Plus, Trash2, Scale, Landmark, Briefcase, Building2, Tag } from 'lucide-react';
import type { AppState, BrokerEnvelopeKind, ProfessionalStatus } from '@/types';
import { eur0, fr, qty } from '@/format';
import { Panel } from '@/components/ui';
import BackupPanel from '@/components/BackupPanel';
import RatesPanel from '@/components/RatesPanel';
import { useTheme, ACCENTS, FONTS, DEFAULT_APPEARANCE } from '@/theme';
import { uid } from '@/format';
import { PROFESSIONAL_STATUSES, BUDGET_FIXED_EXPENSE_CATEGORIES, BUDGET_VARIABLE_EXPENSE_CATEGORIES } from '@/defaults';

const ENV_KINDS: BrokerEnvelopeKind[] = ['PEA', 'CTO', 'PEA-PME', 'Assurance Vie', 'PER'];

export default function Settings({
  state,
  set,
}: {
  state: AppState;
  set: (fn: (p: AppState) => AppState) => void;
}) {
  const [goalInput, setGoalInput] = useState(String(state.savingsGoal || ''));

  const setGoal = (raw: string) => {
    setGoalInput(raw);
    const v = raw === '' ? 0 : Math.max(0, Number(raw));
    set((p) => ({ ...p, savingsGoal: v }));
  };

  const setTax = (kind: BrokerEnvelopeKind, field: 'flatTax' | 'socialContrib' | 'ttf', value: number) => {
    set((p) => ({
      ...p,
      brokerTaxConfig: {
        ...p.brokerTaxConfig,
        [kind]: { ...p.brokerTaxConfig[kind], [field]: value },
      },
    }));
  };

  const sortedBrackets = [...state.taxParams.brackets].sort((a, b) => a.limit - b.limit);

  const setParam = (field: keyof typeof state.taxParams, value: number) => {
    set((p) => ({ ...p, taxParams: { ...p.taxParams, [field]: value } }));
  };

  const setAbattement = (status: ProfessionalStatus, field: 'rate' | 'min' | 'max' | 'hasMin' | 'hasMax' | 'label', value: number | boolean | string) => {
    set((p) => ({
      ...p,
      taxParams: {
        ...p.taxParams,
        abattements: {
          ...p.taxParams.abattements,
          [status]: { ...p.taxParams.abattements[status], [field]: value },
        },
      },
    }));
  };

  const setBracketLimit = (id: string, limit: number) => {
    set((p) => ({
      ...p,
      taxParams: {
        ...p.taxParams,
        brackets: p.taxParams.brackets.map((b) => (b.id === id ? { ...b, limit } : b)),
      },
    }));
  };

  const setBracketRate = (id: string, rate: number) => {
    set((p) => ({
      ...p,
      taxParams: {
        ...p.taxParams,
        brackets: p.taxParams.brackets.map((b) => (b.id === id ? { ...b, rate } : b)),
      },
    }));
  };

  const addBracket = () => {
    const last = sortedBrackets[sortedBrackets.length - 1];
    set((p) => ({
      ...p,
      taxParams: {
        ...p.taxParams,
        brackets: [...p.taxParams.brackets, { id: uid(), rate: 0, limit: last ? last.limit + 50000 : 50000 }],
      },
    }));
  };

  const removeBracket = (id: string) => {
    if (!confirm('Supprimer cette tranche d\'imposition ?')) return;
    set((p) => ({
      ...p,
      taxParams: {
        ...p.taxParams,
        brackets: p.taxParams.brackets.filter((b) => b.id !== id),
      },
    }));
  };

  return (
    <div className="space-y-5">
      <BackupPanel />

      <RatesPanel state={state} set={set} />

      <ThemePanel />

      {/* Objectifs */}
      <Panel
        title="Objectifs"
        subtitle="Définissez vos cibles d'épargne et d'investissement"
        bodyClass="p-5"
      >
        <div className="max-w-md">
          <label className="label-cap flex items-center gap-1.5 mb-2">
            <Target className="h-3.5 w-3.5" />
            Objectif d'épargne / investissement annuel (€)
          </label>
          <input
            type="number"
            value={goalInput}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="15000"
            className="input-base w-full text-right num text-lg font-semibold"
          />
          <p className="mt-2 text-xs text-ink-faint">
            Valeur par défaut : 15 000 €. Cette valeur est utilisée sur le Dashboard
            pour afficher la jauge de progression annuelle.
          </p>
          <div className="mt-3 flex items-start gap-2 rounded-lg bg-bg-hover p-3 text-xs text-ink-faint">
            <Info className="h-4 w-4 shrink-0 mt-0.5" />
            <p>
              La jauge du Dashboard compare l'argent mis de côté cette année
              (matrice de l'onglet Budget) avec cet objectif.
              Actuellement : <span className="font-semibold text-ink-muted">{eur0(state.savingsGoal)}</span>
            </p>
          </div>
        </div>
      </Panel>

      {/* Fiscalité des enveloppes */}
      <Panel
        title="Fiscalité des enveloppes"
        subtitle="Taux de flat tax (PFU) et cotisations sociales par type d'enveloppe"
        bodyClass="p-5"
      >
        <div className="flex items-start gap-2 rounded-lg bg-bg-hover p-3 text-xs text-ink-faint mb-4">
          <Percent className="h-4 w-4 shrink-0 mt-0.5" />
          <p>
            Ces taux sont utilisés pour estimer l'impôt et les cotisations sociales
            lors d'une vente. Le PFU (Prélèvement Forfaitaire Unique) combine l'impôt
            sur le revenu et les cotisations sociales. Les valeurs par défaut
            reflètent la fiscalité française 2024.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-ink-faint border-b border-line-soft">
                <th className="text-left font-semibold uppercase text-[11px] tracking-wider py-2.5">Enveloppe</th>
                <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5">Flat Tax / Impôt (%)</th>
                <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5">Cotisations sociales (%)</th>
                <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5">TTF (%)</th>
                <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5">Total PFU (%)</th>
              </tr>
            </thead>
            <tbody>
              {ENV_KINDS.map((kind) => {
                const cfg = state.brokerTaxConfig[kind];
                const total = cfg.flatTax + cfg.socialContrib;
                return (
                  <tr key={kind} className="border-b border-line-soft hover:bg-bg-hover transition">
                    <td className="py-2.5 font-medium text-ink">{kind}</td>
                    <td className="py-2.5 text-right">
                      <input
                        type="number"
                        step="0.1"
                        value={cfg.flatTax}
                        onChange={(e) => setTax(kind, 'flatTax', Math.max(0, Number(e.target.value) || 0))}
                        className="input-base w-24 text-right num"
                      />
                    </td>
                    <td className="py-2.5 text-right">
                      <input
                        type="number"
                        step="0.1"
                        value={cfg.socialContrib}
                        onChange={(e) => setTax(kind, 'socialContrib', Math.max(0, Number(e.target.value) || 0))}
                        className="input-base w-24 text-right num"
                      />
                    </td>
                    <td className="py-2.5 text-right">
                      <input
                        type="number"
                        step="0.01"
                        value={cfg.ttf}
                        onChange={(e) => setTax(kind, 'ttf', Math.max(0, Number(e.target.value) || 0))}
                        className="input-base w-24 text-right num"
                      />
                    </td>
                    <td className="num py-2.5 text-right font-semibold text-ink">{fr(total, 1)}&nbsp;%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Profils de frais de courtage */}
      <Panel
        title="Profils de frais de courtage"
        subtitle="Frais par courtier et forfait — utilisés pour le calcul automatique des frais sur chaque ordre"
        bodyClass="p-5"
        right={<Building2 className="h-4 w-4 text-brand" />}
      >
        <div className="flex items-start gap-2 rounded-lg bg-bg-hover p-3 text-xs text-ink-faint mb-4">
          <Building2 className="h-4 w-4 shrink-0 mt-0.5" />
          <p>
            Chaque enveloppe (PEA, CTO, PER…) est liée à un profil de courtier
            BoursoBank. Les frais de courtage, la TTF (Taxe sur les Transactions
            Financières) et les éventuels droits de garde sont calculés
            automatiquement selon le profil choisi. Trois profils sont disponibles :
            Découverte, Classic et Trader. Vous pouvez changer le profil d'une
            enveloppe à tout moment depuis sa fiche détaillée.
          </p>
        </div>
        <div className="space-y-4">
          {Object.values(state.brokerFeeProfiles).map((profile) => (
            <div key={profile.id} className="rounded-lg border border-line-soft bg-bg-hover p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-semibold text-ink flex-1">{profile.name}</span>
              </div>
              <div className="space-y-2">
                {profile.tiers.map((tier, i) => (
                  <div key={i} className="grid grid-cols-3 gap-2 items-center text-xs">
                    <div className="text-ink-muted">Jusqu'à {tier.upTo.toLocaleString('fr-FR')} €</div>
                    <div className="text-ink-muted">{tier.fixedFee.toLocaleString('fr-FR')} € fixe</div>
                    <div className="text-ink-muted">{qty(tier.pctAfter)}&nbsp;% au-delà{tier.minFee ? ` (min ${tier.minFee} €)` : ''}</div>
                  </div>
                ))}
                {profile.etfTiers?.some((t) => t.fixedFee > 0 || t.pctAfter > 0) ? (
                  <div className="mt-2 pt-2 border-t border-line-soft text-[11px] text-ink-faint">
                    ETF BoursoBank : {profile.etfTiers.map((t) => `${t.fixedFee}€ + ${t.pctAfter}%`).join(' · ')}
                  </div>
                ) : (
                  <div className="mt-2 pt-2 border-t border-line-soft text-[11px] text-accent-blue">
                    ETF BoursoBank : 0 € de frais à l'achat
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3 pt-3 border-t border-line-soft text-xs">
                <div><span className="label-cap block mb-1 text-[10px]">TTF</span><span className="text-ink-muted">{qty(profile.ttfRate)}&nbsp;%</span></div>
                <div><span className="label-cap block mb-1 text-[10px]">Droits de garde</span><span className="text-ink-muted">{profile.custodyFee.toLocaleString('fr-FR')} €/an</span></div>
                <div><span className="label-cap block mb-1 text-[10px]">Abonnement</span><span className="text-ink-muted">{profile.monthlyFee.toLocaleString('fr-FR')} €/mois</span></div>
                <div><span className="label-cap block mb-1 text-[10px]">Inactivité</span><span className="text-ink-muted">{profile.inactivityFee.toLocaleString('fr-FR')} €</span></div>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {/* Paramètres Fiscaux — Barème IR & déductions */}
      <Panel
        title="Paramètres Fiscaux"
        subtitle="Barème de l'impôt sur le revenu, abattements, décote, PER et dons — adaptez aux évolutions de l'administration fiscale"
        bodyClass="p-5"
        right={<Scale className="h-4 w-4 text-brand" />}
      >
        <div className="flex items-start gap-2 rounded-lg bg-bg-hover p-3 text-xs text-ink-faint mb-4">
          <Landmark className="h-4 w-4 shrink-0 mt-0.5" />
          <p>
            Ces paramètres alimentent le Simulateur Fiscal. Ils sont mis à jour depuis « Taux et barèmes » ci-dessus ;
            tu peux aussi les corriger à la main.
          </p>
        </div>

        {/* Barème progressif */}
        <div className="mb-5">
          <h4 className="text-sm font-semibold text-ink mb-2">Barème progressif de l'impôt sur le revenu</h4>
          <p className="text-xs text-ink-faint mb-3">
            Les tranches sont appliquées de manière cumulative sur le revenu net imposable
            après abattement. La première tranche commence à 0 €.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-ink-faint border-b border-line-soft">
                  <th className="text-left font-semibold uppercase text-[11px] tracking-wider py-2.5">Tranche</th>
                  <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5">Seuil de début (€)</th>
                  <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5">Taux (%)</th>
                  <th className="w-10"></th>
                </tr>
              </thead>
              <tbody>
                {sortedBrackets.map((b, i) => (
                  <tr key={b.id} className="border-b border-line-soft">
                    <td className="py-2.5 font-medium text-ink">{i === 0 ? 'Tranche 0\u00a0% (non imposable)' : `Tranche ${qty(b.rate)}\u00a0%`}</td>
                    <td className="py-2.5 text-right">
                      <input
                        type="number"
                        value={b.limit}
                        onChange={(e) => setBracketLimit(b.id, Math.max(0, Number(e.target.value) || 0))}
                        className="input-base w-32 text-right num"
                        disabled={i === 0}
                      />
                    </td>
                    <td className="py-2.5 text-right">
                      <input
                        type="number"
                        step="0.1"
                        value={b.rate}
                        onChange={(e) => setBracketRate(b.id, Math.max(0, Number(e.target.value) || 0))}
                        className="input-base w-24 text-right num"
                      />
                    </td>
                    <td className="py-2.5 text-center">
                      {i > 0 && (
                        <button
                          onClick={() => removeBracket(b.id)}
                          className="text-ink-faint hover:text-accent-red transition p-1"
                          title="Supprimer la tranche"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            onClick={addBracket}
            className="mt-3 flex items-center gap-1.5 text-xs font-medium text-brand hover:text-brand-dark transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Ajouter une tranche
          </button>
        </div>

        {/* Abattements par statut professionnel */}
        <div className="mb-5">
          <h4 className="text-sm font-semibold text-ink mb-2 flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-brand" />
            Abattements par statut professionnel
          </h4>
          <p className="text-xs text-ink-faint mb-3">
            Le simulateur fiscal applique automatiquement l'abattement correspondant au
            statut sélectionné. Chaque statut dispose de son propre taux, plancher et plafond.
          </p>
          <div className="space-y-4">
            {PROFESSIONAL_STATUSES.map((s) => {
              const abat = state.taxParams.abattements[s.value];
              return (
                <div key={s.value} className="rounded-lg border border-line-soft bg-bg-hover p-4">
                  <h5 className="text-sm font-semibold text-ink mb-3">{s.label}</h5>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <TaxField
                      label="Taux d'abattement (%)"
                      value={abat.rate}
                      onChange={(v) => setAbattement(s.value, 'rate', v)}
                    />
                    <label className="flex items-center gap-2 pt-6">
                      <input
                        type="checkbox"
                        checked={abat.hasMin}
                        onChange={(e) => setAbattement(s.value, 'hasMin', e.target.checked)}
                        className="h-4 w-4 rounded border-line accent-brand"
                      />
                      <span className="text-xs text-ink-muted">Plancher minimum</span>
                    </label>
                    {abat.hasMin && (
                      <TaxField
                        label="Plancher (€)"
                        value={abat.min}
                        onChange={(v) => setAbattement(s.value, 'min', v)}
                      />
                    )}
                    <label className="flex items-center gap-2 pt-6">
                      <input
                        type="checkbox"
                        checked={abat.hasMax}
                        onChange={(e) => setAbattement(s.value, 'hasMax', e.target.checked)}
                        className="h-4 w-4 rounded border-line accent-brand"
                      />
                      <span className="text-xs text-ink-muted">Plafond maximum</span>
                    </label>
                    {abat.hasMax && (
                      <TaxField
                        label="Plafond (€)"
                        value={abat.max}
                        onChange={(v) => setAbattement(s.value, 'max', v)}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Décote & Prélèvements sociaux */}
        <div className="mb-5">
          <h4 className="text-sm font-semibold text-ink mb-2">Décote & Prélèvements sociaux</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <TaxField
              label="Décote : forfait célibataire (€)"
              value={state.taxParams.decoteForfaitSeul}
              onChange={(v) => setParam('decoteForfaitSeul', v)}
            />
            <TaxField
              label="Décote : forfait couple (€)"
              value={state.taxParams.decoteForfaitCouple}
              onChange={(v) => setParam('decoteForfaitCouple', v)}
            />
            <TaxField
              label="Décote : % de l'impôt brut"
              value={state.taxParams.decoteTaux}
              step="0.01"
              onChange={(v) => setParam('decoteTaux', v)}
            />
            <TaxField
              label="Prélèvements sociaux, placements (%)"
              value={state.taxParams.socialContrib}
              step="0.1"
              onChange={(v) => setParam('socialContrib', v)}
            />
            <TaxField
              label="Prélèvements sociaux, foncier (%)"
              value={state.taxParams.socialContribFoncier ?? 17.2}
              step="0.1"
              onChange={(v) => setParam('socialContribFoncier', v)}
            />
          </div>
        </div>

        {/* PER */}
        <div className="mb-5">
          <h4 className="text-sm font-semibold text-ink mb-2">Plan d'Épargne Retraite (PER)</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <TaxField
              label="Plafond déduction (% revenu)"
              value={state.taxParams.perCapRate}
              onChange={(v) => setParam('perCapRate', v)}
            />
            <TaxField
              label="Plancher PER (€)"
              value={state.taxParams.perCapMin}
              onChange={(v) => setParam('perCapMin', v)}
            />
            <TaxField
              label="Plafond PER max (€)"
              value={state.taxParams.perCapMax}
              onChange={(v) => setParam('perCapMax', v)}
            />
          </div>
        </div>

        {/* Dons */}
        <div>
          <h4 className="text-sm font-semibold text-ink mb-2">Dons & Générosité</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <TaxField
              label="Taux dons Coluche 75% (%)"
              value={state.taxParams.dons75Rate}
              onChange={(v) => setParam('dons75Rate', v)}
            />
            <TaxField
              label="Plafond dons Coluche (€)"
              value={state.taxParams.dons75Cap}
              onChange={(v) => setParam('dons75Cap', v)}
            />
            <TaxField
              label="Taux dons 66% (%)"
              value={state.taxParams.dons66Rate}
              onChange={(v) => setParam('dons66Rate', v)}
            />
            <TaxField
              label="Plafond dons 66% (% revenu)"
              value={state.taxParams.dons66CapRate}
              onChange={(v) => setParam('dons66CapRate', v)}
            />
          </div>
        </div>
      </Panel>

      {/* Catégories de dépenses personnalisées */}
      <Panel
        title="Catégories de dépenses"
        subtitle="Ajoutez vos propres catégories pour le budget — elles apparaîtront dans les listes déroulantes"
        bodyClass="p-5"
        right={<Tag className="h-4 w-4 text-brand" />}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h4 className="text-sm font-semibold text-ink mb-3">Dépenses fixes</h4>
            <div className="flex flex-wrap gap-2 mb-3">
              {BUDGET_FIXED_EXPENSE_CATEGORIES.map((c) => (
                <span key={c} className="chip bg-bg-hover text-ink-muted border border-line-soft">{c}</span>
              ))}
              {state.customFixedCategories.map((c) => (
                <span key={c} className="chip bg-brand-glow text-brand border border-brand/30 inline-flex items-center gap-1.5">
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
            <h4 className="text-sm font-semibold text-ink mb-3">Dépenses courantes</h4>
            <div className="flex flex-wrap gap-2 mb-3">
              {BUDGET_VARIABLE_EXPENSE_CATEGORIES.map((c) => (
                <span key={c} className="chip bg-bg-hover text-ink-muted border border-line-soft">{c}</span>
              ))}
              {state.customVariableCategories.map((c) => (
                <span key={c} className="chip bg-brand-glow text-brand border border-brand/30 inline-flex items-center gap-1.5">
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

function TaxField({
  label,
  value,
  onChange,
  step = '1',
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: string;
}) {
  return (
    <label className="block">
      <span className="label-cap block mb-1.5 text-[11px]">{label}</span>
      <input
        type="number"
        step={step}
        value={value}
        onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
        className="input-base w-full text-right num"
      />
    </label>
  );
}

function ThemePanel() {
  const { appearance: ap, setAppearance } = useTheme();
  const Seg = <T extends string>({ value, opts, on, label }: { value: T; opts: { v: T; label: string }[]; on: (v: T) => void; label: string }) => (
    <div role="radiogroup" aria-label={label} className="grid max-w-[420px] gap-1 rounded-xl bg-bg-hover p-1 text-sm" style={{ gridTemplateColumns: `repeat(${opts.length}, 1fr)` }}>
      {opts.map((o) => (
        <button key={o.v} role="radio" aria-checked={value === o.v} onClick={() => on(o.v)}
          className={`rounded-lg py-1.5 transition ${value === o.v ? 'bg-bg-card font-semibold text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
  const Row = ({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) => (
    <div className="grid gap-x-6 gap-y-2 border-t border-line py-4 first:border-0 sm:grid-cols-[260px_minmax(0,1fr)] sm:items-center">
      <div><div className="font-semibold text-ink">{title}</div><div className="text-[12.5px] text-ink-muted">{sub}</div></div>
      <div>{children}</div>
    </div>
  );
  return (
    <Panel title="Apparence" subtitle="Tout s’applique tout de suite, et seulement sur cet appareil." bodyClass="px-5 pb-3">
      <Row title="Thème" sub="Auto suit le réglage de ton appareil.">
        <Seg label="Thème" value={ap.theme} on={(v) => setAppearance({ theme: v })} opts={[{ v: 'light', label: 'Clair' }, { v: 'dark', label: 'Sombre' }, { v: 'auto', label: 'Auto' }]} />
      </Row>
      <Row title="Couleur principale" sub="Boutons, liens, menu. Les gains restent verts et les pertes rouges.">
        <div role="radiogroup" aria-label="Couleur principale" className="flex flex-wrap gap-3">
          {ACCENTS.map((a) => (
            <button key={a.id} role="radio" aria-checked={ap.accent === a.id} onClick={() => setAppearance({ accent: a.id })}
              className={`flex flex-col items-center gap-1.5 text-xs ${ap.accent === a.id ? 'font-semibold text-ink' : 'text-ink-muted'}`}>
              <span className="h-10 w-10 rounded-full" style={{ background: a.light, boxShadow: ap.accent === a.id ? `0 0 0 2px rgb(var(--bg-card)), 0 0 0 4px ${a.light}` : 'none' }} />
              {a.label}
            </button>
          ))}
        </div>
      </Row>
      <Row title="Police" sub="Titres et grands montants, et texte courant.">
        <div role="radiogroup" aria-label="Police" className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">
          {FONTS.map((f) => (
            <button key={f.id} role="radio" aria-checked={ap.font === f.id} onClick={() => setAppearance({ font: f.id })}
              className={`rounded-xl border px-3 py-2.5 text-left transition ${ap.font === f.id ? 'border-brand bg-brand-glow' : 'border-line hover:border-line-strong'}`}>
              <span className="block text-[22px] font-semibold leading-tight text-ink" style={{ fontFamily: f.display }}>119 339 €</span>
              <span className="block text-sm font-medium text-ink" style={{ fontFamily: f.body }}>{f.label}</span>
              <span className="block text-[11.5px] text-ink-muted" style={{ fontFamily: f.body }}>{f.sub}</span>
            </button>
          ))}
        </div>
      </Row>
      <Row title="Taille du texte" sub="Agrandit toute l’appli, chiffres compris.">
        <Seg label="Taille du texte" value={ap.textSize} on={(v) => setAppearance({ textSize: v })} opts={[{ v: 'small', label: 'Petite' }, { v: 'normal', label: 'Normale' }, { v: 'large', label: 'Grande' }]} />
      </Row>
      <Row title="Mode discret" sub="Floute les montants (utile en public). Survole ou touche un montant pour le voir.">
        <button role="switch" aria-checked={ap.discreet} onClick={() => setAppearance({ discreet: !ap.discreet })}
          className={`relative h-5 w-9 rounded-full transition ${ap.discreet ? 'bg-brand' : 'bg-bg-hover border border-line'}`}>
          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${ap.discreet ? 'right-0.5' : 'left-0.5'}`} />
        </button>
      </Row>
      <Row title="Page au démarrage" sub="La page qui s’ouvre quand tu lances l’appli.">
        <select value={ap.startPage} onChange={(e) => setAppearance({ startPage: e.target.value })} className="input-base min-w-[220px]">
          {[['dashboard', 'Vue d’ensemble'], ['savings', 'Épargne'], ['investments', 'Investissements'], ['realestate', 'Immobilier'], ['budget', 'Budget'], ['tax', 'Fiscalité']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </Row>
      <div className="flex justify-end border-t border-line pt-3">
        <button onClick={() => setAppearance({ ...DEFAULT_APPEARANCE })} className="text-[13px] font-semibold text-brand hover:underline">Revenir aux réglages d’origine</button>
      </div>
    </Panel>
  );
}
