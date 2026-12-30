import type { ReactNode } from 'react';
import { ArrowRight, CalendarDays, PiggyBank, RefreshCw } from 'lucide-react';
import { toCome, type LoanView } from '@/loans';
import { borrowedOf } from '@/realEstate';
import { eur0, fr, plural } from '@/format';
import { monthYear } from '@/components/credits/CreditsHero';

const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
/** Months counted from year 0. */
const nb = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));
/** Right of the band when there is one loan: how far it is, and where the payment goes. */
export function AloneBand({ loan: l, today }: { loan: LoanView; today: Date }) {
  const soon = toCome(l, today), total = borrowedOf(l.terms), left = l.end ? nb(l.end) - nb(ym(today)) : 0;
  const parts = soon ? [
    { name: 'Capital remboursé', value: soon.next.principal, color: '#c4cf8f' },
    { name: 'Intérêts', value: soon.next.interest, color: '#f0c674' },
    { name: 'Assurance', value: l.insurance, color: '#e3b5d3' },
  ].filter((p) => p.value > 0) : [];
  const sum = parts.reduce((s, p) => s + p.value, 0);
  const soft = 'text-[13px] text-[#e9dccd]';
  const free = l.end && left > 0 && <span>Libre en <b className="font-medium text-white">{monthYear(l.end)}</b>, dans {[left >= 12 && plural(Math.floor(left / 12), 'an'), left % 12 > 0 && `${left % 12} mois`].filter(Boolean).join(' et ')}</span>;
  return (
    <div className="num flex min-w-0 flex-col justify-between gap-6">
      {l.repaid !== null && <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2"><span className={soft}>Déjà remboursé</span><span className={soft}><b className="text-[15px] font-medium text-white">{eur0(total - l.due)}</b> sur {eur0(total)}</span></div>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-[#c4cf8f]" style={{ width: `${l.repaid * 100}%` }} /></div>
        <div className={`mt-2 flex flex-wrap justify-between gap-2 ${soft}`}><span>{fr(l.repaid * 100, 1)}&nbsp;%</span>{free}</div>
      </div>}
      {l.repaid === null && free && <div className={soft}>{free}</div>}
      {parts.length > 0 && <div>
        <div className={soft}>Où part ta prochaine mensualité</div>
        <div className="mt-2 flex h-9 gap-0.5 overflow-hidden rounded-lg">{parts.map((p) => <i key={p.name} style={{ width: `${(p.value / sum) * 100}%`, background: p.color }} />)}</div>
        <ul className="mt-2 flex flex-wrap gap-x-8 gap-y-1">{parts.map((p) => <li key={p.name} className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} /><span className={soft}>{p.name}</span><b className="text-[15px] font-medium">{eur0(p.value)}</b></li>)}</ul>
      </div>}
    </div>
  );
}

const ICONS: Record<string, ReactNode> = { schedule: <CalendarDays size={20} />, prepay: <PiggyBank size={20} />, change: <RefreshCw size={20} /> };
/** What can be done with the loan, as buttons that say what they answer. */
export function LoanTools({ tools }: { tools: { id: string; title: string; text: string; run: () => void }[] }) {
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-3">
      {tools.map((t) => (
        <button key={t.id} type="button" onClick={t.run} className="press group flex items-center gap-4 rounded-xl border-[1.5px] border-line bg-bg-base px-5 py-4 text-left hover:border-brand">
          <span aria-hidden="true" className="text-brand">{ICONS[t.id]}</span>
          <span className="min-w-0 flex-1"><b className="block text-[15px] font-medium text-ink">{t.title}</b><span className="block text-[13px] text-ink-muted">{t.text}</span></span>
          <ArrowRight size={16} className="shrink-0 text-ink-faint group-hover:text-ink" />
        </button>
      ))}
    </div>
  );
}
