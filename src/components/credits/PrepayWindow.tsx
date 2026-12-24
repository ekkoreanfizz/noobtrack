import { useState, type ReactNode } from 'react';
import type { AppState } from '@/types';
import type { LoanView } from '@/loans';
import { lengthText, prepayOf } from '@/prepay';
import { monthsText, reserveOf } from '@/reserve';
import { assumptions } from '@/retirement';
import { eur0, fr } from '@/format';
import { str, toNum } from '@/components/future/fields';

const pct = (v: number) => `${fr(v, 2).replace(/,?0+$/, '') || '0'}\u00a0%`;
/** Savings accounts whose interest is not taxed. */
const FREE = /livret a\b|ldds|lep\b|[ée]pargne populaire|livret jeune/i;

const Row = ({ label, hint, children, tone = 'text-ink' }: { label: string; hint?: string; children: ReactNode; tone?: string }) => (
  <div className="num flex items-center justify-between gap-4 border-b-[1.5px] border-line-soft py-2.5 last:border-0">
    <span className="text-[14px] text-ink">{label}{hint && <span className="block text-[12.5px] text-ink-muted">{hint}</span>}</span>
    <b className={`shrink-0 whitespace-nowrap text-[15px] font-semibold ${tone}`}>{children}</b>
  </div>
);
const box = 'rounded-2xl border-[1.5px] border-line bg-bg-card px-4 py-3.5';

/** « Rembourser en avance ou placer ? », for one loan: what the early repayment saves, and what the same money would do elsewhere. */
export default function PrepayWindow({ loan, state, month }: { loan: LoanView; state: AppState; month: number }) {
  const reserve = reserveOf(state, month);
  // Starts from what goes beyond the user's reserve, when there is some; else the amount is asked.
  const spare = reserve ? Math.floor(Math.min(reserve.beyond, loan.due) / 100) * 100 : 0;
  const [amount, setAmount] = useState(spare > 0 ? String(spare) : '');
  const [fee, setFee] = useState<string | null>(null);
  const asked = toNum(amount) ?? 0, p = prepayOf(loan, asked, fee === null ? undefined : toNum(fee) ?? 0);
  const best = [...state.savingsAccounts].filter((a) => a.balance > 0 && a.rate > 0).sort((a, b) => b.rate - a.rate)[0];
  const { rate } = assumptions(state);
  const saved = state.savingsAccounts.reduce((s, a) => s + a.balance, 0);
  const left = p && reserve ? (saved - p.amount - p.fee) / reserve.spend : null;
  const against = (r: number) => {
    const d = p!.placedMinusRepaid(r);
    return Math.abs(d) < 1 ? { text: 'pareil', tone: 'text-ink' } : d > 0 ? { text: `${eur0(d)} de plus`, tone: 'text-gain' } : { text: `${eur0(-d)} de moins`, tone: 'text-accent-red' };
  };
  const small = loan.property && loan.terms.loanInitialCapital > 0 && p && p.amount < loan.due && p.amount <= loan.terms.loanInitialCapital * 0.1;
  return (
    <div className="flex flex-col gap-3.5 text-[14px] text-ink">
      <label className="flex flex-wrap items-center gap-2.5">Tu as
        <span className="relative w-36"><input autoFocus inputMode="decimal" aria-label="Montant à rembourser ou à placer" value={amount} onChange={(e) => setAmount(e.target.value)} className="input-base num w-full pr-8 text-right" />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted">€</span></span>
        de côté. Tu rembourses en avance, ou tu les places ?</label>
      {!p ? <p className="text-ink-muted">Écris un montant pour comparer les deux.</p> : (
        <>
          {asked > loan.due && <p className="num text-[13px] text-ink-muted">Il te reste {eur0(loan.due)} à payer : le calcul s’arrête à ce montant.</p>}
          <div className="grid items-start gap-3.5 md:grid-cols-2">
            <section aria-label="Si tu rembourses" className={box}>
              <h3 className="text-[15px] font-semibold">Si tu rembourses</h3>
              <Row label="Intérêts que tu ne paieras pas" tone="text-gain">{eur0(p.interest)}</Row>
              {p.insurance > 0 && <Row label="Assurance en moins" hint="si elle s’arrête avec le crédit" tone="text-gain">{eur0(p.insurance)}</Row>}
              {p.amount >= loan.due ? <Row label="Crédit terminé" hint={`au lieu de ${lengthText(p.monthsLeft)}`}>tout de suite</Row>
                : <Row label="Crédit terminé plus tôt" hint="mensualité inchangée">{lengthText(p.monthsLess)}</Row>}
              <label className="flex items-center justify-between gap-4 py-2.5">
                <span>Frais<span className="block text-[12.5px] text-ink-muted">{fee !== null ? 'ton chiffre' : loan.property ? 'le maximum légal, à vérifier dans ton contrat' : p.fee ? 'le maximum légal pour un crédit à la consommation, à vérifier dans ton contrat' : 'aucun jusqu’à 10\u00a0000\u00a0€ remboursés en 12 mois, pour un crédit à la consommation'}</span></span>
                <span className="relative w-28 shrink-0"><input inputMode="decimal" aria-label="Frais" value={fee ?? str(Math.round(p.fee))} onChange={(e) => setFee(e.target.value)} className="input-base num w-full pr-7 text-right" />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted">€</span></span>
              </label>
              <p className="mt-1 text-[12.5px] text-ink-muted">C’est certain, et sans impôt.</p>
            </section>
            <section aria-label="Si tu places" className={box}>
              <h3 className="text-[15px] font-semibold">Si tu places</h3>
              {best && <Row label={`Sur ton ${best.name}, à ${pct(best.rate)}`} hint={FREE.test(best.name) ? 'si son taux ne change pas' : 'avant impôts, si son taux ne change pas'} tone={against(best.rate).tone}>{against(best.rate).text}</Row>}
              <Row label={`Sur tes placements, à ${pct(rate)}`} hint="avant impôts, et ce n’est pas garanti" tone={against(rate).tone}>{against(rate).text}</Row>
              <p className="mt-1.5 text-[12.5px] text-ink-muted">Comparé au remboursement, à la fin prévue du crédit, les mensualités économisées étant placées au même taux. Le {pct(rate)} se règle dans Avenir.</p>
            </section>
          </div>
          <div className="num rounded-2xl bg-bg-hover px-4 py-3">{p.breakEven === null ? <><b className="font-semibold">Rembourser ne te fait rien gagner.</b> Les intérêts économisés ne couvrent pas les frais.</>
            : <><b className="font-semibold">Le point d’équilibre{'\u00a0'}: {pct(p.breakEven)} par an.</b> Placer ne devient plus intéressant que si ton placement rapporte davantage, après impôts.</>}</div>
          {left !== null && (left < 0 ? <p className="num rounded-2xl bg-warn-bg px-4 py-3">C’est plus que ce que tu as sur tes livrets ({eur0(saved)}).</p>
            : <p className={`num px-4 ${left < reserve!.goal ? 'rounded-2xl bg-warn-bg py-3' : ''}`}>Garde ta réserve : si l’argent vient de tes livrets, il te resterait <b className="font-semibold">{monthsText(left)}</b> de dépenses de côté{left < reserve!.goal ? `, moins que ton but de ${reserve!.goal} mois` : ''}.</p>)}
          {small && <p className="num px-4 text-[13px] text-ink-muted">Ton contrat peut refuser un remboursement de {eur0(loan.terms.loanInitialCapital * 0.1)} ou moins (10{'\u00a0'}% du prêt), sauf si tu soldes le crédit.</p>}
        </>
      )}
    </div>
  );
}
