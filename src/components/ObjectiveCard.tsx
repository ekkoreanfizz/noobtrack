import { useState } from 'react';
import { ChevronRight, Target } from 'lucide-react';
import type { AppState, Objective, ObjectiveMeasure } from '@/types';
import { eur0, fr } from '@/format';
import Amount from '@/components/Amount';
import { Modal } from '@/components/ui';

const MEASURES: { id: ObjectiveMeasure; label: string }[] = [
  { id: 'annee', label: 'Économisé cette année (versements, sans l’argent déjà là)' },
  { id: 'epargne-placements', label: 'Épargne + placements' },
  { id: 'epargne', label: 'Épargne (livrets) seulement' },
  { id: 'patrimoine', label: 'Patrimoine net (immobilier compris)' },
];
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const addMonths = (d: Date, n: number) => { const x = new Date(d.getFullYear(), d.getMonth() + n, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; };
const monthsUntil = (ym: string, from: Date) => (Number(ym.slice(0, 4)) - from.getFullYear()) * 12 + Number(ym.slice(5, 7)) - 1 - from.getMonth();

/** Home page card: progress bar toward the user's goal, with the monthly effort it takes. */
export default function ObjectiveCard({ objective, values, monthly, set, year, saved, className = '' }: {
  /** Frame of the card (the overview's tiles). */
  className?: string;
  objective?: Objective;
  year: number;
  /** Put aside this year and recorded in the app (livrets and investment accounts). */
  saved: { savings: number; invest: number };
  values: Record<ObjectiveMeasure, number>;
  /** Savings planned each month in the budget. */
  monthly: number;
  set: (fn: (p: AppState) => AppState) => void;
}) {
  const [edit, setEdit] = useState<{ label: string; target: string; measure: ObjectiveMeasure; deadline: string; before: string } | null>(null);
  const beforeNow = objective?.before?.year === year ? objective.before.amount : 0;
  const num = (v: string) => Number(v.replace(/\s/g, '').replace(',', '.'));
  const [error, setError] = useState<string | null>(null);
  const open = () => setEdit({ label: objective?.label ?? '', target: objective ? String(objective.target) : '', measure: objective?.measure ?? 'epargne-placements', deadline: objective?.deadline ?? '', before: beforeNow ? String(beforeNow).replace('.', ',') : '' });
  const save = () => {
    if (!edit) return;
    const target = num(edit.target);
    if (!(target > 0)) { setError('Indique le montant à atteindre.'); return; }
    const before = edit.before.trim() ? num(edit.before) : 0;
    if (edit.measure === 'annee' && !(before >= 0)) { setError('Vérifie le montant déjà mis de côté.'); return; }
    const yearly = edit.measure === 'annee';
    const o: Objective = { label: edit.label.trim() || (yearly ? `Économiser en ${year}` : 'Mon objectif'), target, measure: edit.measure,
      ...(!yearly && edit.deadline ? { deadline: edit.deadline } : {}), ...(yearly && before > 0 ? { before: { year, amount: before } } : {}) };
    set((p) => ({ ...p, objective: o }));
    setEdit(null); setError(null);
  };

  const today = new Date();
  const head = (label: string) => (
    <div className="flex items-center justify-between gap-2">
      <span className="flex min-w-0 items-center gap-2 text-[13px] text-ink-muted">
        <span aria-hidden="true" className="shrink-0 text-accent-amber"><Target size={18} /></span>
        <span className="truncate">{label}</span>
      </span>
      <ChevronRight size={15} className="shrink-0 text-ink-faint transition-colors duration-150 group-hover:text-ink" />
    </div>
  );
  let body: React.ReactNode;
  let tip = 'Fixer ou modifier ton objectif';
  if (!objective) {
    body = (
      <>
        {head('Objectif')}
        <div className="mt-2 text-[13px] text-ink-muted">Un montant à atteindre (apport, matelas de sécurité…), suivi ici.</div>
        <span className="mt-1 text-[13px] font-semibold text-brand">Définir mon objectif</span>
      </>
    );
  } else {
    const now = values[objective.measure];
    const pct = Math.max(0, Math.min(100, (now / objective.target) * 100));
    const left = Math.max(0, objective.target - now);
    const done = left <= 0;
    const yearly = objective.measure === 'annee';
    // Yearly goal: until the end of the year, the current month included.
    const deadline = yearly ? `${year}-12` : objective.deadline;
    const nLeft = deadline ? monthsUntil(deadline, today) + (yearly ? 1 : 0) : 0;
    const needed = deadline && nLeft > 0 ? left / nLeft : null;
    const eta = !deadline && monthly > 0 && !done ? addMonths(today, Math.ceil(left / monthly)) : null;
    const pace = done ? 'Atteint. Bravo ! Fixe-toi le prochain.'
      : needed !== null ? `${eur0(needed)}/mois ${yearly ? `d’ici fin ${year}` : `pour ${monthLabel(deadline!)}`}${monthly > 0 ? ` (budget : ${eur0(monthly)})` : ''}`
        : deadline ? `Échéance ${monthLabel(deadline)} dépassée`
          : eta ? `À ${eur0(monthly)}/mois : ${monthLabel(eta)}` : 'Prévois ton épargne dans le Budget pour une date estimée.';
    tip = [`${objective.label} : ${fr(pct, 0)} % de ${eur0(objective.target)}${done ? '' : `, reste ${eur0(left)}`}`, pace,
      yearly ? `Mis de côté en ${year} : livrets ${eur0(saved.savings)} · placements ${eur0(saved.invest)}${beforeNow ? ` · avant l’appli ${eur0(beforeNow)}` : ''}. Sans l’argent déjà là, les intérêts ni les gains de bourse.` : '',
      'Clique pour le modifier.'].filter(Boolean).join('\n');
    body = (
      <>
        {head(`Objectif : ${objective.label}`)}
        <div className="num mt-3 flex flex-wrap items-baseline gap-x-2">
          <span className="font-display text-[22px] font-semibold leading-8 text-ink sm:text-[26px]"><Amount value={now} /></span>
          <span className="text-[13px] text-ink-muted">/ {eur0(objective.target)}{yearly ? ` en ${year}` : ''}</span>
        </div>
        <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-line-soft" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label={`Progression vers ${objective.label}`}>
          <div className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ${done ? 'bg-gain' : 'bg-brand'}`} style={{ width: `${pct}%` }} />
        </div>
      </>
    );
  }

  return (
    <>
      <button onClick={open} title={tip} className={`${className} press group flex flex-col text-left hover:border-line-strong`}>{body}</button>
      <Modal side open={!!edit} onClose={() => { setEdit(null); setError(null); }} title="Mon objectif" maxWidth="max-w-sm">
        {edit && (
          <div className="flex flex-col gap-3.5">
            <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Nom</span>
              <input value={edit.label} onChange={(e) => setEdit({ ...edit, label: e.target.value })} placeholder="Apport appartement" maxLength={40} className="input-base w-full" /></label>
            <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Montant à atteindre (€)</span>
              <input inputMode="decimal" value={edit.target} onChange={(e) => { setEdit({ ...edit, target: e.target.value }); setError(null); }} placeholder="20 000" className="input-base num w-full text-right" /></label>
            <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Ce qui compte</span>
              <select value={edit.measure} onChange={(e) => setEdit({ ...edit, measure: e.target.value as ObjectiveMeasure })} className="input-base w-full">
                {MEASURES.map((m) => <option key={m.id} value={m.id}>{m.label} · {eur0(values[m.id])} aujourd’hui</option>)}
              </select></label>
            {edit.measure === 'annee' ? (
              <label className="block" title="Si tu as commencé l’appli en cours d’année : ce que tu avais déjà versé cette année sur tes livrets et placements">
                <span className="mb-1.5 block text-[12.5px] text-ink-muted">Déjà mis de côté en {year} avant d’utiliser l’appli (€, facultatif)</span>
                <input inputMode="decimal" value={edit.before} onChange={(e) => { setEdit({ ...edit, before: e.target.value }); setError(null); }} placeholder="0" className="input-base num w-full text-right" />
                <span className="mt-1 block text-xs text-ink-muted">Compte les versements de l’année ({eur0(saved.savings + saved.invest)} notés dans l’appli pour l’instant). Si tu notes tes versements passés dans les livrets (« Déjà compris dans le solde »), ne les remets pas ici. Objectif jusqu’au 31 décembre, remis à zéro chaque année.</span>
              </label>
            ) : (
              <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Pour quand ? (facultatif)</span>
                <input type="month" value={edit.deadline} onChange={(e) => setEdit({ ...edit, deadline: e.target.value })} className="input-base w-full" /></label>
            )}
            {error && <p className="text-sm text-accent-red">{error}</p>}
            <div className="win-foot flex-wrap justify-between">
              {objective ? <button onClick={() => { set((p) => ({ ...p, objective: undefined })); setEdit(null); }} className="btn-ghost text-accent-red">Retirer</button> : <span />}
              <div className="flex gap-2">
                <button onClick={() => { setEdit(null); setError(null); }} className="btn-ghost">Annuler</button>
                <button onClick={save} className="btn-primary">Enregistrer</button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
