import { useEffect, useState } from 'react';
import type { AppState, BrokerEnvelope, Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { Modal, DecimalInput, toDot } from '@/components/ui';
import { brokerFee, freeEtfPurchase } from '@/fees';
import { isFund } from '@/exposure';
import { isTtfSubject, TTF_RATE } from '@/data/ttf2026';
import { fetchDividendHistory, lineDividends } from '@/dividendStats';
import { keyOf } from '@/recap';
import { eur, fr, isoLocal } from '@/format';

/** What buying `amount` € more of a line would change: shares, fees, PRU, weight, cash, yearly dividend. */
export function simulate(p: ComputedPosition, env: BrokerEnvelope, h: Holding | undefined, state: AppState, amount: number, stocks: number) {
  if (!(p.price > 0) || !(amount > 0)) return null;
  const profile = env.brokerId ? state.brokerFeeProfiles[env.brokerId] : null;
  const cost = (n: number) => {
    const gross = n * p.price;
    const fee = brokerFee(profile, gross, { etf: freeEtfPurchase(profile, { etf: isFund(h), name: h?.name ?? p.name, date: isoLocal(), amount: gross }), envKind: env.kind });
    const ttf = env.kind !== 'Assurance Vie' && env.kind !== 'PER' && isTtfSubject(p.isin ?? h?.isin) ? (gross * (profile?.ttfRate ?? TTF_RATE)) / 100 : 0;
    return { gross, fee, ttf, total: gross + fee + ttf };
  };
  let n = Math.floor(amount / p.price);
  while (n > 0 && cost(n).total > amount) n--;
  if (n <= 0) return { shares: 0 } as const;
  const c = cost(n);
  const qty = p.qty + n;
  return {
    shares: n, ...c,
    pru: { before: p.avgCost, after: (p.avgCost * p.qty + c.total) / qty },
    weight: { before: stocks > 0 ? (p.value / stocks) * 100 : 0, after: ((p.value + c.gross) / (stocks + c.gross)) * 100 },
    qty: { before: p.qty, after: qty },
    cash: { before: env.cash, after: env.cash - c.total },
  };
}

const arrow = <span className="px-1.5 text-ink-faint">→</span>;

/** « Et si je renforce ? »: a simulation only, nothing is saved until an order is placed. */
export default function ReinforceSim({ p, env, holding, state, stocks, onOrder, onClose }: {
  p: ComputedPosition; env: BrokerEnvelope; holding: Holding | undefined; state: AppState; stocks: number; onOrder: () => void; onClose: () => void;
}) {
  const [raw, setRaw] = useState('500');
  const [perShare, setPerShare] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    fetchDividendHistory(state).then((r) => { if (live) setPerShare(lineDividends(state, r).find((l) => l.key === keyOf(p))?.perShare12 ?? null); }).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.ticker, p.envelopeId]);
  const amount = Number(toDot(raw));
  const res = simulate(p, env, holding, state, amount, stocks);
  const sim = res && 'pru' in res ? res : null;
  const usd = env.currency === 'USD';
  const tile = 'rounded-lg bg-bg-hover px-3 py-2';
  return (
    <Modal side open onClose={onClose} title={`Et si je renforce ${p.name} ?`} maxWidth="max-w-2xl">
      <p className="-mt-2 text-[13px] text-ink-muted">{env.name} · cours {eur(p.price)}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-[13px] text-ink">Montant
          <DecimalInput value={raw} onChange={(e) => setRaw(e.target.value)} className="input-base num w-28 text-right font-medium" aria-label="Montant à investir en euros" autoFocus /> €</label>
        {sim && <span className="num text-[13px] text-ink-muted">soit <b className="text-ink">{sim.shares} part{sim.shares > 1 ? 's' : ''}</b> ({eur(sim.gross)}) · frais {eur(sim.fee)}{sim.ttf > 0 ? ` · taxe sur les transactions ${eur(sim.ttf)}` : ''}</span>}
      </div>
      {res && !sim && <p className="mt-3 text-[13px] text-ink-muted">Ce montant ne suffit pas pour une part avec les frais.</p>}
      {sim && (
        <div className="num mt-3 grid gap-2 sm:grid-cols-2">
          <div className={tile} title="Prix de revient moyen par part, frais compris"><div className="text-xs text-ink-muted">PRU</div><div className="text-[17px] font-medium text-ink">{eur(sim.pru.before)}{arrow}{eur(sim.pru.after)}</div>
            <div className="text-xs text-ink-muted">{sim.pru.after <= sim.pru.before ? '−' : '+'}{fr(Math.abs((sim.pru.after / sim.pru.before - 1) * 100), 1)}&nbsp;% (frais compris)</div></div>
          <div className={tile} title="Poids de la ligne parmi les titres de ce compte"><div className="text-xs text-ink-muted">Poids dans {env.name}</div><div className="text-[17px] font-medium text-ink">{fr(sim.weight.before, 1)}&nbsp;%{arrow}{fr(sim.weight.after, 1)}&nbsp;%</div></div>
          <div className={tile}><div className="text-xs text-ink-muted">Parts</div><div className="text-[17px] font-medium text-ink">{sim.qty.before.toLocaleString('fr-FR')}{arrow}{sim.qty.after.toLocaleString('fr-FR')}</div>
            {!usd && <div className={`text-xs ${sim.cash.after < 0 ? 'text-accent-red' : 'text-ink-muted'}`}>espèces du compte : {eur(sim.cash.before, 0)} → {eur(sim.cash.after, 0)}{sim.cash.after < 0 ? ' (il faudra verser avant)' : ''}</div>}</div>
          <div className={tile} title="Dividendes des 12 derniers mois par part (Yahoo Finance) × nombre de parts"><div className="text-xs text-ink-muted">Dividende par an</div>
            {perShare === null ? <div className="text-[13px] text-ink-muted">Lecture…</div> : perShare > 0
              ? <><div className="text-[17px] font-medium text-ink">{eur(perShare * sim.qty.before)}{arrow}{eur(perShare * sim.qty.after)}</div><div className="text-xs text-ink-muted">+{eur(perShare * sim.shares)} (dividendes des 12 derniers mois)</div></>
              : <div className="text-[13px] text-ink-muted">pas de dividende versé ces 12 derniers mois</div>}</div>
        </div>
      )}
      <div className="mt-4 win-foot flex-wrap justify-between">
        <span className="text-[11.5px] text-ink-faint">Simulation seulement : rien n’est enregistré tant que tu ne passes pas l’ordre.</span>
        <div className="flex gap-2"><button onClick={onClose} className="btn border border-line bg-bg-card text-ink">Fermer</button><button onClick={onOrder} className="btn-primary">Passer un ordre</button></div>
      </div>
    </Modal>
  );
}
