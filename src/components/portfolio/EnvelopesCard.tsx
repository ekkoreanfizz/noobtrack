import { ChevronRight } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import type { BrokerEnvelope, Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';
import { mixKind } from '@/exposureLines';
import { sessionWord } from '@/brief';
import { dayGain, noQuoteText, noQuoteToday } from '@/dayGain';
import type { DayQuote } from '@/recap';
import { eur0, fr, wholePercents } from '@/format';

/** ETF, shares, cash on the light cards (the band uses lighter shades of the same). */
export const SUPPORT_COLORS = { etf: '#24566f', stock: '#76804c', scpi: '#a8603c', cash: '#d9ccb8' };
const KINDS = [{ key: 'stock', label: 'Actions', ink: '#fff' }, { key: 'etf', label: 'ETF', ink: '#fff' }, { key: 'scpi', label: 'SCPI', ink: '#fff' }, { key: 'cash', label: 'Liquidités', ink: '#4a3b2c' }] as const;
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur0(Math.abs(v))}`;
const chipBox = (v: number) => `num inline-block whitespace-nowrap rounded-full px-2 py-px text-[12.5px] font-medium ${v >= 0 ? 'bg-gain/10 text-gain' : 'bg-accent-red/10 text-accent-red'}`;
/** « +630 € (+8,7 %) » */
const gainText = (v: number, pct: number | null) => `${signed(v)}${pct === null ? '' : ` (${pct >= 0 ? '+' : '−'}${fr(Math.abs(pct), 1)}\u00a0%)`}`;
const short = (name: string) => name.replace(/[^A-Za-zÀ-ÿ0-9]/g, '').slice(0, 3).toUpperCase() || '?';

/** A change beside the amount, centred under its name. */
const Change = ({ label, title, children }: { label: string; title: string; children: ReactNode }) => (
  <span title={title} className="account-gain flex flex-col items-center gap-0.5 text-center"><span className="whitespace-nowrap text-[11.5px] leading-4 text-ink-muted">{label}</span>{children}</span>
);

/**
 * « Tes comptes » (all accounts): one framed row per account, with one bar (shares, ETF, SCPI, cash), its value, the day's change and the gain since the purchases.
 * No total row: the band above already gives it. A click on the row opens the account and its lines.
 */
export default function EnvelopesCard({ envs, positionsOf, holdingOf, cashEur, daily, onOpen, onRename, onAdd, children }: {
  envs: BrokerEnvelope[]; positionsOf: (id: string) => ComputedPosition[]; holdingOf: (p: ComputedPosition) => Holding | undefined;
  cashEur: (e: BrokerEnvelope) => number;
  /** The day's change of each line (null while the prices are read). */
  daily: Map<string, DayQuote> | null;
  onOpen: (id: string) => void; onRename: (id: string, name: string) => void; onAdd: () => void;
  /** Under the rows: the closed accounts. */
  children?: ReactNode;
}) {
  // On the name: one click opens the account, two rename it. The row opens a blink later there, to tell them apart.
  const [draft, setDraft] = useState<{ id: string; name: string } | null>(null), wait = useRef(0);
  const save = () => { if (draft?.name.trim()) onRename(draft.id, draft.name.trim()); setDraft(null); };
  const rows = envs.map((e) => {
    const ps = positionsOf(e.id).filter((p) => p.qty > 0);
    const mix = { etf: 0, stock: 0, scpi: 0, cash: cashEur(e) };
    for (const p of ps) mix[mixKind(holdingOf(p))] += p.value;
    const pnl = ps.reduce((s, p) => s + p.pnl, 0);
    const cost = ps.reduce((s, p) => s + p.cost, 0);
    return { e, ps, mix, pnl, cost, total: mix.etf + mix.stock + mix.scpi + mix.cash };
  }).sort((a, b) => b.total - a.total);
  // The names are written in the bars where they fit: the colours are explained once, beside the title, for the narrow pieces.
  const word = sessionWord(daily);
  const kinds = KINDS.filter(({ key }) => rows.some((r) => r.mix[key] > 0.5));
  return (
    <DashCard label="Tes comptes">
      <DashTitle title="Tes comptes" right={
        <span className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
          {kinds.map((k) => <span key={k.key} className="hidden items-center gap-2 text-[12.5px] text-ink-muted sm:flex"><i className="h-2.5 w-2.5 rounded-full" style={{ background: SUPPORT_COLORS[k.key] }} />{k.label}</span>)}
          <button onClick={onAdd} className="btn-primary rounded-full py-1.5 text-[13px]">+ Ajouter un compte</button>
        </span>} />
      <div className="mt-3 flex flex-1 flex-col gap-2">
        {rows.map(({ e, ps, mix, pnl, cost, total }) => {
          const parts = KINDS.filter((k) => mix[k.key] > 0.5);
          const pcts = wholePercents(parts.map((k) => mix[k.key])), day = dayGain(ps, daily);
          const editing = draft?.id === e.id, Row = editing ? 'div' : 'button';
          return (
            <Row key={e.id} {...(editing ? {} : { onClick: () => onOpen(e.id), title: `Ouvrir ${e.name} et ses lignes` })}
              className="account-row max-h-[130px] w-full flex-1 rounded-xl border-[1.5px] border-line bg-bg-base/40 px-4 py-3 text-left hover:border-line-strong hover:bg-bg-hover/50">
              <span className="flex min-w-0 items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-[12px] font-medium text-on-brand">{short(e.kind === 'CTO' ? 'CTO' : e.name)}</span>
                <span className="min-w-0">
                  {editing ? <input autoFocus aria-label="Nom du compte" value={draft.name} onFocus={(ev) => ev.target.select()} onChange={(ev) => setDraft({ id: e.id, name: ev.target.value })} onBlur={save}
                    onKeyDown={(ev) => { if (ev.key === 'Enter') save(); if (ev.key === 'Escape') setDraft(null); }} className="input-base w-full py-1 text-[15px]" />
                    : <span title="Clique pour ouvrir, double-clique pour renommer" className="block truncate text-[15px] font-medium leading-5 text-ink"
                      onClick={(ev) => { ev.stopPropagation(); window.clearTimeout(wait.current); if (ev.detail < 2) wait.current = window.setTimeout(() => onOpen(e.id), 250); }}
                      onDoubleClick={(ev) => { ev.stopPropagation(); window.clearTimeout(wait.current); setDraft({ id: e.id, name: e.name }); }}>{e.name}</span>}
                  {e.currency === 'USD' && <span className="block text-[12.5px] text-ink-muted">en dollars</span>}
                </span>
              </span>
              <span className="account-bar num flex h-[18px] gap-0.5 overflow-hidden rounded-full text-[11.5px] font-medium leading-[18px]">
                {parts.map((k, n) => (
                  <span key={k.key} title={`${k.label} : ${eur0(mix[k.key])} (${pcts[n]}\u00a0%)`} className="bar-piece" style={{ flex: `${mix[k.key]} 1 0`, background: SUPPORT_COLORS[k.key], color: k.ink }}>
                    <span className="bar-pct"><span className="bar-name">{k.label} </span>{pcts[n]}{'\u00a0'}%</span>
                  </span>
                ))}
              </span>
              <span className="flex flex-wrap items-center justify-end gap-x-6">
                <span className="account-total font-display num text-right text-[17px] font-semibold leading-6 text-ink">{eur0(total)}</span>
                {ps.length > 0 && <Change label={word} title={`Variation depuis la clôture de la veille, sur les lignes qui ont un cours du jour.${noQuoteText(noQuoteToday(ps, daily))}`}>
                  {day ? <span className={chipBox(day.eur)}>{gainText(day.eur, day.pct)}</span> : <span className="text-[12.5px] text-ink-muted">{daily ? 'pas de cours du jour' : 'cours pas encore lus'}</span>}
                </Change>}
                {ps.length > 0 && <Change label="Global" title="Plus-value en cours : ce que valent tes lignes, moins ce que tu les as payées"><span className={chipBox(pnl)}>{gainText(pnl, cost > 0 ? (pnl / cost) * 100 : null)}</span></Change>}
              </span>
              <ChevronRight className="h-5 w-5 text-brand" aria-hidden />
            </Row>
          );
        })}
      </div>
      {children}
    </DashCard>
  );
}
