import { useMemo, useState } from 'react';
import type { AppState, TaxProfile } from '@/types';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { readHousehold } from '@/components/tax/Household';
import ReturnLines from '@/components/tax/ReturnLines';
import { BOXES_CHECKED_FOR, isDone, lineMark, taxReturn, type ReturnField, type ReturnLine } from '@/taxReturn';

/** « Préparer ma déclaration »: box by box, what to write, what to check and what to leave out. */
export default function TaxReturnPage({ state, year, years, onYear, prof, save, onBack }: {
  state: AppState; year: number; years: number[]; onYear: (y: number) => void; prof: TaxProfile; save: (patch: Partial<TaxProfile>) => void; onBack: () => void;
}) {
  const { couple } = readHousehold(prof);
  const [focus, setFocus] = useState<ReturnField | null>(null);
  const r = useMemo(() => taxReturn(state, prof, couple, year), [state, prof, couple, year]);
  const count = (lines: ReturnLine[]) => lines.filter((l) => isDone(l, prof.declared)).length;
  const mark = (l: ReturnLine, done: boolean) => {
    const declared = { ...(prof.declared ?? {}) };
    if (done) declared[l.id] = lineMark(l); else delete declared[l.id];
    save({ declared });
  };
  // An amount added by mistake and validated empty leaves the page.
  const amount = (field: ReturnField, v: number) => { setFocus(null); save({ [field]: v > 0 ? v : undefined }); };
  const lines = { declared: prof.declared, typed: prof, focus, onMark: mark, onAmount: amount };
  const card = `${DASH_FRAME} px-5 py-5 sm:px-6`;
  const head = (title: string, right?: string) => (
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2.5"><h2 className="text-[15px] font-semibold text-ink">{title}</h2>{right && <span className="num text-[13px] text-ink-muted">{right}</span>}</div>
  );
  const done = count(r.todo);
  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-5">
      <div>
        <button onClick={onBack} className="text-[13px] font-semibold text-brand hover:underline">‹ Fiscalité</button>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <h1 className="font-display text-[30px] sm:text-[34px] font-semibold leading-tight text-ink">Préparer ma déclaration</h1>
          {years.length > 1 && (
            <div role="radiogroup" aria-label="Revenus déclarés" className="num flex gap-1 rounded-lg bg-bg-hover p-1">
              {years.map((y) => <button key={y} role="radio" aria-checked={y === year} onClick={() => onYear(y)} className={`rounded-md px-3 py-1.5 text-[13px] ${y === year ? 'bg-bg-card font-semibold text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>Revenus {y}</button>)}
            </div>
          )}
        </div>
        <p className="mt-1.5 text-[14px] text-ink-muted">Revenus de {year}, à déclarer au printemps {year + 1}. Ouvre ta déclaration à côté et coche au fur et à mesure.</p>
      </div>

      <section className={card} aria-label="À remplir toi-même">
        {head('À remplir toi-même', r.todo.length ? `${done} fait${done > 1 ? 's' : ''} sur ${r.todo.length}` : undefined)}
        {r.todo.length > 0 ? <ReturnLines lines={r.todo} {...lines} /> : <p className="py-4 text-[14px] text-ink-muted">Rien d’après tes données.</p>}
        {r.addable.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3.5 text-[13px] text-ink-muted">
            <span>Autre chose en {year} ?</span>
            {r.addable.map((a) => <button key={a.field} onClick={() => { setFocus(a.field); save({ [a.field]: 0 }); }} className="rounded-full border border-line-strong/60 px-3 py-1 font-semibold text-ink hover:bg-bg-hover">+ {a.label}</button>)}
          </div>
        )}
      </section>

      {r.prefilled.length > 0 && (
        <section className={card} aria-label="Déjà rempli par les impôts, à vérifier">
          {head('Déjà rempli par les impôts, à vérifier', `${count(r.prefilled)} vérifié${count(r.prefilled) > 1 ? 's' : ''} sur ${r.prefilled.length}`)}
          <ReturnLines lines={r.prefilled} verify {...lines} />
        </section>
      )}

      {r.nothing.length > 0 && (
        <section className={card} aria-label="Rien à déclarer">
          {head('Rien à déclarer')}
          <ul>{r.nothing.map((n, i) => <li key={`${n.name}-${i}`} className={`flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2.5 text-[14px] ${i ? 'border-t border-line' : ''}`}><span className="text-ink">{n.name}</span><span className="text-[13px] text-ink-muted">{n.why}</span></li>)}</ul>
        </section>
      )}

      <section className={card} aria-label="À ne pas oublier">
        {head('À ne pas oublier')}
        <p className="mt-3 text-[14px] text-ink"><b className="font-semibold">Un compte à l’étranger ?</b> Banque, courtier ou cryptomonnaies : coche la case 8UU et remplis le formulaire 3916, même si le compte est vide. L’amende est de 1 500 € par compte oublié.</p>
        <p className="mt-2 text-[14px] text-ink"><b className="font-semibold">Tu ne trouves pas une case ?</b> En ligne, les cases des ventes n’apparaissent qu’après avoir coché « Plus-values et gains divers » au début. Un formulaire 2074 peut alors t’être proposé.</p>
      </section>

      <p className="text-xs text-ink-muted">Numéros de cases de la déclaration {BOXES_CHECKED_FOR}, lus sur impots.gouv.fr.{year + 1 > BOXES_CHECKED_FOR ? ` Le formulaire ${year + 1} peut en changer : vérifie que l’intitulé de la case est le même.` : ''} L’appli ne connaît que ce que tu y as noté : emploi à domicile, garde d’enfants, pension… sont à ajouter toi-même.</p>
    </div>
  );
}
