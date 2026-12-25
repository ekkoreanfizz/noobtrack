import type { TitleEngine } from '@/titleChart/engine';
import { gaps } from '@/titleChart/compare';

/** What he drew beside what the app finds alone, under the chart. */
export default function GapTable({ e }: { e: TitleEngine }) {
  const rows = gaps(e.d, e.own(), e.set.detail);
  if (!rows.length) return null;
  const head = 'px-2 py-1.5 text-left font-normal text-ink-muted', cell = 'num px-2 py-1.5 text-ink';
  return (
    <table className="mt-3 w-full border-collapse text-[13px]">
      <caption className="sr-only">Écart entre les tracés de Tino et ceux de l’appli</caption>
      <thead><tr><td className={head} />
        <th scope="col" className={head}><i className="mr-1.5 inline-block h-2.5 w-5 align-middle" style={{ background: `rgba(${e.c.fill.s},.4)` }} />Tino</th>
        <th scope="col" className={head}><i className="mr-1.5 inline-block h-2.5 w-5 border-2 border-dashed align-middle" style={{ borderColor: e.c.text }} />Appli</th>
        <th scope="col" className={head}>Écart de l’appli</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.name} className="border-t border-line"><th scope="row" className="px-2 py-1.5 text-left font-semibold text-ink">{r.name}</th><td className={cell}>{r.tino}</td><td className={cell}>{r.appli}</td><td className={cell}>{r.gap}</td></tr>)}</tbody>
    </table>
  );
}
