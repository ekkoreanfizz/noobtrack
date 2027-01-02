import GlideBox from '@/components/GlideBox';
import { ArrowDownLeft, ArrowUpRight, FileText } from 'lucide-react';
import type { EmployeeMove, EmployeePlan } from '@/types';
import { eur, eur0 } from '@/format';
import InPlace from '@/components/InPlace';
import { RowMenu } from '@/components/ui';
import { MOVE_LABELS } from '@/employee';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const longDate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d === 1 ? '1ᵉʳ' : d} ${MONTHS[m - 1]} ${y}`; };
const COMPANY = ['abondement', 'interessement', 'participation'];

/** « Mouvements et années » of one employee plan: its moves (newest first) and, per year, what you put in and what the company put in. */
export default function PlanMoves({ plan, moves, onDelete, onClose }: {
  plan: EmployeePlan; moves: EmployeeMove[]; onDelete: (m: EmployeeMove) => void; onClose: () => void;
}) {
  const mine = moves.map((m, i) => ({ m, i })).filter(({ m }) => m.planId === plan.id).sort((a, b) => b.m.date.localeCompare(a.m.date) || b.i - a.i).map(({ m }) => m);
  const years = [...new Set(mine.map((m) => m.date.slice(0, 4)))].sort().reverse();
  const sumOf = (y: string, test: (m: EmployeeMove) => boolean) => mine.filter((m) => m.date.startsWith(y) && test(m)).reduce((s, m) => s + m.amount, 0);
  const fees = mine.some((m) => m.kind === 'frais'), cols = fees ? 'grid-cols-[56px_1fr_1fr_1fr_1fr]' : 'grid-cols-[70px_1fr_1fr_1fr]';
  return (
    <InPlace label={`Mouvements et années · ${plan.name}`} onClose={onClose}>
        <div className="grid items-start gap-x-8 gap-y-6 lg:grid-cols-2">
          <section aria-label="Mouvements">
            <h3 className="pb-1 text-[15px] font-semibold text-ink">Mouvements {plan.name}</h3>
            {mine.length === 0 ? <p className="mt-3 text-sm text-ink-faint">Aucun mouvement noté sur ce plan.</p> : <GlideBox order={mine.map((m) => m.id).join()}>{mine.map((m) => {
              const releve = m.kind === 'releve';
              const pos = m.amount >= 0;
              return (
                <div key={m.id} data-glide={m.id} className="num grid grid-cols-[18px_minmax(0,1fr)_auto_28px] items-center gap-3 border-b border-line-soft py-2 text-sm">
                  <span aria-hidden="true" className={`grid place-items-center ${releve ? 'text-ink-muted' : pos ? 'text-gain' : 'text-accent-red'}`}>
                    {releve ? <FileText size={18} /> : pos ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}</span>
                  <div className="min-w-0"><div className="font-medium text-ink">{MOVE_LABELS[m.kind]}</div><div className="text-[12.5px] text-ink-muted">{longDate(m.date)}</div></div>
                  <span className={`text-right font-medium ${releve ? 'text-ink' : pos ? 'text-gain' : 'text-accent-red'}`}>{releve ? eur(m.amount) : `${pos ? '+' : '−'}${eur(Math.abs(m.amount))}`}</span>
                  <RowMenu label="Plus d’actions sur ce mouvement" items={[{ label: 'Supprimer le mouvement', danger: true, onClick: () => onDelete(m) }]} />
                </div>
              );
            })}</GlideBox>}
          </section>
          {years.length > 0 && (
            <section aria-label="Par année">
              <h3 className="pb-1 text-[15px] font-semibold text-ink">Par année</h3>
              <div className={`num grid ${cols} gap-x-3 border-b border-line-soft py-2 text-[12.5px] text-ink-muted`}><span>Année</span><span className="text-right">Tes versements</span><span className="text-right">De ton entreprise</span><span className="text-right">Retraits</span>{fees && <span className="text-right">Frais</span>}</div>
              {years.map((y) => (
                <div key={y} className={`num grid ${cols} gap-x-3 border-b border-line-soft py-2 text-sm text-ink`}>
                  <span className="font-medium">{y}</span>
                  <span className="text-right">{eur0(sumOf(y, (m) => m.kind === 'versement'))}</span>
                  <span className="text-right text-gain">{eur0(sumOf(y, (m) => COMPANY.includes(m.kind)))}</span>
                  <span className="text-right">{eur0(-sumOf(y, (m) => m.kind === 'retrait'))}</span>
                  {fees && <span className="text-right">{eur0(-sumOf(y, (m) => m.kind === 'frais'))}</span>}
                </div>
              ))}
            </section>
          )}
          <p className="text-xs text-ink-muted lg:col-span-2">Les montants viennent de tes relevés : l’appli ne se connecte pas à ton gestionnaire. Mets à jour le solde quand tu reçois un relevé.</p>
        </div>
    </InPlace>
  );
}
