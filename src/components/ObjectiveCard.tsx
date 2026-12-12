import { useState } from 'react';
import { Target } from 'lucide-react';
import type { AppState, Objective, ObjectiveMeasure } from '@/types';
import { eur0, fr } from '@/format';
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
export default function ObjectiveCard({ objective, values, monthly, set, year, saved }: {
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
  let body: React.ReactNode;
  if (!objective) {
    body = (
      <>
        <div className="flex justify-between text-[13px] text-ink-muted"><span>Objectif</span><Target size={15} /></div>
        <div className="mt-2 text-[13px] text-ink-muted">Fixe un montant à atteindre (apport, matelas de sécurité…) et suis ta progression ici.</div>
        <span className="mt-2 text-[13px] font-semibold text-brand">Définir mon objectif</span>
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
    const detail = yearly ? `Mis de côté en ${year} : livrets ${eur0(saved.savings)} · placements ${eur0(saved.invest)}${beforeNow ? ` · avant l’appli ${eur0(beforeNow)}` : ''}\nSans l’argent déjà là, les intérêts ni les gains de bourse` : undefined;
    body = (
      <>
        <div className="flex justify-between gap-2 text-[13px] text-ink-muted"><span className="truncate">{objective.label}</span><Target size={15} className="shrink-0" /></div>
        <div className="font-display num mt-1 text-[19px] font-semibold text-ink sm:text-[26px]" title={detail}>{eur0(now)}{yearly && <span className="ml-1.5 align-middle font-sans text-xs font-normal text-ink-muted">en {year}</span>}</div>
        <div className="relative mt-2.5 h-2.5 overflow-hidden rounded-full bg-line-soft" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label={`Progression vers ${objective.label}`}>
          <div className={`absolute inset-y-0 left-0 rounded-full ${done ? 'bg-gain' : 'bg-brand'}`} style={{ width: `${pct}%` }} />
        </div>
        <div className="num mt-1.5 flex justify-between gap-2 text-xs">
          <span className={done ? 'font-semibold text-gain' : 'text-ink'}>{done ? `Atteint · ${eur0(objective.target)}` : <><strong className="font-semibold">{fr(pct, 0)} %</strong> de {eur0(objective.target)}</>}</span>
          <span className="text-ink-muted">{done ? '' : `reste ${eur0(left)}`}</span>
        </div>
        <div className="num mt-1 text-xs text-ink-muted">
          {done ? 'Bravo ! Fixe-toi le prochain.'
            : needed !== null ? `${eur0(needed)}/mois ${yearly ? `d’ici fin ${year}` : `pour ${monthLabel(deadline!)}`}${monthly > 0 ? ` (budget : ${eur0(monthly)})` : ''}`
              : deadline ? `Échéance ${monthLabel(deadline)} dépassée`
                : eta ? `À ${eur0(monthly)}/mois : ${monthLabel(eta)}` : 'Prévois ton épargne dans le Budget pour une date estimée.'}
        </div>
      </>
    );
  }

  return (
    <>
      <button onClick={open} className="flex flex-col rounded-xl border border-line bg-bg-card px-3.5 py-3 text-left transition hover:border-line-strong sm:px-[18px] sm:py-4">{body}</button>
      <Modal open={!!edit} onClose={() => { setEdit(null); setError(null); }} title="Mon objectif" maxWidth="max-w-sm">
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
            <div className="flex justify-between gap-2">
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
