import { useState, type ReactNode } from 'react';
import type { AppState } from '@/types';
import type { LineDividend, Tone } from '@/dividendStats';
import { tagsFor } from '@/dividendStats';
import { Modal, DecimalInput, toDot } from '@/components/ui';
import { eur, fr } from '@/format';

export const toneCls: Record<Tone, string> = { ok: 'bg-gain/15 text-gain', mid: 'bg-bg-hover text-ink-muted', warn: 'bg-warn-bg text-accent-amber' };
const pct = (v: number | null, d = 1) => (v === null ? '—' : `${fr(v, d)}\u00a0%`);

/** "Ce dividende est-il intéressant ?": yields, regularity, growth, total return, net, payout typed by hand. */
export default function DividendSheet({ line, accountName, onClose, set, tabs, actions }: {
  line: LineDividend; accountName: string; onClose: () => void; set: (fn: (p: AppState) => AppState) => void; tabs?: ReactNode; actions?: ReactNode;
}) {
  const [payout, setPayout] = useState(line.payoutRatio !== null ? String(line.payoutRatio).replace('.', ',') : '');
  const typed = payout.trim() ? Number(toDot(payout)) : null;
  const payoutRatio = typed !== null && Number.isFinite(typed) && typed >= 0 && typed < 1000 ? typed : null;
  const tags = tagsFor({ ...line, payoutRatio });
  const savePayout = () => set((p) => ({
    ...p,
    holdings: p.holdings.map((h) => (h.ticker === line.ticker && h.envelopeId === line.envelopeId ? { ...h, payoutRatio: payoutRatio ?? undefined } : h)),
  }));
  const yearly = line.qty * line.perShare12;
  const max = Math.max(...line.years.map((y) => y.amount), line.thisYear, 1e-9);
  const pea = line.kind === 'PEA' || line.kind === 'PEA-PME';
  const none = line.perShare12 <= 0 && !line.years.some((y) => y.amount > 0);
  const cur = new Date().getFullYear();
  return (
    <Modal open onClose={onClose} title={line.name} maxWidth="max-w-lg">
      <p className="-mt-2 text-[13px] text-ink-muted">{accountName} · {line.qty.toLocaleString('fr-FR')} part{line.qty > 1 ? 's' : ''} · Ce dividende est-il intéressant ?</p>
      {(tabs || actions) && <div className="mt-3 flex flex-wrap items-start justify-between gap-2">{tabs}{actions}</div>}
      {none ? (
        <p className="mt-4 rounded-lg bg-bg-hover px-3 py-3 text-[13px] text-ink-muted">Aucun dividende versé ces 10 dernières années d’après Yahoo Finance. Si c’est un ETF capitalisant, c’est normal : il réinvestit ses dividendes dans son cours.</p>
      ) : (
        <>
          {tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{tags.map((t) => <span key={t.label} title={t.hint} className={`rounded-full px-2.5 py-1 text-xs font-medium ${toneCls[t.tone]}`}>{t.label}</span>)}</div>}
          <div className="num mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-bg-hover px-3 py-2" title="Dividendes des 12 derniers mois ÷ cours actuel">
              <div className="text-xs text-ink-muted">Rendement au cours</div><div className="text-[17px] font-semibold text-ink">{pct(line.yieldPct)}</div>
              <div className="text-xs text-ink-muted">{eur(line.perShare12)} ÷ {eur(line.price)}</div></div>
            <div className="rounded-lg bg-bg-hover px-3 py-2" title="Dividendes des 12 derniers mois ÷ ton prix de revient (PRU)">
              <div className="text-xs text-ink-muted">Sur ton prix d’achat</div><div className="text-[17px] font-semibold text-ink">{pct(line.yocPct)}</div>
              <div className="text-xs text-ink-muted">{eur(line.perShare12)} ÷ {eur(line.avgCost)} (PRU)</div></div>
            <div className="rounded-lg bg-bg-hover px-3 py-2" title={pea ? 'Dans un PEA, les dividendes restent dans le plan : l’impôt ne se paie qu’au retrait' : 'Après la flat tax de ce compte (impôt + prélèvements sociaux), sans compter une retenue à l’étranger'}>
              <div className="text-xs text-ink-muted">Reçu par an (actions d’aujourd’hui)</div><div className="text-[17px] font-semibold text-ink">{eur(yearly)}</div>
              <div className="text-xs text-ink-muted">{pea ? 'PEA : pas d’impôt tant que tu ne retires pas' : `net ≈ ${eur(yearly * line.netFactor)} après flat tax`}</div></div>
            <div className="rounded-lg bg-bg-hover px-3 py-2" title="(valeur actuelle + dividendes notés dans l’appli − prix payé) ÷ prix payé">
              <div className="text-xs text-ink-muted">Rendement total</div>
              <div className={`text-[17px] font-semibold ${line.totalReturnPct === null ? 'text-ink' : line.totalReturnPct >= 0 ? 'text-gain' : 'text-accent-red'}`}>{line.totalReturnPct === null ? '—' : `${line.totalReturnPct >= 0 ? '+' : ''}${fr(line.totalReturnPct, 1)}\u00a0%`}</div>
              <div className="text-xs text-ink-muted">cours + {eur(line.received)} de dividendes notés</div></div>
          </div>
          {line.years.length > 0 && (
            <div className="mt-4">
              <div className="text-xs text-ink-muted">Dividende par action, année par année{line.toEur === 1 ? '' : ' (devise de cotation)'}</div>
              <div className="mt-1.5 flex h-16 items-end gap-1" role="img" aria-label="Dividende par action par année">
                {line.years.map((y) => <div key={y.year} title={`${y.year} : ${fr(y.amount, 2)}`} className="flex-1 rounded-t-sm bg-brand/70" style={{ height: `${Math.max(2, (y.amount / max) * 100)}%` }} />)}
                {line.thisYear > 0 && <div title={`${cur} (en cours) : ${fr(line.thisYear, 2)}`} className="flex-1 rounded-t-sm bg-brand/25" style={{ height: `${Math.max(2, (line.thisYear / max) * 100)}%` }} />}
              </div>
              <div className="num mt-0.5 flex justify-between text-[11px] text-ink-faint"><span>{line.years[0].year}</span><span>{line.thisYear > 0 ? `${cur} (en cours)` : line.years[line.years.length - 1].year}</span></div>
            </div>
          )}
        </>
      )}
      <div className="mt-4 border-t border-line pt-3">
        <label className="block" title="Part du bénéfice que la société reverse en dividende. On la trouve sur la fiche du titre chez Boursorama ou Zonebourse (taux de distribution).">
          <span className="text-[13px] text-ink">Taux de distribution <span className="text-xs text-ink-muted">· à remplir toi-même (Boursorama, Zonebourse…)</span></span>
          <div className="mt-1.5 flex items-center gap-2">
            <DecimalInput value={payout} onChange={(e) => setPayout(e.target.value)} onBlur={savePayout} placeholder="—" className="input-base num w-20 text-right" aria-label="Taux de distribution en %" />
            <span className="text-sm text-ink-muted">%</span>
            {payoutRatio !== null && <span className="text-xs text-ink-muted">{payoutRatio <= 70 ? 'moins de 70 % : de la marge' : payoutRatio <= 100 ? 'entre 70 et 100 % : peu de marge' : 'plus de 100 % : plus que le bénéfice'}</span>}
          </div>
        </label>
      </div>
      <p className="mt-3 text-[11.5px] text-ink-faint">Calculé avec l’historique des dividendes de Yahoo Finance, ton PRU et ton compte. Règles affichées au survol des étiquettes : ni avis ni conseil.</p>
      <div className="mt-3 flex justify-end"><button onClick={() => { savePayout(); onClose(); }} className="btn-primary">Terminé</button></div>
    </Modal>
  );
}
