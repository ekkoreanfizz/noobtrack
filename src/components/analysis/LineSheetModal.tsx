import { useState, type ReactNode } from 'react';
import type { AppState } from '@/types';
import type { LineDividend } from '@/dividendStats';
import ErrorBoundary from '@/components/ErrorBoundary';
import { Modal } from '@/components/ui';
import { eur } from '@/format';
import SheetTabs, { type SheetTab } from '@/components/analysis/SheetTabs';
import RiskSheet from '@/components/analysis/RiskSheet';
import type { Peer, PeerStore } from '@/components/analysis/Peers';
import DividendSheet from '@/components/analysis/DividendSheet';
import CompanySheet from '@/components/analysis/CompanySheet';
import ValueSheet from '@/components/analysis/value/ValueSheet';
import { useValuation } from '@/useValuation';
import { useSectorRead } from '@/useSectorRead';
import { useDaily } from '@/useDaily';
import ScoreCard from '@/components/scores/ScoreCard';
import Glance from '@/components/analysis/Glance';
import { useIsin } from '@/useIsins';
import { lastSeen } from '@/titleChart/lastSeen';
import { lineKind } from '@/exposureLines';

const NO_PEERS: Peer[] = [];

/**
 * The sheet of a line: one window whose tabs change only its content (« Cours et risque », « Entreprise », « Chère ou pas ? », « Dividende »).
 * `dividend`: the line with its dividend history, null when not read (no Dividende tab).
 */
export default function LineSheetModal({ line, dividend, state, set, accountName, actions, subtitle, peerStore, isin, onClose }: {
  line: LineDividend; dividend: LineDividend | null; state: AppState; set: (fn: (p: AppState) => AppState) => void;
  accountName: string; actions?: ReactNode; subtitle?: string; peerStore?: PeerStore; isin?: string; onClose: () => void;
}) {
  const [tab, setTab] = useState<SheetTab>('risque');
  const shown: SheetTab = tab === 'dividende' && !dividend ? 'risque' : tab;
  const found = useDaily(state)?.get(line.key)?.symbol, symbol = found ?? line.ticker;
  // « EL » typed for a French line is EL.PA, not Estée Lauder: no score until its real symbol is known.
  const sure = !!found || line.ticker.includes('.') || line.envelopeId === 'watch';
  // The ISIN: given (watchlist), else from the line's orders or its holding.
  const given = isin ?? state.brokerOrders.find((o) => o.ticker === line.ticker && o.isin)?.isin ?? state.holdings.find((h) => h.ticker === line.ticker && h.isin)?.isin;
  const { isin: code, searching } = useIsin(symbol, given);
  // An ETF or a fund (no company accounts): from the watchlist type, else from the holding.
  const holding = state.holdings.find((h) => h.envelopeId === line.envelopeId && h.ticker === line.ticker);
  const fund = line.kind === 'ETF' || line.kind === 'Fonds' || (!!holding && lineKind(holding) === 'etf');
  const valuation = useValuation(symbol, code, searching, fund);
  const sector = useSectorRead(fund ? undefined : { symbol, isin: code, sector: holding?.sector, country: holding?.country });
  const seen = lastSeen(symbol), seenOn = seen && `Vue par Tino le ${new Date(`${seen.date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`;
  return (
    <Modal open onClose={onClose} title={line.name} maxWidth="max-w-[min(1480px,calc(96vw/var(--ui-zoom,1)))]">
      <p className="-mt-2 mb-2 text-[13px] text-ink-muted">{subtitle ?? `${accountName} · ${line.qty.toLocaleString('fr-FR')} part${line.qty > 1 ? 's' : ''} · PRU ${eur(line.avgCost)} · cours ${eur(line.price)}`}{code && <span title={given ? undefined : 'Trouvé automatiquement dans le registre officiel européen (ESMA) et confirmé par Yahoo Finance'}> · ISIN {code}</span>}{seen && <> · {seen.url ? <a className="underline decoration-line-strong underline-offset-2 hover:text-ink" target="_blank" rel="noreferrer" title="Ouvrir la vidéo du Podcast de la Bourse. Un repère, pas un avis d’achat." href={seen.url}>{seenOn}</a> : seenOn}</>}</p>
      {!fund && sure && <ScoreCard symbol={symbol} />}
      <Glance symbol={symbol} isin={code} searching={searching} fund={fund} dividend={dividend} valuation={valuation} sector={sector} onTab={setTab} />
      <div className="flex flex-wrap items-start justify-between gap-2"><SheetTabs tab={shown} onTab={setTab} noDividend={!dividend} />{actions}</div>
      <ErrorBoundary what="Cet onglet" on={shown}>{shown === 'entreprise' ? <CompanySheet key="e" isin={code} searching={searching} symbol={symbol} price={line.price} /> : shown === 'prix' ? <ValueSheet key="p" v={valuation} symbol={symbol} name={line.name} peers={peerStore?.peers ?? holding?.peers ?? NO_PEERS} />
        : shown === 'dividende' && dividend ? <DividendSheet key="d" line={dividend} set={set} /> : <RiskSheet key="r" line={line} state={state} set={set} peerStore={peerStore} valuation={valuation} />}</ErrorBoundary>
      <div className="mt-3 flex justify-end"><button onClick={onClose} className="btn-primary">Terminé</button></div>
    </Modal>
  );
}
