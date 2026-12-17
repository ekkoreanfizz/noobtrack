import { Building2, Home, Trees } from 'lucide-react';
import type { RealEstateAsset } from '@/types';
import { eur, eur0, fr } from '@/format';
import { RowMenu } from '@/components/ui';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { currentRemaining, hasLoan, loanEnd, loanSchedule, loanStartOf, paymentOf } from '@/realEstate';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const monthYear = (ym?: string | null) => {
  if (!ym) return '';
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};
const dateFr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
const years = (months: number) => (months % 12 === 0 ? `${months / 12} ans` : `${fr(months / 12, 1)} ans`);
const card = DASH_FRAME;
const tile = 'min-w-0 rounded-xl border-[1.5px] border-line bg-bg-hover/60 px-3 py-2.5 sm:px-4 sm:py-3';

/** Card of one property on the Immobilier page: its figures, the loan's progress, each month's cost and the loan in short. */
export default function AssetCard({ a, today, onEdit, onDelete, onSchedule }: {
  a: RealEstateAsset; today: Date; onEdit: (fixCredit: boolean) => void; onDelete: () => void; onSchedule: () => void;
}) {
  const firstOfMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
  const now = firstOfMonth.slice(0, 7);
        const rc = currentRemaining(a, today);
        const net = a.estimatedValue - rc;
        const loan = hasLoan(a);
        const pay = paymentOf(a);
        const rental = a.kind === 'Investissement locatif';
        const monthly = (loan ? pay + (a.loanMonthlyInsurance || 0) : 0) + (a.monthlyCharges || 0);
        const gain = a.purchasePrice > 0 ? a.estimatedValue - a.purchasePrice : null;
        const end = loanEnd(a);
        const start = loanStartOf(a);
        const rows = loanSchedule(a);
        const paid = rows ? rows.filter((r) => r.month <= now) : [];
        const Icon = a.kind === 'Terrain' ? Trees : a.kind === 'Local commercial' || a.kind === 'Investissement locatif' ? Building2 : Home;
        const repaid = a.loanInitialCapital > 0 ? Math.max(0, Math.min(1, (a.loanInitialCapital - rc) / a.loanInitialCapital)) : null;
        const stats = [
          { label: 'Valeur estimée', value: eur0(a.estimatedValue), sub: a.valueDate ? `mise à jour le ${dateFr(a.valueDate)}` : 'à mettre à jour de temps en temps' },
          ...(loan ? [{ label: 'Capital restant dû', value: eur0(rc), sub: a.creditCheckpoint ? `d’après ton tableau au ${dateFr(a.creditCheckpoint.date)}, puis calculé` : `calculé au 1ᵉʳ ${monthYear(firstOfMonth.slice(0, 7))}` }] : []),
          ...(loan ? [{ label: 'Part nette', value: eur0(net), sub: a.estimatedValue > 0 ? `${fr((net / a.estimatedValue) * 100, 1)} % du bien` : '' }] : []),
          ...(gain !== null ? [{ label: 'Plus-value latente', value: `${gain >= 0 ? '+' : '−'}${eur0(Math.abs(gain))}`, sub: 'vs prix d’achat, hors frais de notaire', tone: gain >= 0 ? 'text-gain' : 'text-accent-red' }] : []),
        ];
        return (
          <section className={`${card} px-5 py-5 sm:px-6`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden="true" className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-lg bg-[#f3e6da] text-brand"><Icon size={17} /></span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-lg font-semibold text-ink">{a.name}</h2>
                    <span className="rounded-full bg-bg-hover px-2.5 py-0.5 text-xs font-semibold text-brand">{a.kind}</span>
                  </div>
                  {(a.purchaseDate || a.purchasePrice > 0) && (
                    <div className="num text-[13px] text-ink-muted">{[a.purchaseDate && `Acheté en ${monthYear(a.purchaseDate.slice(0, 7))}`, a.purchasePrice > 0 && eur0(a.purchasePrice)].filter(Boolean).join(' · ')}</div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button onClick={() => onEdit(false)} className="rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-4 py-1.5 text-[13px] font-semibold text-ink hover:bg-bg-hover">Modifier</button>
                <RowMenu label={`Plus d’actions pour ${a.name}`} items={[
                  ...(loan ? [{ label: 'Corriger le capital restant dû', onClick: () => onEdit(true) }] : []),
                  { label: 'Supprimer le bien', danger: true, onClick: onDelete },
                ]} />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
              {stats.map((s) => (
                <div key={s.label} className={tile}>
                  <div className="text-[12.5px] text-ink-muted">{s.label}</div>
                  <div className={`font-display num mt-0.5 text-[18px] sm:text-[21px] font-semibold ${'tone' in s && s.tone ? s.tone : 'text-ink'}`}>{s.value}</div>
                  <div className="num mt-0.5 text-[12px] text-ink-muted">{s.sub}</div>
                </div>
              ))}
            </div>

            {loan && repaid !== null && (
              <div className="mt-5">
                <div className="num flex flex-wrap justify-between gap-2 text-[13px]">
                  <span className="font-semibold text-ink">Crédit : {fr(repaid * 100, 1)} % remboursé</span>
                  <span className="text-ink-muted">{eur0(a.loanInitialCapital - rc)} sur {eur0(a.loanInitialCapital)}</span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-line-soft"><div className="h-full rounded-full bg-accent-teal" style={{ width: `${repaid * 100}%` }} /></div>
                <div className="num mt-1.5 flex justify-between gap-2 text-xs text-ink-muted">
                  <span>{monthYear(start)}</span>
                  <span>{eur0(a.loanInitialCapital)} · {String(+a.loanRate.toFixed(2)).replace('.', ',')} %{a.loanDurationMonths ? ` · ${years(a.loanDurationMonths)}` : ''}</span>
                  <span>{monthYear(end)}</span>
                </div>
              </div>
            )}

            {(monthly > 0 || rental || rows) && (
              <div className="num mt-5 grid gap-x-8 gap-y-4 border-t-[1.5px] border-line pt-4 text-[13.5px] md:grid-cols-2">
                {(monthly > 0 || rental) && (
                  <div>
                    <h3 className="mb-1 text-sm font-semibold text-ink">Chaque mois</h3>
                    {rental && a.monthlyRent > 0 && <Line label="Loyer perçu" value={`+${eur(a.monthlyRent)}`} />}
                    {loan && <Line label="Mensualité du crédit" value={eur(pay)} />}
                    {loan && a.loanMonthlyInsurance > 0 && <Line label="Assurance emprunteur" value={eur(a.loanMonthlyInsurance)} />}
                    {a.monthlyCharges > 0 && <Line label="Charges (copro, taxe foncière lissée…)" value={eur(a.monthlyCharges)} />}
                    {rental
                      ? <Line strong label="Cash-flow mensuel" value={`${a.monthlyRent - monthly >= 0 ? '+' : '−'}${eur(Math.abs(a.monthlyRent - monthly))}`} tone={a.monthlyRent - monthly >= 0 ? 'text-gain' : 'text-accent-red'} />
                      : <Line strong label="Coût mensuel" value={eur(monthly)} />}
                  </div>
                )}
                {rows && (
                  <div>
                    <div className="mb-1 flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-ink">Le crédit</h3>
                      <button onClick={onSchedule} className="text-[13px] font-semibold text-brand hover:underline">Échéancier ›</button>
                    </div>
                    <Line label="Mensualités payées" value={`${paid.length} / ${rows.length}`} />
                    <Line label="Intérêts déjà payés" value={eur0(paid.reduce((s, r) => s + r.interest, 0))} />
                    <Line label="Intérêts qui restent à payer" value={eur0(rows.filter((r) => r.month > now).reduce((s, r) => s + r.interest, 0))} />
                    <Line strong label="Dernière échéance" value={monthYear(end)} />
                  </div>
                )}
              </div>
            )}
            {loan && (
              <p className="mt-3 text-[12.5px] text-ink-muted">
                Le capital restant dû est recalculé chaque mois (tu peux le corriger avec ton tableau d’amortissement, menu ⋯). La mensualité et l’assurance sont reprises dans le Budget{rental && a.monthlyRent > 0 ? ', le loyer aussi' : ''}.
              </p>
            )}
            {!loan && rental && a.monthlyRent > 0 && <p className="mt-2.5 text-[12.5px] text-ink-muted">Le loyer est repris dans les revenus du Budget.</p>}
          </section>
        );
}

function Line({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: string }) {
  return (
    <div className={`flex justify-between gap-3 py-1 ${strong ? 'font-semibold' : ''}`}>
      <span className={strong ? 'text-ink' : 'text-ink-muted'}>{label}</span><span className={tone ?? 'text-ink'}>{value}</span>
    </div>
  );
}

