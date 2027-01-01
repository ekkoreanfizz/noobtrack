import { useState } from 'react';
import type { SavingsAccount, SavingsDeposit } from '@/types';
import { eur, eur0, uid } from '@/format';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { interestCovered, interestOfYear, interestYearToNote, notedInterest } from '@/livretInterest';

const typed = (v: number) => v.toFixed(2).replace('.', ',');

/** January to March: last year's interest of each Livret A, LDDS and LEP, calculated, to compare with the bank and add in one click. Gone once noted. */
export default function InterestCard({ accounts, deposits, todayIso, onSave }: {
  accounts: SavingsAccount[]; deposits: SavingsDeposit[]; todayIso: string; onSave: (a: SavingsAccount, dep: SavingsDeposit) => void;
}) {
  const year = interestYearToNote(todayIso);
  if (!year) return null;
  const rows = accounts.filter((a) => interestCovered(a) && !notedInterest(a.id, deposits, year) && interestOfYear(a, deposits, year)?.amount !== 0);
  if (!rows.length) return null;
  return (
    <section aria-label={`Intérêts de ${year}`} className={`${DASH_FRAME} px-6 py-4`}>
      <h2 className="text-[15px] font-semibold text-ink">Tes intérêts de {year}</h2>
      <p className="mt-1 text-[13px] text-ink-muted">Ta banque les a versés au 31 décembre. Compare avec elle, corrige le montant si besoin, puis ajoute-les.</p>
      <div className="mt-2 divide-y divide-line-soft">
        {rows.map((a) => <Row key={a.id} a={a} deposits={deposits} year={year} onSave={onSave} />)}
      </div>
    </section>
  );
}

function Row({ a, deposits, year, onSave }: { a: SavingsAccount; deposits: SavingsDeposit[]; year: number; onSave: (a: SavingsAccount, dep: SavingsDeposit) => void }) {
  const [included, setIncluded] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const due = interestOfYear(a, deposits, year, included);
  const value = text ?? (due ? typed(due.amount) : '');
  const amount = Number(value.replace(/\s/g, '').replace(',', '.'));
  const ok = amount > 0;
  return (
    <div className="num flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
      <div className="min-w-[240px] flex-1">
        <div className="text-[14px] font-medium text-ink">{a.name}</div>
        <div className="text-[12.5px] text-ink-muted">{due
          ? <span title="Reconstitué avec ton solde et tes mouvements notés. Si ce solde de départ est faux, il manque un mouvement : ajoute-le dans « Mouvements ».">{eur0(due.start)} au 1ᵉʳ janvier {year}{due.paid > 0 && `, ${eur0(due.paid)} versés`}{due.withdrawn > 0 && `, ${eur0(due.withdrawn)} retirés`}</span>
          : 'Calcul impossible : il manque des mouvements. Écris le montant donné par ta banque.'}</div>
      </div>
      <label className="flex items-center gap-2 text-[13px] text-ink-muted"><input type="checkbox" checked={included} onChange={(e) => setIncluded(e.target.checked)} /> Déjà dans mon solde</label>
      <label className="flex w-[130px] items-center gap-1 rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-4 py-1.5 text-[13.5px] focus-within:border-brand">
        <input value={value} inputMode="decimal" placeholder="Montant" aria-label={`Intérêts de ${year}, ${a.name}`} onChange={(e) => setText(e.target.value.replace(/[^\d.,\s]/g, ''))}
          className="w-full min-w-0 bg-transparent text-right font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-faint" />
        <span className="text-ink-muted">€</span>
      </label>
      <button type="button" disabled={!ok} title={included ? `Le solde reste à ${eur(a.balance)}` : ok ? `Solde après : ${eur(a.balance + amount)}` : undefined}
        onClick={() => onSave(a, { id: uid(), date: `${year}-12-31`, accountId: a.id, amount: Math.round(amount * 100) / 100, interest: true, ...(included ? { inBalance: true } : {}) })}
        className="btn-primary w-[150px] justify-center rounded-full py-1.5 text-[13px] disabled:opacity-40">{included ? 'Noter seulement' : 'Ajouter au solde'}</button>
    </div>
  );
}
