import type { ReactNode } from 'react';

interface Item { name?: string | number; value?: unknown; color?: string; dataKey?: unknown; payload?: Record<string, unknown> }

/**
 * The one hover bubble of the app's charts: a title (the date or the year), then one line per
 * series with its colour, its name and its value. Use it as `<Tooltip content={chartTip({ … })} />`.
 */
export function chartTip({ title, value, name, total }: {
  /** Title from the x value (a year, a date…). */
  title?: (label: unknown) => ReactNode;
  /** Value of a line. */
  value: (v: number, item: Item) => ReactNode;
  /** Name of a series from its key, when the chart's own names are not the ones to show. */
  name?: (key: string, item: Item) => string;
  /** A last line under the series (a total, a gap…), from the hovered row. */
  total?: (row: Record<string, unknown>) => ReactNode;
}) {
  return function ChartTipContent({ active, payload, label }: { active?: boolean; payload?: readonly Item[]; label?: unknown }) {
    if (!active || !payload?.length) return null;
    const rows = payload.filter((p) => p.value !== null && p.value !== undefined && Number.isFinite(Number(p.value)));
    if (!rows.length) return null;
    return (
      <div className="num min-w-[160px] rounded-lg border border-line bg-bg-card px-3 py-2 text-xs leading-relaxed shadow-lg">
        <div className="mb-1 text-[13px] font-semibold text-ink">{title ? title(label) : String(label ?? '')}</div>
        {rows.map((p) => (
          <div key={String(p.dataKey ?? p.name)} className="flex items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: p.color }} />
            <span className="flex-1 text-ink-muted">{name ? name(String(p.dataKey ?? p.name), p) : String(p.name ?? '')}</span>
            <span className="font-semibold text-ink">{value(Number(p.value), p)}</span>
          </div>
        ))}
        {total && rows[0].payload && <div className="mt-1 border-t border-line pt-1 text-ink">{total(rows[0].payload)}</div>}
      </div>
    );
  };
}
