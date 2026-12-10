import { useState } from 'react';
import { Percent, Plus, Trash2, Scale, Landmark, Briefcase, Tag } from 'lucide-react';
import type { AppState, BrokerEnvelopeKind, ProfessionalStatus } from '@/types';
import { fr, qty } from '@/format';
import { Panel } from '@/components/ui';
import { BackupCard, BrokersCard, DataCard } from '@/components/SettingsCards';
import RatesPanel from '@/components/RatesPanel';
import { useTheme, ACCENTS, SECONDARIES, FONTS, DEFAULT_APPEARANCE } from '@/theme';
import { uid } from '@/format';
import { PROFESSIONAL_STATUSES, BUDGET_FIXED_EXPENSE_CATEGORIES, BUDGET_VARIABLE_EXPENSE_CATEGORIES } from '@/defaults';

const ENV_KINDS: BrokerEnvelopeKind[] = ['PEA', 'CTO', 'PEA-PME', 'Assurance Vie', 'PER'];

export default function Settings({
  state,
  set,
  year,
}: {
  state: AppState;
  set: (fn: (p: AppState) => AppState) => void;
  year?: number;
}) {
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
    <div className="mx-auto flex max-w-[1160px] flex-col gap-5">
      <h1 className="font-display mt-1 text-[30px] sm:text-[34px] font-semibold leading-tight text-ink">Réglages</h1>

      <RatesPanel state={state} set={set} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BackupCard />
        <BrokersCard state={state} set={set} />
      </div>

      <ThemePanel />

      <DataCard state={state} set={set} year={year ?? new Date().getFullYear()} />

      {/* Réglages avancés : rarement utiles, gardés pour corriger un cas particulier à la main. */}
      <details className="group rounded-xl border border-line bg-bg-card">
        <summary className="cursor-pointer list-none px-5 py-4 sm:px-6">
          <span className="text-[15px] font-semibold text-ink">Réglages avancés</span>
          <span className="ml-2 text-[13px] text-ink-muted">fiscalité par enveloppe, barème détaillé, catégories du budget</span>
          <span className="float-right text-ink-muted transition group-open:rotate-90">›</span>
        </summary>
        <div className="flex flex-col gap-5 border-t border-line p-4 sm:p-5">
          <p className="text-[13px] text-ink-muted">Ces valeurs suivent déjà les taux officiels (« Taux et barèmes » ci-dessus). Ne les change que pour un cas particulier.</p>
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
      </details>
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
      <Row title="Couleur principale" sub="Boutons, liens, menu, ta courbe et ta barre d’objectif. Les gains restent verts et les pertes rouges.">
        <div role="radiogroup" aria-label="Couleur principale" className="flex flex-wrap items-start gap-3">
          {ACCENTS.map((a) => {
            const on = !ap.primary && ap.accent === a.id;
            return (
              <button key={a.id} role="radio" aria-checked={on} onClick={() => setAppearance({ accent: a.id, primary: undefined })}
                className={`flex flex-col items-center gap-1.5 text-xs ${on ? 'font-semibold text-ink' : 'text-ink-muted'}`}>
                <span className="h-10 w-10 rounded-full" style={{ background: a.light, boxShadow: on ? `0 0 0 2px rgb(var(--bg-card)), 0 0 0 4px ${a.light}` : 'none' }} />
                {a.label}
              </button>
            );
          })}
          <ColorPick label="Autre…" value={ap.primary} fallback={ACCENTS.find((a) => a.id === ap.accent)?.light ?? '#6B4A32'} onPick={(hex) => setAppearance({ primary: hex })} />
        </div>
      </Row>
      <Row title="Couleur secondaire" sub="Ce qu’on compare à toi (indice), 2ᵉ part des camemberts, revenus du flux du budget.">
        <div>
          <div role="radiogroup" aria-label="Couleur secondaire" className="flex flex-wrap items-start gap-3">
            {SECONDARIES.map((c, i) => {
              const on = (ap.secondary ?? SECONDARIES[0].hex).toLowerCase() === c.hex.toLowerCase();
              return (
                <button key={c.id} role="radio" aria-checked={on} onClick={() => setAppearance({ secondary: i === 0 ? undefined : c.hex })}
                  className={`flex flex-col items-center gap-1.5 text-xs ${on ? 'font-semibold text-ink' : 'text-ink-muted'}`}>
                  <span className="h-10 w-10 rounded-full" style={{ background: c.hex, boxShadow: on ? `0 0 0 2px rgb(var(--bg-card)), 0 0 0 4px ${c.hex}` : 'none' }} />
                  {c.label}
                </button>
              );
            })}
            <ColorPick label="Autre…" value={ap.secondary && !SECONDARIES.some((c) => c.hex.toLowerCase() === ap.secondary!.toLowerCase()) ? ap.secondary : undefined} fallback={ap.secondary ?? SECONDARIES[0].hex} onPick={(hex) => setAppearance({ secondary: hex })} />
          </div>
          <div className="mt-3 flex items-end gap-4 text-xs text-ink-muted" aria-hidden="true">
            {[[60, 48], [30, 38], [74, 66]].map(([a, b], i) => (
              <span key={i} className="flex items-end gap-1"><span className="w-3 rounded-t bg-brand" style={{ height: a / 2 }} /><span className="w-3 rounded-t bg-second" style={{ height: b / 2 }} /></span>
            ))}
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand" />Toi</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-second" />Indice comparé</span>
          </div>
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
          {[['dashboard', 'Vue d’ensemble'], ['savings', 'Épargne'], ['investments', 'Investissements'], ['realestate', 'Immobilier'], ['budget', 'Budget'], ['tax', 'Fiscalité'], ['bilan', 'Bilan']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </Row>
      <div className="flex justify-end border-t border-line pt-3">
        <button onClick={() => setAppearance({ ...DEFAULT_APPEARANCE })} className="text-[13px] font-semibold text-brand hover:underline">Revenir aux réglages d’origine</button>
      </div>
    </Panel>
  );
}

/** Free colour choice: a round swatch opening the system colour picker. */
function ColorPick({ label, value, fallback, onPick }: { label: string; value?: string; fallback: string; onPick: (hex: string) => void }) {
  return (
    <label className={`flex cursor-pointer flex-col items-center gap-1.5 text-xs ${value ? 'font-semibold text-ink' : 'text-ink-muted'}`}>
      <span className="relative grid h-10 w-10 place-items-center overflow-hidden rounded-full border border-dashed border-line-strong"
        style={value ? { background: value, borderStyle: 'solid', boxShadow: `0 0 0 2px rgb(var(--bg-card)), 0 0 0 4px ${value}` } : undefined}>
        {!value && <span className="text-lg leading-none text-ink-muted">+</span>}
        <input type="color" aria-label={`${label} : choisir une couleur`} value={value ?? fallback} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </span>
      {label}
    </label>
  );
}
