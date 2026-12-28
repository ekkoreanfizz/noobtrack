import { BaselineSeries, createTextWatermark, LineSeries, LineStyle, type IChartApi, type ISeriesApi, type SeriesType } from 'lightweight-charts';
import { timeOf } from '@/titleChart/axis';
import type { Palette } from '@/titleChart/palette';
import type { Row } from '@/titleChart/types';

const whole = { type: 'custom' as const, minMove: 1, formatter: (v: number) => String(Math.round(v)) };

/** Candles the RSI looks at: the same setting as the mood card and the proofs of the zones. */
export const RSI_N = 10;
/** Below, sellers have pushed hard; above, buyers have. */
export const RSI_LOW = 30, RSI_HIGH = 70;
export const rsiWord = (v: number) => (v <= RSI_LOW ? 'survendu' : v >= RSI_HIGH ? 'suracheté' : 'neutre');

/** In a sheet: the two extremes are tinted, and what goes past a threshold is filled, red above, green below. */
export function addRsiFills(chart: IChartApi, c: Palette, rows: Row[], values: (number | null)[]): ISeriesApi<SeriesType>[] {
  const none = 'transparent', data = rows.flatMap((r, i) => (values[i] === null ? [] : [{ time: timeOf(r[0]), value: values[i]! }]));
  return [RSI_HIGH, RSI_LOW].flatMap((price) => [true, false].map((tint) => {
    const up = price === RSI_HIGH, alpha = tint ? '24' : '80', s = chart.addSeries(BaselineSeries, {
      baseValue: { type: 'price', price }, topLineColor: none, bottomLineColor: none, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, priceFormat: whole,
      topFillColor1: up ? `${c.down}${alpha}` : none, topFillColor2: up ? `${c.down}${alpha}` : none, bottomFillColor1: up ? none : `${c.up}${alpha}`, bottomFillColor2: up ? none : `${c.up}${alpha}`,
      autoscaleInfoProvider: () => ({ priceRange: { minValue: 5, maxValue: 95 } }),
    }, 1);
    s.setData(tint ? rows.map((r) => ({ time: timeOf(r[0]), value: up ? 100 : 0 })) : data); return s;
  }));
}

/** A thin strip under the candles, with the RSI and its two thresholds. Removing the series removes the strip. */
export function addRsi(chart: IChartApi, c: Palette, rows: Row[], values: (number | null)[], word: string, px: (n: number) => number): ISeriesApi<SeriesType> {
  const s = chart.addSeries(LineSeries, {
    color: c.f, lineWidth: word ? 2 : 1, priceLineVisible: false, lastValueVisible: true, priceFormat: whole,
    autoscaleInfoProvider: () => ({ priceRange: word ? { minValue: 0, maxValue: 100 } : { minValue: 5, maxValue: 95 } }),
  }, 1);
  s.setData(rows.flatMap((r, i) => (values[i] === null ? [] : [{ time: timeOf(r[0]), value: values[i]!, ...(word ? {} : { color: values[i]! >= RSI_HIGH ? c.down : values[i]! <= RSI_LOW ? c.up : c.ink }) }])));
  for (const [price, color] of [[RSI_LOW, c.s], [RSI_HIGH, c.r]] as const) s.createPriceLine({ price, color: word ? color : price === RSI_HIGH ? c.down : c.up, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' });
  const [top, strip] = chart.panes();
  top.setStretchFactor(5); strip.setStretchFactor(word ? 1 : 0.36);
  strip.priceScale('right').applyOptions({ scaleMargins: word ? { top: 0.06, bottom: 0.06 } : { top: 0, bottom: 0 } });
  if (word) createTextWatermark(strip, { horzAlign: 'left', vertAlign: 'top', lines: [{ text: ` RSI ${RSI_N} ${word}`, color: c.text, fontSize: px(11), fontFamily: getComputedStyle(document.body).fontFamily }] });
  return s;
}
