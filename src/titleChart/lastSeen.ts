import bundled from '../../resumes.json';
import { fundIndex } from '@/indexFunds';
import { videoOf } from '@/titleChart/videoZones';
import type { VideoSummary } from '@/useSummaries';

const RECENT = 60 * 864e5;
/** Channels whose titles are read on the video itself, and the name of who speaks. */
const WHO: Record<string, string> = { 'Le Podcast de la Bourse': 'Tino', Tradosaure: 'Tradosaure' };

/** Words of a fund's name that say nothing of its index. A variant (« hedged », « ESG », « 2x »…) is not among them: the names then differ, and nothing is said. */
const WRAPPER = new Set('AMUNDI ISHARES XTRACKERS VANGUARD SPDR LYXOR INVESCO HSBC UBS BNP PARIBAS EASY STATE STREET MULTI UNITS LUXEMBOURG SOLUTIONS PLC II III IV V VI VII INDEX CORE PRIME SWAP PEA UCITS ETF FUND EUR USD ACC DIST CAPI C D A 1C 1D DR'.split(' '));
/** « iShares MSCI World Swap PEA UCITS ETF » and « MSCI World » give the same text. */
export const indexCore = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/&/g, '').split(/[^A-Z0-9]+/).filter((w) => w && !WRAPPER.has(w)).join('');

export interface Fund { name: string; isin?: string | null }
const follows = (fund: Fund, index: string) => { const known = fundIndex(fund); return known ? !known.near && known.label === index : indexCore(fund.name) === indexCore(index); };

/** The last public video (Le Podcast de la Bourse, Tradosaure) that goes through a title, with the minute when it is known; null when none is less than two months old. `fund`: also what is said of its index, often shown on another fund (`about`). */
export function lastSeen(symbol: string, now = Date.now(), list: VideoSummary[] = bundled, fund?: Fund): { who: string; date: string; url?: string; about?: string } | null {
  const drawn = videoOf(symbol);
  const told = list.filter((v) => WHO[v.channel]).flatMap((v) => (v.titles ?? []).filter((t) => t.symbol === symbol || (fund && t.index && follows(fund, t.index)))
    .map((t) => ({ who: WHO[v.channel], date: v.date, video: v.id, at: t.at, about: t.symbol === symbol ? undefined : t.index })));
  const last = [...told, ...(drawn ? [{ who: 'Tino', date: drawn.date, video: drawn.video, at: drawn.at, about: undefined }] : [])].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!last || now - Date.parse(last.date) > RECENT) return null;
  return { who: last.who, date: last.date, about: last.about, url: last.video && `https://www.youtube.com/watch?v=${last.video}${last.at ? `&t=${last.at}s` : ''}` };
}
