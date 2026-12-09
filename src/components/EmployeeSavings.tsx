import { useEffect, useRef, useState } from 'react';
import type { AppState, EmployeeMove, EmployeeMoveKind, EmployeePlan, EmployeePlanKind } from '@/types';
import { eur, uid } from '@/format';
import { Modal, RowMenu } from '@/components/ui';
import { appliedRates } from '@/rates';
import { employeeTotal, isRetirementPlan, MOVE_LABELS, PLAN_KINDS } from '@/employee';

const dateFr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
const toNum = (v: string) => Number(String(v).replace(/\s/g, '').replace(',', '.'));
const n = (v?: number) => (v === undefined || v === null ? '' : String(+v.toFixed(2)).replace('.', ','));
const IN_KINDS: EmployeeMoveKind[] = ['versement', 'abondement', 'interessement', 'participation'];

type PlanForm = { id: string | null; name: string; kind: EmployeePlanKind; manager: string; balance: string; available: string; balanceDate: string };
type MoveForm = { planId: string; kind: EmployeeMoveKind; amount: string; date: string; available: string };

export default function EmployeeSavings({ state, set, year }: { state: AppState; set: (fn: (p: AppState) => AppState) => void; year?: number }) {
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const y = year ?? today.getFullYear();
  const plans = state.employeePlans ?? [];
  const moves = state.employeeMoves ?? [];
  const total = employeeTotal(state);
  const available = plans.reduce((s, p) => s + Math.min(p.available ?? 0, p.balance), 0);
  const knownAvailable = plans.some((p) => p.available !== undefined);
  const rates = appliedRates();
  const pass = (rates.per.pass as Record<string, number>)[y];

  const [planForm, setPlanForm] = useState<PlanForm | null>(null);
  const [moveForm, setMoveForm] = useState<MoveForm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<EmployeePlan | null>(null);
  const [showAll, setShowAll] = useState(false);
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
  const openAdd = () => { setError(null); setPlanForm({ id: null, name: '', kind: 'PEE', manager: '', balance: '', available: '', balanceDate: todayIso }); };
  const openEdit = (p: EmployeePlan) => { setError(null); setPlanForm({ id: p.id, name: p.name, kind: p.kind, manager: p.manager ?? '', balance: n(p.balance), available: n(p.available), balanceDate: p.balanceDate ?? todayIso }); };
  const savePlan = () => {
    if (!planForm) return;
    const bal = planForm.balance.trim() ? toNum(planForm.balance) : 0;
    const av = planForm.available.trim() ? toNum(planForm.available) : undefined;
    if (Number.isNaN(bal) || bal < 0) { setError('Vérifie le solde.'); return; }
    if (av !== undefined && (Number.isNaN(av) || av < 0 || av > bal + 0.005)) { setError('La part disponible doit être comprise entre 0 et le solde.'); return; }
    const plan: EmployeePlan = {
      id: planForm.id ?? uid(), name: planForm.name.trim() || planForm.kind, kind: planForm.kind, ...(planForm.manager.trim() ? { manager: planForm.manager.trim() } : {}),
      balance: bal, ...(av !== undefined ? { available: av } : {}), balanceDate: planForm.balanceDate || todayIso,
    };
    set((p) => ({ ...p, employeePlans: planForm.id ? (p.employeePlans ?? []).map((x) => (x.id === plan.id ? plan : x)) : [...(p.employeePlans ?? []), plan] }));
    setPlanForm(null);
  };

  // ── Mouvements ──
  const openMove = (planId: string, kind: EmployeeMoveKind = 'versement') => {
    setError(null);
    const pl = plans.find((x) => x.id === planId);
    setMoveForm({ planId, kind, amount: kind === 'releve' && pl ? n(pl.balance) : '', date: todayIso, available: kind === 'releve' && pl ? n(pl.available) : '' });
  };
  const moveRetirement = moveForm ? isRetirementPlan(plans.find((x) => x.id === moveForm.planId)?.kind ?? 'PEE') : false;
  const saveMove = () => {
    if (!moveForm) return;
    const v = toNum(moveForm.amount);
    if (Number.isNaN(v) || v < 0 || (moveForm.kind !== 'releve' && v === 0)) { setError('Indique un montant.'); return; }
    const plan = plans.find((x) => x.id === moveForm.planId);
    if (!plan) return;
    if (moveForm.kind === 'retrait' && v > plan.balance + 0.005) { setError(`Le solde de ${plan.name} est de ${eur(plan.balance)} : impossible de retirer plus.`); return; }
    const av = moveForm.available.trim() ? toNum(moveForm.available) : undefined;
    if (moveForm.kind === 'releve' && av !== undefined && (Number.isNaN(av) || av > v + 0.005)) { setError('La part disponible doit être comprise entre 0 et le solde.'); return; }
    const signed = moveForm.kind === 'retrait' ? -v : v;
    const mv: EmployeeMove = { id: uid(), date: moveForm.date || todayIso, planId: plan.id, kind: moveForm.kind, amount: signed };
    set((p) => ({
      ...p,
      employeeMoves: [...(p.employeeMoves ?? []), mv],
      employeePlans: (p.employeePlans ?? []).map((x) => {
        if (x.id !== plan.id) return x;
        if (moveForm.kind === 'releve') return { ...x, balance: v, balanceDate: mv.date, ...(av !== undefined ? { available: av } : {}) };
        const balance = +(x.balance + signed).toFixed(2);
        // A withdrawal comes out of the available part; a payment is locked (PEE: 5 years).
        const avail = x.available !== undefined && moveForm.kind === 'retrait' ? Math.max(0, x.available - v) : x.available;
        return { ...x, balance, ...(avail !== undefined ? { available: Math.min(avail, balance) } : {}) };
      }),
    }));
    setMoveForm(null);
  };
  const laterStatement = (m: EmployeeMove) => {
    const i = moves.findIndex((x) => x.id === m.id);
    return moves.some((x, j) => j > i && x.planId === m.planId && x.kind === 'releve');
  };
  const delMove = (m: EmployeeMove) => withUndo(`${MOVE_LABELS[m.kind]} supprimé${m.kind === 'abondement' || m.kind === 'retrait' || m.kind === 'releve' || m.kind === 'versement' ? '' : 'e'}`, () => set((p) => ({
    ...p,
    employeeMoves: (p.employeeMoves ?? []).filter((x) => x.id !== m.id),
    // A statement line only leaves the history; other moves are taken back out of the balance,
    // unless a later statement already gave the balance.
    employeePlans: m.kind === 'releve' || laterStatement(m) ? p.employeePlans : (p.employeePlans ?? []).map((x) => (x.id === m.planId ? { ...x, balance: +Math.max(0, x.balance - m.amount).toFixed(2) } : x)),
  })));

  const yearMoves = moves.map((m, i) => ({ m, i })).filter(({ m }) => m.date.startsWith(String(y))).sort((a, b) => b.m.date.localeCompare(a.m.date) || b.i - a.i).map(({ m }) => m);
  const shown = showAll ? yearMoves : yearMoves.slice(0, 4);
  const card = 'rounded-xl border border-line bg-bg-card';
  const btn = 'rounded-lg border border-line bg-bg-card px-3.5 py-1.5 text-[13px] font-medium text-ink hover:bg-bg-hover';
  const lbl = 'mb-1.5 block text-[12.5px] text-ink-muted';

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[13px] text-ink-muted">Épargne salariale · {plans.length} plan{plans.length > 1 ? 's' : ''}</div>
          <h1 className="font-display num mt-1 text-[34px] sm:text-[40px] font-semibold leading-tight text-ink">{eur(total).replace(/,00\s€$/, ' €')}</h1>
          {plans.length > 0 && (
            <div className="num mt-0.5 text-sm text-ink-muted">
              {knownAvailable ? `dont ${eur(available).replace(/,00\s€$/, ' €')} disponibles · ` : ''}le reste est bloqué ({[...new Set(plans.map((p) => p.kind))].map((k) => (isRetirementPlan(k) ? `jusqu’à la retraite pour le ${k}` : k === 'Autre' ? 'selon le règlement' : `5 ans pour le ${k}`)).join(', ')})
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={openAdd} className="rounded-lg border border-line bg-bg-card px-4 py-2.5 text-sm font-medium text-ink hover:bg-bg-hover">+ Ajouter un plan</button>
          <button onClick={() => plans[0] && openMove(plans[0].id)} disabled={!plans.length} className="btn-primary">+ Versement</button>
        </div>
      </div>

      {plans.length === 0 ? (
        <section className={`${card} px-6 py-10 text-center`}>
          <p className="text-ink">Aucun plan d’épargne salariale pour l’instant.</p>
          <p className="mt-1 text-sm text-ink-muted">PEE, PER collectif… Ajoute ton plan avec le solde de ton dernier relevé (Amundi, Natixis, Esalia…).</p>
          <button onClick={openAdd} className="btn-primary mt-4">+ Ajouter un plan</button>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {plans.map((p) => {
            const retire = isRetirementPlan(p.kind);
            const av = p.available !== undefined ? Math.min(p.available, p.balance) : undefined;
            const inYear = (k: EmployeeMoveKind) => moves.filter((m) => m.planId === p.id && m.kind === k && m.date.startsWith(String(y))).reduce((s, m) => s + m.amount, 0);
            const abond = inYear('abondement');
            const capRate = retire ? 16 : 8;
            const cap = pass ? (pass * capRate) / 100 : undefined;
            return (
              <section key={p.id} className={`${card} px-5 py-4`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-semibold text-ink">{p.name}</h2>{p.name !== p.kind && <span className="rounded bg-bg-hover px-1.5 py-px text-[11px] font-medium text-ink-muted">{p.kind}</span>}</div>
                    <div className="text-[13px] text-ink-muted">{[p.manager && `chez ${p.manager}`, p.balanceDate && `solde du relevé au ${dateFr(p.balanceDate)}`].filter(Boolean).join(' · ')}</div>
                  </div>
                  <RowMenu label={`Plus d’actions pour ${p.name}`} items={[
                    { label: 'Modifier le plan', onClick: () => openEdit(p) },
                    { label: 'Supprimer le plan', danger: true, onClick: () => setToDelete(p) },
                  ]} />
                </div>
                <div className="font-display num mt-2.5 text-[28px] font-semibold text-ink">{eur(p.balance)}</div>
                <div className="mt-2.5 h-2 overflow-hidden rounded bg-line-soft"><div className="h-2 rounded bg-bar" style={{ width: `${av !== undefined && p.balance > 0 ? (av / p.balance) * 100 : 0}%` }} /></div>
                <div className="num mt-1.5 flex flex-wrap justify-between gap-x-3 text-[12.5px] text-ink-muted">
                  {retire && !av ? <><span>bloqué jusqu’à la retraite</span><span>sauf cas prévus (achat de la résidence principale…)</span></>
                    : av !== undefined ? <><span>{eur(av)} disponibles</span><span>{eur(p.balance - av)} bloqués (chiffres de ton relevé)</span></>
                      : <><span>part disponible non renseignée</span><button onClick={() => openMove(p.id, 'releve')} className="font-semibold text-brand hover:underline">L’ajouter</button></>}
                </div>
                <div className="num mt-3.5 border-t border-line pt-3 text-[13px]">
                  <div className="mb-1.5 text-ink-muted">Mis en {y}</div>
                  {(['versement', 'abondement', 'interessement', 'participation'] as const).map((k) => (
                    <div key={k} className="flex justify-between py-0.5"><span className="text-ink-muted">{k === 'versement' ? 'Tes versements' : MOVE_LABELS[k]}</span><span className="text-ink">{inYear(k) ? eur(inYear(k)) : '—'}</span></div>
                  ))}
                  {cap !== undefined && (
                    <div className="mt-2 rounded-lg bg-warn-bg px-3 py-2 text-[12.5px] text-ink">
                      Abondement : {eur(abond)} reçus en {y}. Le plafond légal est de {eur(cap)} ({capRate} % du PASS) ; la règle de ton entreprise est dans le règlement du plan.
                    </div>
                  )}
                  {retire && <div className="mt-2 rounded-lg bg-bg-hover px-3 py-2 text-[12.5px] text-ink">Tes versements volontaires peuvent se déduire de ton revenu, dans le même plafond que ton PER individuel : ils sont repris dans Fiscalité.</div>}
                </div>
                <div className="mt-3.5 flex flex-wrap gap-2">
                  <button onClick={() => openMove(p.id, 'releve')} className={btn}>Mettre à jour le solde</button>
                  <button onClick={() => openMove(p.id)} className={btn}>Ajouter un versement</button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {plans.length > 0 && (
        <section className={`${card} px-5 py-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-ink">Mouvements <span className="font-normal text-ink-muted">· {y}</span></h2>
            {yearMoves.length > 4 && <button onClick={() => setShowAll((v) => !v)} className="text-[13px] font-semibold text-brand hover:underline">{showAll ? 'Réduire' : `Tout afficher (${yearMoves.length}) ›`}</button>}
          </div>
          {yearMoves.length === 0 ? <p className="mt-2 border-t border-line pt-3 text-sm text-ink-faint">Aucun mouvement en {y}.</p> : (
            <div className="mt-2.5">
              {shown.map((m) => {
                const pl = plans.find((x) => x.id === m.planId);
                const releve = m.kind === 'releve';
                return (
                  <div key={m.id} className="num grid grid-cols-[84px_minmax(0,1fr)_auto_28px] items-center gap-3 border-t border-line py-2 text-sm sm:grid-cols-[96px_minmax(0,160px)_minmax(0,1fr)_120px_28px]">
                    <span className="text-ink-muted">{dateFr(m.date)}</span>
                    <span className="hidden truncate text-ink sm:inline">{pl?.name ?? 'Plan supprimé'}</span>
                    <span className="truncate text-ink">{MOVE_LABELS[m.kind]}<span className="text-ink-muted sm:hidden"> · {pl?.name}</span></span>
                    <span className={`text-right font-medium ${releve ? 'text-ink' : m.amount >= 0 ? 'text-gain' : 'text-accent-red'}`}>{releve ? eur(m.amount) : `${m.amount >= 0 ? '+' : '−'}${eur(Math.abs(m.amount))}`}</span>
                    <RowMenu label="Plus d’actions sur ce mouvement" items={[{ label: 'Supprimer le mouvement', danger: true, onClick: () => delMove(m) }]} />
                  </div>
                );
              })}
            </div>
          )}
          <p className="mt-2 text-xs text-ink-muted">Les montants viennent de ton relevé : l’appli ne se connecte pas à ton gestionnaire. Mets à jour le solde quand tu reçois un relevé.</p>
        </section>
      )}

      {/* Plan */}
      <Modal open={!!planForm} onClose={() => setPlanForm(null)} title={planForm?.id ? 'Modifier le plan' : 'Ajouter un plan'} maxWidth="max-w-md">
        {planForm && (
          <div className="flex flex-col gap-3.5">
            <label className="block"><span className={lbl}>Type</span>
              <select value={planForm.kind} onChange={(e) => setPlanForm({ ...planForm, kind: e.target.value as EmployeePlanKind })} className="input-base w-full">
                {PLAN_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
              <span className="mt-1 block text-xs text-ink-muted">En général {PLAN_KINDS.find((k) => k.id === planForm.kind)?.locked}.</span></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className={lbl}>Nom</span><input value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} placeholder={planForm.kind} className="input-base w-full" /></label>
              <label className="block"><span className={lbl}>Gestionnaire</span><input value={planForm.manager} onChange={(e) => setPlanForm({ ...planForm, manager: e.target.value })} placeholder="Amundi, Natixis…" className="input-base w-full" /></label>
              <label className="block"><span className={lbl}>Solde du relevé (€)</span><input inputMode="decimal" value={planForm.balance} onChange={(e) => setPlanForm({ ...planForm, balance: e.target.value })} placeholder="0" className="input-base num w-full text-right" /></label>
              <label className="block"><span className={lbl}>Au</span><input type="date" value={planForm.balanceDate} max={todayIso} onChange={(e) => setPlanForm({ ...planForm, balanceDate: e.target.value })} className="input-base w-full" /></label>
              <label className="col-span-2 block"><span className={lbl}>Dont disponible (€)</span><input inputMode="decimal" value={planForm.available} onChange={(e) => setPlanForm({ ...planForm, available: e.target.value })} placeholder="d’après ton relevé" className="input-base num w-full text-right" /></label>
            </div>
            {error && <p className="text-sm text-accent-red">{error}</p>}
            <div className="flex justify-end gap-2"><button onClick={() => setPlanForm(null)} className="btn-ghost">Annuler</button><button onClick={savePlan} className="btn-primary">{planForm.id ? 'Enregistrer' : 'Ajouter le plan'}</button></div>
          </div>
        )}
      </Modal>

      {/* Mouvement */}
      <Modal open={!!moveForm} onClose={() => setMoveForm(null)} title={moveForm?.kind === 'releve' ? 'Mettre à jour le solde' : 'Ajouter un mouvement'} maxWidth="max-w-md">
        {moveForm && (
          <div className="flex flex-col gap-3.5">
            <div className="grid grid-cols-[minmax(0,1fr)_150px] gap-3">
              <label className="block"><span className={lbl}>Plan</span>
                <select value={moveForm.planId} onChange={(e) => setMoveForm({ ...moveForm, planId: e.target.value })} className="input-base w-full">{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
              <label className="block"><span className={lbl}>Date</span><input type="date" value={moveForm.date} max={todayIso} onChange={(e) => setMoveForm({ ...moveForm, date: e.target.value })} className="input-base w-full" /></label>
            </div>
            {moveForm.kind !== 'releve' && (
              <label className="block"><span className={lbl}>Type</span>
                <select value={moveForm.kind} onChange={(e) => setMoveForm({ ...moveForm, kind: e.target.value as EmployeeMoveKind })} className="input-base w-full">
                  {[...IN_KINDS, 'retrait' as const].map((k) => <option key={k} value={k}>{k === 'versement' ? 'Ton versement volontaire' : MOVE_LABELS[k]}</option>)}
                </select></label>
            )}
            <label className="block"><span className={lbl}>{moveForm.kind === 'releve' ? 'Nouveau solde (€)' : 'Montant (€)'}</span>
              <input inputMode="decimal" autoFocus value={moveForm.amount} onChange={(e) => setMoveForm({ ...moveForm, amount: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') saveMove(); }} placeholder="0" aria-label={moveForm.kind === 'releve' ? 'Nouveau solde' : 'Montant'} className="input-base num w-full text-right" /></label>
            {moveForm.kind === 'releve' && (
              <label className="block"><span className={lbl}>Dont disponible (€)</span><input inputMode="decimal" value={moveForm.available} onChange={(e) => setMoveForm({ ...moveForm, available: e.target.value })} placeholder="d’après ton relevé" aria-label="Dont disponible" className="input-base num w-full text-right" /></label>
            )}
            {moveForm.kind === 'versement' && moveRetirement && <p className="text-xs text-ink-muted">Ce versement est repris dans Fiscalité, avec le plafond PER.</p>}
            {moveForm.kind === 'releve' && <p className="text-xs text-ink-muted">Le solde de ton relevé inclut les gains ou pertes des fonds : c’est lui qui fait foi.</p>}
            {error && <p className="text-sm text-accent-red">{error}</p>}
            <div className="flex justify-end gap-2"><button onClick={() => setMoveForm(null)} className="btn-ghost">Annuler</button><button onClick={saveMove} className="btn-primary">Enregistrer</button></div>
          </div>
        )}
      </Modal>

      <Modal open={!!toDelete} onClose={() => setToDelete(null)} title="Supprimer le plan" maxWidth="max-w-sm">
        {toDelete && (
          <div>
            <p className="text-sm text-ink">Supprimer « <strong>{toDelete.name}</strong> » ({eur(toDelete.balance)}) et ses mouvements ?</p>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setToDelete(null)} className="btn-ghost">Annuler</button>
              <button onClick={() => { const p = toDelete; setToDelete(null); withUndo(`${p.name} supprimé`, () => set((s) => ({ ...s, employeePlans: (s.employeePlans ?? []).filter((x) => x.id !== p.id), employeeMoves: (s.employeeMoves ?? []).filter((m) => m.planId !== p.id) }))); }} className="btn-primary bg-accent-red border-accent-red hover:bg-accent-red/90">Supprimer</button>
            </div>
          </div>
        )}
      </Modal>

      {undo && (
        <div role="status" className="num fixed inset-x-4 bottom-24 z-50 flex items-center justify-between gap-4 rounded-lg bg-ink px-4 py-3 text-sm text-bg-base shadow-xl md:inset-x-auto md:bottom-7 md:left-1/2 md:-translate-x-1/2">
          {undo.label}
          <button onClick={() => { undo.restore(); setUndo(null); }} className="font-semibold text-[#E9C9A8] hover:underline">Annuler</button>
        </div>
      )}
    </div>
  );
}
