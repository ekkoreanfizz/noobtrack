import { useMemo, useState } from 'react';
import { Home, Plus, Trash2, Building, Pencil, Landmark, TrendingUp, Wallet } from 'lucide-react';
import type { AppState, RealEstateAsset, RealEstateKind } from '@/types';
import { eur0, eur, uid, plural, qty } from '@/format';
import { Panel, Modal } from '@/components/ui';

const KINDS: RealEstateKind[] = [
  'Résidence principale',
  'Investissement locatif',
  'Résidence secondaire',
  'Terrain',
  'Local commercial',
  'Autre',
];

const KIND_BADGE: Record<RealEstateKind, string> = {
  'Résidence principale': 'bg-brand-glow text-brand border-brand/30',
  'Investissement locatif': 'bg-accent-blue/10 text-accent-blue border-accent-blue/30',
  'Résidence secondaire': 'bg-amber-500/10 text-amber-500 border-amber-500/30',
  Terrain: 'bg-bg-hover text-ink-muted border-line',
  'Local commercial': 'bg-purple-500/10 text-purple-400 border-purple-500/30',
  Autre: 'bg-bg-hover text-ink-muted border-line',
};

type FormState = {
  name: string;
  kind: RealEstateKind;
  estimatedValue: string;
  purchasePrice: string;
  purchaseDate: string;
  monthlyRent: string;
  monthlyCharges: string;
  hasLoan: boolean;
  loanInitialCapital: string;
  loanRate: string;
  loanDurationMonths: string;
  loanMonthlyPayment: string;
  loanMonthlyInsurance: string;
  remainingCredit: string;
};

const emptyForm = (): FormState => ({
  name: '',
  kind: 'Résidence principale',
  estimatedValue: '',
  purchasePrice: '',
  purchaseDate: '',
  monthlyRent: '',
  monthlyCharges: '',
  hasLoan: false,
  loanInitialCapital: '',
  loanRate: '',
  loanDurationMonths: '',
  loanMonthlyPayment: '',
  loanMonthlyInsurance: '',
  remainingCredit: '',
});

const assetToForm = (a: RealEstateAsset): FormState => ({
  name: a.name,
  kind: a.kind,
  estimatedValue: String(a.estimatedValue || ''),
  purchasePrice: String(a.purchasePrice || ''),
  purchaseDate: a.purchaseDate ?? '',
  monthlyRent: String(a.monthlyRent || ''),
  monthlyCharges: String(a.monthlyCharges || ''),
  hasLoan: a.loanInitialCapital > 0 || a.loanMonthlyPayment > 0,
  loanInitialCapital: String(a.loanInitialCapital || ''),
  loanRate: String(a.loanRate || ''),
  loanDurationMonths: String(a.loanDurationMonths || ''),
  loanMonthlyPayment: String(a.loanMonthlyPayment || ''),
  loanMonthlyInsurance: String(a.loanMonthlyInsurance || ''),
  remainingCredit: String(a.remainingCredit || ''),
});

const num = (s: string): number => (s.trim() === '' ? 0 : Math.max(0, Number(s)));

/** Capital restant dû après `paidMonths` mensualités sur un prêt amortissable. */
function computeRemainingCapital(
  capital: number,
  annualRate: number,
  months: number,
  paidMonths: number,
): number {
  if (capital <= 0 || months <= 0) return 0;
  if (paidMonths <= 0) return capital;
  const r = annualRate / 100 / 12;
  if (r === 0) return Math.max(0, capital - (capital / months) * Math.min(paidMonths, months));
  const m = (capital * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
  let balance = capital;
  for (let i = 0; i < Math.min(paidMonths, months); i++) {
    const interest = balance * r;
    balance -= m - interest;
    if (balance < 0) balance = 0;
  }
  return balance;
}

function loanStartDate(dateStr: string | null): { startDate: Date | null; paidMonths: number } {
  if (!dateStr) return { startDate: null, paidMonths: 0 };
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return { startDate: null, paidMonths: 0 };
  const now = new Date();
  const paidMonths =
    Math.max(0, (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth()));
  return { startDate: d, paidMonths };
}

function cashFlow(a: RealEstateAsset): number {
  return a.monthlyRent - a.loanMonthlyPayment - a.loanMonthlyInsurance - a.monthlyCharges;
}

export default function RealEstate({
  state,
  set,
}: {
  state: AppState;
  set: (fn: (p: AppState) => AppState) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [autoCredit, setAutoCredit] = useState(false);
  const [assetToDelete, setAssetToDelete] = useState<RealEstateAsset | null>(null);

  const totals = useMemo(() => {
    const gross = state.realEstateAssets.reduce((s, a) => s + a.estimatedValue, 0);
    const credits = state.realEstateAssets.reduce((s, a) => s + a.remainingCredit, 0);
    const net = gross - credits;
    const rent = state.realEstateAssets.reduce((s, a) => s + a.monthlyRent, 0);
    const loanCost = state.realEstateAssets.reduce(
      (s, a) => s + a.loanMonthlyPayment + a.loanMonthlyInsurance,
      0,
    );
    const charges = state.realEstateAssets.reduce((s, a) => s + a.monthlyCharges, 0);
    // Cash-flow only means something for rented property; the others cost money each month.
    const rentals = state.realEstateAssets.filter((a) => a.kind === 'Investissement locatif');
    const cf = rentals.reduce((s, a) => s + cashFlow(a), 0);
    const ownCost = state.realEstateAssets
      .filter((a) => a.kind !== 'Investissement locatif')
      .reduce((s, a) => s + a.loanMonthlyPayment + a.loanMonthlyInsurance + a.monthlyCharges, 0);
    return { gross, credits, net, rent, loanCost, charges, cf, ownCost, hasRental: rentals.length > 0 };
  }, [state.realEstateAssets]);

  const openAdd = () => {
    setForm(emptyForm());
    setEditingId(null);
    setAutoCredit(false);
    setModalOpen(true);
  };

  const openEdit = (a: RealEstateAsset) => {
    setForm(assetToForm(a));
    setEditingId(a.id);
    setAutoCredit(false);
    setModalOpen(true);
  };

  const save = () => {
    if (!form.name.trim() || !num(form.estimatedValue)) return;
    const { paidMonths } = loanStartDate(form.purchaseDate ? form.purchaseDate : null);
    const remainingCredit = form.hasLoan
      ? autoCredit
        ? computeRemainingCapital(
            num(form.loanInitialCapital),
            num(form.loanRate),
            Number(form.loanDurationMonths) || 0,
            paidMonths,
          )
        : num(form.remainingCredit)
      : 0;

    const base: Omit<RealEstateAsset, 'id'> = {
      name: form.name.trim(),
      kind: form.kind,
      estimatedValue: num(form.estimatedValue),
      purchasePrice: num(form.purchasePrice),
      purchaseDate: form.purchaseDate || null,
      monthlyRent: num(form.monthlyRent),
      monthlyCharges: num(form.monthlyCharges),
      loanInitialCapital: form.hasLoan ? num(form.loanInitialCapital) : 0,
      loanRate: form.hasLoan ? num(form.loanRate) : 0,
      loanDurationMonths: form.hasLoan ? Number(form.loanDurationMonths) || 0 : 0,
      loanMonthlyPayment: form.hasLoan ? num(form.loanMonthlyPayment) : 0,
      loanMonthlyInsurance: form.hasLoan ? num(form.loanMonthlyInsurance) : 0,
      remainingCredit,
    };

    if (editingId) {
      set((p) => ({
        ...p,
        realEstateAssets: p.realEstateAssets.map((a) =>
          a.id === editingId ? { ...base, id: editingId } : a,
        ),
      }));
    } else {
      set((p) => ({
        ...p,
        realEstateAssets: [...p.realEstateAssets, { ...base, id: uid() }],
      }));
    }
    setModalOpen(false);
  };

  const delAsset = (id: string) => {
    set((p) => ({ ...p, realEstateAssets: p.realEstateAssets.filter((a) => a.id !== id) }));
    setAssetToDelete(null);
  };

  const previewedCredit = useMemo(() => {
    if (!form.hasLoan || !autoCredit) return null;
    const { paidMonths } = loanStartDate(form.purchaseDate || null);
    return computeRemainingCapital(
      num(form.loanInitialCapital),
      num(form.loanRate),
      Number(form.loanDurationMonths) || 0,
      paidMonths,
    );
  }, [form, autoCredit]);

  return (
    <div className="space-y-5">
      {/* Synthèse */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-amber-500/10 border border-amber-500/30 shrink-0">
            <Building className="h-5 w-5 text-amber-500" />
          </div>
          <div>
            <span className="label-cap">Patrimoine Brut</span>
            <div className="num text-xl font-bold text-ink mt-0.5">{eur0(totals.gross)}</div>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-accent-red/10 border border-accent-red/30 shrink-0">
            <Landmark className="h-5 w-5 text-accent-red" />
          </div>
          <div>
            <span className="label-cap">Crédits Restant Dus</span>
            <div className="num text-xl font-bold text-accent-red mt-0.5">{eur0(totals.credits)}</div>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-glow border border-brand/30 shrink-0">
            <Wallet className="h-5 w-5 text-brand" />
          </div>
          <div>
            <span className="label-cap">Patrimoine Net Immobilier</span>
            <div className="num text-xl font-bold text-brand mt-0.5">{eur0(totals.net)}</div>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-3">
          <div
            className={`grid h-11 w-11 place-items-center rounded-xl border shrink-0 ${!totals.hasRental || totals.cf >= 0 ? 'bg-accent-blue/10 border-accent-blue/30' : 'bg-accent-red/10 border-accent-red/30'}`}
          >
            <TrendingUp className={`h-5 w-5 ${!totals.hasRental || totals.cf >= 0 ? 'text-accent-blue' : 'text-accent-red'}`} />
          </div>
          {totals.hasRental ? (
            <div>
              <span className="label-cap">Cash-flow locatif mensuel</span>
              <div className={`num text-xl font-bold mt-0.5 ${totals.cf >= 0 ? 'text-brand' : 'text-accent-red'}`}>
                {eur0(totals.cf)}
              </div>
              {totals.ownCost > 0 && (
                <span className="num text-[11px] text-ink-faint">Autres biens : {eur0(totals.ownCost)}/mois de coût</span>
              )}
            </div>
          ) : (
            <div>
              <span className="label-cap">Coût mensuel</span>
              <div className="num text-xl font-bold mt-0.5 text-ink">{eur0(totals.ownCost)}</div>
              <span className="text-[11px] text-ink-faint">Crédit, assurance et charges</span>
            </div>
          )}
        </div>
      </div>

      <Panel
        title="Mes biens immobiliers"
        subtitle={`${plural(state.realEstateAssets.length, 'bien')} · clique sur une ligne pour la modifier`}
        right={
          <button onClick={openAdd} className="btn-primary text-sm">
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Ajouter un bien</span>
            <span className="sm:hidden">Ajouter</span>
          </button>
        }
        bodyClass="p-0"
      >
        {state.realEstateAssets.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <Home className="h-10 w-10 text-ink-faint mx-auto mb-3 opacity-40" />
            <p className="text-ink-faint text-sm">
              Aucun bien immobilier. Cliquez sur « Ajouter un bien » pour commencer.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-line-soft">
            {state.realEstateAssets.map((a) => {
              const net = a.estimatedValue - a.remainingCredit;
              const cf = cashFlow(a);
              const isRental = a.kind === 'Investissement locatif';
              const hasLoan = a.loanInitialCapital > 0 || a.loanMonthlyPayment > 0;
              return (
                <button
                  key={a.id}
                  onClick={() => openEdit(a)}
                  className="w-full text-left px-5 py-4 hover:bg-bg-hover transition group flex flex-col gap-3"
                >
                  {/* Ligne 1 — identité */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="grid h-9 w-9 place-items-center rounded-lg bg-bg-hover border border-line shrink-0">
                        <Home className="h-4 w-4 text-ink-muted" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-ink text-sm truncate">{a.name}</div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className={`chip text-[10px] ${KIND_BADGE[a.kind]}`}>{a.kind}</span>
                          {a.purchaseDate && (
                            <span className="text-[11px] text-ink-faint">
                              Acheté en {a.purchaseDate.slice(0, 7)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="num text-base font-bold text-brand">{eur0(net)}</span>
                      <Pencil className="h-3.5 w-3.5 text-ink-faint opacity-0 group-hover:opacity-100 transition" />
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          delAsset(a.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.stopPropagation();
                            setAssetToDelete(a);
                          }
                        }}
                        className="text-ink-faint hover:text-accent-red transition opacity-0 group-hover:opacity-100 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </span>
                    </div>
                  </div>

                  {/* Ligne 2 — chiffres clés */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pl-[46px]">
                    <div>
                      <span className="label-cap block leading-tight">Valeur vénale</span>
                      <span className="num text-sm font-semibold text-ink">{eur0(a.estimatedValue)}</span>
                    </div>
                    {hasLoan ? (
                      <>
                        <div>
                          <span className="label-cap block leading-tight">Capital restant dû</span>
                          <span className="num text-sm font-semibold text-accent-red">
                            {eur0(a.remainingCredit)}
                          </span>
                        </div>
                        <div>
                          <span className="label-cap block leading-tight">Mensualité crédit</span>
                          <span className="num text-sm font-semibold text-ink">
                            {eur0(a.loanMonthlyPayment + a.loanMonthlyInsurance)}
                          </span>
                        </div>
                        <div>
                          <span className="label-cap block leading-tight">Taux / Durée</span>
                          <span className="num text-sm font-semibold text-ink">
                            {qty(a.loanRate)}&nbsp;% · {a.loanDurationMonths} mois
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="col-span-3">
                        <span className="label-cap block leading-tight">Financement</span>
                        <span className="text-sm text-ink-faint">Sans crédit — acquisition comptant</span>
                      </div>
                    )}
                  </div>

                  {/* Ligne 3 — coût mensuel d'un bien non loué */}
                  {!isRental && a.loanMonthlyPayment + a.loanMonthlyInsurance + a.monthlyCharges > 0 && (
                    <div className="pl-[46px]">
                      <div className="inline-flex items-center gap-2 rounded-lg border border-line-soft bg-bg-base px-3 py-1.5">
                        <span className="text-[11px] text-ink-faint">Coût mensuel</span>
                        <span className="num text-sm font-bold text-ink">{eur(a.loanMonthlyPayment + a.loanMonthlyInsurance + a.monthlyCharges)}</span>
                        <span className="text-[11px] text-ink-faint">
                          ({eur0(a.loanMonthlyPayment + a.loanMonthlyInsurance)} crédit + {eur0(a.monthlyCharges)} charges)
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Ligne 3 — cash-flow locatif */}
                  {isRental && (
                    <div className="pl-[46px]">
                      <div className="inline-flex items-center gap-2 rounded-lg border border-line-soft bg-bg-base px-3 py-1.5">
                        <span className="text-[11px] text-ink-faint">Cash-flow mensuel</span>
                        <span className={`num text-sm font-bold ${cf >= 0 ? 'text-brand' : 'text-accent-red'}`}>
                          {cf >= 0 ? '+' : ''}{eur(cf)}
                        </span>
                        <span className="text-[11px] text-ink-faint">
                          ({eur0(a.monthlyRent)} loyer − {eur0(a.loanMonthlyPayment + a.loanMonthlyInsurance + a.monthlyCharges)} charges)
                        </span>
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </Panel>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Modifier le bien' : 'Ajouter un bien immobilier'}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-5">
          {/* Section — Bien */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-faint mb-3">Le bien</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block sm:col-span-2">
                <span className="label-cap block mb-1.5">Nom / Adresse</span>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ex : Appartement Lyon 3e"
                  className="input-base w-full"
                />
              </label>
              <label className="block">
                <span className="label-cap block mb-1.5">Type de bien</span>
                <select
                  value={form.kind}
                  onChange={(e) => setForm({ ...form, kind: e.target.value as RealEstateKind })}
                  className="input-base w-full"
                >
                  {KINDS.map((k) => (
                    <option key={k} value={k}>{k}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="label-cap block mb-1.5">Valeur vénale estimée (€)</span>
                <input
                  type="number"
                  value={form.estimatedValue}
                  onChange={(e) => setForm({ ...form, estimatedValue: e.target.value })}
                  placeholder="240000"
                  className="num input-base w-full text-right"
                />
              </label>
              <label className="block">
                <span className="label-cap block mb-1.5">Prix d'acquisition (€)</span>
                <input
                  type="number"
                  value={form.purchasePrice}
                  onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
                  placeholder="210000"
                  className="num input-base w-full text-right"
                />
              </label>
              <label className="block">
                <span className="label-cap block mb-1.5">Date d'achat</span>
                <input
                  type="date"
                  value={form.purchaseDate}
                  onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                  className="input-base w-full"
                />
              </label>
            </div>
          </div>

          {/* Section — Loyer & charges (locatif) */}
          {form.kind === 'Investissement locatif' && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-faint mb-3">
                Revenus & charges locatives
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="label-cap block mb-1.5">Loyer mensuel (€)</span>
                  <input
                    type="number"
                    value={form.monthlyRent}
                    onChange={(e) => setForm({ ...form, monthlyRent: e.target.value })}
                    placeholder="1100"
                    className="num input-base w-full text-right"
                  />
                </label>
                <label className="block">
                  <span className="label-cap block mb-1.5">Charges mensuelles (€)</span>
                  <input
                    type="number"
                    value={form.monthlyCharges}
                    onChange={(e) => setForm({ ...form, monthlyCharges: e.target.value })}
                    placeholder="80"
                    className="num input-base w-full text-right"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Section — Crédit */}
          <div>
            <label className="flex items-center gap-2.5 cursor-pointer mb-3">
              <input
                type="checkbox"
                checked={form.hasLoan}
                onChange={(e) => setForm({ ...form, hasLoan: e.target.checked })}
                className="h-4 w-4 rounded border-line accent-brand"
              />
              <span className="text-sm font-semibold text-ink">Ce bien est financé par un crédit</span>
            </label>

            {form.hasLoan && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="label-cap block mb-1.5">Capital emprunté initial (€)</span>
                  <input
                    type="number"
                    value={form.loanInitialCapital}
                    onChange={(e) => setForm({ ...form, loanInitialCapital: e.target.value })}
                    placeholder="150000"
                    className="num input-base w-full text-right"
                  />
                </label>
                <label className="block">
                  <span className="label-cap block mb-1.5">Taux d'intérêt annuel (%)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={form.loanRate}
                    onChange={(e) => setForm({ ...form, loanRate: e.target.value })}
                    placeholder="3.2"
                    className="num input-base w-full text-right"
                  />
                </label>
                <label className="block">
                  <span className="label-cap block mb-1.5">Durée du crédit (mois)</span>
                  <input
                    type="number"
                    value={form.loanDurationMonths}
                    onChange={(e) => setForm({ ...form, loanDurationMonths: e.target.value })}
                    placeholder="240"
                    className="num input-base w-full text-right"
                  />
                </label>
                <label className="block">
                  <span className="label-cap block mb-1.5">Mensualité hors assurance (€)</span>
                  <input
                    type="number"
                    value={form.loanMonthlyPayment}
                    onChange={(e) => setForm({ ...form, loanMonthlyPayment: e.target.value })}
                    placeholder="820"
                    className="num input-base w-full text-right"
                  />
                </label>
                <label className="block">
                  <span className="label-cap block mb-1.5">Assurance mensuelle (€)</span>
                  <input
                    type="number"
                    value={form.loanMonthlyInsurance}
                    onChange={(e) => setForm({ ...form, loanMonthlyInsurance: e.target.value })}
                    placeholder="35"
                    className="num input-base w-full text-right"
                  />
                </label>

                {/* Capital restant dû */}
                <div className="sm:col-span-2 rounded-lg border border-line-soft bg-bg-base p-3">
                  <label className="flex items-center gap-2 cursor-pointer mb-2">
                    <input
                      type="checkbox"
                      checked={autoCredit}
                      onChange={(e) => setAutoCredit(e.target.checked)}
                      className="h-4 w-4 rounded border-line accent-brand"
                    />
                    <span className="text-xs text-ink-muted">
                      Calculer automatiquement le capital restant dû à partir de la date d'achat
                    </span>
                  </label>
                  {autoCredit ? (
                    <div className="flex items-center justify-between">
                      <span className="label-cap">Capital restant dû (estimé)</span>
                      <span className="num text-base font-bold text-accent-red">
                        {eur0(previewedCredit ?? 0)}
                      </span>
                    </div>
                  ) : (
                    <label className="block">
                      <span className="label-cap block mb-1.5">Capital restant dû (€)</span>
                      <input
                        type="number"
                        value={form.remainingCredit}
                        onChange={(e) => setForm({ ...form, remainingCredit: e.target.value })}
                        placeholder="120000"
                        className="num input-base w-full text-right"
                      />
                    </label>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2 border-t border-line-soft">
            <button onClick={() => setModalOpen(false)} className="btn-ghost">
              Annuler
            </button>
            <button
              onClick={save}
              disabled={!form.name.trim() || !num(form.estimatedValue)}
              className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {editingId ? 'Enregistrer' : 'Ajouter'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Delete confirmation */}
      <Modal open={!!assetToDelete} onClose={() => setAssetToDelete(null)} title="Supprimer le bien" maxWidth="max-w-md">
        {assetToDelete && (
          <div>
            <p className="text-sm text-ink-muted">
              Supprimer le bien <span className="font-semibold text-ink">{assetToDelete.name}</span> ?
            </p>
            <p className="text-xs text-ink-faint mt-2">Cette action est irréversible.</p>
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setAssetToDelete(null)} className="btn-ghost">Annuler</button>
              <button onClick={() => delAsset(assetToDelete.id)} className="btn-primary bg-accent-red border-accent-red hover:bg-accent-red/90">Supprimer</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
