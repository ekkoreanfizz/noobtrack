import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppState, SavingsAccount, SavingsDeposit } from '@/types';
import { eur, eur0, uid } from '@/format';
import { Modal, RowMenu } from '@/components/ui';
import { SAVINGS_PRESETS } from '@/defaults';
import { appliedRates, livretRate } from '@/rates';
import { getMonthData, savedInMonth } from '@/budgetPlan';
import { QUICK_ACTION_EVENT } from '@/components/Sidebar';
import SavingsYears from '@/components/SavingsYears';
import { isStateSet, LIVRET_JEUNE_CEILING, PEL_CEILING, pelEnd, pelRate } from '@/savingsRules';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dateFr = (iso: string) => iso.split('-').reverse().join('/');
/** "1er août 2026" from 2026-08-01. */
const longDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d === 1 ? '1ᵉʳ' : d} ${MONTHS[m - 1]} ${y}`;
};
/** 1.7 → "1,7", 2.25 → "2,25" (no trailing zero). */
const pct = (v: number) => String(+v.toFixed(2)).replace('.', ',');
const toNum = (v: string) => Number(String(v).replace(/\s/g, '').replace(',', '.'));
const interestOf = (a: SavingsAccount) => ((a.ceiling > 0 ? Math.min(a.balance, a.ceiling) : a.balance) * a.rate) / 100;
const REGULATED = ['livretA', 'ldds', 'lep', 'livretJeune'];

type MoveForm = { accountId: string; side: 'in' | 'out'; amount: string; date: string };
type EditForm = { id: string | null; presetKey: string; name: string; rate: string; ceiling: string; balance: string; openedOn: string };

export default function Savings({ state, set, year }: { state: AppState; set: (fn: (p: AppState) => AppState) => void; year: number }) {
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const accounts = state.savingsAccounts;
  const [move, setMove] = useState<MoveForm | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [edit, setEdit] = useState<EditForm | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<SavingsAccount | null>(null);
  const [showAllMoves, setShowAllMoves] = useState(false);
  const [undo, setUndo] = useState<{ label: string; restore: () => void } | null>(null);
  const undoTimer = useRef<number>();
  useEffect(() => () => window.clearTimeout(undoTimer.current), []);
  // Shortcuts from the "+" sheet and the first steps guide.
  useEffect(() => {
    const on = (e: Event) => {
      const a = (e as CustomEvent).detail;
      if (a === 'addSavings' || (a === 'deposit' && !state.savingsAccounts.length)) openAdd();
      else if (a === 'deposit') openMove(state.savingsAccounts[0].id, 'in');
    };
    window.addEventListener(QUICK_ACTION_EVENT, on);
    return () => window.removeEventListener(QUICK_ACTION_EVENT, on);
  });

  const total = accounts.reduce((s, a) => s + a.balance, 0);
  const interest = accounts.reduce((s, a) => s + interestOf(a), 0);
  const rates = useMemo(() => appliedRates(), []);

  // Regulated accounts compared with the official rates.
  const official = accounts.filter((a) => a.presetKey && livretRate(rates, a.presetKey));
  const outdated = official.filter((a) => livretRate(rates, a.presetKey!)!.rate !== a.rate);
  const applyOfficial = () => set((p) => ({
    ...p,
    savingsAccounts: p.savingsAccounts.map((a) => {
      const l = a.presetKey ? livretRate(rates, a.presetKey) : undefined;
      return l ? { ...a, rate: l.rate, ceiling: l.ceiling } : a;
    }),
  }));
  const ratesLine = (() => {
    const byRate = new Map<number, string[]>();
    for (const a of official) byRate.set(livretRate(rates, a.presetKey!)!.rate, [...(byRate.get(livretRate(rates, a.presetKey!)!.rate) ?? []), a.name]);
    const parts = [...byRate].map(([r, names]) => `${names.join(' et ')} à ${pct(r)} %`);
    const since = (rates.livrets as unknown as { livretA?: { since?: string } }).livretA?.since;
    const next = (rates.livrets as unknown as { nextRevision?: string }).nextRevision;
    return `${parts.join(', ')}${since ? ` depuis le ${longDate(since)}` : ''}.${next ? ` Prochaine révision le ${longDate(next)}.` : ''}`;
  })();

  // Budget: what is planned for each account this month (budget lines linked to it).
  const month = year === today.getFullYear() ? today.getMonth() : 11;
  const budgetLines = getMonthData(state, month).budgetSavings ?? [];
  const planFor = (a: SavingsAccount) => {
    const lines = budgetLines.filter((l) => l.target === `savings:${a.id}`);
    if (!lines.length) return null;
    const planned = lines.reduce((s, l) => s + (l.amount || 0), 0);
    const got = savedInMonth(state, `savings:${a.id}`, year, month, today);
    const paid = got?.paid ?? 0;
    const left = Math.max(0, planned - paid);
    const note = left <= 0.005 ? `${MONTHS[month]} : versé` : paid > 0 ? `${MONTHS[month]} : ${eur(paid)} versés, ${eur(left)} à verser` : `${MONTHS[month]} : pas encore versé`;
    return { planned, note, warn: left > 0.005 && year === today.getFullYear() };
  };

  // Newest first; on the same day, the last one recorded first.
  const moves = (state.savingsDeposits ?? []).map((d, i) => ({ d, i })).filter(({ d }) => d.date.startsWith(String(year)))
    .sort((a, b) => b.d.date.localeCompare(a.d.date) || b.i - a.i).map(({ d }) => d);
  const shownMoves = showAllMoves ? moves : moves.slice(0, 4);

  const withUndo = (label: string, fn: () => void) => {
    const { savingsAccounts, savingsDeposits } = state;
    fn();
    window.clearTimeout(undoTimer.current);
    setUndo({ label, restore: () => set((p) => ({ ...p, savingsAccounts, savingsDeposits })) });
    undoTimer.current = window.setTimeout(() => setUndo(null), 7000);
  };

  // ── Versement / retrait ──
  const openMove = (accountId: string, side: 'in' | 'out') => { setMoveError(null); setMove({ accountId, side, amount: '', date: todayIso }); };
  const moveAcc = move ? accounts.find((a) => a.id === move.accountId) : undefined;
  const moveAmount = move ? toNum(move.amount) : 0;
  const overCeiling = move && moveAcc && move.side === 'in' && moveAcc.ceiling > 0 && moveAcc.balance + moveAmount > moveAcc.ceiling;
  const submitMove = () => {
    if (!move || !moveAcc) return;
    if (!(moveAmount > 0)) { setMoveError('Indique un montant.'); return; }
    if (move.side === 'out' && moveAmount > moveAcc.balance + 1e-9) { setMoveError(`Le solde de ${moveAcc.name} est de ${eur(moveAcc.balance)} : impossible de retirer plus.`); return; }
    const signed = move.side === 'in' ? moveAmount : -moveAmount;
    const dep: SavingsDeposit = { id: uid(), date: move.date || todayIso, accountId: moveAcc.id, amount: signed };
    set((p) => ({
      ...p,
      savingsAccounts: p.savingsAccounts.map((a) => (a.id === moveAcc.id ? { ...a, balance: +(a.balance + signed).toFixed(2) } : a)),
      savingsDeposits: [...(p.savingsDeposits ?? []), dep],
    }));
    setMove(null);
  };
  const delMove = (d: SavingsDeposit) => withUndo(`${d.amount >= 0 ? 'Versement' : 'Retrait'} de ${eur(Math.abs(d.amount))} supprimé`, () => set((p) => ({
    ...p,
    savingsAccounts: p.savingsAccounts.map((a) => (a.id === d.accountId ? { ...a, balance: +(a.balance - d.amount).toFixed(2) } : a)),
    savingsDeposits: (p.savingsDeposits ?? []).filter((x) => x.id !== d.id),
  })));

  // ── Ajouter / modifier un livret ──
  const freePresets = SAVINGS_PRESETS.filter((pr) => !accounts.some((a) => a.presetKey === pr.key));
  const openAdd = () => {
    setEditError(null);
    const pr = freePresets[0];
    setEdit(pr ? { id: null, presetKey: pr.key, name: pr.name, rate: String(pr.rate).replace('.', ','), ceiling: String(pr.ceiling), balance: '', openedOn: '' }
      : { id: null, presetKey: '', name: '', rate: '', ceiling: '', balance: '', openedOn: '' });
  };
  const pickPreset = (key: string) => {
    if (!edit) return;
    const pr = SAVINGS_PRESETS.find((x) => x.key === key);
    setEdit(pr ? { ...edit, presetKey: key, name: pr.name, rate: String(pr.rate).replace('.', ','), ceiling: String(pr.ceiling) } : { ...edit, presetKey: '', name: '', rate: '', ceiling: '' });
  };
  const openEdit = (a: SavingsAccount) => { setEditError(null); setEdit({ id: a.id, presetKey: a.presetKey ?? '', name: a.name, rate: String(a.rate).replace('.', ','), ceiling: a.ceiling ? String(a.ceiling) : '', balance: String(a.balance).replace('.', ','), openedOn: a.openedOn ?? '' }); };
  const submitEdit = () => {
    if (!edit) return;
    const official = isStateSet(edit.presetKey) ? livretRate(rates, edit.presetKey) : undefined;
    const isPel = edit.presetKey === 'pel';
    const isJeune = edit.presetKey === 'livretJeune';
    const minJeune = livretRate(rates, 'livretA')?.rate ?? 0;
    // State-set accounts and the PEL: nothing to type, the rules give rate and ceiling.
    const rate = official ? official.rate : isPel ? (pelRate(edit.openedOn) ?? NaN) : toNum(edit.rate);
    const ceiling = official ? official.ceiling : isPel ? PEL_CEILING : isJeune ? LIVRET_JEUNE_CEILING : edit.ceiling.trim() ? toNum(edit.ceiling) : 0;
    const balance = edit.balance.trim() ? toNum(edit.balance) : 0;
    if (!edit.name.trim()) { setEditError('Donne un nom au livret.'); return; }
    if (isPel && !edit.openedOn) { setEditError('Indique la date d’ouverture du PEL : elle fixe son taux.'); return; }
    if (isPel && Number.isNaN(rate)) { setEditError('Date d’ouverture trop ancienne (avant juillet 1985) : vérifie-la.'); return; }
    if (!(rate >= 0) || Number.isNaN(rate)) { setEditError('Le taux doit être un nombre (ex. 1,7).'); return; }
    if (isJeune && rate < minJeune) { setEditError(`Le taux d’un Livret Jeune ne peut pas être sous celui du Livret A (${pct(minJeune)} %).`); return; }
    if (Number.isNaN(ceiling) || Number.isNaN(balance) || balance < 0) { setEditError('Vérifie le plafond et le solde.'); return; }
    const extra = isPel ? { openedOn: edit.openedOn } : {};
    if (edit.id) {
      set((p) => ({ ...p, savingsAccounts: p.savingsAccounts.map((a) => (a.id === edit.id ? { ...a, name: edit.name.trim(), rate, ceiling, balance, ...extra } : a)) }));
    } else {
      const acc: SavingsAccount = { id: uid(), name: edit.name.trim(), rate, ceiling, balance, isPreset: !!edit.presetKey, ...(edit.presetKey ? { presetKey: edit.presetKey } : {}), ...extra };
      set((p) => ({ ...p, savingsAccounts: [...p.savingsAccounts, acc] }));
    }
    setEdit(null);
  };
  const editingOfficial = edit?.presetKey && isStateSet(edit.presetKey) ? livretRate(rates, edit.presetKey) : undefined;

  const card = 'rounded-xl border border-line bg-bg-card';
  const btn = 'rounded-lg border border-line bg-bg-card px-3.5 py-1.5 text-[13px] font-medium text-ink hover:bg-bg-hover disabled:opacity-40';

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-5">
      {/* En-tête */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[13px] text-ink-muted">Épargne disponible · {accounts.length} livret{accounts.length > 1 ? 's' : ''}</div>
          <h1 className="font-display num mt-1 text-[34px] sm:text-[40px] font-semibold leading-tight text-ink">{eur0(total)}</h1>
          {accounts.length > 0 && (
            <div className="num mt-0.5 text-sm text-ink-muted">≈ {eur0(interest)} d’intérêts par an au taux actuel{official.length ? ' · intérêts des livrets réglementés versés au 31 décembre' : ''}</div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={openAdd} className="rounded-lg border border-line bg-bg-card px-4 py-2.5 text-sm font-medium text-ink hover:bg-bg-hover">+ Ajouter un livret</button>
          <button onClick={() => accounts[0] && openMove(accounts[0].id, 'in')} disabled={!accounts.length} className="btn-primary">+ Versement</button>
        </div>
      </div>

      {official.length > 0 && (outdated.length ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-warn-bg px-4 py-3 text-[13px] text-ink">
          <span>{outdated.map((a) => `${a.name} est à ${pct(a.rate)} % dans l’appli, le taux officiel est ${pct(livretRate(rates, a.presetKey!)!.rate)} %`).join(' · ')}.</span>
          <button onClick={applyOfficial} className="font-semibold text-brand hover:underline">Mettre les taux officiels</button>
        </div>
      ) : (
        <div className="rounded-lg bg-bg-hover px-4 py-3 text-[13px] text-ink">Taux réglementés à jour : {ratesLine}</div>
      ))}

      {/* Livrets */}
      {accounts.length === 0 ? (
        <section className={`${card} px-6 py-10 text-center`}>
          <p className="text-ink">Aucun livret pour l’instant.</p>
          <p className="mt-1 text-sm text-ink-muted">Ajoute ton Livret A, LDDS, LEP… avec son solde actuel : les taux officiels sont préremplis.</p>
          <button onClick={openAdd} className="btn-primary mt-4">+ Ajouter un livret</button>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {accounts.map((a) => {
            const fill = a.ceiling > 0 ? Math.min(100, (a.balance / a.ceiling) * 100) : 0;
            const room = a.ceiling > 0 ? a.ceiling - a.balance : null;
            const plan = planFor(a);
            const regulated = a.presetKey && REGULATED.includes(a.presetKey);
            return (
              <section key={a.id} className={`${card} px-5 py-4`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-ink">{a.name}</h2>
                    <div className="num text-[13px] text-ink-muted">{pct(a.rate)} %{regulated ? ' net · réglementé' : a.presetKey === 'pel' ? ` brut${a.openedOn ? ` · ouvert le ${dateFr(a.openedOn)}` : ''}` : ''}</div>
                  </div>
                  <RowMenu label={`Plus d’actions pour ${a.name}`} items={[
                    { label: 'Modifier (nom, taux, plafond, solde)', onClick: () => openEdit(a) },
                    { label: 'Supprimer le livret', danger: true, onClick: () => setToDelete(a) },
                  ]} />
                </div>
                <div className="font-display num mt-2.5 text-[28px] font-semibold text-ink">{eur(a.balance)}</div>
                {a.ceiling > 0 ? (
                  <>
                    <div className="mt-2.5 h-2 overflow-hidden rounded bg-line-soft"><div className="h-2 rounded bg-bar" style={{ width: `${fill}%` }} /></div>
                    <div className="num mt-1.5 flex justify-between text-[12.5px] text-ink-muted">
                      <span>{room! > 0 ? `encore ${eur0(room!)} de place` : 'plafond atteint'}</span><span>plafond {eur0(a.ceiling)}</span>
                    </div>
                  </>
                ) : <div className="mt-2 text-[12.5px] text-ink-muted">Sans plafond</div>}
                <div className="num mt-3.5 grid grid-cols-2 gap-2 border-t border-line pt-3 text-[13px]">
                  <div><div className="text-ink-muted">Intérêts estimés / an</div><div className="font-semibold text-ink">≈ {eur0(interestOf(a))}</div></div>
                  <div>
                    <div className="text-ink-muted">Prévu au budget</div>
                    <div className="font-semibold text-ink">{plan ? `${eur0(plan.planned)} / mois` : '—'}</div>
                    {plan && <div className={`text-xs ${plan.warn ? 'text-accent-amber' : 'text-ink-muted'}`}>{plan.note}</div>}
                  </div>
                </div>
                <div className="mt-3.5 flex gap-2">
                  <button onClick={() => openMove(a.id, 'in')} className={btn}>Verser</button>
                  <button onClick={() => openMove(a.id, 'out')} disabled={a.balance <= 0} className={btn}>Retirer</button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {accounts.length > 0 && (
        <section className={`${card} px-5 py-4`}>
          <SavingsYears accounts={accounts} deposits={state.savingsDeposits ?? []} />
        </section>
      )}

      {/* Mouvements */}
      {accounts.length > 0 && (
        <section className={`${card} px-5 py-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-ink">Mouvements <span className="font-normal text-ink-muted">· {year}</span></h2>
            {moves.length > 4 && <button onClick={() => setShowAllMoves((v) => !v)} className="text-[13px] font-semibold text-brand hover:underline">{showAllMoves ? 'Réduire' : `Tout afficher (${moves.length}) ›`}</button>}
          </div>
          {moves.length === 0 ? <p className="mt-2 border-t border-line pt-3 text-sm text-ink-faint">Aucun versement ni retrait en {year}.</p> : (
            <div className="mt-2.5">
              {shownMoves.map((d) => {
                const acc = accounts.find((a) => a.id === d.accountId);
                const pos = d.amount >= 0;
                return (
                  <div key={d.id} className="num grid grid-cols-[84px_minmax(0,1fr)_auto_28px] items-center gap-3 border-t border-line py-2 text-sm sm:grid-cols-[96px_90px_minmax(0,1fr)_110px_28px]">
                    <span className="text-ink-muted">{dateFr(d.date)}</span>
                    <span className={`hidden text-xs font-semibold sm:inline ${pos ? 'text-gain' : 'text-accent-red'}`}>{pos ? 'VERSEMENT' : 'RETRAIT'}</span>
                    <span className="truncate text-ink">{acc?.name ?? 'Livret supprimé'}</span>
                    <span className={`text-right font-medium ${pos ? 'text-gain' : 'text-accent-red'}`}>{pos ? '+' : '−'}{eur(Math.abs(d.amount))}</span>
                    <RowMenu label="Plus d’actions sur ce mouvement" items={[{ label: 'Supprimer le mouvement', danger: true, onClick: () => delMove(d) }]} />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Versement / retrait */}
      <Modal open={!!move} onClose={() => setMove(null)} title={move?.side === 'out' ? 'Retrait' : 'Versement'} maxWidth="max-w-md">
        {move && (
          <div className="flex flex-col gap-3.5">
            <div role="radiogroup" aria-label="Sens" className="flex gap-1 rounded-lg bg-bg-hover p-1 text-sm">
              {(['in', 'out'] as const).map((sd) => (
                <button key={sd} role="radio" aria-checked={move.side === sd} onClick={() => { setMoveError(null); setMove({ ...move, side: sd }); }}
                  className={`flex-1 rounded-md py-1.5 ${move.side === sd ? 'bg-bg-card font-semibold text-ink shadow-sm' : 'text-ink-muted'}`}>{sd === 'in' ? 'Versement' : 'Retrait'}</button>
              ))}
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_150px] gap-3">
              <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Livret</span>
                <select value={move.accountId} onChange={(e) => { setMoveError(null); setMove({ ...move, accountId: e.target.value }); }} className="input-base w-full">
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} · {eur0(a.balance)}</option>)}
                </select></label>
              <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Date</span>
                <input type="date" value={move.date} max={todayIso} onChange={(e) => setMove({ ...move, date: e.target.value })} className="input-base w-full" /></label>
            </div>
            <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Montant (€)</span>
              <input inputMode="decimal" autoFocus value={move.amount} onChange={(e) => { setMoveError(null); setMove({ ...move, amount: e.target.value.replace(/[^\d.,\s]/g, '') }); }}
                onKeyDown={(e) => { if (e.key === 'Enter') submitMove(); }} placeholder="0" className="input-base num w-full text-right" /></label>
            {moveAcc && moveAmount > 0 && (
              <p className="num text-[13px] text-ink-muted">Solde après : <strong className="text-ink">{eur(moveAcc.balance + (move.side === 'in' ? moveAmount : -moveAmount))}</strong></p>
            )}
            {overCeiling && moveAcc && <p className="rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Ce versement dépasse le plafond de {moveAcc.name} ({eur0(moveAcc.ceiling)}) : ta banque le refusera sans doute. Seuls les intérêts versés peuvent faire passer le solde au-dessus.</p>}
            {moveError && <p className="text-sm text-accent-red">{moveError}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setMove(null)} className="btn-ghost">Annuler</button>
              <button onClick={submitMove} className="btn-primary">{move.side === 'in' ? 'Enregistrer le versement' : 'Enregistrer le retrait'}</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Ajouter / modifier un livret */}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Modifier le livret' : 'Ajouter un livret'} maxWidth="max-w-md">
        {edit && (
          <div className="flex flex-col gap-3.5">
            {!edit.id && (
              <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Type</span>
                <select value={edit.presetKey} onChange={(e) => pickPreset(e.target.value)} className="input-base w-full">
                  {freePresets.map((pr) => <option key={pr.key} value={pr.key}>{pr.name}</option>)}
                  <option value="">Autre (compte à terme, livret bancaire…)</option>
                </select></label>
            )}
            <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Nom</span>
              <input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Ex. Livret Boursobank" className="input-base w-full" /></label>
            <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">{edit.id ? 'Solde (€)' : 'Solde actuel (€)'}</span>
              <input inputMode="decimal" value={edit.balance} onChange={(e) => setEdit({ ...edit, balance: e.target.value })} placeholder="0" className="input-base num w-full text-right" />
              {edit.id && <span className="mt-1 block text-xs text-ink-muted">Pour un versement ou un retrait, utilise plutôt « Verser » / « Retirer » : il sera dans les mouvements.</span>}</label>
            {editingOfficial ? (
              <div>
                <span className="mb-1.5 block text-[12.5px] text-ink-muted">Fixés par l’État</span>
                <div className="num flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-bg-base px-3 py-2.5 text-sm text-ink">
                  <span>Taux {pct(editingOfficial.rate)} % · plafond {eur0(editingOfficial.ceiling)}</span>
                  <span className="text-xs text-ink-muted">depuis le {longDate((editingOfficial as unknown as { since?: string }).since ?? todayIso)}</span>
                </div>
                <span className="mt-1 block text-xs text-ink-muted">Mis à jour avec le fichier des taux officiels (Réglages).</span>
              </div>
            ) : edit.presetKey === 'pel' ? (
              <div>
                <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Date d’ouverture du PEL</span>
                  <input type="date" value={edit.openedOn} max={todayIso} onChange={(e) => { setEditError(null); setEdit({ ...edit, openedOn: e.target.value }); }} className="input-base w-full" /></label>
                <div className="num mt-2 rounded-lg border border-line bg-bg-base px-3 py-2.5 text-sm text-ink">
                  {pelRate(edit.openedOn) !== undefined
                    ? <>Taux {pct(pelRate(edit.openedOn)!)} % brut, garanti jusqu’à la fin du plan · plafond {eur0(PEL_CEILING)}{pelEnd(edit.openedOn) ? ` · fermé automatiquement le ${longDate(pelEnd(edit.openedOn)!)}` : ''}</>
                    : <>Le taux dépend de la date d’ouverture · plafond {eur0(PEL_CEILING)}</>}
                </div>
              </div>
            ) : edit.presetKey === 'livretJeune' ? (
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Taux de ta banque (%)</span>
                  <input inputMode="decimal" value={edit.rate} onChange={(e) => setEdit({ ...edit, rate: e.target.value })} placeholder="0" className="input-base num w-full text-right" /></label>
                <div><span className="mb-1.5 block text-[12.5px] text-ink-muted">Plafond (fixé par la loi)</span>
                  <div className="num rounded-lg border border-line bg-bg-base px-3 py-2.5 text-right text-sm text-ink">{eur0(LIVRET_JEUNE_CEILING)}</div></div>
                <p className="col-span-2 text-xs text-ink-muted">Chaque banque fixe son taux, jamais sous celui du Livret A ({pct(livretRate(rates, 'livretA')?.rate ?? 0)} %).</p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Taux net (%)</span>
                    <input inputMode="decimal" value={edit.rate} onChange={(e) => setEdit({ ...edit, rate: e.target.value })} placeholder="0" className="input-base num w-full text-right" /></label>
                  <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Plafond (€)</span>
                    <input inputMode="decimal" value={edit.ceiling} onChange={(e) => setEdit({ ...edit, ceiling: e.target.value })} placeholder="Aucun" className="input-base num w-full text-right" /></label>
                </div>
                <p className="text-xs text-ink-muted">Mets le taux net annoncé par ta banque.</p>
              </>
            )}
            {editError && <p className="text-sm text-accent-red">{editError}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setEdit(null)} className="btn-ghost">Annuler</button>
              <button onClick={submitEdit} className="btn-primary">{edit.id ? 'Enregistrer' : 'Ajouter le livret'}</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Supprimer un livret */}
      <Modal open={!!toDelete} onClose={() => setToDelete(null)} title="Supprimer le livret" maxWidth="max-w-sm">
        {toDelete && (
          <div>
            <p className="text-sm text-ink">Supprimer « <strong>{toDelete.name}</strong> » ({eur(toDelete.balance)}) et ses mouvements ?</p>
            <p className="mt-1.5 text-xs text-ink-muted">Les lignes du budget reliées à ce livret restent, sans compte.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setToDelete(null)} className="btn-ghost">Annuler</button>
              <button onClick={() => {
                const a = toDelete;
                setToDelete(null);
                withUndo(`${a.name} supprimé`, () => set((p) => ({ ...p, savingsAccounts: p.savingsAccounts.filter((x) => x.id !== a.id), savingsDeposits: (p.savingsDeposits ?? []).filter((d) => d.accountId !== a.id) })));
              }} className="btn-primary bg-accent-red border-accent-red hover:bg-accent-red/90">Supprimer</button>
            </div>
          </div>
        )}
      </Modal>

      {undo && (
        <div role="status" className="num fixed inset-x-4 bottom-24 z-50 flex items-center justify-between gap-4 rounded-lg bg-ink px-4 py-3 text-sm text-bg-base shadow-xl md:inset-x-auto md:bottom-7 md:left-1/2 md:-translate-x-1/2">
          {undo.label}
          <button onClick={() => { undo.restore(); setUndo(null); }} className="font-semibold text-[#E9C9A8] hover:underline">Annuler</button>
        </div>
      )}
    </div>
  );
}
