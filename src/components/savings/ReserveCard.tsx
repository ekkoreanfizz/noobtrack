import { useState } from 'react';
import type { AppState } from '@/types';
import type { TabId } from '@/components/Sidebar';
import { monthsText, type Reserve } from '@/reserve';
import { eur0 } from '@/format';
import { MONTHS } from '@/components/budget/BudgetHero';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';

const row = 'num flex justify-between gap-3 border-t-[1.5px] border-line-soft py-2 text-[14px]';

/** « Ta réserve de sécurité »: the months of expenses covered by the savings accounts, against the user's own goal. */
export default function ReserveCard({ reserve, set, go, wide }: { /** On the whole width: the bar on the left, the two amounts on the right. */ wide?: boolean; reserve: Reserve | null; set: (fn: (p: AppState) => AppState) => void; go: (t: TabId) => void }) {
  const [edit, setEdit] = useState(false);
  if (!reserve) {
    return (
      <DashCard label="Ta réserve de sécurité">
        <DashTitle title="Ta réserve de sécurité" />
        <p className="mt-3 text-sm text-ink-muted">Note tes dépenses dans le Budget : l’appli te dira combien de mois tes livrets peuvent couvrir en cas de coup dur.</p>
        <button type="button" onClick={() => go('budget')} className="mt-3 self-start text-[13px] font-medium text-brand hover:underline">Remplir mon Budget ›</button>
      </DashCard>
    );
  }
  const { total, months, goal, spend, beyond, fixed, courantes, from } = reserve;
  const names = from.map((ym) => MONTHS[Number(ym.slice(5)) - 1]);
  const detail = from.length
    ? `${names.length > 1 ? `moyenne de ${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}` : `dépensé en ${names[0]}`}, d’après tes relevés`
    : `prévu dans ton Budget : ${eur0(fixed)} fixes, ${eur0(courantes)} courantes`;
  const top = Math.max(goal * 2, months * 1.1);
  const at = (m: number) => `${Math.min(100, (m / top) * 100)}%`;
  return (
    <DashCard label="Ta réserve de sécurité">
      <DashTitle title="Ta réserve de sécurité" right={<button type="button" aria-expanded={edit} onClick={() => setEdit((v) => !v)} className="text-[13px] font-medium text-brand hover:underline">{edit ? 'Fermer' : 'Changer ma réserve'}</button>} />
      {edit && (
        <div role="group" aria-label="Nombre de mois de dépenses à garder de côté" className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="mr-1 text-ink-muted">Je veux pouvoir tenir</span>
          {[3, 4, 6, 9, 12].map((m) => (
            <button key={m} type="button" aria-pressed={goal === m} onClick={() => { set((p) => ({ ...p, reserveMonths: m })); setEdit(false); }}
              className={`num rounded-full border-[1.5px] px-3 py-1 ${goal === m ? 'border-brand bg-brand font-medium text-on-brand' : 'border-line-strong/60 bg-bg-card text-ink hover:bg-bg-hover'}`}>{m} mois</button>
          ))}
        </div>
      )}
      <div className={wide ? 'grid gap-x-12 lg:grid-cols-2 lg:items-center' : ''}>
      <div>
      <p className="mt-3 text-[13px] text-ink-muted">Sans aucun revenu, tes livrets paieraient tes dépenses pendant</p>
      <p className="font-display num mt-1 text-[26px] font-semibold leading-tight text-ink">{monthsText(months)}</p>
      <div className="relative mt-3 h-2.5 rounded-full bg-line-soft">
        <div className={`h-full rounded-full transition-[width] duration-500 ${beyond >= 0 ? 'bg-accent-teal' : 'bg-accent-amber'}`} style={{ width: at(months) }} />
        <i aria-hidden="true" className="absolute -bottom-1 -top-1 w-0.5 bg-ink" style={{ left: at(goal) }} />
      </div>
      <div className={`relative mt-2 h-4 ${wide ? '' : 'mb-2 '}text-[12.5px] text-ink-muted`}><span className="num absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `clamp(48px, ${at(goal)}, calc(100% - 48px))` }}>ta réserve : {goal} mois</span></div>
      <p className={`num mt-2 text-[14px] font-medium ${wide ? '' : 'mb-3 '}${beyond >= 0 ? 'text-gain' : 'text-accent-amber'}`}>{beyond >= 0 ? `Réserve atteinte, avec ${eur0(beyond)} de plus` : `Il manque ${eur0(-beyond)} pour atteindre ta réserve`}</p>
      </div>
      <div className={wide ? 'lg:[&>:first-child]:border-t-0' : ''}>
      <div className={row}><span className="text-ink">Sur tes livrets</span><b className="shrink-0 font-medium text-ink">{eur0(total)}</b></div>
      <div className={row} title={from.length ? `L’appli prend le plus élevé des deux : tes vraies dépenses, ou ton budget prévu (${eur0(fixed + courantes)})` : 'Crédits compris, sans l’épargne'}><span className="text-ink">Tes dépenses d’un mois<span className="block text-[12.5px] text-ink-muted">{detail}</span></span><b className="shrink-0 font-medium text-ink">{eur0(spend)}</b></div>
      <div className={row}><span className="text-ink">Ta réserve<span className="block text-[12.5px] text-ink-muted">{goal} mois × {eur0(spend)}</span></span><b className="shrink-0 font-medium text-ink">{eur0(goal * spend)}</b></div>
      </div>
      </div>
    </DashCard>
  );
}
