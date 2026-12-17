import { useState, type ReactNode } from 'react';
import type { AppState } from '@/types';
import type { LineDividend } from '@/dividendStats';
import { Modal } from '@/components/ui';
import { eur } from '@/format';
import SheetTabs, { type SheetTab } from '@/components/analysis/SheetTabs';
import RiskSheet from '@/components/analysis/RiskSheet';
import type { PeerStore } from '@/components/analysis/Peers';
import DividendSheet from '@/components/analysis/DividendSheet';

/**
 * The sheet of a line: one window whose tabs change only its content (« Cours et risque », « Dividende »).
 * `dividend`: the line with its dividend history, null when not read (no Dividende tab).
 */
export default function LineSheetModal({ line, dividend, state, set, accountName, actions, subtitle, peerStore, onClose }: {
  line: LineDividend; dividend: LineDividend | null; state: AppState; set: (fn: (p: AppState) => AppState) => void;
  accountName: string; actions?: ReactNode; subtitle?: string; peerStore?: PeerStore; onClose: () => void;
}) {
  const [tab, setTab] = useState<SheetTab>('risque');
  const shown: SheetTab = tab === 'dividende' && dividend ? 'dividende' : 'risque';
  return (
    <Modal open onClose={onClose} title={line.name} maxWidth="max-w-[min(1480px,96vw)]">
      <p className="-mt-2 mb-2 text-[13px] text-ink-muted">{subtitle ?? `${accountName} · ${line.qty.toLocaleString('fr-FR')} part${line.qty > 1 ? 's' : ''} · PRU ${eur(line.avgCost)} · cours ${eur(line.price)}`}</p>
      <div className="flex flex-wrap items-start justify-between gap-2"><SheetTabs tab={shown} onTab={setTab} noDividend={!dividend} />{actions}</div>
      {shown === 'dividende' && dividend ? <DividendSheet key="d" line={dividend} set={set} /> : <RiskSheet key="r" line={line} state={state} set={set} peerStore={peerStore} />}
      <div className="mt-3 flex justify-end"><button onClick={onClose} className="btn-primary">Terminé</button></div>
    </Modal>
  );
}
