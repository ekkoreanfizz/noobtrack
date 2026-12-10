import { Plus, Trash2, Scale, Landmark, Briefcase } from 'lucide-react';
import type { AppState, ProfessionalStatus } from '@/types';
import { qty } from '@/format';
import { Panel } from '@/components/ui';
import { uid } from '@/format';
import { PROFESSIONAL_STATUSES } from '@/defaults';


/** Income-tax parameters used by the tax simulator: brackets, allowances by status, decote, PER, gifts. */
export default function TaxParamsPanel({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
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
    <>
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
    </>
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

