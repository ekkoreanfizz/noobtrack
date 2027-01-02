import { deletePlan } from '@/closedAccounts';
import GlideBox from '@/components/GlideBox';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Briefcase, ChevronDown, Landmark } from 'lucide-react';
import type { AppState, EmployeeFund, EmployeeMove, EmployeeMoveKind, EmployeePlan } from '@/types';
import { isoLocal, eur, eur0, fr, uid } from '@/format';
import { RowMenu } from '@/components/ui';
import { appliedRates } from '@/rates';
import { fundsTotal, isRetirementPlan, MOVE_LABELS, moveIntoFund } from '@/employee';
import FundsModal from '@/components/employee/FundsModal';
import PlanFunds from '@/components/employee/PlanFunds';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import EmployeeHero from '@/components/employee/EmployeeHero';
import PlanMoves from '@/components/employee/PlanMoves';
import PlanModals, { type MoveForm, type PlanForm } from '@/components/employee/PlanModals';

const dateFr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
const toNum = (v: string) => Number(String(v).replace(/\s/g, '').replace(',', '.'));
const n = (v?: number) => (v === undefined || v === null ? '' : String(+v.toFixed(2)).replace('.', ','));


export default function EmployeeSavings({ state, set, year }: { state: AppState; set: (fn: (p: AppState) => AppState) => void; year?: number }) {
  const today = new Date();
  const todayIso = isoLocal(today);
  const y = year ?? today.getFullYear();
  const plans = state.employeePlans ?? [];
  const moves = state.employeeMoves ?? [];
  const rates = appliedRates();
  const pass = (rates.per.pass as Record<string, number>)[y];

  const [planForm, setPlanForm] = useState<PlanForm | null>(null);
  const [moveForm, setMoveForm] = useState<MoveForm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<EmployeePlan | null>(null);
  const [detail, setDetail] = useState<string | null>(null), closeDetail = useCallback(() => setDetail(null), []);
  const [fundsOf, setFundsOf] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ label: string; restore: () => void } | null>(null);
  const undoTimer = useRef<number>();
  useEffect(() => () => window.clearTimeout(undoTimer.current), []);
  const withUndo = (label: string, fn: () => void) => {
    const { employeePlans, employeeMoves } = state;
    fn();
    window.clearTimeout(undoTimer.current);
    setUndo({ label, restore: () => set((p) => ({ ...p, employeePlans, employeeMoves })) });
    undoTimer.current = window.setTimeout(() => setUndo(null), 7000);
  };

  // ── Plans ──
  const openAdd = () => { setError(null); setPlanForm({ id: null, name: '', kind: 'PEE', manager: '', balance: '', available: '', balanceDate: todayIso, yearlyFee: '' }); };
  const openEdit = (p: EmployeePlan) => { setError(null); setPlanForm({ id: p.id, name: p.name, kind: p.kind, manager: p.manager ?? '', balance: n(p.balance), available: n(p.available), balanceDate: p.balanceDate ?? todayIso, yearlyFee: n(p.yearlyFee) }); };
  const savePlan = () => {
    if (!planForm) return;
    const bal = planForm.balance.trim() ? toNum(planForm.balance) : 0;
    const av = planForm.available.trim() ? toNum(planForm.available) : undefined;
    if (Number.isNaN(bal) || bal < 0) { setError('Vérifie le solde.'); return; }
    if (av !== undefined && (Number.isNaN(av) || av < 0 || av > bal + 0.005)) { setError('La part disponible doit être comprise entre 0 et le solde.'); return; }
    const fee = planForm.yearlyFee.trim() ? toNum(planForm.yearlyFee) : 0;
    if (Number.isNaN(fee) || fee < 0) { setError('Vérifie les frais de tenue de compte.'); return; }
    const funds = plans.find((x) => x.id === planForm.id)?.funds;
    const plan: EmployeePlan = {
      id: planForm.id ?? uid(), name: planForm.name.trim() || planForm.kind, kind: planForm.kind, ...(planForm.manager.trim() ? { manager: planForm.manager.trim() } : {}),
      balance: funds?.length ? fundsTotal(funds) : bal, ...(funds?.length ? { funds } : {}), ...(fee > 0 ? { yearlyFee: fee } : {}), ...(av !== undefined ? { available: av } : {}), balanceDate: planForm.balanceDate || todayIso,
    };
    set((p) => ({ ...p, employeePlans: planForm.id ? (p.employeePlans ?? []).map((x) => (x.id === plan.id ? plan : x)) : [...(p.employeePlans ?? []), plan] }));
    setPlanForm(null);
  };

  // ── Mouvements ──
  const openMove = (planId: string, kind: EmployeeMoveKind = 'versement') => {
    setError(null);
    const pl = plans.find((x) => x.id === planId);
    if (kind === 'releve' && pl?.funds?.length) { setFundsOf(planId); return; }
    setMoveForm({ planId, kind, amount: kind === 'releve' && pl ? n(pl.balance) : '', date: todayIso, available: kind === 'releve' && pl ? n(pl.available) : '', fundId: pl?.funds?.[0]?.id });
  };
  const moveRetirement = moveForm ? isRetirementPlan(plans.find((x) => x.id === moveForm.planId)?.kind ?? 'PEE') : false;
  const saveMove = () => {
    if (!moveForm) return;
    const v = toNum(moveForm.amount);
    if (Number.isNaN(v) || v < 0 || (moveForm.kind !== 'releve' && v === 0)) { setError('Indique un montant.'); return; }
    const plan = plans.find((x) => x.id === moveForm.planId), out = moveForm.kind === 'retrait' || moveForm.kind === 'frais';
    if (!plan) return;
    if (out && v > plan.balance + 0.005) { setError(`Le solde de ${plan.name} est de ${eur(plan.balance)} : impossible de retirer plus.`); return; }
    const av = moveForm.available.trim() ? toNum(moveForm.available) : undefined;
    if (moveForm.kind === 'releve' && av !== undefined && (Number.isNaN(av) || av > v + 0.005)) { setError('La part disponible doit être comprise entre 0 et le solde.'); return; }
    const signed = out ? -v : v;
    const fundId = moveForm.kind !== 'releve' && plan.funds?.length ? moveForm.fundId ?? plan.funds[0].id : undefined;
    const mv: EmployeeMove = { id: uid(), date: moveForm.date || todayIso, planId: plan.id, kind: moveForm.kind, amount: signed, ...(fundId ? { fundId } : {}) };
    set((p) => ({
      ...p,
      employeeMoves: [...(p.employeeMoves ?? []), mv],
      employeePlans: (p.employeePlans ?? []).map((x) => {
        if (x.id !== plan.id) return x;
        if (moveForm.kind === 'releve') return { ...x, balance: v, balanceDate: mv.date, ...(av !== undefined ? { available: av } : {}) };
        // With funds, the money goes into (or comes out of) the fund chosen, at the value of its unit.
        const funds = x.funds?.length ? moveIntoFund(x.funds, fundId ?? x.funds[0].id, signed) : undefined;
        const balance = funds ? fundsTotal(funds) : +(x.balance + signed).toFixed(2);
        // A withdrawal comes out of the available part; a payment is locked (PEE: 5 years).
        const avail = x.available !== undefined && moveForm.kind === 'retrait' ? Math.max(0, x.available - v) : x.available;
        return { ...x, balance, ...(funds ? { funds } : {}), ...(avail !== undefined ? { available: Math.min(avail, balance) } : {}) };
      }),
    }));
    setMoveForm(null);
  };
  const saveFunds = (planId: string, funds: EmployeeFund[], date: string) => {
    const balance = fundsTotal(funds);
    set((p) => ({
      ...p,
      employeeMoves: funds.length ? [...(p.employeeMoves ?? []), { id: uid(), date, planId, kind: 'releve' as const, amount: balance }] : p.employeeMoves,
      employeePlans: (p.employeePlans ?? []).map((x) => {
        if (x.id !== planId) return x;
        if (!funds.length) { const { funds: _drop, ...rest } = x; void _drop; return rest; }
        return { ...x, funds, balance, balanceDate: date, ...(x.available !== undefined ? { available: Math.min(x.available, balance) } : {}) };
      }),
    }));
    setFundsOf(null);
  };
  const laterStatement = (m: EmployeeMove) => {
    const i = moves.findIndex((x) => x.id === m.id);
    return moves.some((x, j) => j > i && x.planId === m.planId && x.kind === 'releve');
  };
  const delMove = (m: EmployeeMove) => withUndo(`${MOVE_LABELS[m.kind]} supprimé${m.kind === 'abondement' || m.kind === 'retrait' || m.kind === 'releve' || m.kind === 'versement' ? '' : m.kind === 'frais' ? 's' : 'e'}`, () => set((p) => ({
    ...p,
    employeeMoves: (p.employeeMoves ?? []).filter((x) => x.id !== m.id),
    // A statement line only leaves the history; other moves are taken back out of the balance,
    // unless a later statement already gave the balance.
    employeePlans: m.kind === 'releve' || laterStatement(m) ? p.employeePlans : (p.employeePlans ?? []).map((x) => {
      if (x.id !== m.planId) return x;
      const funds = m.fundId && x.funds?.some((f) => f.id === m.fundId) ? moveIntoFund(x.funds, m.fundId, -m.amount) : undefined;
      return { ...x, ...(funds ? { funds } : {}), balance: funds ? fundsTotal(funds) : +Math.max(0, x.balance - m.amount).toFixed(2) };
    }),
  })));

  const card = DASH_FRAME, opened = plans.findIndex((p) => p.id === detail), alone = plans.length === 1;
  const btn = 'rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-4 py-1.5 text-[13px] font-medium text-ink hover:bg-bg-hover';
  const tile = 'rounded-xl border-[1.5px] border-line bg-bg-hover/60 px-3 py-2';

  return (
    <div className="mx-auto flex max-w-page flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[22px] font-semibold text-ink">Épargne salariale</h1>
        <button onClick={openAdd} className="btn-primary rounded-full py-1.5 text-[13px]">+ Ajouter un plan</button>
      </div>

      {plans.length > 0 && <EmployeeHero plans={plans} moves={moves} year={y} onFill={openEdit} />}

      {plans.length === 0 ? (
        <section className={`${card} px-6 py-10 text-center`}>
          <p className="text-ink">Aucun plan d’épargne salariale pour l’instant.</p>
          <p className="mt-1 text-sm text-ink-muted">PEE, PER collectif… Ajoute ton plan avec le solde de ton dernier relevé (Amundi, Natixis, Esalia…).</p>
          <button onClick={openAdd} className="btn-primary mt-4">+ Ajouter un plan</button>
        </section>
      ) : (
        <GlideBox order={plans.map((p) => p.id).join()} className={`grid grid-cols-1 gap-4 ${alone ? '' : 'md:grid-cols-2'}`}>
          {plans.map((p, i) => {
            const retire = isRetirementPlan(p.kind);
            const av = p.available !== undefined ? Math.min(p.available, p.balance) : undefined;
            const inYear = (k: EmployeeMoveKind) => moves.filter((m) => m.planId === p.id && m.kind === k && m.date.startsWith(String(y))).reduce((s, m) => s + m.amount, 0);
            const abond = inYear('abondement');
            const mine = inYear('versement');
            const company = abond + inYear('interessement') + inYear('participation');
            const capRate = retire ? 16 : 8;
            const cap = pass ? (pass * capRate) / 100 : undefined;
            const Icon = retire ? Landmark : Briefcase;
            return (
              <section key={p.id} data-glide={p.id} style={{ order: i * 2 }} className={`${card} flex flex-col px-6 py-4 ${detail === p.id ? '!border-brand' : ''}`}>
                <div className={alone ? 'grid items-start gap-x-12 lg:grid-cols-2' : ''}>
                <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span aria-hidden="true" className={`shrink-0 ${retire ? 'text-accent-blue' : 'text-accent-teal'}`}><Icon size={18} /></span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2"><h2 className="text-[15px] font-semibold text-ink">{p.name}</h2>{p.name !== p.kind && <span className="rounded-full bg-bg-hover px-2 py-px text-[11px] font-medium text-ink-muted">{p.kind}</span>}</div>
                      <div className="num text-[13px] text-ink-muted">{[p.manager && `chez ${p.manager}`, p.balanceDate && `${p.funds?.length ? 'valeurs' : 'relevé'} du ${dateFr(p.balanceDate)}`].filter(Boolean).join(' · ')}</div>
                    </div>
                  </div>
                  <RowMenu label={`Plus d’actions pour ${p.name}`} items={[
                    { label: p.funds?.length ? 'Mettre à jour les fonds' : 'Mettre à jour le solde', onClick: () => openMove(p.id, 'releve') },
                    ...(p.funds?.length ? [] : [{ label: 'Détailler par fonds', onClick: () => setFundsOf(p.id) }]),
                    { label: 'Modifier le plan', onClick: () => openEdit(p) },
                    { label: 'Supprimer le plan', danger: true, onClick: () => setToDelete(p) },
                  ]} />
                </div>
                <div className="font-display num mt-3 text-[28px] font-semibold text-ink">{eur(p.balance)}</div>
                <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-line-soft"><div className={`h-full rounded-full transition-[width] duration-500 ${retire ? 'bg-accent-blue' : 'bg-accent-teal'}`} style={{ width: `${av !== undefined && p.balance > 0 ? (av / p.balance) * 100 : 0}%` }} /></div>
                <div className="num mt-2 flex flex-wrap justify-between gap-x-3 text-[12.5px] text-ink-muted">
                  {retire && !av ? <><span>bloqué jusqu’à la retraite</span><span title="Achat de la résidence principale, invalidité, fin de droits au chômage…">sauf cas prévus</span></>
                    : av !== undefined ? <><span>{eur0(av)} disponibles</span><span>{eur0(p.balance - av)} bloqués</span></>
                      : <><span>part disponible non renseignée</span><button onClick={() => openMove(p.id, 'releve')} className="font-medium text-brand hover:underline">L’ajouter</button></>}
                </div>
                </div>
                <div>
                <div className="num mt-4 grid grid-cols-2 gap-2 text-[13px]">
                  <div className={tile} title={`Tes versements : ${eur(mine)} · de ton entreprise : ${eur(company)}`}>
                    <div className="text-ink-muted">Mis en {y}</div>
                    <div className="font-display text-[17px] font-semibold text-ink">{mine + company > 0.5 ? `+${eur0(mine + company)}` : '—'}</div>
                    {company > 0.5 && <div className="text-xs text-gain">dont {eur0(company)} de ton entreprise</div>}
                  </div>
                  <div className={tile} title={cap !== undefined ? `Plafond légal : ${capRate} % du PASS. La règle de ton entreprise (taux, plafond) est dans le règlement du plan.` : undefined}>
                    <div className="text-ink-muted">Abondement {y}</div>
                    <div className="font-display text-[17px] font-semibold text-ink">{eur0(abond)}</div>
                    {cap !== undefined && <>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line-soft"><div className="h-full rounded-full bg-gain" style={{ width: `${Math.min(100, (abond / cap) * 100)}%` }} /></div>
                      <div className="mt-0.5 text-xs text-ink-muted">plafond légal {eur0(cap)}</div>
                    </>}
                  </div>
                </div>
                {!!(p.yearlyFee || inYear('frais')) && <div className="num mt-3 flex flex-wrap justify-between gap-x-3 text-[13px]" title="En général payés par ton entreprise tant que tu y travailles. Après ton départ, ils peuvent être prélevés sur ton plan.">
                  <span className="text-ink-muted">Frais de tenue de compte</span>
                  <span className="text-ink">{[p.yearlyFee && `${eur(p.yearlyFee)} par an${p.balance > 0 ? `, soit ${fr((p.yearlyFee / p.balance) * 100, 2)}\u00a0% du plan` : ''}`, inYear('frais') && `${eur(-inYear('frais'))} prélevés en ${y}`].filter(Boolean).join(' · ')}</span></div>}
                <PlanFunds plan={p} onEdit={() => setFundsOf(p.id)} />
                {retire && <p className="mt-3 text-[12.5px] text-ink-muted">{p.kind === 'PERCO' ? 'Ancien PERCO : tes versements volontaires ne se déduisent pas de ton revenu. Ceux d’un PER collectif, si.' : 'Tes versements volontaires peuvent se déduire de ton revenu (plafond PER) : ils sont repris dans Fiscalité.'}</p>}
                </div>
                </div>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-3.5">
                  <button onClick={() => openMove(p.id)} className="btn-primary rounded-full py-1.5 text-[13px]">Verser</button>
                  <button onClick={() => openMove(p.id, 'releve')} className={btn}>{p.funds?.length ? 'Mettre à jour les fonds' : 'Mettre à jour le solde'}</button>
                  <button onClick={() => setDetail(detail === p.id ? null : p.id)} aria-expanded={detail === p.id} className="ml-auto flex items-center gap-1 text-[13px] font-medium text-brand hover:underline">Mouvements et années <ChevronDown size={14} className={`transition-transform ${detail === p.id ? 'rotate-180' : ''}`} /></button>
                </div>
              </section>
            );
          })}
          {opened >= 0 && <div key={`detail-${plans[opened].id}`} style={{ order: (opened | 1) * 2 + 1 }} className={alone ? '' : 'md:col-span-2'}>
            <PlanMoves plan={plans[opened]} moves={moves} onDelete={delMove} onClose={closeDetail} /></div>}
        </GlideBox>
      )}

      {fundsOf && plans.some((p) => p.id === fundsOf) && <FundsModal plan={plans.find((p) => p.id === fundsOf)!} todayIso={todayIso} onClose={() => setFundsOf(null)} onSave={(f, d) => saveFunds(fundsOf, f, d)} />}

      <PlanModals plans={plans} todayIso={todayIso} error={error} planForm={planForm} setPlanForm={setPlanForm} savePlan={savePlan}
        moveForm={moveForm} setMoveForm={setMoveForm} saveMove={saveMove} moveRetirement={moveRetirement} toDelete={toDelete} setToDelete={setToDelete}
        confirmDelete={(p) => withUndo(`${p.name} supprimé`, () => set((s) => deletePlan(s, p.id)))} />

      {undo && (
        <div role="status" className="num fixed inset-x-4 bottom-24 z-50 flex items-center justify-between gap-4 rounded-lg bg-ink px-4 py-3 text-sm text-bg-base shadow-xl md:inset-x-auto md:bottom-7 md:left-1/2 md:-translate-x-1/2">
          {undo.label}
          <button onClick={() => { undo.restore(); setUndo(null); }} className="font-medium text-[#E9C9A8] hover:underline">Annuler</button>
        </div>
      )}
    </div>
  );
}
