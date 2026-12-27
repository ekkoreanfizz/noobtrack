import { Fragment } from 'react';
import { mockBreadth } from '@/breadth';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { dayMonth } from '@/chartDates';
import { fr } from '@/format';
import { SECTORS } from '@/sectorFunds';
import { MOVES, SECTOR_PERIODS, VERDICT_LABEL, type PeriodDef, type SectorLine, type SectorPeriod, type SectorView } from '@/sectorMoves';
import type { ValueReading } from '@/useSectors';
import { signed } from '@/components/sectors/RotationMap';
import { VERDICT_HINT } from '@/components/sectors/SectorSheet';

export function SectorNotes({ view, values }: { view: SectorView; values: ValueReading | null | undefined }) {
  return (
      <p className="px-2 text-[11.5px] text-ink-faint">
        « Rien de net » = écart trop petit (moins de 1 point sur 1 semaine ou 1 mois, 2 sur 3 ou 6 mois, 3 sur 1 an), ou un résultat qui s’inverse si on décale la période de quelques jours. Ça décrit ce qui se passe, ça ne prédit pas la suite.
        « D’habitude » : par rapport aux niveaux des dernières années, un ordre de grandeur. Cours Yahoo Finance des fonds SPDR{view.zone === 'us' ? ' (hors dividendes)' : ''} ; valorisations lues sur les pages des fonds{' '}
        <a href={view.zone === 'us' ? 'https://www.ssga.com/us/en/intermediary' : 'https://www.ssga.com/uk/en_gb/institutional'} target="_blank" rel="noreferrer" className="underline">State Street</a>{values?.date ? ` au ${dayMonth(values.date)}` : ''} ; historique d’Aswath Damodaran (NYU).
        {view.missing.length ? ` Cours non lus : ${view.missing.map((n) => SECTORS[n].short).join(', ')}.` : ''}
      </p>
  );
}

/** Titles of the groups, so that the page reads as a story before it reads as numbers. */
const GROUP: Record<string, string> = { entre: 'Ils repartent', tete: 'Toujours devant', stable: 'Rien de net', sort: 'Ils décrochent', retard: 'Toujours derrière' };

const tone = (v: number) => (v >= 0 ? 'text-gain' : 'text-accent-red');

/** Every sector on every period, sorted by movement; the page's period is highlighted. */
export default function SectorTable({ view, period, picked, shares, values, onPick, onPeriod }: {
  view: SectorView; period: PeriodDef; picked: string; shares: Map<string, number>; values: ValueReading | null | undefined; onPick: (n: string) => void; onPeriod: (p: SectorPeriod) => void;
}) {
  const g = (l: SectorLine) => l.gaps[period.id];
  const rank = (l: SectorLine) => { const x = g(l); return x ? MOVES.indexOf(x.move) : MOVES.length; };
  const lines = [...view.lines].sort((a, b) => rank(a) - rank(b) || (g(b)?.gap ?? 0) - (g(a)?.gap ?? 0));
  const wide = mockBreadth(view.zone);
  const th = 'whitespace-nowrap pb-1.5 pt-2 text-xs font-normal text-ink-muted';
  return (
    <section aria-label="Tous les secteurs" className={`${DASH_FRAME} px-4 py-4`}>
      <h2 className="text-[15px] font-semibold text-ink">Tous les secteurs</h2>
      <p className="mt-0.5 text-[13px] text-ink-muted">Combien de points chacun fait de plus ou de moins que le marché.</p>
      <div className="overflow-x-auto">
        <table className="num w-full border-collapse text-[13px]">
          <thead>
            <tr>
              <th className={`${th} pl-2 text-left`}>Secteur</th>
              {SECTOR_PERIODS.map((p) => (
                <th key={p.id} className={`${th} `}>
                  <button type="button" title={p.name} onClick={() => onPeriod(p.id)} className={`w-full px-1.5 text-right hover:text-ink ${p.id === period.id ? 'font-bold text-ink' : ''}`}>{p.id}</button>
                </th>
              ))}
              {wide && <th className={`${th} pl-5 text-left`} title="Actions du secteur qui ont monté sur la période">Ses actions qui montent</th>}
              <th className={`${th} pl-5 text-left`}>Cher ou pas ?</th>
              <th className={`${th} pr-2 text-right`} title="Part de ce secteur dans tes titres et tes fonds, tous pays confondus">Ta part</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => {
              const info = SECTORS[l.name], x = g(l), share = shares.get(l.name), b = wide?.sectors[l.name];
              const move = x?.move ?? 'stable', head = i === 0 || move !== (g(lines[i - 1])?.move ?? 'stable');
              return (
                <Fragment key={l.name}>
                {head && (
                  <tr><th colSpan={2 + SECTOR_PERIODS.length + (wide ? 1 : 0) + 1} scope="rowgroup" className="px-2 pb-0.5 pt-3 text-left text-[13px] font-semibold text-brand">{GROUP[move]}</th></tr>
                )}
                <tr onClick={() => onPick(l.name)} className={`cursor-pointer hover:bg-bg-hover/40`}>
                  <td className="whitespace-nowrap py-1.5 pl-2 pr-2.5">
                    <button type="button" aria-pressed={l.name === picked} className="font-medium text-ink">{info.short}</button>
                  </td>
                  {SECTOR_PERIODS.map((p) => {
                    const v = l.gaps[p.id]?.gap;
                    return <td key={p.id} className={`whitespace-nowrap px-1.5 text-right ${v === undefined ? 'text-ink-faint' : p.id === period.id ? `font-semibold ${tone(v)}` : 'text-ink-muted'}`}>{v === undefined ? '—' : signed(v)}</td>;
                  })}
                  {wide && b && (
                    <td className="whitespace-nowrap pl-5"><span className="flex items-center gap-2">
                      <span className="flex h-2 w-[72px] overflow-hidden rounded-full bg-bg-hover" aria-hidden="true"><i className="rounded-full bg-brand/70" style={{ width: `${(b.up / b.total) * 100}%` }} /></span>
                      <span className="text-ink">{b.up}<span className="text-ink-muted"> sur {b.total}</span></span>
                    </span></td>
                  )}
                  <td className={`whitespace-nowrap pl-5 ${l.value?.verdict === 'bas' || l.value?.verdict === 'haut' ? 'text-ink' : 'text-ink-muted'}`} title={l.value ? VERDICT_HINT[l.value.verdict] : undefined}>{l.value ? VERDICT_LABEL[l.value.verdict].replace(' que d’habitude', '').replace('Comme d’habitude', 'Habituel').replace('Repères partagés', 'Partagé') : values === undefined ? '…' : 'Pas lu'}</td>
                  <td className="whitespace-nowrap pr-2 text-right text-ink">{share ? `${fr(share, 0)}\u00a0%` : '—'}</td>
                </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
