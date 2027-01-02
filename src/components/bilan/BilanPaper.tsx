import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Bilan } from '@/bilan';
import type { BilanLines } from '@/useBilanInvest';
import type { NetWorthSnapshot } from '@/localSnapshots';
import type { YearRow } from '@/yearRows';
import { POSTS, postOf } from '@/netWorthPeriod';
import { dayFr } from '@/chartDates';
import { eur0, fr } from '@/format';
import LogoMark from '@/components/LogoMark';
import { BudgetBars, MonthBars, WorthCurve } from '@/components/bilan/PaperCharts';
import { SECTOR_PALETTE } from '@/components/portfolio/SectorRing';
import PaperRing, { grouped, Ring, sharesOf, sliceColor, type Slice } from '@/components/bilan/PaperRing';

const LONG = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
const pct = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fr(Math.abs(v), 1)}\u00a0%`;
const tone = (v: number) => (v > 0.005 ? 'text-gain' : v < -0.005 ? 'text-accent-red' : '');

function Block({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return <section className={`flex flex-col rounded-xl border border-line-strong px-4 py-3 ${className}`}><h2 className="mb-1.5 text-[13px] font-semibold">{title}</h2>{children}</section>;
}

function Figure({ label, value, sub, before, color = '' }: { label: string; value: string; sub: string; /** Same figure the month before. */ before?: string | null; color?: string }) {
  return (
    <div className="num rounded-xl bg-[#f4efe6] px-4 py-2.5">
      <div className="text-[11px] text-ink-muted">{label}</div>
      <div className={`font-display whitespace-nowrap text-[20px] font-semibold leading-tight ${color}`}>{value}</div>
      <div className="text-[10px] leading-snug text-ink-muted">{sub}{before && <><br />{before}</>}</div>
    </div>
  );
}

const Rows = ({ rows }: { rows: YearRow[] }) => (
  <ul className="num text-[11.5px]">{rows.map((r) => <li key={r.label} className="flex justify-between gap-3 border-t border-line py-[5px] first:border-0"><span>{r.label}</span><span className="whitespace-nowrap font-medium">{r.value}</span></li>)}</ul>
);

const Empty = ({ children }: { children: ReactNode }) => <p className="mt-2 text-[12px] text-ink-muted">{children}</p>;

/** One A4 sheet. What is too tall for it (many accounts, long names) is drawn a little smaller, never cut nor sent to another sheet. */
function Sheet({ children }: { children: ReactNode }) {
  const inside = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = inside.current, sheet = el?.parentElement;
    if (!el || !sheet) return;
    const room = sheet.clientHeight / el.offsetHeight;
    if (room < 1) el.style.setProperty('zoom', String(Math.floor(room * 1000) / 1000));
  }, []);
  return <div className="paper-sheet"><div ref={inside} className="flex flex-col gap-3 p-8">{children}</div></div>;
}

/** The sheets of « Télécharger en PDF », a dashboard of their own and not the screen on paper: one for a month, two for a year. Drawn only while printing, outside the page (`.paper` in index.css). */
export default function BilanPaper({ b, prev, prevName, title, year, last, days, invest, result, monthly, rows }: {
  b: Bilan; /** The month before, to compare. */ prev: Bilan | null; prevName: string; title: string; /** Null for a month. */ year: number | null; /** Last day recorded of the period. */ last?: NetWorthSnapshot;
  /** Days recorded, the curve takes those of the period. */ days: NetWorthSnapshot[];
  invest: BilanLines; result: { gain: number; pct: number | null } | null; /** The bilan of one month of the year. */ monthly: (m: number) => Bilan; rows?: { saving: YearRow[]; next: YearRow[] };
}) {
  const isYear = year !== null, of = isYear ? 'de l’année' : 'du mois';
  const posts = last ? POSTS.map(({ key, label }, i) => {
    const was = b.posts.find((p) => p.key === key);
    return { key, label, value: postOf(last, key), color: SECTOR_PALETTE[i], moved: was ? was.end - was.start : b.posts.length ? 0 : null };
  }).filter((p) => Math.abs(p.value) > 0.5).sort((x, y) => y.value - x.value) : [];
  const owned = posts.filter((p) => p.value > 0), shares = sharesOf(owned.map((p) => p.value));
  const spend: Slice[] = b.spend.map(([label, value]) => ({ label, value })), refunds = -b.spend.reduce((s, [, v]) => s + Math.min(0, v), 0);
  const use: Slice[] = [{ label: 'Dépenses', value: b.spent, color: '#c0703f' }, { label: 'Épargne', value: b.budgetSaved, color: '#24566f' }, { label: 'Reste libre', value: b.left, color: '#9aa86f' }].filter((x) => x.value > 0.5);
  const sorted = b.parts.filter((p) => Math.abs(p.value) > 0.5).sort((x, y) => Math.abs(y.value) - Math.abs(x.value));
  // Six lines at most: beyond, the smallest are put together.
  const causes = sorted.length > 6 ? [...sorted.slice(0, 5), { label: `Le reste (${sorted.length - 5} lignes)`, value: sorted.slice(5).reduce((s, p) => s + p.value, 0), typed: false }] : sorted;
  const most = Math.max(1, ...causes.map((p) => Math.abs(p.value)));
  const planned = b.statementMonths === 0 ? 'Prévues au budget : aucun relevé importé.' : b.statementMonths < b.budgetMonths ? `Relevés importés pour ${b.statementMonths} mois sur ${b.budgetMonths}, budget prévu pour les autres.` : 'D’après tes relevés importés.';
  const placed = (x: Bilan) => (x.markets === null ? null : x.markets + x.dividends), invested = placed(b);
  const before = (v: string | null) => (prev && v !== null ? `${prevName} : ${v}` : null);
  const up = invest.moves?.filter((m) => m.pct > 0).slice(0, 3) ?? [], down = invest.moves?.filter((m) => m.pct < 0).slice(-3) ?? [];
  const list = isYear ? Array.from({ length: b.budgetMonths }, (_, m) => ({ m, x: monthly(m) })) : [];
  const cell = 'border-t border-line py-[4px] text-right', minus = (v: number) => `${v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;

  return createPortal(
    <div className="paper">
      <Sheet>
        <div className="num flex items-stretch justify-between gap-8 rounded-2xl bg-[linear-gradient(135deg,rgb(var(--band-1)),rgb(var(--band-3)))] px-6 py-5 text-white">
          <div className="shrink-0">
            <div className="flex items-center gap-2 text-[12px] text-white/80"><LogoMark size={15} /> Noobitracker</div>
            <h1 className="font-display mt-1 text-[22px] font-semibold leading-tight">Bilan {isYear ? year : title.toLowerCase()}</h1>
            <div className="mt-3 text-[11.5px] text-white/80">Patrimoine net au {last ? dayFr(last.date) : dayFr(b.to)}</div>
            <div className="font-display whitespace-nowrap text-[38px] font-semibold leading-tight">{last ? eur0(b.endNet ?? last.total) : '—'}</div>
            {b.change !== null && <div className="text-[12.5px]">{signed(b.change)} {isYear ? 'sur l’année' : 'sur le mois'}{b.partialFrom ? `, depuis le ${dayFr(b.partialFrom)}` : ''}</div>}
          </div>
          <WorthCurve days={days} from={b.partialFrom ?? b.from} to={b.to} />
        </div>
        <div className="grid grid-cols-4 gap-3">
          <Figure label="Revenus" value={eur0(b.income)} sub={b.statementMonths === 0 ? 'prévus au budget' : b.statementMonths < b.budgetMonths ? 'relevés et budget' : 'sur la période'} before={before(prev && eur0(prev.income))} />
          <Figure label="Mis de côté" value={eur0(b.saved)} sub={b.savedLoans > 0.5 ? 'dont crédit remboursé' : 'versé, moins les retraits'} before={before(prev && eur0(prev.saved))} />
          <Figure label="Taux d’épargne" value={b.savingRate !== null ? `${fr(b.savingRate * 100, 1)}\u00a0%` : '—'} sub={b.savedFrom ? `depuis le ${dayFr(b.savedFrom)}` : 'de tes revenus'} before={before(prev?.savingRate != null ? `${fr(prev.savingRate * 100, 1)}\u00a0%` : null)} />
          <Figure label="Placements" value={invested !== null ? signed(invested) : '—'} sub="marchés et dividendes" color={tone(invested ?? 0)} before={before(prev && placed(prev) !== null ? signed(placed(prev)!) : null)} />
        </div>

        <Block title="Où est ton patrimoine">
          {owned.length > 0 ? <div className="num flex items-center gap-7">
            <Ring slices={owned} center={eur0(last!.total)} sub="patrimoine net" size={148} />
            <table className="w-full text-[12px]">
              <thead><tr className="text-[10.5px] text-ink-muted"><th /><th className="text-right font-normal">Montant</th><th className="text-right font-normal">Part</th><th className="text-right font-normal">Écart {of}</th></tr></thead>
              <tbody>{posts.map((p, i) => <tr key={p.key}><td className="border-t border-line"><i className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: p.value > 0 ? sliceColor(p, i) : 'transparent' }} />{p.label}</td><td className={cell}>{minus(p.value)}</td><td className={`${cell} font-medium`}>{shares[i] ?? ''}</td><td className={`${cell} ${tone(p.moved !== null && Math.abs(p.moved) > 0.5 ? p.moved : 0)}`}>{p.moved === null ? '—' : signed(p.moved)}</td></tr>)}</tbody>
            </table>
          </div> : <Empty>Pas encore d’historique pour cette période.</Empty>}
        </Block>

        <div className="grid grid-cols-[5fr_6fr] gap-3">
          <Block title={`Où est parti ton argent ${isYear ? 'cette année' : 'ce mois'}`}>
            <PaperRing slices={use} minus={b.left < -0.5 ? [{ label: 'Il manque', value: b.left }] : []} center={eur0(b.income)} sub="de revenus" />
          </Block>
          <Block title={b.statementMonths === 0 ? 'Tes dépenses prévues' : 'Tes dépenses'}>
            <PaperRing slices={grouped(spend, 7)} minus={refunds > 0.5 ? [{ label: 'Remboursé', value: refunds }] : []} center={eur0(b.spent)} sub={b.statementMonths === 0 ? 'prévus' : 'au total'} />
            <p className="mt-1.5 text-[10px] text-ink-muted">{planned}</p>
          </Block>
        </div>

        <div className={`grid gap-3 ${invest.any ? 'grid-cols-2' : ''}`}>
          <Block title={`D’où vient l’écart ${of}`}>
            {b.change === null ? <Empty>Pas encore assez d’historique pour comparer.</Empty> : <div className="num flex flex-1 flex-col text-[11.5px]">
              {causes.map((p) => <div key={p.label} className="py-[3px]"><div className="flex justify-between gap-3 leading-tight"><span>{p.label}</span><span className={`font-medium ${p.typed ? 'text-ink-muted' : tone(p.value)}`}>{signed(p.value)}</span></div>
                <div className="mt-1 h-1.5 rounded-full" style={{ width: `${Math.max(1.5, (Math.abs(p.value) / most) * 100)}%`, background: p.typed ? '#b8ad9c' : p.value >= 0 ? 'rgb(var(--gain))' : 'rgb(var(--accent-red))' }} /></div>)}
              <div className="mt-auto flex justify-between border-t border-line-strong pt-1.5 font-semibold"><span>Total</span><span>{signed(b.change)}</span></div>
            </div>}
          </Block>
          {invest.any && <Block title="Tes investissements">
            <div className="num grid grid-cols-4 gap-2">
              {[['Gagné', result ? signed(result.gain) : '—', tone(result?.gain ?? 0)], ['Performance', result && result.pct !== null ? pct(result.pct) : '—', tone(result?.pct ?? 0)], ['Plus-values', signed(invest.realized), tone(invest.realized)], ['Dividendes', eur0(b.dividends), '']].map(([l, v, c]) => <div key={l}><div className="text-[10.5px] text-ink-muted">{l}</div><div className={`whitespace-nowrap text-[14px] font-semibold ${c}`}>{v}</div></div>)}
            </div>
            {invest.moves === null && <Empty>Les cours n’étaient pas encore lus : télécharge à nouveau dans un instant pour voir chaque titre.</Empty>}
            <div className="num mt-2 text-[11.5px]">{[...up, ...down].map((m) => <div key={m.ticker} className="flex justify-between gap-3 border-t border-line py-[4px]"><span className="min-w-0 truncate">{m.name}{m.sold ? (m.held ? ' (en partie vendu)' : ' (vendu)') : ''}</span><span className={`font-medium ${tone(m.pct)}`}>{pct(m.pct)}</span></div>)}</div>
            {b.fees > 0.5 && <p className="num mt-1.5 text-[10px] text-ink-muted">Frais d’ordres : {eur0(b.fees)}</p>}
          </Block>}
        </div>
      </Sheet>

      {isYear && (
        <Sheet>
          <h1 className="font-display flex items-center gap-2 text-[17px] font-semibold"><LogoMark size={17} className="text-[rgb(var(--band-2))]" /> {year}, mois par mois</h1>
          {b.months?.some((m) => m.change !== null) && <Block title="Évolution de ton patrimoine"><MonthBars months={b.months} /></Block>}
          <Block title="Revenus et dépenses"><BudgetBars months={list.map(({ m, x }) => ({ m, income: x.income, spent: x.spent }))} /></Block>
          <Block title="Ton budget">
            <table className="num w-full text-[11.5px]">
              <thead><tr className="text-[10.5px] text-ink-muted"><th className="py-1 text-left font-normal">Mois</th><th className="text-right font-normal">Revenus</th><th className="text-right font-normal">Dépenses</th><th className="text-right font-normal">Épargne</th><th className="text-right font-normal">Reste</th></tr></thead>
              <tbody>
                {list.map(({ m, x }) => <tr key={m}><td className="border-t border-line">{LONG[m]}{x.statementMonths === 0 && <span className="text-ink-muted"> (prévu)</span>}</td><td className={cell}>{eur0(x.income)}</td><td className={cell}>{eur0(x.spent)}</td><td className={cell}>{eur0(x.budgetSaved)}</td><td className={`${cell} ${x.left < -0.5 ? 'text-accent-red' : ''}`}>{minus(x.left)}</td></tr>)}
                <tr className="font-semibold"><td className="border-t border-line-strong">Total</td>{[b.income, b.spent, b.budgetSaved, b.left].map((v, i) => <td key={i} className={`${cell} !border-line-strong`}>{minus(v)}</td>)}</tr>
              </tbody>
            </table>
          </Block>
          {rows && <div className={`grid gap-3 ${rows.saving.length && rows.next.length ? 'grid-cols-2' : ''}`}>{rows.saving.length > 0 && <Block title="Ton épargne"><Rows rows={rows.saving} /></Block>}{rows.next.length > 0 && <Block title={`Pour ${year + 1}`}><Rows rows={rows.next} /></Block>}</div>}
        </Sheet>
      )}
    </div>, document.body);
}
