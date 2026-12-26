import GlideBox from '@/components/GlideBox';
import { useEffect, useState } from 'react';
import type { AppState, BrokerEnvelope, DividendPayment } from '@/types';
import { newDividends, upcomingDividends, type FoundDividend, type UpcomingDividend } from '@/dividendsAuto';
import { fetchDividendHistory } from '@/dividendStats';
import { eur, uid } from '@/format';
import { Modal, RowMenu } from '@/components/ui';
import { SortTh, useSort } from '@/components/SortHeader';

export interface DividendTarget { envelopeId: string; ticker: string; name: string }

const dateFr = (iso: string) => iso.split('-').reverse().join('/');

/** "+ Dividende" form: the net amount goes into the account's cash. */
export function DividendForm({ target, lines, envOf, onClose, set }: {
  target: DividendTarget | null;
  lines: DividendTarget[];
  envOf: (id: string) => BrokerEnvelope | undefined;
  onClose: () => void;
  set: (fn: (p: AppState) => AppState) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [pick, setPick] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const open = !!target;
  const line = target && target.ticker ? target : lines.find((l) => `${l.envelopeId}|${l.ticker}` === pick);
  const env = line ? envOf(line.envelopeId) : undefined;
  const save = () => {
    const v = Number(amount.replace(/\s/g, '').replace(',', '.'));
    if (!line) { setError('Choisis la ligne qui a versé le dividende.'); return; }
    if (!(v > 0)) { setError('Indique le montant net reçu.'); return; }
    const d: DividendPayment = { id: uid(), date: date || today, envelopeId: line.envelopeId, ticker: line.ticker, name: line.name, amount: +v.toFixed(2) };
    set((p) => ({
      ...p,
      dividends: [...(p.dividends ?? []), d],
      brokerEnvelopes: p.brokerEnvelopes.map((e) => (e.id === d.envelopeId ? { ...e, cash: +(e.cash + d.amount).toFixed(2) } : e)),
    }));
    setAmount(''); setPick(''); setError(null); onClose();
  };
  return (
    <Modal open={open} onClose={() => { setError(null); onClose(); }} title="Ajouter un dividende" maxWidth="max-w-sm">
      <div className="flex flex-col gap-3.5">
        {target && target.ticker ? (
          <p className="text-sm text-ink"><strong className="font-semibold">{target.name}</strong> · {envOf(target.envelopeId)?.name}</p>
        ) : (
          <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Ligne</span>
            <select value={pick} onChange={(e) => { setPick(e.target.value); setError(null); }} className="input-base w-full">
              <option value="">Choisir…</option>
              {lines.map((l) => <option key={`${l.envelopeId}|${l.ticker}`} value={`${l.envelopeId}|${l.ticker}`}>{l.name} · {envOf(l.envelopeId)?.name}</option>)}
            </select></label>
        )}
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Date</span>
            <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className="input-base w-full" /></label>
          <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Montant net reçu ({env?.currency === 'USD' ? '$' : '€'})</span>
            <input inputMode="decimal" autoFocus value={amount} onChange={(e) => { setAmount(e.target.value.replace(/[^\d.,\s]/g, '')); setError(null); }} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} placeholder="0" className="input-base num w-full text-right" /></label>
        </div>
        <p className="text-xs text-ink-muted">Le montant crédité sur ton compte, après prélèvements. Il s’ajoute aux liquidités du compte.</p>
        {error && <p className="text-sm text-accent-red">{error}</p>}
        <div className="flex justify-end gap-2">
          <button onClick={() => { setError(null); onClose(); }} className="btn-ghost">Annuler</button>
          <button onClick={save} className="btn-primary">Ajouter</button>
        </div>
      </div>
    </Modal>
  );
}

/** Dividends received: total per year, then each payment of the chosen year. */
export function DividendsCard({ state, dividends, envOf, onAdd, set }: {
  state: AppState;
  dividends: DividendPayment[];
  envOf: (id: string) => BrokerEnvelope | undefined;
  onAdd: () => void;
  set: (fn: (p: AppState) => AppState) => void;
}) {
  const { found, upcoming, status, search } = useFoundDividends(state);
  const [finder, setFinder] = useState(false);
  const now = new Date().getFullYear();
  const years = [...new Set([now, ...dividends.map((d) => Number(d.date.slice(0, 4)))])].sort((a, b) => b - a);
  const [year, setYear] = useState(now);
  // Dollar accounts: amounts in dollars, converted at the account's rate for the totals.
  const inEur = (d: DividendPayment) => { const e = envOf(d.envelopeId); return e?.currency === 'USD' && e.fxRate ? d.amount / e.fxRate : d.amount; };
  const totalOf = (y: number) => dividends.filter((d) => d.date.startsWith(String(y))).reduce((s, d) => s + inEur(d), 0);
  const list = dividends.filter((d) => d.date.startsWith(String(year))).sort((a, b) => b.date.localeCompare(a.date));
  const byLine = new Map<string, number>();
  for (const d of list) byLine.set(d.name, (byLine.get(d.name) ?? 0) + inEur(d));
  const max = Math.max(...years.map(totalOf), 1);
  const remove = (d: DividendPayment) => set((p) => ({
    ...p,
    dividends: (p.dividends ?? []).filter((x) => x.id !== d.id),
    brokerEnvelopes: p.brokerEnvelopes.map((e) => (e.id === d.envelopeId ? { ...e, cash: +(e.cash - d.amount).toFixed(2) } : e)),
  }));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Dividendes reçus</h2>
        <span className="flex gap-3">
          <button onClick={() => { setFinder(true); void search(true); }} className="text-[13px] font-semibold text-brand hover:underline">Chercher</button>
          <button onClick={onAdd} className="text-[13px] font-semibold text-brand hover:underline">+ Ajouter</button>
        </span>
      </div>
      {found && found.length > 0 && !finder && (
        <button onClick={() => setFinder(true)} className="mt-2 flex w-full items-center justify-between gap-2 rounded-lg border border-gain/30 bg-gain/10 px-3 py-2 text-left text-[13px] text-ink">
          <span><span className="font-semibold text-gain">{found.length} dividende{found.length > 1 ? 's' : ''} trouvé{found.length > 1 ? 's' : ''}</span> depuis tes achats, à vérifier avant de les ajouter.</span>
          <span className="font-semibold text-brand">Voir</span>
        </button>
      )}
      <DividendsFinder open={finder} onClose={() => setFinder(false)} found={found} status={status} search={search} envOf={envOf} set={set} />
      {!dividends.length ? (
        <p className="mt-2 text-[13px] text-ink-muted">Aucun dividende noté. Ajoute-les depuis le menu ⋯ d’une ligne ou ici : ils s’ajoutent aux liquidités du compte.</p>
      ) : (
        <>
          <div className="num mt-3 space-y-1.5 text-[13px]">
            {years.map((y) => (
              <button key={y} onClick={() => setYear(y)} className={`grid w-full grid-cols-[48px_minmax(0,1fr)_90px] items-center gap-3 rounded-md px-1 py-0.5 text-left ${y === year ? 'bg-bg-hover' : 'hover:bg-bg-hover'}`}>
                <span className={y === year ? 'font-semibold text-ink' : 'text-ink-muted'}>{y}</span>
                <span className="h-2 rounded bg-line-soft"><span className="block h-2 rounded bg-gain" style={{ width: `${(totalOf(y) / max) * 100}%` }} /></span>
                <span className="text-right text-ink">{eur(totalOf(y))}</span>
              </button>
            ))}
          </div>
          {list.length > 0 && (
            <>
              <div className="mt-3 text-[12.5px] text-ink-muted">En {year}, par ligne : {[...byLine].sort((a, b) => b[1] - a[1]).map(([n, v]) => `${n} ${eur(v)}`).join(' · ')}</div>
              <ul className="num mt-2 divide-y divide-line border-t border-line text-[13px]">
                {list.map((d) => (
                  <li key={d.id} className="flex items-center gap-3 py-1.5">
                    <span className="w-[82px] text-ink-muted">{dateFr(d.date)}</span>
                    <span className="min-w-0 flex-1 truncate text-ink">{d.name} <span className="text-ink-muted">· {envOf(d.envelopeId)?.name}</span></span>
                    <span className="text-gain">+{envOf(d.envelopeId)?.currency === 'USD' ? `${d.amount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} $` : eur(d.amount)}</span>
                    <RowMenu label={`Plus d’actions pour le dividende du ${dateFr(d.date)}`} items={[{ label: 'Supprimer', danger: true, onClick: () => remove(d) }]} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {upcoming && upcoming.length > 0 && <Upcoming list={upcoming} envOf={envOf} />}
    </div>
  );
}

const fmtAmt = (v: number, ccy: string | null) => (ccy && ccy !== 'EUR' ? `${v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} ${ccy === 'USD' ? '$' : ccy}` : eur(v));

/**
 * Dividends found by the app (Yahoo Finance), shown for approval: the amount found is gross; what
 * reaches the account can be lower (tax kept abroad), so it can be corrected before adding.
 */
export function useFoundDividends(state: AppState) {
  const [found, setFound] = useState<FoundDividend[] | null>(null);
  const [upcoming, setUpcoming] = useState<UpcomingDividend[] | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const search = async (force = false) => {
    setStatus('loading');
    try {
      // Same 10-year history as « Analyse des titres » (kept 30 minutes): the found ones start at each purchase,
      // the coming ones use the last 12 months even for a line bought recently.
      const r = await fetchDividendHistory(state, force);
      setFound(newDividends(state, r));
      setUpcoming(upcomingDividends(state, r));
      setStatus('idle');
    } catch { setStatus('error'); }
  };
  // At each opening of the page, quietly, when there are lines (the history is kept in memory meanwhile).
  useEffect(() => {
    if (state.brokerOrders.length) void search();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // What was added or set aside meanwhile disappears from the list.
  const pending = found ? found.filter((f) => !(state.dividendsIgnored ?? []).includes(f.key) && !(state.dividends ?? []).some((d) => d.exDate === f.exDate && d.ticker === f.ticker && d.envelopeId === f.envelopeId)) : null;
  return { found: pending, upcoming, status, search };
}

export function DividendsFinder({ open, onClose, found, status, search, envOf, set }: {
  open: boolean; onClose: () => void; found: FoundDividend[] | null; status: 'idle' | 'loading' | 'error'; search: () => void;
  envOf: (id: string) => BrokerEnvelope | undefined; set: (fn: (p: AppState) => AppState) => void;
}) {
  const [keep, setKeep] = useState<Record<string, boolean>>({});
  const [amount, setAmount] = useState<Record<string, string>>({});
  const { sort, toggle, apply } = useSort('dividendes-trouves', { name: 'text', date: 'number', per: 'number', qty: 'number', amount: 'number' }, null);
  const list = found ?? [];
  const rows = apply(list, (f, k) => k === 'name' ? f.name : k === 'date' ? f.exDate : k === 'per' ? f.perShare : k === 'qty' ? f.qty : f.convert ? null : f.gross);
  const kept = (f: FoundDividend) => keep[f.key] ?? true;
  const valueOf = (f: FoundDividend) => {
    const raw = amount[f.key];
    if (raw !== undefined) return Number(raw.replace(',', '.')) || 0;
    return f.convert ? 0 : f.gross;
  };
  const chosen = list.filter(kept);
  const missing = chosen.some((f) => !(valueOf(f) > 0));
  const add = () => {
    const ds: DividendPayment[] = chosen.map((f) => ({ id: uid(), date: f.exDate, envelopeId: f.envelopeId, ticker: f.ticker, name: f.name, amount: +valueOf(f).toFixed(2), exDate: f.exDate, perShare: f.perShare, qty: f.qty }));
    const skipped = list.filter((f) => !kept(f)).map((f) => f.key);
    set((p) => ({
      ...p,
      dividends: [...(p.dividends ?? []), ...ds],
      dividendsIgnored: [...(p.dividendsIgnored ?? []), ...skipped],
      brokerEnvelopes: p.brokerEnvelopes.map((e) => {
        const plus = ds.filter((d) => d.envelopeId === e.id).reduce((s, d) => s + d.amount, 0);
        return plus ? { ...e, cash: +(e.cash + plus).toFixed(2) } : e;
      }),
    }));
    onClose();
  };
  const total = chosen.reduce((s, f) => s + valueOf(f), 0);
  return (
    <Modal open={open} onClose={onClose} title={status === 'loading' ? 'Recherche des dividendes…' : list.length ? `${list.length} dividende${list.length > 1 ? 's' : ''} trouvé${list.length > 1 ? 's' : ''}` : 'Dividendes'} maxWidth="max-w-3xl">
      {status === 'loading' ? <p className="py-6 text-center text-sm text-ink-muted">Recherche chez Yahoo Finance des dividendes versés depuis tes achats…</p>
        : status === 'error' ? (
          <div className="py-4 text-sm text-ink">Yahoo Finance n’a pas répondu (connexion internet ?). <button onClick={search} className="font-semibold text-brand hover:underline">Réessayer</button></div>
        ) : !list.length ? (
          <p className="py-4 text-sm text-ink-muted">Aucun nouveau dividende : tout ce qu’ont versé tes lignes depuis leur achat est déjà noté. Les ETF capitalisants ne versent rien, c’est normal.</p>
        ) : (
          <div>
            <p className="text-[13px] text-ink-muted">Chaque versement de l’année compte (trimestriel, acompte et solde…). Date = détachement, d’après Yahoo ; il faut avoir les actions la veille. Montant = dividende brut × actions détenues : corrige-le si ton relevé indique moins (impôt retenu à l’étranger).</p>
            <div className="mt-3 max-h-[420px] overflow-y-auto">
              <GlideBox order={rows.map((f) => f.key).join()}>
              <table className="num w-full text-[13px]">
                <thead className="sticky top-0 bg-bg-card text-xs text-ink-muted"><tr><th className="w-8" /><SortTh k="name" label="Ligne" sort={sort} onSort={toggle} className="py-1.5 text-left font-normal" /><SortTh k="date" label="Détaché le" sort={sort} onSort={toggle} className="py-1.5 text-left font-normal" />
                  <SortTh k="per" label="Par action" sort={sort} onSort={toggle} right className="py-1.5 text-right font-normal" /><SortTh k="qty" label="Actions" sort={sort} onSort={toggle} right className="py-1.5 text-right font-normal" />
                  <SortTh k="amount" label="Montant reçu" sort={sort} onSort={toggle} right className="py-1.5 pr-2 text-right font-normal" /></tr></thead>
                <tbody>
                  {rows.map((f) => {
                    const env = envOf(f.envelopeId);
                    const unit = env?.currency === 'USD' ? '$' : '€';
                    return (
                      <tr key={f.key} data-glide={f.key} className={`border-t border-line ${kept(f) ? 'text-ink' : 'text-ink-faint'}`}>
                        <td className="py-2"><input type="checkbox" aria-label={`Garder ${f.name} du ${dateFr(f.exDate)}`} checked={kept(f)} onChange={(e) => setKeep({ ...keep, [f.key]: e.target.checked })} className="h-4 w-4 accent-brand" /></td>
                        <td className="py-2">{f.name} <span className="text-xs text-ink-muted">· {env?.name}</span>
                          {f.convert && <div className="text-xs text-accent-amber">versé en {f.currency} : indique le montant reçu en {unit}</div>}</td>
                        <td className="py-2">{dateFr(f.exDate)}</td>
                        <td className="py-2 text-right">{fmtAmt(f.perShare, f.currency)}</td>
                        <td className="py-2 text-right">{f.qty.toLocaleString('fr-FR')}</td>
                        <td className="py-2 pr-2 text-right whitespace-nowrap">
                          <input inputMode="decimal" disabled={!kept(f)} aria-label={`Montant reçu pour ${f.name} du ${dateFr(f.exDate)}`} value={amount[f.key] ?? (f.convert ? '' : f.gross.toFixed(2).replace('.', ','))}
                            onChange={(e) => setAmount({ ...amount, [f.key]: e.target.value })} className="input-base w-24 px-2 py-1 text-right text-[13px]" /> {unit}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </GlideBox>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
              <span className="text-[13px] text-ink">{chosen.length ? <>Total : <span className="font-semibold">{eur(total)}</span> ajouté aux liquidités</> : 'Rien de coché.'}{list.length > chosen.length && <span className="text-ink-muted"> · les décochés ne seront plus proposés</span>}</span>
              <div className="flex gap-2">
                <button onClick={onClose} className="btn-ghost">Plus tard</button>
                <button onClick={add} disabled={missing} className="btn-primary disabled:opacity-40">{chosen.length ? `Ajouter ${chosen.length > 1 ? `les ${chosen.length}` : 'le dividende'}` : 'Valider'}</button>
              </div>
            </div>
          </div>
        )}
    </Modal>
  );
}

const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** The next 12 months, estimated from the last 12: month by month. */
function Upcoming({ list, envOf }: { list: UpcomingDividend[]; envOf: (id: string) => BrokerEnvelope | undefined }) {
  const [open, setOpen] = useState(false);
  const eurOf = (u: UpcomingDividend) => { const e = envOf(u.envelopeId); return e?.currency === 'USD' && e.fxRate ? u.amount / e.fxRate : u.amount; };
  const total = list.reduce((s, u) => s + eurOf(u), 0);
  const shown = open ? list : list.slice(0, 4);
  return (
    <div className="mt-4 border-t border-line pt-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-semibold text-ink">À venir sur 12 mois <span className="font-normal text-ink-muted">· estimé</span></span>
        <span className="num text-[13px] font-semibold text-gain">≈ {eur(total)}</span>
      </div>
      <ul className="num mt-1.5 space-y-1 text-[13px]">
        {shown.map((u) => (
          <li key={`${u.ticker}-${u.month}-${u.perShare}`} className="flex items-center gap-3">
            <span className="w-[104px] shrink-0 whitespace-nowrap text-ink-muted">vers {MONTHS_SHORT[Number(u.month.slice(5, 7)) - 1]} {u.month.slice(0, 4)}</span>
            <span className="min-w-0 flex-1 truncate text-ink">{u.name} <span className="text-ink-muted">· {u.qty.toLocaleString('fr-FR')} × {fmtAmt(u.perShare, u.currency)}</span></span>
            <span className="text-ink">≈ {fmtAmt(u.amount, u.currency)}</span>
          </li>
        ))}
      </ul>
      {list.length > 4 && <button onClick={() => setOpen(!open)} className="mt-1 text-[13px] font-semibold text-brand hover:underline">{open ? 'Réduire' : `Voir les ${list.length}`}</button>}
      <p className="mt-1.5 text-xs text-ink-muted">Les versements des 12 derniers mois reconduits un an plus tard, avec tes actions d’aujourd’hui : une société peut changer ou supprimer son dividende.</p>
    </div>
  );
}
