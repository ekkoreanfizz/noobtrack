import type { DividendEvent, SplitEvent } from './dividends';

/**
 * Payments that Yahoo Finance gives wrong, each one checked in what the company itself published (`source`).
 * No rule could find them alone: a real cut (most banks in 2020) looks exactly the same.
 *   `wrong`: Yahoo's amount, `right`: the amount per share, 0 when nothing was paid; both in the shares of `checked`.
 * A line is used only while Yahoo still gives its wrong amount that day: the day it is corrected there, it does nothing.
 */
export interface DividendFix { date: string; wrong: number; right: number; source: string }
const CHECKED = '2026-12-27';
export const DIVIDEND_FIXES: Record<string, DividendFix[]> = {
  'SU.PA': [{ date: '2018-05-02', wrong: 0.19, right: 2.2, source: 'https://www.bnains.org/archives/communiques/Schneider_Electric/20180215_Communique_resultats_annuels_2017_Schneider_Electric.pdf' }],
  'NXI.PA': [{ date: '2018-06-05', wrong: 0.52, right: 2.5, source: 'https://rss.globenewswire.com/news-release/2018/05/31/1515025/0/en/nexity-combined-shareholders-meeting-31-may-2018.html' }],
  ETN: [{ date: '2020-05-13', wrong: 0.073, right: 0.73, source: 'https://www.businesswire.com/news/home/20200422005703/en/Eaton-Declares-Quarterly-Dividend-Payable-May-29-2020' }],
  // Dividend suspended from April 2020 to February 2021: 153 million dollars paid by September 2020, the same over the whole year.
  HCA: ['2020-10-29', '2020-12-24'].map((date, i) => ({ date, wrong: [0.072, 0.268][i], right: 0, source: 'https://investor.hcahealthcare.com/news/news-details/2021/HCA-Healthcare-Reports-Fourth-Quarter-2020-Results-and-Provides-2021-Guidance/default.aspx' })),
  'NOKIA.HE': [{ date: '2017-05-24', wrong: 0.015047, right: 0.17, source: 'https://www.nokia.com/newsroom/resolutions-of-the-nokia-annual-general-meeting-2017/' }],
  // Paid in two parts the same day, 4.19 and 11.31: Yahoo kept the first, and the total for the other years.
  'BARN.SW': [{ date: '2017-02-28', wrong: 4.19, right: 15.5, source: 'https://www.barry-callebaut.com/en-AM/group/media/news-stories/annual-general-meeting-2016-barry-callebaut-ag' }],
  // Japanese shares grouped or split two or three days after the date of the dividend: counted twice, or not at all.
  '6702.T': [{ date: '2018-09-26', wrong: 0.7, right: 7, source: 'https://info.archives.global.fujitsu/jp/news/2019/05/en/23-1.pdf' }],
  '6501.T': [{ date: '2018-09-26', wrong: 1.6, right: 8, source: 'https://www.hitachi.com/content/dam/hitachi/global/ja_jp/press/articles/2018/10/1026c/f_1026c.pdf' }],
  '7013.T': [{ date: '2017-09-27', wrong: 0.428571, right: 4.285714, source: 'https://www2.jpx.co.jp/disc/70130/140120171101405574.pdf' }],
  '5401.T': [
    { date: '2015-09-28', wrong: 60, right: 6, source: 'https://www.nipponsteel.com/en/ir/library/pdf/20160428_300.pdf' },
    { date: '2025-09-29', wrong: 60, right: 12, source: 'https://www.nipponsteel.com/en/ir/library/settlement/pdf/20251105_300.pdf' },
  ],
};

export function fixDividends(symbol: string, dividends: DividendEvent[], splits: SplitEvent[]): DividendEvent[] {
  const fixes = DIVIDEND_FIXES[symbol];
  if (!fixes) return dividends;
  // A split after the check divides Yahoo's past amounts, the wrong ones too.
  const k = splits.filter((s) => s.date > CHECKED).reduce((f, s) => (f * s.from) / s.to, 1);
  return dividends.flatMap((d) => {
    const fix = fixes.find((x) => x.date === d.date && Math.abs(d.amount / (x.wrong * k) - 1) < 0.02);
    if (!fix) return [d];
    return fix.right ? [{ date: d.date, amount: +(fix.right * k).toFixed(6) }] : [];
  });
}
