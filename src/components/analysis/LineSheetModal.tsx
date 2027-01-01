import { useState, type ReactNode } from 'react';
import type { AppState } from '@/types';
import type { LineDividend } from '@/dividendStats';
import ErrorBoundary from '@/components/ErrorBoundary';
import { Modal } from '@/components/ui';
import { FIRST, eur } from '@/format';
import TitlePanel, { PanelStrip, useTitlePanel } from '@/components/analysis/TitlePanel';
import TitleColumn, { ListButton } from '@/components/analysis/TitleColumn';
import TitlePicker from '@/components/analysis/TitlePicker';
import { essai, useFolded } from '@/essai';
import SheetNav, { type SheetList } from '@/components/analysis/SheetNav';
import { useSheetTitles } from '@/components/analysis/useSheetTitles';
import HeldContent from '@/components/analysis/HeldContent';
import SheetTabs, { type SheetTab } from '@/components/analysis/SheetTabs';
import RiskSheet from '@/components/analysis/RiskSheet';
import { usePeers, type PeerStore } from '@/components/analysis/usePeers';
import PeersSheet from '@/components/analysis/PeersSheet';
import DividendSheet from '@/components/analysis/DividendSheet';
import BalanceCard from '@/components/analysis/BalanceCard';
import CompanySheet from '@/components/analysis/CompanySheet';
import ValueSheet from '@/components/analysis/value/ValueSheet';
import { useValuation } from '@/useValuation';
import { useDaily } from '@/useDaily';
import ScoreCard, { ScoreLine, useScore } from '@/components/scores/ScoreCard';
import { useGlance } from '@/components/analysis/useGlance';
import { useIsin } from '@/useIsins';
import { lastSeen } from '@/titleChart/lastSeen';
import { lineKind } from '@/exposureLines';
import { isCommodity } from '@/allocation';

type Props = {
  line: LineDividend; dividend: LineDividend | null; state: AppState; set: (fn: (p: AppState) => AppState) => void;
  accountName: string; actions?: ReactNode; subtitle?: string; peerStore?: PeerStore; isin?: string; onClose: () => void;
};

/**
 * The sheet of a line: one page beside the menu whose tabs change only its content (« Cours », « Entreprise », « Prix », « Concurrents », « Dividende »), each with its verdict.
 * `dividend`: the line with its dividend history, null when not read (no Dividende tab).
 */
export default function LineSheetModal({ list, ...rest }: Props & { list?: SheetList }) {
  // The tab stays from one title to the next, to compare them on the same subject.
  const [tab, setTab] = useState<SheetTab>('risque');
  const [panel, togglePanel] = useTitlePanel(), titles = useSheetTitles(rest.state, rest, list, panel || essai() !== '0');
  const v = essai(), [alone] = useState(() => !document.querySelector('[data-page-titres]')), [folded] = useFolded();
  const side = v !== '0' || !titles.any ? null : panel ? <TitlePanel groups={titles.groups} at={titles.at} pick={titles.pick} failed={titles.failed} onClose={togglePanel} /> : <PanelStrip onOpen={togglePanel} />;
  const name = v === 'b' && titles.any ? <TitlePicker name={titles.shown.line.name} groups={titles.groups} at={titles.at} pick={titles.pick} failed={titles.failed} /> : undefined;
  return <>{v === 'a' && alone && !folded && <TitleColumn groups={titles.groups} at={titles.at} view={null} pick={titles.pick} failed={titles.failed} />}<SheetBody {...titles.shown} name={name} column={v === 'a' && !folded} lead={v === 'a' ? <ListButton light /> : undefined} state={rest.state} set={rest.set} onClose={rest.onClose} side={side} list={titles.nav} tab={tab} setTab={setTab} /></>;
}

function SheetBody({ line, dividend, state, set, accountName, actions, subtitle, peerStore, isin, onClose, tab, setTab, list, side, name, lead, column }: Props & { name?: ReactNode; lead?: ReactNode; column?: boolean; side: ReactNode; list?: SheetList; tab: SheetTab; setTab: (t: SheetTab) => void }) {
  const found = useDaily(state)?.get(line.key)?.symbol, symbol = found ?? line.ticker;
  // « EL » typed for a French line is EL.PA, not Estée Lauder: no score until its real symbol is known.
  const sure = !!found || line.ticker.includes('.') || line.envelopeId === 'watch';
  // The ISIN: given (watchlist), else from the line's orders or its holding.
  const given = isin ?? state.brokerOrders.find((o) => o.ticker === line.ticker && o.isin)?.isin ?? state.holdings.find((h) => h.ticker === line.ticker && h.isin)?.isin;
  const { isin: code, searching } = useIsin(symbol, given);
  // An ETF or a fund (no company accounts): from the watchlist type, else from the holding.
  const holding = state.holdings.find((h) => h.envelopeId === line.envelopeId && h.ticker === line.ticker);
  const fund = line.kind === 'ETF' || line.kind === 'Fonds' || (!!holding && lineKind(holding) === 'etf');
  /* A gold tracker noted as a share is read like a fund on the chart. */
  const asFund = fund || (/\betc\b|\bphysi(cal|que)\b/i.test(line.name) && isCommodity(holding, line.name));
  const valuation = useValuation(symbol, code, searching, fund);
  const score = useScore(!fund && sure ? symbol : null);
  const rivals = usePeers({ line, symbol, state, set, store: peerStore });
  const tabs = useGlance({ symbol, isin: code, searching, fund, dividend, valuation, score, peers: rivals.peers });
  const seen = lastSeen(symbol), seenOn = seen && `Vue par Tino le ${new Date(`${seen.date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace(...FIRST)}`;
  /* A fund has no accounts and no usual price: only the tabs that say something. */
  const useful = fund ? tabs.filter((t) => t.id === 'risque' || (t.id === 'dividende' && t.verdict.tone !== 'none')) : tabs, single = useful.length < 2;
  /* The tab kept from another title may not exist here. */
  const shown: SheetTab = useful.some((t) => t.id === tab) ? tab : 'risque';
  const sub = <>{subtitle ?? `${accountName} · ${line.qty.toLocaleString('fr-FR')} part${line.qty > 1 ? 's' : ''} · PRU ${eur(line.avgCost)}${shown === 'risque' ? '' : ` · cours ${eur(line.price)}`}`}{code && <span title={given ? undefined : 'Trouvé automatiquement dans le registre officiel européen (ESMA) et confirmé par Yahoo Finance'}> · ISIN {code}</span>}{seen && <> · {seen.url ? <a className="underline decoration-white/40 underline-offset-2 hover:text-white" target="_blank" rel="noreferrer" title="Ouvrir la vidéo du Podcast de la Bourse. Un repère, pas un avis d’achat." href={seen.url}>{seenOn}</a> : seenOn}</>}</>;
  return (
    <Modal open page name={name} lead={lead} column={column} onClose={onClose} title={line.name} sub={sub} actions={actions} right={list && <SheetNav {...list} />}>
      <div className="flex items-start gap-4">
      {side}
      <HeldContent of={line.key} className="min-w-0 flex-1">
      {(score || !single) && <div className="mb-3 flex items-center gap-4">{score && <ScoreLine score={score} />}{!single && <div className="min-w-0 flex-[1_0.01_auto]"><SheetTabs tab={shown} tabs={useful} onTab={setTab} /></div>}</div>}
      {/* The chart takes the whole width; the other tabs, the width of a page. */}
      <div className={shown === 'risque' ? '' : 'mx-auto max-w-page'}>
      <ErrorBoundary what="Cet onglet" on={shown}>{shown === 'entreprise' ? <div key="e">{score && <ScoreCard score={score} />}{sure && (code || !searching || !symbol.endsWith('.PA')) && <BalanceCard symbol={symbol} isin={code} price={line.price} />}<CompanySheet scored={!!score} isin={code} searching={searching} symbol={symbol} price={line.price} /></div> : shown === 'prix' ? <ValueSheet key="p" v={valuation} symbol={symbol} name={line.name} peers={rivals.peers} />
        : shown === 'concurrents' ? <PeersSheet key="c" line={line} symbol={symbol} list={rivals} />
        : shown === 'dividende' && dividend ? <DividendSheet key="d" line={dividend} set={set} /> : <RiskSheet key="r" fund={asFund} line={line} state={state} peers={useful.some((t) => t.id === 'concurrents') ? undefined : rivals} valuation={valuation} verdict={single ? tabs[0].verdict : undefined} />}</ErrorBoundary>
      {shown !== 'risque' && <div className="mt-3 flex justify-end"><button onClick={onClose} className="btn-primary">Terminé</button></div>}
      </div>
      </HeldContent>
      </div>
    </Modal>
  );
}
