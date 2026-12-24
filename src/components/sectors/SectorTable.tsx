import { Fragment, useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { dayMonth } from '@/chartDates';
import { fr } from '@/format';
import { FAMILY_HINT, SECTORS } from '@/sectorFunds';
import { gapLine, MOVE_LABEL, MOVES, SECTOR_PERIODS, VERDICT_LABEL, type PeriodDef, type SectorLine, type SectorPeriod, type SectorView } from '@/sectorMoves';
import type { ValueReading } from '@/useSectors';
import type { SubLine } from '@/useSubSectors';
import { signed } from '@/components/sectors/RotationMap';
import { VERDICT_HINT } from '@/components/sectors/SectorSheet';

/** The gap with the market over both periods: the one before in pale, the current one in dark. */
function Spark({ line, view, days }: { line: Pick<SectorLine, 'pts'>; view: SectorView; days: number }) {
  const { values, split } = useMemo(() => gapLine(line.pts, view.market, days), [line, view, days]);
  if (values.length < 3) return null;
  const lo = Math.min(...values), hi = Math.max(...values);
  const X = (i: number) => 3 + (i / (values.length - 1)) * 91, Y = (v: number) => 4 + ((hi - v) / (hi - lo || 1)) * 18;
  const part = (a: number, b: number) => values.slice(a, b).map((v, i) => `${X(i + a).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  return (
    <svg width="100" height="26" aria-hidden="true" className="block">
      <polyline points={part(0, split + 1)} fill="none" strokeWidth="1.8" className="stroke-line-strong" />
      <polyline points={part(split, values.length)} fill="none" strokeWidth="2.4" className="stroke-brand" />
      <circle cx={X(values.length - 1)} cy={Y(values[values.length - 1])} r="3" className="fill-brand" />
    </svg>
  );
}

const tone = (v: number) => (v >= 0 ? 'text-gain' : 'text-accent-red');

/** Every sector on every period, sorted by movement; the page's period is highlighted. */
export default function SectorTable({ view, period, picked, shares, values, subs, onPick, onPeriod }: {
  subs: SubLine[] | null; view: SectorView; period: PeriodDef; picked: string; shares: Map<string, number>; values: ValueReading | null | undefined; onPick: (n: string) => void; onPeriod: (p: SectorPeriod) => void;
}) {
  const [open, setOpen] = useState<string[]>([]);
  const all = open.length === view.lines.length;
  const toggle = (n: string) => setOpen((o) => (o.includes(n) ? o.filter((x) => x !== n) : [...o, n]));
  const g = (l: SectorLine) => l.gaps[period.id];
  const rank = (l: SectorLine) => { const x = g(l); return x ? MOVES.indexOf(x.move) : MOVES.length; };
  const lines = [...view.lines].sort((a, b) => rank(a) - rank(b) || (g(b)?.gap ?? 0) - (g(a)?.gap ?? 0));
  const th = 'whitespace-nowrap pb-1.5 pt-2 text-xs font-normal text-ink-muted', on = 'bg-bg-hover/50';
  return (
    <section aria-label="Tous les secteurs" className={`${DASH_FRAME} px-5 py-4 sm:px-6`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Tous les secteurs</h2>
        {subs && subs.length > 0 && <button type="button" onClick={() => setOpen(all ? [] : view.lines.map((l) => l.name))} className="rounded-lg border border-line px-3 py-1 text-[12.5px] text-ink-muted hover:bg-bg-hover hover:text-ink">{all ? 'Tout replier' : 'Tout déplier'}</button>}
      </div>
      <p className="mt-0.5 text-[13px] text-ink-muted">Écart avec tout le marché, en points, sur chaque période. Ouvre un secteur avec la flèche pour voir ce qu’il y a dedans. Clique sur une période pour changer toute la page.</p>
      <div className="overflow-x-auto">
        <table className="num w-full border-collapse text-[13px]">
          <thead>
            <tr>
              <th className={`${th} pl-2 text-left`}>Secteur</th>
              <th className={`${th} text-left`}>Mouvement</th>
              {SECTOR_PERIODS.map((p) => (
                <th key={p.id} className={`${th} ${p.id === period.id ? `${on} rounded-t-lg` : ''}`}>
                  <button type="button" title={p.name} onClick={() => onPeriod(p.id)} className={`w-full px-2.5 text-right hover:text-ink ${p.id === period.id ? 'font-bold text-ink' : ''}`}>{p.id}</button>
                </th>
              ))}
              <th className={`${th} pl-7 text-left`} title="Écart avec le marché : la période d’avant en clair, la période choisie en foncé">En courbe</th>
              <th className={`${th} pl-6 text-left`}>Cher ou pas ?</th>
              <th className={`${th} pr-2 text-right`} title="Part de ce secteur dans tes titres et tes fonds, tous pays confondus">Ta part</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const info = SECTORS[l.name], x = g(l), share = shares.get(l.name), isOpen = open.includes(l.name);
              const inside = subs?.filter((s) => s.sector === l.name).sort((a, b) => (b.gaps[period.id]?.gap ?? -999) - (a.gaps[period.id]?.gap ?? -999)) ?? [];
              return (
                <Fragment key={l.name}>
                <tr onClick={() => onPick(l.name)} className={`cursor-pointer border-t border-line hover:bg-bg-hover/40 ${l.name === picked ? 'bg-bg-hover/60' : ''}`}>
                  <td className="whitespace-nowrap py-2 pl-1">
                    <button type="button" aria-expanded={isOpen} aria-label={`Sous-secteurs de ${info.short}`} onClick={(e) => { e.stopPropagation(); toggle(l.name); }} className="mr-1 rounded p-0.5 align-[-3px] text-ink-muted hover:bg-bg-hover hover:text-ink"><ChevronRight size={15} className={`transition ${isOpen ? 'rotate-90' : ''}`} /></button>
                    <button type="button" aria-pressed={l.name === picked} className="font-medium text-ink">{info.short}</button>
                    <span className="ml-1.5 text-[11.5px] text-ink-muted" title={FAMILY_HINT[info.family]}>{info.family}</span>
                  </td>
                  <td className={`whitespace-nowrap ${x && x.move !== 'stable' ? 'font-semibold text-ink' : 'text-ink-muted'}`}>{x ? MOVE_LABEL[x.move] : '—'}</td>
                  {SECTOR_PERIODS.map((p) => {
                    const v = l.gaps[p.id]?.gap;
                    return <td key={p.id} className={`whitespace-nowrap px-2.5 text-right ${p.id === period.id ? `${on} font-bold` : ''} ${v === undefined ? 'text-ink-faint' : tone(v)}`}>{v === undefined ? '—' : signed(v)}</td>;
                  })}
                  <td className="pl-7"><Spark line={l} view={view} days={period.days} /></td>
                  <td className={`whitespace-nowrap pl-6 ${l.value?.verdict === 'bas' || l.value?.verdict === 'haut' ? 'text-ink' : 'text-ink-muted'}`} title={l.value ? VERDICT_HINT[l.value.verdict] : undefined}>{l.value ? VERDICT_LABEL[l.value.verdict] : values === undefined ? '…' : 'Pas lu'}</td>
                  <td className="whitespace-nowrap pr-2 text-right text-ink">{share ? `${fr(share, 0)}\u00a0%` : '—'}</td>
                </tr>
                {isOpen && inside.map((s) => {
                  const m = s.gaps[period.id];
                  return (
                    <tr key={s.sub.name} className="border-t border-line-soft">
                      <td className="whitespace-nowrap py-1.5 pl-9 text-ink" title={s.sub.label}>{s.sub.name}</td>
                      <td className={`whitespace-nowrap ${m?.move && m.move !== 'stable' ? 'text-ink' : 'text-ink-muted'}`}>{m?.move ? MOVE_LABEL[m.move] : 'Trop récent'}</td>
                      {SECTOR_PERIODS.map((p) => {
                        const v = s.gaps[p.id]?.gap;
                        return <td key={p.id} className={`whitespace-nowrap px-2.5 text-right ${p.id === period.id ? `${on} font-semibold` : ''} ${v === undefined ? 'text-ink-faint' : tone(v)}`}>{v === undefined ? '—' : signed(v)}</td>;
                      })}
                      <td className="pl-7"><Spark line={s} view={view} days={period.days} /></td>
                      <td colSpan={2} className="max-w-[230px] truncate pl-6 pr-2 text-[12px] text-ink-muted" title={s.sub.label}>{s.sub.label}</td>
                    </tr>
                  );
                })}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2.5 text-[11.5px] text-ink-faint">
        « Pas net » = écart trop petit (moins de 1 point sur 1 semaine ou 1 mois, 2 sur 3 ou 6 mois, 3 sur 1 an), ou un résultat qui s’inverse si on décale la période de quelques jours. Ça décrit ce qui se passe, ça ne prédit pas la suite.
        « D’habitude » : par rapport aux niveaux des dernières années, un ordre de grandeur. Cours Yahoo Finance des fonds SPDR{view.zone === 'us' ? ' (hors dividendes)' : ''} ; valorisations lues sur les pages des fonds{' '}
        <a href={view.zone === 'us' ? 'https://www.ssga.com/us/en/intermediary' : 'https://www.ssga.com/uk/en_gb/institutional'} target="_blank" rel="noreferrer" className="underline">State Street</a>{values?.date ? ` au ${dayMonth(values.date)}` : ''} ; historique d’Aswath Damodaran (NYU).
        {view.missing.length ? ` Cours non lus : ${view.missing.map((n) => SECTORS[n].short).join(', ')}.` : ''}
      </p>
    </section>
  );
}
