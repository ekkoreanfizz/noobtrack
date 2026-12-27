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

/**
 * Payments that Yahoo Finance leaves out entirely, with the ex-dividend date and the amount published by the company.
 * American shares: the ex-date is the record date since the end of May 2024, the working day before it until then.
 * A line is added only while Yahoo has no payment around that date: the day it appears there, it does nothing.
 */
export interface MissingDividend { date: string; amount: number; source: string }
const m = (date: string, amount: number, source: string): MissingDividend => ({ date, amount, source });
export const MISSING_DIVIDENDS: Record<string, MissingDividend[]> = {
  'PUB.PA': [m('2018-06-06', 2, 'https://www.publicisgroupe.com/sites/default/files/press-release/20180530_CP_AGM_FRA.pdf')],
  'RXL.PA': [m('2023-05-09', 1.2, 'https://echanges.dila.gouv.fr/OPENDATA/AMF/MKW/2023/04/FCMKW135167_20230420.pdf')],
  'CARM.PA': [m('2025-05-19', 1.25, 'https://www.businesswire.com/news/home/20250417368536/fr')],
  'ICAD.PA': [m('2025-07-01', 2.15, 'https://icade.fr/finance/publications/compte-rendu-de-l-assemblee-generale-mixte-du-13-mai-2025')],
  'VIV.PA': [m('2025-04-29', 0.04, 'https://www.businesswire.com/news/home/20250428511538/en/Vivendi-the-2025-Annual-General-Shareholders-Meeting-Approves-All-Resolutions')],
  'LI.PA': [m('2021-06-21', 1, 'https://www.klepierre.com/finance/proces-verbal-de-l-assemblee-generale-du-17-juin-2021')],
  MDT: [m('2018-09-27', 0.5, 'https://news.medtronic.com/2018-08-24-Medtronic-Announces-Cash-Dividend-for-Second-Quarter-of-Fiscal-Year-2019')],
  APTV: [
    m('2018-08-07', 0.22, 'https://www.aptiv.com/en/newsroom/article/aptiv-declares-q2-2018-quarterly-dividend'),
    m('2018-11-06', 0.22, 'https://ir.aptiv.com/news/news-details/2018/Aptiv-Declares-Quarterly-Dividend-41da6171f/default.aspx'),
  ],
  EG: [
    m('2018-11-27', 1.4, 'https://www.everestglobal.com/au-en/news-media/press-releases/2018/everest-re-group-announces-dividends'),
    m('2025-09-03', 2, 'https://www.businesswire.com/news/home/20250814492229/en/Everest-Group-Announces-Dividend/'),
    m('2025-11-26', 2, 'https://www.businesswire.com/news/home/20251105741513/en'),
  ],
  ACN: [m('2025-10-10', 1.63, 'https://www.sec.gov/Archives/edgar/data/1467373/000146737325000222/acn-20251130.htm')],
  ALLE: [
    m('2025-09-15', 0.51, 'https://www.businesswire.com/news/home/20250904137062/en/Allegion-Declares-Quarterly-Dividend'),
    m('2025-12-16', 0.51, 'https://www.businesswire.com/news/home/20251204778946/en/allegion-declares-quarterly-dividend'),
  ],
  AON: [m('2025-11-03', 0.745, 'https://aon.mediaroom.com/2025-10-10-Aon-Announces-Quarterly-Cash-Dividend')],
  CBOE: [
    m('2025-08-29', 0.72, 'https://ir.cboe.com/news/news-details/2025/Cboe-Global-Markets-Declares-Increased-Third-Quarter-2025-Dividend/default.aspx'),
    m('2025-11-28', 0.72, 'https://ir.cboe.com/news/news-details/2025/Cboe-Global-Markets-Declares-Fourth-Quarter-2025-Dividend/default.aspx'),
  ],
  CB: [
    m('2025-09-12', 0.97, 'https://news.chubb.com/2025-08-14-Chubb-Limited-Board-Declares-Quarterly-Dividend'),
    m('2025-12-12', 0.97, 'https://www.stocktitan.net/news/CB/chubb-limited-board-declares-quarterly-h4zr5hmv4llg.html'),
  ],
  CRH: [
    m('2025-08-22', 0.37, 'https://www.businesswire.com/news/home/20250806924623/en/'),
    m('2025-11-21', 0.37, 'https://www.businesswire.com/news/home/20251105522891/en/CRH-declares-quarterly-dividend/'),
  ],
  JCI: [
    m('2025-09-22', 0.4, 'https://www.johnsoncontrols.com/media-center/news/Press-Releases/2025/09/10/Johnson-Controls-increases-quarterly-dividend'),
    m('2025-12-22', 0.4, 'https://www.johnsoncontrols.com/media-center/news/press-releases/2025/12/04/johnson-controls-announces-quarterly-dividend'),
  ],
  SW: [m('2025-11-14', 0.4308, 'https://www.businesswire.com/news/home/20251029249203/en/Smurfit-Westrock-Reports-Third-Quarter-2025-Results')],
  TEL: [m('2025-11-21', 0.71, 'https://www.te.com/en/about-te/news-center/corporate-news/2025/2025-09-10-te-connectivity-declares-quarterly-dividend.html')],
  TT: [m('2025-12-05', 0.94, 'https://www.businesswire.com/news/home/20251007456986/en/Trane-Technologies-Declares-Quarterly-Dividend')],
  STE: [m('2025-11-18', 0.63, 'https://sterisplc.gcs-web.com/node/19601/pdf')],
};

const DAY = 86400000, AROUND = 25;

/** `from`: first day asked for (a missing payment before it is not added). */
export function fixDividends(symbol: string, dividends: DividendEvent[], splits: SplitEvent[], from = ''): DividendEvent[] {
  const fixes = DIVIDEND_FIXES[symbol] ?? [], missing = MISSING_DIVIDENDS[symbol] ?? [];
  if (!fixes.length && !missing.length) return dividends;
  // A split after the check divides Yahoo's past amounts, the wrong ones too.
  const k = splits.filter((s) => s.date > CHECKED).reduce((f, s) => (f * s.from) / s.to, 1);
  const fixed = dividends.flatMap((d) => {
    const fix = fixes.find((x) => x.date === d.date && Math.abs(d.amount / (x.wrong * k) - 1) < 0.02);
    if (!fix) return [d];
    return fix.right ? [{ date: d.date, amount: +(fix.right * k).toFixed(6) }] : [];
  });
  const added = missing.filter((x) => x.date >= from && !dividends.some((d) => Math.abs(Date.parse(d.date) - Date.parse(x.date)) <= AROUND * DAY))
    .map((x) => ({ date: x.date, amount: +(x.amount * k).toFixed(6) }));
  return added.length ? [...fixed, ...added].sort((a, b) => a.date.localeCompare(b.date)) : fixed;
}
