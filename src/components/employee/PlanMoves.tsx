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
  return (
    <InPlace label={`Mouvements et années · ${plan.name}`} onClose={onClose}>
        <div className="grid items-start gap-x-8 gap-y-5 lg:grid-cols-2">
          <section aria-label="Mouvements">
            <h3 className="border-b-[1.5px] border-line pb-2 text-[15px] font-semibold text-ink">{plan.name} · mouvements</h3>
            {mine.length === 0 ? <p className="mt-3 text-sm text-ink-faint">Aucun mouvement noté sur ce plan.</p> : <GlideBox order={mine.map((m) => m.id).join()}>{mine.map((m) => {
              const releve = m.kind === 'releve';
              const pos = m.amount >= 0;
              return (
                <div key={m.id} data-glide={m.id} className="num grid grid-cols-[30px_minmax(0,1fr)_auto_28px] items-center gap-3 border-b border-line-soft py-2.5 text-sm">
                  <span aria-hidden="true" className={`grid h-[30px] w-[30px] place-items-center rounded-lg ${releve ? 'bg-bg-hover text-ink-muted' : pos ? 'bg-gain/10 text-gain' : 'bg-accent-red/10 text-accent-red'}`}>
                    {releve ? <FileText size={15} /> : pos ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}</span>
                  <div className="min-w-0"><div className="font-semibold text-ink">{MOVE_LABELS[m.kind]}</div><div className="text-[12.5px] text-ink-muted">{longDate(m.date)}</div></div>
                  <span className={`text-right font-semibold ${releve ? 'text-ink' : pos ? 'text-gain' : 'text-accent-red'}`}>{releve ? eur(m.amount) : `${pos ? '+' : '−'}${eur(Math.abs(m.amount))}`}</span>
                  <RowMenu label="Plus d’actions sur ce mouvement" items={[{ label: 'Supprimer le mouvement', danger: true, onClick: () => onDelete(m) }]} />
                </div>
              );
            })}</GlideBox>}
          </section>
          {years.length > 0 && (
            <section aria-label="Par année">
              <h3 className="border-b-[1.5px] border-line pb-2 text-[15px] font-semibold text-ink">Par année</h3>
              <div className="num grid grid-cols-[70px_1fr_1fr_1fr] gap-x-3 border-b border-line-soft py-2 text-[12.5px] text-ink-muted"><span>Année</span><span className="text-right">Tes versements</span><span className="text-right">De ton entreprise</span><span className="text-right">Retraits</span></div>
              {years.map((y) => (
                <div key={y} className="num grid grid-cols-[70px_1fr_1fr_1fr] gap-x-3 border-b border-line-soft py-2 text-sm text-ink">
                  <span className="font-semibold">{y}</span>
                  <span className="text-right">{eur0(sumOf(y, (m) => m.kind === 'versement'))}</span>
                  <span className="text-right text-gain">{eur0(sumOf(y, (m) => COMPANY.includes(m.kind)))}</span>
                  <span className="text-right">{eur0(-sumOf(y, (m) => m.kind === 'retrait'))}</span>
                </div>
              ))}
            </section>
          )}
          <p className="text-xs text-ink-muted lg:col-span-2">Les montants viennent de tes relevés : l’appli ne se connecte pas à ton gestionnaire. Mets à jour le solde quand tu reçois un relevé.</p>
        </div>
    </InPlace>
  );
}
