import type { Figure } from '@/components/analysis/chartFigures';
import type { Candle } from '@/priceStats';
import type { SplitEvent } from '@/titleChart/videoZones';

/** What the title's chart is made of: candles of an hour, a day, a week or a month, and what is read on them. */
export type Unit = 'h' | 'j' | 's' | 'm';
/** A candle: date (or local date and hour), open, high, low, close, volume. */
export type Row = [date: string, open: number, high: number, low: number, close: number, volume: number];
export interface Touch { date: string; price: number }
/** `src`: read in a video, computed by the app, or set by hand. */
export type Source = 'v' | 'c' | 'm';
export interface Zone { id: string; lo: number; hi: number; src: Source; /** As it was read, before `tighten`. */ whole?: { lo: number; hi: number }; /** An old floor: the lows of the weeks where the price bounced. */ turns?: Touch[] }
/** What the price already did with a zone; `ev`: each time it was pushed back. */
export interface Past { ceilings: number; floors: number; crossed: { date: string; up: boolean; /** The month it came in. */ from: string } | null; sinceCross: number; fromBelow: boolean; ev: { top: boolean; a: number; b: number }[] }
export interface Slant { kind: 'support' | 'resistance'; from: Touch; perMonth: number; thick: number; touches: Touch[]; brokenAt: string | null; channel: { up: number } | null; vid?: boolean; moi?: boolean }
export type ZoneRole = 'arrivee' | 'secours' | 'obstacle' | 'apres';
export type LineRole = 'tendance' | 'couvercle';
export interface ZoneItem { role: ZoneRole; above: boolean; past: Past; zone: Zone & { pts: (Touch & { top: boolean })[]; first: string } }
export interface LineItem { role: LineRole; line: Slant }
export type Reading = { zones: ZoneItem[]; lines: LineItem[]; lid: Slant | null };

/** What the user changed by hand on the zones and the slanted bands of a title. */
/** `lig`: price at the band's start, slope of a month, and thickness when it was changed. */
export interface ZoneEdits { mod: Record<string, { lo: number; hi: number }>; sup: string[]; add: { id: string; lo: number; hi: number }[]; lig?: Partial<Record<LineRole, { p: number; m: number; e?: number }>>; /** Colour chosen for a zone (`at`: a price it held that day) or a band. */ col?: Record<string, { c: string; at?: number }> }
export interface Anchor { t: number; v: number }
/** A line (`h`: flat, at `v`), a channel when `off` is set, or a stroke of the pen (`ink`). `w`: thickness on screen, 2 when not set. */
export interface Drawn { h?: boolean; v?: number; a?: Anchor; b?: Anchor; off?: number; ink?: Anchor[]; c?: string; w?: number }
/** `up`: waits for the price to rise to it; `d`: the day it was set. */
export interface Alert { v: number; up: boolean; d: string }
export interface TitleStore { droites: Drawn[]; alertes: Alert[]; zones?: ZoneEdits }

export interface Order { date: string; n: number; px: number }
export interface ChartInput { symbol: string; unit: string; daily: Candle[]; monthly: Candle[] | null; hourly: Candle[] | null; /** Without the drawings of the videos. */ alone?: boolean; /** Splits and free shares since the videos. */ splits?: SplitEvent[]; /** An ETF or a fund: its supports are read on the weeks (`fundZones`). */ fund?: boolean }
export type { Figure };
