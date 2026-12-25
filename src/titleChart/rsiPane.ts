import { createTextWatermark, LineSeries, LineStyle, type IChartApi, type ISeriesApi, type SeriesType } from 'lightweight-charts';
import { timeOf } from '@/titleChart/axis';
import type { Palette } from '@/titleChart/palette';
import type { Row } from '@/titleChart/types';

/** Candles the RSI looks at: the same setting as the mood card and the proofs of the zones. */
export const RSI_N = 10;
/** Below, sellers have pushed hard; above, buyers have. */
export const RSI_LOW = 30, RSI_HIGH = 70;
export const rsiWord = (v: number) => (v <= RSI_LOW ? 'survendu' : v >= RSI_HIGH ? 'suracheté' : 'neutre');

/** A thin strip under the candles, with the RSI and its two thresholds. Removing the series removes the strip. */
export function addRsi(chart: IChartApi, c: Palette, rows: Row[], values: (number | null)[], word: string, px: (n: number) => number): ISeriesApi<SeriesType> {
  const s = chart.addSeries(LineSeries, {
    color: c.f, lineWidth: 2, priceLineVisible: false, lastValueVisible: true, priceFormat: { type: 'custom', minMove: 1, formatter: (v: number) => String(Math.round(v)) },
    autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }),
  }, 1);
  s.setData(rows.flatMap((r, i) => (values[i] === null ? [] : [{ time: timeOf(r[0]), value: values[i]! }])));
  for (const [price, color] of [[RSI_LOW, c.s], [RSI_HIGH, c.r]] as const) s.createPriceLine({ price, color, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' });
  const [top, strip] = chart.panes();
  top.setStretchFactor(5); strip.setStretchFactor(1);
  strip.priceScale('right').applyOptions({ scaleMargins: { top: 0.06, bottom: 0.06 } });
  createTextWatermark(strip, { horzAlign: 'left', vertAlign: 'top', lines: [{ text: ` RSI ${RSI_N} ${word}`, color: c.text, fontSize: px(11), fontFamily: getComputedStyle(document.body).fontFamily }] });
  return s;
}
