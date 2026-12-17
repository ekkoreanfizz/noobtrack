import { ReferenceArea, ReferenceDot, ReferenceLine } from 'recharts';
import type { Figure } from '@/components/analysis/chartFigures';

/**
 * The drawings of the figures that carry one (`draw`): rectangles, segments, levels and marked points.
 * Returned as an array so recharts sees the layers as direct children of the chart.
 */
export function shapeLayers(figures: Figure[], lastDate: string | undefined, bg: string) {
  return figures.filter((f) => f.draw).flatMap((f) => {
    const d = f.draw!, k = f.id;
    return [
      d.box && <ReferenceArea key={`${k}-box`} yAxisId="p" x1={d.box.x1} x2={d.box.x2} y1={d.box.y1} y2={d.box.y2} fill={f.color} fillOpacity={0.12} stroke={f.color} strokeOpacity={0.7} strokeDasharray="3 3" ifOverflow="extendDomain" />,
      ...(d.boxes ?? []).map((b, i) => <ReferenceArea key={`${k}-b${i}`} yAxisId="p" x1={b.x1} x2={lastDate} y1={b.y1} y2={b.y2} fill={f.color} fillOpacity={0.1} stroke={f.color} strokeOpacity={0.4} ifOverflow="extendDomain" />),
      ...(d.segs ?? []).map((s, i) => <ReferenceLine key={`${k}-s${i}`} yAxisId="p" segment={[{ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }]} stroke={f.color} strokeWidth={1.75} ifOverflow="hidden" />),
      d.hline !== undefined && <ReferenceLine key={`${k}-h`} yAxisId="p" y={d.hline} stroke={f.color} strokeDasharray="5 3" strokeWidth={1.25} />,
      ...(d.dots ?? []).map((p, i) => <ReferenceDot key={`${k}-d${i}`} yAxisId="p" x={p.date} y={p.close} r={5} fill={f.color} stroke={bg} strokeWidth={2} />),
    ].filter(Boolean);
  });
}
