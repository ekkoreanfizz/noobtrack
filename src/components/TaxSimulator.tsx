import { useMemo, useState } from 'react';
import { Calculator, Heart, PiggyBank, Receipt, TrendingDown, ChevronDown, Briefcase, Users } from 'lucide-react';
import type { AppState, TaxParams, ProfessionalStatus, AbattementConfig, TaxProfile } from '@/types';
import { yearlyPayFromBudget } from '@/budgetPlan';
import { eur, eur0, fr, qty } from '@/format';
import { Panel, Stat } from '@/components/ui';
import { computeIncomeTax, computePer, computeDons75, computeDons66 } from '@/tax';
import { PROFESSIONAL_STATUSES } from '@/defaults';

function abattementLibelle(abat: AbattementConfig, minApplied: boolean): string {
  if (minApplied && abat.hasMin) {
    return `${abat.label} — plancher minimum appliqué`;
  }
  return `${abat.label} (${abat.rate}%)`;
}

export default function TaxSimulator({ state, set }: { state: AppState; set?: (fn: (p: AppState) => AppState) => void }) {
  // Kept in the year's data (taxProfile) so that they are there next time and reused elsewhere.
  const prof: TaxProfile = state.taxProfile ?? {};
  const str = (v?: number) => (v === undefined ? '' : String(v));
  const save = (patch: Partial<TaxProfile>) => set?.((p) => ({ ...p, taxProfile: { ...(p.taxProfile ?? {}), ...patch } }));
  const numOrUndef = (v: string) => (v.trim() === '' ? undefined : Math.max(0, Number(v.replace(',', '.')) || 0));
  const [income, setIncomeRaw] = useState(str(prof.income));
  const [perPayment, setPerRaw] = useState(str(prof.perPayment));
  const [dons75, setD75Raw] = useState(str(prof.dons75));
  const [dons66, setD66Raw] = useState(str(prof.dons66));
  const [baremeOpen, setBaremeOpen] = useState(false);
  const [status, setStatusRaw] = useState<ProfessionalStatus>(prof.status ?? 'salarie');
  const [parts, setPartsRaw] = useState(str(prof.parts ?? 1));
  const setIncome = (v: string) => { setIncomeRaw(v); save({ income: numOrUndef(v) }); };
  const setPerPayment = (v: string) => { setPerRaw(v); save({ perPayment: numOrUndef(v) }); };
  const setDons75 = (v: string) => { setD75Raw(v); save({ dons75: numOrUndef(v) }); };
  const setDons66 = (v: string) => { setD66Raw(v); save({ dons66: numOrUndef(v) }); };
  const setStatus = (v: ProfessionalStatus) => { setStatusRaw(v); save({ status: v }); };
  const setParts = (v: string) => { setPartsRaw(v); save({ parts: numOrUndef(v) }); };
  const payFromBudget = yearlyPayFromBudget(state);

  const params: TaxParams = state.taxParams;
  const abat = params.abattements[status];

  const r = useMemo(() => {
    const incomeN = Math.max(0, Number(income) || 0);
    const per = Math.max(0, Number(perPayment) || 0);
    const d75 = Math.max(0, Number(dons75) || 0);
    const d66 = Math.max(0, Number(dons66) || 0);
    const partsN = Math.max(0.5, Number(parts) || 1);

    const ir = computeIncomeTax(incomeN, params, status, partsN);
    const perRes = computePer(per, incomeN, params, status, partsN);
    const irApresPer = computeIncomeTax(incomeN, params, status, partsN, perRes.deductible);
    const d75Res = computeDons75(d75, params);
    const d66Res = computeDons66(d66, irApresPer.netImposableApresAbattement, params);

    // Les réductions pour dons ne peuvent pas dépasser l'impôt restant après la déduction PER.
    const impotAvant = ir.impotFinal;
    const donsReduction = Math.min(irApresPer.impotFinal, d75Res.reduction + d66Res.reduction);
    const impotApres = Math.max(0, irApresPer.impotFinal - donsReduction);
    const totalReduction = impotAvant - impotApres;
    const totalVerse = per + d75 + d66;
    const totalCoutReel = totalVerse - totalReduction;
    const abattementMinApplied = incomeN > 0 && abat.hasMin && incomeN * (abat.rate / 100) < abat.min;

    return {
      incomeN,
      ir,
      abattementMinApplied,
      per,
      perRes,
      d75,
      d75Res,
      d66,
      d66Res,
      totalReduction,
      totalVerse,
      totalCoutReel,
      impotAvant,
      impotApres,
    };
  }, [income, perPayment, dons75, dons66, parts, params, status, abat]);

  const abatLabel = abattementLibelle(abat, r.abattementMinApplied);

  return (
    <div className="space-y-5">
      {/* Synthèse fiscale — en haut */}
      <Panel
        title="Synthèse fiscale"
        subtitle="Vue d'ensemble de votre stratégie de défiscalisation"
        right={<Calculator className="h-4 w-4 text-brand" />}
      >
        {/* Bloc 1 : Paramètres d'entrée | Bloc 2 : Résultats rapides */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-6 mb-6 items-start">
          {/* Bloc 1 — Paramètres du foyer */}
          <div className="space-y-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Paramètres du foyer</h3>
            <label className="block">
              <span className="label-cap block mb-1.5 flex items-center gap-1.5">
                <Briefcase className="h-3.5 w-3.5" /> Statut professionnel
              </span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProfessionalStatus)}
                className="input-base w-full"
              >
                {PROFESSIONAL_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="label-cap block mb-1.5">Revenu Net Imposable (€)</span>
              <input
                type="number"
                value={income}
                onChange={(e) => setIncome(e.target.value)}
                placeholder="Sur ton avis d’impôt"
                className="num input-base w-full text-right text-lg font-semibold"
              />
              {!income && payFromBudget > 0 && (
                <span className="mt-1.5 block text-xs text-ink-muted">
                  D’après ton budget : {eur0(payFromBudget)} de salaires et primes nets versés par an. Le net imposable figure sur ta fiche de paie de décembre (cumul annuel) ou ton avis d’impôt ; il est en général un peu plus élevé.
                </span>
              )}
            </label>
            <div>
              <span className="label-cap block mb-1.5 flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" /> Nombre de parts fiscales
              </span>
              <div className="flex gap-0 rounded-lg border border-line overflow-hidden">
                {[1, 2, 2.5, 3].map((q, i) => (
                  <button
                    key={q}
                    onClick={() => setParts(String(q))}
                    className={`flex-1 py-2.5 text-sm font-semibold transition ${Number(parts) === q ? 'bg-brand text-white' : 'bg-bg-panel text-ink-muted hover:bg-bg-hover'} ${i > 0 ? 'border-l border-line' : ''}`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Bloc 2 — Résultats rapides */}
          <div className="space-y-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Résultats rapides</h3>
            <div className="grid grid-cols-3 gap-4">
              <div className="rounded-lg border border-line-soft bg-bg-panel p-4 flex flex-col gap-2 items-center text-center">
                <span className="label-cap">TMI</span>
                <span className="num text-2xl font-bold text-ink">{qty(r.ir.tmi)}&nbsp;%</span>
              </div>
              <div className="rounded-lg border border-line-soft bg-bg-panel p-4 flex flex-col gap-2 items-center text-center">
                <span className="label-cap">Impôt avant réductions</span>
                <span className="num text-xl font-bold text-ink">{eur0(r.impotAvant)}</span>
              </div>
              <div className="rounded-lg border border-brand/30 bg-brand-glow p-4 flex flex-col gap-2 items-center text-center">
                <span className="label-cap text-brand">Impôt après réductions</span>
                <span className="num text-xl font-bold text-brand">{eur0(r.impotApres)}</span>
              </div>
            </div>
            <div className="rounded-lg border border-line-soft bg-bg-base p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-ink-muted">Revenu après abattement</span>
                <span className="num font-semibold text-ink">{eur0(r.ir.netImposableApresAbattement)}</span>
              </div>
              <div className="flex items-center justify-between text-sm mt-2">
                <span className="text-ink-muted">Quotient par part</span>
                <span className="num font-semibold text-ink">{eur0(r.ir.quotientParPart)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          <Stat label="Total versé" value={eur0(r.totalVerse)} sub="PER + Dons" />
          <Stat label="Réductions totales" value={eur0(r.totalReduction)} tone="pos" sub="Impôt économisé" />
          <Stat label="Coût réel total" value={eur0(r.totalCoutReel)} tone="brand" sub="Après réductions" />
          <Stat label="Économie effective" value={`${fr((r.totalVerse > 0 ? r.totalReduction / r.totalVerse : 0) * 100, 1)}\u00a0%`} tone="pos" sub="Du capital versé" />
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-3">
          <Card icon={<PiggyBank className="h-4 w-4" />} title="PER" color="#4d9eff"
            lines={[
              ['Versement', eur0(r.per)],
              ['Réduction', eur0(r.perRes.reduction)],
              ['Coût réel', eur0(r.perRes.coutReel)],
            ]}
          />
          <Card icon={<Heart className="h-4 w-4" />} title={`Dons ${qty(params.dons75Rate)}\u00a0%`} color="#ff5c5c"
            lines={[
              ['Versement', eur0(r.d75)],
              ['Réduction', eur0(r.d75Res.reduction)],
              ['Coût réel', eur0(r.d75Res.coutReel)],
            ]}
          />
          <Card icon={<Receipt className="h-4 w-4" />} title={`Dons ${qty(params.dons66Rate)}\u00a0%`} color="#a78bfa"
            lines={[
              ['Versement', eur0(r.d66)],
              ['Réduction', eur0(r.d66Res.reduction)],
              ['Coût réel', eur0(r.d66Res.coutReel)],
            ]}
          />
        </div>

      </Panel>

      {/* Barème progressif — collapsible, fermé par défaut */}
      <div className="card overflow-hidden">
        <button
          onClick={() => setBaremeOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-bg-hover transition"
        >
          <div className="flex items-center gap-2.5">
            <TrendingDown className="h-4 w-4 text-brand" />
            <div>
              <h2 className="text-sm font-semibold text-ink">Barème progressif de l'impôt</h2>
              <p className="text-xs text-ink-faint mt-0.5">
                Revenu : {eur0(r.incomeN)} → après abattement {eur0(r.ir.netImposableApresAbattement)} · {r.ir.parts} part{r.ir.parts > 1 ? 's' : ''} ({eur0(r.ir.quotientParPart)}/part) · Impôt brut : {eur0(r.ir.impotBrut)}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`h-4 w-4 text-ink-faint transition-transform duration-200 ${baremeOpen ? 'rotate-180' : ''}`}
          />
        </button>
        {baremeOpen && (
          <div className="border-t border-line-soft p-4">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-ink-faint border-b border-line-soft">
                    <th className="text-left font-semibold uppercase text-[11px] tracking-wider py-2.5">Tranche</th>
                    <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5">De</th>
                    <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5">À</th>
                    <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5">Base imposée</th>
                    <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5">Impôt</th>
                  </tr>
                </thead>
                <tbody>
                  {r.ir.brackets.map((b, i) => (
                    <tr key={i} className="border-b border-line-soft">
                      <td className="py-2.5 font-medium text-ink">{qty(b.rate)}&nbsp;%</td>
                      <td className="py-2.5 text-right num text-ink-muted">{eur0(b.from)}</td>
                      <td className="py-2.5 text-right num text-ink-muted">{b.to === 0 ? '∞' : eur0(b.to)}</td>
                      <td className="py-2.5 text-right num text-ink">{eur0(b.taxable)}</td>
                      <td className="py-2.5 text-right num font-semibold text-ink">{eur(b.tax)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-line">
                    <td colSpan={3} className="py-2.5 font-semibold text-ink">{abatLabel}</td>
                    <td className="py-2.5 text-right num text-ink-muted">-{eur0(r.ir.abattement)}</td>
                    <td className="py-2.5"></td>
                  </tr>
                  <tr>
                    <td colSpan={3} className="py-2.5 font-semibold text-ink-muted">
                      Quotient familial — {r.ir.parts} part{r.ir.parts > 1 ? 's' : ''}
                    </td>
                    <td className="py-2.5 text-right num text-ink-muted">{eur0(r.ir.quotientParPart)}/part</td>
                    <td className="py-2.5"></td>
                  </tr>
                  <tr>
                    <td colSpan={3} className="py-2.5 font-semibold text-ink">Impôt brut ({r.ir.parts} × {eur0(r.ir.impotBrut / r.ir.parts)})</td>
                    <td className="py-2.5"></td>
                    <td className="py-2.5 text-right num font-semibold text-ink">{eur0(r.ir.impotBrut)}</td>
                  </tr>
                  {r.ir.decote > 0 && (
                    <tr>
                      <td colSpan={3} className="py-2.5 font-semibold text-ink-muted">Décote</td>
                      <td className="py-2.5"></td>
                      <td className="py-2.5 text-right num text-brand">-{eur0(r.ir.decote)}</td>
                    </tr>
                  )}
                  <tr>
                    <td colSpan={3} className="py-2.5 font-bold text-ink">Impôt final</td>
                    <td className="py-2.5"></td>
                    <td className="py-2.5 text-right num font-bold text-brand">{eur0(r.ir.impotFinal)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Versements PER & Dons */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Panel
          title="Versement PER"
          subtitle={`Déduction à hauteur de ${qty(params.perCapRate)}\u00a0% du revenu net`}
          right={<PiggyBank className="h-4 w-4 text-accent-blue" />}
        >
          <label className="block mb-4">
            <span className="label-cap block mb-1.5">Versement PER (€)</span>
            <input
              type="number"
              value={perPayment}
              onChange={(e) => setPerPayment(e.target.value)}
              placeholder="4000"
              className="num input-base w-full text-right"
            />
          </label>
          <div className="space-y-2.5">
            <ResultRow label="Plafond de déduction" value={eur0(r.perRes.cap)} />
            <ResultRow label="Part déductible" value={eur0(r.perRes.deductible)} />
            <ResultRow label="Économie d'impôt réelle" value={eur0(r.perRes.reduction)} tone="pos" />
            <div className="border-t border-line-soft pt-2.5">
              <ResultRow label="Coût réel de l'investissement" value={eur0(r.perRes.coutReel)} tone="brand" bold />
            </div>
            <p className="text-xs text-ink-faint pt-1">
              Vous investissez {eur0(r.per)} mais cela ne vous coûte réellement que {eur0(r.perRes.coutReel)} après économie d'impôt.
            </p>
          </div>
        </Panel>

        <Panel
          title="Dons"
          subtitle={`Réductions ${qty(params.dons75Rate)}\u00a0% (Coluche) et ${qty(params.dons66Rate)}\u00a0%`}
          right={<Heart className="h-4 w-4 text-accent-red" />}
        >
          <div className="space-y-4">
            <label className="block">
              <span className="label-cap block mb-1.5">Dons {qty(params.dons75Rate)}&nbsp;% — Coluche (€)</span>
              <input
                type="number"
                value={dons75}
                onChange={(e) => setDons75(e.target.value)}
                placeholder="500"
                className="num input-base w-full text-right"
              />
            </label>
            <div className="space-y-2">
              <ResultRow label="Plafond Coluche" value={eur0(r.d75Res.plafond)} />
              <ResultRow label={`Réduction (${qty(params.dons75Rate)}\u00a0%)`} value={eur0(r.d75Res.reduction)} tone="pos" />
              <ResultRow label="Coût réel" value={eur0(r.d75Res.coutReel)} tone="brand" bold />
            </div>
            <label className="block pt-2 border-t border-line-soft">
              <span className="label-cap block mb-1.5">Dons {qty(params.dons66Rate)}&nbsp;% — Organismes d'intérêt général (€)</span>
              <input
                type="number"
                value={dons66}
                onChange={(e) => setDons66(e.target.value)}
                placeholder="300"
                className="num input-base w-full text-right"
              />
            </label>
            <div className="space-y-2">
              <ResultRow label={`Plafond (${qty(params.dons66CapRate)}\u00a0% revenu)`} value={eur0(r.d66Res.plafond)} />
              <ResultRow label={`Réduction (${qty(params.dons66Rate)}\u00a0%)`} value={eur0(r.d66Res.reduction)} tone="pos" />
              <ResultRow label="Coût réel" value={eur0(r.d66Res.coutReel)} tone="brand" bold />
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function ResultRow({
  label,
  value,
  tone = 'default',
  bold = false,
}: {
  label: string;
  value: string;
  tone?: 'default' | 'pos' | 'neg' | 'brand';
  bold?: boolean;
}) {
  const cls = tone === 'pos' ? 'text-gain' : tone === 'neg' ? 'text-accent-red' : tone === 'brand' ? 'text-accent-blue' : 'text-ink';
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="text-ink-muted">{label}</span>
      <span className={`num ${bold ? 'font-bold' : 'font-semibold'} ${cls}`}>{value}</span>
    </div>
  );
}

function Card({
  icon,
  title,
  color,
  lines,
}: {
  icon: React.ReactNode;
  title: string;
  color: string;
  lines: [string, string][];
}) {
  return (
    <div className="rounded-lg border border-line-soft bg-bg-panel p-4">
      <div className="flex items-center gap-2 mb-3" style={{ color }}>
        {icon}
        <h3 className="text-sm font-semibold" style={{ color }}>{title}</h3>
      </div>
      <div className="space-y-1.5">
        {lines.map(([l, v]) => (
          <div key={l} className="flex justify-between text-sm">
            <span className="text-ink-faint">{l}</span>
            <span className="num font-medium text-ink">{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
